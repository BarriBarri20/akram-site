// The chess block: two public profiles, with current ratings read from each site only when the
// section comes near the viewport. Before (or without) a network, the cards still stand on their
// own: the site, the handle, the year opened, and a link to the profile.
import { useEffect, useRef, useState } from "react";
import { chess } from "./data.ts";
import { loadChessStats, type ChessSnapshot, type ChessStats } from "./chess.ts";
import { Icon } from "./icons.tsx";

const nf = new Intl.NumberFormat("en-US");
const fmt = (value: number) => nf.format(value);

const meta = (stats: ChessStats | undefined): string[] => {
  if (!stats) return [];
  const out: string[] = [];
  if (stats.games) out.push(`${fmt(stats.games)} games`);
  if (stats.hours) out.push(`${fmt(stats.hours)} h played`);
  if (stats.puzzles) out.push(`${fmt(stats.puzzles)} puzzles`);
  if (stats.puzzlePeak) out.push(`puzzle peak ${fmt(stats.puzzlePeak)}`);
  return out;
};

export function ChessSection() {
  const [stats, setStats] = useState<ChessSnapshot | null>(null);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    let alive = true;
    const start = () => {
      loadChessStats()
        .then((next) => {
          if (alive) setStats(next);
        })
        .catch(() => {
          /* the profile links stay; no error to show */
        });
    };
    const el = section.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      start();
      return () => {
        alive = false;
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        start();
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, []);

  return (
    <section id="chess" className="section" aria-labelledby="chess-title" ref={section}>
      <h2 id="chess-title">Chess</h2>
      <p className="lede">{chess.note}</p>
      <ul className="chess-cards">
        {chess.profiles.map((profile) => {
          const account = stats?.[profile.id];
          const facts = meta(account);
          return (
            <li key={profile.id} className="chess-card">
              <div className="chess-head">
                <h3 className="chess-title">
                  <Icon name="pawn" size={18} className="chess-icon" />
                  {profile.site}
                </h3>
                <p className="chess-handle">
                  @{profile.handle} · since {profile.since}
                </p>
              </div>
              {account && (
                <dl className="chess-stats">
                  {account.ratings.map((rating) => (
                    <div key={rating.label} className="chess-stat">
                      <dt>{rating.label}</dt>
                      <dd>{fmt(rating.value)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {account && facts.length > 0 && (
                <p className="chess-meta">
                  {facts.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </p>
              )}
              <a className="chess-play" href={profile.href} target="_blank" rel="noopener noreferrer">
                {chess.challenge}
                <Icon name="arrowUpRight" size={14} />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
