// Tells api/feedback what happened: typed questions ("asked", "miss", "weak", "nosuggest"),
// whether a shown answer helped ("yes" / "no"), and lightweight page/time counters. Stores no
// personal data (see the function). Best effort: every failure is swallowed, the visitor never sees one.
import type { Turn } from "./turns.ts";

/** "chose": after "or did you mean" or "not on record", the offered answer the visitor picked. */
export type Verdict = "miss" | "yes" | "no" | "weak" | "nosuggest" | "chose" | "asked";
/** Anonymous counters: a click, visit, page landing, active time, or fit check, never who. Keep in step with EVENTS in api/feedback.ts. */
export type TrackEvent = "answer" | "resume" | "contact" | "visit" | "page" | "stay" | "fit" | "agent_entry";

/** The id of the shown answer: its prepared chat, else the record line it quoted, else none. */
export const answerId = (turn: Pick<Turn, "chatId" | "step">): string | null =>
  turn.chatId ?? (turn.step.kind === "record" ? turn.step.lines[0]?.id : turn.step.kind === "chat" ? turn.step.line?.id : turn.step.kind === "gap" ? turn.step.id : undefined) ?? null;

export const sendFeedback = (q: string, verdict: Verdict, answer: string | null) =>
  post({ q: q.trim().slice(0, 300), verdict, answer });

export const track = (event: TrackEvent, detail?: string) => post({ event, detail });

const SLUG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
const MAX_STAY_SECONDS = 1800;

export function pageSlug(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "").replace(/\.html$/, "").replace(/^\/+/, "");
  if (!clean) return "home";
  return SLUG.test(clean) ? clean : "other";
}

export const trackStay = (page: string, seconds: number, first: boolean) =>
  post({ event: "stay", detail: page, seconds, first });

let started = false;
let activePage = "home";
let visibleSince: number | null = null;
let pendingMs = 0;
const counted = new Set<string>();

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
    trackStay(page, sec, first);
  } else if (clearRemainder) {
    pendingMs = 0;
  }
}

export function startPageInsights() {
  if (started || typeof document === "undefined") return;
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
  try {
    const body = JSON.stringify(payload);
    const blob = new Blob([body], { type: "application/json" });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" && navigator.sendBeacon("/api/feedback", blob)) return;
    void fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    /* never surfaces */
  }
}
