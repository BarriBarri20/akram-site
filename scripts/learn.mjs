// Owner script: turns real visitor feedback from the /agent chat into PROPOSALS you approve.
// It never changes anything without --apply. Feedback entries {q, verdict, answer, day} come from
// the Upstash list that api/feedback.ts fills (same env as scripts/misses.mjs: KV_REST_API_URL /
// KV_REST_API_TOKEN or UPSTASH_REDIS_REST_*, from the environment or .env.local; never printed).
//
// Proposals:
//   asks      "yes" or "chose" votes on a prepared answer id: the visitor's wording becomes a new
//             example phrasing for that answer (src/agent/asks.ts). Skipped: masked questions
//             ([email]/[number]), under 3 or over 200 chars, phrasings already in ASKS[id], and
//             questions the matcher already routes there (nearlyAsked(q) === id). Counted, grouped by id.
//   tests     the same phrasings as rows {"q", "expect": [id], "source": "visitor"} for
//             tests/learned-questions.json.
//   notCovered "no" votes by answer id: what that answer did NOT satisfy. For you to read; you may
//             write a line on what the answer doesn't cover. Ignored by --apply.
//
// Commands:
//   node scripts/learn.mjs                        readable report from the store
//   node scripts/learn.mjs --from entries.json    report from a JSON array of entries instead
//   node scripts/learn.mjs --write [path]         also write proposals (default tests/out/learn-proposals.json)
//   node scripts/learn.mjs --apply <path>         apply the (edited) proposals file: append asks to
//                                                 src/agent/asks.ts and tests to tests/learned-questions.json
// Flow: --write, edit the file (delete what you don't approve), then --apply it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const ASKS_FILE = `${ROOT}/src/agent/asks.ts`;
const LEARNED = `${ROOT}/tests/learned-questions.json`;
const DEFAULT_OUT = `${ROOT}/tests/out/learn-proposals.json`;
const NOTE = "New phrasings go at the end of each list, so the Jev request (which sends the first 6 per answer) and its cached replies are unchanged; the local matcher uses them at once.";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  return v && !v.startsWith("--") ? v : true;
};
const applyPath = opt("--apply");
const fromPath = opt("--from");
const writeOpt = opt("--write");

if (applyPath !== undefined) {
  if (applyPath === true) {
    console.error("--apply needs a path to the proposals file.");
    process.exit(1);
  }
  apply(applyPath);
  process.exit(0);
}

// ---- entries -------------------------------------------------------------------------------
let entries;
if (fromPath !== undefined) {
  if (fromPath === true) {
    console.error("--from needs a path to a JSON array of entries.");
    process.exit(1);
  }
  entries = JSON.parse(readFileSync(fromPath, "utf8"));
  if (!Array.isArray(entries)) {
    console.error("The --from file must hold a JSON array.");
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
    console.log("No store configured. Put these in .env.local (or the environment):\n  KV_REST_API_URL=...\n  KV_REST_API_TOKEN=...\n(or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN, from the Upstash database's REST API section.)\nOr pass --from <file.json> with an exported array of entries.");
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
}

// ---- proposals -----------------------------------------------------------------------------
const require = createRequire(`${ROOT}/`);
const { createServer } = await import(require.resolve("vite"));
const server = await createServer({ root: ROOT, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
let asks = {}, tests = [], notCovered = {}, titles = {}, counts = {};
let skipped = { masked: 0, length: 0, known: 0, matched: 0, unknownId: 0 };
try {
  const chats = await server.ssrLoadModule("/src/agent/chats.ts");
  const askMod = await server.ssrLoadModule("/src/agent/asks.ts");
  const ASKS = askMod.ASKS;
  const seen = new Set();
  const noSeen = new Set();
  for (const e of entries) {
    if (!e || typeof e.q !== "string" || typeof e.answer !== "string") continue;
    const q = e.q.trim();
    const id = e.answer;
    const chat = chats.chatById(id);
    if (e.verdict === "no") {
      if (!chat || !q) continue;
      titles[id] = chat.title;
      const key = `${id}\u0000${q.toLowerCase()}`;
      counts[key] = (counts[key] ?? 0) + 1;
      if (noSeen.has(key)) continue;
      noSeen.add(key);
      (notCovered[id] ??= []).push(q);
      continue;
    }
    if (e.verdict !== "yes" && e.verdict !== "chose") continue;
    if (!chat) {
      skipped.unknownId++;
      continue;
    }
    titles[id] = chat.title;
    // Masked by api/feedback.ts, or (an older or exported entry) not masked yet: never proposed.
    if (q.includes("[email]") || q.includes("[number]") || /[^\s@]+@[^\s@]+\.[^\s@]+|\+?\d[\d\s().-]{6,}\d/.test(q)) { skipped.masked++; continue; }
    if (q.length < 3 || q.length > 200) { skipped.length++; continue; }
    const low = q.toLowerCase();
    if ((ASKS[id] ?? []).some((a) => a.toLowerCase() === low)) { skipped.known++; continue; }
    if (chats.nearlyAsked(q) === id) { skipped.matched++; continue; }
    const key = `${id}\u0000${low}`;
    counts[key] = (counts[key] ?? 0) + 1;
    if (seen.has(key)) continue;
    seen.add(key);
    (asks[id] ??= []).push(q);
  }
  for (const id of Object.keys(asks)) asks[id].sort((a, b) => counts[`${id}\u0000${b.toLowerCase()}`] - counts[`${id}\u0000${a.toLowerCase()}`]);
  for (const id of Object.keys(asks)) for (const q of asks[id]) tests.push({ q, expect: [id], source: "visitor" });
} finally {
  await server.close();
}

// ---- report --------------------------------------------------------------------------------
const n = (id, q) => counts[`${id}\u0000${q.toLowerCase()}`] ?? 1;
const nAsks = tests.length;
const nNo = Object.values(notCovered).reduce((a, l) => a + l.length, 0);
console.log(`${entries.length} entries read`);
console.log(`Proposed new phrasings: ${nAsks} across ${Object.keys(asks).length} answers`);
console.log(`Skipped: ${skipped.masked} masked, ${skipped.length} bad length, ${skipped.known} already in asks.ts, ${skipped.matched} already matched, ${skipped.unknownId} unknown answer id (record lines)`);
console.log(`"no" votes with an answer: ${nNo} distinct across ${Object.keys(notCovered).length} answers`);
for (const [id, list] of Object.entries(asks)) {
  console.log(`\n${id}  (${titles[id]})`);
  for (const q of list) console.log(`  + ${String(n(id, q)).padStart(2)}x  ${q}`);
}
console.log('\nAnswers voted "no" (what they did not satisfy)');
if (!nNo) console.log("  none");
for (const [id, list] of Object.entries(notCovered)) {
  console.log(`  ${id}  (${titles[id]})`);
  for (const q of list) console.log(`    - ${String(n(id, q)).padStart(2)}x  ${q}`);
}

if (writeOpt !== undefined) {
  const path = writeOpt === true ? DEFAULT_OUT : writeOpt;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ asks, tests, notCovered }, null, 2) + "\n");
  console.log(`\nWrote ${path}`);
  console.log(`Edit this file: delete what you don't approve, then run node scripts/learn.mjs --apply ${path}`);
}

// ---- apply ---------------------------------------------------------------------------------
function apply(path) {
  const p = JSON.parse(readFileSync(path, "utf8"));
  let src = readFileSync(ASKS_FILE, "utf8");
  const added = [];
  for (const [id, list] of Object.entries(p.asks ?? {})) {
    if (!Array.isArray(list) || !list.length) continue;
    const open = new RegExp(`^  ${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: \\[\\n`, "m").exec(src);
    if (!open) {
      console.error(`No array for "${id}" in src/agent/asks.ts; nothing written.`);
      process.exit(1);
    }
    const bodyStart = open.index + open[0].length;
    const close = src.indexOf("\n  ],", bodyStart - 1);
    if (close < 0) {
      console.error(`Could not find the end of the "${id}" array in src/agent/asks.ts; nothing written.`);
      process.exit(1);
    }
    const body = src.slice(bodyStart, close + 1);
    const have = new Set([...body.matchAll(/^\s*("(?:[^"\\]|\\.)*"),?\s*$/gm)].map((m) => JSON.parse(m[1]).toLowerCase()));
    const lines = [];
    for (const q of list) {
      if (typeof q !== "string" || !q.trim() || have.has(q.toLowerCase())) continue;
      have.add(q.toLowerCase());
      lines.push(`    ${JSON.stringify(q)},\n`);
      added.push(`${id}: ${q}`);
    }
    src = src.slice(0, close + 1) + lines.join("") + src.slice(close + 1);
  }
  if (added.length) writeFileSync(ASKS_FILE, src);

  const rows = Array.isArray(p.tests) ? p.tests : [];
  const learned = existsSync(LEARNED) ? JSON.parse(readFileSync(LEARNED, "utf8")) : [];
  const haveQ = new Set(learned.map((r) => String(r.q).toLowerCase()));
  const addedRows = [];
  for (const r of rows) {
    if (!r || typeof r.q !== "string" || haveQ.has(r.q.toLowerCase())) continue;
    haveQ.add(r.q.toLowerCase());
    learned.push(r);
    addedRows.push(r);
  }
  if (addedRows.length || !existsSync(LEARNED)) writeFileSync(LEARNED, JSON.stringify(learned, null, 2) + "\n");

  console.log(`asks.ts: ${added.length} phrasing(s) appended`);
  for (const a of added) console.log(`  + ${a}`);
  console.log(`tests/learned-questions.json: ${addedRows.length} row(s) added (${learned.length} total)`);
  for (const r of addedRows) console.log(`  + ${r.q} -> ${(r.expect ?? []).join(", ")}`);
  console.log(`\n${NOTE}`);
}
