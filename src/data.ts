// Everything the page says. One record, five emphases: every fact and number lives here once,
// and a version only chooses which points lead and in what order. Numbers come from ~/resume/variants.
import type { VersionId } from "./versions.ts";
import type { IconName } from "./icons.tsx";

export const profile = {
  name: "Akram Ben Ghanem",
  email: "akrambenghanem76@gmail.com",
  linkedin: "https://www.linkedin.com/in/akrambenghanem",
  github: "https://github.com/BarriBarri20",
  x: "https://x.com/akrambenghanem1",
  place: "Ghomrassen, Tunisia",
  // A Cal.com or Calendly link. Empty until he makes one; the chat shows "Book a call" once set.
  booking: "https://cal.com/akrambenghanem",
  // His own words, from his first site.
  motto: "I love building tools that prioritize functionality, performance and reliability.",
};

/** The two public chess accounts. Ratings are read live from each site (see chess.ts):
 *  nothing volatile is stored here, where it would be wrong within a week. */
export const chess = {
  note: "Chess is how I switch off. Add me on either site and challenge me to a game.",
  profiles: [
    {
      id: "chesscom",
      site: "Chess.com",
      handle: "GMLakreme",
      href: "https://www.chess.com/member/GMLakreme",
      since: "2024",
    },
    {
      id: "lichess",
      site: "Lichess",
      handle: "akrambgh",
      href: "https://lichess.org/@/akrambgh",
      since: "2024",
    },
  ],
  challenge: "Challenge me",
} as const;

export type Point = {
  id: string;
  /** A few words naming what was built, used in the "+N more" line. */
  label: string;
  text: string;
};

export type Project = {
  id: string;
  name: string;
  what: string;
  role: string;
  context: "Pingoware" | "Open source";
  icon: IconName;
  logo: string;
  stack: string[];
  links?: { href: string; text: string; icon: IconName }[];
  points: Point[];
  /** Point ids shown first, per version. Everything else folds, in the order above. */
  lead: Record<VersionId, string[]>;
};

export const projects: Project[] = [
  {
    id: "mouraqib",
    name: "ColiColi / Mouraqib",
    what: "Delivery and cash-on-delivery SaaS",
    role: "main maintainer",
    context: "Pingoware",
    icon: "truck",
    logo: "/logos/mouraqib.png",
    stack: ["Vue 3", "TypeScript", "Supabase", "Postgres", "Deno"],
    links: [{ href: "https://mouraqib.com", text: "mouraqib.com", icon: "arrowUpRight" }],
    points: [
      {
        id: "scale",
        label: "multi-tenant platform",
        text: "Worked across the merchant, HQ and finance apps and a field PWA, with a large multi-tenant data model and background jobs.",
      },
      {
        id: "dispatch",
        label: "dispatch engine",
        text: "Built the dispatch engine: carriers integrated on one status model, with automatic routing to sub-contractors; a carrier status that contradicts an earlier one is cross-checked and flagged for review.",
      },
      {
        id: "settlement",
        label: "settlement engine",
        text: "Built the cash-on-delivery settlement engine: daily cut-offs in local time, per-merchant fees and taxes, a three-way reconciliation check and tests that lock the money rules.",
      },
      {
        id: "api",
        label: "partner API and webhooks",
        text: "Designed a public partner API with idempotent retries and HMAC-signed webhooks, with docs for partner integrations.",
      },
      {
        id: "pwa",
        label: "offline field PWA",
        text: "Built an offline-first PWA for field agents with in-browser barcode scanning and outbox sync.",
      },
      {
        id: "labels",
        label: "printable labels",
        text: "Generated printable shipping labels and legal documents in the browser.",
      },
      {
        id: "security",
        label: "multi-tenant security",
        text: "Hardened multi-tenant security: row-level security per organization, org-scoped functions, RLS audits and locked pricing history; tuned slow queries.",
      },
      {
        id: "ops",
        label: "ops and finance rules",
        text: "Turned ops and finance rules into software, with a mock carrier server, staging simulations and demo data for safe testing.",
      },
    ],
    lead: {
      fullstack: ["dispatch", "settlement"],
      backend: ["settlement", "security"],
      ai: ["scale", "dispatch"],
      video: ["pwa", "labels"],
      fde: ["ops", "api"],
    },
  },
  {
    id: "shopa",
    name: "Shopa",
    what: "Live-commerce CRM for TikTok, Facebook and Instagram sellers",
    role: "engineer",
    context: "Pingoware",
    icon: "radio",
    logo: "/logos/shopa.png",
    stack: ["Node.js", "WebSockets", "Meta Graph API", "Vue 3", "Supabase"],
    links: [{ href: "https://shopa.ovh", text: "shopa.ovh", icon: "arrowUpRight" }],
    points: [
      {
        id: "collector",
        label: "live comments to orders",
        text: "Built the live-comment pipeline that turns stream comments into orders, designed for concurrent live sales and near-continuous uptime: a feed that goes quiet is replaced mid-stream.",
      },
      {
        id: "meta",
        label: "Meta integration and App Review",
        text: "Connected Facebook and Instagram end to end: live comments, a Messenger and Instagram DM inbox, and led the Meta App Review that got the permissions approved.",
      },
      {
        id: "whatsapp",
        label: "WhatsApp follow-up",
        text: "Sent order updates and follow-ups on WhatsApp, keeping the conversation with each buyer in one place.",
      },
    ],
    lead: {
      fullstack: ["collector", "meta"],
      backend: ["collector", "meta"],
      ai: ["meta", "collector"],
      video: ["collector", "meta"],
      fde: ["collector", "meta"],
    },
  },
  {
    id: "haier",
    name: "Haier HR",
    what: "AI recruiting platform (ATS): screening, interviews, sourcing and outreach",
    role: "top contributor across the platform",
    context: "Pingoware",
    icon: "userSearch",
    logo: "/logos/haier.png",
    stack: ["Django REST", "Vue 3", "Postgres"],
    links: [{ href: "https://haier-hr.com", text: "haier-hr.com", icon: "arrowUpRight" }],
    points: [
      {
        id: "platform",
        label: "the whole ATS",
        text: "Worked across the whole hiring platform, not just one feature: resume screening, the candidate pipeline, job requirements, AI interviews, sourcing and outreach.",
      },
      {
        id: "mcp",
        label: "MCP server",
        text: "Built an MCP server with OAuth 2.1 so recruiters run the ATS from Claude and ChatGPT: read, write, screening and sourcing tools, scoped tokens, audit logs, rate limits and credit billing.",
      },
      {
        id: "voice",
        label: "AI voice interviews",
        text: "Built AI voice interviews on a swappable voice-provider layer, with timestamped transcripts, graded against the job's requirements; a CI tier runs a live interview round-trip end to end.",
      },
      {
        id: "llm",
        label: "one AI choke point",
        text: "Moved every AI call behind one provider-agnostic gateway: per-task model config, retries and fallback, and per-call token and cost tracking billed to the right user.",
      },
      {
        id: "sse",
        label: "server-sent events",
        text: "Replaced 30-second polling with server-sent events and fixed lost-update races in background AI jobs.",
      },
      {
        id: "outreach",
        label: "LinkedIn outreach, Chrome extension",
        text: "Connected the product to where recruiters already work: LinkedIn outreach from the product, a Vue 3 Chrome extension and a first-run onboarding flow.",
      },
    ],
    lead: {
      fullstack: ["platform", "mcp"],
      backend: ["platform", "sse"],
      ai: ["platform", "llm"],
      video: ["platform", "voice"],
      fde: ["platform", "outreach"],
    },
  },
  {
    id: "lakrimosa",
    name: "Lakrimosa",
    what: "Open-source AI video engine",
    role: "creator, 2025 to now",
    context: "Open source",
    icon: "lakrimosa",
    logo: "/logos/lakrimosa.png",
    stack: ["TypeScript", "React", "Remotion", "Bun", "Cloud Run"],
    // The Lakrimosa repo is private until launch; restore its source link once public:
    //   { href: "https://github.com/BarriBarri20/lakrimosa", text: "Source", icon: "github" },
    links: [
      {
        href: "https://lakrimosa.vercel.app",
        text: "lakrimosa.vercel.app",
        icon: "arrowUpRight",
      },
      {
        href: "https://github.com/remotion-dev/remotion/pull/10951",
        text: "Merged PR in Remotion",
        icon: "gitMerge",
      },
    ],
    points: [
      {
        id: "what",
        label: "how it works",
        text: "An LLM writes a typed VideoIR JSON scene description (including generative AI shots like Veo takes and ComfyUI plates, and reframed 16:9/9:16 cuts), a compiler turns it into React/Remotion, and a cloud renderer outputs deterministic MP4s. Full-length films, not 8-second clips.",
      },
      {
        id: "alone",
        label: "built alone",
        text: "Built alone from idea to product, with 800+ test files, across the compiler, an in-browser editor, a Bun API server and a chunked parallel renderer on Cloud Run (about $0.02 per 10-second 1080p render).",
      },
      {
        id: "loop",
        label: "LLM authoring loop",
        text: "Designed the authoring loop: Anthropic, OpenAI or OpenRouter models write the scene, Zod schemas check it, and validation hints, an automatic repair CLI and a critique pass fix bad output before anything renders.",
      },
      {
        id: "measure",
        label: "measurable output",
        text: "A film is checked before it renders (schema, layout, motion and intent assertions), then rendered deterministically from a seed with golden-frame and parity checks and a continuity graph that scores every scene transition, so model and prompt changes are compared on evidence.",
      },
      {
        id: "bench",
        label: "measured, not claimed",
        text: "The typed scene format is 2.6x smaller than equivalent hand-written Remotion (3.7k vs 9.7k tokens) and renders as fast (20.5 s vs 22.1 s). Cost-aware chunking cut a 32 s, 968-frame 1080p film from 140 s to 92.5 s on the same workers; a 10-second 1080p render takes about 37 s for roughly $0.02.",
      },
      {
        id: "agents",
        label: "agent interface",
        text: "Wrote the agent interface so coding agents can author films: AGENTS.md, a per-topic IR reference and 5 agent skills (a router that resumes from BRIEF.md, motion, film, critique, choreography) backed by a library of moves, blocks and blueprints.",
      },
      {
        id: "motion",
        label: "motion system",
        text: "Built the motion system: a typed, extensible engine (built on Effect) where coding agents compose video as validated JSON of reusable entities, with interpolation and continuity between scenes and control down to the exact frame; vector text with per-vertex deformation, keyframes and a time-expression engine, matter-js physics, scene cameras, shader and Lottie backgrounds.",
      },
      {
        id: "editor",
        label: "in-browser editor",
        text: "Built the in-browser studio (React, Vite): canvas, frame-exact timeline, inspector, versioned cuts with 2-way human/agent rebase, and an AI prompt panel, with 860+ Vitest tests.",
      },
      {
        id: "render",
        label: "render performance",
        text: "Put pixel budgets on 16 full-screen shaders, taking software-GL renders from hung or 50× slower to near parity.",
      },
    ],
    lead: {
      fullstack: ["what", "alone"],
      backend: ["alone"],
      ai: ["loop", "measure"],
      video: ["motion", "editor"],
      fde: ["what"],
    },
  },
];

/** Project order per version. Lakrimosa leads where the role is about AI or video. */
export const projectOrder: Record<VersionId, string[]> = {
  fullstack: ["lakrimosa", "shopa", "mouraqib", "haier"],
  backend: ["mouraqib", "shopa", "haier", "lakrimosa"],
  ai: ["lakrimosa", "haier", "mouraqib", "shopa"],
  video: ["lakrimosa", "mouraqib", "shopa", "haier"],
  fde: ["mouraqib", "shopa", "haier", "lakrimosa"],
};

export type Habit = { id: string; icon: IconName; title: string; text: string };

export const habits: Habit[] = [
  {
    id: "clients",
    icon: "messages",
    title: "I work with the client",
    text: "Requirements meetings, demos and training, direct support and partner integration calls, in French and English. Specs get shaped with the CTO and the designer, then I deploy and run them in production.",
  },
  {
    id: "tests",
    icon: "listChecks",
    title: "Tests gate every deploy",
    text: "CI/CD and end-to-end suites for Shopa and Haier HR: Playwright (mocked and real-AI tiers, parallel-safe test accounts) and Cypress gate branch-based deploys, with migration-safety lint and a production-like staging.",
  },
  {
    id: "interns",
    icon: "users",
    title: "I bring people along",
    text: "Interviewed, picked and mentored 2 interns (the hiring decision was mine), wrote their project specs and reviewed their code. As a freelancer I hired and directed other freelancers.",
  },
  {
    id: "agents",
    icon: "terminal",
    title: "I use coding agents, and own the result",
    text: "About 450 coding-agent sessions in production work: plan-first builds, scoped audits, parallel agents in git worktrees. Business rules and reviews stay with me, and end-to-end tests lock them.",
  },
];

export const habitOrder: Record<VersionId, string[]> = {
  fullstack: ["clients", "tests", "interns"],
  backend: ["tests", "clients", "interns"],
  ai: ["agents", "tests", "clients", "interns"],
  video: ["tests", "clients", "interns"],
  fde: ["clients", "interns", "tests"],
};

/** The things to show first: a short title and one proof (with optional extra proofs that cycle calmly).
 *  Each points at a project point, which holds the full sentence further down, so the words never drift apart. */
export type Pick = { title: string; proof: string; proofs?: string[]; project: string; point: string };

export const picks: Record<VersionId, Pick[]> = {
  fullstack: [
    {
      title: "AI video engine & studio, built alone",
      proof: "800+ test files",
      proofs: ["800+ test files", "Veo & ComfyUI shots", "2-way agent rebase", "2.6× smaller IR"],
      project: "lakrimosa",
      point: "what",
    },
    {
      title: "Live-commerce pipeline & Meta App Review",
      proof: "Meta App Review approved",
      proofs: ["Meta App Review approved", "concurrent live sales", "feed failover"],
      project: "shopa",
      point: "collector",
    },
    {
      title: "Dispatch & cash-on-delivery settlement",
      proof: "automatic dispatch",
      proofs: ["automatic dispatch", "three-way reconciliation", "offline field PWA"],
      project: "mouraqib",
      point: "dispatch",
    },
    {
      title: "AI hiring platform, end to end",
      proof: "screening → interviews → outreach",
      proofs: ["screening → interviews", "MCP + voice", "OAuth 2.1"],
      project: "haier",
      point: "platform",
    },
  ],
  backend: [
    {
      title: "Settlement engine that moves real money",
      proof: "three-way reconciliation",
      proofs: ["money rules locked by tests", "daily cut-offs", "per-merchant fees"],
      project: "mouraqib",
      point: "settlement",
    },
    {
      title: "Live pipeline built for concurrency",
      proof: "concurrent live sales",
      proofs: ["concurrent live sales", "feed failover", "Meta App Review approved"],
      project: "shopa",
      point: "collector",
    },
    {
      title: "Partner API with idempotent retries",
      proof: "safe retries",
      proofs: ["idempotent retries", "HMAC-signed webhooks", "partner integrations"],
      project: "mouraqib",
      point: "api",
    },
  ],
  ai: [
    {
      title: "LLMs that write films as typed code",
      proof: "Lakrimosa",
      proofs: ["Lakrimosa", "Veo & ComfyUI shots", "2-way agent rebase"],
      project: "lakrimosa",
      point: "loop",
    },
    {
      title: "AI hiring platform, end to end",
      proof: "screening → interviews → outreach",
      proofs: ["screening → interviews", "MCP + voice", "OAuth 2.1"],
      project: "haier",
      point: "platform",
    },
    {
      title: "AI voice interviews, tested in CI",
      proof: "swappable voice",
      proofs: ["swappable voice", "graded in CI", "multi-provider routing"],
      project: "haier",
      point: "voice",
    },
  ],
  video: [
    {
      title: "Videos as code, rendered to MP4",
      proof: "built solo",
      proofs: ["built solo", "Veo & ComfyUI shots", "800+ test files"],
      project: "lakrimosa",
      point: "what",
    },
    {
      title: "Motion system built from scratch",
      proof: "validated JSON, frame-exact",
      proofs: ["validated JSON, frame-exact", "2-way agent rebase", "continuity graph"],
      project: "lakrimosa",
      point: "motion",
    },
    {
      title: "Shader renders brought back to speed",
      proof: "from 50× slower",
      proofs: ["from 50× slower", "140 s → 92.5 s", "2.6× smaller IR"],
      project: "lakrimosa",
      point: "render",
    },
  ],
  fde: [
    {
      title: "Ops and finance rules turned into software",
      proof: "rules to production",
      proofs: ["ops + finance", "staging simulations", "mock carrier server"],
      project: "mouraqib",
      point: "ops",
    },
    {
      title: "Meta integration, through App Review",
      proof: "Meta App Review approved",
      proofs: ["Meta App Review approved", "Graph API & webhooks", "FB & IG live + DMs"],
      project: "shopa",
      point: "meta",
    },
    {
      title: "Live selling turned into an order pipeline",
      proof: "live comments → orders",
      proofs: ["live comments → orders", "feed failover", "WhatsApp follow-up"],
      project: "shopa",
      point: "collector",
    },
  ],
};

export const skills: Record<VersionId, { label: string; items: string }[]> = {
  fullstack: [
    { label: "Languages and frontend", items: "TypeScript, JavaScript, Python, SQL (PL/pgSQL); Vue 3 (Pinia), React, Vite, Tailwind CSS, PWA" },
    { label: "Backend and data", items: "Node.js, Django REST Framework, Deno, Bun, PostgreSQL, Supabase (RLS, Edge Functions, Realtime, pg_cron), Redis" },
    { label: "DevOps and AI", items: "CI/CD (GitHub Actions), Docker, Linux, Google Cloud Run, Sentry; Vitest, Playwright, Cypress; LLM APIs, multi-provider routing, MCP" },
    { label: "Practices", items: "API design, third-party integrations (Meta Graph API, Stripe), multi-tenant SaaS, OAuth 2.1, RBAC, Kanban (GitHub Projects)" },
  ],
  backend: [
    { label: "Languages and backend", items: "Python, TypeScript, SQL (PL/pgSQL), Java; Django REST Framework, Node.js/Express, Deno, Bun" },
    { label: "Data", items: "PostgreSQL (schema design, RLS, triggers, indexing, full-text search, query optimization), Supabase, Redis, Django-Q" },
    { label: "Integration", items: "REST API design, webhooks (HMAC, idempotency), WebSockets, SSE, OAuth 2.1, JWT, Meta Graph API, Stripe, MCP" },
    { label: "DevOps and quality", items: "CI/CD (GitHub Actions), Docker, Linux, Nginx, pm2, Cloud Run, Sentry; unit, integration and E2E tests (Playwright)" },
    { label: "Practices", items: "System design, multi-tenant SaaS, event-driven and real-time systems, RBAC, code review, runbooks, Kanban" },
  ],
  ai: [
    { label: "AI and LLM", items: "Prompt engineering, tool calling, AI agents, MCP servers (OAuth 2.1), structured output (Zod), voice AI, LLM evaluation, token and cost tracking; Claude, GPT, Gemini and other providers, with multi-provider routing" },
    { label: "Stack", items: "TypeScript, Python, SQL; React, Vue 3, Node.js, Bun, Django REST, PostgreSQL, Supabase, Remotion" },
    { label: "DevOps and ML", items: "CI/CD (GitHub Actions), Docker, Google Cloud Run, GCS, Sentry, Playwright E2E, Vitest; TensorFlow/Keras" },
  ],
  video: [
    { label: "Video and graphics", items: "Remotion, React, SVG, Canvas, WebGL shaders, Lottie, matter-js, headless Chromium" },
    { label: "Languages and web", items: "TypeScript, JavaScript, Python, SQL; Vite, Vue 3, Tailwind CSS, Bun, Node.js, Zod" },
    { label: "Quality and infra", items: "Visual regression (golden-frame) testing, performance profiling, Vitest, Playwright; CI/CD, Docker, Google Cloud Run" },
    { label: "AI", items: "LLM authoring loops (Anthropic, OpenAI, OpenRouter), prompt engineering, structured output, AI agents, MCP" },
  ],
  fde: [
    { label: "Build", items: "TypeScript, Python, SQL; Vue 3, React, Node.js, Django REST, Deno, Bun; PostgreSQL, Supabase; PWA" },
    { label: "Integrate", items: "REST and partner APIs, webhooks, OAuth 2.1, JWT, MCP, WhatsApp and Messenger Graph APIs, Stripe, carrier APIs, LLM APIs" },
    { label: "Ship", items: "CI/CD (GitHub Actions), Docker, Linux, Google Cloud Run, Sentry, staging environments, Vitest, Playwright, Cypress" },
    { label: "Practices", items: "Customer-facing delivery, requirements to production, docs and runbooks, end-to-end ownership, Kanban (GitHub Projects)" },
  ],
};

export const earlier = [
  {
    title: "Freelance developer and mentor",
    where: "Upwork, Fiverr, PeoplePerHour",
    when: "2022 to 2023",
    text: "Full-stack projects and mentoring, 5-star rated; hired and directed other freelancers when a project needed more hands.",
  },
  {
    title: "Software engineering intern",
    where: "Caustaza, remote",
    when: "2023",
    text: "B2B SaaS backend with Microsoft 365 sign-in and payments.",
  },
  {
    title: "Software engineering intern",
    where: "Tunisie Telecom",
    when: "2022",
    text: "A Django REST data-collection app with admin and client dashboards.",
  },
];

export const education = [
  {
    title: "National Engineering Diploma (Master's level), Embedded Telecom",
    where: "ENISo",
    when: "Graduated Oct 2026",
    text: "Coursework done in 2023, final-year project at Pingoware in 2024 (a collaborative e-learning platform with an in-browser IDE and Stripe payments); I cleared my remaining subjects while working and graduated in Oct 2026.",
  },
  {
    title: "Preparatory Program, Physics and Technology",
    where: "Preparatory Institute for Engineering Studies of El Manar, Tunis",
    when: "2018 to 2020",
    text: "",
  },
];

export const extras = [
  { label: "Awards", text: "2nd prize, national Open Data Hackathon 2023; 1st prize twice, ACM ENISo coding contest; Hult Prize national winner 2020" },
  { label: "Certifications", text: "Azure AZ-900; Machine Learning (Stanford Online); Mathematics for ML (Imperial College); CodinGame Legend" },
  { label: "Languages", text: "Arabic (native), English (upper-intermediate), French (intermediate)" },
];
