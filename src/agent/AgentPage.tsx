// /agent: Akram's workspace as an assistant that has read it. Like a chat app: your chats on the
// left, one conversation in the middle, workspace files in a side panel. Everything is prepared
// and cited; nothing is generated. Built for a reader in a hurry:
//  - every chat opens on a 30-second brief whose lines open the answers behind them;
//  - the "model menu" asks how much time they have, which sets how much of each answer opens;
//  - what they read becomes a note and a link they can pass on, or an email to Akram.
import {
  Fragment,
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Icon } from "../icons.tsx";
import { Markdown } from "./Markdown.tsx";
import { SUGGESTED, TOPICS, chatById, chats, topicOf, type Audience, type Chat } from "./chats.ts";
import { highlight, suggest, type Suggestion } from "./search.ts";
import { looksLikePosting } from "./fit.ts";
import { answerId, sendFeedback, track, trackAskFocus, trackAskType } from "./feedback.ts";
import { MODES, MODE_IDS, storeMode, storedMode, type Mode } from "./modes.ts";
import { PERSONAS, PERSONA_IDS, loadChoice, loadRole, roleTags, storeChoice, storeRole, tailoredLine, type Choice, type Persona, type Role } from "./persona.ts";
import {
  contactEmail,
  decodeThread,
  loadHistory,
  noteText,
  noteTurns,
  rebuild,
  remember,
  threadFromHash,
  threadLink,
  writeHistory,
  type Contact,
  type Intent,
  type Saved,
} from "./session.ts";
import { BriefCard, ContactForm, FitForm, SharedBanner, TurnView, WrapCard } from "./Thread.tsx";
import { runDeepCheck, deepFitTurn } from "./deepfit.ts";
import { CALL_INTENT, callTurn, chatTurn, fitTurn, minutesIn, routeTyped, type Draft, type Turn } from "./turns.ts";
import type { Context } from "./jev.ts";
import { FOLDER_NAMES, fileByPath, fileLabel, files, shortLabel, tree } from "./workspace.ts";
import { versions } from "../versions.ts";
import "./agent.css";

type Panel = null | { kind: "fit" } | { kind: "contact"; about?: string; intent?: Intent; minutes?: number };

const STEP_MS = 110;
const WRAP_KEY = "agent-wrap";
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const newConvo = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const resolvable = (path: string) => Boolean(fileByPath(path)) || files.some((f) => f.path.startsWith(path));

/** Keeps the address bar on the latest answer, so it can be copied as is. No history entries. */
function writeUrl(chat: string | null, file: string | null) {
  const params = new URLSearchParams();
  if (chat) params.set("chat", chat);
  if (file) params.set("file", file);
  const query = params.toString();
  history.replaceState(null, "", `/agent${query ? `?${query}` : ""}`);
}

/** Closes a popover on a click outside it or on Escape. */
function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void, onEscape?: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      onEscape?.();
    };
    addEventListener("mousedown", onDown);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("mousedown", onDown);
      removeEventListener("keydown", onKey);
    };
  }, [ref, open, close, onEscape]);
}

export function AgentPage() {
  const [mode, setMode] = useState<Mode>("quick");
  const [turns, setTurns] = useState<Turn[]>([]);
  // Typed questions waiting for the server to pick their answer, shown in order until it does.
  const [pending, setPending] = useState<string[]>([]);
  const routing = useRef(Promise.resolve());
  /** The last exchange that got a prepared answer, sent with the next typed question so a
   * follow-up keeps its subject. Any other reply clears it. */
  const earlier = useRef<Context | undefined>(undefined);
  // How far the newest turn has played: its "files read" lines first, then the answer.
  const [step, setStep] = useState(Infinity);
  const [openFile, setOpenFile] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  // Everything asked is in the note unless the visitor leaves it out.
  const [excluded, setExcluded] = useState<Set<number>>(() => new Set());
  const [wrapAfter, setWrapAfter] = useState<number | null>(null);
  const [shared, setShared] = useState(false);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [convo, setConvo] = useState(newConvo);
  const [browsing, setBrowsing] = useState(false);
  const [copied, setCopied] = useState<"note" | "link" | null>(null);
  // Who is reading: a guess from what they did first, unless they picked themselves. Their job
  // posting (title and skill ids) is remembered so every answer can point back to it.
  const [guess, setGuess] = useState<Persona | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const persona = choice === "none" ? null : (choice ?? guess);

  const nextId = useRef(1);
  // Pasted postings, by fit-turn id. Memory only: never stored, linked or put in history.
  const postings = useRef(new Map<number, string>());
  const deepRuns = useRef(new Set<number>());
  const [deep, setDeep] = useState<Record<number, "busy" | "failed" | "done">>({});
  const selfAsked = useRef(0);
  const wrapSeen = useRef(false);
  const booted = useRef(false);
  // A shared thread is read from the top, like a document, until the visitor asks something
  // themselves; everything else follows the newest answer. Holds the shared turn count.
  const pinTop = useRef(0);
  const composer = useRef<HTMLTextAreaElement>(null);

  const last = turns[turns.length - 1];
  const reading = last && step < last.tools.length ? last.tools[step].target : null;
  const lastChat = [...turns].reverse().find((t) => t.chatId)?.chatId ?? null;

  const adopt = useCallback((next: Role) => {
    setRole(next);
    storeRole(next);
  }, []);

  const withIds = (drafts: (Draft | null)[]) => drafts.filter((d): d is Draft => d !== null).map((d) => ({ ...d, id: nextId.current++ }));

  const push = useCallback((draft: Draft, self = true): number => {
    const turn: Turn = { ...draft, id: nextId.current++ };
    // "Thanks" between two questions keeps the subject.
    if (draft.step.kind !== "social") earlier.current = draft.chatId && draft.kind === "chat" ? { question: draft.question, answer: draft.chatId } : undefined;
    setMenuOpen(false);
    setPanel(null);
    setTurns((all) => [...all, turn]);
    setStep(reducedMotion() ? Infinity : 0);
    if (draft.chatId) writeUrl(draft.chatId, null);
    if (!self) return turn.id;
    if (draft.chatId) track("answer", draft.chatId);
    if (draft.weak && draft.step.kind === "chat") sendFeedback(draft.question, "weak", draft.chatId ?? null);
    // A fit check means they are hiring for that role; a technical first question means an interview.
    if (draft.step.kind === "fit" && draft.step.terms.length) {
      adopt({ title: draft.step.title, terms: draft.step.terms, version: draft.step.version });
      setGuess("hiring");
    } else if (selfAsked.current === 0 && draft.chatId && chatById(draft.chatId)?.audience === "tech-lead") {
      setGuess((g) => g ?? "engineer");
    }
    // The "taking this further?" card shows once per visit, after three questions the visitor
    // asked themselves. A fit check already ends on "Set up a call", so it never adds a second ask.
    selfAsked.current += 1;
    if (!wrapSeen.current && selfAsked.current >= 3) {
      wrapSeen.current = true;
      try {
        sessionStorage.setItem(WRAP_KEY, "1");
      } catch {
        /* the card may show again next visit */
      }
      setWrapAfter(turn.id);
    }
    return turn.id;
  }, [adopt]);

  /** A fit turn from pasted text; the text is kept in memory for the opt-in deeper check. */
  const pushFit = useCallback(
    (posting: string) => {
      track("fit");
      postings.current.set(push(fitTurn(posting)), posting);
    },
    [push],
  );

  const runDeep = useCallback(
    async (turn: Turn) => {
      const posting = postings.current.get(turn.id);
      if (!posting || turn.step.kind !== "fit") return;
      const title = turn.step.title;
      if (deepRuns.current.has(turn.id)) return; // once per turn
      deepRuns.current.add(turn.id);
      setDeep((d) => ({ ...d, [turn.id]: "busy" }));
      const result = await runDeepCheck(posting);
      if (result) {
        setDeep((d) => ({ ...d, [turn.id]: "done" }));
        push(deepFitTurn(result, title), false);
      } else {
        setDeep((d) => ({ ...d, [turn.id]: "failed" }));
      }
    },
    [push],
  );

  const askChat = useCallback(
    (id: string, typed?: string) => {
      const chat = chatById(id);
      if (chat) push(chatTurn(chat, typed));
    },
    [push],
  );

  /** Scrolls to an answer already in the thread and marks it briefly. False when it isn't there. */
  const showTurn = (id: number | undefined) => {
    const el = id === undefined ? null : document.getElementById(`turn-${id}`);
    if (!el) return false;
    el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    el.classList.remove("is-flash");
    void el.offsetWidth;
    el.classList.add("is-flash");
    return true;
  };

  const ask = useCallback(
    (text: string) => {
      const q = text.trim();
      if (!q) return;
      if (selfAsked.current >= 1) track("followup", "typed");
      if (looksLikePosting(q)) return pushFit(q);
      // "Can I book a 30-minute call?" is a request, not a question: answer it and open the form.
      if (CALL_INTENT.test(q)) {
        sendFeedback(q, "asked", "contact");
        push(callTurn(q));
        return setPanel({ kind: "contact", intent: "call", minutes: minutesIn(q) });
      }
      setPending((p) => [...p, q]);
      routing.current = routing.current.then(async () => {
        const draft = await routeTyped(q, earlier.current);
        setPending((p) => p.slice(1));
        push(draft);
        // Only questions typed here count; shared links and history rebuild turns elsewhere.
        if (draft.kind === "unknown") sendFeedback(q, "miss", null);
        else if (!(draft.weak && draft.step.kind === "chat")) {
          sendFeedback(q, "asked", answerId(draft) ?? (draft.step.kind === "skill" || draft.step.kind === "social" ? draft.step.kind : null));
        }
      });
    },
    [push, pushFit],
  );

  // First visit state comes from the browser only after hydration, so the prerendered page and
  // the first client render match. Links: #t= replays a shared thread, ?chat= opens one answer,
  // ?q= asks a question typed on the home page, ?fit opens the fit check, ?file= opens a file.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    setMode(storedMode());
    setSaved(loadHistory());
    setChoice(loadChoice());
    const known = loadRole();
    if (known) {
      setRole(known);
      setGuess("hiring");
    }
    try {
      wrapSeen.current = sessionStorage.getItem(WRAP_KEY) === "1";
    } catch {
      /* no storage: the card can show once per page load */
    }
    const params = new URLSearchParams(location.search);
    const file = params.get("file");
    if (file && resolvable(file)) setOpenFile(file);

    const sharedSteps = threadFromHash(location.hash);
    if (sharedSteps.length) {
      const replayed = withIds(sharedSteps.map(rebuild));
      pinTop.current = replayed.length;
      setTurns(replayed);
      setShared(true);
      // A shared link usually reaches the person deciding; its fit check is their role too.
      setGuess("manager");
      const fit = [...sharedSteps].reverse().find((s) => s.kind === "fit");
      if (fit?.kind === "fit" && fit.terms.length) adopt({ title: fit.title, terms: fit.terms, version: fit.version });
      return;
    }
    const chat = params.get("chat");
    const opened = chat ? chatById(chat) : undefined;
    if (opened) {
      setTurns([{ ...chatTurn(opened), id: nextId.current++ }]);
      track("answer", opened.id);
    }
    const q = params.get("q");
    if (q?.trim()) ask(q);
    else if (params.has("fit")) setPanel({ kind: "fit" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every conversation with at least one answer is kept in this browser's history.
  useEffect(() => {
    if (turns.length) setSaved((list) => remember(list, convo, turns));
  }, [turns, convo]);

  // Plays the newest turn once: each "file read" line, then the answer.
  useEffect(() => {
    if (!last || step >= last.tools.length) return;
    const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? STEP_MS + 40 : STEP_MS);
    return () => clearTimeout(t);
  }, [last, step]);

  useLayoutEffect(() => {
    if (!pending.length && ((pinTop.current && turns.length === pinTop.current && !panel) || (!turns.length && !panel))) return;
    const thread = document.getElementById("thread");
    if (!thread) return;
    // An open form is what the visitor needs next: its top comes into view, with the reply line
    // just above it when there is one, so the form reads as the answer.
    // Otherwise the newest question goes to the top and its answer reads down from there, as in
    // other chat apps; a short answer simply ends at the bottom (the browser clamps the scroll).
    // Following the end instead hid a long answer's verdict, like a fit check on a phone.
    const form = panel && thread.querySelector<HTMLElement>(".ws-slot");
    const reply = form?.previousElementSibling?.querySelector<HTMLElement>(".ws-answer") ?? form;
    const waiting = thread.querySelectorAll<HTMLElement>(".ws-convo[aria-busy='true']");
    const newest = form ? null : (waiting[waiting.length - 1] ?? (last ? document.getElementById(`turn-${last.id}`) : null));
    const offset = (el: HTMLElement) => thread.scrollTop + el.getBoundingClientRect().top - thread.getBoundingClientRect().top - 16;
    const target = reply ?? newest;
    const top = target ? offset(target) : thread.scrollHeight;
    thread.scrollTo({ top, behavior: reducedMotion() ? "auto" : "smooth" });
  }, [turns.length, step, panel, pending.length]);

  useEffect(() => {
    document.title = last ? `${last.question} · Akram Ben Ghanem` : "Ask Akram Ben Ghanem's AI — Cited Q&A & Job Fit Check";
  }, [last]);

  // "/" jumps to the question box, as in most chat apps.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === "/" && !["TEXTAREA", "INPUT"].includes(target?.tagName ?? "")) {
        e.preventDefault();
        composer.current?.focus();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const chooseMode = (next: Mode) => {
    setMode(next);
    storeMode(next);
  };

  const startOver = (drafts: Turn[], id: string) => {
    setMenuOpen(false);
    setPanel(null);
    setExcluded(new Set());
    setWrapAfter(null);
    setShared(false);
    setStep(Infinity);
    setConvo(id);
    pinTop.current = 0;
    setTurns(drafts);
    writeUrl([...drafts].reverse().find((t) => t.chatId)?.chatId ?? null, null);
  };
  const newChat = () => startOver([], newConvo());
  const openSaved = (s: Saved) => startOver(withIds(decodeThread(s.thread).map(rebuild)), s.id);
  const clearSaved = () => {
    writeHistory([]);
    setSaved([]);
  };

  const fileOpener = useRef<HTMLElement | null>(null);
  const showFile = (path: string | null) => {
    setMenuOpen(false);
    if (path && !openFile) fileOpener.current = document.activeElement as HTMLElement | null;
    setOpenFile(path);
    writeUrl(lastChat, path);
    if (!path) requestAnimationFrame(() => fileOpener.current?.focus());
  };

  const toggleNote = (id: number) =>
    setExcluded((all) => {
      const next = new Set(all);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const copy = async (what: "note" | "link", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 2400);
    } catch {
      /* clipboard blocked: the note stays visible in the note menu to copy by hand */
    }
  };
  const note = () => noteText(turns, excluded, location.origin, { probes: mode === "deep", role });
  const copyNote = () => copy("note", note());
  const copyLink = () => copy("link", threadLink(location.origin, turns));
  const contact = (about?: string) => setPanel({ kind: "contact", about });
  const requestCall = () => setPanel({ kind: "contact", intent: "call" });
  const choose = (next: Choice) => {
    setChoice(next);
    storeChoice(next);
  };
  const forgetRole = () => {
    setRole(null);
    storeRole(null);
    setGuess((g) => (g === "hiring" ? null : g));
  };
  const compose = (c: Contact) => contactEmail(c, turns, excluded, location.origin);

  const isDone = (i: number) => i < turns.length - 1 || step >= turns[i].tools.length;
  const missed = turns.filter((t) => t.missed).length;
  const prefer: Audience = persona === "engineer" ? "tech-lead" : persona ? "recruiter" : MODES[mode].prefer;
  const picks = persona ? PERSONAS[persona].picks : [];

  // "Ask next" never offers what was already asked: the answer's own follow-ups first, then
  // unasked questions on the same topic.
  const asked = new Set(turns.map((t) => t.chatId).filter(Boolean));
  const nextFor = (turn: Turn) => {
    const own = turn.followUps.filter((id) => !asked.has(id));
    const topic = turn.chatId ? chatById(turn.chatId)!.topic : null;
    const siblings = topic ? chats.filter((c) => c.topic === topic && !asked.has(c.id) && !own.includes(c.id)).map((c) => c.id) : [];
    const list = [...own, ...siblings].slice(0, MODES[mode].followUps);
    // One suggestion for who is reading (the gaps for someone hiring, the depth for an engineer).
    const pick = turn.kind === "unknown" ? undefined : picks.find((id) => !asked.has(id) && !list.includes(id) && id !== turn.chatId);
    return pick ? [...list, pick] : list;
  };

  return (
    <div className={`ws${openFile ? " ws--file" : ""}${menuOpen ? " ws--menu" : ""}`}>
      <a className="skip" href="#thread">
        Skip to conversation
      </a>

      <aside className="ws-side" aria-label="Workspace">
        <div className="ws-brand">
          <a href="/" aria-label="Back to the résumé page">
            <img src="/a-logo.png" alt="" width={26} height={26} />
          </a>
          <span>Akram's workspace</span>
          <button type="button" className="ws-icon ws-close-menu" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <Icon name="x" size={18} />
          </button>
        </div>

        <button type="button" className="ws-new" onClick={newChat}>
          <Icon name="plus" size={16} />
          New chat
        </button>
        <button
          type="button"
          className="ws-browse"
          onClick={() => {
            setMenuOpen(false);
            setBrowsing(true);
          }}
        >
          <Icon name="search" size={15} />
          Browse questions
          <span className="ws-count">{chats.length}</span>
        </button>

        <nav className="ws-history" aria-label="Your chats">
          <h2>
            Your chats
            {saved.length > 0 && (
              <button type="button" className="ws-clear" onClick={clearSaved}>
                Clear
              </button>
            )}
          </h2>
          {saved.length ? (
            <ul>
              {saved.map((s) => (
                <li key={s.id}>
                  <button type="button" className="ws-chat" aria-current={s.id === convo ? "page" : undefined} onClick={() => openSaved(s)}>
                    {s.title}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ws-empty">Chats you start show up here. They stay in this browser.</p>
          )}
        </nav>

        <details className="ws-tree" open={mode === "deep" || Boolean(openFile) || undefined}>
          <summary className="ws-tree-head">
            <Icon name="chevronRight" size={14} className="ws-caret" />
            Sources
            <span className="ws-count">{files.length}</span>
          </summary>
          {tree.map((group) => {
            const items = (
              <ul>
                {group.paths.map((path) => (
                  <li key={path}>
                    <button
                      type="button"
                      className="ws-file"
                      aria-current={path === openFile ? "true" : undefined}
                      data-reading={reading === path || (reading?.endsWith("/") && path.startsWith(reading)) || undefined}
                      onClick={() => showFile(path)}
                    >
                      <Icon name="file" size={14} />
                      <span title={path}>{shortLabel(path)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            );
            return group.folder ? (
              <details key={group.folder} open={group.folder === "projects"}>
                <summary>
                  <Icon name="chevronRight" size={14} className="ws-caret" />
                  {FOLDER_NAMES[group.folder] ?? group.folder}
                </summary>
                {items}
              </details>
            ) : (
              <div key="root">{items}</div>
            );
          })}
        </details>

        <div className="ws-foot">
          <a href="/">
            <Icon name="arrowLeft" size={14} />
            Résumé page
          </a>
          <a href={versions.fullstack.pdf} download>
            <Icon name="download" size={14} />
            PDF
          </a>
        </div>
      </aside>

      <button type="button" className="ws-backdrop" aria-label="Close menu" tabIndex={-1} onClick={() => setMenuOpen(false)} />

      <main className={`ws-main${!turns.length && !shared && !panel ? " ws-main--empty" : ""}`}>
        <header className="ws-top">
          <button type="button" className="ws-icon ws-open-menu" onClick={() => setMenuOpen(true)} aria-label="Open your chats and files">
            <Icon name="menu" size={18} />
          </button>
          <p className="ws-title">{shared ? "Shared conversation" : turns.length ? turns[0].question : "New chat"}</p>
          <div className="ws-top-tools">
            {turns.length > 0 && (
              <NoteMenu
                count={noteTurns(turns, excluded).length}
                trimmed={excluded.size > 0}
                text={note}
                copied={copied}
                onCopyNote={copyNote}
                onCopyLink={copyLink}
                onContact={() => contact()}
              />
            )}
            <ModeMenu mode={mode} onChange={chooseMode} />
          </div>
        </header>

        <div id="thread" className="ws-thread" tabIndex={-1}>
          {shared && (
            <SharedBanner
              count={turns.length}
              hasFit={turns.some((t) => t.kind === "fit")}
              onStart={newChat}
              onCall={requestCall}
              onVerdict={() => showTurn([...turns].reverse().find((t) => t.kind === "fit")?.id)}
            />
          )}
          <BriefCard
            onFit={() => setPanel({ kind: "fit" })}
            compact={turns.length > 0 || pending.length > 0}
            starters={!turns.length && !pending.length && !panel ? ["strengths", "llm", "gaps", "available"] : undefined}
            onAsk={askChat}
          />

          {turns.map((turn, i) => (
            <Fragment key={turn.id}>
              <TurnView
                turn={turn}
                mode={mode}
                step={i === turns.length - 1 ? step : Infinity}
                next={nextFor(turn)}
                inNote={!excluded.has(turn.id)}
                onNote={() => toggleNote(turn.id)}
                onOpen={showFile}
                onAsk={askChat}
                onContact={contact}
                onBrowse={() => setBrowsing(true)}
                deep={postings.current.has(turn.id) ? { state: deep[turn.id], onRun: () => runDeep(turn) } : undefined}
                tags={roleTags(role, turn)}
                onCall={i === turns.length - 1 && persona && PERSONAS[persona].call && panel?.kind !== "contact" ? requestCall : undefined}
              />
              {turn.id === wrapAfter && isDone(i) && (
                <WrapCard missed={missed} copied={copied === "note"} onShare={copyNote} onContact={() => contact()} onClose={() => setWrapAfter(null)} />
              )}
            </Fragment>
          ))}

          {pending.map((q, i) => (
            <article key={`pending-${i}`} className="ws-convo" aria-busy="true">
              <p className="ws-msg-user">{q}</p>
              <div className="ws-msg-agent">
                <ul className="ws-tools" aria-label="Finding the answer">
                  <li className="is-running">
                    <Icon name="loader" size={14} className="ws-tool-icon" />
                    <span className="ws-tool-kind">Search</span>
                    <span className="ws-tool-target">prepared answers</span>
                  </li>
                </ul>
              </div>
            </article>
          ))}

          {panel?.kind === "fit" && <FitForm onSubmit={pushFit} onClose={() => setPanel(null)} />}
          {panel?.kind === "contact" && (
            <ContactForm
              key={`${panel.about ?? ""}${panel.intent ?? ""}${panel.minutes ?? ""}`}
              about={panel.about}
              intent={panel.intent}
              minutes={panel.minutes}
              role={role?.title ?? ""}
              compose={compose}
              onClose={() => setPanel(null)}
            />
          )}
        </div>

        <TailorMenu persona={persona} role={role} onChoose={choose} onForget={forgetRole} onFit={() => setPanel({ kind: "fit" })} />
        <Composer ref={composer} prefer={prefer} first={picks} onAsk={ask} onPick={askChat} onContact={() => contact()} />
      </main>

      {openFile && <FilePanel path={openFile} onOpen={showFile} onClose={() => showFile(null)} />}
      <BrowseDialog open={browsing} onClose={() => setBrowsing(false)} onAsk={askChat} />
    </div>
  );
}

/** Up and down arrows move between a menu's items, wrapping around. */
function arrowKeys(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  const at = items.indexOf(document.activeElement as HTMLElement);
  items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
}

/**
 * "Tailored for hiring: Senior Full-Stack Engineer · Change", above the question box: what the
 * page guessed about the reader, said out loud and easy to change or turn off.
 */
function TailorMenu({
  persona,
  role,
  onChoose,
  onForget,
  onFit,
}: {
  persona: Persona | null;
  role: Role | null;
  onChoose: (choice: Choice) => void;
  onForget: () => void;
  onFit: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const refocus = useCallback(() => button.current?.focus(), []);
  useDismiss(box, open, close, refocus);
  useEffect(() => {
    if (open) box.current?.querySelector<HTMLElement>('[aria-checked="true"], [role^="menuitem"]')?.focus();
  }, [open]);

  const line = tailoredLine(persona, role);
  if (!line) return null;
  const pick = (run: () => void) => () => {
    run();
    setOpen(false);
    button.current?.focus();
  };
  const options: [Choice, string][] = [...PERSONA_IDS.map((p): [Choice, string] => [p, PERSONAS[p].menu]), ["none", "Just looking around"]];

  return (
    <div className="ws-tailor ws-pop" ref={box}>
      <p>
        <span className="ws-tailor-line" title={line}>
          {line}
        </span>
        <button ref={button} type="button" className="ws-linkbtn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Change
        </button>
      </p>
      {open && (
        <div className="ws-popover ws-menu ws-popover--up" role="menu" aria-label="Who is this for?" onKeyDown={arrowKeys}>
          <p className="ws-pop-head">
            <strong>Who is this for?</strong>
            <span>This changes what is suggested next. The answers stay the same.</span>
          </p>
          {options.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={(persona ?? "none") === id}
              className="ws-menu-item"
              onClick={pick(() => onChoose(id))}
            >
              <span className="ws-menu-label">
                <strong>{label}</strong>
              </span>
              {(persona ?? "none") === id && <Icon name="check" size={16} className="ws-menu-check" />}
            </button>
          ))}
          {role ? (
            <button type="button" role="menuitem" className="ws-menu-item ws-menu-sub" onClick={pick(onForget)}>
              Forget the job posting “{role.title}”
            </button>
          ) : (
            <button type="button" role="menuitem" className="ws-menu-item ws-menu-sub" onClick={pick(onFit)}>
              Check fit against a job posting
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The chat app's model menu, asking the one thing that matters to a reader: their time. */
function ModeMenu({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const refocus = useCallback(() => button.current?.focus(), []);
  useDismiss(box, open, close, refocus);

  useEffect(() => {
    if (open) box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);

  return (
    <div className="ws-pop" ref={box}>
      <button
        ref={button}
        type="button"
        className="ws-topbtn ws-mode-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Time you have: ${MODES[mode].time}, ${MODES[mode].label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{MODES[mode].time}</span>
        <small>{MODES[mode].label}</small>
        <Icon name="chevronDown" size={14} />
      </button>
      {open && (
        <div className="ws-popover ws-menu" role="menu" aria-label="How much time do you have?" onKeyDown={arrowKeys}>
          <p className="ws-pop-head">
            <strong>How much time do you have?</strong>
            <span>Same answers either way. This sets how much of each one opens.</span>
          </p>
          {MODE_IDS.map((m) => (
            <button
              key={m}
              type="button"
              role="menuitemradio"
              aria-checked={m === mode}
              className="ws-menu-item"
              onClick={() => {
                onChange(m);
                setOpen(false);
                button.current?.focus();
              }}
            >
              <span className="ws-menu-label">
                <strong>{MODES[m].time}</strong>
                <small>{MODES[m].label}</small>
              </span>
              <span className="ws-menu-blurb">{MODES[m].blurb}</span>
              {m === mode && <Icon name="check" size={16} className="ws-menu-check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The recruiter's note: what they read, as plain text to paste into an ATS, or a link. */
function NoteMenu({
  count,
  trimmed,
  text,
  copied,
  onCopyNote,
  onCopyLink,
  onContact,
}: {
  count: number;
  trimmed: boolean;
  text: () => string;
  copied: "note" | "link" | null;
  onCopyNote: () => void;
  onCopyLink: () => void;
  onContact: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const trigger = useRef<HTMLButtonElement>(null);
  // Escape returns focus to the Note button, as the mode menu does.
  const refocus = useCallback(() => trigger.current?.focus(), []);
  useDismiss(box, open, close, refocus);
  const id = useId();

  return (
    <div className="ws-pop" ref={box}>
      <button ref={trigger} type="button" className="ws-topbtn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="listChecks" size={15} />
        <span className="ws-topbtn-label">Note</span>
        <span className="ws-badge" aria-label={`${count} ${count === 1 ? "answer" : "answers"}`}>
          {count}
        </span>
      </button>
      {open && (
        <div className="ws-popover ws-note-pop" role="dialog" aria-labelledby={id}>
          <p className="ws-pop-head">
            <strong id={id}>Your note</strong>
            <span>
              {trimmed ? "The answers you kept, plus anything still open." : "Everything you asked, ready to paste into your ATS or Slack."} Use “In note” under an answer to leave it out.
            </span>
          </p>
          <pre className="ws-note-text">{text()}</pre>
          <div className="ws-actions">
            {/* Opening the note puts focus on its main action. */}
            <button type="button" className="ws-btn ws-btn--primary" autoFocus onClick={onCopyNote}>
              <Icon name={copied === "note" ? "check" : "copy"} size={15} />
              {copied === "note" ? "Copied" : "Copy note"}
            </button>
            <button type="button" className="ws-btn" onClick={onCopyLink}>
              <Icon name={copied === "link" ? "check" : "arrowUpRight"} size={15} />
              {copied === "link" ? "Link copied" : "Copy link"}
            </button>
          </div>
          <button
            type="button"
            className="ws-linkbtn"
            onClick={() => {
              setOpen(false);
              onContact();
            }}
          >
            Or send it to Akram
          </button>
        </div>
      )}
    </div>
  );
}

/** Every prepared question, grouped, in one place instead of a long sidebar. */
function BrowseDialog({ open, onClose, onAsk }: { open: boolean; onClose: () => void; onAsk: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const id = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const pick = (chatId: string) => {
    onClose();
    setQuery("");
    onAsk(chatId);
  };
  const item = (c: Chat) => (
    <li key={c.id}>
      <button type="button" className="ws-q" onClick={() => pick(c.id)}>
        {c.title}
      </button>
    </li>
  );
  const found = query.trim() ? suggest(query, chats.length).map((s) => s.chat) : null;

  return (
    <dialog
      ref={dialog}
      className="ws-dialog"
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className="ws-dialog-inner">
        <div className="ws-card-head">
          <strong id={id}>Browse questions</strong>
          <button type="button" className="ws-icon" onClick={onClose} aria-label="Close">
            <Icon name="x" size={16} />
          </button>
        </div>
        <input
          className="ws-field"
          type="search"
          placeholder="Filter questions…"
          aria-label="Filter questions"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="ws-dialog-body">
          {found ? (
            found.length ? (
              <ul>{found.map(item)}</ul>
            ) : (
              <p className="ws-empty">No prepared question matches. Ask it in the chat anyway: it will say plainly if it isn't on record.</p>
            )
          ) : (
            TOPICS.map((t) => (
              <section key={t.id}>
                <h3>{t.label}</h3>
                <ul>{chats.filter((c) => c.topic === t.id).map(item)}</ul>
              </section>
            ))
          )}
        </div>
      </div>
    </dialog>
  );
}

const Composer = forwardRef<
  HTMLTextAreaElement,
  { prefer: Audience; first: string[]; onAsk: (text: string) => void; onPick: (id: string) => void; onContact: () => void }
>(function Composer({ prefer, first, onAsk, onPick, onContact }, ref) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const field = useRef<HTMLTextAreaElement | null>(null);

  const multiline = query.includes("\n") || query.length > 120;
  const results: Suggestion[] = multiline
    ? []
    : query.trim()
      ? suggest(query, 5)
      : [...new Set([...first, ...[...SUGGESTED].sort((a, b) => Number(chatById(b)!.audience === prefer) - Number(chatById(a)!.audience === prefer))])]
          .slice(0, 5)
          .map((id) => ({ chat: chatById(id)!, terms: new Set<string>() }));

  const setRefs = (el: HTMLTextAreaElement | null) => {
    field.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) ref.current = el;
  };

  // Grows with what is typed or pasted, up to a few lines.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [query]);

  const reset = () => {
    setQuery("");
    setOpen(false);
    setActive(-1);
  };

  const submit = () => {
    const picked = active >= 0 && open ? results[active] : undefined;
    if (picked) {
      if (query.trim()) sendFeedback(query, "asked", picked.chat.id);
      reset();
      return onPick(picked.chat.id);
    }
    if (!query.trim()) return;
    if (!multiline && !results.length) sendFeedback(query, "nosuggest", null);
    onAsk(query);
    reset();
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, -1));
    } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="ws-composer">
      {open && results.length > 0 && (
        <div className="ws-results">
          <ul id={listId} role="listbox" aria-label="Prepared questions">
            {results.map(({ chat: c, terms }, i) => (
              <li
                key={c.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (query.trim()) sendFeedback(query, "asked", c.id);
                  reset();
                  onPick(c.id);
                }}
              >
                <Icon name="search" size={14} />
                <span>
                  {highlight(c.title, terms).map((part, j) => (part.hit ? <mark key={j}>{part.text}</mark> : part.text))}
                </span>
                <small>{topicOf(c.topic).short}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="ws-box">
        <textarea
          ref={setRefs}
          rows={1}
          aria-controls={open && results.length > 0 ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          aria-label="Ask about Akram's work, or paste a job posting"
          placeholder="Ask anything, or paste a job…"
          value={query}
          onChange={(e) => {
            if (e.target.value.trim()) trackAskType("agent");
            setQuery(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => {
            trackAskFocus("agent");
            setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
        />
        <button type="button" className="ws-send" aria-label="Ask" disabled={!query.trim() && active < 0} onClick={submit}>
          <Icon name="arrowUp" size={18} />
        </button>
      </div>
      <p className="ws-note">
        What isn't in my record is marked “not on record”. Questions you type are saved, without any personal data, so I can improve these answers.{" "}
        <button type="button" className="ws-linkbtn" onClick={onContact}>
          Message me
        </button>
      </p>
    </div>
  );
});

function FilePanel({ path, onOpen, onClose }: { path: string; onOpen: (path: string) => void; onClose: () => void }) {
  const file = fileByPath(path);
  const folder = !file ? files.filter((f) => f.path.startsWith(path)) : [];
  const closeButton = useRef<HTMLButtonElement>(null);

  // Opening a file moves focus into the panel, so keyboard users land where the content is.
  useEffect(() => closeButton.current?.focus(), [path]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside className="ws-panel" aria-label={`File ${path}`}>
      <header>
        <Icon name="file" size={14} />
        <span className="ws-panel-path" title={path}>
          {fileLabel(path)}
        </span>
        <button ref={closeButton} type="button" className="ws-icon" onClick={onClose} aria-label="Close file">
          <Icon name="x" size={18} />
        </button>
      </header>
      <div className="ws-doc">
        {file?.href ? (
          <div className="ws-pdf">
            <p>A one-page PDF résumé.</p>
            <div>
              <a className="button button--primary" href={file.href} download>
                <Icon name="download" size={16} />
                Download
              </a>
              <a className="button" href={file.href}>
                Open
              </a>
            </div>
          </div>
        ) : file?.body ? (
          <Markdown text={file.body} onOpen={onOpen} />
        ) : (
          <ul className="ws-folder">
            {folder.map((f) => (
              <li key={f.path}>
                <button type="button" className="cite" onClick={() => onOpen(f.path)}>
                  {f.path}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
