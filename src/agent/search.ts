// Search-as-you-type for the composer and "Browse questions", like a search box that already knows
// the answers. MiniSearch does the indexing (prefix and typo-tolerant matching, per-field boosts);
// words go through the same folding as the answer matcher (synonyms, light stemming, no filler),
// so the suggestions and the answer that comes back always agree. No model, no network.
import MiniSearch from "minisearch";
import { ASKS } from "./asks.ts";
import { chatById, chats, type Chat } from "./chats.ts";
import { tokens } from "./match.ts";

type Entry = { id: string; title: string; asks: string; keywords: string; tldr: string };

// Built on the first search, not at page load: on a slow phone that keeps it off the first paint.
let built: MiniSearch<Entry> | null = null;
const index = () => built ?? (built = build());

function build() {
  const ms = new MiniSearch<Entry>({
    fields: ["title", "asks", "keywords", "tldr"],
    tokenize: (text) => tokens(text),
    processTerm: (term) => term,
    searchOptions: {
      tokenize: (text) => tokens(text),
      processTerm: (term) => term,
      // "lakri" finds Lakrimosa while it is still being typed; "kubernets" still finds Kubernetes.
      prefix: (term) => term.length >= 3,
      fuzzy: (term) => (term.length >= 5 ? 0.2 : false),
      boost: { title: 3, asks: 2, keywords: 1, tldr: 0.5 },
      combineWith: "OR",
    },
  });
  ms.addAll(chats.map((c) => ({ id: c.id, title: c.title, asks: (ASKS[c.id] ?? []).join(" "), keywords: c.keywords, tldr: c.tldr })));
  return ms;
}

export type Suggestion = { chat: Chat; terms: Set<string> };

/** Prepared questions for what is typed so far, best first, with the words that matched. */
export function suggest(query: string, max = 5): Suggestion[] {
  const text = query.trim();
  if (!text) return [];
  const found = index().search(text).map((r) => ({ chat: chatById(String(r.id))!, terms: new Set(r.terms) }));
  if (found.length) return found.slice(0, max);
  // Only filler so far ("how does he"): offer the titles that start the same way.
  const start = text.toLowerCase();
  return chats
    .filter((c) => c.title.toLowerCase().startsWith(start))
    .slice(0, max)
    .map((chat) => ({ chat, terms: new Set<string>() }));
}

/** Splits a title into parts, marking the words that matched, for <mark> highlighting. */
export function highlight(title: string, terms: Set<string>): { text: string; hit: boolean }[] {
  if (!terms.size) return [{ text: title, hit: false }];
  return title.split(/(\s+)/).map((part) => {
    const word = tokens(part)[0];
    return { text: part, hit: Boolean(word && terms.has(word)) };
  });
}
