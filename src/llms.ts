// Builds /llms.txt (https://llmstxt.org) from the same data as the page, so assistants that
// read the site get the full record in plain Markdown, never a stale copy.
import { chess, earlier, education, extras, habits, profile, projectOrder, projects, skills } from "./data.ts";
import { NAME, SITE, VERSION_IDS, versions } from "./versions.ts";

const url = (path: string) => `${SITE}${path === "/" ? "/" : path}`;

export function llmsTxt(): string {
  const lines: string[] = [];
  const push = (...l: string[]) => lines.push(...l);

  push(
    `# ${NAME}`,
    "",
    `> Creator of Lakrimosa (open-source AI video engine, https://lakrimosa.vercel.app) and full-stack / AI software engineer in ${profile.place}. 3+ years shipping production SaaS at Pingoware (Aug 2023 to Oct 2026, remote, full-time from Feb 2024), working directly with clients. Available from January 2027 for remote, hybrid or relocation.`,
    "",
    "The facts are the same in every résumé version; only the order and emphasis change.",
    "",
    "## Contact",
    "",
    `- Email: ${profile.email}`,
    `- LinkedIn: ${profile.linkedin}`,
    `- GitHub: ${profile.github}`,
    `- X: ${profile.x}`,
    ...(profile.booking ? [`- Booking: ${profile.booking}`] : []),
    "",
    "## Résumé versions",
    "",
  );
  push("- Each link is one full HTML page of this site, reshaped for that role.");
  for (const id of VERSION_IDS) {
    const v = versions[id];
    push(`- [${v.title}](${url(v.path)}): ${v.description} PDF: ${SITE}${v.pdf}`);
  }

  push(
    "",
    "## Ask my AI (/agent)",
    "",
    `- Zero-hallucination Q&A ([${url("/agent")}](${url("/agent")})): Every answer is written and reviewed by ${NAME} and cited to his record—nothing is generated live or hallucinated. A model only routes the question to the matching prepared answer and declines when a detail is not on record.`,
    `- Job-description fit check ([${url("/agent?fit")}](${url("/agent?fit")})): Paste a job posting to get a grounded breakdown of matching experience, gaps, and relevant projects.`,
    `- Plain-text record ([${url("/llms.txt")}](${url("/llms.txt")})): Full site content in Markdown for AI assistants, alongside 5 role-focused HTML/PDF résumé views.`,
  );

  push("", "## Projects", "");
  const ordered = projectOrder.fullstack
    .map((id) => projects.find((p) => p.id === id))
    .filter((p): p is (typeof projects)[number] => Boolean(p));
  for (const p of ordered) {
    push(`### ${p.name}`, "", `${p.what}. ${p.context === "Pingoware" ? "At Pingoware" : "Open source"}, ${p.role}.`, "");
    for (const point of p.points) push(`- ${point.text}`);
    push("", `Stack: ${p.stack.join(", ")}.`);
    if (p.links?.length) push(`Links: ${p.links.map((l) => `[${l.text}](${l.href})`).join(", ")}.`);
    push("");
  }

  push("## How I work", "");
  for (const h of habits) push(`- **${h.title}.** ${h.text}`);

  push("", "## Skills", "");
  for (const s of skills.fullstack) push(`- **${s.label}:** ${s.items}`);

  push("", "## Chess", "");
  for (const p of chess.profiles) push(`- ${p.site}: [${p.handle}](${p.href}) (since ${p.since})`);
  push("Both profiles are public; add him on either site and send a challenge. The site reads live ratings from each.");

  push("", "## Earlier experience", "");
  for (const e of earlier) push(`- ${e.title}, ${e.where} (${e.when}): ${e.text}`);

  push("", "## Education", "");
  for (const e of education) push(`- ${e.title}, ${e.where}, ${e.when}.${e.text ? ` ${e.text}` : ""}`);

  push("");
  for (const x of extras) push(`- **${x.label}:** ${x.text}`);

  return lines.join("\n") + "\n";
}

export function sitemapXml(): string {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [...VERSION_IDS.map((id) => versions[id].path), "/agent"]
    .map((path) => `  <url><loc>${url(path)}</loc><lastmod>${today}</lastmod></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function robotsTxt(): string {
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\n# For AI assistants: the full résumé in plain text is at ${SITE}/llms.txt\nSitemap: ${SITE}/sitemap.xml\n`;
}
