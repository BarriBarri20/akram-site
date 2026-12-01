// Prepared conversations: the chat history. Each answer is written from the workspace files and
// cites them with [[path]]. Tool lines show which files the assistant "opened" to answer.
import { RESUME_FILES } from "./workspace.ts";
import { profile } from "../data.ts";
import { versions } from "../versions.ts";
import { ASKS } from "./asks.ts";
import { TERMS } from "./fit.ts";
import { TUNING, bestMatch, rank, type Doc } from "./match.ts";

export type Audience = "recruiter" | "tech-lead";
export type Topic = "terms" | "background" | "work" | "lakrimosa";
export type Tool = { kind: "Read" | "Search"; target: string; note?: string };
export type Chat = {
  id: string;
  title: string;
  audience: Audience;
  /** Where the question sits in "Browse questions". */
  topic: Topic;
  /** True when the files can't answer it (salary, reasons): the reply hands over to Akram. */
  unanswered?: boolean;
  /** One line with the point of the answer, shown first. */
  tldr: string;
  /** Extra words people might type, for the question search. */
  keywords: string;
  tools: Tool[];
  answer: string;
  followUps: string[];
  /** A question for the interviewer to ask him, shown in the deep-dive mode (see PROBES). */
  probe?: string;
};

const read = (target: string): Tool => ({ kind: "Read", target });

export const chats: Chat[] = [
  // ---------- Recruiter ----------
  {
    id: "available",
    title: "Are you available, and where are you based?",
    audience: "recruiter",
    topic: "terms",
    tldr: "Yes, I'm available from January 2027. Based in Ghomrassen, Tunisia (UTC+1); open to remote work, a hybrid role in Tunisia, or relocation.",
    keywords: "start date notice location place remote relocate",
    tools: [read("profile.md")],
    answer:
      "Yes, I'm available from January 2027. I'm based in Ghomrassen, Tunisia (UTC+1) and open to remote work, a hybrid role in Tunisia, or relocation. I speak Arabic (native), English (upper-intermediate) and French (intermediate). [[profile.md]]",
    followUps: ["resume", "experience"],
  },
  {
    id: "languages",
    title: "Which languages do you speak?",
    audience: "recruiter",
    topic: "terms",
    tldr: "Arabic (native), English (upper-intermediate), and French (intermediate).",
    keywords: "languages speak spoken english french arabic fluent bilingual communication",
    tools: [read("profile.md")],
    answer:
      "I speak Arabic (native), English (upper-intermediate) and French (intermediate). At Pingoware I worked with clients in both French and English. [[profile.md]]",
    followUps: ["available", "timezone"],
  },
  {
    id: "resume",
    title: "Which résumé fits my role?",
    audience: "recruiter",
    topic: "terms",
    tldr: "Five versions of one record: full-stack, backend, AI, video tools and forward-deployed. Default: full-stack.",
    keywords: "cv pdf download version backend ai frontend fullstack video forward deployed",
    tools: [{ kind: "Read", target: "resume/", note: "5 files" }],
    answer: [
      "There are five versions of one record. The facts are the same in each; only the order and emphasis change. Every claim is grounded in my work and reviewed and verified by me.",
      "",
      ...RESUME_FILES.map(({ id, path }) => `- **${versions[id].label}**: [[${path}]]`),
    ].join("\n"),
    followUps: ["experience", "llm"],
  },
  {
    id: "intro",
    title: "Who is Akram Ben Ghanem?",
    audience: "recruiter",
    topic: "background",
    tldr: "Akram Ben Ghanem, a full-stack software engineer in Ghomrassen, Tunisia. 3+ years of production work at Pingoware, shipping products end to end; available from January 2027.",
    keywords: "name who intro introduction introduce yourself bio about me identity akram akrem ghanem chkoun chkon shkoun shkon",
    tools: [read("profile.md")],
    answer:
      "I'm Akram Ben Ghanem, a full-stack software engineer based in Ghomrassen, Tunisia (UTC+1). I've spent 3+ years in production at Pingoware (Aug 2023 to Oct 2026), shipping products end to end: backend and data, real-time systems, and LLM apps. I'm available from January 2027 for remote work, a hybrid role in Tunisia, or relocation. [[profile.md]]",
    followUps: ["experience", "strengths", "contact"],
  },
  {
    id: "experience",
    title: "How much experience do you have?",
    audience: "recruiter",
    topic: "background",
    tldr: "3+ years of production work at Pingoware (Aug 2023 to Oct 2026), plus paid freelance work and two internships in 2022 and 2023 while studying.",
    keywords: "years senior junior mid level experience work history jobs",
    tools: [read("profile.md"), read("CHANGELOG.md")],
    answer:
      "I have 3+ years of production work at Pingoware (Aug 2023 to Oct 2026: part-time while studying, full-time from Feb 2024), in a small remote team reporting to the CTO. I wasn't a team lead or a manager; I worked directly with clients, deployed my own work, and interviewed, picked and mentored two interns. Before that, as a student in 2022 and 2023, I did paid freelance work (web, desktop and mentoring) and two internships: Tunisie Telecom (2022) and Caustaza (2023). [[profile.md]] [[CHANGELOG.md]]",
    followUps: ["people", "degree"],
  },
  {
    id: "degree",
    title: "What about your degree?",
    audience: "recruiter",
    topic: "background",
    tldr: "National Engineering Diploma (Master's level) in Embedded Telecom from ENISo. Graduated Oct 2026.",
    keywords: "education diploma university school graduated engineering eniso",
    tools: [read("profile.md")],
    answer:
      "I hold a National Engineering Diploma (Master's level) in Embedded Telecom, focused on software, from ENISo. I finished coursework in June 2023, did my final-year project at Pingoware in 2024, cleared my remaining subjects while working full-time, and graduated in Oct 2026. [[profile.md]]",
    followUps: ["experience", "available"],
  },
  {
    id: "people",
    title: "Have you worked with clients or led people?",
    audience: "recruiter",
    topic: "background",
    tldr: "Yes: I work directly with technical and non-technical clients, and I interviewed, picked and mentored two interns.",
    keywords: "communication stakeholders customers management lead mentor interns soft skills",
    tools: [read("profile.md")],
    answer:
      "With clients, directly: requirements meetings, demos and training, support and partner integration calls, in French and English, with both technical and non-technical people. With teammates: I interviewed, picked and mentored 2 interns (the hiring decision was mine) and reviewed their code, and as a freelancer I hired and directed other freelancers. I wasn't a manager; I reported to the CTO. [[profile.md]]",
    followUps: ["testing", "available"],
  },
  {
    id: "kubernetes",
    title: "Do you know Kubernetes or AWS?",
    audience: "recruiter",
    topic: "background",
    tldr: "Not in production. In production I've used Docker and Google Cloud Run, took an OpenShift course in 2024, and hold Azure AZ-900.",
    keywords: "k8s aws azure gcp google cloud run devops infrastructure certificate certified certification az-900 platforms openshift",
    tools: [
      { kind: "Search", target: "skills/", note: '"kubernetes", "aws": 0 results' },
      read("skills/devops.md"),
    ],
    answer:
      "**Not in production.** Neither Kubernetes nor AWS is on my production record. What I have run in production is Docker, Linux and Google Cloud Run (including Lakrimosa's parallel cloud renderer), with CI/CD on GitHub Actions. In 2024 I took an OpenShift course at school and built a small project on it, and I hold the Azure AZ-900 certificate. If Kubernetes or AWS is part of your stack, I'd be glad to build with it. [[skills/devops.md]] [[profile.md]]",
    followUps: ["testing", "resume"],
  },

  {
    id: "strengths",
    title: "What are you strongest at?",
    audience: "recruiter",
    topic: "background",
    tldr: "Shipping whole products to production with real clients and staying on them: backend and data, real-time systems, and LLM apps.",
    keywords: "best good specialty excels standout value hire why projects portfolio built shipped products work fullstack end to end",
    tools: [read("projects/mouraqib.md"), read("projects/shopa.md"), read("projects/haier-hr.md"), read("projects/lakrimosa.md")],
    answer: [
      "Shipping whole products to production with real clients, and staying on them afterwards:",
      "",
      "- **Backend and data.** I owned the Postgres data model in Mouraqib (row-level security per organization) and built the settlement engine that moves cash between carriers, merchants and our platform. [[projects/mouraqib.md]]",
      "- **Real-time and integrations.** A live-comment pipeline built for concurrent streams with a fallback when a feed drops, a partner API with safe idempotent retries, and HMAC-signed webhooks for partner integrations. [[projects/shopa.md]]",
      "- **LLM applications.** An MCP server with OAuth 2.1, AI voice interviews, and one unified layer that routes every AI call. [[projects/haier-hr.md]]",
      "- **Owning a product.** Lakrimosa, an open-source AI video engine I took from idea to product alone. [[projects/lakrimosa.md]]",
    ].join("\n"),
    followUps: ["gaps", "settlement", "different"],
  },
  {
    id: "gaps",
    title: "Where are the gaps?",
    audience: "recruiter",
    topic: "background",
    tldr: "I haven't worked inside a large team yet (Kanban, not Scrum) or managed engineers, and I haven't run Kubernetes or AWS in production.",
    keywords: "weakness weaknesses lack missing cons honest limitation risk concern not on record cannot",
    tools: [read("AGENTS.md"), read("profile.md"), { kind: "Search", target: "skills/", note: "gaps" }],
    answer: [
      "Here are my honest gaps, and what I want to grow into next:",
      "",
      "- **Large teams.** My teams so far have been small. I haven't yet worked inside a large engineering organization with formal process, and learning from a bigger team is part of what I'm looking for now. [[profile.md]]",
      "- **Not a manager.** I reported to the CTO and mentored 2 interns, but I haven't been a team lead or full-time manager. [[profile.md]]",
      "- **Process:** Kanban on GitHub Projects rather than Scrum (which I know in theory, not from daily production practice).",
      "- **Not on record:** Kubernetes, AWS (I ran production on Google Cloud Run and hold an Azure AZ-900), Go, Rust, and native mobile apps. [[skills/devops.md]]",
      "- **Experience:** 3+ years of production work (Aug 2023 to Oct 2026) plus paid freelance work in 2022 and 2023.",
      "",
      "If one of these matters for your role, paste the job description and the fit check will tell you exactly where it lands.",
    ].join("\n"),
    followUps: ["strengths", "kubernetes", "experience"],
  },
  {
    id: "salary",
    title: "Salary or contract terms?",
    audience: "recruiter",
    topic: "terms",
    unanswered: true,
    tldr: "Salary and contract terms depend on the role, the team and the location; I prefer to discuss them once the role is clear.",
    keywords: "salary pay compensation expectation notice period contract freelance permanent full-time employment type rate negotiate visa sponsorship permit",
    tools: [read("AGENTS.md"), read("profile.md")],
    answer: `Salary and contract terms depend on the role, the team and the location, so I prefer to discuss them once the role is clear. On record: I'm available from January 2027 and open to remote work, a hybrid role in Tunisia, or relocation. Reach me directly at [${profile.email}](mailto:${profile.email}) or [book a call](${profile.booking}). [[profile.md]]`,
    followUps: ["available", "resume"],
  },
  {
    id: "whyleft",
    title: "Why did you leave Pingoware?",
    audience: "recruiter",
    topic: "terms",
    tldr: "I wanted a bigger team and more room to grow, in scope and in pay. It was a planned decision, and I left on good terms.",
    keywords: "leaving left quit reason resign departure fired laid off last job",
    tools: [read("profile.md"), read("CHANGELOG.md")],
    answer: `After more than three years at Pingoware (Aug 2023 to Oct 2026), I decided it was time for a new experience: a bigger team and more room to grow, both in scope and in pay. It was a planned choice, and I left on good terms after shipping three products to production and handing over my work. I'm grateful to the Pingoware team for those years, and now I'm looking for a new team I can commit to for the long run. [[profile.md]] [[CHANGELOG.md]]`,
    followUps: ["experience", "available"],
  },
  {
    id: "timezone",
    title: "Which time zones can you overlap with?",
    audience: "recruiter",
    topic: "terms",
    tldr: "UTC+1 all year: full overlap with Europe, 2 hours behind the Gulf, afternoon overlap with US East.",
    keywords: "overlap hours working hours timezone utc gmt est pst cet place async meetings standup",
    tools: [read("profile.md")],
    answer: [
      "Tunisia is UTC+1 all year, because it does not change its clocks. In practice:",
      "",
      "- **Western and Central Europe:** 0 to 1 hour apart, so a full shared working day.",
      "- **Gulf (UTC+3):** I'm 2 hours behind.",
      "- **US East:** I'm 5 to 6 hours ahead, so the overlap is my afternoon and their morning.",
      "",
      "When a project needs it, I can work late hours or on a Saturday, though not as an everyday habit. At Pingoware I worked remotely, with clients in French and English. [[profile.md]]",
    ].join("\n"),
    followUps: ["available", "people"],
  },
  {
    id: "opensource",
    title: "Do you contribute to open source?",
    audience: "recruiter",
    topic: "background",
    tldr: "Yes: Lakrimosa, this website, a fix merged into Remotion, and small docs fixes in other repos.",
    keywords: "github oss contributions pull request public code repository community",
    tools: [read("projects/lakrimosa.md")],
    answer:
      "Yes. I built Lakrimosa, an open-source AI video engine, alone since 2025, and this website is open source too. In other projects, I had a fix merged into Remotion (the React video framework), made small documentation fixes in a few repositories, and contributed on Stack Overflow. [[projects/lakrimosa.md]]",
    followUps: ["lakrimosa", "different"],
  },
  {
    id: "chess",
    title: "Do you play chess?",
    audience: "recruiter",
    topic: "background",
    tldr: "Yes. Chess is how I switch off. Add me on Chess.com as GMLakreme or on Lichess as akrambgh, and send a challenge.",
    keywords: "chess lichess chess.com board games hobby hobbies outside work interests gmlakreme akrambgh puzzles grandmaster fide",
    tools: [read("interests/chess.md")],
    answer: [
      "Yes. Chess is how I switch off. Add me on either site and send a challenge:",
      "",
      "- **Chess.com:** [GMLakreme](https://www.chess.com/member/GMLakreme)",
      "- **Lichess:** [akrambgh](https://lichess.org/@/akrambgh)",
      "",
      "Both were opened in 2024; the page shows my live ratings. GMLakreme is the username, not a title. [[interests/chess.md]]",
    ].join("\n"),
    followUps: ["contact", "opensource"],
  },
  {
    id: "contact",
    title: "How do I reach you?",
    audience: "recruiter",
    topic: "terms",
    tldr: "Book a call on Cal.com, email me, or message me on LinkedIn. Available from January 2027.",
    keywords: "contact email phone linkedin interview schedule call next step hire talk cal",
    tools: [read("profile.md")],
    answer: [
      `- **Book a call:** [cal.com/akrambenghanem](${profile.booking})`,
      `- **Email:** [${profile.email}](mailto:${profile.email})`,
      `- [LinkedIn](${profile.linkedin}) · [GitHub](${profile.github}) · [X](${profile.x})`,
      "",
      "I'm open to work from January 2027, and always happy to connect with fellow engineers to talk shop or explore building together too. Paste a job description below first if you'd like to run a quick fit check. [[profile.md]]",
    ].join("\n"),
    followUps: ["resume", "timezone"],
  },

  {
    id: "dispatch",
    title: "What did you build for the delivery SaaS?",
    audience: "recruiter",
    topic: "work",
    tldr: "I designed and built Mouraqib's multi-party dispatch system: automatic routing to sub-contractors on one status model.",
    keywords: "mouraqib colicoli delivery logistics parcels carriers dispatch tracking cash on delivery",
    tools: [read("projects/mouraqib.md")],
    answer: [
      "Mouraqib (ColiColi) is a delivery and cash-on-delivery SaaS where I was the main maintainer across the merchant, HQ and finance apps and a field PWA.",
      "",
      "- **Dispatch:** I designed the APIs, infrastructure and one unified status model with an adapter per carrier so dispatch and tracking stay consistent across merchants, carriers and partner e-commerce/CRM SaaS integrations. Contradictory carrier statuses are never applied blindly; they are cross-checked and flagged for review. Dispatch runs automatically to sub-contractors, with exceptions flagged instead of applied blindly.",
      "- **Money:** a settlement engine pays merchants back, with the rules locked by Vitest tests.",
      "- **Partners:** a public API with idempotent retries and HMAC-signed webhooks.",
      "- **Scale:** the platform runs across merchant, HQ and finance apps and a field PWA, for multiple merchant organizations.",
      "",
      "[[projects/mouraqib.md]]",
    ].join("\n"),
    followUps: ["settlement", "strengths"],
  },
  {
    id: "haier",
    title: "What did you build at Haier HR?",
    audience: "recruiter",
    topic: "work",
    tldr: "The whole AI hiring platform: resume screening, AI voice interviews, sourcing and outreach, plus an MCP server for Claude and ChatGPT.",
    keywords: "haier hr recruiting ats platform screening pipeline mcp oauth voice interviews voice provider llm gateway linkedin chrome extension sse",
    tools: [read("projects/haier-hr.md")],
    answer: [
      "At [Haier HR](https://haier-hr.com), an AI recruiting platform (ATS), I worked across the product, not just one feature:",
      "",
      "- **The platform:** resume screening, the candidate pipeline, job requirements and interview grading, with AI at each step.",
      "- **AI voice interviews:** on a swappable voice-provider layer, with timestamped transcripts graded against job requirements, plus an end-to-end live CI tier.",
      "- **MCP server with OAuth 2.1:** so recruiters can run the ATS from Claude and ChatGPT, with scoped tokens, audit logs, rate limits and credit billing.",
      "- **One AI routing layer:** a provider-agnostic gateway for every AI call, with per-task model config, retries, fallbacks, and token/cost tracking billed to the right user.",
      "- **Outreach and real-time:** LinkedIn outreach from the product, a Vue 3 Chrome extension, server-sent events replacing 30-second polling, and fixes for lost-update races in background AI jobs.",
      "",
      "[[projects/haier-hr.md]]",
    ].join("\n"),
    followUps: ["llm", "testing"],
  },

  {
    id: "links",
    title: "Where can I see your code?",
    audience: "tech-lead",
    topic: "background",
    tldr: "My GitHub, live products (Mouraqib, Shopa, Haier HR, Lakrimosa), and a fix merged into Remotion.",
    keywords: "github code repo repository link links url profile portfolio see read public website demo",
    tools: [read("profile.md"), read("projects/lakrimosa.md")],
    answer: [
      `- **GitHub:** [${profile.github.replace("https://", "")}](${profile.github})`,
      "- **Live products:** [mouraqib.com](https://mouraqib.com) · [shopa.ovh](https://shopa.ovh) · [haier-hr.com](https://haier-hr.com) · [lakrimosa.vercel.app](https://lakrimosa.vercel.app)",
      "- **Merged upstream:** a fix in Remotion's `@remotion/transitions` (Aug 2026), [pull request #10951](https://github.com/remotion-dev/remotion/pull/10951).",
      `- **LinkedIn:** [${profile.linkedin.replace("https://www.", "")}](${profile.linkedin}) · **X:** [${profile.x.replace("https://", "")}](${profile.x})`,
      "",
      "Lakrimosa's repository is not public yet, so its source and benchmark docs can't be linked here. Ask me directly or book a call for a walkthrough. [[projects/lakrimosa.md]]",
    ].join("\n"),
    followUps: ["lakrimosa", "bench"],
  },

  // ---------- Tech lead ----------
  {
    id: "postgres",
    title: "How deep is your Postgres?",
    audience: "tech-lead",
    topic: "work",
    tldr: "I use Postgres every day, self-hosted and on Supabase: schema design, row-level security per organization, pg_cron and money rules.",
    keywords: "postgres postgresql sql database schema migrations rls row level security supabase queries indexes data model triggers pg_cron scale scaling cluster replica replication sharding race concurrency locking",
    tools: [read("skills/postgres.md"), read("projects/mouraqib.md"), read("projects/haier-hr.md")],
    answer: [
      "PostgreSQL, both self-hosted and on Supabase, is the database I use every day and have gone deepest on:",
      "",
      "- **Mouraqib:** I owned the data model—row-level security per organization, org-scoped functions, scheduled jobs with pg_cron, edge functions and the settlement engine's money rules. I rely on Postgres constraints, custom types, views, functions and extensions where they fit, and keep business orchestration in app code when that's cleaner, including handling ORM and Supabase migration conflicts. [[projects/mouraqib.md]]",
      "- **Haier HR:** Postgres behind Django REST, where I fixed lost-update races in background AI jobs. [[projects/haier-hr.md]]",
      "- **Search:** Postgres full-text search rather than a separate search engine.",
      "",
      "Not on record: running Postgres beyond one node (replication, sharding) or a dedicated DBA role. [[skills/postgres.md]]",
    ].join("\n"),
    followUps: ["settlement", "testing"],
  },
  {
    id: "settlement",
    title: "Walk me through the settlement engine",
    audience: "tech-lead",
    topic: "work",
    tldr: "A cash-on-delivery settlement engine: carriers collect cash, merchants get paid back accurately, and every settlement is checked three ways.",
    keywords: "backend money payments finance postgres database hardest system cash on delivery cod mouraqib reconciliation reconcile settlement",
    tools: [read("projects/mouraqib.md"), read("skills/postgres.md")],
    answer:
      "In Mouraqib/ColiColi, carriers collect cash from buyers on delivery, and that money has to get back to each merchant. I built the settlement engine that handles both automatic and manual remittances across in-house drivers and external delivery carriers. Daily cut-offs run in local time, per-merchant fees and taxes apply, and every parcel is checked three ways—against the carrier, the merchant, and our own records—so any payment gap is flagged instead of a parcel getting lost. Vitest suites lock those money rules, on a Postgres model I owned (row-level security per organization, pg_cron and edge functions). [[projects/mouraqib.md]] [[skills/postgres.md]]",
    followUps: ["live", "testing"],
  },
  {
    id: "live",
    title: "How does the live-comment pipeline stay up?",
    audience: "tech-lead",
    topic: "work",
    tldr: "A live-comment pipeline built for concurrent streams, with a fallback that keeps comments flowing when a feed drops.",
    keywords: "realtime websocket streaming scale reliability concurrency concurrent uptime feed interruption failover shopa tiktok events",
    tools: [read("projects/shopa.md"), read("skills/realtime.md")],
    answer:
      "In Shopa, sellers sell during live streams and buyers order by commenting, so dropping comments loses orders. I built a live-comment pipeline for concurrent streams with a fallback: each stream is read continuously, and a feed that goes quiet is replaced mid-stream. The design targets near-continuous uptime without losing the order flow. [[projects/shopa.md]] [[skills/realtime.md]]",
    followUps: ["settlement", "llm"],
  },
  {
    id: "llm",
    title: "What have you shipped with LLMs?",
    audience: "tech-lead",
    topic: "work",
    tldr: "Two years of production LLM work: in Haier HR (MCP server, voice interviews, multi-provider routing) and Lakrimosa (LLMs writing typed video).",
    keywords: "ai machine learning gpt claude agents mcp voice rag model",
    tools: [read("projects/haier-hr.md"), read("projects/lakrimosa.md"), read("skills/llm-apps.md")],
    answer: [
      "- **Haier HR:** an MCP server with OAuth 2.1 so recruiters run the ATS from Claude and ChatGPT (scoped tokens, audit logs, rate limits, credit billing), AI voice interviews on a swappable provider layer, graded end to end in CI, and one provider-agnostic gateway for every AI call—with per-task model routing, fallbacks, cost tracking, and tight prompt engineering to keep costs down and outputs accurate. [[projects/haier-hr.md]]",
      "- **Lakrimosa:** multimodal orchestration where LLMs combine media and write films as typed, Zod-checked scene JSON, repaired and critiqued before rendering. [[projects/lakrimosa.md]]",
      "",
      "[[skills/llm-apps.md]]",
    ].join("\n"),
    followUps: ["lakrimosa", "agents"],
  },
  {
    id: "lakrimosa",
    title: "What is Lakrimosa?",
    audience: "tech-lead",
    topic: "lakrimosa",
    tldr: "An open-source AI video engine I built alone: versioned VideoIR, defined AI shots (like Veo), deterministic MP4s, and an in-browser studio.",
    keywords: "video engine remotion open source side project own render veo comfyui versioning cuts",
    tools: [read("projects/lakrimosa.md")],
    answer:
      "Lakrimosa is an open-source AI video engine I took from an idea in 2025 to a full product with an in-browser studio (live at [lakrimosa.vercel.app](https://lakrimosa.vercel.app)). Instead of generating uncontrolled pixels, an LLM writes typed VideoIR JSON with versioned cuts and defined generative shots (such as Veo takes and ComfyUI live plates). Schemas validate and repair it, a compiler turns it into React/Remotion, and a cloud renderer outputs deterministic MP4s—full-length films, not 8-second clips. It includes an in-browser editor with 2-way human/agent rebase, a Bun API server and automated schema, layout, studio and golden-frame test suites, and a 10-second 1080p render costs about $0.02 on Cloud Run. [[projects/lakrimosa.md]]",
    followUps: ["llm", "agents"],
  },
  {
    id: "testing",
    title: "How do you test and ship?",
    audience: "tech-lead",
    topic: "work",
    tldr: "I pick critical use cases and wire unit-to-E2E gates into CI/CD (Playwright, Cypress, Vitest), balancing coverage against runtime and cost.",
    keywords: "ci cd quality e2e playwright cypress deploy pipeline",
    tools: [read("skills/testing.md")],
    answer:
      "I identify the critical use cases first—including performance requirements, not just functional paths—and match the test level to the risk while keeping CI time and compute practical. In Shopa and Haier HR I wired Playwright (mocked and real-AI tiers, parallel-safe test accounts) and Cypress E2E suites to gate branch-based deploys, alongside migration-safety lint and production-like staging. In Mouraqib, Vitest suites lock the money rules, and Lakrimosa runs automated schema, layout, studio and golden-frame test suites. [[skills/testing.md]]",
    followUps: ["settlement", "agents"],
  },
  {
    id: "agents",
    title: "How do you use coding agents?",
    audience: "tech-lead",
    topic: "work",
    tldr: "Daily, sorting work by blast radius: I delegate bounded tasks backed by tests, review critical decisions, and write my own agent skills and docs.",
    keywords: "ai tools copilot claude code cursor productivity workflow",
    tools: [read("profile.md"), read("projects/lakrimosa.md")],
    answer:
      "I use coding agents daily (plan-first builds, scoped audits and parallel git worktrees), sorting tasks by blast radius. Low-risk changes where tests catch regressions quickly can move fast; anything touching architecture, money or existing product constraints gets a close review from me because I hold context the agent doesn't have. I also write my own agent skills and docs—Lakrimosa ships an AGENTS.md and five agent skills—and stay current with agent tooling. [[profile.md]] [[projects/lakrimosa.md]]",
    followUps: ["testing", "llm"],
  },
  {
    id: "different",
    title: "What makes Lakrimosa different?",
    audience: "tech-lead",
    topic: "lakrimosa",
    tldr: "Typed VideoIR instead of loose pixels: versioned cuts with 2-way human/agent rebase, defined AI shots (like Veo), pre-render verification, and deterministic renders.",
    keywords: "innovation novel unique idea architecture design verify validate deterministic typed ir competitor hyperframes veo comfyui versioning versions rebase shots plates cutout reframing",
    tools: [read("projects/lakrimosa.md")],
    answer: [
      "Most AI video tools generate loose pixels or raw HTML, which you can't reliably edit, version or verify before rendering. Lakrimosa makes the film **typed VideoIR data** designed for any LLM or person to edit together:",
      "",
      "- **Generative AI shots as typed scenes.** Instead of hoping one prompt finishes a video, you define generative video and still plates (like Veo takes and ComfyUI workflows) right inside the film, place typography behind cut-out moving subjects, protect real products (Product Guard), and reframe the same take across formats (16:9 to 9:16).",
      "- **Versioning and 2-way live rebase.** Named cuts and versions with per-scene 2-way rebasing keep human timeline edits and coding-agent edits out of each other's way, with undo across agent changes.",
      "- **Zero-render verification ladder.** Schema and cross-references, layout (collisions, overflow, contrast, blank frames), motion, intent assertions (`no-overlap`, `arrives-by`, `in-safe-zone`), then determinism and SSIM/golden-frame regression—visual contact-sheet inspection comes last, not first.",
      "- **Deterministic and continuous across scenes.** Seeded renders (same input, same bytes) plus persistent entities interpolated smoothly across cuts with a continuity graph.",
      "- **Built for agents.** An AGENTS.md, a modular IR reference and five agent skills, so a coding agent can author and repair films.",
      "",
      "[[projects/lakrimosa.md]]",
    ].join("\n"),
    followUps: ["bench", "editor", "skills"],
  },
  {
    id: "bench",
    title: "What are the numbers behind Lakrimosa?",
    audience: "tech-lead",
    topic: "lakrimosa",
    tldr: "Early benchmarks: 2.6× smaller than hand-written Remotion at comparable render speed; about $0.02 per 10-second 1080p render on Cloud Run.",
    keywords: "benchmark benchmarks numbers metrics performance speed faster latency cost render time measured tokens size",
    tools: [read("projects/lakrimosa.md")],
    answer: [
      "These are early figures from local and Cloud Run benchmarks (real-user numbers will follow after launch):",
      "",
      "- **2.6× smaller than equivalent hand-written Remotion** (3.7k vs 9.7k tokens) at comparable render speed.",
      "- **Cloud Run cost:** about $0.02 per 10-second 1080p render, using cost-aware chunking and parallel REST stitching.",
      "- **Shader pixel budgets:** capping full-screen shader work keeps software-GL renders near parity instead of hanging or stalling.",
      "",
      "[[projects/lakrimosa.md]]",
    ].join("\n"),
    followUps: ["incident", "different"],
  },
  {
    id: "incident",
    title: "What went wrong once, and what did you do about it?",
    audience: "tech-lead",
    topic: "lakrimosa",
    tldr: "Two lessons shaping Lakrimosa: one-shot LLM generation failed until I made it step-by-step, and a Cloud Run burst load test exposed why it needed a shared queue.",
    keywords: "incident outage failure mistake postmortem hardest challenge debugging lesson learned bug scale production queue concurrency race burst load",
    tools: [read("projects/lakrimosa.md")],
    answer: [
      "Two lessons that shaped Lakrimosa:",
      "",
      "- **One-shot LLM generation didn't hold up.** Lakrimosa originally asked the model for a whole film in one shot. I learned the hard way that LLMs need to work step by step—plan, write, validate, repair—while keeping continuity across steps in the pipeline.",
      "- **Cloud Run burst load test.** When I ran two 64-task render jobs at once, tasks that took ~27 s alone never finished, the stitcher stalled at 15 of 61 chunks for over 470 s, and 46 of 64 tasks in the second job failed. Cloud Run runs concurrent executions on shared capacity with no queue or isolation (and bills a 1-minute minimum per task: 64 minutes billed for ~28 minutes of work). I diagnosed the shape problem and designed a shared chunk queue with a fixed pool of warm workers.",
      "",
      "[[projects/lakrimosa.md]]",
    ].join("\n"),
    followUps: ["bench", "settlement"],
  },
  {
    id: "editor",
    title: "What can the Lakrimosa editor do?",
    audience: "tech-lead",
    topic: "lakrimosa",
    tldr: "A full in-browser studio: canvas, frame-exact timeline, versioned cuts with 2-way agent rebase, and an AI prompt bar with diffs.",
    keywords: "editor ui interface timeline canvas keyframes storyboard inspector prompt frontend react visual versions rebase ssim",
    tools: [read("projects/lakrimosa.md"), read("skills/frontend.md")],
    answer: [
      "An in-browser studio (React and Vite) for the same typed film the AI writes, so a person and an agent can edit the same data without stepping on each other:",
      "",
      "- **Versions & 2-way live rebase:** switch between named cuts and versions, and merge coding-agent edits per scene cleanly with full undo.",
      "- **Canvas** with on-stage handles and an **inspector**, where elements can be replaced, duplicated and animated while keeping identity across scenes.",
      "- **Frame-exact multi-track timeline** with a curve and easing editor and keyframe editing.",
      "- **AI prompt bar** with a diff viewer, so model changes can be reviewed before they land.",
      "- **Storyboard mode** (brief, scene strip and board), continuity editing across scene seams, an asset library with background cutout, and a command palette.",
      "",
      "Every edit is checked automatically (schema, layout, motion, SSIM and golden-frame regression), covered by Vitest suites alongside the compiler and renderer. [[projects/lakrimosa.md]] [[skills/frontend.md]]",
    ].join("\n"),
    followUps: ["skills", "different"],
  },
  {
    id: "skills",
    title: "What agent skills did you write?",
    audience: "tech-lead",
    topic: "lakrimosa",
    tldr: "Five agent skills and two agents that teach a coding agent to make films.",
    keywords: "skills agent agents claude code opencode prompts harness workflow router brief mcp tooling plugin wrote written built",
    tools: [read("projects/lakrimosa.md"), read("AGENTS.md")],
    answer: [
      "Five skills that teach a coding agent to make films with Lakrimosa:",
      "",
      "- **`lak`**, the mandatory entry point. It resumes a project from its `BRIEF.md` and `STORYBOARD.md`, captures intent once, and routes to the right workflow.",
      "- **`lak-motion`**: craft and taste, backed by reusable motion primitives, blocks, blueprints and rules.",
      "- **`lak-film`** (multi-scene order), **`lak-critique`** and **`lakrimosa-choreography`**.",
      "",
      "Plus a JSON-only film-author agent with every other tool denied, and a reviewer agent for ported components. One rule keeps them honest: field facts live in the IR reference, taste and process live in skills, and skills link to the reference instead of copying it. [[projects/lakrimosa.md]]",
    ].join("\n"),
    followUps: ["different", "llm"],
  },
  {
    id: "stack",
    title: "What is your tech stack?",
    audience: "tech-lead",
    topic: "work",
    tldr: "I pick tools for the problem and adapt to the team's stack; day to day: TypeScript, Python, Vue, React, Node/Bun, Postgres/Supabase, Docker, Cloud Run, Playwright.",
    keywords: "stack technologies tools languages frameworks skills typescript python vue react node postgres",
    tools: [read("skills/frontend.md"), read("skills/postgres.md"), read("skills/devops.md")],
    answer: [
      "The stack matters less than solving the problem well, and I'm comfortable picking up whatever a team uses. What I've shipped with most:",
      "",
      "- **Languages:** TypeScript, JavaScript, Python, SQL (PL/pgSQL).",
      "- **Frontend:** Vue 3 (Pinia), React, Vite, Tailwind CSS, offline-first PWAs. [[skills/frontend.md]]",
      "- **Backend:** Node.js, Django REST Framework, Deno, Bun. **Data:** PostgreSQL and Supabase (RLS, edge functions, Realtime, pg_cron). [[skills/postgres.md]]",
      "- **Delivery:** GitHub Actions, Docker, Linux, Google Cloud Run, Sentry; Playwright, Cypress, Vitest. [[skills/devops.md]] [[skills/testing.md]]",
      "- **AI:** LLM APIs, multi-provider routing, MCP, voice AI, Remotion. [[skills/llm-apps.md]]",
      "",
      "Paste a job description to see how it lines up with this list.",
    ].join("\n"),
    followUps: ["strengths", "gaps"],
  },
  {
    id: "about",
    title: "How does this website work?",
    audience: "recruiter",
    topic: "terms",
    tldr: "Built with React, Vite, and coding agents under my direction (MIT open source). Every answer is grounded in my record and reviewed by me—nothing is generated live or hallucinated.",
    keywords: "about aboutthispage page website site chatbot bot ai model who made built created trust real person powered how works hallucinate hallucination",
    tools: [read("AGENTS.md")],
    answer: [
      "This site is a static React + Vite app (hosted on Vercel) built from one TypeScript record that renders five role-focused résumé pages, `/llms.txt`, and this `/agent` workspace. I built it with coding agents under my direction—architecture, design decisions, eval suites, and every fact are mine, and the source is MIT open source on [GitHub](https://github.com/BarriBarri20/akram-site).",
      "",
      "**Zero live generation, no hallucination:** nothing on this page is generated on the fly. Every answer is prepared ahead of time, grounded in my workspace files, and reviewed and verified by me (or quoted word for word from my record). A small classification model (Jev) only picks which prepared answer or record line fits your question; anything missing is marked **not on record**. [[AGENTS.md]]",
    ].join("\n"),
    followUps: ["opensource", "agents", "contact"],
  },
];

// Questions for an interviewer, shown in the deep-dive mode. They only ask; they claim nothing
// beyond the answer they sit under.
const PROBES: Record<string, string> = {
  experience: "What did you own end to end at Pingoware, and what did you hand over when you left?",
  people: "What changed in how the interns worked after you reviewed their code?",
  strengths: "Which of these products would you rebuild differently today, and how?",
  gaps: "How would you ramp up on Kubernetes or AWS in your first month?",
  dispatch: "How does one status model work across 5 carriers with different APIs?",
  postgres: "How does row-level security per organization interact with background jobs and edge functions?",
  settlement: "How does the three-way reconciliation check find a money gap, and what happens next?",
  live: "When the direct WebSocket goes quiet, how does the failover ladder decide to switch feeds?",
  llm: "Why one choke point for every AI call, and how does cost get billed to the right user?",
  testing: "Which bug did an end-to-end suite catch that unit tests would have missed?",
  agents: "Which parts of the work do you never hand to a coding agent, and why?",
  stack: "Which of these would you pick for a new product today, and why?",
  lakrimosa: "Walk through one film from prompt to MP4: where can it fail, and what catches it?",
  different: "Which rung of the verification ladder rejects the most bad films?",
  bench: "How did you benchmark the typed VideoIR format against hand-written Remotion?",
  incident: "Why does a shared chunk queue fix the burst problem, and what do warm workers cost?",
  editor: "How do the editor and the AI prompt change the same film without overwriting each other?",
  skills: "Why keep field facts in the IR reference and taste in the skills?",
};
for (const chat of chats) chat.probe = PROBES[chat.id];

export const chatById = (id: string) => chats.find((c) => c.id === id);

export const SUGGESTED = ["available", "resume", "strengths", "settlement", "llm", "different"];

export const TOPICS: { id: Topic; label: string; short: string }[] = [
  { id: "terms", label: "Availability and terms", short: "Terms" },
  { id: "background", label: "Background", short: "Background" },
  { id: "work", label: "Work and engineering", short: "Work" },
  { id: "lakrimosa", label: "Lakrimosa", short: "Lakrimosa" },
];
export const topicOf = (id: Topic) => TOPICS.find((t) => t.id === id)!;

// What the matcher sees for each answer: its title plus the ways people ask it (asks.ts).
const docs: Doc[] = chats.map((c) => ({ id: c.id, title: c.title, asks: ASKS[c.id] ?? [], keywords: c.keywords, body: `${c.tldr}\n${c.answer}` }));
// A real skill name is never "corrected" into another word: "Scala" stays Scala, not "scale".
const protect = (word: string) =>
  TERMS.some((t) => new RegExp(t.re.source, t.re.flags.replace("g", "")).exec(word)?.[0].length === word.length);

/**
 * The prepared answer for a typed question, with any answers that matched almost as well, or
 * null when none covers it well enough.
 */
/** Prepared answers close to a question that none answers well: "try a close question". */
export const closest = (query: string, min: number, max = 3) =>
  rank(query, docs, { protect })
    .filter((r) => r.score >= min)
    .slice(0, max)
    .map((r) => r.id);

/** The local matcher's answers for a question, best first, with their scores (match.ts `rank`). */
export const localRanked = (query: string, max = 8) => rank(query, docs, { protect }).slice(0, max);
export const localTop = (query: string) => localRanked(query, 1)[0];

/** The parts of a prepared answer a question can point at: its sentences and list items, split at
 * line breaks and sentence ends (never after a digit, inside brackets or links). Markdown kept, so
 * the page can show the one that answers first. Nothing is rewritten. */
export function sentences(answer: string): string[] {
  const out: string[] = [];
  for (const block of answer.split(/\n+/)) {
    let depth = 0;
    let start = 0;
    for (let i = 0; i < block.length; i++) {
      const c = block[i];
      if (c === "[" || c === "(") depth++;
      else if ((c === "]" || c === ")") && depth > 0) depth--;
      else if (depth === 0 && /[.!?]/.test(c) && block[i + 1] === " " && !/\d/.test(block[i - 1] ?? "") && !/\b(e\.g|i\.e|vs|etc)$/i.test(block.slice(0, i))) {
        out.push(block.slice(start, i + 1).trim());
        start = i + 1;
      }
    }
    out.push(block.slice(start).trim());
  }
  // A citation alone ("[[profile.md]]") belongs to the sentence before it.
  return out.reduce<string[]>((acc, part) => {
    if (/^(\[\[[^\]]+\]\]\s*)+$/.test(part) && acc.length) acc[acc.length - 1] += ` ${part}`;
    else if (part) acc.push(part);
    return acc;
  }, []);
}

/** Markdown as plain text for Jev: no citations, links reduced to their words. */
export const forModel = (md: string) =>
  md
    .replace(/\[\[[^\]]+\]\]/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/[*`_]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Measured on the cached sets: at `example` ≥ 0.95 the question is nearly one of the example
 * phrasings, and the local answer was right on all of them (117 of 289, 57 of 178 held out). */
const INSTANT = 0.95;

/** The prepared answer for a question that is nearly one of its example phrasings, or null. Such a
 * question needs no model: the page answers it at once. */
export function nearlyAsked(query: string): string | null {
  const top = localTop(query);
  return top && top.example >= INSTANT ? top.id : null;
}

// "Is he free to start and what languages does he code in?": the second question starts after a
// question mark, a comma, "+"/"&", or "and"/"also"/"plus" followed by a question word.
const SPLIT = /\s*(?:\?\s+|,\s*(?:and|also|plus)?\s*|\s\+\s|\s&\s|\.\s+(?:also\s+)?|\s(?:and also|also|and|plus)\s(?=(?:what|how|is|does|do|did|can|could|has|have|where|which|who|when|why|tell|link|show|explain|any)\b))/i;

/** A message that asks two things, each answered by a different prepared answer: their ids, in
 * the order asked, or null. Each half has to be matched on its own with the matcher's usual
 * confidence (tests/outcome-questions.json: 11 of 12 two-part messages; 2 false fires in 546 single
 * questions, one of them really two questions). */
export function twoAnswers(query: string): [string, string] | null {
  const parts = query.split(SPLIT).map((p) => p.trim()).filter((p) => p.split(/\s+/).length >= 3);
  if (parts.length !== 2) return null;
  const [a, b] = parts.map((p) => answerFor(p)?.chat.id);
  return a && b && a !== b ? [a, b] : null;
}

export function answerFor(query: string): { chat: Chat; alts: string[]; onTopic: boolean; weak: boolean } | null {
  const hit = bestMatch(query, docs, { protect });
  // Weak: answered below the confident threshold, so it may not be what was asked.
  return hit ? { chat: chatById(hit.id)!, alts: hit.alts, onTopic: hit.onTopic, weak: hit.score < TUNING.confident } : null;
}
