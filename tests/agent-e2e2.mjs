// End-to-end checks for the reworked /agent page. Usage: node agent-e2e2.mjs [baseUrl]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const BASE = process.argv[2] ?? "http://localhost:5199";
const S = new URL("./out", import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
const fails = [];
const ok = (cond, msg) => (cond ? console.log("  ok  ", msg) : (fails.push(msg), console.log("  FAIL", msg)));
const turnsCount = () => page.locator(".ws-convo:not(.ws-brief)").count();
const lastTurn = () => page.locator(".ws-convo:not(.ws-brief)").last();

await page.goto(`${BASE}/agent`);
await page.waitForSelector(".ws-brief-lead");
ok((await page.locator(".ws-main--empty").count()) === 1, "empty chat: question box under the greeting");
ok((await page.locator(".ws-history .ws-empty").count()) === 1, "history empty on first visit");

// A prepared question from Browse questions.
await page.locator(".ws-browse").click();
await page.locator(".ws-dialog .ws-q", { hasText: "Is he available" }).click();
await page.waitForSelector(".ws-convo:not(.ws-brief) .ws-answer");
ok((await lastTurn().locator(".ws-msg-user").innerText()).startsWith("Is he available"), "status row opens availability");
ok(new URL(page.url()).searchParams.get("chat") === "available", "url ?chat=available");
ok((await page.locator(".ws-history .ws-chat").count()) === 1, "chat saved to history");

// Typed questions, routed the same way as before.
const ask = async (q) => {
  const box = page.locator(".ws-box textarea");
  await box.fill(q);
  await box.press("Enter");
  await page.waitForTimeout(80);
  // The answer itself, after any "From his record" line that may sit on top of it.
  const text = await lastTurn().locator(".ws-answer").evaluate((el) => {
    const copy = el.cloneNode(true);
    copy.querySelector(".ws-quote")?.remove();
    document.body.append(copy);
    const out = copy.innerText;
    copy.remove();
    return out;
  });
  return { kind: await lastTurn().getAttribute("data-kind"), text: text.trim().slice(0, 80).replace(/\n/g, " ") };
};
const expect = {
  "what's his pay?": "Not on record",
  "does he know rust": "Rust",
  "what is his favorite color": "Not on record",
  "tell me about the delivery saas": "dispatch",
  "how fast is lakrimosa": "2.6",
};
for (const [q, want] of Object.entries(expect)) {
  const r = await ask(q);
  ok(r.text.toLowerCase().includes(want.toLowerCase()), `"${q}" → ${r.kind}: ${r.text}`);
}

// The wrap card appeared once (3+ questions asked), with "Send to Akram" first because of misses.
ok((await page.locator(".ws-wrap").count()) === 1, "wrap card shown once");
ok((await page.locator(".ws-wrap .ws-btn").first().innerText()).includes("Send to Akram"), "misses put Send to Akram first");
await page.locator(".ws-wrap .ws-btn", { hasText: "Share with your team" }).click();
const clip = await page.evaluate(() => navigator.clipboard.readText());
ok(clip.includes("Still open, ask him directly:") && clip.includes("Full conversation: ") && clip.includes("#t="), "share copies note with link");
const link = clip.match(/Full conversation: (\S+)/)[1];

// Unknown turn → contact form prefilled.
await page.locator(".ws-act--strong").last().click();
await page.waitForSelector(".ws-slot .ws-card textarea");
const href = await page.locator(".ws-slot a.ws-btn--primary").getAttribute("href");
ok(decodeURIComponent(href).includes("My question: what is his favorite color"), "email carries the question");
ok(href.startsWith("mailto:") && decodeURIComponent(href).includes("Not answered on your site:"), "mailto lists what is still open");
await page.locator(".ws-chip", { hasText: "A call" }).click();
await page.locator(".ws-chip", { hasText: "45 min" }).click();
ok(decodeURIComponent(await page.locator(".ws-slot a.ws-btn--primary").getAttribute("href")).includes("45 minutes"), "call length in email");
await page.screenshot({ path: `${S}/e2e-contact.png` });

// Note: everything is in it; leaving the first answer out removes only that one.
await page.locator(".ws-convo:not(.ws-brief)").first().locator(".ws-act[aria-pressed]").click();
await page.locator(".ws-topbtn:not(.ws-mode-btn)").click();
const note = await page.locator(".ws-note-text").innerText();
ok(!note.includes("available now") && note.includes("Rust") && note.includes("Still open"), "left-out answer gone, others and open questions kept");
await page.keyboard.press("Escape");

// Mode menu: Deep opens sources and swaps the proof row.
await page.locator(".ws-mode-btn").click();
await page.getByRole("menuitemradio", { name: /Deep dive/ }).click();
ok((await lastTurn().locator(".ws-reasoning .ws-tools").count()) === 1, "deep mode lists files read");

// Browse dialog.
await page.locator(".ws-browse").click();
ok(await page.locator("dialog.ws-dialog[open]").isVisible(), "browse dialog opens");
ok((await page.locator(".ws-dialog h3").count()) === 4, "4 topic groups");
await page.locator(".ws-dialog input").fill("kubernetes");
await page.locator(".ws-dialog .ws-q").first().click();
ok((await lastTurn().locator(".ws-msg-user").innerText()).includes("Kubernetes"), "dialog question asked");

// Fit form inside the chat.
await page.getByRole("button", { name: "New chat" }).click();
ok((await turnsCount()) === 0 && (await page.locator(".ws-history .ws-chat").count()) === 1, "new chat empty, old one in history");
await page.locator(".ws-brief .ws-btn", { hasText: "Paste a job posting" }).click();
await page.locator(".ws-slot .ws-btn", { hasText: "Use an example" }).click();
await page.waitForSelector(".ws-convo[data-kind=fit] .ws-answer");
ok((await page.locator(".ws-convo[data-kind=fit] .ws-tldr").innerText()).includes("production evidence"), "fit from form");
ok((await page.locator(".ws-history .ws-chat").count()) === 2, "second chat saved");

// History: reopen the first chat.
await page.locator(".ws-history .ws-chat").nth(1).click();
ok((await turnsCount()) >= 6, "first chat restored from history: " + (await turnsCount()));

// Shared link replays the thread for a hiring manager, in a fresh browser.
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: "reduce" });
const p2 = await ctx2.newPage();
p2.on("pageerror", (e) => errors.push("PAGEERROR(shared) " + e.message));
await p2.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
await p2.waitForSelector("section.ws-shared");
ok((await p2.locator(".ws-convo:not(.ws-brief)").count()) === 6, "shared link replays the 6 turns it was copied with: " + (await p2.locator(".ws-convo:not(.ws-brief)").count()));
await p2.screenshot({ path: `${S}/e2e-shared.png` });

// ?q= from the home page, and ?fit.
await p2.goto(`${BASE}/agent?q=does+he+know+kubernetes`);
await p2.waitForSelector(".ws-convo:not(.ws-brief) .ws-answer");
ok((await p2.locator(".ws-convo:not(.ws-brief) .ws-answer").innerText()).includes("Not on record"), "?q= asks on load");
await p2.goto(`${BASE}/agent?fit`);
ok(await p2.locator(".ws-slot textarea").waitFor().then(() => true, () => false), "?fit opens the fit form");

// Smart search: calls, typos, prefixes, did-you-mean, follow-ups that never repeat.
await page.getByRole("button", { name: "New chat" }).click();
await page.locator(".ws-box textarea").fill("Can I book a 30 minute call?");
await page.locator(".ws-box textarea").press("Enter");
await page.waitForSelector(".ws-slot .ws-chip[aria-pressed=true]");
ok((await page.locator(".ws-slot .ws-chip[aria-pressed=true]").allInnerTexts()).join() === "A call,30 min", "typed call request opens the form with 30 min");
const r1 = await ask("is he availble");
ok(r1.text.includes("available from January 2027"), "typo corrected: " + r1.text);
await page.locator(".ws-box textarea").fill("lakri");
await page.waitForTimeout(100);
ok((await page.locator(".ws-results li mark").first().innerText()).toLowerCase().startsWith("lakri"), "prefix suggestion highlighted");
await page.locator(".ws-box textarea").fill("");
await page.keyboard.press("Escape");
await ask("walk me through the settlement engine");
await page.locator(".ws-convo:not(.ws-brief)").last().locator(".ws-next button").first().click();
await page.waitForTimeout(80);
const nexts = await page.locator(".ws-convo:not(.ws-brief)").last().locator(".ws-next button").allInnerTexts();
ok(!nexts.includes("Walk me through the settlement engine"), "follow-ups never repeat an asked question: " + nexts.join(" / "));
await page.locator(".ws-convo:not(.ws-brief)").last().locator(".ws-act", { hasText: "Copy" }).click();
ok((await page.evaluate(() => navigator.clipboard.readText())).length > 40, "copy answer");
const miss = await ask("what is his favorite color");
ok((await page.locator(".ws-convo:not(.ws-brief)").last().locator(".ws-next button", { hasText: "Browse all questions" }).count()) === 1, "miss offers browse");


// A call request: the form's top is in view, and the reply says there is no calendar.
await ask("can I book a 45 minute call with him?");
await page.waitForTimeout(700);
const formTop = await page.evaluate(() => {
  const f = document.querySelector(".ws-slot").getBoundingClientRect(), t = document.getElementById("thread").getBoundingClientRect();
  return f.top >= t.top - 1 && f.top < t.bottom - 80;
});
ok(formTop, "call form top is visible");
ok((await page.locator(".ws-convo:not(.ws-brief)").last().innerText()).includes("no booking calendar"), "call reply is honest about the calendar");

// Hovering a suggestion never replaces what was typed.
await page.locator(".ws-box textarea").fill("lakri");
await page.locator(".ws-results li").first().hover();
await page.locator(".ws-box textarea").fill("has he worked with event sourcing?");
await page.locator(".ws-results li").first().hover().catch(() => {});
await page.locator(".ws-box textarea").press("Enter");
await page.waitForTimeout(900);
ok((await page.locator(".ws-convo:not(.ws-brief)").last().locator(".ws-msg-user").innerText()).includes("event sourcing"), "hover does not hijack Enter");

// Shared link opens at the top, with its banner.
const p3 = await ctx2.newPage();
await p3.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
await p3.waitForSelector("section.ws-shared");
await p3.waitForTimeout(300);
ok((await p3.evaluate(() => document.getElementById("thread").scrollTop)) === 0, "shared link opens at the top");

// Mobile: no horizontal scroll, header fits.
await page.setViewportSize({ width: 375, height: 812 });
await page.waitForTimeout(100);
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
ok(overflow <= 0, "no horizontal scroll at 375px (" + overflow + ")");
await page.screenshot({ path: `${S}/e2e-mobile.png` });

console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL PASS");
console.log("ERRORS:", errors.length ? errors : "none");
await browser.close();
