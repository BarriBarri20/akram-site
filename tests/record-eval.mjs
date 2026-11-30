// Scores record-line answers on tests/record-questions.json (questions only the record answers,
// and ones nothing answers). Usage: JEV=1 node tests/record-eval.mjs [dev|test|all] [-v]
// Verdicts as in record-judge.mjs; "skill" counts a bare skill check apart, to read with -v.
// "found" is the search's ceiling: an answering line was among the lines Jev was shown.
import { readFileSync } from "node:fs";
import { judge } from "./record-judge.mjs";
import { loadRouter } from "./route.mjs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const split = process.argv.find((a) => ["dev", "test", "all"].includes(a)) ?? "all";
const set = JSON.parse(readFileSync(new URL("./record-questions.json", import.meta.url), "utf8")).filter(
  (_, i) => split === "all" || (split === "dev" ? i % 2 === 0 : i % 2 === 1),
);
const { route, close, server } = await loadRouter(root);
const rec = await server.ssrLoadModule("/src/agent/record.ts");
const c = { right: 0, wrong: 0, missed: 0, skill: 0, found: 0, answerable: 0, n: set.length, multi: 0, spans: 0 };
const bad = [];
const all = [];
for (const item of set) {
  const r = await route(item.q);
  const none = item.expect.includes("none");
  const verdict = judge(item, r);
  if (r.kind === "line" && r.ids.length > 1) c.multi++;
  if ((r.spans ?? [r.span]).some((x) => x !== undefined)) c.spans++;
  if (!none) {
    c.answerable++;
    if (rec.searchRecord(item.q).some((l) => item.expect.includes(l.id))) c.found++;
  }
  const shown = r.kind === "line" ? r.ids.map((id, k) => [id, r.spans[k]]) : r.line ? [[r.line, r.span]] : [];
  const got = [r.kind === "chat" ? `chat ${r.id}` : r.kind, ...shown.map(([id, span]) => `line ${id}${item.expect.includes(id) ? "" : " (NOT EXPECTED)"}: ${rec.marked({ id, span })?.slice(0, 110)}`)].join(" + ");
  const row = [item.kind, item.q, item.expect.join("|"), got];
  all.push(`${verdict.toUpperCase().padEnd(6)} | ${item.q} | ${got}`);
  if (verdict === "right") c.right++;
  else if (verdict === "wrong") (c.wrong++, bad.push(["WRONG", ...row]));
  else if (r.kind === "skill") (c.skill++, bad.push(["SKILL", ...row]));
  else (c.missed++, bad.push(["MISSED", ...row]));
}
const pct = (n, d = c.n) => `${((100 * n) / d).toFixed(1)}%`;
console.log(`record [${split}] n=${c.n}  right ${pct(c.right)}  wrong ${pct(c.wrong)}  missed ${pct(c.missed)}  skill check ${pct(c.skill)}  (search found an answering line for ${pct(c.found, c.answerable)} of ${c.answerable}); ${c.multi} answers with several lines, ${c.spans} with a bold part`);
if (process.argv.includes("-a")) console.log(all.join("\n"));
if (process.argv.includes("-v")) for (const b of bad) console.log(b.join(" | "));
await close();
