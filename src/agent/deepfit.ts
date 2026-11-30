// The deeper fit check, page side: sends a posting's lines (never the whole posting, never stored)
// to api/fit.ts and turns the result into a thread turn. Without the server (offline, local preview,
// rate limit) it returns null and the page keeps the quick, in-browser fit check.
import { splitPosting, type DeepFit } from "./requirements.ts";
import type { Draft } from "./turns.ts";

/** Posts the posting's lines; null on any failure. */
export async function runDeepCheck(posting: string): Promise<DeepFit | null> {
  const lines = splitPosting(posting);
  if (!lines.length) return null;
  try {
    const res = await fetch("/api/fit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines }),
      signal: AbortSignal.timeout(15000),
    });
    return res.ok ? ((await res.json()) as DeepFit) : null;
  } catch {
    return null;
  }
}

/** The deeper check as a thread turn. Implemented with the engine (see turns.ts deepFitTurn). */
export { deepFitTurn } from "./turns.ts";
export type { Draft };
