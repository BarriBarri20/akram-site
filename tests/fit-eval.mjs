// Scores the deeper fit check (src/agent/fitcheck.ts) on labeled postings: tests/fit-postings.json
// (written for the test) and tests/fit-real.json (real postings from the web), against the quick
// in-browser check as the baseline. Usage: node tests/fit-eval.mjs [synthetic|real|all] [-v] [-tune]
// Jev replies are cached in out/jev-cache.json, so re-scoring and tuning cost nothing.
//
// Per labeled requirement: was it found as its own line, is it a must-have or not, and is the
// verdict right (shown / close / not on record). "false shown" (says shown, label says otherwise)
// is the costly error: a recruiter would trust it. Per posting: is the grade right, or one off.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { makeAsk } from "./route.mjs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { createServer } = await import(createRequire(`${root}/`).resolve("vite"));
const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
const fc = await server.ssrLoadModule("/src/agent/fitcheck.ts");
const rq = await server.ssrLoadModule("/src/agent/requirements.ts");
const fit = await server.ssrLoadModule("/src/agent/fit.ts");
const jev = await server.ssrLoadModule("/src/agent/jev.ts");
const { ask, save } = makeAsk(root, jev.JEV_URL);

const which = process.argv.find((a) => ["synthetic", "real", "all"].includes(a)) ?? "all";
const load = (f) => (existsSync(new URL(f, import.meta.url)) ? JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8")) : []);
const sets = {
  synthetic: load("./fit-postings.json"),
  real: load("./fit-real.json").map((p) => ({ ...p, requirements: p.requirements.map((r) => ({ ...r })) })),
};
const VERDICT = { shown: "shown", close: "close", not_on_record: "none" };
const ORDER = ["weak", "partial", "good", "strong"];
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
const words = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 2));

/** The split line a labeled requirement landed in: containing it, or sharing most of its words. */
function align(label, pieces) {
  const l = norm(label);
  let best = -1, overlap = 0;
  pieces.forEach((p, i) => {
    const t = norm(p.text);
    if (t.includes(l) || l.includes(t)) { if (overlap < 2) (best = i), (overlap = 2); return; }
    const a = words(label), b = words(p.text);
    const o = [...a].filter((w) => b.has(w)).length / Math.max(1, a.size);
    if (o > overlap && o >= 0.6) (best = i), (overlap = o);
  });
  return best;
}

/** The quick check today: only skills the curated list names, every one counted as a must-have. */
function baseline(pieces) {
  return pieces.map((p) => {
    const f = fit.analyze(p.text);
    const hits = [...f.seniority, ...f.strong, ...f.adjacent, ...f.none];
    if (!hits.length) return { text: p.text, kind: "other", category: "hard", verdict: "none", lines: [] };
    const kind = rq.NICE.test(p.heading) || rq.NICE.test(p.text) ? "nice" : "must";
    const verdict = hits.every((h) => h.level === "strong") ? "shown" : hits.some((h) => h.level !== "none") ? "close" : "none";
    return { text: p.text, kind, category: "hard", verdict, lines: [] };
  });
}

function expected(p) {
  if (!p.requirements.some((r) => r.category)) return { grade: p.expected_grade, score: p.score };
  const must = p.requirements.filter((r) => r.must && r.category !== "soft");
  const score = must.reduce((a, r) => a + (r.verdict === "shown" ? 1 : r.verdict === "close" ? 0.5 : 0), 0) / Math.max(1, must.length);
  return { grade: score >= 0.8 ? "strong" : score >= 0.6 ? "good" : score >= 0.4 ? "partial" : "weak", score };
}

async function score(postings, run) {
  const c = { reqs: 0, found: 0, kindRight: 0, verdictRight: 0, falseShown: 0, missedShown: 0, extraMust: 0, grades: 0, gradeExact: 0, gradeNear: 0, rows: [] };
  for (const p of postings) {
    const pieces = rq.splitPosting(p.text);
    const checked = await run(pieces);
    const labeled = new Set();
    for (const r of p.requirements) {
      c.reqs++;
      const i = align(r.line, pieces);
      if (i < 0) { c.rows.push(`  NOT SPLIT  ${r.line.slice(0, 90)}`); continue; }
      labeled.add(i);
      c.found++;
      const got = checked[i];
      const want = VERDICT[r.verdict];
      if ((got.kind === "must") === Boolean(r.must) && got.kind !== "other") c.kindRight++;
      else c.rows.push(`  KIND ${got.kind.padEnd(5)} want ${Boolean(r.must) ? "must" : "nice"}  ${r.line.slice(0, 80)}`);
      if (got.verdict === want) c.verdictRight++;
      else {
        if (got.verdict === "shown") c.falseShown++;
        if (want === "shown" && got.verdict !== "shown") c.missedShown++;
        c.rows.push(`  ${got.verdict === "shown" ? "FALSE SHOWN" : "VERDICT"} ${got.verdict} want ${want}  ${r.line.slice(0, 80)}`);
      }
    }
    // Lines nobody labeled as a requirement but counted as must-haves would skew the grade.
    checked.forEach((x, i) => { if (!labeled.has(i) && x.kind === "must" && x.category !== "soft") (c.extraMust++, c.rows.push(`  EXTRA MUST ${x.verdict} ${x.text.slice(0, 80)}`)); });
    const g = rq.grade(checked);
    c.grades++;
    // Soft skills are not graded: when the labels say which ones are soft, the expected grade
    // leaves them out too.
    const want = expected(p);
    const d = g ? Math.abs(ORDER.indexOf(g.grade) - ORDER.indexOf(want.grade)) : 9;
    if (d === 0) c.gradeExact++;
    if (d <= 1) c.gradeNear++;
    c.rows.unshift(`${d === 0 ? "OK  " : "MISS"} grade ${g?.grade ?? "none"} (${g ? g.score.toFixed(2) : "-"}) want ${want.grade} (${want.score.toFixed(2)})  ${p.title}`);
  }
  return c;
}
const pct = (n, d) => `${d ? ((100 * n) / d).toFixed(0) : "-"}%`;
const fmt = (c) =>
  `found ${pct(c.found, c.reqs)} | must/nice ${pct(c.kindRight, c.found)} | verdict ${pct(c.verdictRight, c.found)} | false "shown" ${c.falseShown} | missed "shown" ${c.missedShown} | extra must-haves ${c.extraMust} | grade exact ${c.gradeExact}/${c.grades}, within one ${c.gradeNear}/${c.grades}`;

const deep = (t) => (pieces) => fc.checkPosting(pieces, ask, t).then((r) => r.checked);
for (const name of which === "all" ? ["synthetic", "real"] : [which]) {
  const postings = sets[name];
  if (!postings.length) { console.log(`${name}: no postings yet`); continue; }
  const base = await score(postings, async (pieces) => baseline(pieces));
  const now = await score(postings, deep(fc.FIT_TUNING));
  console.log(`\n${name} (${postings.length} postings, ${base.reqs} requirements)`);
  console.log(`  quick check: ${fmt(base)}`);
  console.log(`  deeper:      ${fmt(now)}`);
  if (process.argv.includes("-v")) console.log(now.rows.join("\n"));
  if (process.argv.includes("-tune")) {
    for (const shown of [0.4, 0.5, 0.6, 0.7, 0.8])
      for (const close of [0.5, 0.7, 0.8, 0.9, 0.95]) {
        const c = await score(postings, deep({ ...fc.FIT_TUNING, shown, close }));
        console.log(`  shown ${shown} close ${close}: ${fmt(c)}`);
      }
  }
}
save();
await server.close();
