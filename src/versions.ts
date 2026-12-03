// The five résumé versions. Slugs are public links that go into job applications:
// never rename one after it has been sent. Read by the page and by vite.config.ts,
// which writes one HTML file per slug so link previews name the version.

export const VERSION_IDS = ["fullstack", "backend", "ai", "video", "fde"] as const;
export type VersionId = (typeof VERSION_IDS)[number];

export type VersionMeta = {
  id: VersionId;
  path: string; // "/" for the default version
  /** Completes "You're hiring for a/an …". */
  role: string;
  article: "a" | "an";
  /** Short name for menus and buttons. */
  label: string;
  title: string; // résumé title, as printed on the PDF
  pdf: string;
  description: string; // meta description and link previews
};

export const versions: Record<VersionId, VersionMeta> = {
  fullstack: {
    id: "fullstack",
    path: "/",
    role: "full-stack engineer",
    article: "a",
    label: "Full-stack",
    title: "Full-Stack Software Engineer",
    pdf: "/cv/Akram_Ben_Ghanem_FullStack_Resume.pdf",
    description:
      "Creator of Lakrimosa (AI video engine) & Full-Stack Engineer. 3+ years shipping SaaS in TypeScript, React/Vue, Python & Postgres. Available Jan 2027.",
  },
  backend: {
    id: "backend",
    path: "/backend",
    role: "backend engineer",
    article: "a",
    label: "Backend",
    title: "Backend & Platform Engineer",
    pdf: "/cv/Akram_Ben_Ghanem_Backend_Resume.pdf",
    description:
      "Backend & Platform Engineer. Postgres at scale, COD settlement engines, partner APIs, webhooks & real-time pipelines in Node, Deno & Django. Jan 2027.",
  },
  ai: {
    id: "ai",
    path: "/ai",
    role: "AI engineer",
    article: "an",
    label: "AI engineer",
    title: "AI Engineer, LLM Applications & Agents",
    pdf: "/cv/Akram_Ben_Ghanem_AI_Engineer_Resume.pdf",
    description:
      "Creator of Lakrimosa (AI video engine) & AI Engineer. MCP servers for Claude & ChatGPT, AI voice interviews, LLM routing & agent tooling.",
  },
  video: {
    id: "video",
    path: "/video",
    role: "video tools engineer",
    article: "a",
    label: "Video tools",
    title: "Software Engineer, Video, Rendering & Creative Tools",
    pdf: "/cv/Akram_Ben_Ghanem_Video_Tools_Resume.pdf",
    description:
      "Creator of Lakrimosa, open-source AI video engine on React, Remotion & Cloud Run. Software engineer for video, rendering & creative tools.",
  },
  fde: {
    id: "fde",
    path: "/fde",
    role: "forward-deployed engineer",
    article: "a",
    label: "Forward-deployed",
    title: "Forward-Deployed & Founding Engineer",
    pdf: "/cv/Akram_Ben_Ghanem_Forward_Deployed_Resume.pdf",
    description:
      "Forward-Deployed & Founding Engineer. Ships production SaaS directly with clients in English & French across TypeScript, Python & Postgres.",
  },
};

// Where this content is actually served. Canonical tags, og:url, llms.txt, sitemap.xml and
// robots.txt all follow this one line.
export const SITE = "https://akrambgh.com";
export const NAME = "Akram Ben Ghanem";

export const pageTitle = (v: VersionMeta) =>
  v.id === "fullstack" ? `${NAME} — ${v.title}, Creator of Lakrimosa` : `${NAME}, ${v.title}`;

export function versionFromPath(pathname: string): VersionId {
  const slug = pathname.replace(/\/+$/, "").replace(/\.html$/, "").split("/").pop() ?? "";
  const match = VERSION_IDS.find((id) => versions[id].path === `/${slug}`);
  return match ?? "fullstack";
}
