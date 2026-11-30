// POST /api/route {"q": "why should I hire him?", "prev"?: {"question": "...", "answer": "stack"}}
//   → {"id": "strengths", "alts": [], "near": []}. `prev` is the visitor's previous exchange, for follow-ups.
// Asks Jev which prepared answer fits a typed question, or which record line answers it when none
// does (src/agent/jev.ts). The page falls back to its own word matching whenever this fails, so an
// outage, a missing key or the rate limit below only makes answers less precise, never absent. Runs as a Vercel function; `npm run dev` serves it
// through vite.config.ts.
import { clientIp, jevAsk, limiter, reply } from "../src/server/http.ts";
import { CHECK_TUNING, isContext, JEV_TUNING, JEV_URL, LINE_TUNING, routeQuestion } from "../src/agent/jev.ts";

const MAX_QUESTION = 600; // Typed questions are short; job postings are checked in the browser.
const PER_MINUTE = 20;

const limited = limiter(PER_MINUTE);

export async function POST(request: Request): Promise<Response> {
  const key = process.env.TYPESAFE_API_KEY;
  if (!key) return reply({ error: "not configured" }, 503);
  const ip = clientIp(request);
  if (limited(ip)) return reply({ error: "too many questions, try again in a minute" }, 429);

  let q: unknown;
  let prev: unknown;
  try {
    ({ q, prev } = (await request.json()) as { q?: unknown; prev?: unknown });
  } catch {
    return reply({ error: "expected JSON" }, 400);
  }
  if (typeof q !== "string" || !q.trim() || q.length > MAX_QUESTION) return reply({ error: "expected a short question" }, 400);

  // Below the page's 2.5 s (turns.ts routeTyped): a reply the page has stopped waiting for is
  // paid for and thrown away.
  const ask = jevAsk(JEV_URL, key, 2200);
  try {
    // A malformed or unknown previous exchange is dropped, not refused: the question still counts.
    return reply(await routeQuestion(q.trim(), ask, JEV_TUNING, LINE_TUNING, CHECK_TUNING, isContext(prev) ? prev : undefined));
  } catch (e) {
    return reply({ error: e instanceof Error && e.message.startsWith("router") ? e.message : "router unreachable" }, 502);
  }
}
