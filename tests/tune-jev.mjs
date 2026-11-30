// Grid search over JEV_TUNING using cached Jev replies only (run `JEV=1 node eval.mjs` first).
// Tunes on the dev half of eval-questions.json; reports the test half and eval2 for the best
// settings. Objective = right − 2·wrong − 3·invented, as in the matcher's own tuning.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const require = createRequire(`${root}/`);
const { createServer } = await import(require.resolve("vite"));
const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
const jev = await server.ssrLoadModule("/src/agent/jev.ts");
const turns = await server.ssrLoadModule("/src/agent/turns.ts");
const fit = await server.ssrLoadModule("/src/agent/fit.ts");
const cache = JSON.parse(readFileSync(new URL("./out/jev-cache.json", import.meta.url), "utf8"));
const load = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8"));
const set1 = load("./eval-questions.json"), set2 = load("./eval2-questions.json");
const dev = set1.filter((_, i) => i % 2 === 0), test = set1.filter((_, i) => i % 2 === 1);

const rawFor = (q) => cache[createHash("sha256").update(JSON.stringify(jev.jevRequest(q))).digest("hex")];
function score(set, t) {
  const c = { right: 0, wrong: 0, invented: 0, missed: 0, n: set.length };
  for (const { q, expect } of set) {
    let got;
    if (fit.looksLikePosting(q)) got = "fit";
    else if (turns.CALL_INTENT.test(q)) got = "call";
    else {
      const raw = rawFor(q);
      if (!raw) throw new Error(`not cached: ${q}`);
      const d = turns.replyFor(q, jev.decide(raw, t));
      got = d.kind === "unknown" ? "none" : d.chatId ?? "skill";
    }
    if (expect.includes(got)) c.right++;
    else if (got === "none") c.missed++;
    else if (expect.every((e) => e === "none")) c.invented++;
    else c.wrong++;
  }
  return c;
}
const value = (c) => (c.right - 2 * c.wrong - 3 * c.invented) / c.n;
const fmt = (c) => `right ${((100 * c.right) / c.n).toFixed(1)}%  wrong ${((100 * c.wrong) / c.n).toFixed(1)}%  invented ${((100 * c.invented) / c.n).toFixed(1)}%  missed ${((100 * c.missed) / c.n).toFixed(1)}%`;

const grid = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => +(from + i * step).toFixed(2));
let best = null;
for (const covered of grid(0, 0.6, 0.05))
  for (const sure of grid(0.2, 0.95, 0.05))
    for (const alt of [0.2]) {
      const t = { ...jev.JEV_TUNING, covered, sure, alt };
      const v = value(score(dev, t));
      if (!best || v > best.v + 1e-9) best = { v, t };
    }
console.log("best on dev:", JSON.stringify(best.t));
console.log("  dev  ", fmt(score(dev, best.t)));
console.log("  test ", fmt(score(test, best.t)));
console.log("  eval2", fmt(score(set2, best.t)));
await server.close();
