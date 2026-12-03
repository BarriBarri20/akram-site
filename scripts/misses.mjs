// Owner script: prints visitor insights (pages, time spent, what visitors typed, misses, and
// feedback) from the Upstash list/hash that api/feedback.ts fills.
// Run: npm run insights   (or: node scripts/misses.mjs [--from file.json])
// Reads KV_REST_API_URL/KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN from
// the environment or .env.local. Never prints them.
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const fromIdx = args.indexOf("--from");
const fromPath = fromIdx >= 0 ? args[fromIdx + 1] : undefined;
if (fromIdx >= 0 && (!fromPath || fromPath.startsWith("--"))) {
  console.error("--from needs a path to a JSON file.");
  process.exit(1);
}

let entries = [];
let flat = [];
let logEntries = [];

if (fromPath) {
  const raw = JSON.parse(readFileSync(fromPath, "utf8"));
  if (Array.isArray(raw)) {
    entries = raw;
  } else if (raw && typeof raw === "object") {
    entries = Array.isArray(raw.feedback) ? raw.feedback : [];
    if (Array.isArray(raw.events)) flat = raw.events;
    else if (raw.events && typeof raw.events === "object") {
      for (const [k, v] of Object.entries(raw.events)) flat.push(k, String(v));
    }
    if (Array.isArray(raw.log)) {
      logEntries = raw.log.flatMap((x) => {
        if (x && typeof x === "object") return [x];
        if (typeof x === "string") {
          try {
            return [JSON.parse(x)];
          } catch {
            return [];
          }
        }
        return [];
      });
    }
  } else {
    console.error("The --from file must hold a JSON array or { feedback, events, log? } object.");
    process.exit(1);
  }
} else {
  const fromFile = {};
  try {
    for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
      const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) fromFile[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
    }
  } catch {
    /* no .env.local */
  }
  const get = (k) => process.env[k] || fromFile[k];
  const url = get("KV_REST_API_URL") || get("UPSTASH_REDIS_REST_URL");
  const token = get("KV_REST_API_TOKEN") || get("UPSTASH_REDIS_REST_TOKEN");
  if (!url || !token) {
    console.log("No store configured. Put these in .env.local (or the environment):\n  KV_REST_API_URL=...\n  KV_REST_API_TOKEN=...\n(or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, from the Upstash database's REST API section.)\nOr pass --from <file.json> for offline inspection.");
    process.exit(0);
  }

  const res = await fetch(`${url.replace(/\/+$/, "")}/lrange/agent:feedback/0/-1`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    console.error(`The store answered ${res.status}.`);
    process.exit(1);
  }
  const { result } = await res.json();
  entries = (result ?? []).flatMap((s) => {
    try {
      return [JSON.parse(s)];
    } catch {
      return [];
    }
  });

  const ev = await fetch(`${url.replace(/\/+$/, "")}/hgetall/agent:events`, { headers: { Authorization: `Bearer ${token}` } });
  flat = ev.ok ? ((await ev.json()).result ?? []) : [];

  const lg = await fetch(`${url.replace(/\/+$/, "")}/lrange/agent:log/0/-1`, { headers: { Authorization: `Bearer ${token}` } });
  const logRaw = lg.ok ? ((await lg.json()).result ?? []) : [];
  logEntries = logRaw.flatMap((s) => {
    try {
      const parsed = JSON.parse(s);
      return parsed && typeof parsed === "object" ? [parsed] : [];
    } catch {
      return [];
    }
  });
}

function fmtDur(sec) {
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem ? `${m}m ${rem}s` : `${m}m`;
}

function fmtTs(ts) {
  return typeof ts === "string" && ts.length >= 16 ? `${ts.slice(0, 10)} ${ts.slice(11, 16)}Z` : String(ts || "—");
}

// Pages & time spent (all time / last 7 days)
const week = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
const pages = new Map();
const totals = new Map();
const sourceStay = new Map();
const byDay = new Map();
const emptyPage = () => ({ landingsAll: 0, landingsWeek: 0, stayNAll: 0, stayNWeek: 0, staySecAll: 0, staySecWeek: 0 });
const emptySourceStay = () => ({ secAll: 0, secWeek: 0, nAll: 0, nWeek: 0 });
const emptyDay = () => ({ visits: 0, home: 0, agent: 0, staySec: 0, stayN: 0, bookings: 0, emails: 0, resumes: 0 });

for (let i = 0; i < flat.length; i += 2) {
  const [day, ...rest] = String(flat[i]).split(":");
  const val = Number(flat[i + 1]) || 0;
  const kind = rest[0];
  const slug = rest.slice(1).join(":");
  const inWeek = day >= week;

  if (day) {
    const d = byDay.get(day) ?? emptyDay();
    if (kind === "visit") d.visits += val;
    else if (kind === "page" && slug === "home") d.home += val;
    else if (kind === "page" && slug === "agent") d.agent += val;
    else if (kind === "stay_sec") d.staySec += val;
    else if (kind === "stay_n") d.stayN += val;
    else if (kind === "contact" && slug === "booking") d.bookings += val;
    else if (kind === "contact" && !slug) d.emails += val;
    else if (kind === "resume") d.resumes += val;
    byDay.set(day, d);
  }

  if ((kind === "stay_src_sec" || kind === "stay_src_n") && slug) {
    const st = sourceStay.get(slug) ?? emptySourceStay();
    if (kind === "stay_src_sec") {
      st.secAll += val;
      if (inWeek) st.secWeek += val;
    } else {
      st.nAll += val;
      if (inWeek) st.nWeek += val;
    }
    sourceStay.set(slug, st);
    continue;
  }

  if ((kind === "page" || kind === "stay_sec" || kind === "stay_n") && slug) {
    const p = pages.get(slug) ?? emptyPage();
    if (kind === "page") {
      p.landingsAll += val;
      if (inWeek) p.landingsWeek += val;
    } else if (kind === "stay_sec") {
      p.staySecAll += val;
      if (inWeek) p.staySecWeek += val;
    } else {
      p.stayNAll += val;
      if (inWeek) p.stayNWeek += val;
    }
    pages.set(slug, p);
    continue;
  }
  const key = rest.join(":");
  const t = totals.get(key) ?? { all: 0, week: 0 };
  t.all += val;
  if (inWeek) t.week += val;
  totals.set(key, t);
}

console.log("\nPages & time spent (all time / last 7 days)");
if (!pages.size) {
  console.log("  none");
} else {
  const rows = [...pages].sort((a, b) => b[1].landingsAll - a[1].landingsAll || a[0].localeCompare(b[0]));
  for (const [slug, p] of rows) {
    const avgAll = p.stayNAll ? fmtDur(p.staySecAll / p.stayNAll) : "—";
    const avgWeek = p.stayNWeek ? fmtDur(p.staySecWeek / p.stayNWeek) : "—";
    const totAll = p.staySecAll ? fmtDur(p.staySecAll) : "—";
    console.log(
      `  ${slug.padEnd(14)} landings: ${String(p.landingsAll).padStart(4)} (${String(p.landingsWeek).padStart(3)} wk)  timed: ${String(p.stayNAll).padStart(4)}  avg: ${avgAll.padStart(7)} (${avgWeek.padStart(7)} wk)  total: ${totAll}`,
    );
  }
}

const totalOf = (key) => totals.get(key) ?? { all: 0, week: 0 };
const sumMatching = (pred) => {
  let all = 0;
  let week = 0;
  for (const [k, t] of totals) {
    if (pred(k)) {
      all += t.all;
      week += t.week;
    }
  }
  return { all, week };
};
const fmtRate = (k, n) => {
  if (!n) return `${k} / ${n} (—)`;
  const pct = Number(((k / n) * 100).toFixed(1));
  return `${k} / ${n} (${pct}%)`;
};
const fmtPair = (num, den) => `${fmtRate(num.all, den.all)}  |  ${fmtRate(num.week, den.week)} wk`;
const fmtCount = (t) => `${t.all}  |  ${t.week} wk`;

const homePage = pages.get("home") ?? emptyPage();
const agentPage = pages.get("agent") ?? emptyPage();
const homeLandings = { all: homePage.landingsAll, week: homePage.landingsWeek };
const agentLandings = { all: agentPage.landingsAll, week: agentPage.landingsWeek };
const askFocusHome = totalOf("ask_focus:home");
const askTypeHome = totalOf("ask_type:home");
const homeAskEntries = sumMatching(
  (k) => k === "agent_entry:question" || k === "agent_entry:fit" || k.startsWith("agent_entry:suggestion-"),
);
const navEntries = totalOf("agent_entry:nav");
const emptySubmits = totalOf("ask_submit_empty:home");
const answerViews = sumMatching((k) => k === "answer_view" || k.startsWith("answer_view:"));
const answerExpands = sumMatching((k) => k === "answer_expand" || k.startsWith("answer_expand:"));
const followupChip = totalOf("followup:chip");
const followupTyped = totalOf("followup:typed");

console.log("\nAsk funnel (all time / last 7 days)");
console.log(`  ${"Home focus rate".padEnd(24)} ${fmtPair(askFocusHome, homeLandings)}`);
console.log(`  ${"Home type rate".padEnd(24)} ${fmtPair(askTypeHome, askFocusHome)}`);
console.log(`  ${"Home ask-card entry".padEnd(24)} ${fmtPair(homeAskEntries, homeLandings)}`);
console.log(`  ${"Nav entry count".padEnd(24)} ${fmtCount(navEntries)}`);
console.log(`  ${"Empty submits".padEnd(24)} ${fmtCount(emptySubmits)}`);
console.log(`  ${"/agent answer-view".padEnd(24)} ${fmtPair(answerViews, agentLandings)}`);
console.log(`  ${"Answer expand rate".padEnd(24)} ${fmtPair(answerExpands, answerViews)}`);
console.log(`  ${"Follow-ups (chip)".padEnd(24)} ${fmtCount(followupChip)}`);
console.log(`  ${"Follow-ups (typed)".padEnd(24)} ${fmtCount(followupTyped)}`);

const listPrefix = (prefix, emptyLabel) => {
  const rows = [];
  for (const [k, t] of totals) {
    if (k.startsWith(prefix)) rows.push([k.slice(prefix.length) || emptyLabel, t]);
  }
  return rows.sort((a, b) => b[1].all - a[1].all || a[0].localeCompare(b[0]));
};

const visitSources = listPrefix("visit:", "(untagged)");
const bareVisits = totals.get("visit");
if (bareVisits) visitSources.push(["(untagged)", bareVisits]);
visitSources.sort((a, b) => b[1].all - a[1].all || a[0].localeCompare(b[0]));

console.log("\nTraffic sources (all time / last 7 days)");
if (!visitSources.length) console.log("  none");
for (const [srcName, t] of visitSources) {
  const st = sourceStay.get(srcName);
  const staySuffix = st && st.nAll > 0
    ? `  timed: ${st.nAll}  avg: ${fmtDur(st.secAll / st.nAll)} (${st.nWeek ? fmtDur(st.secWeek / st.nWeek) : "—"} wk)`
    : "";
  console.log(`  ${srcName.padEnd(24)} ${fmtCount(t)}${staySuffix}`);
}

const dayRows = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
console.log("\nDaily breakdown (last 14 active days, UTC)");
if (!dayRows.length) {
  console.log("  none");
} else {
  for (const [day, d] of dayRows) {
    const avg = d.stayN ? fmtDur(d.staySec / d.stayN) : "—";
    const tot = d.staySec ? fmtDur(d.staySec) : "—";
    const extras = [];
    if (d.bookings) extras.push(`bookings: ${d.bookings}`);
    if (d.emails) extras.push(`emails: ${d.emails}`);
    if (d.resumes) extras.push(`resumes: ${d.resumes}`);
    const extraStr = extras.length ? `  ${extras.join("  ")}` : "";
    console.log(
      `  ${day}  visits: ${String(d.visits).padStart(3)}  home: ${String(d.home).padStart(3)}  agent: ${String(d.agent).padStart(3)}  timed: ${String(d.stayN).padStart(3)}  avg: ${avg.padStart(6)}  total: ${tot.padStart(7)}${extraStr}`,
    );
  }
}

const bookingTotal = totalOf("contact:booking");
const bookingBySrc = listPrefix("booking_src:", "(unknown)");
const bookingBySpot = listPrefix("booking_spot:", "(unknown)");
const contactBySrc = listPrefix("contact_src:", "(unknown)");
const bookingDays = [...byDay.entries()]
  .filter(([, d]) => d.bookings > 0)
  .sort((a, b) => b[0].localeCompare(a[0]));
const recentBookings = logEntries
  .filter((e) => e && e.kind === "booking")
  .sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || "")))
  .slice(0, 25);

console.log("\nBooking & call origins (all time / last 7 days)");
console.log(`  ${"Total booking clicks".padEnd(24)} ${fmtCount(bookingTotal)}`);
if (bookingDays.length) {
  console.log("  By day (UTC):");
  for (const [day, d] of bookingDays) console.log(`    ${day.padEnd(22)} ${d.bookings}`);
}
if (bookingBySrc.length) {
  console.log("  By traffic source:");
  for (const [s, t] of bookingBySrc) console.log(`    ${s.padEnd(22)} ${fmtCount(t)}`);
}
if (bookingBySpot.length) {
  console.log("  By placement:");
  for (const [s, t] of bookingBySpot) console.log(`    ${s.padEnd(22)} ${fmtCount(t)}`);
}
if (recentBookings.length) {
  console.log("  Recent booking clicks (UTC):");
  for (const b of recentBookings) {
    console.log(`    ${fmtTs(b.ts)}   ${String(b.src || "direct").padEnd(16)} ${b.spot || "(unknown)"}`);
  }
}
if (contactBySrc.length) {
  console.log("  Email clicks by source:");
  for (const [s, t] of contactBySrc) console.log(`    ${s.padEnd(22)} ${fmtCount(t)}`);
}

const stayLogs = logEntries.filter((e) => e && e.kind === "stay" && Number(e.seconds) > 0);
const stayVisits = [];
const bySid = new Map();
for (const e of stayLogs) {
  const sid = typeof e.sid === "string" && e.sid ? e.sid : null;
  const ts = String(e.ts || "");
  const page = String(e.page || "home");
  const sec = Number(e.seconds) || 0;
  const src = String(e.src || "direct");
  if (!sid) {
    stayVisits.push({ ts, lastTs: ts, src, totalSec: sec, pages: new Map([[page, sec]]) });
    continue;
  }
  let v = bySid.get(sid);
  if (!v) {
    v = { ts, lastTs: ts, src, totalSec: 0, pages: new Map() };
    bySid.set(sid, v);
    stayVisits.push(v);
  }
  if (ts && (!v.ts || ts < v.ts)) v.ts = ts;
  if (ts && (!v.lastTs || ts > v.lastTs)) v.lastTs = ts;
  if (v.src === "direct" && src !== "direct") v.src = src;
  v.totalSec += sec;
  v.pages.set(page, (v.pages.get(page) ?? 0) + sec);
}
stayVisits.sort((a, b) => b.lastTs.localeCompare(a.lastTs));

console.log("\nRecent timed visits (UTC)");
if (!stayVisits.length) {
  console.log("  none yet (recorded after deploy)");
} else {
  for (const v of stayVisits.slice(0, 25)) {
    const pageStr = [...v.pages.entries()].map(([p, s]) => `${p} ${fmtDur(s)}`).join(", ");
    console.log(`  ${fmtTs(v.lastTs)}   ${v.src.padEnd(14)} ${fmtDur(v.totalSec).padStart(7)}   (${pageStr})`);
  }
}

// What visitors typed: combine asked, miss, weak
const typedGroups = new Map();
for (const e of entries) {
  if (!e || typeof e.q !== "string") continue;
  if (e.verdict !== "asked" && e.verdict !== "miss" && e.verdict !== "weak") continue;
  const key = e.q.toLowerCase().trim();
  if (!key) continue;
  const g = typedGroups.get(key) ?? { q: e.q.trim(), n: 0, outcomes: new Map(), last: "" };
  g.n++;
  const tag = e.verdict === "miss" ? "MISS" : e.verdict === "weak" ? `weak:${e.answer || "?"}` : e.answer || "answered";
  g.outcomes.set(tag, (g.outcomes.get(tag) ?? 0) + 1);
  if (e.day && e.day > g.last) g.last = e.day;
  typedGroups.set(key, g);
}
const typedTotal = [...typedGroups.values()].reduce((a, g) => a + g.n, 0);
console.log(`\nWhat visitors typed (${typedTotal} total, ${typedGroups.size} distinct)`);
if (!typedGroups.size) {
  console.log("  none");
} else {
  const sorted = [...typedGroups.values()].sort((a, b) => b.last.localeCompare(a.last) || b.n - a.n).slice(0, 60);
  for (const g of sorted) {
    const tags = [...g.outcomes].map(([tag, n]) => (n > 1 ? `${tag} x${n}` : tag)).join(", ");
    console.log(`  ${String(g.n).padStart(3)}  ${g.q}   [${tags}]${g.last ? `   (last ${g.last})` : ""}`);
  }
}

function table(verdict, title) {
  const groups = new Map();
  for (const e of entries.filter((x) => x.verdict === verdict)) {
    const key = String(e.q).toLowerCase().trim();
    const g = groups.get(key) ?? { n: 0, answers: new Map(), last: "" };
    g.n++;
    if (e.answer) g.answers.set(e.answer, (g.answers.get(e.answer) ?? 0) + 1);
    if (e.day > g.last) g.last = e.day;
    groups.set(key, g);
  }
  console.log(`\n${title} (${[...groups.values()].reduce((a, g) => a + g.n, 0)} total, ${groups.size} distinct)`);
  if (!groups.size) return console.log("  none");
  for (const [q, g] of [...groups].sort((a, b) => b[1].n - a[1].n || b[1].last.localeCompare(a[1].last)).slice(0, 40)) {
    const ids = [...g.answers].map(([id, n]) => (n > 1 ? `${id} x${n}` : id)).join(", ");
    console.log(`  ${String(g.n).padStart(3)}  ${q}${ids ? `   [${ids}]` : ""}   (last ${g.last})`);
  }
}

console.log(`\n${entries.length} entries in agent:feedback`);
table("miss", "Questions with no answer");
table("weak", "Answered with a weak or ambiguous match (may not be what they asked)");
table("nosuggest", "Typed with no search suggestion (candidates for keywords in chats.ts)");
table("no", 'Answers voted "no"');
const yes = entries.filter((e) => e.verdict === "yes").length;
console.log(`\n"yes" votes: ${yes}`);

// Daily counters from api/feedback.ts: answers opened, résumé downloads, email clicks, visits, fit checks.
console.log("\nEvents (all time / last 7 days)");
if (!totals.size) console.log("  none");
for (const [k, t] of [...totals].sort((a, b) => a[0].localeCompare(b[0]))) console.log(`  ${k.padEnd(48)} ${String(t.all).padStart(5)} ${String(t.week).padStart(5)}`);
