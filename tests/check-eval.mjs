// The content check (jev.ts answerRequest) on every question set: what its per-answer yes/no says
// for the right answer, for wrong ones, and for questions nothing answers. JEV calls are cached in
// out/jev-cache.json like route.mjs; OFFLINE=1 refuses new ones. Usage: node tests/check-eval.mjs [-v]
import { readFileSync } from "node:fs";
import { loadRouter, makeAsk } from "./route.mjs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { server, close } = await loadRouter(root);
const [jev, chats, fit, turns] = await Promise.all(["jev", "chats", "fit", "turns"].map((m) => server.ssrLoadModule(`/src/agent/${m}.ts`)));
const { ask, save } = makeAsk(root, jev.JEV_URL);
const load = (f) => JSON.parse(readFileSync(new URL(`./${f}`, import.meta.url), "utf8"));
const ids = new Set(chats.chats.map((c) => c.id));
// One row per question: which prepared answers are right, and whether it is a "nothing fits" one.
const sets = {
  "set 1": load("eval-questions.json").map((r) => ({ q: r.q, right: r.expect.filter((e) => ids.has(e)), none: r.expect.every((e) => e === "none") })),
  "set 2": load("eval2-questions.json").map((r) => ({ q: r.q, right: r.expect.filter((e) => ids.has(e)), none: r.expect.every((e) => e === "none") })),
  record: load("record-questions.json").map((r) => ({ q: r.q, right: (r.prepared_ok ?? []).filter((e) => ids.has(e)), none: r.expect.every((e) => e === "none"), recordOnly: r.kind === "record" })),
  outcomes: load("outcome-questions.json").map((r) => ({ q: r.q, right: r.outcome === "detail" ? [] : r.answers, none: false, outcome: r.outcome, topic: r.topic, sentence: r.sentence })),
};
export const rows = {};
for (const [name, set] of Object.entries(sets)) {
  rows[name] = [];
  for (const r of set) {
    if (fit.looksLikePosting(r.q) || turns.CALL_INTENT.test(r.q)) continue;
    const cands = jev.checkCandidates(r.q);
    const res = cands.length ? await ask(jev.answerRequest(r.q, cands)) : null;
    const main = await ask(jev.jevRequest(r.q));
    const g = cands.map((c, i) => ({ id: c.id, yes: res?.answers[`g${i}`]?.noul ?? 0, p: res?.answers.pick.probabilities[`k${i}`] ?? 0 }));
    rows[name].push({ ...r, cands, res, main, g, pick: jev.decide(main, jev.JEV_TUNING, chats.localTop(r.q)?.id) });
  }
}
save();
const f2 = (x) => x.toFixed(2);
for (const [name, rs] of Object.entries(rows)) {
  const withRight = rs.filter((r) => r.right.length);
  const rightYes = withRight.map((r) => Math.max(0, ...r.g.filter((x) => r.right.includes(x.id)).map((x) => x.yes)));
  const wrongYes = rs.map((r) => Math.max(0, ...r.g.filter((x) => !r.right.includes(x.id)).map((x) => x.yes)));
  const at = (list, cut) => list.filter((y) => y >= cut).length;
  console.log(`${name}: n=${rs.length}`);
  for (const cut of [0.5, 0.6, 0.7, 0.8, 0.9]) console.log(`   yes ≥ ${cut}: right answer passes ${at(rightYes, cut)}/${withRight.length}; some wrong answer passes on ${at(wrongYes, cut)}/${rs.length} questions (on "none" questions: ${rs.filter((r, i) => r.none && wrongYes[i] >= cut).length}/${rs.filter((r) => r.none).length})`);
  console.log(`   right answer not among the 8 candidates: ${withRight.filter((r) => !r.cands.some((c) => r.right.includes(c.id))).length}`);
}
if (process.argv.includes("-v"))
  for (const r of rows.outcomes) console.log([r.outcome, r.q, r.right.join("+") || `topic ${r.topic}`, r.g.slice(0, 4).map((x) => `${x.id}:${f2(x.yes)}`).join(" ")].join(" | "));
await close();
