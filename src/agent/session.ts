// What a visit leaves behind, with no server: a link that replays the thread, a history of past
// chats kept in this browser, a plain-text note a recruiter can paste into an ATS or Slack, and an
// email to Akram that already holds the context. Pure apart from the storage helpers.
//
// A thread link keeps its data after "#", so it never reaches the server or its logs. A pasted job
// description never leaves the browser: a fit check travels as its title and the skill ids it named.
import { profile } from "../data.ts";
import { versions } from "../versions.ts";
import { chatById } from "./chats.ts";
import { fitFromIds, type VersionId } from "./fit.ts";
import { roleTags, type Role } from "./persona.ts";
import { lineById, type Shown } from "./record.ts";
import { chatTurn, fitTurnFrom, gapTurn, plain, recordTurn, skillTurn, socialTurn, unknownTurn, type Draft, type Step, type Turn } from "./turns.ts";

const VERSION_SET = new Set<string>(["fullstack", "backend", "ai", "video", "fde"]);
const MAX_STEPS = 20;

// ---------- Thread <-> link ----------

/** One item per step, comma-separated; fields inside an item are ":"-separated and URI-encoded. */
export function encodeThread(steps: Step[]): string {
  const enc = encodeURIComponent;
  return steps
    .slice(-MAX_STEPS)
    .map((s) => {
      switch (s.kind) {
        case "chat": {
          // c:id[:line[:also[:sentence[:gaps]]]], trailing empty fields left out, so older links still read.
          const fields = [s.id, s.line ? shownCode([s.line]) : "", s.also ?? "", s.sentence ? String(s.sentence) : "", s.gaps?.join("+") ?? ""];
          while (fields.length > 1 && !fields[fields.length - 1]) fields.pop();
          return `c:${fields.join(":")}`;
        }
        case "gap":
          return `g:${s.id}:${enc(s.text)}`;
        case "social":
          return `h:${enc(s.text)}`;
        case "skill":
          return `s:${enc(s.text)}`;
        case "miss":
          return `m:${enc(s.text)}`;
        case "record":
          return `r:${enc(s.text)}:${shownCode(s.lines)}`;
        case "fit":
          return `f:${enc(s.title)}:${s.terms.join("+")}:${s.version ?? ""}`;
      }
    })
    .join(",");
}

/** Record lines in a link: "projects%2Fshopa.md%239~0+profile.md%231", line ids with their bold clause. */
const shownCode = (shown: Shown[]) => shown.map((s) => `${encodeURIComponent(s.id)}${s.span === undefined ? "" : `~${s.span}`}`).join("+");
function shownFrom(code: string): Shown[] {
  return code
    .split("+")
    .filter(Boolean)
    .slice(0, 3)
    .map((part) => {
      const [id, span] = part.split("~");
      return span !== undefined && /^\d{1,2}$/.test(span) ? { id: decodeURIComponent(id), span: Number(span) } : { id: decodeURIComponent(id) };
    });
}

export function decodeThread(raw: string): Step[] {
  const steps: Step[] = [];
  for (const item of raw.split(",").slice(0, MAX_STEPS)) {
    try {
      const [kind, a = "", b = "", c = "", d = "", e = ""] = item.split(":");
      const text = plain(decodeURIComponent(a), 200);
      if (kind === "c" && chatById(a)) {
        const step: Step = { kind: "chat", id: a };
        const line = shownFrom(b)[0];
        if (line) step.line = line;
        if (chatById(c)) step.also = c;
        if (/^\d{1,2}$/.test(d) && Number(d) > 0) step.sentence = Number(d);
        const gaps = e.split("+").filter((t) => /^[a-z0-9-]+$/.test(t));
        if (gaps.length) step.gaps = gaps;
        steps.push(step);
      }
      else if (kind === "g" && chatById(a) && b) steps.push({ kind: "gap", id: a, text: plain(decodeURIComponent(b), 200) });
      else if (kind === "s" && text) steps.push({ kind: "skill", text });
      else if (kind === "m" && text) steps.push({ kind: "miss", text });
      else if (kind === "h" && text) steps.push({ kind: "social", text });
      else if (kind === "r" && text) steps.push({ kind: "record", text, lines: shownFrom(b) });
      else if (kind === "f" && text) {
        const terms = b.split("+").filter((t) => /^[a-z0-9-]+$/.test(t));
        steps.push({ kind: "fit", title: text, terms, version: VERSION_SET.has(c) ? (c as VersionId) : null });
      }
    } catch {
      /* a malformed item is skipped, the rest of the thread still replays */
    }
  }
  return steps;
}

export function rebuild(step: Step): Draft | null {
  switch (step.kind) {
    case "chat": {
      const chat = chatById(step.id);
      return chat ? chatTurn(chat, undefined, undefined, step.line && lineById(step.line.id) ? step.line : undefined, { also: step.also, sentence: step.sentence, gaps: step.gaps }) : null;
    }
    case "gap": {
      const chat = chatById(step.id);
      return chat ? gapTurn(chat, step.text) : unknownTurn(step.text);
    }
    case "skill":
      return skillTurn(step.text) ?? unknownTurn(step.text);
    case "miss":
      return unknownTurn(step.text);
    case "social":
      return socialTurn(step.text) ?? unknownTurn(step.text);
    case "record": {
      // A link from an older build may name lines that have since moved: it replays as a question.
      return recordTurn(step.text, step.lines) ?? unknownTurn(step.text);
    }
    case "fit":
      return fitTurnFrom(fitFromIds(step.terms, step.version), step.title);
  }
}

/** Reads `#t=...` from a link someone shared. */
export function threadFromHash(hash: string): Step[] {
  const match = /(?:^#|&)t=([^&]*)/.exec(hash);
  return match ? decodeThread(match[1]) : [];
}

export const threadLink = (origin: string, turns: Turn[]) =>
  `${origin}/agent${turns.length ? `#t=${encodeThread(turns.map((t) => t.step))}` : ""}`;

// ---------- History in this browser ----------

export type Saved = { id: string; title: string; thread: string; at: number };
const HISTORY_KEY = "agent-history";
const MAX_SAVED = 12;

export function loadHistory(): Saved[] {
  try {
    const list = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((s) => s && typeof s.id === "string" && typeof s.thread === "string") : [];
  } catch {
    return [];
  }
}

/** Puts this conversation first when it has something new; returns the new list (also when
 * storage is blocked). Only opening a saved chat changes nothing, so the list doesn't reorder. */
export function remember(list: Saved[], id: string, turns: Turn[]): Saved[] {
  const title = list.find((s) => s.id === id)?.title ?? turns[0].question;
  const entry: Saved = { id, title, thread: encodeThread(turns.map((t) => t.step)), at: Date.now() };
  const same = list.findIndex((s) => s.thread === entry.thread);
  if (same >= 0) {
    if (list[same].id === id) return list;
    // The same chat under a new id (an answer link opened again): keep its place, take the new id.
    const next = list.map((s, i) => (i === same ? { ...s, id } : s));
    writeHistory(next);
    return next;
  }
  // Opening the same answer link twice is one chat, not two.
  const next = [entry, ...list.filter((s) => s.id !== id && s.thread !== entry.thread)].slice(0, MAX_SAVED);
  writeHistory(next);
  return next;
}

export function writeHistory(list: Saved[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    /* private mode: history lasts for this visit only */
  }
}

// ---------- The recruiter's note ----------

/** Everything asked goes in the note, minus the answers the visitor left out. */
export const noteTurns = (turns: Turn[], excluded: Set<number>) => turns.filter((t) => !excluded.has(t.id));

const resumeFor = (turns: Turn[]): VersionId => [...turns].reverse().find((t) => t.resume)?.resume ?? "fullstack";

const SHORT = { strong: "shipped", adjacent: "close", none: "not on record" } as const;

function sections(turns: Turn[], probes = false, role: Role | null = null) {
  // With a role, each answer says which of the posting's skills it covers.
  const forRole = (t: Turn) => {
    const tags = roleTags(role, t);
    return tags.length ? `\n  For this role: ${tags.map((h) => `${h.label} (${SHORT[h.level]})`).join(", ")}` : "";
  };
  // "Hi." and "Glad it helped." say nothing about him, so they stay out of the note.
  turns = turns.filter((t) => t.step.kind !== "social");
  return {
    lines: turns
      .filter((t) => !t.missed)
      .map((t) => `- ${t.noteLine}${forRole(t)}${probes && t.probe ? `\n  Ask him: ${t.probe}` : ""}`),
    misses: turns.filter((t) => t.missed).map((t) => `- ${t.chatId ? chatById(t.chatId)!.title : t.noteLine}`),
  };
}

/**
 * Plain text, short enough for an ATS note field or a Slack message. With `probes` (the deep-dive
 * mode), each answer also carries the question to ask him in the interview.
 */
export function noteText(
  all: Turn[],
  excluded: Set<number>,
  origin: string,
  { probes = false, date = new Date(), role = null }: { probes?: boolean; date?: Date; role?: Role | null } = {},
): string {
  const turns = noteTurns(all, excluded);
  const { lines, misses } = sections(turns, probes, role);
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const version = role?.version ?? resumeFor(turns);
  const out = [`${profile.name}, ${versions[version].title}`, ...(role ? [`For the role: ${role.title}`] : []), `Notes from his site, ${day}`, ""];
  if (lines.length) out.push(...lines, "");
  if (misses.length) out.push("Still open, ask him directly:", ...misses, "");
  out.push(
    `Résumé: ${origin}${versions[version].pdf}`,
    `Full conversation: ${threadLink(origin, all)}`,
    `Contact: ${profile.email}`,
  );
  return out.join("\n");
}

// ---------- Email to Akram ----------

export type Intent = "call" | "question" | "details";
/** `about` is the question that brought them here ("Ask Akram this"), when there is one. */
export type Contact = { name: string; company: string; role: string; intent: Intent; minutes: number; message: string; about?: string };

const OPENER: Record<Intent, (c: Contact) => string> = {
  call: (c) => `I'd like to set up a call${c.role ? ` about the ${c.role} role` : ""}. I can give you ${c.minutes} minutes.`,
  question: (c) => (c.about ? `My question: ${plain(c.about, 200)}` : "I have a question your site couldn't answer."),
  details: (c) => `Could you send me more details${c.role ? ` for the ${c.role} role` : ""}?`,
};
const SUBJECT: Record<Intent, string> = { call: "Call", question: "Question", details: "More details" };
/** Long mailto links get cut off by some mail apps, so the body stays under this. */
const MAX_BODY = 1700;

export function contactEmail(c: Contact, all: Turn[], excluded: Set<number>, origin: string) {
  const turns = noteTurns(all, excluded);
  const { lines, misses } = sections(turns);
  const who = [c.name && `Name: ${c.name}`, c.company && `Company: ${c.company}`, c.role && `Role: ${c.role}`].filter(Boolean) as string[];
  // Their own words first; the context from the site follows.
  const head = ["Hi Akram,", "", ...(c.message.trim() ? [c.message.trim(), ""] : []), OPENER[c.intent](c), ...(who.length ? ["", ...who] : [])];
  // What matters to him first (the request, what the site couldn't answer, the link); the recap
  // of what they read comes last and is the part trimmed for length.
  const open = misses.filter((m) => m !== `- ${c.about}`);
  const main = [...head, ...(open.length ? ["", "Not answered on your site:", ...open] : []), "", `Conversation: ${threadLink(origin, all)}`];
  const recap = lines.length ? ["", "--", "What I read on your site:", ...lines] : [];
  while (recap.length > 3 && [...main, ...recap].join("\n").length > MAX_BODY) recap.pop();
  const body = [...main, ...(recap.length > 3 ? recap : [])].join("\n");

  const about = c.role || c.company;
  const subject = `${SUBJECT[c.intent]} from your site${about ? `: ${plain(about, 60)}` : ""}`;
  return { subject, body, href: `mailto:${profile.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
}
