// Scores follow-ups (tests/followup-questions.json): the second message of a two-turn exchange,
// routed alone (as before follow-ups existed) and with the previous question and its answer.
// Jev replies cached in out/jev-cache.json (OFFLINE=1 refuses new calls). Usage: node tests/followup-eval.mjs [-v]
import { readFileSync } from "node:fs";
import { loadRouter, makeAsk } from "./route.mjs";
import { replyKind } from "./record-judge.mjs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { server, close } = await loadRouter(root);
const [jev, turns] = await Promise.all(["jev", "turns"].map((m) => server.ssrLoadModule(`/src/agent/${m}.ts`)));
const { ask, save } = makeAsk(root, jev.JEV_URL);
const set = JSON.parse(readFileSync(new URL("./followup-questions.json", import.meta.url), "utf8"));
const got = (d) => { const r = replyKind(d); return r.kind === "chat" ? r.id : r.kind === "line" ? "line" : r.kind; };
const score = { alone: 0, context: 0 };
const rows = [];
for (const r of set) {
  const context = { question: r.first, answer: r.firstAnswer };
  const alone = got(turns.instantReply(r.then) ?? turns.replyFor(r.then, await jev.routeQuestion(r.then, ask)));
  // As the page sends it (turns.ts routeTyped): the context only with a follow-up-shaped message.
  const sent = turns.FOLLOW_UP.test(r.then) ? context : undefined;
  const withCtx = got(turns.instantReply(r.then) ?? turns.replyFor(r.then, await jev.routeQuestion(r.then, ask, jev.JEV_TUNING, jev.LINE_TUNING, jev.CHECK_TUNING, sent)));
  const ok = (g) => r.expect.includes(g) || (r.expect.includes("none") && ["none", "gap"].includes(g));
  if (ok(alone)) score.alone++;
  if (ok(withCtx)) score.context++;
  rows.push([ok(alone) ? "ok " : "BAD", ok(withCtx) ? "ok " : "BAD", r.first, "→", r.then, "| want", r.expect.join("|"), "| alone", alone, "| context", withCtx]);
}
save();
console.log(`follow-ups n=${set.length}: right alone ${score.alone}, with the previous exchange ${score.context}`);
if (process.argv.includes("-v")) for (const r of rows) console.log(r.join(" "));
await close();
