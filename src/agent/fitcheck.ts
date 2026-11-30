// The deeper fit check, engine side (run by api/fit.ts, and by tests/fit-eval.mjs through a cache).
// Built the way TypeSafe's cookbook classifies RAG passages (docs.typesafe.ai/cookbooks/
// classifying_rag_passages): small yes/no and choice questions, one request per item, the pair to
// judge in `state`, and every decision made here in code with measured thresholds.
//   1. Each line of the posting: is it a must-have, a nice-to-have, or not a requirement (company,
//      values, duties, benefits)? And what kind: hard skill, soft skill, level, degree, domain, language?
//   2. Each requirement against each of its closest record lines: is the line about the same thing
//      (relevant → close), and does it show he meets it (evidence → shown)?
// Skills the curated list in fit.ts knows are judged by that list, which is exact. Nothing is
// generated: every verdict cites record lines or says "not on record".
import { analyze, type VersionId } from "./fit.ts";
import { JEV_MODEL } from "./jev.ts";
import { searchRecord, type RecordLine, type Shown } from "./record.ts";
import { NICE, type Category, type Checked, type DeepFit, type Requirement } from "./requirements.ts";
import { VERSION_IDS, versions } from "../versions.ts";

/** Tuned on tests/fit-postings.json (written for the test), checked on tests/fit-real.json (real
 * postings) with tests/fit-eval.mjs. */
export const FIT_TUNING = { shown: 0.7, close: 0.7, pairs: 4 };

const ABOUT = "A recruiter pasted a job posting on the hiring website of Akram Ben Ghanem, a software engineer.";
const CATEGORIES: Category[] = ["hard", "soft", "level", "degree", "domain", "language"];

/** Step 1, one request per line of the posting. */
export function lineKindRequest(req: Requirement) {
  return {
    model: JEV_MODEL,
    state: { posting_line: req.text, heading: req.heading || null },
    questions: {
      kind: {
        type: "choice",
        instructions: `${ABOUT} What is this line of the posting?`,
        criteria: {
          must: "A qualification the candidate is asked to have: a skill, tool, kind of experience, years or level, degree, language, or a trait stated as a requirement. A description of the work that names the tools or stack it is done with counts too.",
          nice: "A qualification marked as optional: preferred, a bonus, a plus, nice to have, ideally.",
          other:
            "Not a qualification: the company, its mission or values, culture slogans, what the job involves day to day without naming a skill or tool, the team, benefits, salary, location or the hiring process.",
        },
      },
      category: {
        type: "choice",
        instructions: `${ABOUT} If this line asks for a qualification, what kind is it?`,
        criteria: {
          hard: "A technical skill, tool, language, framework or kind of system built.",
          soft: "A trait or way of working: communication, ownership, product sense, curiosity, teamwork.",
          level: "Years of experience or seniority.",
          degree: "A degree or certification.",
          domain: "Experience in an industry, product type or problem domain.",
          language: "A spoken language.",
        },
      },
    },
  };
}

/** Step 2, one request per (requirement, record line) pair. */
export function pairRequest(req: Requirement, line: RecordLine) {
  return {
    model: JEV_MODEL,
    state: { requirement: req.text, record_line: { from: line.section, text: line.text } },
    questions: {
      is_relevant: {
        type: "noul",
        instructions: "Is this line from the candidate's record about the same subject as the job requirement (the same or a neighbouring skill, tool, kind of work or domain)?",
      },
      shows_requirement: {
        type: "noul",
        instructions: "Does this line from the candidate's record state evidence that he meets the requirement as asked (the same skill, tool, kind of experience or qualification, at the level asked)?",
      },
    },
  };
}

type Answers = Record<string, { noul?: number; probabilities?: Record<string, number> }>;
const top = (p: Record<string, number> | undefined) => Object.entries(p ?? {}).sort((x, y) => y[1] - x[1])[0]?.[0];
const RANK = { none: 0, close: 1, shown: 2 } as const;

/** What the curated skill list says about a line, when it names skills it knows. Years alone
 * ("3+ years of backend development in Go") only cap the verdict: the rest of the line still has
 * to be shown, so `jev` decides it. */
function curated(text: string, jev: Checked["verdict"]): Checked["verdict"] | null {
  const fit = analyze(text);
  const years = fit.seniority.find((h) => /^y\d/.test(h.id));
  // "10+ years" is beyond the record, not close to it.
  if (years && Number(years.id.slice(1)) >= 8) return "none";
  const skills = [...fit.strong, ...fit.adjacent, ...fit.none];
  const fromYears: Checked["verdict"] | null = years ? (years.level === "strong" ? "shown" : "close") : null;
  if (!skills.length) return fromYears && (RANK[jev] < RANK[fromYears] ? jev : fromYears);
  const hits = [...fit.seniority, ...skills];
  if (hits.every((h) => h.level === "strong")) return "shown";
  if (hits.some((h) => h.level !== "none")) return "close";
  return "none";
}

/** Step 1's answer: the line's kind and category. */
export function decideKind(req: Requirement, res: { answers: Answers }): Pick<Checked, "kind" | "category"> {
  let kind = (top(res.answers.kind?.probabilities) ?? "other") as Checked["kind"];
  if (!["must", "nice", "other"].includes(kind)) kind = "other";
  if (kind === "must" && (NICE.test(req.heading) || NICE.test(req.text))) kind = "nice";
  const c = top(res.answers.category?.probabilities) as Category | undefined;
  return { kind, category: c && CATEGORIES.includes(c) ? c : "hard" };
}

/** Step 2's answers for one requirement: the verdict and the record lines behind it. */
export function decideVerdict(req: Requirement, pairs: { line: RecordLine; res: { answers: Answers } }[], t = FIT_TUNING): Pick<Checked, "verdict" | "lines"> {
  const scored = pairs
    .map(({ line, res }) => ({ id: line.id, shows: res.answers.shows_requirement?.noul ?? 0, relevant: res.answers.is_relevant?.noul ?? 0 }))
    .sort((x, y) => y.shows - x.shows || y.relevant - x.relevant);
  const showing: Shown[] = scored.filter((s) => s.shows >= t.shown).slice(0, 2).map(({ id }) => ({ id }));
  const near = scored.filter((s) => s.relevant >= t.close).sort((x, y) => y.relevant - x.relevant);
  const jev: Checked["verdict"] = showing.length ? "shown" : near.length ? "close" : "none";
  const verdict = curated(req.text, jev) ?? jev;
  const lines = verdict === "shown" ? (showing.length ? showing : near.slice(0, 1).map(({ id }) => ({ id }))) : verdict === "close" ? near.slice(0, 1).map(({ id }) => ({ id })) : [];
  return { verdict, lines };
}

/** Which résumé fits the posting: one choice over the five versions. */
export function resumeRequest(lines: Requirement[]) {
  return {
    model: JEV_MODEL,
    state: { posting_lines: lines.map((l) => l.text) },
    questions: {
      resume: {
        type: "choice",
        instructions: `${ABOUT} Which of Akram's résumé versions fits this role best?`,
        criteria: Object.fromEntries(VERSION_IDS.map((id) => [id, { title: versions[id].title, about: versions[id].description }])),
      },
    },
  };
}

/** Runs `jobs` with at most `parallel` in flight. */
async function pool<T>(jobs: (() => Promise<T>)[], parallel: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]();
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));
  return out;
}

/** Runs the whole check with `ask` (one Jev request): kinds first, then pairs for qualifications only. */
export async function checkPosting(lines: Requirement[], ask: (body: unknown) => Promise<unknown>, t = FIT_TUNING, parallel = 8): Promise<DeepFit> {
  const resumeP = (ask(resumeRequest(lines)) as Promise<{ answers: Answers }>).then((r) => {
    const v = top(r.answers.resume?.probabilities);
    return (VERSION_IDS as readonly string[]).includes(v ?? "") ? (v as VersionId) : (analyze(lines.map((l) => l.text).join("\n")).version ?? "fullstack");
  });
  const kinds = await pool(lines.map((l) => async () => decideKind(l, (await ask(lineKindRequest(l))) as { answers: Answers })), parallel);
  const asked = lines.map((l, i) => ({ l, i, k: kinds[i] })).filter(({ k }) => k.kind !== "other");
  const candidates = asked.map(({ l }) => searchRecord(l.text, t.pairs));
  const pairJobs = asked.flatMap(({ l }, j) => candidates[j].map((line) => async () => ({ j, line, res: (await ask(pairRequest(l, line))) as { answers: Answers } })));
  const pairs = await pool(pairJobs, parallel);
  const checked: Checked[] = lines.map((l, i) => ({ text: l.text, ...kinds[i], verdict: "none", lines: [] }));
  asked.forEach(({ l, i }, j) => Object.assign(checked[i], decideVerdict(l, pairs.filter((p) => p.j === j), t)));
  return { checked, resume: await resumeP };
}
