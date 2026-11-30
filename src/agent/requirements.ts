// A pasted job posting, split into the lines a recruiter would check one by one, and the grade
// that comes from checking them against Akram's record (api/fit.ts asks Jev about each line).
// Pure: no network here.
import type { Shown } from "./record.ts";
import { unicodeWords } from "./fit.ts";

export type Requirement = {
  text: string;
  /** The heading the line sits under ("Nice to have", "Requirements"), if any. */
  heading: string;
};

/** What Jev said about one line of the posting. */
export type Category = "hard" | "soft" | "level" | "degree" | "domain" | "language";

export type Checked = {
  text: string;
  /** must: a requirement; nice: a bonus; other: not a requirement (company, values, duties, benefits). */
  kind: "must" | "nice" | "other";
  /** Soft skills are listed but never graded: a record can't settle "a product mindset". */
  category: Category;
  verdict: "shown" | "close" | "none";
  /** The record lines that show it (or show something close). */
  lines: Shown[];
};

export const MAX_REQUIREMENTS = 40;
const MAX_LINE = 300;

/** "Nice to have", "Bonus points", "Preferred" (and French "est un plus", "un atout", "souhaité"):
 * the lines under it are not must-haves. */
export const NICE = unicodeWords(
  /\b(?:nice[- ]to[- ]haves?|bonus|preferred|a plus|is a plus|are a plus|plus if|ideally|desirable|good to have|(?:est|serait) un plus|un atout|souhait[ée]e?s?|appr[ée]ci[ée]e?s?|id[ée]alement)\b/i,
);

// A heading: short, no sentence end, often with a colon ("Requirements:", "What you'll bring").
const HEADING = /^(?:#+\s*)?[A-Z][^.!?]{0,60}:?$/;

/**
 * Splits a posting into lines to check: bullets as they are, long paragraphs into sentences.
 * Headings are kept as context for the lines under them, never checked themselves.
 */
export function splitPosting(posting: string): Requirement[] {
  const out: Requirement[] = [];
  let heading = "";
  for (const raw of posting.split("\n")) {
    const line = raw.replace(/^\s*(?:[-*•·▪◦]|\d+[.)])\s*/, "").trim();
    if (!line) continue;
    const bullet = line !== raw.trim();
    if (!bullet && HEADING.test(line) && line.split(/\s+/).length <= 7) {
      heading = line.replace(/:$/, "");
      continue;
    }
    // "Requirements: 5+ years of TypeScript; SQL." keeps its lead-in as the heading.
    const lead = /^([A-Z][\w '’/-]{2,40}):\s+(.+)$/.exec(line);
    const body = lead ? lead[2] : line;
    const under = lead ? lead[1] : heading;
    // "TypeScript and SQL; REST APIs; automated testing": a semicolon always separates requirements,
    // a sentence end does in a long paragraph.
    const pieces = body.split(/(?<=;)\s+/).flatMap((part) => (part.length > 160 ? part.split(/(?<=[.!?])\s+(?=[A-Z0-9])/) : [part]));
    for (const piece of pieces) {
      const text = piece.trim().slice(0, MAX_LINE);
      if (text.split(/\s+/).length >= 2 && text.length >= 8) out.push({ text, heading: under });
    }
  }
  return out.slice(0, MAX_REQUIREMENTS);
}

export type Grade = "strong" | "good" | "partial" | "weak";
export const GRADE_LABEL: Record<Grade, string> = { strong: "Strong fit", good: "Good fit", partial: "Partial fit", weak: "Weak fit" };

/** The must-haves the grade counts: everything but soft skills. */
export const graded = (checked: Checked[]) => checked.filter((c) => c.kind === "must" && c.category !== "soft");

/**
 * The grade, from graded must-haves only: shown counts 1, close counts 0.5, not on record 0, over
 * their number. 80% or more is strong, 60% good, 40% partial, below that weak. Nice-to-haves and
 * soft skills never lower it. No graded must-haves means no grade.
 */
export function grade(checked: Checked[]): { grade: Grade; score: number; must: number } | null {
  const must = graded(checked);
  if (!must.length) return null;
  const score = must.reduce((s, c) => s + (c.verdict === "shown" ? 1 : c.verdict === "close" ? 0.5 : 0), 0) / must.length;
  const g: Grade = score >= 0.8 ? "strong" : score >= 0.6 ? "good" : score >= 0.4 ? "partial" : "weak";
  return { grade: g, score, must: must.length };
}

/** What POST /api/fit returns for a posting's lines (see api/fit.ts), and what the page renders. */
export type DeepFit = {
  checked: Checked[];
  /** The résumé version Jev picks for the posting. */
  resume: import("./fit.ts").VersionId;
};
