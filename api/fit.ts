// POST /api/fit {"lines": [{"text": "5+ years of TypeScript", "heading": "Requirements"}, …]}
// → the deeper fit check (src/agent/fitcheck.ts): each line's kind and verdict, and the résumé to send.
// Only the posting's lines arrive here, and nothing is stored. The page keeps its quick, in-browser
// check whenever this fails. Runs as a Vercel function; `npm run dev` serves it through vite.config.ts.
import { clientIp, jevAsk, limiter, reply } from "../src/server/http.ts";
import { checkPosting } from "../src/agent/fitcheck.ts";
import { JEV_URL } from "../src/agent/jev.ts";
import { MAX_REQUIREMENTS, type Requirement } from "../src/agent/requirements.ts";

// Each check is up to 201 Jev requests (1 résumé pick + 1 per posting line, up to 40, + 4 record
// lines per requirement; median 61 on tests/fit-real.json), so far fewer per minute than questions.
const PER_MINUTE = 4;
const limited = limiter(PER_MINUTE);

const valid = (x: unknown): x is Requirement =>
  !!x && typeof x === "object" && typeof (x as Requirement).text === "string" && typeof (x as Requirement).heading === "string" &&
  (x as Requirement).text.trim().length > 0 && (x as Requirement).text.length <= 300 && (x as Requirement).heading.length <= 80;

export async function POST(request: Request): Promise<Response> {
  const key = process.env.TYPESAFE_API_KEY;
  if (!key) return reply({ error: "not configured" }, 503);
  const ip = clientIp(request);
  if (limited(ip)) return reply({ error: "too many checks, try again in a minute" }, 429);

  let lines: unknown;
  try {
    ({ lines } = (await request.json()) as { lines?: unknown });
  } catch {
    return reply({ error: "expected JSON" }, 400);
  }
  if (!Array.isArray(lines) || !lines.length || lines.length > MAX_REQUIREMENTS || !lines.every(valid)) return reply({ error: "expected the posting's lines" }, 400);

  const ask = jevAsk(JEV_URL, key, 6000);
  try {
    return reply(await checkPosting(lines.map((l) => ({ text: l.text.trim(), heading: l.heading.trim() })), ask));
  } catch {
    return reply({ error: "check failed" }, 502);
  }
}
