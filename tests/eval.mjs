// Scores routing against the held-out question set. Usage: node eval.mjs [root] [dev|test|all]
import { readFileSync } from "node:fs";
import { loadRouter } from "./route.mjs";
const root = process.argv[2] ?? new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const split = process.argv[3] ?? "all";
const set = JSON.parse(readFileSync(new URL(process.env.SET ?? "./eval-questions.json", import.meta.url)))
  .filter((_, i) => split === "all" || (split === "dev" ? i % 2 === 0 : i % 2 === 1));
const { route, close } = await loadRouter(root);
const c = { right: 0, wrongAnswer: 0, missed: 0, falseAnswer: 0, total: set.length };
const bad = [];
for (const { q, expect } of set) {
  const r = await route(q);
  // A page reply ("Hi.", "This page isn't Akram…") says nothing about him: it counts as no answer.
  const got = r.kind === "chat" ? r.id : r.kind === "social" ? "none" : r.kind;
  const ok = expect.includes(got);
  const wantNone = expect.every((e) => e === "none");
  if (ok) c.right++;
  else if (got === "none") (c.missed++, bad.push(["MISSED", q, expect.join("|"), got]));
  else if (wantNone) (c.falseAnswer++, bad.push(["INVENTED", q, expect.join("|"), got]));
  else (c.wrongAnswer++, bad.push(["WRONG", q, expect.join("|"), got]));
}
const pct = (n) => `${((100 * n) / c.total).toFixed(1)}%`;
console.log(`${root.split("/").slice(-2).join("/")} [${split}] n=${c.total}  right ${pct(c.right)}  wrong answer ${pct(c.wrongAnswer)}  answered a "none" ${pct(c.falseAnswer)}  missed ${pct(c.missed)}`);
if (process.argv.includes("-v")) for (const b of bad) console.log(b.join(" | "));
await close();
