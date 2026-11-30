// One verdict per routed question of tests/record-questions.json, shared by record-eval and
// record-tune. A reply is { kind: "chat" | "line" | "skill" | "none", id?, ids?, line? }: `ids` are
// record lines quoted on their own, `line` one on top of a prepared answer.
//   right  = what the visitor reads answers the question (a line from `expect`, or a prepared
//            answer from `prepared_ok` with no wrong line on top), or a question nothing answers
//            gets "not on record";
//   wrong  = it shows something that doesn't answer it, including a wrong line on a right answer;
//   missed = "not on record" or a bare skill check, though the record answers it.
export function judge(item, r) {
  const none = item.expect.includes("none");
  const lines = r.kind === "line" ? r.ids : r.line ? [r.line] : [];
  // The first line is the answer; extra lines must answer too, or the reply misleads.
  if (lines.length) return lines.every((id) => item.expect.includes(id)) ? "right" : "wrong";
  if (r.kind === "chat") return item.prepared_ok.includes(r.id) ? "right" : "wrong";
  return none ? "right" : "missed";
}

/** The reply kinds the routers in route.mjs return, from the page's own Draft. */
export const replyKind = (d) =>
  d.kind === "unknown"
    ? { kind: "none" }
    : d.chatId
      ? { kind: "chat", id: d.chatId, alts: d.alts ?? [], line: d.step.line?.id, span: d.step.line?.span }
      : d.step.kind === "record"
        ? { kind: "line", ids: d.step.lines.map((s) => s.id), spans: d.step.lines.map((s) => s.span), id: d.step.lines[0].id }
        : { kind: "skill" };
