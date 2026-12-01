// What appears inside the conversation: Akram's greeting that opens every chat, each answer,
// and the small forms a chat app would show inline (a fit check, a message to Akram) plus the
// one-time "taking this further?" card. Each card has at most two main actions.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "../icons.tsx";
import { profile } from "../data.ts";
import { versions } from "../versions.ts";
import { answerId, sendFeedback, track } from "./feedback.ts";
import { Markdown } from "./Markdown.tsx";
import { chatById } from "./chats.ts";
import type { Hit } from "./fit.ts";
import type { Mode } from "./modes.ts";
import { levelTag } from "./persona.ts";
import { encodeThread, type Contact, type Intent } from "./session.ts";
import { SAMPLE_POSTING, type Turn } from "./turns.ts";
import { fileLabel, sourceLabel } from "./workspace.ts";

/**
 * Opens a shared conversation. Whoever opens it is usually the one deciding, so the two things
 * they came for come first: setting up a call, and the fit check when there is one.
 */
export function SharedBanner({
  count,
  hasFit,
  onStart,
  onCall,
  onVerdict,
}: {
  count: number;
  hasFit: boolean;
  onStart: () => void;
  onCall: () => void;
  onVerdict: () => void;
}) {
  const what = `${count === 1 ? "one question" : `${count} questions`}${hasFit ? ", including a fit check" : ""}`;
  return (
    <section className="ws-shared" aria-label="Shared conversation">
      <Icon name="users" size={18} />
      <div>
        <strong>Shared with you: {what}</strong>
        <span>A colleague asked these. The answers below are the same verified record they read—nothing is generated live.</span>
        <div className="ws-shared-acts">
          <button type="button" className="ws-btn ws-btn--primary" onClick={onCall}>
            <Icon name="mail" size={15} />
            Set up a call
          </button>
          {hasFit && (
            <button type="button" className="ws-btn" onClick={onVerdict}>
              See the fit check
            </button>
          )}
          <button type="button" className="ws-linkbtn" onClick={onStart}>
            Start your own
          </button>
        </div>
      </div>
    </section>
  );
}

/**
 * The greeting that opens every chat, in Akram's own voice, like a chat app's empty screen: who is
 * speaking and what to do, one line on how the answers are made, and the two direct actions. While
 * the chat is empty the question box sits right under it (agent.css .ws-main--empty). Earlier
 * versions added four fact rows and a boxed explanation; visitors found that too much to read.
 */
export function BriefCard({
  onFit,
  compact,
  starters,
  onAsk,
}: {
  onFit: () => void;
  compact?: boolean;
  starters?: string[];
  onAsk?: (id: string) => void;
}) {
  return (
    <article className={`ws-convo ws-brief${compact ? " ws-brief--compact" : ""}`} aria-label={`A note from ${profile.name}`}>
      <h1 className="ws-brief-lead">Hi, I'm Akram. Ask about my work, or paste your job posting.</h1>
      <p className="ws-brief-how">Every answer here is grounded in my record and reviewed by me—nothing is generated live or hallucinated. A{"\u00a0"}model only picks which one fits your question.</p>
      <div className="ws-actions">
        <button type="button" className="ws-btn ws-btn--primary" onClick={onFit}>
          <Icon name="listChecks" size={15} />
          Paste a job posting
        </button>
        <a className="ws-btn" href={versions.fullstack.pdf} download>
          <Icon name="download" size={15} />
          Résumé (PDF)
        </a>
      </div>
      {starters?.length && onAsk && !compact ? (
        <div className="ws-starters">
          <span className="ws-starters-label">Try asking</span>
          <div className="ws-chips">
            {starters.map((id) => {
              const c = chatById(id);
              return c ? (
                <button key={id} type="button" className="ws-chip" onClick={() => onAsk(id)}>
                  {c.title}
                </button>
              ) : null;
            })}
          </div>
        </div>
      ) : null}
    </article>
  );
}

/** What the folded tool lines did: files read, or only a search when nothing was read. */
function sourcesLabel(turn: Turn): string {
  if (turn.step.kind === "gap") return "Topic on record, not the detail";
  if (turn.kind === "unknown") return "No prepared answer matched";
  const reads = turn.tools.filter((t) => t.kind === "Read").length;
  if (reads) return reads === 1 ? "Read 1 source" : `Read ${reads} sources`;
  const search = turn.tools.find((t) => t.kind === "Search");
  return search ? `Searched ${search.target}` : "No sources";
}

/** Markdown answer as plain text, for "Copy": citations become (file names), links keep their URL. */
const toPlain = (md: string) =>
  md
    .replace(/\[\[([^\]]+)\]\]/g, (_, p: string) => `(${fileLabel(p)})`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t: string, u: string) => (u.startsWith("/") ? `${t}: ${location.origin}${u}` : `${t}: ${u}`))
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,3} (.*)$/gm, "$1:");

/** Posting skills shown under one answer before the rest are counted. */
const MAX_TAGS = 4;

/** One question and its answer. The newest turn plays; earlier ones are already complete. */
export function TurnView({
  turn,
  mode,
  step,
  next,
  inNote,
  onNote,
  onOpen,
  onAsk,
  onContact,
  onBrowse,
  tags,
  onCall,
  deep,
}: {
  turn: Turn;
  /** Opt-in deeper check; only fit turns whose posting is still in memory get one. */
  deep?: { state?: "busy" | "failed" | "done"; onRun: () => void };
  mode: Mode;
  step: number;
  /** Next questions, already filtered so nothing asked comes back. */
  next: string[];
  inNote: boolean;
  onNote: () => void;
  onOpen: (path: string) => void;
  onAsk: (id: string) => void;
  onContact: (about: string) => void;
  onBrowse: () => void;
  /** The visitor's posting skills this answer covers ("your posting asks for PostgreSQL"). */
  tags: Hit[];
  /** Offered under the newest answer when the visitor is hiring: opens the call request. */
  onCall?: () => void;
}) {
  const [showTools, setShowTools] = useState<boolean | null>(null);
  const [showDetail, setShowDetail] = useState<boolean | null>(null);
  const [done, setDone] = useState<"copy" | "share" | null>(null);
  const [voted, setVoted] = useState<"yes" | "no" | null>(null);
  const vote = (v: "yes" | "no") => {
    if (voted) return;
    setVoted(v);
    sendFeedback(turn.question, v, answerId(turn));
  };

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 1800);
    return () => clearTimeout(t);
  }, [done]);

  const playing = step < turn.tools.length;
  // A short answer is shown whole. A long one leads with its one-liner; the quickest mode keeps
  // the detail one click away, the others open it. The deep dive also lists every file read.
  const long = turn.body.length > 280 || turn.body.includes("\n- ");
  const detailOpen = showDetail ?? (!long || mode !== "quick");
  const toolsOpen = showTools ?? mode === "deep";
  const label = mode === "deep" ? undefined : fileLabel;
  const ask = turn.missed || turn.askAkram;
  // "Hi." or "Glad it helped.": the page's own words, with nothing read, to copy or to rate.
  const social = turn.step.kind === "social";
  const readSources = turn.tools.filter((t) => t.kind === "Read").slice(0, 3);
  const viewed = useRef(false);
  useEffect(() => {
    if (playing || social || viewed.current) return;
    viewed.current = true;
    track("answer_view", answerId(turn) ?? turn.kind);
  }, [playing, social, turn]);
  // Picking one of the offered answers after "or did you mean" or "not on record" tells which
  // answer the typed question meant: logged as "chose", a label for scripts/learn.mjs.
  const choose = (id: string) => {
    sendFeedback(turn.question, "chose", id);
    onAsk(id);
  };

  const copy = async () => {
    const text = [turn.question, "", turn.quote ?? "", turn.tldr, turn.lead ?? "", turn.body].filter(Boolean).map(toPlain).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setDone("copy");
    } catch {
      /* clipboard blocked */
    }
  };
  // A phone gets its own share sheet; elsewhere the link is copied, as chat apps do.
  const share = async () => {
    // A prepared answer with a record line on top, a second answer or a sentence put first travels
    // as a thread, which keeps that shape.
    const plainChat = turn.chatId && !(turn.step.kind === "chat" && (turn.step.line || turn.step.also || turn.step.sentence));
    const url = plainChat ? `${location.origin}/agent?chat=${turn.chatId}` : `${location.origin}/agent#t=${encodeThread([turn.step])}`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: `${turn.question} · ${profile.name}`, url });
      } catch {
        /* closed */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setDone("share");
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <article id={`turn-${turn.id}`} className="ws-convo" data-kind={turn.kind} aria-busy={deep?.state === "busy" || undefined}>
      <p className="ws-msg-user">{turn.question}</p>

      <div className="ws-msg-agent">
        {playing ? (
          <ul className="ws-tools" aria-label="Sources being read">
            {turn.tools.map((t, i) =>
              i <= step ? (
                <li key={i} className={i < step ? "is-done" : "is-running"}>
                  <Icon name={i < step ? (t.kind === "Read" ? "file" : "search") : "loader"} size={14} className="ws-tool-icon" />
                  <span className="ws-tool-target">{t.kind === "Search" ? `Searching ${sourceLabel(t.target).toLowerCase()}` : sourceLabel(t.target)}</span>
                  {t.note && <span className="ws-tool-note">{t.note}</span>}
                </li>
              ) : null,
            )}
          </ul>
        ) : social ? null : (
          <div className="ws-reasoning">
            <button
              type="button"
              aria-expanded={toolsOpen}
              onClick={() => {
                if (!toolsOpen) track("answer_expand", answerId(turn) ?? turn.kind);
                setShowTools(!toolsOpen);
              }}
            >
              <Icon name="chevronRight" size={13} className="ws-caret" />
              {sourcesLabel(turn)}
            </button>
            {toolsOpen && (
              <ul className="ws-tools" aria-label="Sources read">
                {turn.tools.map((t, i) => (
                  <li key={i} className="is-done">
                    <Icon name={t.kind === "Read" ? "file" : "search"} size={14} className="ws-tool-icon" />
                    {t.kind === "Read" ? (
                      <button type="button" title={t.target} onClick={() => onOpen(t.target)}>
                        {sourceLabel(t.target)}
                      </button>
                    ) : (
                      <span className="ws-tool-target">Searched {sourceLabel(t.target).toLowerCase()}</span>
                    )}
                    {t.note && <span className="ws-tool-note">{t.note}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {!playing && (
          <div className="ws-answer" aria-live="polite">
            {turn.quote && (
              <div className="ws-lead ws-quote">
                <Markdown text={turn.quote} onOpen={onOpen} label={label} />
              </div>
            )}
            {/* A quoted line on its own is its own one-liner. */}
            {(long || turn.lead) && !(turn.quote && !turn.chatId) && <p className="ws-tldr">{turn.tldr}</p>}
            {turn.lead && (
              <div className="ws-lead">
                <Markdown text={turn.lead} onOpen={onOpen} label={label} />
              </div>
            )}
            {detailOpen ? (
              <Markdown text={turn.body} onOpen={onOpen} label={label} />
            ) : (
              <div className="ws-quick-meta">
                <button
                  type="button"
                  className="ws-more"
                  onClick={() => {
                    track("answer_expand", answerId(turn) ?? turn.kind);
                    setShowDetail(true);
                  }}
                >
                  {turn.kind === "fit" ? "Show the evidence" : "Show details"}
                </button>
                {readSources.length > 0 && (
                  <span className="ws-quick-cites" aria-label="Cited sources">
                    {readSources.map((t, i) => (
                      <button key={`${t.target}-${i}`} type="button" className="cite" onClick={() => onOpen(t.target)}>
                        {fileLabel(t.target)}
                      </button>
                    ))}
                  </span>
                )}
              </div>
            )}
            {long && detailOpen && showDetail && (
              <button type="button" className="ws-more" onClick={() => setShowDetail(false)}>
                Hide details
              </button>
            )}
            {tags.length > 0 && (
              <div className="ws-tags">
                <span>Your job posting asks for</span>
                <ul>
                  {tags.slice(0, MAX_TAGS).map((h) => (
                    <li key={h.id} data-level={h.level}>
                      {h.level === "adjacent" ? (
                        <span className="ws-tag-mark" aria-hidden="true">
                          ≈
                        </span>
                      ) : (
                        <Icon name={h.level === "strong" ? "check" : "x"} size={12} />
                      )}
                      {h.label}: <em>{levelTag(h)}</em>
                    </li>
                  ))}
                  {tags.length > MAX_TAGS && <li className="ws-tag-more">and {tags.length - MAX_TAGS} more</li>}
                </ul>
              </div>
            )}
            {mode === "deep" && turn.probe && (
              <p className="ws-probe">
                <strong>Ask me in the interview:</strong> {turn.probe}
              </p>
            )}
          </div>
        )}

        {!playing && turn.alts && (
          <div className="ws-alt">
            <span>Or did you mean</span>
            {turn.alts.map((id) => (
              <button key={id} type="button" onClick={() => choose(id)}>
                {chatById(id)!.title}
              </button>
            ))}
          </div>
        )}

        {!playing && !social && (
          <div className="ws-acts" role="group" aria-label="Answer actions">
            {ask && (
              <button type="button" className="ws-act ws-act--strong" onClick={() => onContact(turn.question)}>
                <Icon name="mail" size={14} />
                Ask Akram this
              </button>
            )}
            {turn.kind !== "unknown" && (
              <>
                <button type="button" className="ws-act" onClick={copy}>
                  <Icon name={done === "copy" ? "check" : "copy"} size={14} />
                  {done === "copy" ? "Copied" : "Copy"}
                </button>
                <button type="button" className="ws-act" onClick={share}>
                  <Icon name={done === "share" ? "check" : "arrowUpRight"} size={14} />
                  {done === "share" ? "Link copied" : "Share"}
                </button>
              </>
            )}
            <button
              type="button"
              className="ws-act"
              aria-pressed={inNote}
              title={inNote ? "In your note. Click to leave it out." : "Left out of your note. Click to add it back."}
              onClick={onNote}
            >
              <Icon name={inNote ? "check" : "plus"} size={14} />
              {inNote ? "In note" : "Add to note"}
            </button>
            {deep && deep.state !== "done" && (
              <button
                type="button"
                className="ws-act ws-act--deep"
                disabled={deep.state === "busy" || deep.state === "failed"}
                aria-describedby={`deep-note-${turn.id}`}
                onClick={deep.onRun}
              >
                <Icon name="search" size={14} />
                {deep.state === "busy" ? "Checking…" : "Deeper check"}
              </button>
            )}
            {turn.kind === "chat" && (
              <span className="ws-vote" role="group" aria-label="Did this answer it?">
                {voted ? (
                  <span className="ws-vote-thanks" role="status">
                    Thanks
                  </span>
                ) : (
                  <>
                    <span className="ws-vote-q">Did this answer it?</span>
                    <button type="button" className="ws-act" onClick={() => vote("yes")}>
                      Yes
                    </button>
                    <button type="button" className="ws-act" onClick={() => vote("no")}>
                      No
                    </button>
                  </>
                )}
              </span>
            )}
          </div>
        )}

        {!playing && deep && deep.state !== "done" && (
          <p id={`deep-note-${turn.id}`} className="ws-deep-note" role={deep.state === "failed" ? "status" : undefined}>
            {deep.state === "failed"
              ? "The deeper check isn't available right now. The quick check above still stands."
              : "Optional. Checks each requirement line against my record with an AI model (Jev). Sends the posting's lines to this site's server; nothing is stored."}
          </p>
        )}

        {!playing && (next.length > 0 || turn.kind === "unknown" || onCall) && (
          <div className="ws-next">
            <span>{turn.kind === "unknown" ? (next.length ? "Closest answers" : "Nothing close") : "Ask next"}</span>
            {next.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (turn.kind !== "unknown") track("followup", "chip");
                  turn.kind === "unknown" ? choose(id) : onAsk(id);
                }}
              >
                {chatById(id)!.title}
              </button>
            ))}
            {onCall && (
              <button type="button" className="ws-next-call" onClick={onCall}>
                <Icon name="mail" size={13} />
                Set up a call
              </button>
            )}
            {turn.kind === "unknown" && (
              <button type="button" onClick={onBrowse}>
                Browse all questions
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function CardHead({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  return (
    <div className="ws-card-head">
      <strong id={id}>{title}</strong>
      <button type="button" className="ws-icon" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}

/** The fit check as a form inside the chat. Pasting into the composer still works too. */
export function FitForm({ onSubmit, onClose }: { onSubmit: (posting: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const id = useId();
  const ready = text.trim().length >= 40;
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && ready) onSubmit(text);
  };
  return (
    <section className="ws-slot" aria-labelledby={id}>
      <div className="ws-card">
        <CardHead id={id} title="Check fit against a job" onClose={onClose} />
        <p className="ws-card-sub">
          Paste the job posting. You'll see what I've shipped, what is close, and what is not on record. The text stays
          in your browser for the quick check. The optional deeper check, offered after, sends the posting's lines to the server.
        </p>
        <textarea
          className="ws-field"
          rows={7}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          placeholder="Paste the job posting here…"
          aria-label="Job posting"
        />
        <div className="ws-actions">
          <button type="button" className="ws-btn ws-btn--primary" disabled={!ready} onClick={() => onSubmit(text)}>
            Check fit
          </button>
          <button type="button" className="ws-btn" onClick={() => onSubmit(SAMPLE_POSTING)}>
            Use an example
          </button>
        </div>
      </div>
    </section>
  );
}

const INTENTS: { id: Intent; label: string }[] = [
  { id: "call", label: "A call" },
  { id: "question", label: "A question" },
  { id: "details", label: "More details" },
];

/**
 * A message to Akram, written for the visitor: it opens their own email app with the questions
 * they asked, the fit result and anything not on record already in it. Nothing is sent from here.
 */
export function ContactForm({
  about,
  intent,
  minutes,
  role,
  compose,
  onClose,
}: {
  about?: string;
  intent?: Intent;
  minutes?: number;
  role: string;
  compose: (c: Contact) => { subject: string; body: string; href: string };
  onClose: () => void;
}) {
  const id = useId();
  const [form, setForm] = useState<Contact>({
    name: "",
    company: "",
    role,
    intent: intent ?? (about ? "question" : "call"),
    minutes: minutes ?? 30,
    message: "",
    about: intent === "call" ? undefined : about,
  });
  const [copied, setCopied] = useState(false);
  const set = <K extends keyof Contact>(key: K, value: Contact[K]) => setForm((f) => ({ ...f, [key]: value }));
  const mail = compose(form);
  const lengths = [...new Set([15, 30, 45, minutes ?? 30])].sort((a, b) => a - b);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${profile.email}\nSubject: ${mail.subject}\n\n${mail.body}`);
      setCopied(true);
    } catch {
      /* clipboard blocked: the email button still works */
    }
  };

  return (
    <section className="ws-slot" aria-labelledby={id}>
      <div className="ws-card">
        <CardHead id={id} title="Send to Akram" onClose={onClose} />
        <p className="ws-card-sub">Opens your email app with a link to this conversation. Nothing is sent from this page.</p>

        <div className="ws-field-row">
          <label className="ws-label">
            Your name
            <input className="ws-field" value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />
          </label>
          <label className="ws-label">
            Company
            <input className="ws-field" value={form.company} onChange={(e) => set("company", e.target.value)} autoComplete="organization" />
          </label>
        </div>
        <label className="ws-label">
          Role
          <input className="ws-field" value={form.role} onChange={(e) => set("role", e.target.value)} placeholder="Title or a link to the posting" />
        </label>

        <fieldset className="ws-fieldset">
          <legend className="ws-label">What would help?</legend>
          <div className="ws-chips">
            {INTENTS.map((i) => (
              <button key={i.id} type="button" className="ws-chip" aria-pressed={form.intent === i.id} onClick={() => set("intent", i.id)}>
                {i.label}
              </button>
            ))}
          </div>
        </fieldset>

        {form.intent === "call" && (
          <fieldset className="ws-fieldset">
            <legend className="ws-label">How much time do you have?</legend>
            <div className="ws-chips">
              {lengths.map((m) => (
                <button key={m} type="button" className="ws-chip" aria-pressed={form.minutes === m} onClick={() => set("minutes", m)}>
                  {m} min
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <label className="ws-label">
          Message <span className="ws-optional">optional</span>
          <textarea className="ws-field" rows={2} value={form.message} onChange={(e) => set("message", e.target.value)} />
        </label>

        <div className="ws-actions">
          <a className="ws-btn ws-btn--primary" href={mail.href}>
            <Icon name="mail" size={15} />
            Open email
          </a>
          <button type="button" className="ws-btn" onClick={copy}>
            <Icon name={copied ? "check" : "copy"} size={15} />
            {copied ? "Copied" : "Copy message"}
          </button>
        </div>
        {profile.booking && (
          <a className="ws-linkbtn" href={profile.booking} data-booking-spot="agent-form" target="_blank" rel="noreferrer">
            Or pick a time on my calendar
          </a>
        )}
      </div>
    </section>
  );
}

/** Shown once, after the visitor has asked enough to have something to pass on. */
export function WrapCard({
  missed,
  copied,
  onShare,
  onContact,
  onClose,
}: {
  missed: number;
  copied: boolean;
  onShare: () => void;
  onContact: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const share = (
    <button key="share" type="button" className={`ws-btn${missed ? "" : " ws-btn--primary"}`} onClick={onShare}>
      <Icon name={copied ? "check" : "users"} size={15} />
      {copied ? "Note copied" : "Share with your team"}
    </button>
  );
  const contact = (
    <button key="contact" type="button" className={`ws-btn${missed ? " ws-btn--primary" : ""}`} onClick={onContact}>
      <Icon name="mail" size={15} />
      Send to Akram
    </button>
  );
  return (
    <aside className="ws-slot ws-wrap" aria-labelledby={id}>
      <div className="ws-card ws-card--quiet">
        <CardHead id={id} title="Taking this further?" onClose={onClose} />
        <p className="ws-card-sub">
          {missed
            ? `${missed === 1 ? "One of your questions isn't" : `${missed} of your questions aren't`} on record. Akram can answer ${missed === 1 ? "it" : "them"} himself.`
            : "Pass what you found to your team, or reach Akram directly."}
        </p>
        <div className="ws-actions">{missed ? [contact, share] : [share, contact]}</div>
        {copied && (
          <p className="ws-card-note" role="status">
            A note with each answer, the open questions and a link to this conversation. Paste it into your ATS or Slack.
          </p>
        )}
      </div>
    </aside>
  );
}
