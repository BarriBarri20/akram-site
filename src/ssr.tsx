// Server-side rendering of the page. The build renders every version to static HTML so
// this site is fully readable without JavaScript: recruiters' ATS crawlers, chat and email
// link previews, and AI assistants (ChatGPT and friends) all see the real content, and
// each version is a plain URL an assistant can fetch: see /llms.txt.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App.tsx";
import { AgentPage } from "./agent/AgentPage.tsx";
import { projects } from "./data.ts";
import { NAME, SITE, VERSION_IDS, pageTitle, versions, type VersionId } from "./versions.ts";
import { llmsTxt, robotsTxt, sitemapXml } from "./llms.ts";

export { VERSION_IDS, versions, llmsTxt, robotsTxt, sitemapXml };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The projects as schema.org CreativeWork items, so search engines can read the work itself. */
const projectsLd = () =>
  JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${NAME} — projects`,
    itemListElement: projects.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "CreativeWork",
        name: p.name,
        description: p.what,
        author: { "@type": "Person", name: NAME, url: SITE },
        keywords: p.stack.join(", "),
        ...(p.links?.[0]?.href ? { url: p.links[0].href } : {}),
      },
    })),
  }).replace(/</g, "\\u003c");

/** The <head> title, description and link-preview tags for one version's HTML file. */
export function headFor(id: VersionId): string {
  const v = versions[id];
  const url = `${SITE}${v.path === "/" ? "/" : v.path}`;
  const title = esc(pageTitle(v));
  const description = esc(v.description);
  return `<!--version-head-->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="profile" />
    <meta property="og:site_name" content="${esc(NAME)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta name="twitter:card" content="summary" />
    <link rel="alternate" type="text/markdown" href="/llms.txt" title="Résumé for AI assistants" />
    <script type="application/ld+json">${projectsLd()}</script>
    <!--/version-head-->`;
}

/** The page's full markup for one version, rendered to static HTML. */
export function bodyFor(id: VersionId): string {
  return renderToString(createElement(App, { initialVersion: id }));
}

// /agent is prerendered too: without its own HTML file the static host has nothing to serve at
// that path, and the prerendered brief gives link previews and crawlers real content.
const AGENT_TITLE = `Ask about ${NAME}`;
const AGENT_DESCRIPTION = `Ask about ${NAME}'s work and get prepared answers with their sources, or paste a job description to see where he fits.`;

export function agentHead(): string {
  const url = `${SITE}/agent`;
  return `<!--version-head-->
    <title>${esc(AGENT_TITLE)}</title>
    <meta name="description" content="${esc(AGENT_DESCRIPTION)}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${esc(NAME)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${esc(AGENT_TITLE)}" />
    <meta property="og:description" content="${esc(AGENT_DESCRIPTION)}" />
    <meta name="twitter:card" content="summary" />
    <!--/version-head-->`;
}

export function agentBody(): string {
  return renderToString(createElement(AgentPage));
}
