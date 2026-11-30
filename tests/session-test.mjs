// Logic checks for session.ts / turns.ts / fit.ts, run as real modules through the Vite dev server.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.goto("http://localhost:5199/");
const out = await page.evaluate(async () => {
  const s = await import("/src/agent/session.ts");
  const t = await import("/src/agent/turns.ts");
  const c = await import("/src/agent/chats.ts");
  const fails = [];
  const ok = (cond, msg) => cond || fails.push(msg);

  const fit = t.fitTurn(t.SAMPLE_POSTING);
  const drafts = [
    t.chatTurn(c.chatById("available")),
    t.chatTurn(c.chatById("salary")),
    t.skillTurn("does he know rust, really?"),
    t.unknownTurn("visa, sponsorship: Germany & 100% remote?"),
    fit,
  ];
  const turns = drafts.map((d, i) => ({ ...d, id: i + 1 }));
  const enc = s.encodeThread(turns.map((x) => x.step));
  const back = s.decodeThread(enc);
  ok(JSON.stringify(back) === JSON.stringify(turns.map((x) => x.step)), "roundtrip steps " + JSON.stringify(back));
  const rebuilt = back.map(s.rebuild);
  ok(rebuilt.every((d, i) => d && d.tldr === drafts[i].tldr && d.body === drafts[i].body), "rebuild same answers");
  ok(rebuilt[4].noteLine === fit.noteLine, "fit noteLine survives the link");
  ok(!enc.includes(" ") && !/Requirements/.test(enc), "posting body not in link");

  // Malformed input is skipped, not thrown.
  const junk = s.decodeThread("c:nope,s:%E0%A4%A,m:,f:x:BAD+ok1d:zzz,c:gaps");
  ok(junk.length === 2 && junk[1].kind === "chat" && junk[0].kind === "fit" && junk[0].version === null && junk[0].terms.join() === "ok1d", "junk " + JSON.stringify(junk));
  ok(s.threadFromHash("#t=" + enc).length === 5 && s.threadFromHash("#x=1").length === 0, "hash parse");

  const origin = "https://example.test";
  const note = s.noteText(turns, new Set(), origin, { date: new Date("2026-11-06") });
  ok(note.includes("Is he available, and where is he based? Yes, available from January 2027"), "note line");
  ok(note.includes("Still open, ask him directly:") && note.includes("Salary or contract terms?") && note.includes("visa"), "note misses");
  ok(note.includes(origin + "/cv/Akram_Ben_Ghanem_FullStack_Resume.pdf"), "note resume " + note);
  ok(note.includes("Full conversation: " + origin + "/agent#t="), "note link");
  ok(note.length < 1300, "note length " + note.length);
  const f = await import("/src/agent/fit.ts");
  const ids = f.TERMS.map(f.termId);
  ok(new Set(ids).size === ids.length && ids.every((id) => /^[a-z0-9]{4}$/.test(id)), "term ids unique " + ids.join());
  ok(drafts[4].question === "Fit check: Senior Full-Stack Engineer, remote, Europe", "fit title " + drafts[4].question);
  const junk2 = s.decodeThread("f:Role:" + ids[0] + "+" + ids[60 % ids.length] + "+XYZ:backend");
  ok(junk2[0].terms.length === 2 && junk2[0].version === "backend", "fit ids parse " + JSON.stringify(junk2));
  const trimmed = s.noteText(turns, new Set([3, 5]), origin);
  ok(!trimmed.includes("Rust") && !trimmed.includes("Fit against") && trimmed.includes("available from January 2027") && trimmed.includes("Still open"), "excluded answers left out, open questions kept");
  const deep = s.noteText([{ ...t.chatTurn(c.chatById("settlement")), id: 9 }], new Set(), origin, { probes: true });
  ok(deep.includes("Ask him: How does the three-way reconciliation"), "deep note carries interview questions");
  ok(fit.lead.includes("Shipped in production") && fit.lead.includes(".pdf)") && fit.noteLine.includes("\n  Close:"), "fit verdict lead + multi-line note");
  ok(fit.lead.includes("**Level asked:**") && fit.lead.includes("5+ years") && !/Close, not the same[^\n]*5\+ years/.test(fit.lead), "years shown as the level, not as a skill");
  ok(!fit.lead.includes("Jest") || !/playwright/i.test(t.SAMPLE_POSTING), "Playwright or Jest: no Jest gap");
  const yrs = s.rebuild(s.decodeThread(s.encodeThread([fit.step]))[0]);
  ok(yrs.lead.includes("5+ years"), "years survive the link");

  const mail = s.contactEmail({ name: "Sam", company: "Acme", role: "Senior Full-Stack", intent: "call", minutes: 30, message: "" }, turns, new Set(), origin);
  ok(mail.body.includes("I can give you 30 minutes") && mail.body.includes("Not answered on your site:") && mail.body.indexOf("Conversation:") < mail.body.indexOf("What I read") && mail.subject === "Call from your site: Senior Full-Stack", "mail " + mail.subject);
  ok(mail.body.length <= 1700 && mail.href.startsWith("mailto:"), "mail size " + mail.body.length);
  const many = Array.from({ length: 20 }, (_, i) => ({ ...t.chatTurn(c.chats[i % c.chats.length]), id: 100 + i }));
  const big = s.contactEmail({ name: "", company: "", role: "", intent: "question", minutes: 30, message: "x" }, many, new Set(), origin);
  ok(big.body.length <= 1700 + 400 && big.body.includes("Conversation:"), "big mail trimmed " + big.body.length);

  const q = s.contactEmail({ name: "", company: "", role: "", intent: "question", minutes: 30, message: "", about: "visa, sponsorship: Germany & 100% remote?" }, turns, new Set(), origin);
  ok(/My question: visa[^\n]*\?\n/.test(q.body) && (q.body.match(/visa, sponsorship/g) || []).length === 1, "question email has no dangling colon or duplicate");
  return { fails, enc, note, mail: mail.body + "\n=====\n" + q.body, encLen: enc.length };
});
console.log(out.fails.length ? "FAILS:\n" + out.fails.join("\n") : "ALL PASS");
console.log("\nLINK:", out.enc.length, "chars\n" + out.enc);
console.log("\nNOTE:\n" + out.note);
console.log("\nMAIL:\n" + out.mail);
await browser.close();
