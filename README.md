# Akram Ben Ghanem — Hiring Site & Zero-Hallucination `/agent`

**Live at [akrambgh.com](https://akrambgh.com).**

A minimal personal hiring site and Q&A workspace built from one TypeScript source of truth (`src/data.ts` and `src/agent/workspace.ts`), prerendered into five role-focused résumé pages (`/`, `/backend`, `/ai`, `/video`, `/fde`), `/llms.txt`, and an interactive `/agent` Q&A and job-fit page.

## How it works

- **One record, five views:** Each route emphasizes a different lens on the exact same underlying record (`src/data.ts`, `src/versions.ts`) and links to a matching one-page PDF in `public/cv/`.
- **Zero-hallucination `/agent` engine:** Every answer (`src/agent/chats.ts`) and quoted record line (`src/agent/workspace.ts`) is prepared ahead of time, grounded in the workspace files, and reviewed and verified by Akram. When `TYPESAFE_API_KEY` is configured, `api/route.ts` uses a small classification model (Jev) only to pick *which* prepared answer or record line matches a question—nothing is generated live, and uncovered questions return **Not on record**. Without an API key (or offline), it falls back to the deterministic local matcher (`src/agent/match.ts`).
- **Job-posting fit check:** Evaluates pasted job descriptions locally against ~60 structured skills (`src/agent/fit.ts`), with an optional line-by-line deeper check via `api/fit.ts`.
- **Built with coding agents under human direction:** Designed, directed, fact-checked, and eval-gated by Akram using React 19, Vite, TypeScript, and Vercel serverless functions.

## Quick start

```bash
npm install
npm run dev      # local Vite server + /api/* middleware
npm run build    # typecheck, client + SSR builds, static prerender + /llms.txt
npm test         # regressions, offline routing evals (n=299, n=186), strict fact check
npm run insights # inspect anonymous visitor questions, page landings & dwell time (Redis)
```

Deploys are automatic: pushing to `main` triggers a production deployment on Vercel. Other branches get preview deployments.

## Optional environment variables

- `TYPESAFE_API_KEY`: enables Jev routing (`api/route.ts`) and the deeper fit check (`api/fit.ts`). Without it, `/agent` falls back cleanly to the local matcher.
- `KV_REST_API_URL` & `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`): enables anonymous feedback votes, page metrics, and unanswered-question logging (`api/feedback.ts`). Email addresses and phone numbers are masked before logging, and pasted job descriptions are never stored.

## License

[MIT](LICENSE)
