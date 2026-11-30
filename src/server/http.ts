// What the three Vercel functions in api/ share. Kept out of api/, where every file becomes a
// function of its own. Imports nothing, so api/feedback.ts stays small.

export const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const clientIp = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/** A per-IP limit of `perMinute` requests. Best effort: each function instance counts on its own,
 * so it stops a script hammering one instance; TypeSafe's own rate limit is the hard ceiling. */
export function limiter(perMinute: number) {
  const recent = new Map<string, number[]>();
  return (ip: string, now = Date.now()) => {
    const kept = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
    kept.push(now);
    recent.set(ip, kept);
    if (recent.size > 5000) recent.clear();
    return kept.length > perMinute;
  };
}

/** One Jev request (to `url`, jev.ts JEV_URL) with the server's key, given up after `timeout` ms. */
export const jevAsk = (url: string, key: string, timeout: number) => async (body: unknown) => {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`router returned ${res.status}`);
  return res.json();
};
