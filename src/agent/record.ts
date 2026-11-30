// Akram's record, one fact line at a time: every line of his workspace files, with the file and
// section it sits in. When no prepared answer fits a typed question, the server (api/route.ts)
// searches these lines and asks Jev whether one of the best few answers it. The page then quotes
// that line as written, citing its file, so even this kind of answer is never generated.
import MiniSearch from "minisearch";
import { STOP } from "./match.ts";
import { fileLabel, files } from "./workspace.ts";

export type RecordLine = {
  /** "projects/shopa.md#k3x9qa": the file and a hash of the line's text, so a share link keeps
   * quoting the same line when other lines of the file change. */
  id: string;
  /** "projects/shopa.md#4": the file and the line's place in it, the id older links used. */
  at: string;
  path: string;
  /** "Shopa · Results": where the line sits, which gives a short line its subject. */
  section: string;
  /** Plain text, for search and for Jev. */
  text: string;
  /** The line as written, with its [[file]] citations, for the page. */
  md: string;
  /** What a project is ("Delivery and cash-on-delivery SaaS"), so "the delivery app's stack"
   * finds its Stack line. Search only. */
  about: string;
};

// House rules and reader styles describe the assistant, not Akram. "Skills shown here: …" lines
// only link other files.
const SKIP_FILE = /^(?:AGENTS\.md|subagents\/)/;
const SKIP_LINE = /^Skills shown here:/;
const MIN_LENGTH = 25;

/** FNV-1a of the text, in base 36: six characters, the same in the browser and on the server. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36).padStart(6, "0").slice(-6);
}

const plainText = (md: string) =>
  md
    .replace(/\[\[([^\]]+)\]\]/g, (_, path: string) => fileLabel(path))
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`_]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export const lines: RecordLine[] = files
  .filter((f) => f.body && !SKIP_FILE.test(f.path))
  .flatMap((f) => {
    const out: RecordLine[] = [];
    let about = "";
    let title = "";
    let section = "";
    for (const raw of f.body!.split("\n")) {
      const heading = /^(#+)\s+(.*)/.exec(raw);
      if (heading) {
        if (heading[1].length === 1) [title, section] = [plainText(heading[2]), ""];
        else section = plainText(heading[2]);
        continue;
      }
      const md = raw.replace(/^\s*[-*>]\s+/, "").trim();
      const text = plainText(md);
      if (text.length < MIN_LENGTH || SKIP_LINE.test(text)) continue;
      if (!out.length && f.path.startsWith("projects/")) about = text;
      let id = `${f.path}#${hash(text)}`;
      // The same sentence twice in one file: the second gets its place too.
      if (out.some((l) => l.id === id)) id += `-${out.length}`;
      out.push({ id, at: `${f.path}#${out.length}`, path: f.path, section: [title, section].filter(Boolean).join(" · "), text, md, about });
    }
    return out.map((l) => ({ ...l, about }));
  });

/** A line by its id, or by its place (`at`) for links made before ids were hashes. */
export const lineById = (id: string) => lines.find((l) => l.id === id) ?? lines.find((l) => l.at === id);

/** A line shown as an answer, and the part of it (a clause, see `clauses`) that answers exactly. */
export type Shown = { id: string; span?: number };

/** The parts of a line a question can point at: "designed for concurrent live sales" |
 * "near-continuous uptime." Split at commas, semicolons and sentence ends, never inside brackets,
 * links or code. */
export function clauses(line: RecordLine): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  // A line's own bold labels ("**Pingoware**,") would cross clause bounds; clauses go without.
  const md = line.md.replace(/\*\*/g, "");
  for (let i = 0; i < md.length; i++) {
    const c = md[i];
    if (c === "[" || c === "(") depth++;
    else if ((c === "]" || c === ")") && depth > 0) depth--;
    else if (depth === 0 && /[,;.]/.test(c) && md[i + 1] === " " && !/\d/.test(md[i - 1] ?? "")) {
      out.push(md.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
  out.push(md.slice(start).trim());
  return out.filter(Boolean);
}

/** The clauses as plain text, for Jev. */
export const clauseTexts = (line: RecordLine) => clauses(line).map(plainText);

/** The line's Markdown with the answering clause in bold, when there is one to point at: a line
 * of one clause, a clause that is most of the line, or one holding a link or citation (which bold
 * can't wrap) is shown as written. */
export function marked({ id, span }: Shown): string | null {
  const line = lineById(id);
  if (!line) return null;
  const parts = clauses(line);
  const part = span === undefined ? undefined : parts[span];
  if (!part || parts.length < 2 || part.length > 0.7 * parts.join(" ").length || /[[`]/.test(part)) return line.md;
  const tail = /[,;.]$/.test(part) ? part.slice(-1) : "";
  return parts.map((p, i) => (i === span ? `**${tail ? part.slice(0, -1) : part}**${tail}` : p)).join(" ");
}

// The answer matcher's word folding is tuned to pick a topic ("interview" means booking a call,
// numbers never decide). Facts need plainer folding: years and counts stay, "interviewed" meets
// "interview", "optimisation" meets "optimized".
const WORDS: Record<string, string> = { internship: "intern", internships: "intern", graduate: "gradu" };
function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => WORDS[w] ?? w.replace(/iz/g, "is").replace(/(?<=.{4})(?:ations?|ated|ating|ings?|ed|es|s)$/, ""));
}

// Built on the first search: only the server searches, the page just looks lines up by id.
let built: MiniSearch<RecordLine> | null = null;
function index() {
  if (built) return built;
  built = new MiniSearch<RecordLine>({
    fields: ["text", "section", "about"],
    tokenize: words,
    processTerm: (term) => term,
    searchOptions: {
      tokenize: words,
      processTerm: (term) => term,
      prefix: (term) => term.length >= 4,
      fuzzy: (term) => (term.length >= 6 ? 0.2 : false),
      boost: { text: 1, section: 0.5, about: 0.3 },
      combineWith: "OR",
    },
  });
  built.addAll(lines);
  return built;
}

/** The lines that share the most words with a question, best first. Many are only loosely
 * related: Jev decides whether any of them actually answers it. */
export function searchRecord(question: string, max = 8): RecordLine[] {
  return index()
    .search(question)
    .slice(0, max)
    .map((r) => lineById(String(r.id)))
    .filter((l): l is RecordLine => !!l);
}
