// Who is reading, guessed from what they do first and shown so they can change it: a pasted job
// posting means hiring, a technical first question means interview prep, a shared link means a
// manager reviewing. The guess only changes what is suggested next; the answers are the same
// for everyone. Their job posting ("role") is kept as its title and skill ids, never its text,
// and ties each answer back to it.
import { versions } from "../versions.ts";
import { mentioned, type Hit, type Level, type VersionId } from "./fit.ts";
import type { Draft } from "./turns.ts";

export type Persona = "hiring" | "engineer" | "manager";
/** What the visitor picked themselves; "none" turns tailoring off. */
export type Choice = Persona | "none";
export type Role = { title: string; terms: string[]; version: VersionId | null };

export const PERSONAS: Record<Persona, { menu: string; tailored: string; picks: string[]; call: boolean }> = {
  hiring: { menu: "Hiring for a role", tailored: "hiring", picks: ["gaps", "salary"], call: true },
  engineer: {
    menu: "Preparing a technical interview",
    tailored: "a technical interview",
    picks: ["settlement", "postgres", "incident", "testing", "bench"],
    call: false,
  },
  manager: { menu: "Reviewing a shared conversation", tailored: "reviewing a shared conversation", picks: ["gaps", "dispatch"], call: true },
};
export const PERSONA_IDS = Object.keys(PERSONAS) as Persona[];

export const LEVEL_TAG: Record<Level, string> = { strong: "shipped in production", adjacent: "close, not the same", none: "not on record" };
/** The tag for one requirement: a way of working (client work, mentoring) is on record, not shipped. */
export const levelTag = (h: Pick<Hit, "level" | "practice">) => (h.level === "strong" && h.practice ? "on record in his work" : LEVEL_TAG[h.level]);

/** The posting's skills an answer talks about. A fit check is the comparison itself, and a non-answer has nothing to compare. */
export function roleTags(role: Role | null, turn: Draft): Hit[] {
  if (!role || turn.kind !== "chat") return [];
  return mentioned(role.terms, `${turn.tldr}\n${turn.body}`);
}

/** "Tailored for hiring: Senior Full-Stack Engineer", or null when nothing is tailored. */
export function tailoredLine(persona: Persona | null, role: Role | null): string | null {
  if (persona) return `Tailored for ${PERSONAS[persona].tailored}${role ? `: ${role.title}` : ""}`;
  return role ? `Tailored for: ${role.title}` : null;
}

const ROLE_KEY = "agent-role";
const CHOICE_KEY = "agent-persona";

export function loadRole(): Role | null {
  try {
    const r = JSON.parse(localStorage.getItem(ROLE_KEY) ?? "null");
    if (!r || typeof r.title !== "string" || !Array.isArray(r.terms)) return null;
    return { title: r.title.slice(0, 120), terms: r.terms.filter((t: unknown) => typeof t === "string"), version: r.version in versions ? r.version : null };
  } catch {
    return null;
  }
}

export function loadChoice(): Choice | null {
  try {
    const c = localStorage.getItem(CHOICE_KEY);
    return c === "none" || (c && c in PERSONAS) ? (c as Choice) : null;
  } catch {
    return null;
  }
}

/** Keeps (or with null, forgets) a value in this browser; private mode keeps it for the visit. */
function keep(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}
export const storeRole = (role: Role | null) => keep(ROLE_KEY, role && JSON.stringify(role));
export const storeChoice = (choice: Choice | null) => keep(CHOICE_KEY, choice);
