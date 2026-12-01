// POST /api/feedback, two shapes:
//  {"q": "...", "verdict": "miss" | "weak" | "nosuggest" | "yes" | "no" | "chose" | "asked", "answer": "strengths" | null}
//    The question log: typed questions with no answer ("miss"), answered only by a low-confidence
//    or ambiguous guess ("weak"), typed with no search suggestion ("nosuggest"), typed and matched
//    ("asked"), whether a shown answer helped ("yes" / "no"), and which offered answer a visitor
//    picked after "or did you mean" or "not on record" ("chose"). Emails and phone numbers are
//    masked before storing.
//  {"event": "answer" | "resume" | "contact" | "visit" | "page" | "stay" | "fit" | "agent_entry" | "ask_focus" | "ask_type" | "ask_submit_empty" | "answer_view" | "answer_expand" | "followup" | "booking_src" | "booking_spot" | "contact_src", "detail": "kubernetes" | null, "seconds"?: number, "first"?: boolean}
//    Daily counters (answers opened/viewed/expanded, résumé downloads by file, mailto clicks,
//    visits & bookings/contacts attributed by normalized source or placement spot, page landings,
//    active visible seconds per page, fit checks, /agent entries, ask focus/type/empty submits,
//    and follow-ups).
// Stores only {q, verdict, answer, day} or a count: no IP, no user agent, no exact time.
// Kept in an Upstash Redis list through its REST API. Feedback never surfaces an error to the
// visitor: without the store's env vars, or when the store fails, it answers 204 and keeps nothing.
// scripts/misses.mjs reads the list. Runs as a Vercel function; `npm run dev` serves it through
// vite.config.ts.
import { clientIp, limiter, reply } from "../src/server/http.ts";
const MAX_QUESTION = 300;
const MAX_ANSWER = 80;
const MAX_ENTRIES = 5000;
const MAX_STAY_SECONDS = 1800;
const PER_MINUTE = 30;
const VERDICTS = ["miss", "weak", "nosuggest", "yes", "no", "chose", "asked"];
const EVENTS = [
  "answer",
  "resume",
  "contact",
  "visit",
  "page",
  "stay",
  "fit",
  "agent_entry",
  "ask_focus",
  "ask_type",
  "ask_submit_empty",
  "answer_view",
  "answer_expand",
  "followup",
  "booking_src",
  "booking_spot",
  "contact_src",
];
const DETAIL = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;

/** Visitors sometimes type their own details into a question; the log never keeps them. */
const mask = (q: string) =>
  q.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]").replace(/\+?\d[\d\s().-]{6,}\d/g, "[number]");

const limited = limiter(PER_MINUTE);

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request): Promise<Response> {
  const ip = clientIp(request);
  if (limited(ip)) return reply({ error: "too many requests, try again in a minute" }, 429);

  let body: { q?: unknown; verdict?: unknown; answer?: unknown; event?: unknown; detail?: unknown; seconds?: unknown; first?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return reply({ error: "expected JSON" }, 400);
  }
  if (!body || typeof body !== "object") return reply({ error: "expected JSON" }, 400);
  const { q, verdict, answer, event, detail, seconds, first } = body;
  const day = new Date().toISOString().slice(0, 10);
  let commands: string[][];
  if (event !== undefined) {
    if (typeof event !== "string" || !EVENTS.includes(event)) return reply({ error: "unknown event" }, 400);
    if (event === "stay") {
      if (typeof detail !== "string" || !DETAIL.test(detail)) return reply({ error: "expected a short detail" }, 400);
      if (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 1 || seconds > MAX_STAY_SECONDS) {
        return reply({ error: "expected integer seconds between 1 and 1800" }, 400);
      }
      if (first !== undefined && typeof first !== "boolean") return reply({ error: "expected boolean first" }, 400);
      const page = detail.toLowerCase();
      commands = [["HINCRBY", "agent:events", `${day}:stay_sec:${page}`, String(seconds)]];
      if (first !== false) commands.push(["HINCRBY", "agent:events", `${day}:stay_n:${page}`, "1"]);
    } else {
      if (detail != null && (typeof detail !== "string" || !DETAIL.test(detail))) return reply({ error: "expected a short detail" }, 400);
      commands = [["HINCRBY", "agent:events", [day, event, detail].filter(Boolean).join(":").toLowerCase(), "1"]];
    }
  } else {
    const entry = question(q, verdict, answer);
    if (typeof entry === "string") return reply({ error: entry }, 400);
    commands = [
      ["LPUSH", "agent:feedback", JSON.stringify({ ...entry, day })],
      ["LTRIM", "agent:feedback", "0", String(MAX_ENTRIES - 1)],
    ];
  }
  return save(commands);
}

/** The log entry for a question, or the reason it was refused. */
function question(q: unknown, verdict: unknown, answer: unknown): { q: string; verdict: string; answer: unknown } | string {
  if (typeof q !== "string" || !q.trim() || q.trim().length > MAX_QUESTION) return "expected a short question";
  if (typeof verdict !== "string" || !VERDICTS.includes(verdict)) return "expected a known verdict";
  if (answer !== null && (typeof answer !== "string" || answer.length > MAX_ANSWER)) return "expected an answer id or null";
  return { q: mask(q.trim()), verdict, answer };
}

/** Sends the commands to the store; best effort, the visitor always gets 204. */
async function save(commands: string[][]): Promise<Response> {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return done();

  try {
    const res = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(3000),
    });
    void res.body?.cancel();
  } catch {
    /* feedback is best effort */
  }
  return done();
}
