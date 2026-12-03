// Fixed cases from the 50 fresh questions (ROADMAP phase 8): offline, no Jev, no saved replies.
// Each line is a bug that was seen once; it must stay fixed.
import assert from "node:assert/strict";
const src = new URL("../src/agent/", import.meta.url).href;
const { CALL_INTENT, replyFor, replyTo } = await import(`${src}turns.ts`);
const { analyze } = await import(`${src}fit.ts`);
const { encodeThread, decodeThread, rebuild } = await import(`${src}session.ts`);
const { pageSlug, resolveSource, visitSid } = await import(`${src}feedback.ts`);

let n = 0;
const check = (ok, what) => (assert.ok(ok, what), n++);

// 1. "Call" as a verb is a question; "a call" is a request for one.
for (const q of ["Does he have references I can call?", "can I call his previous manager?"]) check(!CALL_INTENT.test(q), `not a call request: ${q}`);
for (const q of ["can I book a 45 minute call with him?", "can we have a 30-minute call?", "could we have a quick chat?", "can I get an intro?", "can we schedule an interview", "I want to talk to him"])
  check(CALL_INTENT.test(q), `call request: ${q}`);

// 3. Go the language, named beside another language or after a verb; go the verb stays unmatched.
const named = (q) => analyze(q).none.map((h) => h.label);
check(named("Has he ever used Go or Rust?").includes("Go"), "Go or Rust names Go");
check(named("Has he ever used Go or Rust?").includes("Rust or C++"), "Go or Rust names Rust");
for (const q of ["Does he know Go?", "experience with Go and Python?", "Python, Go, Rust", "written in Go."]) check(named(q).includes("Go"), `names Go: ${q}`);
for (const q of ["Can he go remote?", "Go ahead", "let's go with him", "I'm going to hire"]) check(!named(q).includes("Go"), `no Go: ${q}`);

// 4. One shipped skill and one missing: the prepared answer stays, with a line for the missing one,
// and a shared link rebuilds that line.
const llm = replyFor("Has he built anything with LLMs or RAG?", { id: "llm", alts: [], near: [] });
check(llm.chatId === "llm", "LLMs or RAG keeps the LLM answer");
check(/RAG and vector search: not on record\.\*\* No RAG/.test(llm.lead ?? ""), "RAG gets its not-on-record line");
check(llm.askAkram === true, "the missing part offers asking Akram");
check(rebuild(decodeThread(encodeThread([llm.step]))[0])?.lead === llm.lead, "the link rebuilds the RAG line");
// Only a missing skill, sent to a broader answer: still the skill check.
check(replyFor("golang?", { id: "stack", alts: [], near: [] }).step.kind === "skill", "golang? gets the skill check");

// 5. Modular skill experience durations ("how many years of X?").
const reactDur = replyFor("How many years of React does he have?", { id: "experience", alts: [], near: [] });
check(reactDur.step.kind === "skill" && /~1\.5 years/.test(reactDur.tldr), "React years question answers with ~1.5 years");
const tsPgDur = replyFor("How much experience with TypeScript and Postgres?", { id: "stack", alts: [], near: [] });
check(tsPgDur.step.kind === "skill" && /3\+ years/.test(tsPgDur.body), "TypeScript and Postgres duration answers with 3+ years");
const scaledPg = replyFor("Has he scaled Postgres beyond one node?", { id: null, alts: [], near: [] });
check(scaledPg.step.kind === "skill" && /specifics you asked about: not on record/i.test(scaledPg.tldr), "Specific unrecorded Postgres scaling question still flags not on record");

// 6. Questions about how this website was made route to `about`, without stealing external demo links.
check(replyTo("how this website was made").chatId === "about", "how this website was made routes to about");
check(replyTo("how was this website built?").chatId === "about", "how was this website built? routes to about");
check(replyTo("does this hallucinate?").chatId === "about", "does this hallucinate? routes to about");
check(replyTo("is there a live demo or website I can look at").chatId === "links", "external demo website still routes to links");
check(replyTo("where is his portfolio website?").chatId === "links", "portfolio website still routes to links");

// 7. Chess is on record, with both public profiles linked from one answer.
const chess = replyTo("does he play chess");
check(chess.chatId === "chess", "chess question gets the chess answer");
check(/chess\.com\/member\/GMLakreme/.test(chess.body), "chess answer links Chess.com");
check(/lichess\.org\/@\/akrambgh/.test(chess.body), "chess answer links Lichess");

// 8. Name and identity questions from the visitor log answer the intro, not "not on record".
for (const q of ["what's your name", "Who is akrem", "How is akrem", "Chkoun akram", "who are you", "tell me about yourself"])
  check(replyTo(q).chatId === "intro", `name question answers intro: ${q}`);

// 9. Hardened phrasing routes (strengths, gaps, contact) and feedback pageSlug helper.
check(replyTo("what makes him stand out from other candidates").chatId === "strengths", "stand out routes to strengths");
check(replyTo("what's missing from his profile").chatId === "gaps", "missing from profile routes to gaps");
check(replyTo("downsides?").chatId === "gaps", "downsides? routes to gaps");
check(replyTo("how do I get in touch").chatId === "contact", "how do I get in touch routes to contact");
check(pageSlug("/") === "home", "pageSlug('/') === 'home'");
check(pageSlug("/agent") === "agent", "pageSlug('/agent') === 'agent'");

// 10. Privacy-safe source attribution from ?ref=, ?utm_source=, or bare external referrer domain.
check(resolveSource("?ref=cv-ai", "", "akrambgh.com") === "cv-ai", "resolveSource prefers ?ref=");
check(resolveSource("?utm_source=LinkedIn&utm_medium=post", "", "akrambgh.com") === "linkedin-post", "resolveSource combines utm_source and utm_medium");
check(resolveSource("?utm_source=newsletter", "", "akrambgh.com") === "newsletter", "resolveSource reads utm_source");
check(resolveSource("", "https://www.linkedin.com/feed/update/123", "akrambgh.com") === "linkedin", "resolveSource folds linkedin referrer");
check(resolveSource("", "https://t.co/xyz", "akrambgh.com") === "x", "resolveSource folds t.co referrer");
check(resolveSource("", "https://www.google.fr/search?q=akram", "akrambgh.com") === "google", "resolveSource folds google referrer");
check(resolveSource("", "https://mail.google.com/mail/u/0/", "akrambgh.com") === "gmail", "resolveSource keeps gmail distinct from google");
check(resolveSource("", "https://github.com/BarriBarri20/lakrimosa", "akrambgh.com") === "github", "resolveSource folds github referrer");
check(resolveSource("", "https://jobs.lever.co/acme/role", "akrambgh.com") === "jobs.lever.co", "resolveSource keeps bare external host");
check(resolveSource("", "https://akrambgh.com/backend", "akrambgh.com") === "direct", "resolveSource ignores self referrer");
check(resolveSource("", "", "akrambgh.com") === "direct", "resolveSource defaults to direct");
const sid1 = visitSid();
check(/^[a-z0-9]{4,16}$/.test(sid1), "visitSid returns a short lowercase alphanumeric id");
check(visitSid() === sid1, "visitSid stays consistent across calls");

console.log(`regressions: ${n} checks pass`);
