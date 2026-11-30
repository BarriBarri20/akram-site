// Role fit check: reads a pasted job description and sorts the skills it names into what Akram
// has shipped in production ("strong"), what is close but not the same ("adjacent"), and what is
// "none" on record. Pure and dependency-free. Nothing here is generated: every entry is a fact
// Akram confirmed, and anything the list does not know is reported as unchecked, never as a match.

export type VersionId = "fullstack" | "backend" | "ai" | "video" | "fde";
export type Level = "strong" | "adjacent" | "none";

type Term = {
  label: string;
  re: RegExp;
  level: Level;
  /** Workspace files that back the claim (shown as citations). */
  evidence?: string[];
  /** For adjacent and none: what is on record instead. */
  note?: string;
  /** Résumé versions this term argues for (strong terms only). */
  versions?: VersionId[];
  /** An alternative ("Playwright or Jest"): not a gap when this shipped skill is also named. */
  orElse?: string;
  /** Seniority and years asked: shown as the level, not counted among the skills. */
  seniority?: true;
  /** Verified duration / period for this skill, when known on record. */
  duration?: string;
  /** A way of working, not software (client work, mentoring, languages): it can't be "shipped in
   * production", so the tag says it is on record instead. */
  practice?: true;
};

const ALL: VersionId[] = ["fullstack", "backend"];
const WEB: VersionId[] = ["fullstack"];
const BACK: VersionId[] = ["fullstack", "backend"];

export const TERMS: Term[] = [
  // ---- Production evidence
  { label: "TypeScript", re: /\btypescript\b/i, level: "strong", duration: "3+ years in production (Pingoware 2023–2026, Lakrimosa since Aug 2025)", evidence: ["skills/frontend.md"], versions: ALL },
  { label: "JavaScript", re: /\bjavascript\b|\becmascript\b|\bes6\b/i, level: "strong", duration: "3+ years in production (Pingoware 2023–2026, Lakrimosa, plus 2022–2023 freelance)", evidence: ["skills/frontend.md"], versions: ALL },
  { label: "Python", re: /\bpython\b/i, level: "strong", duration: "3+ years (Tunisie Telecom 2022, freelance 2022–2023, Haier HR at Pingoware)", evidence: ["projects/haier-hr.md"], versions: ["backend", "ai", "fullstack"] },
  { label: "SQL and PostgreSQL", re: /\bsql\b|\bpostgres(?:ql)?\b|\bplpgsql\b|\brelational databases?\b/i, level: "strong", duration: "3+ years in production (Mouraqib, Shopa, Haier HR, 2023–2026)", evidence: ["skills/postgres.md", "projects/mouraqib.md"], versions: BACK },
  // "Node.js", but not "one node" or "a node pool": a cluster node is not the runtime.
  { label: "Node.js", re: /\bnode\.?js\b|(?<!\b(?:one|single|two|three|multiple|many|each|per|\d+)\s)\bnode\b(?!\s*(?:pools?|clusters?)\b)/i, level: "strong", duration: "2–3 years in production (Shopa and Pingoware services)", evidence: ["projects/shopa.md"], versions: BACK },
  // Bare "vue" is also French for "view": not "en vue de", "point de vue", "une vue d'ensemble".
  { label: "Vue", re: /\bvue\.?js\b|(?<!\b(?:en|la|une|point de)\s+)\bvue\b(?!\s+d['’]ensemble)|\bpinia\b/i, level: "strong", duration: "3+ years in production (Mouraqib, Shopa, Haier HR, 2023–2026)", evidence: ["projects/mouraqib.md", "projects/haier-hr.md"], versions: WEB },
  { label: "React", re: /\breact(?:\.?js)?\b(?!\s+native)/i, level: "strong", duration: "~1.5 years (since Aug 2025 on Lakrimosa)", evidence: ["projects/lakrimosa.md", "skills/frontend.md"], versions: ["fullstack", "video"] },
  { label: "Django and Django REST", re: /\bdjango\b|\bdrf\b/i, level: "strong", duration: "3+ years (Tunisie Telecom 2022, freelance 2022–2023, Haier HR at Pingoware)", evidence: ["projects/haier-hr.md"], versions: ["backend", "fullstack"] },
  { label: "REST and partner APIs", re: /\brest(?:ful)?\b|\bapis?\b|\bapi design\b/i, level: "strong", duration: "3+ years in production (Mouraqib partner API, Haier HR, freelance Django REST)", evidence: ["skills/integrations.md"], versions: BACK },
  { label: "Webhooks", re: /\bwebhooks?\b/i, level: "strong", duration: "2–3 years in production (Mouraqib HMAC-signed webhooks, Shopa Meta webhooks)", evidence: ["projects/mouraqib.md"], versions: BACK },
  { label: "Real-time (WebSockets, SSE)", re: /\bweb\s?sockets?\b|\breal[- ]?time\b|\bserver[- ]sent events?\b|\bsse\b|\bevent[- ]driven\b/i, level: "strong", duration: "2–3 years in production (Shopa live-comment collector, Haier HR SSE)", evidence: ["skills/realtime.md"], versions: BACK },
  { label: "OAuth, JWT and RBAC", re: /\boauth\b|\bjwt\b|\bsso\b|\brbac\b|\bauthenticat\w+\b|\bauthori[sz]ation\b/i, level: "strong", evidence: ["projects/haier-hr.md", "skills/integrations.md"], versions: BACK },
  { label: "Supabase and row-level security", re: /\bsupabase\b|\brow[- ]level security\b|\brls\b|\bedge functions?\b/i, level: "strong", duration: "3+ years in production (Mouraqib and Shopa, 2023–2026)", evidence: ["projects/mouraqib.md"], versions: BACK },
  { label: "Docker and containers", re: /\bdocker\b|\bcontainers?\b|\bcontainerizat\w+\b/i, level: "strong", duration: "2–3 years in production (Pingoware and Lakrimosa)", evidence: ["skills/devops.md"], versions: ["backend", "fullstack"] },
  { label: "CI/CD and GitHub Actions", re: /\bci\s?\/?\s?cd\b|\bgithub actions\b|\bcontinuous (?:integration|delivery|deployment)\b/i, level: "strong", duration: "2–3 years in production (Pingoware CI/CD gates and Lakrimosa)", evidence: ["skills/testing.md"], versions: ALL },
  // "Celery, Django-Q or similar": a posting that accepts any job queue is met by Django-Q.
  { label: "Background jobs and task queues", re: /\bdjango[- ]q\b|\bbackground (?:jobs?|tasks?|workers?|processing)\b|\b(?:task|job) queues?\b|\bfiles? de t[âa]ches\b|\bt[âa]ches (?:asynchrones|de fond)\b/i, level: "strong", evidence: ["projects/haier-hr.md", "skills/postgres.md"], versions: BACK },
  // GitHub as a tool ("GitHub, Jira", "GitHub pour le versionnement"), not his profile ("his github url",
  // "github stars"), which the prepared answers cover.
  { label: "Git and GitHub", re: /\bgit\b|\bgithub\b(?=\s*(?:[,/;]|and\b|or\b|et\b|ou\b|pour\b|for (?:version|source|code)))|\bversion control\b|\bversionnement\b|\bcontr[ôo]le de version\b/i, level: "strong", evidence: ["skills/devops.md"], versions: ALL },
  { label: "Automated testing (Playwright, Cypress, Vitest)", re: /\bplaywright\b|\bcypress\b|\bvitest\b|\be2e\b|\bend[- ]to[- ]end\b|\bunit tests?\b|\bintegration tests?\b|\btest automation\b|\bautomated tests?\b|\btests? unitaires\b|\btests? d['’]int[ée]gration\b|\btests? automatis[ée]s?\b|\btests? de bout en bout\b/i, level: "strong", duration: "2–3 years in production (Shopa/Haier HR E2E gates, Mouraqib Vitest, 800+ Lakrimosa test files)", evidence: ["skills/testing.md"], versions: ALL },
  { label: "Google Cloud (Cloud Run)", re: /\bgcp\b|\bgoogle cloud\b|\bcloud run\b/i, level: "strong", duration: "~1.5 years (since Aug 2025, Lakrimosa parallel cloud renderer)", evidence: ["skills/devops.md", "projects/lakrimosa.md"], versions: ["backend", "video", "ai"] },
  { label: "Linux", re: /\blinux\b/i, level: "strong", evidence: ["skills/devops.md"], versions: BACK },
  { label: "Sentry", re: /\bsentry\b/i, level: "strong", evidence: ["skills/devops.md"], versions: BACK },
  { label: "LLM applications", re: /\bllms?\b|\bgenerative ai\b|\bgenai\b|\bopenai\b|\banthropic\b|\bprompt engineering\b|\blarge language models?\b|\bai (?:engineer|application)s?\b/i, level: "strong", duration: "~2 years in production (Haier HR and Lakrimosa)", evidence: ["skills/llm-apps.md", "projects/haier-hr.md"], versions: ["ai"] },
  { label: "MCP, tool calling and AI agents", re: /\bmcp\b|\bmodel context protocol\b|\btool calling\b|\bfunction calling\b|\bai agents?\b|\bagentic\b/i, level: "strong", duration: "~2 years in production (Haier HR OAuth 2.1 MCP server and Lakrimosa)", evidence: ["projects/haier-hr.md", "projects/lakrimosa.md"], versions: ["ai"] },
  { label: "Voice AI", re: /\bvoice (?:ai|agents?|interviews?|assistants?)\b|\bspeech[- ]to[- ]text\b|\btext[- ]to[- ]speech\b/i, level: "strong", duration: "~2 years in production (Haier HR AI voice interviews)", evidence: ["projects/haier-hr.md"], versions: ["ai"] },
  { label: "Video, Remotion and rendering", re: /\bremotion\b|\bvideo (?:rendering|generation|processing|editing|engine)s?\b|\b(?:media|multimedia|video|audio) (?:tools?|processing|pipelines?|editors?|software|engines?)\b|\bmultimedia\b|\bwebgl\b|\bshaders?\b|\blottie\b|\bmotion graphics\b/i, level: "strong", duration: "~1.5 years (since Aug 2025 on Lakrimosa and the Remotion PR)", evidence: ["skills/video.md", "projects/lakrimosa.md"], versions: ["video"] },
  { label: "Payments and money flows", re: /\bpayments?\b|\bstripe\b|\bbilling\b|\bfintech\b|\bsettlement\b/i, level: "strong", evidence: ["projects/mouraqib.md", "skills/integrations.md"], versions: ["backend", "fullstack"] },
  { label: "Meta, WhatsApp and social APIs", re: /\bgraph api\b|\bwhatsapp\b|\bfacebook\b|\binstagram\b|\btiktok\b|\bmeta (?:api|platform)\b/i, level: "strong", evidence: ["projects/shopa.md"], versions: ["fde"] },
  { label: "Multi-tenant SaaS", re: /\bsaas\b|\bmulti[- ]tenan\w+\b|\bb2b\b/i, level: "strong", evidence: ["projects/mouraqib.md"], versions: BACK },
  { label: "Offline-first PWAs", re: /\bpwa\b|\boffline[- ]first\b|\bservice workers?\b|\bprogressive web\b/i, level: "strong", evidence: ["projects/mouraqib.md"], versions: WEB },
  { label: "Tailwind, CSS and responsive UI", re: /\btailwind\b|\bcss\b|\bresponsive\b/i, level: "strong", evidence: ["skills/frontend.md"], versions: WEB },
  { label: "Working directly with clients", practice: true, re: /\bclients?\b|\bclient[- ]facing\b|\bcustomer[- ]facing\b|\bstakeholders?\b|\bforward[- ]deployed\b|\bsolutions? engineer\w*\b|\bcustomer success\b/i, level: "strong", evidence: ["profile.md"], versions: ["fde"] },
  { label: "Mentoring and code review", practice: true, re: /\bmentor\w*\b|\bcode reviews?\b|\bcoach\w*\b|\b(?:relectures?|revues?) de code\b/i, level: "strong", evidence: ["profile.md"], versions: ["backend", "fullstack"] },
  { label: "French, English and Arabic", practice: true, re: /\bfrench\b|\bfran[cç]ais\b|\barabic\b|\banglais\b|\barabe\b/i, level: "strong", evidence: ["profile.md"], versions: ["fde"] },
  { label: "Logistics and delivery", re: /\blogistics\b|\blast[- ]mile\b|\bcouriers?\b|\bparcels?\b|\bcash[- ]on[- ]delivery\b|\bfleet\b|\bshipments?\b/i, level: "strong", evidence: ["projects/mouraqib.md"], versions: BACK },

  // ---- Close, but not the same
  { label: "Redis", re: /\bredis\b/i, level: "adjacent", note: "Listed in his skills; no project case file covers it. Ask Akram for details." },
  { label: "Java", re: /\bjava\b(?!\s?script)/i, level: "adjacent", note: "Listed on the backend résumé; no production project on record. His production backends are Python and TypeScript." },
  { label: "AWS", re: /\baws\b|\bamazon web services\b|\bec2\b|\bs3\b|\blambda\b/i, level: "adjacent", note: "Not in production. He ran production on Google Cloud Run and holds the Azure AZ-900 certificate." },
  { label: "Azure", re: /\bazure\b/i, level: "adjacent", note: "Azure AZ-900 certificate only; no Azure production work on record." },
  { label: "Machine learning", re: /\bmachine learning\b|\bdeep learning\b|\btensorflow\b|\bpytorch\b|\bdata science\b|\bscikit\b/i, level: "adjacent", note: "Stanford Online machine learning course and TensorFlow/Keras listed; his production AI work is LLM applications, not model training." },
  { label: "Agile and Scrum", re: /\bagile\b|\bscrum\b|\bsprints?\b/i, level: "adjacent", note: "He worked in Kanban on GitHub Projects, not Scrum." },
  { label: "Senior level", seniority: true, re: /\bsenior\b|\bsr\.?\s+(?:software|full|back|front|engineer|developer)/i, level: "adjacent", note: "3+ years of production work (Aug 2023 to Oct 2026) plus freelance work in 2022 and 2023, as the main maintainer of production systems. Not a team lead." },
  { label: "Team leadership", re: /\b(?:team|tech(?:nical)?) lead\w*\b|\bpeople management\b|\bengineering manager\b|\bline manag\w+\b|\bleadership\b/i, level: "adjacent", note: "He mentored 2 interns and directed freelancers, but was not a team lead or manager." },
  { label: "Jest, Mocha or Selenium", re: /\bjest\b|\bmocha\b|\bselenium\b/i, level: "adjacent", note: "Vitest, Playwright and Cypress are on record; these are not.", orElse: "Automated testing (Playwright, Cypress, Vitest)" },
  { label: "Next.js", re: /\bnext\.?js\b/i, level: "adjacent", note: "React with Vite is on record; Next.js is not." },
  { label: "Monitoring and observability", re: /\bobservability\b|\bmonitoring\b|\bgrafana\b|\bprometheus\b|\bdatadog\b|\bopentelemetry\b|\bnew relic\b/i, level: "adjacent", note: "Sentry is on record; these tools are not." },
  { label: "Search engines", re: /\belasticsearch\b|\bopensearch\b|\bsolr\b|\balgolia\b/i, level: "adjacent", note: "Postgres full-text search is on record; these engines are not." },
  { label: "Mobile apps", re: /\bios\b|\bandroid\b|\bswift\b|\bkotlin\b|\breact native\b|\bflutter\b|\bnative mobile\b|\bmobile (?:development|apps?|applications?)\b|\bd[ée]veloppement mobile\b|\bapplications? mobiles?\b/i, level: "adjacent", note: "An offline-first PWA with barcode scanning is on record; native mobile apps are not." },

  { label: "Celery task queues", re: /\bcelery\b|\bflower\b/i, level: "adjacent", note: "Background jobs with Django-Q are on record (Haier HR); Celery is not.", orElse: "Background jobs and task queues" },
  { label: "Bootstrap", re: /\bbootstrap\b/i, level: "adjacent", note: "Tailwind CSS is on record; Bootstrap is not." },
  { label: "jQuery", re: /\bjquery\b/i, level: "adjacent", note: "JavaScript and TypeScript with Vue 3 and React are on record; jQuery is not." },
  // The tool, not the company: "GitLab's codebase", "join GitLab".
  { label: "GitLab", re: /(?<!\b(?:at|join|joining)\s+)\bgitlab\b(?!['’]s\b)/i, level: "adjacent", note: "GitHub and GitHub Actions are on record; GitLab is not." },
  { label: "Jira", re: /\bjira\b|\bconfluence\b/i, level: "adjacent", note: "He tracked work in Kanban on GitHub Projects; Jira is not on record." },

  // ---- Not on record
  { label: "HTMX", re: /\bhtmx\b/i, level: "none", note: "Not on record. His frontends are Vue 3 and React." },
  { label: "Kubernetes", re: /\bkubernetes\b|\bk8s\b|\bhelm\b/i, level: "none", note: "Not on record. Docker and Cloud Run are." },
  { label: "Infrastructure as code", re: /\bterraform\b|\bansible\b|\bpulumi\b|\bcloudformation\b/i, level: "none", note: "Not on record." },
  // "Go" only where it is the language: in a list ("Python, Go, Rust", as postings write it), beside
  // another language ("Go or Rust"), or after a word that takes one ("used Go", "in Go"). Always
  // capitalised, so "can he go remote?" stays unmatched.
  {
    label: "Go",
    re: /(?:^|[,/(:•·|]\s*)Go\s*(?:[,/).;|]|$)|\bGo\s+(?:or|and)\s+[A-Z]|\b[A-Z][\w#+]*,?\s+(?:or|and)\s+Go\b(?![-\w])|\b(?:in|with|use[ds]?|using|know[sn]?|knew|learn(?:ed|ing)?|written in)\s+Go\b(?![-\w])|\bgolang\b/m,
    level: "none",
    note: "Not on record.",
  },
  { label: "Rust or C++", re: /\brust\b|\bc\+\+/i, level: "none", note: "Not on record." },
  { label: "C# and .NET", re: /\bc#|\.net\b|\bdotnet\b|\basp\.net\b/i, level: "none", note: "Not on record." },
  { label: "PHP, Ruby or Scala", re: /\bphp\b|\blaravel\b|\bruby\b|\brails\b|\bscala\b/i, level: "none", note: "Not on record." },
  { label: "Angular or Spring", re: /\bangular\b|\bspring(?: boot)?\b/i, level: "none", note: "Not on record." },
  { label: "RAG and vector search", re: /\brag\b|\bembeddings?\b|\bvector (?:db|database|search|store)s?\b|\bpinecone\b|\bpgvector\b|\blangchain\b/i, level: "none", note: "Not on record: no RAG or vector search. Haier HR search is Postgres full-text. His LLM work is MCP, voice and routing through one provider-agnostic gateway." },
  { label: "GraphQL or gRPC", re: /\bgraphql\b|\bgrpc\b|\bapollo\b/i, level: "none", note: "Not on record. REST and webhooks are." },
  { label: "NoSQL databases", re: /\bmongo(?:db)?\b|\bcassandra\b|\bdynamodb\b|\bnosql\b/i, level: "none", note: "Not on record. PostgreSQL is." },
  { label: "Data engineering (Kafka, Spark, Airflow)", re: /\bkafka\b|\bspark\b|\bairflow\b|\bsnowflake\b|\bbigquery\b|\bdbt\b|\betl\b|\bdata warehouse\b/i, level: "none", note: "Not on record. The closest is Shopa's event pipeline." },
];

/**
 * `\b` in a JavaScript regex only counts ASCII letters as word characters, so in French postings
 * "prévue" held a word "vue" and "Jira prévue" read as Vue. This rewrites every `\b` as the same
 * boundary over all letters and digits (Unicode), and adds the `u` flag it needs.
 */
export function unicodeWords(re: RegExp): RegExp {
  const w = "[\\p{L}\\p{N}_]";
  const boundary = `(?:(?<=${w})(?!${w})|(?<!${w})(?=${w}))`;
  // An even run of backslashes before "b" is escaped text; an odd one is the boundary.
  const source = re.source.replace(/(?<!\\)((?:\\\\)*)\\b/g, (_, slashes: string) => slashes + boundary);
  return new RegExp(source, re.flags.includes("u") ? re.flags : re.flags + "u");
}
for (const t of TERMS) t.re = unicodeWords(t.re);

export type Hit = { id: string; label: string; level: Level; evidence: string[]; note?: string; duration?: string; practice?: true };
export type Fit = {
  /** Level asked (senior, years), kept apart so "13 of 18 skills" counts skills only. */
  seniority: Hit[];
  strong: Hit[];
  adjacent: Hit[];
  none: Hit[];
  /** Best-fitting résumé version, or null when nothing recognised. */
  version: VersionId | null;
  recognised: number;
};

/**
 * A stable 4-character id per skill (a hash of its label), so a fit result can travel in a short
 * link without the posting itself. Renaming a label changes its id; old links then drop that skill.
 */
export function termId(t: Pick<Term, "label">): string {
  let h = 0x811c9dc5;
  for (const ch of t.label) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(36).slice(-4).padStart(4, "0");
}

/** True when a typed message is long enough that it is a job description, not a question. */
export const looksLikePosting = (text: string) => text.length >= 220 || text.trim().split("\n").length >= 4;

function toFit(terms: (Term & { id?: string })[], version: VersionId | null): Fit {
  // "Playwright or Jest": Jest is no gap when Playwright is named and shipped.
  const named = new Set(terms.map((t) => t.label));
  const hit = (t: Term & { id?: string }): Hit => ({
    id: t.id ?? termId(t),
    label: t.label,
    level: t.level,
    evidence: t.evidence ?? [],
    note: t.note,
    ...(t.duration && { duration: t.duration }),
    ...(t.practice && { practice: true as const }),
  });
  const kept = terms.filter((t) => !(t.orElse && named.has(t.orElse)));
  const hits = kept.filter((t) => !t.seniority).map(hit);
  return {
    seniority: kept.filter((t) => t.seniority).map(hit),
    strong: hits.filter((h) => h.level === "strong"),
    adjacent: hits.filter((h) => h.level === "adjacent"),
    none: hits.filter((h) => h.level === "none"),
    version,
    recognised: hits.length,
  };
}

/**
 * "5+ years", "3-5 years", "at least 4 yrs": the largest minimum the posting asks for, compared
 * with the 3+ years on record. Carried in links as "y5".
 */
const ON_RECORD_YEARS = 3;
// French too: "au moins 3 ans", "3 à 5 années".
const YEARS = unicodeWords(/\b(\d{1,2})(?:\s*(?:-|–|to|à)\s*\d{1,2})?\s*\+?\s*(?:years?|yrs?|ans|ann[ée]es)\b/gi);

function yearsTerm(n: number): Term & { id: string } {
  const label = `${n}+ years`;
  return n <= ON_RECORD_YEARS
    ? { id: `y${n}`, label, re: YEARS, level: "strong", seniority: true, evidence: ["profile.md"], note: "3+ years of production work on record (Aug 2023 to Oct 2026)." }
    : { id: `y${n}`, label, re: YEARS, level: "adjacent", seniority: true, note: "3+ years of production work on record (Aug 2023 to Oct 2026), plus freelance work in 2022 and 2023." };
}

function yearsAsked(posting: string): number | null {
  const asked = [...posting.matchAll(YEARS)].map((m) => Number(m[1])).filter((n) => n >= 1 && n <= 15);
  return asked.length ? Math.max(...asked) : null;
}

/** Rebuilds a fit result from skill ids (from a shared link). Unknown ids are dropped. */
export function fitFromIds(ids: string[], version: VersionId | null): Fit {
  const wanted = new Set(ids);
  const years = ids.map((id) => /^y(\d{1,2})$/.exec(id)).find(Boolean);
  const terms: Term[] = years ? [yearsTerm(Number(years[1]))] : [];
  return toFit([...terms, ...TERMS.filter((t) => wanted.has(termId(t)))], version);
}

/**
 * Which of a posting's skills (by id) a text talks about, each at the level the fit check gives
 * it: "your posting asks for PostgreSQL: shipped in production". Years asked count when the text
 * states years of experience. Citations ([[skills/postgres.md]]) are not read as mentions.
 */
export function mentioned(ids: string[], text: string): Hit[] {
  const prose = text.replace(/\[\[[^\]]*\]\]/g, "");
  const byId = new Map(TERMS.map((t) => [termId(t), t]));
  const fit = fitFromIds(ids, null);
  return [...fit.seniority, ...fit.strong, ...fit.adjacent, ...fit.none].filter((h) => {
    if (/^y\d/.test(h.id)) return /\b\d+\+?\s*years?\b/i.test(prose);
    const t = byId.get(h.id);
    return !!t && new RegExp(t.re.source, t.re.flags.replace("g", "")).test(prose);
  });
}

export function analyze(posting: string): Fit {
  const years = yearsAsked(posting);
  const matched = [...(years ? [yearsTerm(years)] : []), ...TERMS.filter((t) => t.re.test(posting))];

  const scores = new Map<VersionId, number>();
  for (const t of matched) {
    if (t.level !== "strong") continue;
    for (const v of t.versions ?? []) scores.set(v, (scores.get(v) ?? 0) + 1);
  }
  // The role named in the posting counts most: a title that says "backend" should not land on the AI résumé.
  const titled: [VersionId, RegExp][] = [
    ["fullstack", /\bfull[- ]?stack\b|\bproduct engineer\b/i],
    ["backend", /\bback[- ]?end\b|\bplatform engineer\b|\bapi engineer\b/i],
    ["ai", /\bai engineer\b|\bllm\b|\bmachine learning engineer\b|\bagents?\b/i],
    ["video", /\bvideo\b|\bmotion\b|\bcreative (?:tech|developer)\b|\bremotion\b/i],
    ["fde", /\bforward[- ]deployed\b|\bsolutions? engineer\b|\bfounding engineer\b|\bcustomer engineer\b/i],
  ];
  for (const [v, re] of titled) if (re.test(posting)) scores.set(v, (scores.get(v) ?? 0) + 3);
  // Ties go to the order below, so a generic posting lands on the full-stack résumé.
  const order: VersionId[] = ["fullstack", "backend", "ai", "video", "fde"];
  let version: VersionId | null = null;
  for (const v of order) if ((scores.get(v) ?? 0) > (version ? scores.get(version) ?? 0 : 0)) version = v;

  return toFit(matched, version);
}
