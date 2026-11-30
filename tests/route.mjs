// Loads a source tree through Vite's SSR loader and routes typed questions with the page's own logic.
// JEV=1 routes through Jev like api/route.ts does, with the key from ../.env.local. Raw replies are
// cached in out/jev-cache.json (keyed by the full request), so re-scoring and tuning cost nothing;
// JEV_TUNING='{"covered":0.6}' overrides thresholds. OFFLINE=1 never calls Jev: a request missing
// from the cache throws instead of being paid for (what `npm test` uses).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { replyKind } from "./record-judge.mjs";
const require = createRequire(new URL("../", import.meta.url));
const { createServer } = await import(require.resolve("vite"));

export async function loadRouter(root) {
  const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  const chats = await server.ssrLoadModule("/src/agent/chats.ts");
  const turns = await server.ssrLoadModule("/src/agent/turns.ts");
  const fit = await server.ssrLoadModule("/src/agent/fit.ts");
  if (process.env.JEV) return jevRouter(server, root, fit, turns, chats);
  const route = (q) => {
    if (fit.looksLikePosting(q)) return { kind: "fit" };
    if (turns.CALL_INTENT.test(q)) return { kind: "call" };
    if (turns.socialTurn?.(q)) return { kind: "social" };
    if (turns.replyTo) {
      const d = turns.replyTo(q);
      return d.kind === "unknown" ? { kind: "none" } : d.chatId ? { kind: "chat", id: d.chatId, alts: d.alts ?? [] } : { kind: "skill" };
    }
    // Older trees (the baseline) route in the page itself.
    const m = chats.answerFor(q);
    if (m) return { kind: "chat", id: m.chat?.id ?? m.id, alts: m.alts ?? [] };
    return turns.skillTurn(q) ? { kind: "skill" } : { kind: "none" };
  };
  return { route, close: () => server.close(), chats: chats.chats, server };
}

/** A cached Jev caller: replies kept in out/jev-cache.json by request hash. `save()` writes the
 * cache and prints what new calls cost. Key from the environment or ../.env.local. */
export function makeAsk(root, jevUrl) {
  const offline = Boolean(process.env.OFFLINE);
  const envFile = `${root}/.env.local`;
  const key = process.env.TYPESAFE_API_KEY ?? (existsSync(envFile) ? readFileSync(envFile, "utf8").match(/^TYPESAFE_API_KEY=(.+)$/m)?.[1]?.trim() : undefined);
  if (!key && !offline) throw new Error("No TYPESAFE_API_KEY in the environment or .env.local");
  const out = new URL("./out/", import.meta.url).pathname;
  mkdirSync(out, { recursive: true });
  const cacheFile = `${out}jev-cache.json`;
  const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
  let calls = 0, tokens = 0;
  const ms = [];
  const ask = async (body) => {
    const id = createHash("sha256").update(JSON.stringify(body)).digest("hex");
    if (cache[id]) return cache[id];
    if (offline) throw new Error(`OFFLINE: Jev request not in the cache (would be a paid call): ${JSON.stringify(body).slice(0, 200)}`);
    for (let attempt = 0; ; attempt++) {
      const t0 = performance.now();
      const res = await fetch(jevUrl, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if ((res.status === 429 || res.status === 529) && attempt < 5) { await new Promise((r) => setTimeout(r, 500 * 2 ** attempt)); continue; }
      if (!res.ok) throw new Error(`Jev ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = await res.json();
      ms.push(performance.now() - t0);
      calls++; tokens += json.usage?.input_tokens ?? 0;
      cache[id] = json;
      return json;
    }
  };
  const save = () => {
    writeFileSync(cacheFile, JSON.stringify(cache));
    if (calls) {
      ms.sort((a, b) => a - b);
      const at = (p) => Math.round(ms[Math.min(ms.length - 1, Math.floor(p * ms.length))]);
      console.log(`Jev: ${calls} new calls, ${tokens} input tokens (~$${((tokens * 0.042) / 1e6).toFixed(4)}), latency median ${at(0.5)} ms, p90 ${at(0.9)} ms`);
    }
  };
  return { ask, save };
}

async function jevRouter(server, root, fit, turns, chats) {
  const jev = await server.ssrLoadModule("/src/agent/jev.ts");
  const { ask, save } = makeAsk(root, jev.JEV_URL);
  const tuning = { ...jev.JEV_TUNING, ...JSON.parse(process.env.JEV_TUNING ?? "{}") };
  const lineTuning = { ...jev.LINE_TUNING, ...JSON.parse(process.env.LINE_TUNING ?? "{}") };
  const route = async (q) => {
    if (fit.looksLikePosting(q)) return { kind: "fit" };
    if (turns.CALL_INTENT.test(q)) return { kind: "call" };
    if (turns.socialTurn?.(q)) return { kind: "social" };
    // Same routing as the page: the instant path first, then api/route.ts (both requests).
    const instant = turns.instantReply?.(q);
    if (instant) return replyKind(instant);
    return replyKind(turns.replyFor(q, await jev.routeQuestion(q, ask, tuning, lineTuning)));
  };
  const close = async () => {
    save();
    await server.close();
  };
  return { route, close, chats: chats.chats, server };
}
