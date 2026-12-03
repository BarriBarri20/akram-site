import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Icon } from "./icons.tsx";
import { ChessSection } from "./Chess.tsx";
import { RoughMark } from "./RoughMark.tsx";
import { switchPage, track, trackAskFocus, trackAskType } from "./agent/feedback.ts";
import { SITE, VERSION_IDS, pageTitle, versionFromPath, versions, type VersionId } from "./versions.ts";
import {
  earlier,
  education,
  extras,
  habitOrder,
  habits,
  picks,
  profile,
  projectOrder,
  projects,
  skills,
  type Pick,
  type Project,
} from "./data.ts";

// Drop a screenshot named after a project id (e.g. src/shots/mouraqib.png) and its row picks it up.
const shotFiles = import.meta.glob<string>("./shots/*.{png,jpg,jpeg,webp}", { eager: true, import: "default" });
const shotFor = (id: string) =>
  Object.entries(shotFiles).find(([file]) => file.split("/").pop()?.replace(/\.\w+$/, "") === id)?.[1];

const byId = (id: string) => projects.find((p) => p.id === id)!;
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const HERO_ACCENT = "rgba(74, 222, 128, 0.78)";
const PROJECT_ACCENT: Record<string, string> = {
  lakrimosa: "#c4b5fd",
  shopa: "#60a5fa",
  mouraqib: "#fb923c",
  haier: "#e4e4e7",
};
const PROJECT_HIGHLIGHT: Record<string, string> = {
  lakrimosa: "Full-length films, not 8-second clips.",
  shopa: "turns stream comments into orders",
  mouraqib: "automatic routing to sub-contractors",
  haier: "the whole hiring platform",
};
const SECTION_IDS = ["projects", "work", "skills", "chess", "contact"] as const;
type SectionId = (typeof SECTION_IDS)[number];

/** Tracks which page section is currently in view for the sticky nav compass. */
function useActiveSection(): SectionId | null {
  const [active, setActive] = useState<SectionId | null>(null);

  useEffect(() => {
    const visible = new Set<SectionId>();

    const pick = () => {
      if (window.scrollY < 160) {
        setActive(null);
        return;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 48) {
        setActive("contact");
        return;
      }
      const next = SECTION_IDS.find((id) => visible.has(id)) ?? null;
      if (next) setActive(next);
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                const id = entry.target.id as SectionId;
                if (entry.isIntersecting) visible.add(id);
                else visible.delete(id);
              }
              pick();
            },
            { rootMargin: "-25% 0px -60% 0px" },
          )
        : null;

    if (observer) {
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      }
    }

    addEventListener("scroll", pick, { passive: true });
    return () => {
      observer?.disconnect();
      removeEventListener("scroll", pick);
    };
  }, []);

  return active;
}

/** The version arrives as a prop, so the same code also renders on the server.
 * The URL stays the only state: links share, reload and walk with Back. */
function useVersion(initial: VersionId) {
  const [version, setVersion] = useState(initial);

  useEffect(() => {
    const onPop = () => {
      switchPage(location.pathname);
      setVersion(versionFromPath(location.pathname));
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const v = versions[version];
    const url = `${SITE}${v.path === "/" ? "/" : v.path}`;
    document.title = pageTitle(v);
    document.querySelector('meta[name="description"]')?.setAttribute("content", v.description);
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
  }, [version]);

  const choose = (next: VersionId) => {
    if (next === version) return;
    history.pushState(null, "", versions[next].path);
    switchPage(versions[next].path);
    const apply = () => flushSync(() => setVersion(next));
    if (document.startViewTransition && !prefersReducedMotion()) document.startViewTransition(apply);
    else apply();
  };

  return [version, choose] as const;
}

export function App({ initialVersion }: { initialVersion: VersionId }) {
  const [v, choose] = useVersion(initialVersion);
  const activeSection = useActiveSection();
  const meta = versions[v];

  const goTo = (id: VersionId) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    choose(id);
  };

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>

      <header className="nav-wrap">
        <nav className="nav" aria-label="Main">
          <a className="nav-logo" href={meta.path} aria-label={`${profile.name}, home`}>
            <img src="/a-logo.png" alt="" width={28} height={28} />
          </a>
          <ul className="nav-links">
            <li><a href="#projects" aria-current={activeSection === "projects" ? "location" : undefined}>Projects</a></li>
            <li><a href="#work" aria-current={activeSection === "work" ? "location" : undefined}>How I work</a></li>
            <li><a href="#skills" aria-current={activeSection === "skills" ? "location" : undefined}>Skills</a></li>
            <li><a href="#chess" aria-current={activeSection === "chess" ? "location" : undefined}>Chess</a></li>
            <li><a href="#contact" aria-current={activeSection === "contact" ? "location" : undefined}>Contact</a></li>
          </ul>
          {/* The chat is one tap away on every screen size, next to the résumé. */}
          <a className="nav-ask" href="/agent" data-agent-entry="nav">
            Ask AI
          </a>
          <a className="nav-pdf" href={meta.pdf} download>
            <Icon name="download" size={16} />
            <span>Résumé</span>
          </a>
        </nav>
      </header>

      <main id="main" className="page">
        <section className="note" aria-labelledby="hello">
          <h1 id="hello">Hi, I'm {profile.name}.</h1>
          <p className="status">
            <span className="vt" style={vt("title")}>{meta.title}</span>
            <span aria-hidden="true"> · </span>
            <a className="status-link" href="#lakrimosa">creator of Lakrimosa</a>
            <span aria-hidden="true"> · </span>
            <LocalPlace place={profile.place} />
            <span aria-hidden="true"> · </span>
            remote or relocation
            <span aria-hidden="true"> · </span>
            <span className="available">
              <RoughMark
                color={HERO_ACCENT}
                strokeWidth={1.45}
                padding={[6, 12]}
                iterations={2}
                delay={550}
                duration={720}
                repositionKey={v}
              >
                available Jan 2027
              </RoughMark>
            </span>
          </p>

          <AskCard />

          <div className="picks-head">
            <h2>Selected work</h2>
            <a href="#projects">
              Case studies
              <Icon name="chevronDown" size={14} />
            </a>
          </div>

          <ol className="picks">
            {picks[v].map((pick, i) => (
              <PickItem key={i} pick={pick} index={i} version={v} />
            ))}
          </ol>

          <Actions v={v} spot="hero" />

          {/* One identity leads; the role-specific versions stay one quiet click away. */}
          <p className="other-roles">
            <span>{v === "fullstack" ? "Hiring for something more specific?" : `My ${versions[v].label.toLowerCase()} résumé. Also:`}</span>
            {VERSION_IDS.filter((id) => id !== v).map((id) => (
              <a key={id} href={versions[id].path} onClick={goTo(id)}>
                {id === "fullstack" ? "Full-stack (main)" : versions[id].label}
              </a>
            ))}
          </p>
        </section>

        <section id="projects" className="section" aria-labelledby="projects-title">
          <h2 id="projects-title">Projects I worked on</h2>
          <p className="lede">
            At{" "}
            <a href="https://pingoware.com" target="_blank" rel="noopener noreferrer">
              Pingoware
            </a>
            , Aug 2023 to Oct 2026: remote, full-time from Feb 2024, in a small team (me working with an AI assistant, plus interns at times) reporting to the CTO. Plus my own open source.
          </p>
          <ul className="rows">
            {projectOrder[v].map((id) => (
              <ProjectRow key={id} project={byId(id)} v={v} />
            ))}
          </ul>
        </section>

        <section id="work" className="section" aria-labelledby="work-title">
          <h2 id="work-title">How I work</h2>
          <ul className="habits">
            {habitOrder[v].map((id) => {
              const h = habits.find((x) => x.id === id)!;
              return (
                <li key={id} className="habit" style={vt(`habit-${id}`)}>
                  <Icon name={h.icon} size={20} className="habit-icon" />
                  <div>
                    <h3>{h.title}</h3>
                    <p>{h.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section id="skills" className="section" aria-labelledby="skills-title">
          <h2 id="skills-title">Skills</h2>
          <dl className="skills" style={vt("skills")}>
            {skills[v].map((s) => (
              <div key={s.label} className="skill">
                <dt>{s.label}</dt>
                <dd>{s.items}</dd>
              </div>
            ))}
          </dl>
        </section>

        <ChessSection />

        <section className="section two-col" aria-label="Earlier experience and education">
          <div>
            <h2>Before Pingoware</h2>
            <ul className="plain">
              {earlier.map((e) => (
                <li key={e.where}>
                  <h3>
                    {e.title}, <span>{e.where}</span>
                  </h3>
                  <p className="when">{e.when}</p>
                  <p>{e.text}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2>Education</h2>
            <ul className="plain">
              {education.map((e) => (
                <li key={e.title}>
                  <h3>{e.title}</h3>
                  <p className="when">
                    {e.where} · {e.when}
                  </p>
                  {e.text && <p>{e.text}</p>}
                </li>
              ))}
            </ul>
            <dl className="extras">
              {extras.map((x) => (
                <div key={x.label}>
                  <dt>{x.label}</dt>
                  <dd>{x.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer id="contact" className="contact page">
        <h2>Let's talk</h2>
        <p>
          {profile.motto} Email is the fastest way to reach me; I answer in English, French or Arabic.
        </p>
        <Actions v={v} spot="footer" />
        <p className="all-pdfs">
          <span>This page for another role:</span>
          {VERSION_IDS.map((id) => (
            <a key={id} href={versions[id].path} aria-current={id === v ? "page" : undefined} onClick={goTo(id)}>
              {versions[id].label}
            </a>
          ))}
        </p>
        <p className="all-pdfs">
          <span>Every version as a one-page PDF:</span>
          {VERSION_IDS.map((id) => (
            <a key={id} href={versions[id].pdf} download>
              {versions[id].label}
            </a>
          ))}
        </p>
        <p className="fineprint">
          The facts are the same in every version. Only the order and emphasis change.{" "}
          <a href="/llms.txt">AI assistants: this whole site in plain text</a>.
        </p>
      </footer>

    </>
  );
}

function LocalPlace({ place }: { place: string }) {
  const [time, setTime] = useState("");

  useEffect(() => {
    const format = () =>
      `${new Intl.DateTimeFormat("en-US", {
        timeZone: "Africa/Tunis",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(new Date())} · UTC+1`;
    setTime(format());
    const id = window.setInterval(() => setTime(format()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="place" tabIndex={time ? 0 : undefined}>
      {place}
      {time && (
        <span className="place-tip" role="tooltip" aria-hidden="true">
          {time}
        </span>
      )}
    </span>
  );
}

function AskCard() {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <section className="ask" aria-labelledby="ask-title">
      <div className="ask-head">
        <h2 id="ask-title" className="ask-title">Ask my AI</h2>
        <span className="ask-meta">zero-hallucination · cited · no signup</span>
      </div>
      <p id="ask-note" className="ask-note">
        Reviewed, cited answers from my record—never generated live or hallucinated. Ask anything, or paste a job description for an instant fit check.
      </p>
      <form className="ask-form" action="/agent" method="get" aria-labelledby="ask-title" data-agent-entry="question">
        <label className="sr-only" htmlFor="ask-q">Ask a question about my work</label>
        <input
          ref={inputRef}
          id="ask-q"
          className="ask-input"
          type="text"
          name="q"
          aria-describedby="ask-note"
          required
          pattern={String.raw`.*\S.*`}
          autoComplete="off"
          enterKeyHint="send"
          maxLength={300}
          placeholder="Ask about my stack, Mouraqib, salary, or paste a job…"
          onFocus={() => trackAskFocus("home")}
          onChange={(e) => {
            if (e.target.value.trim()) trackAskType("home");
          }}
          onInvalid={() => track("ask_submit_empty", "home")}
        />
        <button className="ask-submit" type="submit">
          <span>Ask</span>
          <Icon name="arrowUp" size={15} />
        </button>
      </form>
      <div className="ask-tries">
        <span className="ask-tries-label">Try:</span>
        <a href="/agent?chat=strengths" data-agent-entry="suggestion-strengths">What are you strongest at?</a>
        <a href="/agent?chat=llm" data-agent-entry="suggestion-llm">What have you shipped with LLMs?</a>
        <a href="/agent?chat=gaps" data-agent-entry="suggestion-gaps">Where are the gaps?</a>
        <a className="ask-fit" href="/agent?fit" data-agent-entry="fit">Check job fit</a>
      </div>
    </section>
  );
}

function PickItem({ pick, index, version }: { pick: Pick; index: number; version: VersionId }) {
  const project = byId(pick.project);
  const [paused, setPaused] = useState(false);

  return (
    <li style={vt(`pick-${index}`)}>
      <a
        className="pick"
        href={`#${project.id}`}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <img className="pick-logo" src={project.logo} alt="" width={24} height={24} />
        <span className="pick-name">
          <RoughMark
            type="underline"
            color={PROJECT_ACCENT[project.id] ?? "#e4e4e7"}
            strokeWidth={1.6}
            padding={[0, 1]}
            iterations={1}
            delay={0}
            duration={300}
            active={paused}
          >
            {project.name}
          </RoughMark>
        </span>
        <span className="pick-sub">
          <span className="pick-outcome">{pick.outcome}</span>
          <PickProof proof={pick.proof} proofs={pick.proofs} index={index} paused={paused} version={version} />
        </span>
        <Icon name="chevronDown" size={16} className="pick-go" />
      </a>
    </li>
  );
}

function PickProof({
  proof,
  proofs,
  index,
  paused,
  version,
}: {
  proof: string;
  proofs?: string[];
  index: number;
  paused: boolean;
  version: VersionId;
}) {
  const list = proofs?.length ? proofs : [proof];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [version, proof]);

  useEffect(() => {
    if (paused || list.length <= 1 || prefersReducedMotion()) return;
    // Quick enough to show several proofs while scanning, slow enough to read each one.
    const first = 1800 + index * 500;
    const every = 4200;
    let intervalId: number | undefined;
    const startId = window.setTimeout(() => {
      setIdx((n) => (n + 1) % list.length);
      intervalId = window.setInterval(() => {
        setIdx((n) => (n + 1) % list.length);
      }, every);
    }, first);
    return () => {
      window.clearTimeout(startId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [paused, list.length, index, version]);

  const active = list[idx % list.length] ?? proof;
  return (
    <span className="pick-proof">
      <span key={active} className="pick-proof-text">
        {active}
      </span>
    </span>
  );
}

function Actions({ v, spot }: { v: VersionId; spot: "hero" | "footer" }) {
  const meta = versions[v];
  const [copied, setCopied] = useState(false);
  const subject = encodeURIComponent(`About ${meta.article} ${meta.role} role`);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked: the mailto button still works.
    }
  };

  return (
    <div className="actions">
      <a className="button button--primary" href={meta.pdf} download>
        <Icon name="download" size={16} />
        {meta.label} résumé, PDF
      </a>
      <a className="button" href={`mailto:${profile.email}?subject=${subject}`}>
        <Icon name="mail" size={16} />
        Email me
      </a>
      {profile.booking && (
        <a className="button" href={profile.booking} data-booking-spot={spot} target="_blank" rel="noopener noreferrer">
          <Icon name="calendar" size={16} />
          Book a call
        </a>
      )}
      <span className="copy-wrap">
        <button type="button" className="icon-button" onClick={copy} aria-label="Copy email address">
          <Icon name={copied ? "check" : "copy"} size={18} />
        </button>
        <span className={`copy-tip${copied ? " is-shown" : ""}`} aria-hidden="true">
          Copied
        </span>
      </span>
      <span className="sr-only" aria-live="polite">
        {copied ? "Email address copied" : ""}
      </span>
      <a className="icon-button" href={profile.github} target="_blank" rel="me noopener noreferrer" aria-label="GitHub">
        <Icon name="github" size={18} />
      </a>
      <a className="icon-button" href={profile.linkedin} target="_blank" rel="me noopener noreferrer" aria-label="LinkedIn">
        <Icon name="linkedin" size={18} />
      </a>
      <a className="icon-button" href={profile.x} target="_blank" rel="me noopener noreferrer" aria-label="X">
        <Icon name="xLogo" size={17} />
      </a>
    </div>
  );
}

function highlightPhrase(text: string, phrase: string | undefined, color: string, version: VersionId) {
  if (!phrase) return text;
  const idx = text.indexOf(phrase);
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <RoughMark
        type="underline"
        color={color}
        strokeWidth={1.35}
        padding={[0, 1]}
        iterations={1}
        delay={120}
        duration={650}
        onView
        repositionKey={version}
      >
        {phrase}
      </RoughMark>
      {text.slice(idx + phrase.length)}
    </>
  );
}

function ProjectRow({ project, v }: { project: Project; v: VersionId }) {
  const lead = project.lead[v].map((id) => project.points.find((p) => p.id === id)!);
  const [first, ...otherLead] = lead;
  const folded = [...otherLead, ...project.points.filter((p) => !project.lead[v].includes(p.id))];
  const shot = shotFor(project.id);
  const accent = PROJECT_ACCENT[project.id] ?? "#e4e4e7";

  return (
    <li id={project.id} className={`row${shot ? " row--shot" : ""}`} style={vt(`row-${project.id}`)}>
      <div className="row-body">
        <div className="row-head">
          <img className="row-logo" src={project.logo} alt="" width={32} height={32} />
          <div>
            <h3 className="row-title">
              <span className="row-name">{project.name}</span>
            </h3>
            <p className="row-what">
              {project.what}&nbsp;· {project.role}
            </p>
          </div>
        </div>
        {first && (
          <ul className="points points--lead">
            <li>{highlightPhrase(first.text, PROJECT_HIGHLIGHT[project.id], accent, v)}</li>
          </ul>
        )}
        {shot && <Shot src={shot} name={project.name} />}
        <div className="row-actions">
          {folded.length > 0 && (
            <details className="fold">
              <summary>
                <Icon name="chevronRight" size={14} className="fold-chevron" />
                Engineering details
                <span className="fold-count">+{folded.length}</span>
              </summary>
              <ul className="points">
                {folded.map((p) => (
                  <li key={p.id}>{p.text}</li>
                ))}
              </ul>
            </details>
          )}
          {project.links?.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="row-link">
              {l.text}
              <Icon name={l.icon} size={14} />
            </a>
          ))}
        </div>
        <p className="row-foot">
          <span className="stack">{project.stack.join(" · ")}</span>
        </p>
      </div>
    </li>
  );
}

function Shot({ src, name }: { src: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="shot" onClick={() => setOpen(true)} aria-label={`Enlarge ${name} screenshot`}>
        <img src={src} alt={`${name} screenshot`} loading="lazy" />
      </button>
      {open && (
        <dialog
          className="lightbox"
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onClose={() => setOpen(false)}
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <button type="button" className="lightbox-close" onClick={() => setOpen(false)} aria-label="Close preview">
            Esc
          </button>
          <img src={src} alt={`${name} screenshot`} />
        </dialog>
      )}
    </>
  );
}

/** Names a block for view transitions, so it moves or cross-fades on its own when the version changes. */
function vt(name: string): CSSProperties {
  return { viewTransitionName: name } as CSSProperties;
}
