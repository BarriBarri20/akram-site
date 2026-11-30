// Final build step. The client build leaves dist/ with an empty <div id="root"></div>;
// this renders each résumé version into that shell, then writes one HTML file per
// version plus llms.txt, sitemap.xml and robots.txt. Nothing here runs in the browser.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dist = (file) => fileURLToPath(new URL(`../dist/${file}`, import.meta.url));
const ssr = await import(new URL("../dist-ssr/ssr.js", import.meta.url));
const HEAD = /<!--version-head-->[\s\S]*?<!--\/version-head-->/;

const shell = readFileSync(dist("index.html"), "utf8");
const pages = [];
for (const id of ssr.VERSION_IDS) {
  const v = ssr.versions[id];
  // Function replacements, so "$" in the markup can never be read as a pattern.
  const html = shell
    .replace(HEAD, () => ssr.headFor(id))
    .replace('<div id="root"></div>', () => `<div id="root">${ssr.bodyFor(id)}</div>`);
  const file = v.path === "/" ? "index.html" : `${v.path.slice(1)}.html`;
  writeFileSync(dist(file), html);
  pages.push(file);
}

// main.tsx loads the chat as its own chunk; agent.html names that chunk and its stylesheet up
// front, so the prerendered chat is styled at first paint and its script downloads in parallel.
const manifest = JSON.parse(readFileSync(dist(".vite/manifest.json"), "utf8"));
const chunk = manifest["src/agent/AgentPage.tsx"];
if (!chunk) throw new Error("No chat chunk in the build manifest: is AgentPage still imported lazily?");
const preload = [
  ...(chunk.css ?? []).map((f) => `<link rel="stylesheet" href="/${f}" />`),
  `<link rel="modulepreload" href="/${chunk.file}" />`,
].join("\n    ");
const agent = shell
  .replace(HEAD, () => `${ssr.agentHead()}\n    ${preload}`)
  .replace('<div id="root"></div>', () => `<div id="root">${ssr.agentBody()}</div>`);
writeFileSync(dist("agent.html"), agent);
pages.push("agent.html");

writeFileSync(dist("llms.txt"), ssr.llmsTxt());
writeFileSync(dist("robots.txt"), ssr.robotsTxt());
writeFileSync(dist("sitemap.xml"), ssr.sitemapXml());
console.log(
  `Prerendered ${pages.length} pages into dist/: ${pages.join(", ")} (+ llms.txt, robots.txt, sitemap.xml)`,
);
