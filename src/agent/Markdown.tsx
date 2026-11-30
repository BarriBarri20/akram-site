// A small Markdown renderer for the workspace files and answers: headings, lists, quotes,
// paragraphs, **bold**, `code`, [label](url) and [[path]] links to other workspace files.
import type { ReactNode } from "react";

type Props = {
  text: string;
  onOpen: (path: string) => void;
  /** How a [[path]] citation reads; the path itself stays in the tooltip. Defaults to the path. */
  label?: (path: string) => string;
};
type Ctx = { onOpen: (path: string) => void; label: (path: string) => string };

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\))/g;

function inline(text: string, { onOpen, label }: Ctx): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("[[")) {
      const path = part.slice(2, -2);
      return (
        <button key={i} type="button" className="cite" title={path} onClick={() => onOpen(path)}>
          {label(path)}
        </button>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    // A PDF is something to take away: it reads as a download button, not a text link.
    if (link?.[2].endsWith(".pdf"))
      return (
        <a key={i} className="ws-dl" href={link[2]} download>
          {link[1]}
        </a>
      );
    if (link) return <a key={i} href={link[2]}>{link[1]}</a>;
    return part;
  });
}

export function Markdown({ text, onOpen, label = (path) => path }: Props) {
  const ctx: Ctx = { onOpen, label };
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];

  const flush = () => {
    if (para.length) {
      blocks.push(<p key={blocks.length}>{inline(para.join(" "), ctx)}</p>);
      para = [];
    }
    if (list.length) {
      blocks.push(
        <ul key={blocks.length}>
          {list.map((item, i) => (
            <li key={i}>{inline(item, ctx)}</li>
          ))}
        </ul>,
      );
      list = [];
    }
  };

  for (const line of text.split("\n")) {
    if (line.startsWith("- ")) {
      if (para.length) flush();
      list.push(line.slice(2));
    } else if (/^#{1,3} /.test(line)) {
      flush();
      const level = line.indexOf(" ");
      const content = inline(line.slice(level + 1), ctx);
      blocks.push(
        level === 1 ? <h1 key={blocks.length}>{content}</h1> : level === 2 ? <h2 key={blocks.length}>{content}</h2> : <h3 key={blocks.length}>{content}</h3>,
      );
    } else if (line.startsWith("> ")) {
      flush();
      blocks.push(<blockquote key={blocks.length}>{inline(line.slice(2), ctx)}</blockquote>);
    } else if (line.trim() === "") {
      flush();
    } else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return <>{blocks}</>;
}
