// Writes the record lines and the prepared answers (titles + one-liners) to JSON, for whoever
// writes test questions without reading the code: tests/out/record-lines.json, tests/out/prepared.json.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const { createServer } = await import(createRequire(`${root}/`).resolve("vite"));
const server = await createServer({ root, configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
const rec = await server.ssrLoadModule("/src/agent/record.ts");
const { chats } = await server.ssrLoadModule("/src/agent/chats.ts");
writeFileSync(new URL("./out/record-lines.json", import.meta.url), JSON.stringify(rec.lines.map(({ id, section, text }) => ({ id, section, text })), null, 1));
writeFileSync(new URL("./out/prepared.json", import.meta.url), JSON.stringify(chats.map((c) => ({ id: c.id, question: c.title, answer: c.tldr })), null, 1));
console.log(rec.lines.length, "lines;", chats.length, "prepared answers");
await server.close();
