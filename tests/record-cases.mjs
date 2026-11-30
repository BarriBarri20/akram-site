// Lists every question of the matcher sets where a record line shows (quoted on its own, or on top
// of a prepared answer), for judging by reading: tests/out/record-cases.json. JEV=1, cached.
import { readFileSync, writeFileSync } from "node:fs";
import { loadRouter } from "./route.mjs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { route, close, server, chats } = await loadRouter(root);
const rec = await server.ssrLoadModule("/src/agent/record.ts");
const out = [];
for (const file of ["./eval-questions.json", "./eval2-questions.json"])
  for (const { q, expect } of JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"))) {
    const r = await route(q);
    const line = r.kind === "line" ? r.id : r.line;
    if (!line) continue;
    const chat = r.kind === "chat" ? chats.find((c) => c.id === r.id) : null;
    out.push({ q, shown: chat ? "prepared answer + line on top" : "line on its own", prepared: chat ? { id: chat.id, question: chat.title, answer: chat.tldr } : null, line: rec.lineById(line).text, expected_before: expect });
  }
writeFileSync(new URL("./out/record-cases.json", import.meta.url), JSON.stringify(out, null, 1));
console.log(out.length, "cases;", out.filter((c) => !c.prepared).length, "quoted on their own");
await close();
