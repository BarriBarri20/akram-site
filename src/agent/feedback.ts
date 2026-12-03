// Tells api/feedback what happened: typed questions ("asked", "miss", "weak", "nosuggest"),
// whether a shown answer helped ("yes" / "no"), and lightweight page/time counters. Stores no
// personal data (see the function). Best effort: every failure is swallowed, the visitor never sees one.
import type { Turn } from "./turns.ts";

/** "chose": after "or did you mean" or "not on record", the offered answer the visitor picked. */
export type Verdict = "miss" | "yes" | "no" | "weak" | "nosuggest" | "chose" | "asked";
/** Anonymous counters: a click, visit, page landing, active time, fit check, or ask funnel step, never who. Keep in step with EVENTS in api/feedback.ts. */
export type TrackEvent =
  | "answer"
  | "resume"
  | "contact"
  | "visit"
  | "page"
  | "stay"
  | "fit"
  | "agent_entry"
  | "ask_focus"
  | "ask_type"
  | "ask_submit_empty"
  | "answer_view"
  | "answer_expand"
  | "followup"
  | "booking_src"
  | "booking_spot"
  | "contact_src";

const OWNER_KEY = "owner";
const VISIT_SRC_KEY = "visit_src";
const VISIT_SID_KEY = "visit_sid";
const SID_RE = /^[a-z0-9]{4,16}$/i;
const SOURCE_TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
const TRACKING_PARAMS = ["ref", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
let fallbackSid = "";

function cleanTag(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const tag = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "-")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "")
    .slice(0, 40);
  return SOURCE_TAG.test(tag) ? tag : null;
}

function referrerSource(referrer: string, currentHost: string): string | null {
  if (!referrer) return null;
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  if (!host) return null;
  const self = currentHost.toLowerCase().replace(/^www\./, "");
  if (host === self || host === "akrambgh.com" || host.endsWith(".akrambgh.com")) return null;
  if (host === "lnkd.in" || host === "linkedin.com" || host.endsWith(".linkedin.com")) return "linkedin";
  if (host === "t.co" || host === "x.com" || host === "twitter.com" || host.endsWith(".twitter.com")) return "x";
  if (host === "mail.google.com") return "gmail";
  if (/^(?:[a-z0-9-]+\.)*google\.[a-z.]+$/.test(host)) return "google";
  if (host === "github.com" || host.endsWith(".github.com")) return "github";
  if (host === "bing.com" || host.endsWith(".bing.com")) return "bing";
  if (host === "duckduckgo.com" || host.endsWith(".duckduckgo.com")) return "duckduckgo";
  if (host === "reddit.com" || host.endsWith(".reddit.com")) return "reddit";
  if (host === "news.ycombinator.com") return "hn";
  return cleanTag(host);
}

/** Resolves a privacy-safe traffic source tag from URL params or bare external referrer hostname. */
export function resolveSource(search: string, referrer: string, currentHost = ""): string {
  const params = new URLSearchParams(search);
  const ref = cleanTag(params.get("ref"));
  if (ref) return ref;

  const utmSource = cleanTag(params.get("utm_source"));
  if (utmSource) {
    const utmMedium = cleanTag(params.get("utm_medium"));
    if (utmMedium && utmMedium !== utmSource) {
      return cleanTag(`${utmSource}-${utmMedium}`) ?? utmSource;
    }
    return utmSource;
  }

  return referrerSource(referrer, currentHost) ?? "direct";
}

/** Returns this tab's stored traffic source tag (`direct` when none). */
export function visitSource(): string {
  try {
    if (typeof sessionStorage !== "undefined") {
      const saved = cleanTag(sessionStorage.getItem(VISIT_SRC_KEY));
      if (saved) return saved;
    }
  } catch {
    /* sessionStorage unavailable */
  }
  return "direct";
}

/** Returns an ephemeral per-tab session id for grouping stay durations without personal identifiers. */
export function visitSid(): string {
  try {
    if (typeof sessionStorage !== "undefined") {
      const saved = sessionStorage.getItem(VISIT_SID_KEY);
      if (saved && SID_RE.test(saved)) return saved.toLowerCase();
    }
  } catch {
    /* sessionStorage unavailable */
  }
  if (!fallbackSid) {
    fallbackSid = (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2) + "00000000")
      .replace(/[^a-z0-9]/gi, "")
      .slice(0, 8)
      .toLowerCase();
  }
  try {
    if (typeof sessionStorage !== "undefined") sessionStorage.setItem(VISIT_SID_KEY, fallbackSid);
  } catch {
    /* sessionStorage unavailable */
  }
  return fallbackSid;
}

/** Records one visit per tab with normalized source attribution and strips tracking params from the URL bar. */
export function initVisitSource(): string {
  if (typeof window === "undefined") return "direct";
  const params = new URLSearchParams(window.location.search);
  const hasExplicit = Boolean(params.get("ref") || params.get("utm_source"));
  let src = "direct";
  try {
    const existing = typeof sessionStorage !== "undefined" ? cleanTag(sessionStorage.getItem(VISIT_SRC_KEY)) : null;
    src = hasExplicit || !existing ? resolveSource(window.location.search, document.referrer, window.location.hostname) : existing;
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(VISIT_SRC_KEY, src);
      if (!sessionStorage.getItem("visit")) {
        sessionStorage.setItem("visit", "1");
        track("visit", src);
      }
    }
  } catch {
    /* no storage: no visit count */
  }

  let changed = false;
  for (const k of TRACKING_PARAMS) {
    if (params.has(k)) {
      params.delete(k);
      changed = true;
    }
  }
  if (changed) {
    try {
      const qs = params.toString();
      const next = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
      window.history.replaceState(null, "", next);
    } catch {
      /* ignore history restrictions */
    }
  }
  return src;
}

/** True when the visitor has flagged this browser as the site owner (`?owner=1`). */
export function isOwner(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(OWNER_KEY) === "1";
  } catch {
    return false;
  }
}

/** The id of the shown answer: its prepared chat, else the record line it quoted, else none. */
export const answerId = (turn: Pick<Turn, "chatId" | "step">): string | null =>
  turn.chatId ?? (turn.step.kind === "record" ? turn.step.lines[0]?.id : turn.step.kind === "chat" ? turn.step.line?.id : turn.step.kind === "gap" ? turn.step.id : undefined) ?? null;

export const sendFeedback = (q: string, verdict: Verdict, answer: string | null) =>
  post({ q: q.trim().slice(0, 300), verdict, answer });

export const track = (event: TrackEvent, detail?: string) => post({ event, detail });

/** Records a booking link click along with its traffic source, placement spot, and ephemeral tab sid. */
export const trackBooking = (source: string, spot: string) =>
  post({ event: "contact", detail: "booking", source, spot, sid: visitSid() });

const sessionTracked = new Set<string>();

function trackOncePerSession(event: "ask_focus" | "ask_type", surface: "home" | "agent"): void {
  const key = `${event}:${surface}`;
  if (sessionTracked.has(key)) return;
  try {
    if (typeof sessionStorage !== "undefined") {
      if (sessionStorage.getItem(key) === "1") {
        sessionTracked.add(key);
        return;
      }
      sessionStorage.setItem(key, "1");
    }
  } catch {
    /* sessionStorage unavailable */
  }
  sessionTracked.add(key);
  track(event, surface);
}

/** Records first focus on an ask input once per tab per surface. */
export function trackAskFocus(surface: "home" | "agent"): void {
  trackOncePerSession("ask_focus", surface);
}

/** Records first typing in an ask input once per tab per surface. */
export function trackAskType(surface: "home" | "agent"): void {
  trackOncePerSession("ask_type", surface);
}

const SLUG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
const MAX_STAY_SECONDS = 1800;

export function pageSlug(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "").replace(/\.html$/, "").replace(/^\/+/, "");
  if (!clean) return "home";
  return SLUG.test(clean) ? clean : "other";
}

export const trackStay = (page: string, seconds: number, first: boolean, firstVisit = first) =>
  post({ event: "stay", detail: page, seconds, first, firstVisit, source: visitSource(), sid: visitSid() });

let started = false;
let activePage = "home";
let visibleSince: number | null = null;
let pendingMs = 0;
const counted = new Set<string>();
let visitStayCounted = false;

function flush(page = activePage, clearRemainder = false) {
  if (visibleSince !== null) {
    pendingMs += Date.now() - visibleSince;
    visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  }
  const sec = Math.min(MAX_STAY_SECONDS, Math.round(pendingMs / 1000));
  if (sec >= 1) {
    pendingMs = 0;
    const first = !counted.has(page);
    counted.add(page);
    const firstVisit = !visitStayCounted;
    visitStayCounted = true;
    trackStay(page, sec, first, firstVisit);
  } else if (clearRemainder) {
    pendingMs = 0;
  }
}

export function startPageInsights() {
  if (started || typeof document === "undefined") return;
  if (typeof window !== "undefined") {
    try {
      const ownerParam = new URLSearchParams(window.location.search).get("owner");
      if (ownerParam === "1") localStorage.setItem(OWNER_KEY, "1");
      else if (ownerParam === "0") localStorage.removeItem(OWNER_KEY);
    } catch {
      /* storage unavailable */
    }
  }
  started = true;
  activePage = pageSlug(location.pathname);
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  track("page", activePage);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flush();
      visibleSince = null;
    } else if (visibleSince === null) {
      visibleSince = Date.now();
    }
  });
  window.addEventListener("pagehide", () => {
    flush();
    visibleSince = null;
  });
}

export function switchPage(pathname: string) {
  if (!started) return;
  const next = pageSlug(pathname);
  if (next === activePage) return;
  flush(activePage, true);
  activePage = next;
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  track("page", activePage);
}

function post(payload: object) {
  if (isOwner()) return;
  try {
    const body = JSON.stringify(payload);
    const blob = new Blob([body], { type: "application/json" });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/feedback", blob)) return;
    void fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    /* never surfaces */
  }
}
