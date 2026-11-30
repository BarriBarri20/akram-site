// A turn is one question and its answer in the thread. Three kinds exist, and none is generated:
//  - chat:    a prepared, cited answer (or a skill check, or one line of the record quoted as written);
//  - unknown: the question is not covered, so it says so and offers the closest questions;
//  - fit:     a pasted job description checked against Akram's record (see fit.ts).
// Every turn also carries the `step` that rebuilds it, so a whole thread fits in a link
// (see session.ts), and the line it adds to a recruiter's note.
import { profile } from "../data.ts";
import { versions } from "../versions.ts";
import { TERMS, analyze, fitFromIds, mentioned, termId, type Fit, type Hit, type VersionId } from "./fit.ts";
import { answerFor, chatById, closest, forModel, nearlyAsked, sentences, twoAnswers, type Chat, type Tool } from "./chats.ts";
import { isPick, type Context, type Pick } from "./jev.ts";
import { lineById, marked, type RecordLine, type Shown } from "./record.ts";
import { GRADE_LABEL, grade, graded, type Checked, type DeepFit } from "./requirements.ts";
import { fileLabel } from "./workspace.ts";

/** How to rebuild a turn. A pasted posting is kept only as its title and the skill ids it named. */
export type Step =
  | { kind: "chat"; id: string; line?: Shown; also?: string; sentence?: number; gaps?: string[] }
  | { kind: "gap"; id: string; text: string }
  | { kind: "social"; text: string }
  | { kind: "skill"; text: string }
  | { kind: "miss"; text: string }
  | { kind: "record"; text: string; lines: Shown[] }
  | { kind: "fit"; title: string; terms: string[]; version: VersionId | null };

export type Turn = {
  id: number;
  kind: "chat" | "unknown" | "fit";
  question: string;
  tools: Tool[];
  /** The point of the answer in one line. */
  tldr: string;
  /** Shown under the one-liner in every mode (the fit verdict). Markdown. */
  lead?: string;
  /** A line of his record that answers the question exactly, shown first, above any broader
   * prepared answer. Markdown with its [[file]] citation. */
  quote?: string;
  /** The detail: Markdown with [[file]] citations. Folded in the quickest mode when long. */
  body: string;
  /** Chat ids offered as next questions. */
  followUps: string[];
  chatId?: string;
  step: Step;
  /** Plain text for the recruiter's note: readable on its own, outside this page. */
  noteLine: string;
  /** The files could not answer it, so the honest next step is asking Akram. */
  missed?: boolean;
  /** Part of it is answered, part is not: offer "Ask Akram this" too. */
  askAkram?: boolean;
  /** The résumé this turn argues for (fit checks). */
  resume?: VersionId;
  /** A question to ask him in the interview (deep-dive mode). */
  probe?: string;
  /** Other answers that matched the typed question almost as well: "or did you mean…". */
  alts?: string[];
  /** The answer was a low-confidence or ambiguous guess: logged so Akram can sharpen it. */
  weak?: boolean;
};
export type Draft = Omit<Turn, "id">;

/** Keeps typed text from breaking the answer's Markdown. */
export const plain = (text: string, max = 110) => {
  const clean = text.replace(/[*`[\]()\n]+/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};
/** "Is he available?" stays as is; "Walk me through X" gets a colon before its answer. */
const asked = (q: string) => (/[?.:]$/.test(q) ? q : `${q}:`);

/** Extra shape for a prepared answer: `sentence` (from the content check, jev.ts `verify`) puts the
 * part of it that answers first; `also` is a second answer to a two-part question; `gaps` are skill
 * ids the question named that the answer doesn't cover ("LLMs or RAG?": RAG), each given its line. */
export type Shape = { also?: string; sentence?: number; gaps?: string[] };

export function chatTurn(chat: Chat, typed?: string, alts?: string[], shown?: Shown, shape: Shape = {}): Draft {
  // The specific fact the question asked for, when the prepared answer is broader than it.
  const line = shown ? lineById(shown.id) : undefined;
  const fact = line && !says(chat, line) ? line : undefined;
  const lead = shape.sentence ? sentences(chat.answer)[shape.sentence - 1] : undefined;
  const also = shape.also && shape.also !== chat.id ? chatById(shape.also) : undefined;
  const gaps = shape.gaps?.length ? fitFromIds(shape.gaps, null) : undefined;
  const gapHits = gaps ? [...gaps.adjacent, ...gaps.none].map((h) => (typed ? asAsked(h, typed) : h)) : [];
  const step: Step = { kind: "chat", id: chat.id };
  if (fact && shown) step.line = shown;
  if (also) step.also = also.id;
  if (lead) step.sentence = shape.sentence;
  if (gapHits.length) step.gaps = gapHits.map((h) => h.id);
  return {
    kind: "chat",
    chatId: chat.id,
    question: typed ? plain(typed, 200) : chat.title,
    tools: fact ? [...chat.tools, { kind: "Read", target: fact.path, note: "the line that answers it" }] : chat.tools,
    // The sentence that answers, word for word, leads; the whole answer stays below it. One that
    // carries a file or link ("Backend: backend.pdf") is shown as written, under the one-liner.
    tldr: lead && !linked(lead) ? forModel(lead) : chat.tldr,
    quote: fact && shown ? quoted([shown]) : undefined,
    // Two-part question: the other answer's one-liner, its full answer one tap away (followUps).
    lead:
      [lead && linked(lead) ? lead.replace(/^\s*[-*]\s+/, "") : "", also ? `**${also.title}** ${also.tldr}` : "", gapHits.map(SKILL_LINE).join("\n\n")]
        .filter(Boolean)
        .join("\n\n") || undefined,
    body: chat.answer,
    followUps: also ? [also.id, ...chat.followUps.filter((id) => id !== also.id)] : chat.followUps,
    step,
    noteLine: `${asked(chat.title)} ${chat.tldr}${fact ? ` From my record: ${fact.text}` : ""}${also ? ` ${asked(also.title)} ${also.tldr}` : ""}${gapHits.map((h) => ` ${h.label}: ${LEVEL_WORD[h.level]}.`).join("")}`,
    missed: chat.unanswered,
    askAkram: gapHits.length ? true : undefined,
    probe: chat.probe,
    alts: alts?.length ? alts : undefined,
    weak: alts?.length ? true : undefined,
  };
}

/** A sentence whose file or link is its content ("**Backend**: [[resume/…pdf]]"): as plain text
 * almost nothing is left, so it is shown as written. A sentence that only cites its file isn't. */
const linked = (md: string) => /\[\[|\]\(/.test(md) && forModel(md).length < 30;

/** "Send me the backend résumé": the version named, or null. */
const VERSION_ASKED: [RegExp, VersionId][] = [
  [/\bback[- ]?end\b|\bplatform\b/i, "backend"],
  [/\b(?:ai|llm|ml)\b|machine learning|\bagents?\b/i, "ai"],
  [/\bvideo\b|\brender(?:ing)?\b|\bcreative\b/i, "video"],
  [/\bfde\b|forward[- ]deployed|\bfounding\b/i, "fde"],
  [/\bfull[- ]?stack\b/i, "fullstack"],
];
/** The résumé answer's line for the version a message names, as a sentence index (Pick.sentence). */
function versionLine(typed: string): number | undefined {
  const id = VERSION_ASKED.find(([re]) => re.test(typed))?.[1];
  const chat = chatById("resume");
  if (!id || !chat) return undefined;
  const k = sentences(chat.answer).findIndex((p) => p.includes(`**${versions[id].label}**`));
  return k < 0 ? undefined : k + 1;
}

/** "From my record: …": each line as written, the part that answers in bold, and its file. */
function quoted(shown: Shown[]): string {
  const items = shown.flatMap((s) => {
    const line = lineById(s.id);
    const md = marked(s);
    return line && md ? [`${md}${md.includes(`[[${line.path}]]`) ? "" : ` [[${line.path}]]`}`] : [];
  });
  // The first paragraph is the box's label (styled in agent.css .ws-quote).
  return ["From my record", "", ...(items.length === 1 ? items : items.map((i) => `- ${i}`))].join("\n");
}

/** Whether a prepared answer already states a record line (most of its words appear in it). */
function says(chat: Chat, line: RecordLine): boolean {
  const text = `${chat.tldr} ${chat.answer}`.toLowerCase();
  const words = line.text.toLowerCase().match(/[a-z0-9][a-z0-9.+#-]{2,}/g) ?? [];
  return words.length > 0 && words.filter((w) => text.includes(w)).length / words.length >= 0.8;
}

/** Closest prepared questions, only when they are actually close: a wild guess helps nobody. */
const NEAR = 0.25;

/**
 * The reply to a typed question without the server (offline, local preview, rate limit, a slow
 * reply): the local word matcher's pick, shaped by the same `replyFor` as a server pick. A named
 * skill ("code review", "Rust") gets the skill check unless the matched answer is really about it
 * (one of its own topic words), not just phrased like one of its examples.
 */
/** "Who used it?", "and the backend?", "why one status model?": a message that leans on the one
 * before it. "What is his favorite color" doesn't, and must not inherit the earlier topic. */
export const FOLLOW_UP = /^(?:and|so|also|then|what about|how about|why|how come)\b|\b(?:it|its|that|those|they|them|there)\b/i;

export function replyTo(typed: string, context?: Context): Draft {
  let match = answerFor(typed);
  // A follow-up with no match of its own borrows the earlier question's words.
  if (!match && context && FOLLOW_UP.test(typed)) match = answerFor(`${typed} ${context.question}`);
  const pick: Pick = match && (match.onTopic || !skillTurn(typed)) ? { id: match.chat.id, alts: match.alts, near: [] } : { id: null, alts: [], near: [] };
  const draft = replyFor(typed, pick);
  return match?.weak && draft.chatId === match.chat.id ? { ...draft, weak: true } : draft;
}

/**
 * The reply once Jev (api/route.ts) has picked a prepared answer, or none. Jev reads phrasing well
 * but sends "golang?" to the general tech-stack answer, which never says Go is not on record. So a
 * named skill that is missing or only close on record, and that the picked answer doesn't mention,
 * gets the skill check; a shipped skill keeps the fuller prepared answer about that work.
 */
export function replyFor(typed: string, pick: Pick): Draft {
  const chat = pick.id ? chatById(pick.id) : undefined;
  const skill = skillTurn(typed);
  const shown = (pick.lines ?? []).filter((s) => lineById(s.id));
  // Two questions in one message: both answers, the one the pick names first.
  const two = twoAnswers(typed);
  if (two) {
    const [first, second] = pick.id && two.includes(pick.id) ? [pick.id, two.find((id) => id !== pick.id)!] : two;
    const lead = chatById(first)!;
    return chatTurn(lead, typed, [], first === pick.id ? shown[0] : undefined, { also: second, sentence: first === pick.id ? pick.sentence : undefined });
  }
  const hits = skill ? skillHits(typed) : [];
  if (chat && (chat.id === "experience" || chat.id === "stack" || chat.id === "kubernetes") && DURATION_ASK.test(typed) && skill && hits.some((h) => h.level === "strong" && h.duration)) {
    return { ...skill, followUps: [chat.id, ...skill.followUps.filter((id) => id !== chat.id)].slice(0, 3) };
  }
  const unsaid = chat && skill ? unsaidGaps(chat, typed) : { gaps: [], onTopic: false };
  if (chat && (!unsaid.gaps.length || unsaid.onTopic)) {
    // "Send me the backend résumé" leads with that version's file.
    const sentence = chat.id === "resume" ? (versionLine(typed) ?? pick.sentence) : pick.sentence;
    return chatTurn(chat, typed, pick.alts, shown[0], { also: pick.also, sentence, gaps: unsaid.gaps });
  }
  // A skill answer is short; Jev's likeliest prepared answers are the natural next questions.
  const likely = pick.id ? [pick.id, ...pick.alts] : pick.near;
  // "What's the Remotion PR number?": the skill check would say the specifics are not on record,
  // but a line of the record gives them.
  if (shown.length && (!skill || specificsAsked(typed, skillHits(typed)).length)) return recordTurn(typed, shown, likely) ?? unknownTurn(typed, pick.near);
  if (skill) return likely.length ? { ...skill, followUps: likely.slice(0, 3) } : skill;
  const topic = pick.gap ? chatById(pick.gap) : undefined;
  if (topic) return gapTurn(topic, typed, pick.near);
  return unknownTurn(typed, pick.near);
}

/** The topic is on record but not the detail asked ("what's his GPA?": the degree is, the GPA
 * isn't). Says both plainly, with his one-liner for the part that is on record. */
export function gapTurn(chat: Chat, typed: string, likely: string[] = []): Draft {
  const q = plain(typed, 200);
  return {
    kind: "unknown",
    question: q,
    tools: [
      { kind: "Search", target: "prepared answers", note: "the topic is covered" },
      { kind: "Read", target: chat.tools.find((t) => t.kind === "Read")?.target ?? "profile.md", note: "not the detail asked" },
    ],
    tldr: "Not on record in that detail.",
    body: `**Not on record:** the detail you asked, “${plain(typed)}”. Nothing is made up here, so ask Akram.\n\n**On record:** ${chat.tldr} For the full answer, open “${chat.title}” below.`,
    followUps: [chat.id, ...likely.filter((id) => id !== chat.id)].slice(0, 3),
    step: { kind: "gap", id: chat.id, text: q },
    noteLine: q,
    missed: true,
  };
}

/** No prepared answer, but lines of his record answer it (Jev checked, see jev.ts): quoted as
 * written, with their files. Lines are not the whole story, so asking Akram stays on offer. */
export function recordTurn(typed: string, shown: Shown[], likely: string[] = []): Draft | null {
  const lines = shown.flatMap((s) => lineById(s.id) ?? []);
  if (!lines.length) return null;
  const q = plain(typed, 200);
  const one = lines.length === 1;
  const section = one ? lines[0].section.split(" · ").slice(1).join(" · ") : "";
  return {
    kind: "chat",
    question: q,
    tools: [
      { kind: "Search", target: "record", note: `no prepared answer, ${one ? "1 line answers" : `${lines.length} lines answer`} it` },
      ...[...new Set(lines.map((l) => l.path))].map<Tool>((target) => ({ kind: "Read", target })),
    ],
    tldr: lines[0].text,
    quote: quoted(shown),
    body: one
      ? `Quoted word for word${section ? ` from its ${section} section` : ""}. No prepared answer covers this question; this line of my record does.`
      : "Quoted word for word. No prepared answer covers this question; these lines of my record do.",
    followUps: likely.length ? likely.slice(0, 3) : closest(typed, NEAR),
    step: { kind: "record", text: q, lines: shown },
    noteLine: `${asked(q)} ${lines.map((l) => `${l.text} (${fileLabel(l.path)})`).join(" ")}`,
    askAkram: true,
  };
}

/** The skills the question names that aren't shipped on record and that the answer never mentions,
 * and whether the answer is about a shipped skill the question names too ("LLMs or RAG?": the LLM
 * answer stays, with a line for RAG; "golang?" to the tech-stack answer gets the skill check). */
function unsaidGaps(chat: Chat, typed: string): { gaps: string[]; onTopic: boolean } {
  const named = analyze(typed);
  const text = `${chat.tldr}\n${chat.answer}`;
  const gaps = [...named.seniority, ...named.adjacent, ...named.none];
  const said = new Set(mentioned(gaps.map((h) => h.id), text).map((h) => h.id));
  const onTopic = mentioned(named.strong.map((h) => h.id), text).length > 0;
  return { gaps: gaps.filter((h) => !said.has(h.id)).map((h) => h.id), onTopic };
}

// Messages that aren't questions about him. Whole-message patterns only: "hi, is he available?"
// is a question and goes on to the answers.
const SOCIAL: [RegExp, "hello" | "thanks" | "about"][] = [
  [/^(?:hi|hello|hey|hiya|yo|good (?:morning|afternoon|evening))(?: there| akram)?[\s!.,]*$/i, "hello"],
  [/^(?:(?:ok(?:ay)?|great|perfect|cool|nice|awesome),?\s*)?(?:thanks|thank you|thx|ty|cheers)(?: (?:a lot|so much|very much))?[\s!.]*$|^(?:ok(?:ay)?|cool|great|nice|perfect|got it|awesome|sounds good)[\s!.]*$/i, "thanks"],
  [/^(?:who are you|what are you|what is this(?: page)?|(?:which|what) model (?:are you|is this|powers this)|(?:are you|is this|am i (?:talking|chatting|speaking) (?:to|with)) (?:an? |the )?(?:ai|bot|robot|chatbot|chatgpt|gpt|llm|real person|real|human|person|akram)(?: (?:model|assistant|agent|bot|chatbot))?)[\s?!.]*$/i, "about"],
];

/** A greeting, a thanks, or a question about this page: a short reply of the page's own (fixed
 * words about the page, never about Akram), or null for anything else. */
export function socialTurn(typed: string): Draft | null {
  const kind = SOCIAL.find(([re]) => re.test(typed.trim()))?.[1];
  if (!kind) return null;
  const q = plain(typed, 200);
  const base = { kind: "chat" as const, question: q, tools: [], step: { kind: "social" as const, text: q }, noteLine: "" };
  if (kind === "hello")
    return { ...base, tldr: "Hi.", body: "Hi. Ask anything about my work, or paste a job description to check how I fit it.", followUps: ["strengths", "available", "resume"] };
  if (kind === "thanks")
    return { ...base, tldr: "Glad it helped.", body: "Glad it helped. To take it further, send me your questions or book a call.", followUps: ["contact", "resume", "gaps"] };
  // A short reply shows its body alone (Thread.tsx), so the point opens the body.
  return {
    ...base,
    tldr: "This page isn't me live, and nothing on it is generated or hallucinated.",
    body: "**This page isn't me live, and nothing on it is generated or hallucinated.** Every answer is grounded in my record and reviewed and verified by me (or quoted word for word from my files). A small model only picks which prepared answer fits your question; anything missing is marked “not on record”.",
    followUps: ["about", "strengths", "gaps"],
  };
}

/** A question that is nearly one of an answer's example phrasings is answered at once, with no
 * server call; it goes through `replyFor` like a server pick, so a named skill is still checked. */
export function instantReply(typed: string): Draft | null {
  const id = nearlyAsked(typed);
  return id ? replyFor(typed, { id, alts: [], near: [] }) : null;
}

/** Asks the server which answer fits; without it (offline, local preview, rate limit, a slow
 * reply), the local word matching answers instead, as it did before. */
export async function routeTyped(typed: string, context?: Context): Promise<Draft> {
  const social = socialTurn(typed);
  if (social) return social;
  const instant = instantReply(typed);
  if (instant) return instant;
  try {
    const res = await fetch("/api/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Only a message that leans on the earlier one carries it: a complete question is judged alone.
      body: JSON.stringify(context && FOLLOW_UP.test(typed) ? { q: typed, prev: context } : { q: typed }),
      signal: AbortSignal.timeout(2500),
    });
    const pick: unknown = res.ok ? await res.json() : null;
    if (isPick(pick)) return replyFor(typed, pick);
  } catch {
    /* fall through to the local matcher */
  }
  return replyTo(typed, context);
}

/** "Can I book a 30-minute call?" is a request: the reply is the form that sends it. */
export function callTurn(typed: string): Draft {
  return {
    ...chatTurn(chatById("contact")!, typed),
    tools: [],
    tldr: profile.booking
      ? "Pick a time on my calendar, or send the request below."
      : "There is no booking calendar yet. The form below opens your email with the request and the call length you pick.",
  };
}

/** No prepared answer. `likely` are the server's best guesses; offline, the local search's. */
export function unknownTurn(typed: string, likely?: string[]): Draft {
  const near = likely?.length ? likely : closest(typed, NEAR);
  const q = plain(typed, 200);
  return {
    kind: "unknown",
    question: q,
    tools: [{ kind: "Search", target: "prepared answers", note: "no match" }],
    tldr: "Not on record.",
    body: `**Not on record.** My record doesn't cover “${plain(typed)}”, so nothing is made up or hallucinated here. ${near.length ? "The closest verified answers are below, or ask me directly." : "Ask me directly, or browse the questions on record."}`,
    followUps: near,
    step: { kind: "miss", text: q },
    noteLine: q,
    missed: true,
  };
}

const LIST = (lines: string[]) => lines.map((l) => `- ${l}`);
const labels = (hits: Hit[], max = 99) =>
  hits.length > max ? `${hits.slice(0, max).map((h) => h.label).join(", ")} and ${hits.length - max} more` : hits.map((h) => h.label).join(", ");

/** A fit check from a pasted posting. Only its first line and the skills it names are kept. */
export function fitTurn(posting: string): Draft {
  // "Engineer (remote, Europe)" keeps its meaning without the brackets Markdown links can't hold.
  const first = (posting.split("\n").find((l) => l.trim()) ?? "Job description").replace(/\s*\(([^)]*)\)/g, ", $1");
  return fitTurnFrom(analyze(posting), plain(first, 90));
}

export function fitTurnFrom(fit: Fit, title: string): Draft {
  const base = {
    kind: "fit" as const,
    question: `Fit check: ${title}`,
    followUps: ["gaps", "salary", "contact"],
    step: { kind: "fit" as const, title, terms: [...fit.seniority, ...fit.strong, ...fit.adjacent, ...fit.none].map((h) => h.id), version: fit.version },
  };
  // "Senior level, 5+ years asked. On record: …": the level, apart from the skill counts.
  const level = fit.seniority.length
    ? `**Level asked:** ${fit.seniority.map((h) => h.label).join(", ")}. **On record:** ${(fit.seniority.find((h) => h.label === "Senior level") ?? fit.seniority[0]).note}`
    : "";
  if (fit.recognised === 0 && !level) {
    return {
      ...base,
      tools: [{ kind: "Search", target: "skills/", note: "no known skills named" }],
      tldr: "No skills this check knows appear in that text.",
      body: "Paste the requirements section of the job description and try again, or send the role to Akram directly.",
      noteLine: `Fit against “${title}”: no known skills named.`,
      askAkram: true,
    };
  }

  const version = fit.version ?? "fullstack";
  const evidence = [...new Set(fit.strong.flatMap((h) => h.evidence))].slice(0, 3);
  // The verdict, visible in every mode: three short lines, then the résumé to send.
  const verdict = [
    fit.strong.length ? `- **Shipped in production (${fit.strong.length}):** ${labels(fit.strong)}` : "",
    fit.adjacent.length ? `- **Close, not the same (${fit.adjacent.length}):** ${labels(fit.adjacent)}` : "",
    fit.none.length ? `- **Not on record (${fit.none.length}):** ${labels(fit.none)}` : "",
  ].filter(Boolean);
  const lead = [
    ...(level ? [level, ""] : []),
    ...verdict,
    "",
    `Best fit for this role: [${versions[version].label} résumé (PDF)](${versions[version].pdf}).`,
    "",
    "About 60 common skills are checked. The rest of the posting (the product, the domain, soft skills) is not scored.",
  ].join("\n");

  const body: string[] = [];
  if (fit.strong.length) body.push("## Where it was shipped", "", ...LIST(fit.strong.map((h) => `**${h.label}**${h.duration ? ` — ${h.duration}` : ""} ${h.evidence.map((e) => `[[${e}]]`).join(" ")}`)), "");
  if (fit.adjacent.length) body.push("## Close, but not the same", "", ...LIST(fit.adjacent.map((h) => `**${h.label}:** ${h.note}`)), "");
  if (fit.none.length) body.push("## Not on record", "", ...LIST(fit.none.map((h) => `**${h.label}:** ${h.note}`)));

  return {
    ...base,
    tools: [
      { kind: "Search", target: "skills/", note: `${fit.recognised} skills recognised` },
      ...evidence.map<Tool>((target) => ({ kind: "Read", target })),
    ],
    tldr: `${fit.strong.length} of ${fit.recognised} skills named have production evidence, ${fit.adjacent.length} are close, ${fit.none.length} are not on record.`,
    lead,
    body: body.join("\n"),
    noteLine: [
      `Fit against “${title}”: ${fit.strong.length} of ${fit.recognised} named skills shipped in production.`,
      level ? `  ${plain(level, 300)}` : "",
      fit.strong.length ? `  Shipped: ${labels(fit.strong, 6)}` : "",
      fit.adjacent.length ? `  Close: ${labels(fit.adjacent)}` : "",
      fit.none.length ? `  Not on record: ${labels(fit.none)}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    resume: fit.version ?? undefined,
  };
}

const SKILL_LINE = (h: Hit) =>
  h.level === "strong"
    ? `**${h.label}: yes.**${h.duration ? ` ${h.duration}.` : ""} Production evidence: ${h.evidence.map((e) => `[[${e}]]`).join(" ")}`
    : h.level === "adjacent"
      ? `**${h.label}: close, not the same.** ${h.note}`
      : `**${h.label}: not on record.** ${capital((h.note ?? "").replace(/^Not on record[.:]?\s*/, ""))}`.trim();
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const LEVEL_WORD = { strong: "production evidence", adjacent: "close, not the same", none: "not on record" } as const;
const LEVEL_SHORT = { strong: "yes, shipped in production", adjacent: "close, not the same", none: "not on record" } as const;

/** The fit check groups skills it treats alike ("PHP, Ruby or Scala"); a question about Ruby is
 * answered about Ruby, in the label's own spelling when it has one ("php" → "PHP"). */
function asAsked(hit: Hit, typed: string): Hit {
  if (!hit.label.includes(" or ")) return hit;
  const term = TERMS.find((t) => termId(t) === hit.id);
  if (!term) return hit;
  const names = hit.label.split(/, | or /);
  const said = [...typed.matchAll(new RegExp(term.re.source, term.re.flags.replace("g", "") + "g"))].map((m) => {
    const word = m[0].trim();
    return names.find((n) => n.toLowerCase() === word.toLowerCase()) ?? word[0].toUpperCase() + word.slice(1);
  });
  return said.length ? { ...hit, label: [...new Set(said)].join(" and ") } : hit;
}

/** Words that only frame a skill question ("has he worked with X?"), never its substance. */
const FRAME = new Set(
  "does did do has have had he his him is are was the and or in of on for a an with any what how much ever been really know knows knew use used uses using work worked works working experience experienced familiar skill skills good tell about can could level strong solid something anything like this that these those kind kinds sort sorts type types stuff things similar related etc maybe also please".split(
    " ",
  ),
);

const DURATION_WORDS = new Set("many year years yr yrs month months long duration since when time".split(" "));
const DURATION_ASK = /\b(?:how (?:many|long|much)|years?|months?|duration|since when)\b/i;

/** The skills a question names, in the words it used. */
const skillHits = (typed: string) => {
  const fit = analyze(typed);
  return [...fit.strong, ...fit.adjacent, ...fit.none].map((h) => asAsked(h, typed));
};

/** "Has he scaled Postgres beyond one node?": a skill on record, and something specific about it
 * that the skill list can't say. Returns the specific words, or nothing. */
function specificsAsked(typed: string, hits: Hit[]): string[] {
  const strong = hits.filter((h) => h.level === "strong");
  if (!strong.length) return [];
  let rest = typed;
  for (const t of TERMS) rest = rest.replace(new RegExp(t.re.source, t.re.flags.replace("g", "") + "g"), " ");
  const hasDurations = DURATION_ASK.test(typed) && strong.every((h) => Boolean(h.duration));
  return (rest.toLowerCase().match(/[a-z][a-z0-9+#-]*/g) ?? []).filter(
    (w) => w.length > 2 && !FRAME.has(w) && !(hasDurations && DURATION_WORDS.has(w)),
  );
}

/** A direct question about a named skill ("does he know Rust?"), answered from the fit list. */
export function skillTurn(typed: string): Draft | null {
  const hits = skillHits(typed);
  if (!hits.length) return null;
  const first = hits[0];
  const missing = hits.some((h) => h.level === "none");
  const q = plain(typed, 200);
  const extra = specificsAsked(typed, hits);
  const specific = extra.length > 0;

  return {
    kind: "chat",
    question: q,
    tools: [
      { kind: "Search", target: "skills/", note: `${hits.length} skill${hits.length > 1 ? "s" : ""} recognised` },
      ...[...new Set(hits.flatMap((h) => h.evidence))].slice(0, 2).map<Tool>((target) => ({ kind: "Read", target })),
    ],
    tldr: specific
      ? `${hits.map((h) => h.label).join(", ")}: on record. The specifics you asked about: not on record.`
      : hits.length === 1
        ? first.level === "strong" && first.duration
          ? `${first.label}: ${first.duration}.`
          : `${first.label}: ${LEVEL_SHORT[first.level]}.`
        : `${hits.length} skills checked.`,
    // One skill reads as a sentence; a list is for several. A missing one says where it was looked
    // for and offers to ask Akram, like any other question without an answer.
    body: [
      ...(hits.length === 1 && !specific ? [SKILL_LINE(first)] : LIST(hits.map(SKILL_LINE))),
      ...(missing && !specific ? ["", "Nothing in my résumés or project files mentions it. If it matters for the role, ask me directly."] : []),
      ...(specific ? ["", `**The specific part isn't on record:** “${plain(extra.join(" "), 80)}”. Ask me directly and I can answer it.`] : []),
    ].join("\n"),
    followUps: ["stack", "gaps"],
    step: { kind: "skill", text: q },
    noteLine: [
      hits.map((h) => `${h.label}: ${LEVEL_WORD[h.level]}.`).join(" "),
      specific ? ` Not on record: ${plain(extra.join(" "), 80)}.` : "",
    ].join(""),
    askAkram: specific || missing,
  };
}

/** A realistic posting that shows all three outcomes, for the "try an example" button. */
export const SAMPLE_POSTING = `Senior Full-Stack Engineer (remote, Europe)

We build B2B SaaS logistics software. You will own features end to end across a Vue or React, Node.js and TypeScript stack on PostgreSQL, deploy with Docker and GitHub Actions on AWS, and work directly with clients.

Requirements: 5+ years with TypeScript and SQL; REST APIs and webhooks; automated testing (Playwright or Jest); Kubernetes and Terraform are a plus; familiarity with Agile/Scrum.`;

/** The contact answer, for questions like "can I book a 30-minute call?". */
// The noun needs an article or a length before it ("a call", "a 30-minute call", "an intro"), so
// "does he have references I can call?" (call as a verb) is a question, not a request.
export const CALL_INTENT =
  /\b(?:book|schedule|set up|arrange|organi[sz]e|have|get)\b[^.?!]{0,30}?\b(?:an?|the|one|another|\d+\s*-?\s*min(?:ute)?s?)\s+(?:[\w-]+\s+){0,2}(?:call|meeting|interview|chat|intro)\b|\b(?:call|meet|interview|talk to)\s+(?:him|akram)\b/i;
export const minutesIn = (text: string) => {
  const m = /\b(\d{2})\s*-?\s*(?:min|mins|minutes?)\b/i.exec(text);
  return m ? Number(m[1]) : undefined;
};

/**
 * The deeper fit check as a turn: the grade and why, then each must-have with its verdict and the
 * record lines behind it, then the nice-to-haves (which never lower the grade). Lines Jev read as
 * not requirements (company, benefits) are left out.
 */
/** A posting's line as the visitor wrote it, safe inside Markdown: no link brackets, bold or code
 * marks, no list punctuation at the end. */
const posted = (text: string, max = 140) => {
  const clean = text.replace(/[[\]*`]+/g, " ").replace(/\s+/g, " ").replace(/[\s;,.]+$/, "").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

export function deepFitTurn(fit: DeepFit, title: string): Draft {
  const must = graded(fit.checked);
  const soft = fit.checked.filter((c) => c.kind === "must" && c.category === "soft");
  const nice = fit.checked.filter((c) => c.kind === "nice");
  const g = grade(fit.checked);
  const count = (list: Checked[], v: Checked["verdict"]) => list.filter((c) => c.verdict === v).length;
  const WORD = { shown: "Shown", close: "Close", none: "Not on record" } as const;
  const row = (c: Checked) => {
    const cites = [...new Set(c.lines.flatMap((s) => lineById(s.id)?.path ?? []))].map((p) => `[[${p}]]`).join(" ");
    return `- **${WORD[c.verdict]}:** ${posted(c.text)}${cites ? ` ${cites}` : ""}`;
  };
  const sorted = (list: Checked[]) => [...list].sort((a, b) => ({ shown: 0, close: 1, none: 2 })[a.verdict] - ({ shown: 0, close: 1, none: 2 })[b.verdict]);
  const why = g
    ? `${count(must, "shown")} of ${must.length} must-haves shown in my record, ${count(must, "close")} close, ${count(must, "none")} not on record.`
    : "No must-have requirements were found in that text.";
  const version = versions[fit.resume];
  return {
    kind: "fit",
    question: `Deeper check: ${title}`,
    tools: [
      { kind: "Search", target: "record", note: `${fit.checked.length} lines of the posting checked` },
      ...[...new Set(fit.checked.flatMap((c) => c.lines.flatMap((s) => lineById(s.id)?.path ?? [])))].slice(0, 3).map<Tool>((target) => ({ kind: "Read", target })),
    ],
    tldr: g ? `${GRADE_LABEL[g.grade]}. ${why}` : why,
    lead: [
      ...(g ? [`**Score: ${Math.round(g.score * 100)}%.** Must-have skills, level, degree and domain only: shown counts 1, close half, not on record 0.`, ""] : []),
      `Best fit for this role: [${version.label} résumé (PDF)](${version.pdf}).`,
      "",
      "An AI model (Jev) read each line against my record. It points at my own lines and never writes claims, but it can misread: check the evidence.",
    ].join("\n"),
    body: [
      ...(must.length ? ["## Must-haves", "", ...sorted(must).map(row), ""] : []),
      ...(nice.length ? ["## Nice to have", "", ...sorted(nice).map(row), ""] : []),
      ...(soft.length ? ["## Also asked, not graded", "", "Traits and ways of working: one line of a record can't settle them, so they don't count toward the grade.", "", ...sorted(soft).map(row)] : []),
    ].join("\n"),
    followUps: ["gaps", "salary", "contact"],
    step: { kind: "fit", title, terms: [], version: fit.resume },
    noteLine: [`Deeper check against “${title}”: ${g ? `${GRADE_LABEL[g.grade]}. ` : ""}${why}`, ...must.filter((c) => c.verdict === "none").map((c) => `  Not on record: ${posted(c.text, 90)}`)].join("\n"),
    resume: fit.resume,
    askAkram: must.some((c) => c.verdict !== "shown"),
  };
}
