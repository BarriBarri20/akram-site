// Scores the reply shapes on tests/outcome-questions.json: "detail" questions should get the
// "on record / not on record" reply for their topic (or a record line that answers), "two" questions
// both answers, "one" questions their answer, with the answering sentence first when Jev points at
// one. Jev replies come from out/jev-cache.json (OFFLINE=1 refuses new calls). Usage: node tests/outcome-eval.mjs [-v]
import { readFileSync } from "node:fs";
import { loadRouter, makeAsk } from "./route.mjs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { server, close } = await loadRouter(root);
const [jev, turns, chats] = await Promise.all(["jev", "turns", "chats"].map((m) => server.ssrLoadModule(`/src/agent/${m}.ts`)));
const { ask, save } = makeAsk(root, jev.JEV_URL);
const set = JSON.parse(readFileSync(new URL("./outcome-questions.json", import.meta.url), "utf8"));
const c = {};
const bad = [];
const words = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
for (const r of set) {
  const d = turns.instantReply(r.q) ?? turns.replyFor(r.q, await jev.routeQuestion(r.q, ask));
  const got = d.step.kind === "gap" ? `gap ${d.step.id}` : d.step.kind === "record" ? "record line" : d.chatId ? [d.chatId, d.step.also].filter(Boolean).join("+") : d.step.kind;
  let ok;
  // The skill check says it the same way: "SQL and PostgreSQL: on record. The specifics you asked about: not on record."
  if (r.outcome === "detail") ok = got === `gap ${r.topic}` || got === "record line" || got === "skill" || d.kind === "unknown";
  else if (r.outcome === "two") ok = r.answers.every((id) => got.split("+").includes(id));
  else {
    ok = got.split("+")[0] === r.answers[0];
    // The pointed sentence must hold the labeled phrase; no pointer leaves the one-liner first.
    const pointed = d.step.sentence;
    const lead = pointed ? d.tldr : null;
    const hit = lead && words(r.sentence).every((w) => words(lead).includes(w));
    (c.pointed ??= 0), (c.pointedRight ??= 0);
    if (ok && pointed) (c.pointed++, hit && c.pointedRight++);
    if (ok && pointed && !hit) bad.push(["SENTENCE", r.q, r.sentence, lead]);
  }
  (c[r.outcome] ??= { n: 0, ok: 0 }).n++;
  if (ok) c[r.outcome].ok++;
  else bad.push([r.outcome.toUpperCase(), r.q, r.outcome === "detail" ? `gap ${r.topic}` : r.answers.join("+"), got]);
}
save();
console.log(`outcomes: detail missing ${c.detail.ok}/${c.detail.n}  two answers ${c.two.ok}/${c.two.n}  one answer ${c.one.ok}/${c.one.n} (sentence pointed on ${c.pointed}, holds the answer on ${c.pointedRight})`);
if (process.argv.includes("-v")) for (const b of bad) console.log(b.join(" | "));
await close();
