// Visitor guess, remembered role and posting tags, end to end. Usage: node persona-e2e.mjs [base]
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const BASE = process.argv[2] ?? "http://localhost:5199";
const D = new URL("./out/", import.meta.url).pathname;
const b = await chromium.launch({ executablePath: "/usr/bin/chromium", headless: true, args: ["--no-sandbox"] });
const fails = [], errors = [];
const ok = (c, m) => (c ? console.log("  ok", m) : (fails.push(m), console.log("  FAIL", m)));
const POSTING = `Senior Full-Stack Engineer (remote, Europe)
We build a logistics SaaS. Requirements: 5+ years of experience, TypeScript, Vue or React, Node.js,
PostgreSQL, Docker, CI/CD with GitHub Actions, Kubernetes, AWS, Playwright or Jest.
Nice to have: Terraform. You will work directly with customers.`;

async function fresh(viewport = { width: 1280, height: 860 }) {
  const ctx = await b.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  return { ctx, page };
}
const ask = async (page, q) => {
  await page.locator(".ws-box textarea").fill(q);
  const before = await page.locator(".ws-convo:not(.ws-brief)").count();
  await page.locator(".ws-box textarea").press("Enter");
  // Wait until the new answer has finished playing (its action row appears).
  await page.waitForFunction((n) => {
    const all = document.querySelectorAll(".ws-convo:not(.ws-brief)");
    return all.length > n && all[all.length - 1].querySelector(".ws-acts");
  }, before);
  await page.waitForTimeout(150);
  return page.locator(".ws-convo:not(.ws-brief)").last();
};

// 1. Hiring: a pasted posting tailors the page and tags later answers.
{
  const { ctx, page } = await fresh();
  await page.goto(BASE + "/agent");
  await page.waitForTimeout(300);
  ok((await page.locator(".ws-tailor").count()) === 0, "nothing tailored before the first action");
  await ask(page, POSTING);
  const line = await page.locator(".ws-tailor-line").innerText();
  ok(line.startsWith("Tailored for hiring: Senior Full-Stack Engineer"), "posting → hiring: " + line);
  ok((await page.locator(".ws-convo:not(.ws-brief)").last().locator(".ws-next-call").count()) === 1, "Set up a call offered under the newest answer");
  const pg = await ask(page, "how does he use Postgres");
  const tags = (await pg.locator(".ws-tags li").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
  ok(tags.some((t) => /SQL and PostgreSQL: shipped in production/.test(t)), "postgres answer tagged: " + tags.join(" | "));
  ok((await page.locator(".ws-convo:not(.ws-brief)").nth(0).locator(".ws-next-call").count()) === 0, "call chip only on the newest answer");
  const k = await ask(page, "does he know kubernetes");
  const ktags = (await k.locator(".ws-tags li").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
  ok(ktags.some((t) => /Kubernetes: not on record/.test(t)), "kubernetes answer tagged not on record: " + ktags.join(" | "));
  const av = await ask(page, "is he available");
  ok((await av.locator(".ws-tags").count()) === 0, "unrelated answer has no tags");
  // The note is written for the role.
  await page.locator(".ws-topbtn:not(.ws-mode-btn)").click();
  const note = await page.locator(".ws-note-text").innerText();
  ok(note.includes("For the role: Senior Full-Stack Engineer") && /For this role: SQL and PostgreSQL \(shipped\)/.test(note), "note written for the role");
  await page.keyboard.press("Escape");
  await page.screenshot({ path: D + "persona-hiring.png" });
  // Remembered on the next visit, then forgotten from the menu.
  await page.goto(BASE + "/agent");
  await page.waitForTimeout(300);
  ok((await page.locator(".ws-tailor-line").innerText()).includes("Senior Full-Stack"), "role remembered on the next visit");
  const pg2 = await ask(page, "how deep is his postgres");
  ok((await pg2.locator(".ws-tags li").count()) > 0, "tags on a new visit");
  await page.locator(".ws-tailor .ws-linkbtn").click();
  await page.screenshot({ path: D + "persona-menu.png" });
  await page.getByRole("menuitem", { name: /Forget the job posting/ }).click();
  await page.waitForTimeout(100);
  ok((await page.locator(".ws-tailor").count()) === 0 && (await pg2.locator(".ws-tags").count()) === 0, "forgetting the role removes tags and the line");
  await ctx.close();
}

// 2. Engineer: a technical first question.
{
  const { ctx, page } = await fresh();
  await page.goto(BASE + "/agent");
  await page.waitForTimeout(300);
  await ask(page, "walk me through the settlement engine");
  ok((await page.locator(".ws-tailor-line").innerText()) === "Tailored for a technical interview", "technical first question → interview prep");
  ok((await page.locator(".ws-next-call").count()) === 0, "no call chip for an engineer");
  await page.locator(".ws-box textarea").press("ArrowDown");
  await page.waitForTimeout(100);
  const sugg = await page.locator(".ws-results li span").allInnerTexts();
  ok(sugg.length > 0 && !sugg.slice(0, 2).some((s) => /available|salary/i.test(s)), "engineer suggestions first: " + sugg.slice(0, 3).join(" / "));
  // Turning it off.
  await page.keyboard.press("Escape");
  await page.locator(".ws-tailor .ws-linkbtn").click();
  await page.getByRole("menuitemradio", { name: "Just looking around" }).click();
  ok((await page.locator(".ws-tailor").count()) === 0, "just looking turns tailoring off");
  await ctx.close();
}

// 3. Manager: a shared link puts the call and the verdict first.
{
  const { ctx, page } = await fresh();
  await page.goto(BASE + "/agent#t=c:available,c:dispatch,f:Senior%20Full-Stack%20Engineer%2C%20remote%2C%20Europe:y5+js5r+skiq+cw2o+mram+6swz+chrw+9yd9+4usv+zsak+79j0+rox7+y4bn+yiua+suw3+dq8m+0gq8+xd31+dq3j:fullstack,c:postgres");
  await page.waitForSelector("section.ws-shared");
  await page.waitForTimeout(300);
  ok((await page.locator(".ws-tailor-line").innerText()).startsWith("Tailored for reviewing a shared conversation: Senior Full-Stack"), "shared link → reviewing, with the role");
  ok((await page.locator(".ws-convo:not(.ws-brief)").last().locator(".ws-tags li").count()) > 0, "shared answers tagged with the shared role");
  await page.screenshot({ path: D + "persona-shared.png" });
  await page.locator(".ws-shared").getByRole("button", { name: "See the fit check" }).click();
  await page.waitForTimeout(700);
  const fitTop = await page.evaluate(() => document.querySelector('[data-kind="fit"]').getBoundingClientRect().top);
  ok(fitTop > 40 && fitTop < 300, "See the fit check scrolls to it (" + Math.round(fitTop) + ")");
  await page.locator(".ws-shared").getByRole("button", { name: "Set up a call" }).click();
  await page.waitForSelector(".ws-slot .ws-chip[aria-pressed=true]");
  ok((await page.locator(".ws-slot input").nth(2).inputValue()).startsWith("Senior Full-Stack"), "call form prefilled with the role");
  await ctx.close();
}

// 4. Phone: the line and its menu fit.
{
  const { ctx, page } = await fresh({ width: 375, height: 812 });
  await page.goto(BASE + "/agent");
  await ask(page, POSTING);
  await page.locator(".ws-tailor .ws-linkbtn").click();
  await page.waitForTimeout(200);
  const box = await page.locator(".ws-popover--up").boundingBox();
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(box && box.x >= 0 && box.x + box.width <= 375 && box.y >= 0 && sw <= 375, "menu fits a phone");
  await page.screenshot({ path: D + "persona-375.png" });
  await ctx.close();
}

console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL PASS");
console.log("ERRORS:", errors.length ? errors : "none");
await b.close();
