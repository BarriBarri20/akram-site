import { StrictMode, type ReactNode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles.css";
import { App } from "./App.tsx";
import { inject } from "@vercel/analytics";
import { initVisitSource, pageSlug, startPageInsights, track, trackBooking, visitSource } from "./agent/feedback.ts";
import { versionFromPath } from "./versions.ts";

const root = document.getElementById("root")!;
const isAgent = location.pathname.replace(/\/+$/, "").replace(/\.html$/, "") === "/agent";

// The build prerenders every page to static HTML, so crawlers and AI assistants can read the
// content without JavaScript; hydrate that markup when present. Dev starts from an empty #root.
function mount(page: ReactNode) {
  if (root.hasChildNodes()) hydrateRoot(root, <StrictMode>{page}</StrictMode>);
  else createRoot(root).render(<StrictMode>{page}</StrictMode>);
}

// Anonymous counters (see api/feedback.ts): one visit per tab, tagged by ?ref=, UTM source, or bare referrer domain,
// page landings + active time, and the clicks that matter on any page (including booking source & placement).
startPageInsights();
inject();
initVisitSource();
document.addEventListener("click", (e) => {
  const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
  const href = a?.getAttribute("href") ?? "";
  const entry = a instanceof HTMLAnchorElement ? a.dataset.agentEntry : undefined;
  if (entry) track("agent_entry", entry);
  else if (href.startsWith("mailto:")) {
    track("contact");
    track("contact_src", visitSource());
  } else if (href.startsWith("https://cal.com/")) {
    const src = visitSource();
    const spot =
      (a instanceof HTMLAnchorElement ? a.dataset.bookingSpot : undefined) ||
      (pageSlug(location.pathname) === "agent" ? "agent-answer" : pageSlug(location.pathname));
    trackBooking(src, spot);
    track("booking_src", src);
    track("booking_spot", spot);
    if (a instanceof HTMLAnchorElement) {
      try {
        const u = new URL(a.href);
        if (!u.searchParams.has("utm_source")) u.searchParams.set("utm_source", src);
        if (!u.searchParams.has("utm_medium")) u.searchParams.set("utm_medium", spot);
        a.href = u.toString();
      } catch {
        /* leave href as is */
      }
    }
  } else if (a?.hasAttribute("download") && /\.pdf$/i.test(href)) track("resume", href.split("/").pop()!.replace(/\.pdf$/i, "").replace(/[^a-z0-9_.-]/gi, "-").slice(0, 40));
});
document.addEventListener("submit", (e) => {
  const entry = e.target instanceof HTMLFormElement ? e.target.dataset.agentEntry : undefined;
  if (entry) track("agent_entry", entry);
});

// The chat (its answers, search index and styles) is its own chunk, so the résumé pages don't
// download it. agent.html preloads that chunk and its stylesheet (scripts/prerender.mjs).
if (isAgent) void import("./agent/AgentPage.tsx").then(({ AgentPage }) => mount(<AgentPage />));
else mount(<App initialVersion={versionFromPath(location.pathname)} />);

if (typeof console !== "undefined") {
  console.log(
    "%cAkram Ben Ghanem%c\nAsk the cited engine: /agent  ·  Plain text for LLMs: /llms.txt  ·  github.com/BarriBarri20",
    "font-weight:700;font-size:13px;color:#fff;",
    "color:#a1a1a1;font-size:12px;line-height:1.6;",
  );
}
