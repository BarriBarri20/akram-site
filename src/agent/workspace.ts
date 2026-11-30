// The files in Akram's workspace. Profile, skills and résumé facts are built from ../data and
// ../versions; the project case files share one structure (Problem, My role, Decisions, Results,
// Stack) so they read side by side. Everything here is fact Akram confirmed: never add a claim.
import { earlier, education, extras, habits, profile } from "../data.ts";
import { VERSION_IDS, versions } from "../versions.ts";

export type WsFile = {
  path: string;
  /** Markdown body. PDFs carry an href instead. */
  body?: string;
  href?: string;
};

const md = (...lines: string[]) => lines.join("\n");

const resumeFile = (id: (typeof VERSION_IDS)[number]) => `resume/${versions[id].label.toLowerCase().replace(/[^a-z]+/g, "-")}.pdf`;

const AGENTS = md(
  "# AGENTS.md",
  "",
  "Rules for the assistant in this workspace.",
  "",
  "- Answer only from the files here, and cite the file behind every claim.",
  "- If the files don't cover a question, say **not on record**, then point to the closest real evidence.",
  "- Never round numbers up. Never invent titles, dates or employers.",
  "- I was not a lead or a manager. I reported to the CTO and made many technical decisions.",
  "- Salary, notice periods and contract terms are not on record: send the person to Akram.",
  "- Two reader styles: [[subagents/recruiter.md]] and [[subagents/tech-lead.md]].",
);

const RECRUITER = md(
  "# subagents/recruiter.md",
  "",
  "Answers for recruiters and HR.",
  "",
  "- Lead with logistics: availability, location and time zone, languages, the right résumé.",
  "- Three or four sentences. No jargon.",
  "- End with the matching PDF from `resume/`.",
);

const TECH_LEAD = md(
  "# subagents/tech-lead.md",
  "",
  "Answers for engineering leads.",
  "",
  "- Lead with the system: what it does, the decisions behind it, then the numbers.",
  "- Name the stack, and link the case file in `projects/`.",
);

const CHESS = md(
  "# Chess",
  "",
  "Chess is how I switch off. Add me on either site and send a challenge. Two public accounts, both opened in 2024:",
  "",
  "- **Chess.com:** [GMLakreme](https://www.chess.com/member/GMLakreme)",
  "- **Lichess:** [akrambgh](https://lichess.org/@/akrambgh)",
  "",
  "The site reads my current ratings from both sites' public APIs; the numbers are not copied into these files, so nothing here goes stale. GMLakreme is a username, not a title: no FIDE title is on file.",
);

const PROFILE = md(
  `# ${profile.name}`,
  "",
  `Full-stack software engineer in ${profile.place} (UTC+1). Available from January 2027 for remote work, a hybrid role in Tunisia, or relocation.`,
  "",
  "## Experience",
  "",
  "- **Pingoware**, Aug 2023 to Oct 2026. Remote; part-time while studying, full-time from Feb 2024. A small team: me working with an AI assistant, plus interns at times, reporting to the CTO. Production work at [Pingoware](https://pingoware.com) on [[projects/mouraqib.md]], [[projects/shopa.md]] and [[projects/haier-hr.md]].",
  ...earlier.map((e) => `- **${e.title}**, ${e.where}, ${e.when}. ${e.text}`),
  "- **Own work**: [[projects/lakrimosa.md]], an open-source AI video engine built alone since 2025, and a merged fix in Remotion (2026).",
  "",
  "## How I work",
  "",
  ...habits.map((h) => `- **${h.title}.** ${h.text}`),
  "",
  "## Education",
  "",
  ...education.map((e) => `- **${e.title}**, ${e.where}, ${e.when}.${e.text ? ` ${e.text}` : ""}`),
  "",
  "## Also",
  "",
  ...extras.map((x) => `- **${x.label}:** ${x.text}`),
  "",
  "## Chess",
  "",
  "- [Chess.com](https://www.chess.com/member/GMLakreme) as **GMLakreme** and [Lichess](https://lichess.org/@/akrambgh) as **akrambgh**, both since 2024. Add me on either site and send a challenge; the page reads live ratings from each. GMLakreme is a username, not a title. [[interests/chess.md]]",
  "",
  "## Contact",
  "",
  `- Email: [${profile.email}](mailto:${profile.email})`,
  ...(profile.booking ? [`- Calendar: [Book a call](${profile.booking})`] : []),
  `- [LinkedIn](${profile.linkedin}) · [GitHub](${profile.github}) · [X](${profile.x})`,
  `- Résumés: ${VERSION_IDS.map((id) => `[[${resumeFile(id)}]]`).join(" ")}`,
);

const CHANGELOG = md(
  "# CHANGELOG.md",
  "",
  "## 2026",
  "- Graduated from ENISo (Oct). Left Pingoware (Oct) for a bigger team and more room to grow, in scope and in pay, on good terms. Available from January 2027.",
  "- Merged a fix into Remotion, the React video framework (Aug).",
  "",
  "## 2025",
  "- Started [[projects/lakrimosa.md]] (Aug).",
  "",
  "## 2024",
  "- Final-year project at Pingoware; full-time there from Feb.",
  "",
  "## 2023",
  "- Coursework at ENISo done (Jun). Joined Pingoware part-time (Aug).",
  "- Internship at Caustaza (remote). 2nd prize, national Open Data Hackathon.",
  "",
  "## 2022",
  "- Internship at Tunisie Telecom. Started freelancing.",
  "",
  "## 2018 to 2020",
  "- Preparatory program, El Manar, Tunis. Hult Prize national winner (2020).",
);

const MOURAQIB = md(
  "# ColiColi / Mouraqib",
  "",
  "Delivery and cash-on-delivery SaaS. At Pingoware. Live at [mouraqib.com](https://mouraqib.com).",
  "",
  "## Problem",
  "Merchants hand over parcels for delivery and cash on delivery. Every parcel has to reach the right carrier, be tracked, and have its cash settled back to the merchant.",
  "",
  "## My role",
  "Main maintainer, across the merchant, HQ and finance apps and a field PWA.",
  "",
  "## Decisions",
  "- **One status model for every carrier**, with an adapter per carrier, so dispatch and tracking work the same whoever holds the parcel.",
  "- **Money rules locked by tests**: daily cut-offs in local time, per-merchant fees and taxes, covered by Vitest suites.",
  "- **A three-way reconciliation check** on every settlement.",
  "- **A partner API with idempotent retries** and **HMAC-signed webhooks**, so partners can resend safely and verify every event.",
  "- **Offline first in the field**: scans are queued on the device and synced when the network returns.",
  "- **Row-level security per organization**, plus org-scoped functions and RLS audits.",
  "",
  "## Results",
  "- Automatic dispatch to sub-contractors through carrier adapters on one status model.",
  "- Settlement engine with daily cut-offs, per-merchant fees, taxes and a three-way reconciliation check.",
  "- Partner API with idempotent retries and HMAC-signed webhooks.",
  "- Offline-first field PWA with barcode scanning and outbox sync.",
  "- Multi-tenant security with row-level security per organization and locked pricing history.",
  "",
  "## Stack",
  "Vue 3, TypeScript, Supabase, Postgres (migrations, pg_cron, edge functions), Deno.",
  "",
  "Skills shown here: [[skills/postgres.md]] [[skills/integrations.md]] [[skills/testing.md]] [[skills/frontend.md]]",
);

const SHOPA = md(
  "# Shopa",
  "",
  "Live-commerce CRM for TikTok, Facebook and Instagram sellers. At Pingoware. Live at [shopa.ovh](https://shopa.ovh).",
  "",
  "## Problem",
  "Sellers sell live: buyers order by commenting during the stream. Every comment has to be captured, turned into an order, and followed up on WhatsApp or Messenger.",
  "",
  "## My role",
  "Built the live-comment collector and the Meta integration, and led the Meta App Review.",
  "",
  "## Decisions",
  "- **One place to run a live sale**: comments become orders, then are followed up on WhatsApp or Messenger.",
  "- **A live-comment pipeline with a fallback**: every stream is read continuously, and a feed that goes quiet is replaced mid-stream so no buyer comment is lost.",
  "- **The official Meta integration** for Facebook and Instagram live comments and the Messenger/Instagram DM inbox, approved through Meta App Review.",
  "- **Order updates and follow-ups on WhatsApp**, with rate limits so sends stay reliable.",
  "",
  "## Results",
  "- Built for concurrent live streams and near-continuous uptime: a feed that goes quiet is replaced mid-stream, so the order flow keeps moving.",
  "",
  "## Stack",
  "Node.js, WebSockets, Meta Graph API, Vue 3, Supabase, pm2.",
  "",
  "Skills shown here: [[skills/realtime.md]] [[skills/integrations.md]] [[skills/testing.md]]",
);

const HAIER = md(
  "# Haier HR",
  "",
  "AI recruiting platform (ATS). At Pingoware. Live at [haier-hr.com](https://haier-hr.com).",
  "",
  "## Problem",
  "An ATS that screens resumes, interviews candidates and sources on LinkedIn, with AI at each step.",
  "",
  "## My role",
  "Top contributor across the platform, not just one feature.",
  "",
  "## Decisions",
  "- **The whole ATS**: resume screening, the candidate pipeline, job requirements and interview grading, with AI at each step.",
  "- **An MCP server with OAuth 2.1**, so recruiters run the ATS from Claude and ChatGPT: scoped tokens, audit logs, rate limits, credit billing.",
  "- **One choke point for every AI call**: per-task model config, retries and fallback, per-call token and cost tracking billed to the right user.",
  "- **Voice interviews behind a swappable provider layer**, so the voice provider can change without touching the product.",
  "- **Server-sent events instead of 30-second polling**, plus fixes for lost-update races in background AI jobs.",
  "",
  "## Results",
  "- Usage numbers: not on record.",
  "- Shipped to production across the platform: the ATS, the MCP server, AI voice interviews graded against the job's requirements, LinkedIn outreach from the product, a Vue 3 Chrome extension and a first-run onboarding flow.",
  "- A CI tier runs a live voice-interview round-trip end to end.",
  "",
  "## Stack",
  "Django REST, Vue 3, Postgres, Django-Q.",
  "",
  "Skills shown here: [[skills/llm-apps.md]] [[skills/realtime.md]] [[skills/testing.md]]",
);

const LAKRIMOSA = md(
  "# Lakrimosa",
  "",
  "Open-source AI video engine. My own project, built alone since 2025. Live at [lakrimosa.vercel.app](https://lakrimosa.vercel.app).",
  "",
  "## Problem",
  "AI video tools make 8-second clips. Full-length films need structure, continuity and renders you can repeat.",
  "",
  "## My role",
  "Everything, from the idea to the product: compiler, motion system, editor, API server and cloud renderer.",
  "",
  "## Decisions",
  "- **Video as typed data**: an LLM writes a JSON scene description checked by Zod schemas, and a compiler turns it into React/Remotion.",
  "- **Repair before render**: validation hints, an automatic repair CLI and a critique pass fix bad model output before anything renders.",
  "- **Deterministic, seeded rendering**, checked by golden-frame, determinism and parity tests, so model and prompt changes are compared on evidence.",
  "- **Chunked parallel rendering** on Cloud Run, stitched into one MP4.",
  "- **A verification ladder before any render**: schema and cross-references, layout (collisions, overflow, contrast, blank frames), motion, intent assertions an author can write (`no-overlap`, `arrives-by`, `in-safe-zone`), then determinism and SSIM/golden-frame regression. A contact sheet to look at comes last.",
  "- **Continuity across scenes**: persistent entities interpolated across cuts, cross-scene choreography, and a graph that scores every transition.",
  "- **Versioning and 2-way live rebase**: named film cuts and versions in the studio, with per-scene 2-way rebasing so human editor edits and coding-agent edits merge cleanly without overwriting each other (and undo works on agent edits too).",
  "- **Generative AI shots and live plates**: define and orchestrate generative video and still plates (such as Veo takes and ComfyUI workflows) inside the typed film, with subject cutouts (e.g. type behind moving subjects), Product Guard for real products, and reframed cuts (16:9 to 9:16) from the same take.",
  "- **An agent interface**: AGENTS.md, a 15-topic IR reference and five agent skills (`lak`, `lak-motion`, `lak-film`, `lak-critique`, `lakrimosa-choreography`) over 37 reusable moves, 29 blocks, 16 blueprints and 12 rules, plus a JSON-only film-author agent with every other tool denied. Field facts live in the reference; taste and process live in skills.",
  "- **An in-browser editor** for the same typed film: canvas with handles, multi-track timeline with a curve and easing editor, an AI prompt bar with a diff viewer, storyboard mode, continuity editing across seams, an asset library with background cutout, and a command palette.",
  "",
  "## Results",
  "- Full-length films, not 8-second clips.",
  "- About $0.02 per 10-second 1080p render.",
  "- Pixel budgets on 16 full-screen shaders took software-GL renders from hung or 50× slower to near parity.",
  "- The typed scene format is 2.6× smaller than the same film hand-written in Remotion (15 KB / 3.7k tokens against 39 KB / 9.7k tokens) and renders as fast: 20.5 s against 22.1 s median.",
  "- Cost-aware chunking took a 32 s, 968-frame 1080p film from 140 s to 92.5 s on the same workers at the same cost. Downloading chunks over REST in parallel took the stitcher from 79 s to 7 s.",
  "- A 10-second 1080p render takes about 37 s wall clock for about $0.02. The engine floor is about 0.12 s per frame; a real film costs roughly 10× that, because heavy content dominates.",
  "- Measured and dropped: static-frame dedup saved about 0% on motion content (never built); a filter change made no difference (reverted). Run-to-run noise on my machine is ±35%, so only medians are trusted.",
  "- 800+ test files; about 72k lines of TypeScript and 860+ tests in the editor alone.",
  "- A fix merged into Remotion: [pull request #10951](https://github.com/remotion-dev/remotion/pull/10951).",
  "",
  "## What went wrong",
  "While load-testing the cloud renderer I ran two 64-task render jobs at once. Cloud Run runs concurrent executions of one job side by side on shared capacity, so tasks that took about 27 s alone never finished, the stitcher sat at 15 of 61 chunks for over 470 s, and 46 of 64 tasks in the second job failed. It looked like flakiness; the code was fine and the shape was wrong, because a job with N tasks is a dedicated burst with no queue, fairness or isolation. I wrote it up and designed the fix: a shared chunk queue with a fixed pool of warm workers, so wall-clock time approaches total work ÷ workers instead of the slowest chunk. Cloud Run also bills a one-minute minimum per task, so 64 tasks of 26 s were billing 64 minutes for about 28 minutes of work.",
  "",
  "## Stack",
  "TypeScript, React, Remotion, Zod, Bun, Vite, WebGL shaders, Google Cloud Run.",
  "",
  "Skills shown here: [[skills/llm-apps.md]] [[skills/video.md]] [[skills/testing.md]] [[skills/devops.md]]",
);

const skill = (title: string, what: string, evidence: string[]) =>
  md(`# ${title}`, "", what, "", "## Evidence", ...evidence.map((e) => `- ${e}`));

const SKILLS: Record<string, string> = {
  "skills/postgres.md": skill(
    "Postgres and data",
    "PostgreSQL and Supabase (3+ years in production, 2023–2026): schema design, row-level security, triggers, pg_cron, edge functions, query tuning.",
    [
      "[[projects/mouraqib.md]]: owned the data model; RLS per organization, scheduled jobs, edge functions and the settlement engine's money rules.",
      "[[projects/haier-hr.md]]: Postgres behind Django REST; fixed lost-update races in background AI jobs.",
    ],
  ),
  "skills/realtime.md": skill(
    "Real-time and events",
    "WebSockets, server-sent events, webhooks and event pipelines (2–3 years in production).",
    [
      "[[projects/shopa.md]]: the live-comment collector, built for concurrent streams and feed failover.",
      "[[projects/haier-hr.md]]: server-sent events replaced 30-second polling.",
      "[[projects/mouraqib.md]]: HMAC-signed webhooks.",
    ],
  ),
  "skills/integrations.md": skill(
    "APIs and integrations",
    "REST and partner API design (3+ years in production), webhooks (2–3 years), OAuth 2.1, Meta Graph API, WhatsApp, carrier APIs, Stripe.",
    [
      "[[projects/mouraqib.md]]: public partner API and carrier adapters.",
      "[[projects/shopa.md]]: Meta Graph API through App Review, and WhatsApp follow-up.",
      "[[projects/haier-hr.md]]: OAuth 2.1 for the MCP server; LinkedIn outreach.",
      "[[profile.md]]: Stripe payments in the final-year project; payments at Caustaza.",
    ],
  ),
  "skills/llm-apps.md": skill(
    "LLM applications",
    "MCP servers, tool calling, structured output, voice AI, multi-provider routing, token and cost tracking (~2 years in production).",
    [
      "[[projects/haier-hr.md]]: MCP server, AI voice interviews, one provider-agnostic gateway for every call.",
      "[[projects/lakrimosa.md]]: LLMs write Zod-checked scene code, with a repair and critique loop.",
    ],
  ),
  "skills/testing.md": skill(
    "Testing and delivery",
    "CI/CD on GitHub Actions; Playwright, Cypress and Vitest; production-like staging (2–3 years in production).",
    [
      "[[projects/shopa.md]] and [[projects/haier-hr.md]]: end-to-end suites (mocked and real-AI tiers, parallel-safe test accounts) gate branch-based deploys, with migration-safety lint.",
      "[[projects/mouraqib.md]]: Vitest suites lock the money rules.",
      "[[projects/lakrimosa.md]]: 800+ test files, golden-frame and parity checks.",
    ],
  ),
  "skills/frontend.md": skill(
    "Frontend",
    "TypeScript and JavaScript (3+ years in production), Vue 3 (3+ years), React (~1.5 years since Aug 2025), Vite, Tailwind CSS, offline-first PWAs, Chrome extensions.",
    [
      "[[projects/mouraqib.md]]: merchant, HQ and finance apps, and an offline-first field PWA with barcode scanning.",
      "[[projects/haier-hr.md]]: a Vue 3 Chrome extension and a first-run onboarding flow.",
      "[[projects/lakrimosa.md]]: an in-browser editor with canvas, timeline and inspector.",
    ],
  ),
  "skills/video.md": skill(
    "Video and rendering",
    "Remotion (~1.5 years since Aug 2025), React, WebGL shaders, Lottie, headless Chromium.",
    [
      "[[projects/lakrimosa.md]]: compiler, motion system, deterministic cloud renderer.",
    ],
  ),
  "skills/devops.md": skill(
    "DevOps",
    "Docker and GitHub Actions (2–3 years in production), Google Cloud Run (~1.5 years since Aug 2025), Linux, Sentry, pm2, Nginx.",
    [
      "[[projects/lakrimosa.md]]: chunked parallel rendering on Cloud Run.",
      "[[projects/shopa.md]]: the collector runs under pm2.",
      "[[skills/testing.md]]: CI/CD and staging.",
    ],
  ),
};

export const files: WsFile[] = [
  { path: "AGENTS.md", body: AGENTS },
  { path: "profile.md", body: PROFILE },
  { path: "CHANGELOG.md", body: CHANGELOG },
  { path: "interests/chess.md", body: CHESS },
  { path: "subagents/recruiter.md", body: RECRUITER },
  { path: "subagents/tech-lead.md", body: TECH_LEAD },
  { path: "projects/mouraqib.md", body: MOURAQIB },
  { path: "projects/shopa.md", body: SHOPA },
  { path: "projects/haier-hr.md", body: HAIER },
  { path: "projects/lakrimosa.md", body: LAKRIMOSA },
  ...Object.entries(SKILLS).map(([path, body]) => ({ path, body })),
  ...VERSION_IDS.map((id) => ({ path: resumeFile(id), href: versions[id].pdf })),
];

export const fileByPath = (path: string) => files.find((f) => f.path === path);

/** Folders in display order, for the sidebar tree. */
export const tree: { folder: string | null; paths: string[] }[] = [
  { folder: null, paths: ["AGENTS.md", "profile.md", "CHANGELOG.md"] },
  { folder: "projects", paths: files.filter((f) => f.path.startsWith("projects/")).map((f) => f.path) },
  { folder: "skills", paths: files.filter((f) => f.path.startsWith("skills/")).map((f) => f.path) },
  { folder: "interests", paths: files.filter((f) => f.path.startsWith("interests/")).map((f) => f.path) },
  { folder: "subagents", paths: files.filter((f) => f.path.startsWith("subagents/")).map((f) => f.path) },
  { folder: "resume", paths: files.filter((f) => f.path.startsWith("resume/")).map((f) => f.path) },
];

export const RESUME_FILES = VERSION_IDS.map((id) => ({ id, path: resumeFile(id) }));

const NAMES: Record<string, string> = {
  mouraqib: "Mouraqib",
  shopa: "Shopa",
  "haier-hr": "Haier HR",
  lakrimosa: "Lakrimosa",
  postgres: "Postgres",
  realtime: "Real-time",
  integrations: "APIs and integrations",
  "llm-apps": "LLM apps",
  testing: "Testing",
  frontend: "Frontend",
  video: "Video",
  devops: "DevOps",
  chess: "Chess",
  recruiter: "Recruiter",
  "tech-lead": "Tech lead",
};
const ROOT: Record<string, string> = { "profile.md": "Profile", "CHANGELOG.md": "Timeline", "AGENTS.md": "House rules" };

/** Sidebar folder names. */
export const FOLDER_NAMES: Record<string, string> = { projects: "Projects", skills: "Skills", interests: "Interests", subagents: "Reader styles", resume: "Résumés" };

/** A file's short name inside its folder: "Mouraqib" under Projects, "Profile" at the top. */
export function shortLabel(path: string): string {
  if (ROOT[path]) return ROOT[path];
  const resume = RESUME_FILES.find((r) => r.path === path);
  if (resume) return versions[resume.id].label;
  return NAMES[(path.split("/").pop() ?? "").replace(/\.md$/, "")] ?? path;
}

/** How a source reads in an answer: a file by its name, a folder or search target in words. */
export function sourceLabel(target: string): string {
  const folder = target.replace(/\/$/, "");
  if (target.endsWith("/")) return folder === "skills" ? "Skill notes" : (FOLDER_NAMES[folder] ?? folder);
  if (target === "record") return "My record";
  if (!target.includes(".")) return target[0].toUpperCase() + target.slice(1);
  return fileLabel(target);
}

/** A reader's name for a workspace file: "Mouraqib project" rather than projects/mouraqib.md. */
export function fileLabel(path: string): string {
  if (ROOT[path]) return ROOT[path];
  const resume = RESUME_FILES.find((r) => r.path === path);
  if (resume) return `${versions[resume.id].label} résumé`;
  const [folder, file = ""] = path.split("/");
  const name = NAMES[file.replace(/\.md$/, "")];
  if (!name) return path;
  if (folder === "projects") return `${name} project`;
  if (folder === "skills") return `${name} notes`;
  if (folder === "interests") return name;
  return `${name} guide`;
}
