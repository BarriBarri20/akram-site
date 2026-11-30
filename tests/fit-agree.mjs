// How much do two independent labelers agree on the real postings (tests/fit-real.json and
// tests/out/fit-real-second.json)? Their agreement is the ceiling for any checker: a checker can't be
// measured as more right than the labels themselves agree.
import { readFileSync } from "node:fs";
const one = JSON.parse(readFileSync(new URL("./fit-real.json", import.meta.url), "utf8"));
const two = JSON.parse(readFileSync(new URL("./out/fit-real-second.json", import.meta.url), "utf8"));
const ORDER = ["weak", "partial", "good", "strong"];
const gradeOf = (reqs, verdicts) => {
  const must = reqs.map((r, i) => ({ ...r, v: verdicts[i] })).filter((r) => r.must && r.category !== "soft");
  const s = must.reduce((a, r) => a + (r.v === "shown" ? 1 : r.v === "close" ? 0.5 : 0), 0) / Math.max(1, must.length);
  return s >= 0.8 ? "strong" : s >= 0.6 ? "good" : s >= 0.4 ? "partial" : "weak";
};
let n = 0, same = 0, exact = 0, near = 0, shownVsNone = 0;
one.forEach((p, k) => {
  const a = p.requirements.map((r) => r.verdict), b = two[k].verdicts;
  a.forEach((v, i) => { n++; if (v === b[i]) same++; if ((v === "shown" && b[i] === "not_on_record") || (v === "not_on_record" && b[i] === "shown")) shownVsNone++; });
  const d = Math.abs(ORDER.indexOf(gradeOf(p.requirements, a)) - ORDER.indexOf(gradeOf(p.requirements, b)));
  if (!d) exact++;
  if (d <= 1) near++;
});
console.log(`two labelers: verdicts agree ${((100 * same) / n).toFixed(0)}% of ${n} (shown vs not-on-record clashes: ${shownVsNone}); grade exact ${exact}/${one.length}, within one ${near}/${one.length}`);
