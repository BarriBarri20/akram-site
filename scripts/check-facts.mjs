// Lists every number the site's text states that Akram's record (the workspace files) does not contain.
// Usage: node scripts/check-facts.mjs [--strict]   (exit 1 only with --strict and findings)
// Rules: numeric tokens (comma-separated figures, decimals, multipliers, percentages) are normalised (commas stripped, lowercase, no trailing +).
// A number is on record if its normalised form is a whole token in the normalised record text.
// Skipped: years 1990-2035, lone digits 0-9, URLs, emails, phone numbers, version strings, UTC+N.
import { createRequire } from "node:module";
const root = new URL("..", import.meta.url).pathname;
const require = createRequire(root);
const { createServer } = await import(require.resolve("vite"));
const strict = process.argv.includes("--strict");

const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
let total = 0;
try {
  const ws = await server.ssrLoadModule("/src/agent/workspace.ts");
  const sources = {
    "data.ts": await server.ssrLoadModule("/src/data.ts"),
    "versions.ts": await server.ssrLoadModule("/src/versions.ts"),
    "chats.ts": null,
    "modes.ts": null,
  };
  const chatsMod = await server.ssrLoadModule("/src/agent/chats.ts");
  const modesMod = await server.ssrLoadModule("/src/agent/modes.ts");

  const NUM = /(?<![\w.])\d[\d,]*(?:\.\d+)?(?:\s?(?:%|x|×|[kKmMbB](?![a-zA-Z])))?\+?/g;
  const strip = (s) =>
    s
      .replace(/https?:\/\/\S+|www\.\S+/g, " ")
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, " ")
      .replace(/\+?\d{2,3}[ -]\d{2}[ -]\d{3}[ -]\d{3}/g, " ")
      .replace(/\b[\w-]*\d+\.\d+\.\d+\S*/g, " ")
      .replace(/UTC\s?[+-]\d+(:\d+)?/g, " ")
      .replace(/\[\[[^\]]*\]\]/g, " ");
  const norm = (t) => t.replace(/,/g, "").replace(/\s/g, "").toLowerCase().replace("×", "x").replace(/\+$/, "");
  const tokens = (text) => {
    const out = [];
    const clean = strip(text);
    for (const m of clean.matchAll(NUM)) {
      const n = norm(m[0]);
      const base = parseFloat(n);
      if (/^\d$/.test(n)) continue;
      if (/^\d{4}$/.test(n) && base >= 1990 && base <= 2035) continue;
      const i = m.index;
      out.push({ n, ctx: clean.slice(Math.max(0, i - 30), i + m[0].length + 30).replace(/\s+/g, " ").trim() });
    }
    return out;
  };

  // The record: every workspace file body, tokenised the same way.
  const record = new Set(ws.files.flatMap((f) => (f.body ? tokens(f.body).map((t) => t.n) : [])));
  // Bare numbers also count when the record writes them with a unit ("92.5 s" -> 92.5), and vice versa.
  const bare = (n) => n.replace(/(%|x|[kmb])$/, "");
  for (const n of [...record]) record.add(bare(n));
  const onRecord = (n) => record.has(n) || (/(%|x|[kmb])$/.test(n) ? false : record.has(n));

  const strings = (v, path, out) => {
    if (typeof v === "string") out.push([path, v]);
    else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) strings(x, path ? `${path}.${k}` : k, out);
    return out;
  };
  const groups = [];
  for (const [file, mod] of Object.entries(sources)) {
    if (!mod) continue;
    for (const [k, v] of Object.entries(mod)) if (typeof v !== "function" && !["SITE"].includes(k)) groups.push([`${file} ${k}`, strings(v, "", [])]);
  }
  for (const c of chatsMod.chats) groups.push([`chats.ts chat:${c.id}`, [["tldr", c.tldr ?? ""], ["answer", c.answer ?? ""]]]);
  groups.push(["modes.ts MODES", strings(modesMod.MODES, "", [])]);

  for (const [src, items] of groups) {
    const lines = [];
    const seen = new Set();
    for (const [path, text] of items) {
      if (typeof text !== "string") continue;
      for (const t of tokens(text)) {
        if (onRecord(t.n)) continue;
        const key = `${path}|${t.n}`;
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push(`  ${t.n.padEnd(8)} ${path ? path + ": " : ""}...${t.ctx}...`);
      }
    }
    if (lines.length) {
      console.log(src);
      lines.forEach((l) => console.log(l));
      total += lines.length;
    }
  }
  console.log(`\n${total} number(s) on the page but not on record.`);
} finally {
  await server.close();
}
process.exit(strict && total ? 1 : 0);
