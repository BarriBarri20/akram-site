// Picks the prepared answer for a typed question with Jev (TypeSafe AI), a model that chooses
// between options and says how sure it is; it never writes text, so every answer shown is still
// one Akram wrote. Jev is called from the server only (api/route.ts, and tests/eval.mjs), so the
// API key never reaches the browser; the page itself only uses isPick() on the server's reply.
// One request asks two things at once: which answer fits (a choice over all of them) and whether
// any of them fits at all (a yes/no), because a choice always names something even when nothing
// applies.
import { ASKS } from "./asks.ts";
import { chats, forModel, localRanked, localTop, sentences, type Chat } from "./chats.ts";
import { clauseTexts, lineById, searchRecord, type RecordLine, type Shown } from "./record.ts";

export const JEV_URL = "https://api.typesafe.ai/v1/systemone";

/** The visitor's previous question and the prepared answer it got, so "and the backend?" or "is
 * it open source?" keep their subject. */
export type Context = { question: string; answer: string };

/** Accepts only a context naming a real answer, with a short question (it comes from the page). */
export function isContext(x: unknown): x is Context {
  const c = x as Context;
  return !!c && typeof c === "object" && typeof c.question === "string" && c.question.length <= 200 && typeof c.answer === "string" && chats.some((a) => a.id === c.answer);
}

/** What Jev reads: the message alone, or with the exchange before it. Without a context the
 * request is exactly what it was before follow-ups existed, so cached replies stay valid. */
function stateOf(question: string, context?: Context) {
  const before = context && chats.find((c) => c.id === context.answer);
  return before
    ? { earlier_question: context.question, earlier_answer: before.title, message: question, note: "The message may follow up on the earlier question: read it in that light, unless it asks something complete on its own." }
    : question;
}

/** The local matcher's text for a follow-up: a short message borrows the earlier question's words,
 * which only adds candidates (the message's own come first). */
const withEarlier = (question: string, context?: Context) => (context ? `${question} ${context.question}` : question);
// Pinned, so the thresholds below keep meaning what they were measured to mean.
export const JEV_MODEL = "jev-1.14.0";

/** Measured on tests/eval-questions.json (dev half), checked on the held-out sets. `sure`: one
 * answer alone. Jev's confidence is shared between answers, so two that both fit each look weak:
 * `pair` (first ≥ pair, second ≥ pairSecond, together ≥ pairSum) accepts the first and offers the
 * second. `agree`: the local word matcher (an independent signal) names the same answer; then Jev's
 * choice was right 205/213 and 122/133 times on the two sets, against 21/76 and 15/45 when they
 * differ, so a lower confidence is enough, and at `agreeCovered` it outweighs a weak `covered`. */
export const JEV_TUNING = {
  covered: 0.05,
  sure: 0.8,
  alt: 0.2,
  near: 0.05,
  pair: 0.5,
  pairSecond: 0.15,
  pairSum: 0.85,
  agree: 0.5,
  agreeAlt: 0.15,
  agreeCovered: 0.9,
};

const titles = chats.map((c) => c.title).join("; ");

export function jevRequest(question: string, context?: Context) {
  return {
    model: JEV_MODEL,
    state: stateOf(question, context),
    questions: {
      answer: {
        type: "choice",
        instructions:
          "A recruiter, hiring manager or engineer typed this message on the hiring website of Akram Ben Ghanem, a software engineer. Which prepared answer about Akram answers it?",
        criteria: Object.fromEntries(
          chats.map((c) => [c.id, { question: c.title, answer: c.tldr, also_asked_as: (ASKS[c.id] ?? []).slice(0, 6) }]),
        ),
      },
      covered: {
        type: "noul",
        instructions: "One of the prepared answers about Akram answers this message.",
        criteria: {
          true: `The message asks what one of these prepared answers covers: ${titles}.`,
          false:
            "The message asks about something none of them covers (a skill, fact or topic they don't mention), or it is not a question about Akram at all.",
        },
      },
    },
  };
}

/** Thresholds for quoting a record line, measured on tests/record-questions.json (dev half: flat
 * for `yes` from 0.5 to 0.65; 0.6 also drops a weak quote on the matcher sets). `attach`, for a
 * line on top of a prepared answer that already fits, on the matcher sets' cases judged by reading
 * (tests/record-cases.mjs): at 0.9 none was wrong or beside the point. `more`: extra lines, all
 * right on the record set at 0.9. `span`: the bold part; below 0.8 Jev bolds one item of a list
 * ("Upwork" for "which freelance platforms?"), which misleads (tests/out/spans.mjs). */
export const LINE_TUNING = { line: 0.3, yes: 0.6, attach: 0.9, more: 0.9, max: 3, span: 0.8 };

/** The second request: does one of the record lines the search found answer the question? It asks
 * which line (a choice, with "none"), and of each line on its own whether it answers: a line that
 * only shares words with the question can win the choice, but rarely its own yes/no. For a line of
 * several clauses it also asks which clause answers, so the page can bold it. Lines are keyed l0,
 * l1… so ids with "/" and "#" never reach the model. */
export function lineRequest(question: string, candidates: RecordLine[], earlier?: Context) {
  const context = "A recruiter, hiring manager or engineer typed this message on the hiring website of Akram Ben Ghanem, a software engineer.";
  return {
    model: JEV_MODEL,
    state: stateOf(question, earlier),
    questions: {
      line: {
        type: "choice",
        instructions: `${context} Which line from Akram's record answers what it asks? Pick none when no line does, including when a line only shares words with the message.`,
        criteria: {
          ...Object.fromEntries(candidates.map((l, i) => [`l${i}`, { fact: l.text, from: l.section }])),
          none: "None of these lines answers what the message asks.",
        },
      },
      ...Object.fromEntries(
        candidates.map((l, i) => [
          `a${i}`,
          {
            type: "noul",
            instructions: `${context} This line from Akram's record (${l.section}) answers what the message asks: “${l.text}”`,
            criteria: {
              true: "The line gives what the message asks for, so a reader would accept it as the answer.",
              false: "The line is about something else, or only shares words with the message without giving what it asks for.",
            },
          },
        ]),
      ),
      ...Object.fromEntries(
        candidates.flatMap((l, i) => {
          const parts = clauseTexts(l);
          if (parts.length < 2) return [];
          return [
            [
              `s${i}`,
              {
                type: "choice",
                instructions: `${context} If this line from Akram's record answers it, which part of the line gives the answer? “${l.text}”`,
                criteria: { ...Object.fromEntries(parts.map((c, k) => [`c${k}`, c])), all: "No single part: the answer needs the whole line, or the line doesn't answer it." },
              },
            ],
          ];
        }),
      ),
    },
  };
}

/** The content check: of the prepared answers the local matcher found closest (its top 8 hold
 * the right one for 233/236 and 139/142 questions of the two sets), which one answers, and of each
 * on its own whether it gives what the message asks, judged against its real text, as record
 * lines are. A topic match ("what's his GPA?" → the degree answer) wins the choice but rarely its
 * own yes/no. For the first `point` candidates it also asks which sentence gives the answer, so
 * the page can show that sentence first. Keyed k0, k1… like the record lines. */
export function answerRequest(question: string, candidates: Chat[], point = 3, earlier?: Context) {
  const context = "A recruiter, hiring manager or engineer typed this message on the hiring website of Akram Ben Ghanem, a software engineer.";
  const text = (c: Chat) => forModel(`${c.tldr} ${c.answer}`);
  return {
    model: JEV_MODEL,
    state: stateOf(question, earlier),
    questions: {
      pick: {
        type: "choice",
        instructions: `${context} Which of Akram's prepared answers gives what the message asks? Pick none when none does, including when an answer is only about the same topic and lacks the detail asked.`,
        criteria: {
          ...Object.fromEntries(candidates.map((c, i) => [`k${i}`, { question: c.title, answer: text(c) }])),
          none: "None of these answers gives what the message asks.",
        },
      },
      ...Object.fromEntries(
        candidates.map((c, i) => [
          `g${i}`,
          {
            type: "noul",
            instructions: `${context} This prepared answer (“${c.title}”) gives what the message asks: “${text(c)}”`,
            criteria: {
              true: "The answer states what the message asks for, so a reader would accept it as the answer.",
              false: "The answer is about something else, or about the same topic without stating the specific thing asked.",
            },
          },
        ]),
      ),
      ...Object.fromEntries(
        candidates.slice(0, point).flatMap((c, i) => {
          const parts = [c.tldr, ...sentences(c.answer)].map(forModel).filter(Boolean);
          return parts.length < 2
            ? []
            : [[`p${i}`, { type: "choice", instructions: `${context} If this prepared answer (“${c.title}”) answers it, which sentence gives the answer?`, criteria: { ...Object.fromEntries(parts.map((t, k) => [`c${k}`, t])), all: "No single sentence: the answer needs all of it, or it doesn't answer." } }]];
        }),
      ),
    },
  };
}

/** The candidates the content check is asked about: the local matcher's closest answers. */
export function checkCandidates(question: string, context?: Context): Chat[] {
  const own = localRanked(question, 8).map((r) => r.id);
  // A follow-up's own words come first; the earlier question's fill the rest of the 8.
  const ids = context ? [...new Set([...own, ...localRanked(withEarlier(question, context), 8).map((r) => r.id)])].slice(0, 8) : own;
  return ids.flatMap((id) => chats.find((c) => c.id === id) ?? []);
}

export type LineResponse = {
  answers: { line: { probabilities: Record<string, number> } } & Record<string, { noul?: number; probabilities?: Record<string, number> }>;
};

/** The record lines to show, best first, or none: of the lines Jev says answer the question on
 * their own, the one it is surest of, then up to two more it is near certain of. Each carries the
 * clause that answers, when Jev points at one. */
export function decideLines(res: LineResponse, candidates: RecordLine[], t = LINE_TUNING): Shown[] {
  const choice = res.answers.line.probabilities;
  const scored = candidates
    .map((l, i) => ({ i, id: l.id, yes: res.answers[`a${i}`]?.noul ?? 0, p: choice[`l${i}`] ?? 0 }))
    .filter((c) => c.yes >= t.yes)
    .sort((a, b) => b.yes - a.yes);
  const first = scored.find((c) => c.p >= t.line);
  if (!first) return [];
  const more = scored.filter((c) => c !== first && c.yes >= t.more).slice(0, t.max - 1);
  return [first, ...more].map(({ i, id }) => {
    const [top, q] = Object.entries(res.answers[`s${i}`]?.probabilities ?? {}).sort((a, b) => b[1] - a[1])[0] ?? ["all", 0];
    return /^c\d+$/.test(top) && q >= t.span ? { id, span: Number(top.slice(1)) } : { id };
  });
}

/** What the page needs: the answer to show (or none), close runners-up for "Or did you mean", and
 * when there is no answer, the likeliest ones to offer instead of a dead end. `lines` are record
 * lines (record.ts) that answer the question: the answer itself when no prepared answer fits, or
 * the specific fact on top of a broader prepared answer. */
export type Pick = {
  id: string | null;
  alts: string[];
  near: string[];
  lines?: Shown[];
  /** No answer: this one is about the topic but lacks the detail asked ("what's his GPA?" → degree). */
  gap?: string;
  /** A second answer that also fits: the message asked two things. */
  also?: string;
  /** Which part of the answer gives what was asked: 0 the one-liner, k the answer's sentence k-1. */
  sentence?: number;
};

/** The content check's cut-offs, measured on cached replies over the four question sets
 * (tests/check-eval.mjs). `gap`: a picked answer whose own yes is below it lacks what was asked;
 * this removed 64 of 84 wrong or uncovered picks and 7 of 395 right ones. `point`: Jev's
 * confidence in the sentence. `rescue`: a question `decide` turned down gets Jev's first choice when
 * the check passes it at this yes ("what is the hardest project he built?" → Lakrimosa, 0.67);
 * on the four question sets that rescued 4 right answers and 1 wrong one, which the skill check
 * replaces anyway. `rescueAlt`: Jev's next choices offered beside a rescued answer. (Two-part messages are split instead, chats.ts `twoAnswers`: each
 * answer covers only half of such a message, so neither passes its own yes/no.) */
export const CHECK_TUNING = { gap: 0.1, point: 0.8, rescue: 0.6, rescueAlt: 0.35 };

type CheckResponse = { answers: Record<string, { noul?: number; probabilities?: Record<string, number> }> };

/** Weighs Jev's pick against the content check of the same question: a pick the check says lacks
 * what was asked becomes a `gap`, and the answering sentence is kept when Jev is sure of it.
 * Without the check, the pick stands. */
export function verify(pick: Pick, res: CheckResponse | null, candidates: Chat[], t = CHECK_TUNING, jevRanked: string[] = []): Pick {
  if (!res) return pick;
  const yes = (i: number) => res.answers[`g${i}`]?.noul ?? 0;
  const checked = (id: string) => {
    const k = candidates.findIndex((c) => c.id === id);
    return k < 0 ? 0 : yes(k);
  };
  if (!pick.id) {
    // Turned down, but the check says Jev's first choice gives what was asked: answer with it,
    // and offer Jev's next choices the check also half-passes ("Or did you mean"), so a question
    // two answers could take ("what is the hardest project he built?") shows both.
    const [top, ...rest] = jevRanked;
    if (!top || checked(top) < t.rescue) return pick;
    pick = { id: top, alts: rest.slice(0, 2).filter((id) => checked(id) >= t.rescueAlt), near: [] };
  }
  const id = pick.id;
  const i = candidates.findIndex((c) => c.id === id);
  if (!id || i < 0) return pick;
  if (yes(i) < t.gap) return { id: null, alts: [], near: [id, ...pick.alts, ...pick.near].filter((x, k, all) => all.indexOf(x) === k).slice(0, 3), gap: id };
  const out: Pick = { ...pick };
  const [top, q] = Object.entries(res.answers[`p${i}`]?.probabilities ?? {}).sort((a, b) => b[1] - a[1])[0] ?? ["all", 0];
  if (/^c\d+$/.test(top) && q >= t.point && top !== "c0") out.sentence = Number(top.slice(1));
  return out;
}

type JevResponse = {
  answers: {
    answer: { choice: string; probabilities: Record<string, number> };
    covered: { noul: number };
  };
};

/** `local` is the local word matcher's first choice for the same question (chats.ts `localTop`). */
export function decide(res: JevResponse, t = JEV_TUNING, local?: string): Pick {
  const known = Object.entries(res.answers.answer.probabilities)
    .filter(([id]) => chats.some((c) => c.id === id))
    .sort((a, b) => b[1] - a[1]);
  const [[top, p1] = ["", 0], [second, p2] = ["", 0]] = known;
  const agree = !!top && local === top;
  const none: Pick = { id: null, alts: [], near: known.slice(0, 3).filter(([, q]) => q >= t.near).map(([id]) => id) };
  if (!top || (res.answers.covered.noul < t.covered && !(agree && p1 >= t.agreeCovered))) return none;
  if (p1 >= t.sure) return { id: top, alts: known.slice(1, 3).filter(([, q]) => q >= t.alt).map(([id]) => id), near: [] };
  if (p1 >= t.pair && p2 >= t.pairSecond && p1 + p2 >= t.pairSum) return { id: top, alts: [second], near: [] };
  if (agree && p1 >= t.agree) return { id: top, alts: p2 >= t.agreeAlt ? [second] : [], near: [] };
  return none;
}

/** Routes a typed question: which prepared answer fits, and whether a record line answers it.
 * Both requests go out at once, so the second costs no waiting. `ask` sends one
 * request to Jev (api/route.ts with the key; the tests through a cache). */
export async function routeQuestion(
  question: string,
  ask: (body: unknown) => Promise<unknown>,
  t = JEV_TUNING,
  lt = LINE_TUNING,
  ct = CHECK_TUNING,
  context?: Context,
): Promise<Pick> {
  const lineCandidates = searchRecord(withEarlier(question, context));
  const checked = checkCandidates(question, context);
  const [main, lines, check] = await Promise.all([
    ask(jevRequest(question, context)),
    // Without the line check or the content check the prepared answers still work, so their
    // failure is not an error.
    lineCandidates.length ? ask(lineRequest(question, lineCandidates, context)).catch(() => null) : null,
    checked.length ? ask(answerRequest(question, checked, 3, context)).catch(() => null) : null,
  ]);
  const local = localTop(question)?.id;
  const res = main as JevResponse;
  const jevRanked = Object.entries(res.answers.answer.probabilities)
    .filter(([id]) => chats.some((c) => c.id === id))
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  const pick = verify(decide(res, t, local), check as CheckResponse | null, checked, ct, jevRanked);
  return withLine(pick, lines as LineResponse | null, lineCandidates, lt);
}

/** Adds the record lines to a pick. On top of a prepared answer that already fits, one line is
 * enough, and it has to be near certain to be worth showing. */
export function withLine(pick: Pick, lines: LineResponse | null, candidates: RecordLine[], lt = LINE_TUNING): Pick {
  if (!lines) return pick;
  const shown = pick.id ? decideLines(lines, candidates, { ...lt, yes: Math.max(lt.yes, lt.attach), max: 1 }) : decideLines(lines, candidates, lt);
  return shown.length ? { ...pick, lines: shown } : pick;
}

/** Accepts only a well-formed pick naming a real answer, so a bad reply can't break the page. */
export function isPick(x: unknown): x is Pick {
  if (!x || typeof x !== "object") return false;
  const p = x as Pick;
  const known = (id: unknown) => typeof id === "string" && chats.some((c) => c.id === id);
  const line =
    p.lines === undefined ||
    (Array.isArray(p.lines) &&
      p.lines.length <= 3 &&
      p.lines.every((s) => !!s && typeof s.id === "string" && !!lineById(s.id) && (s.span === undefined || Number.isInteger(s.span))));
  const extra =
    (p.gap === undefined || known(p.gap)) &&
    (p.also === undefined || known(p.also)) &&
    (p.sentence === undefined || (Number.isInteger(p.sentence) && p.sentence > 0 && p.sentence < 40));
  return line && extra && (p.id === null || known(p.id)) && [p.alts, p.near].every((list) => Array.isArray(list) && list.every(known));
}
