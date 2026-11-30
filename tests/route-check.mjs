import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const b = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
const p = await b.newPage();
await p.goto("http://localhost:5199/");
const rows = await p.evaluate(async (qs) => {
  const c = await import("/src/agent/chats.ts"); const t = await import("/src/agent/turns.ts"); const s = await import("/src/agent/search.ts");
  return qs.map((q) => {
    if (t.CALL_INTENT.test(q)) return [q, "CALL→contact form " + (t.minutesIn(q) ?? "")];
    const m = c.answerFor(q);
    const sk = !m && t.skillTurn(q);
    const r = m ? "chat:" + m.chat.id + (m.alts.length ? " (alts " + m.alts.join(",") + ")" : "") : sk ? "skill: " + sk.tldr : "unknown";
    return [q, r, s.suggest(q, 3).map((x) => x.chat.id).join(",")];
  });
}, ["what's his pay?","salary expectations","why did he leave his last job","does he know rust","does he know k8s","can he work in my timezone (EST)","is he senior","what's he best at","has he done open source","how do I schedule an interview","tell me about a production incident","how fast is lakrimosa","what is the editor like","what agent skills has he built","what is his favorite color","does he know AWS","what projects has he built","tell me about mouraqib",
 "how does he use Postgres","has he scaled Postgres beyond one node","what is his testing practice","show me his GitHub","is the repo public, link?","what's his weakest area","how does he do code review","Can I book a 30 minute call?","does he know scala","is he availble","kubernets experience","lakri","settle","how does he","notice period?","what languages does he speak","what are his skills","does he have soft skills","how does he handle on-call?","postgress","race conditions","design a job queue","has he worked with event sourcing?","is he on call ready","what about the full stack","what about his full stack portfolio?","is he full stack?","does he want full-time or contract?","show me his portfolio","full stack experience"]);
for (const [q, r, s] of rows) console.log(q.padEnd(38), r.padEnd(58), s ?? "");
await b.close();
