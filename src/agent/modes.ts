// The chat app's "model menu", re-cut for a reader in a hurry: the visitor says how much time they
// have, and that decides how much of each prepared answer opens. The words never change, only how
// much is shown, so nothing here can make a claim the answers don't already make.
import type { Audience } from "./chats.ts";

export type Mode = "quick" | "prep" | "deep";

// The time is the name everywhere (chips, header, menu); the label only describes it.
export const MODES: Record<Mode, { label: string; time: string; blurb: string; prefer: Audience; followUps: number }> = {
  quick: { label: "Skim", time: "2 min", blurb: "One line per answer. Open the details when you want them.", prefer: "recruiter", followUps: 1 },
  prep: { label: "Read", time: "5 min", blurb: "Full answers with the evidence behind them.", prefer: "tech-lead", followUps: 2 },
  deep: { label: "Deep dive", time: "15 min", blurb: "Full answers, every source opened, and a question to ask him in the interview.", prefer: "tech-lead", followUps: 3 },
};
export const MODE_IDS = Object.keys(MODES) as Mode[];

const MODE_KEY = "agent-mode";

export function storedMode(): Mode {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === "quick" || saved === "prep" || saved === "deep") return saved;
    // Visitors from before the menu chose a lens: Engineer opened everything.
    return localStorage.getItem("agent-lens") === "tech-lead" ? "deep" : "quick";
  } catch {
    return "quick";
  }
}

export function storeMode(mode: Mode) {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}
