import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// The version pages, llms.txt, sitemap.xml and robots.txt are all written by
// scripts/prerender.mjs after the two builds (client + SSR); see package.json's build.

/** Makes `vite preview` serve /backend like Vercel's cleanUrls does: from backend.html. */
function previewCleanUrls(): Plugin {
  let outDir = "dist";
  return {
    name: "preview-clean-urls",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (!req.url) return next();
        const [path, query] = req.url.split("?", 2);
        const clean = path.replace(/\/+$/, "");
        if (clean && !clean.includes(".") && existsSync(resolve(outDir, `.${clean}.html`))) {
          req.url = `${clean}.html${query ? `?${query}` : ""}`;
        }
        next();
      });
    },
  };
}

/** Serves api/route.ts and api/feedback.ts in `npm run dev` the way Vercel does in production, with
 * keys read from .env.local (never bundled: none has a VITE_ prefix, and none is ever printed).
 * Without TYPESAFE_API_KEY the route answers 503 and the page uses its local matcher; without the
 * KV/UPSTASH variables feedback answers 204 and stores nothing. */
function devApi(): Plugin {
  return {
    name: "dev-api",
    apply: "serve",
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, ["TYPESAFE_", "KV_", "UPSTASH_"]);
      for (const [k, v] of Object.entries(env)) {
        // Assigning undefined to process.env would store the string "undefined".
        if (v && !process.env[k]) process.env[k] = v;
      }
      for (const name of ["route", "feedback", "fit"]) {
        server.middlewares.use(`/api/${name}`, async (req, res) => {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk as Buffer);
          const { POST } = (await server.ssrLoadModule(`/api/${name}.ts`)) as { POST: (r: Request) => Promise<Response> };
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
          const out = await POST(new Request(`http://localhost/api/${name}`, { method: req.method, headers, body: req.method === "POST" ? Buffer.concat(chunks) : undefined }));
          res.statusCode = out.status;
          out.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await out.text());
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), previewCleanUrls(), devApi()],
  // scripts/prerender.mjs reads it to preload the chat's chunk and stylesheet in agent.html.
  build: { manifest: true },
});

