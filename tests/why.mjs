// Shows how a question is tokenised and scored. Usage: node why.mjs <root> "question" ...
import { createRequire } from "node:module";
const require = createRequire(new URL("../", import.meta.url));
const { createServer } = await import(require.resolve("vite"));
const root = process.argv[2];
const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
const m = await server.ssrLoadModule("/src/agent/match.ts");
const c = await server.ssrLoadModule("/src/agent/chats.ts");
const a = await server.ssrLoadModule("/src/agent/asks.ts");
const docs = c.chats.map((x) => ({ id: x.id, title: x.title, asks: a.ASKS[x.id] ?? [], keywords: x.keywords, body: `${x.tldr}\n${x.answer}` }));
for (const q of process.argv.slice(3)) {
  console.log(`\n${q}  →  [${m.tokens(q).join(" ")}]`);
  for (const r of m.rank(q, docs).slice(0, 3)) console.log(`   ${r.id.padEnd(11)} score ${r.score.toFixed(2)}  example ${r.example.toFixed(2)}  coverage ${r.coverage.toFixed(2)}`);
}
await server.close();
