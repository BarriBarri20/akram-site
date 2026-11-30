// Tunes LINE_TUNING on cached Jev replies only (run `JEV=1 node tests/record-eval.mjs` first): grid
// on the dev half of record-questions.json, then reports the test half. Objective = right − 3·wrong,
// because quoting a line that doesn't answer is worse than saying "not on record".
// `-v q…` prints what Jev said for each question instead.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { judge, replyKind } from "./record-judge.mjs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { createServer } = await import(createRequire(`${root}/`).resolve("vite"));
const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
const jev = await server.ssrLoadModule("/src/agent/jev.ts");
const turns = await server.ssrLoadModule("/src/agent/turns.ts");
const rec = await server.ssrLoadModule("/src/agent/record.ts");
const cache = JSON.parse(readFileSync(new URL("./out/jev-cache.json", import.meta.url), "utf8"));
const labels = (() => { try { return JSON.parse(readFileSync(new URL("./out/prepared-labels.json", import.meta.url), "utf8")); } catch { return {}; } })();
const set = JSON.parse(readFileSync(new URL("./record-questions.json", import.meta.url), "utf8")).map((x) => ({ ...x, prepared_ok: labels[x.q] ?? x.prepared_ok }));
const cached = (body) => {
  const raw = cache[createHash("sha256").update(JSON.stringify(body)).digest("hex")];
  if (!raw) throw new Error(`not cached: ${body.state}`);
  return raw;
};

function outcome(item, lt) {
  const candidates = rec.searchRecord(item.q);
  const pick = jev.decide(cached(jev.jevRequest(item.q)));
  const lines = candidates.length ? cached(jev.lineRequest(item.q, candidates)) : null;
  return judge(item, replyKind(turns.replyFor(item.q, jev.withLine(pick, lines, candidates, lt))));
}
const score = (items, lt) => {
  const c = { right: 0, wrong: 0, missed: 0, n: items.length };
  for (const it of items) c[outcome(it, lt)]++;
  return c;
};
const fmt = (c) => `right ${((100 * c.right) / c.n).toFixed(1)}%  wrong ${((100 * c.wrong) / c.n).toFixed(1)}%  missed ${((100 * c.missed) / c.n).toFixed(1)}%`;

const verbose = process.argv.indexOf("-v");
if (verbose > -1) {
  const qs = process.argv.slice(verbose + 1);
  for (const item of qs.length ? set.filter((x) => qs.some((q) => x.q.includes(q))) : set) {
    const candidates = rec.searchRecord(item.q);
    const pick = jev.decide(cached(jev.jevRequest(item.q)));
    console.log(`\n${item.q}  [${item.kind}; expect ${item.expect.join("|")}; prepared ok ${item.prepared_ok.join("|") || "-"}]`);
    console.log(`  prepared pick: ${pick.id ?? "none"}  ${outcome(item, jev.LINE_TUNING)}`);
    if (!candidates.length) continue;
    const raw = cached(jev.lineRequest(item.q, candidates)).answers;
    console.log(`  none ${(raw.line.probabilities.none ?? 0).toFixed(2)}   (choice, own yes/no)`);
    candidates.forEach((l, i) => console.log(`  ${(raw.line.probabilities[`l${i}`] ?? 0).toFixed(2)} ${(raw[`a${i}`]?.noul ?? 0).toFixed(2)} ${item.expect.includes(l.id) ? "*" : " "} ${l.id}: ${l.text.slice(0, 80)}`));
  }
} else {
  const dev = set.filter((_, i) => i % 2 === 0), test = set.filter((_, i) => i % 2 === 1);
  const grid = (a, b, s) => Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => +(a + i * s).toFixed(2));
  let best = null;
  for (const more of [0.7, 0.8, 0.9, 0.95, 2]) {
    const t = { ...jev.LINE_TUNING, more };
    console.log(`more ${more}: dev ${fmt(score(dev, t))} | test ${fmt(score(test, t))}`);
  }
  for (const line of grid(0, 0.5, 0.05))
    for (const yes of grid(0.3, 0.95, 0.05)) {
      const t = { ...jev.LINE_TUNING, line, yes, more: Number(process.env.MORE ?? jev.LINE_TUNING.more) };
      const c = score(dev, t);
      const v = (c.right - 3 * c.wrong) / c.n;
      if (!best || v > best.v + 1e-9) best = { v, t };
    }
  console.log("current:", JSON.stringify(jev.LINE_TUNING), "\n  dev  ", fmt(score(dev, jev.LINE_TUNING)), "\n  test ", fmt(score(test, jev.LINE_TUNING)));
  console.log("best on dev:", JSON.stringify(best.t), "\n  dev  ", fmt(score(dev, best.t)), "\n  test ", fmt(score(test, best.t)));
}
await server.close();
