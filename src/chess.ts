// Live ratings for the two public chess accounts in data.ts. Read from each site's own public API
// when the chess section is seen, cached for a few hours, and never copied into the source: a
// rating written down here would be wrong within a week. If a site is unreachable, its card keeps
// the profile link and its stable facts, and says nothing it cannot back up.
import { chess } from "./data.ts";

export type ChessStats = {
  /** Current ratings, in the order shown. */
  ratings: { label: string; value: number }[];
  games?: number;
  hours?: number;
  puzzles?: number;
  puzzlePeak?: number;
};

export type ChessProfileId = (typeof chess.profiles)[number]["id"];
export type ChessSnapshot = Partial<Record<ChessProfileId, ChessStats>>;

const API: Record<ChessProfileId, string> = {
  chesscom: "https://api.chess.com/pub/player/gmlakreme/stats",
  lichess: "https://lichess.org/api/user/akrambgh",
};

const CACHE_KEY = "chess-stats-v1";
const CACHE_MS = 6 * 60 * 60 * 1000;

type Json = Record<string, unknown>;
const obj = (value: unknown): Json | undefined =>
  value && typeof value === "object" ? (value as Json) : undefined;
const at = (value: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((current, key) => obj(current)?.[key], value);
const number = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

function readCache(): ChessSnapshot | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as { at?: unknown; stats?: ChessSnapshot };
    if (typeof cached.at !== "number" || Date.now() - cached.at > CACHE_MS) return null;
    return cached.stats ?? null;
  } catch {
    return null;
  }
}

function writeCache(stats: ChessSnapshot) {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), stats }));
    }
  } catch {
    /* storage blocked: the next visit simply reads the sites again */
  }
}

async function fetchJson(url: string, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

function fromChessCom(data: unknown): ChessStats | undefined {
  const ratings = [
    { label: "Rapid", value: number(at(data, "chess_rapid", "last", "rating")) },
    { label: "Blitz", value: number(at(data, "chess_blitz", "last", "rating")) },
    { label: "Bullet", value: number(at(data, "chess_bullet", "last", "rating")) },
  ].filter((r): r is { label: string; value: number } => r.value !== undefined);
  if (!ratings.length) return undefined;
  const games = ["chess_daily", "chess_rapid", "chess_blitz", "chess_bullet"].reduce((total, key) => {
    const record = obj(at(data, key, "record"));
    return total + (number(record?.win) ?? 0) + (number(record?.loss) ?? 0) + (number(record?.draw) ?? 0);
  }, 0);
  return {
    ratings,
    games: games || undefined,
    puzzlePeak: number(at(data, "tactics", "highest", "rating")),
  };
}

function fromLichess(data: unknown): ChessStats | undefined {
  const ratings = [
    { label: "Rapid", value: number(at(data, "perfs", "rapid", "rating")) },
    { label: "Blitz", value: number(at(data, "perfs", "blitz", "rating")) },
    { label: "Bullet", value: number(at(data, "perfs", "bullet", "rating")) },
  ].filter((r): r is { label: string; value: number } => r.value !== undefined);
  if (!ratings.length) return undefined;
  const seconds = number(at(data, "playTime", "total"));
  return {
    ratings,
    games: number(at(data, "count", "all")),
    hours: seconds ? Math.round(seconds / 3600) : undefined,
    puzzles: number(at(data, "perfs", "puzzle", "games")),
  };
}

async function fetchAll(): Promise<ChessSnapshot> {
  const controller = new AbortController();
  // A visitor should never watch a card spin because one site is slow to answer.
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const [chesscom, lichess] = await Promise.all([
      fetchJson(API.chesscom, controller.signal).catch(() => undefined),
      fetchJson(API.lichess, controller.signal).catch(() => undefined),
    ]);
    const stats: ChessSnapshot = {};
    const cc = fromChessCom(chesscom);
    const lc = fromLichess(lichess);
    if (cc) stats.chesscom = cc;
    if (lc) stats.lichess = lc;
    if (cc || lc) writeCache(stats);
    return stats;
  } finally {
    clearTimeout(timer);
  }
}

let inflight: Promise<ChessSnapshot> | null = null;

/** Both accounts' live numbers, from the session cache when fresh. Never throws. */
export function loadChessStats(): Promise<ChessSnapshot> {
  const cached = readCache();
  if (cached) return Promise.resolve(cached);
  // React Strict Mode mounts effects twice in development; share the one request.
  if (!inflight) {
    inflight = fetchAll().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}
