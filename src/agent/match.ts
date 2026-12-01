// Question matching for the agent page. Pure and dependency-free so it can be tested on its own.
// People ask the same thing many ways ("what's his pay?", "salary expectations", "comp?"), so words
// are folded to one canonical form (synonyms, light stemming) before they are compared.
// A question is only answered when enough of its meaningful words are covered; otherwise the
// caller says "not on record" instead of guessing.

/** `title` and `asks` are example questions; `keywords` and `body` (the answer text) only support a match. */
export type Doc = { id: string; title: string; asks?: string[]; keywords: string; body?: string };
/** `example` is the closeness to the nearest example question, `coverage` the share of the question the answer knows. */
/** `reach` also counts the answer's own text, so a fact only stated there ("provider-agnostic gateway") still covers the question. */
export type Ranked = { id: string; score: number; coverage: number; reach: number; example: number; onTopic: boolean; inText: boolean; words: number };


export const STOP = new Set(
  // Filler that says nothing about the topic: "how does he USE Postgres", "his testing PRACTICE".
  "a an the is are was were be been he his him her she they their does do did can could would should what whats how which who whom where when why for of to in on and or with about has have had at my our we i you your it its this that these those any tell me please know like also ever just get got there than then so as by from if into out up not no yes more much many some akram use uses used using practice practices approach really actually kind sort thing things done doing show see find give area areas handle handles handled handling deal deals dealt work works worked working main current currently other others overall want wants wanted step steps make makes made stand way ways able need needs lot lots something anything everything someone anyone well still write writes wrote written tell said say says go going look looking ok okay fine familiar comfortable proficient walk through explain describe open stuff plz pls process prefer prefers preferred favorite favourite".split(
    " ",
  ),
);

// Words people use for the same idea. Left side folds into the right side.
const SYNONYMS: Record<string, string> = {};
const group = (canonical: string, ...words: string[]) => [canonical, ...words].forEach((w) => (SYNONYMS[w] = canonical));
group("salary", "pay", "paid", "compensation", "comp", "wage", "wages", "rate", "rates", "expectation", "expectations", "money", "earn", "cost", "charge", "charges", "hourly");
group("left", "leave", "leaving", "quit", "resign", "resigned", "departure", "fired", "laid", "layoff");
group("timezone", "zone", "tz", "utc", "gmt", "est", "pst", "cet", "overlap", "hours", "timezones", "morning", "mornings", "afternoon", "evening", "standup", "standups", "offset");
group("resume", "cv", "résumé", "resumes", "pdf", "curriculum");
group("kubernetes", "k8s", "helm");
group("postgres", "postgresql", "psql", "database", "databases", "db", "sql");
group("javascript", "js", "ecmascript");
group("typescript", "ts");
group("node", "nodejs", "node.js");
group("vue", "vuejs", "vue.js");
group("react", "reactjs", "react.js");
group("llm", "llms", "ai", "gpt", "chatgpt", "claude", "genai", "openai", "anthropic", "gemini", "model", "models");
group("gap", "gaps", "weakness", "weaknesses", "weak", "weakest", "worst", "struggle", "struggles", "lack", "lacks", "missing", "cons", "limitation", "limitations", "downside", "downsides", "risk", "risks", "concern", "concerns");
group("strength", "strengths", "strongest", "best", "good", "excels", "specialty", "specialise", "specialize", "pitch");
group("opensource", "oss", "contribute", "contributor", "contributions", "contribution", "pr", "prs");
group("contact", "reach", "email", "mail", "phone", "linkedin", "interview", "invite", "invitation", "schedule", "call", "hire", "hiring", "next", "book", "booking", "meeting", "meet", "calendar", "minute", "minutes", "slot");
group("code", "github", "repo", "repository", "repositories", "source", "sources", "link", "links", "url", "portfolio", "public");
group("incident", "outage", "outages", "bug", "failure", "failed", "mistake", "wrong", "postmortem", "problem", "challenge", "hardest", "difficult", "issue", "issues", "broke", "broken", "break", "crash", "crashed");
group("benchmark", "benchmarks", "numbers", "metrics", "performance", "speed", "fast", "faster", "latency", "measured");
group("stack", "technologies", "technology", "languages", "framework", "frameworks", "skills", "skillset");
group("editor", "ui", "interface", "timeline", "canvas", "studio", "edit", "edits", "editing", "tweak", "tweaks");
group("skill", "agentskills", "plugins", "plugin", "prompts");
group("senior", "junior", "seniority", "level", "mid", "years");
// "Postgres experience", "gen AI experience": a modifier that only decides when nothing else does.
group("experience", "experienced", "experiences", "expertise", "background");
group("remote", "relocate", "relocation", "onsite", "hybrid", "location", "based", "where");
// Places: "relocate to Germany", "standups from Berlin". Which answer they point to (where he
// is, or the time zone) is decided by the other words.
group(
  "place",
  "country", "countries", "city", "cities", "abroad", "europe", "european", "eu", "uk", "usa", "us", "america", "germany", "france", "netherlands",
  "spain", "italy", "portugal", "switzerland", "belgium", "sweden", "poland", "ireland", "canada", "dubai", "uae", "qatar", "saudi", "gulf",
  "berlin", "munich", "paris", "london", "amsterdam", "madrid", "lisbon", "zurich", "dublin", "warsaw", "stockholm", "toronto", "york", "tunis", "tunisia", "ghomrassen", "africa",
);
group("available", "availability", "start", "notice", "immediately", "asap");
group("education", "degree", "diploma", "university", "school", "graduated", "graduate", "eniso", "studies", "study", "studied", "studying", "master", "masters", "bachelor", "bachelors", "msc", "bsc");
group("deploy", "deploys", "deployed", "deploying", "deployment", "deployments", "release", "releases", "releasing");
group("client", "clients", "customer", "customers", "stakeholder", "stakeholders", "communication");
group("lead", "manager", "management", "managed", "team", "leader", "leadership", "manage");
group("test", "tests", "testing", "qa", "quality", "e2e", "playwright", "cypress", "vitest", "ci", "cd");

function stem(w: string): string {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

// Two-word names that mean something other than their parts: "agent skills" are not his tech
// stack, "soft skills" are about people.
const PHRASES: [RegExp, string][] = [
  [/\bagent skills?\b/g, "agentskills"],
  [/\bsoft skills?\b/g, "communication"],
  [/\bopen[- ]source\b/g, "opensource"],
  [/\btime ?zones?\b/g, "timezone"],
  [/\btech(?:nology)? stack\b/g, "stack"],
  // "Full stack" is a kind of engineer, "full-time" a contract type: neither is about "full".
  [/\bfull[- ]?stack\b/g, "fullstack"],
  [/\bfull[- ]?time\b/g, "fulltime"],
  [/\bpart[- ]?time\b/g, "parttime"],
  // "On-call" is a duty, not a phone call; no answer covers it, so it stays honestly unknown.
  [/\bon[- ]call\b/g, "oncall"],
  [/\b(?:us )?east(?:ern)? coast\b|\bus east\b|\bnew york time\b/g, "est"],
  [/\b(?:us )?west(?:ern)? coast\b|\bus west\b|\bpacific time\b/g, "pst"],
  [/\blives? in\b|\bliving in\b/g, "location"],
  [/\breal[- ]?time\b/g, "realtime"],
  [/\bgen[- ]?ai\b/g, "genai"],
  [/\bvibe[- ]?cod(?:e|ing)\b/g, "codingagent"],
  [/\bhow long has he been\b|\bhow many years\b/g, "experience"],
  [/\bper (?:hour|day)\b|\bday rate\b|\bhourly rate\b/g, "salary"],
  [/\bwhy (?:should|would) (?:we|i|you|anyone) hire\b|\belevator pitch\b|\bstands? out\b|\bselling points?\b/g, "strength"],
  [/\bcan(?:'|’)?t do\b|\bcannot do\b|\bweak spots?\b/g, "gap"],
  [/\bget in touch\b/g, "contact"],
  // Questions about this page itself are not about Akram's AI work.
  [/\bare you (?:an? )?(?:ai|bot|robot|chatbot|human|person|real|llm|gpt)\b/g, "aboutthispage"],
  [/\b(?:how|who)\b[^?.!]{0,30}\bthis (?:website|site|page|chat|bot|agent)\b|\bthis (?:website|site|page) (?:was |is )?(?:made|built|created|coded|powered|works?)\b/g, "aboutthispage"],
  // "Beyond one node" is about clusters, not Node.js.
  [/\b(?:one|single|two|multiple|many)\s+nodes?\b|\bnode (?:pools?|clusters?)\b/g, "cluster"],
  [/\brace conditions?\b/g, "race"],
  // Product names, not "code" or "Claude" the model.
  [/\bclaude code\b|\bopencode\b|\bcoding agents?\b/g, "codingagent"],
  // Name and identity questions. The name itself is filler elsewhere, so the whole question
  // folds into one token that the intro answer owns. Covers typos and the Tunisian "chkoun" (who).
  [
    /\b(?:who(?:['’]s| is| are| r) (?:akram|akrem|you|u)|what(?:['’]s|s| is) (?:your|ur) name|tell me about yourself|introduce yourself|how is (?:akram|akrem)|(?:are you|is this) (?:akram|akrem)|who is this|who am i talking to|chkoun|chkon|shkoun|shkon)\b/g,
    "intro",
  ],
];

/** Meaningful words of a text, folded to canonical form. */
export function tokens(text: string): string[] {
  const out: string[] = [];
  // "2.6×" in an answer is typed "2.6x".
  const words = PHRASES.reduce((t, [re, to]) => t.replace(re, to), text.toLowerCase().replace(/(\d)\s*×/g, "$1x"))
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9+#.]+/);
  for (const raw of words) {
    const w = raw.replace(/^\.+|\.+$/g, "");
    // Bare numbers ("30 minutes", "5 years") never decide the topic.
    if (w.length < 2 || STOP.has(w) || /^\d+$/.test(w)) continue;
    // "experiences" and "databases" fold like "experience" and "database".
    out.push(SYNONYMS[w] ?? SYNONYMS[stem(w)] ?? stem(w));
  }
  return out;
}

// ---------- Typos ----------
// "availble", "kubernets", "lakrimossa": a word the answers don't know is corrected to the closest
// word they do know, when it is one edit away (two for long words) and starts with the same letter.
// Words the caller protects (real skill names such as "Scala") are never corrected, so an unknown
// skill stays unknown instead of becoming a confident wrong answer ("scala" -> "scale").

/** Edit distance with adjacent swaps, giving up past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

export type MatchOptions = { protect?: (word: string) => boolean };

function corrected(word: string, vocab: Set<string>, protect?: (word: string) => boolean): string {
  if (vocab.has(word) || word.length < 5 || protect?.(word)) return word;
  const max = word.length >= 8 ? 2 : 1;
  let best = word;
  let bestD = max + 1;
  for (const v of vocab) {
    if (v[0] !== word[0]) continue;
    const dist = distance(word, v, max);
    if (dist < bestD) [best, bestD] = [v, dist];
  }
  return best;
}

// ---------- Ranking ----------
// Each prepared answer is a set of example questions (its title and the ways people ask it,
// asks.ts), plus keywords and its own text. A typed question is compared with each example on
// its own and takes the closest one (nearest neighbour), so one stray word in a long keyword list
// can no longer outvote a close example. Keywords and the answer text only support that.
// Rarer words count more (IDF over answers), and a word no answer knows counts most: it lowers
// every score, which is how "his favorite color" ends up honestly unanswered.

type Index = {
  docs: Doc[];
  examples: Set<string>[][];
  /** Words of the answer's own title and keywords: what it is about, not how people phrase it. */
  topic: Set<string>[];
  known: Set<string>[];
  body: Set<string>[];
  df: Map<string, number>;
  vocab: Set<string>;
};
const indexCache = new WeakMap<Doc[], Index>();

function indexOf(docs: Doc[]): Index {
  let index = indexCache.get(docs);
  if (index) return index;
  const examples = docs.map((d) => [d.title, ...(d.asks ?? [])].map((e) => new Set(tokens(e))).filter((e) => e.size));
  const keys = docs.map((d) => new Set(tokens(d.keywords)));
  const known = docs.map((_, i) => new Set([...examples[i].flatMap((e) => [...e]), ...keys[i]]));
  const body = docs.map((d) => new Set(tokens(d.body ?? "")));
  const df = new Map<string, number>();
  docs.forEach((_, i) => new Set([...known[i], ...body[i]]).forEach((t) => df.set(t, (df.get(t) ?? 0) + 1)));
  const topic = docs.map((d, i) => new Set([...tokens(d.title), ...keys[i]]));
  index = { docs, examples, known, topic, body, df, vocab: new Set(known.flatMap((k) => [...k])) };
  indexCache.set(docs, index);
  return index;
}

/**
 * Weights of the three signals, and when to answer: above `confident`, or above `likely` when
 * clearly ahead of the runner-up (by `clear`). Tuned on half of a held-out question set.
 */
export const TUNING = { example: 0.6, body: 0.6, confident: 0.45, likely: 0.35, clear: 0.15, ambiguous: 0.05, near: 0.8 };

/** Ranks prepared answers for a typed question. Best first; `score` and `coverage` are 0 to 1. */
export function rank(query: string, docs: Doc[], { protect }: MatchOptions = {}): Ranked[] {
  const ix = indexOf(docs);
  const q = [...new Set(tokens(query).map((t) => corrected(t, ix.vocab, protect)))];
  if (q.length === 0) return [];
  const idf = (t: string) => Math.log(1 + docs.length / Math.max(ix.df.get(t) ?? 0, 0.5));
  const w2 = (t: string) => idf(t) ** 2;
  const qNorm = q.reduce((n, t) => n + w2(t), 0);
  const covered = (set: Set<string>) => q.reduce((n, t) => n + (set.has(t) ? w2(t) : 0), 0) / qNorm;

  return docs
    .map((d, i) => {
      // Cosine between the question and its closest example.
      const example = Math.max(
        0,
        ...ix.examples[i].map((e) => {
          const shared = q.reduce((n, t) => n + (e.has(t) ? w2(t) : 0), 0);
          if (!shared) return 0;
          const eNorm = [...e].reduce((n, t) => n + w2(t), 0);
          return shared / Math.sqrt(qNorm * eNorm);
        }),
      );
      const coverage = covered(ix.known[i]);
      // Words only the answer text has still count, at a discount.
      const rare = (t: string) => ix.body[i].has(t) && (ix.df.get(t) ?? 0) <= 2;
      const reach = q.reduce((n, t) => n + (ix.known[i].has(t) || rare(t) ? w2(t) : ix.body[i].has(t) ? TUNING.body * w2(t) : 0), 0) / qNorm;
      const score = TUNING.example * example + (1 - TUNING.example) * reach;
      return { id: d.id, score, coverage, reach, example, onTopic: q.some((t) => ix.topic[i].has(t)), inText: q.some(rare), words: q.length };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * The prepared answer for a typed question, or null when nothing fits well enough. When another
 * answer scores almost as well, it comes back in `alts`, so the reply can say "or did you mean…"
 * instead of silently picking one.
 */
export function bestMatch(query: string, docs: Doc[], options?: MatchOptions): (Ranked & { alts: string[] }) | null {
  const [top, ...rest] = rank(query, docs, options);
  if (!top) return null;
  const lead = top.score - (rest[0]?.score ?? 0);
  // An answer needs a word of its own topic ("old" from "his old job" is not enough), unless the
  // question is nearly one of its example questions.
  if (!top.onTopic && !top.inText && (top.example < TUNING.near || top.words < 2)) return null;
  // Below `confident`: answer when the answer covers nearly the whole question (a tie then shows
  // "or did you mean"), or when it clearly leads and covers most of it.
  const likely = top.score >= TUNING.likely && (top.reach >= 0.9 || (lead >= TUNING.clear && top.coverage >= 0.5));
  if (top.score < TUNING.confident && !likely) return null;
  const alts = rest.filter((r) => r.score >= TUNING.likely && top.score - r.score <= TUNING.ambiguous).slice(0, 2).map((r) => r.id);
  return { ...top, alts };
}
