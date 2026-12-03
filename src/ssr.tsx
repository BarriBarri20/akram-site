// Server-side rendering of the page. The build renders every version to static HTML so
// this site is fully readable without JavaScript: recruiters' ATS crawlers, chat and email
// link previews, and AI assistants (ChatGPT and friends) all see the real content, and
// each version is a plain URL an assistant can fetch: see /llms.txt.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App.tsx";
import { AgentPage } from "./agent/AgentPage.tsx";
import { chess, profile, projectOrder, projects } from "./data.ts";
import { NAME, SITE, VERSION_IDS, pageTitle, versions, type VersionId } from "./versions.ts";
import { llmsTxt, robotsTxt, sitemapXml } from "./llms.ts";

export { VERSION_IDS, versions, llmsTxt, robotsTxt, sitemapXml };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const serializeJsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
const OG_IMAGE = `${SITE}/og.png`;
const OG_ALT = "Akram Ben Ghanem — Full-Stack & AI Software Engineer, Creator of Lakrimosa";
const OG_IMAGE_OBJ = {
  "@type": "ImageObject",
  "@id": `${SITE}/#og-image`,
  url: OG_IMAGE,
  width: 1200,
  height: 630,
  caption: OG_ALT,
};

function breadcrumbNode(url: string, label: string) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${url}#breadcrumb`,
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: label, item: url },
    ],
  };
}

function websiteNode() {
  return {
    "@type": "WebSite",
    "@id": `${SITE}/#website`,
    name: NAME,
    alternateName: ["akrambgh", "Akram Ben Ghanem — Software Engineer"],
    url: `${SITE}/`,
    description:
      "Personal hiring site of Akram Ben Ghanem — creator of Lakrimosa (open-source AI video engine) and full-stack/AI engineer. Features 5 role-focused résumé views, /llms.txt, and a zero-hallucination /agent Q&A & job-fit checker backed by reviewed, cited answers (no live LLM generation).",
    inLanguage: "en",
    publisher: { "@id": `${SITE}/#person` },
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE}/agent?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

function personNode(jobTitle: string, description: string) {
  return {
    "@type": "Person",
    "@id": `${SITE}/#person`,
    name: NAME,
    identifier: "akrambgh",
    givenName: "Akram",
    familyName: "Ben Ghanem",
    alternateName: ["BarriBarri20", "GMLakreme", "akrambgh"],
    jobTitle,
    description,
    url: `${SITE}/`,
    image: OG_IMAGE_OBJ,
    email: `mailto:${profile.email}`,
    address: { "@type": "PostalAddress", addressLocality: "Ghomrassen", addressCountry: "TN" },
    alumniOf: { "@type": "EducationalOrganization", name: "ENISo (National Engineering School of Sousse)" },
    knowsAbout: [
      "Lakrimosa",
      "VideoIR",
      "Software engineering",
      "TypeScript",
      "Python",
      "PostgreSQL",
      "Node.js",
      "Django REST Framework",
      "Supabase",
      "Vue.js",
      "React",
      "Remotion",
      "Cloud Run",
      "LLM applications",
      "AI agents",
      "MCP",
      "Video rendering",
    ],
    knowsLanguage: ["ar", "en", "fr"],
    sameAs: [profile.linkedin, profile.github, profile.x, ...chess.profiles.map((c) => c.href)],
  };
}

function lakrimosaNode() {
  return {
    "@type": "SoftwareApplication",
    "@id": `${SITE}/#lakrimosa`,
    name: "Lakrimosa",
    url: "https://lakrimosa.vercel.app",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web, Linux, macOS",
    description:
      "Open-source AI video engine created by Akram Ben Ghanem: LLMs write typed VideoIR JSON scenes compiled to React/Remotion and rendered deterministically on Cloud Run.",
    author: { "@id": `${SITE}/#person` },
    creator: { "@id": `${SITE}/#person` },
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    keywords: "TypeScript, React, Remotion, VideoIR, AI video engine, Bun, Cloud Run",
  };
}

/** Unified Schema.org @graph for one résumé version page. */
function profileGraphLd(id: VersionId): string {
  const v = versions[id];
  const url = `${SITE}${v.path === "/" ? "/" : v.path}`;
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const orderedProjects = projectOrder[id]
    .map((pid) => projects.find((p) => p.id === pid))
    .filter((p): p is (typeof projects)[number] => Boolean(p));

  return serializeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      websiteNode(),
      personNode(v.title, v.description),
      lakrimosaNode(),
      {
        "@type": "ProfilePage",
        "@id": `${url}#webpage`,
        url,
        name: pageTitle(v),
        description: v.description,
        isPartOf: { "@id": `${SITE}/#website` },
        mainEntity: { "@id": `${SITE}/#person` },
        primaryImageOfPage: { "@id": `${SITE}/#og-image` },
        ...(id !== "fullstack" ? { breadcrumb: { "@id": `${url}#breadcrumb` } } : {}),
        dateModified: modified,
        inLanguage: "en",
      },
      ...(id !== "fullstack" ? [breadcrumbNode(url, v.label)] : []),
      {
        "@type": "ItemList",
        "@id": `${SITE}/#projects`,
        name: `${NAME} — projects`,
        itemListElement: orderedProjects.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item:
            p.id === "lakrimosa"
              ? { "@id": `${SITE}/#lakrimosa` }
              : {
                  "@type": "CreativeWork",
                  name: p.name,
                  description: p.what,
                  author: { "@id": `${SITE}/#person` },
                  keywords: p.stack.join(", "),
                  ...(p.links?.[0]?.href ? { url: p.links[0].href } : {}),
                },
        })),
      },
    ],
  });
}

function agentGraphLd(url: string, title: string, description: string): string {
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const full = versions.fullstack;

  return serializeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      websiteNode(),
      personNode(full.title, full.description),
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: title,
        description,
        isPartOf: { "@id": `${SITE}/#website` },
        about: { "@id": `${SITE}/#person` },
        primaryImageOfPage: { "@id": `${SITE}/#og-image` },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        dateModified: modified,
        inLanguage: "en",
      },
      breadcrumbNode(url, "Ask AI"),
    ],
  });
}

/** The <head> title, description, Open Graph, Twitter and JSON-LD tags for one version's HTML file. */
export function headFor(id: VersionId): string {
  const v = versions[id];
  const url = `${SITE}${v.path === "/" ? "/" : v.path}`;
  const title = esc(pageTitle(v));
  const description = esc(v.description);
  return `<!--version-head-->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="author" content="${esc(NAME)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="en" href="${url}" />
    <link rel="alternate" hreflang="x-default" href="${url}" />
    <link rel="me" href="${profile.github}" />
    <link rel="me" href="${profile.linkedin}" />
    <link rel="me" href="${profile.x}" />
    <meta property="og:type" content="profile" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:site_name" content="${esc(NAME)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:secure_url" content="${OG_IMAGE}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${esc(OG_ALT)}" />
    <meta property="profile:first_name" content="Akram" />
    <meta property="profile:last_name" content="Ben Ghanem" />
    <meta property="profile:username" content="akrambgh" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@akrambenghanem1" />
    <meta name="twitter:creator" content="@akrambenghanem1" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />
    <meta name="twitter:image:alt" content="${esc(OG_ALT)}" />
    <link rel="alternate" type="text/markdown" href="/llms.txt" title="Résumé for AI assistants" />
    <script type="application/ld+json">${profileGraphLd(id)}</script>
    <!--/version-head-->`;
}

/** The page's full markup for one version, rendered to static HTML. */
export function bodyFor(id: VersionId): string {
  return renderToString(createElement(App, { initialVersion: id }));
}

// /agent is prerendered too: without its own HTML file the static host has nothing to serve at
// that path, and the prerendered brief gives link previews and crawlers real content.
const AGENT_TITLE = `Ask ${NAME}'s AI — Cited Q&A & Job Fit Check`;
const AGENT_DESCRIPTION = `Zero-hallucination Q&A about ${NAME}'s engineering work — reviewed, cited answers from his record plus an instant job-description fit check.`;

export function agentHead(): string {
  const url = `${SITE}/agent`;
  const title = esc(AGENT_TITLE);
  const description = esc(AGENT_DESCRIPTION);
  return `<!--version-head-->
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="author" content="${esc(NAME)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="en" href="${url}" />
    <link rel="alternate" hreflang="x-default" href="${url}" />
    <link rel="me" href="${profile.github}" />
    <link rel="me" href="${profile.linkedin}" />
    <link rel="me" href="${profile.x}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:site_name" content="${esc(NAME)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:secure_url" content="${OG_IMAGE}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${esc(OG_ALT)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@akrambenghanem1" />
    <meta name="twitter:creator" content="@akrambenghanem1" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />
    <meta name="twitter:image:alt" content="${esc(OG_ALT)}" />
    <link rel="alternate" type="text/markdown" href="/llms.txt" title="Résumé for AI assistants" />
    <script type="application/ld+json">${agentGraphLd(url, AGENT_TITLE, AGENT_DESCRIPTION)}</script>
    <!--/version-head-->`;
}

export function agentBody(): string {
  return renderToString(createElement(AgentPage));
}
