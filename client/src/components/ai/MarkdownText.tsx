import { Fragment } from "react";

// Render a small Markdown subset as React elements. HTML is displayed as text.
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\x60[^\x60]+\x60)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("\x60") && part.endsWith("\x60")) return <code key={index} className="rounded bg-slate-100 px-1">{part.slice(1, -1)}</code>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export function MarkdownText({ text }: { text: string }) {
  const blocks: Array<{ kind: "list" | "paragraph" | "heading"; lines: string[] }> = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const list = /^(?:[-*]|\d+\.)\s+(.+)$/.exec(trimmed);
    const heading = /^#{1,6}\s+(.+)$/.exec(trimmed);
    if (list) {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "list") last.lines.push(list[1] ?? "");
      else blocks.push({ kind: "list", lines: [list[1] ?? ""] });
    } else if (heading) blocks.push({ kind: "heading", lines: [heading[1] ?? ""] });
    else blocks.push({ kind: "paragraph", lines: [trimmed] });
  }
  return <div className="space-y-2 break-words">
    {blocks.map((block, index) => block.kind === "list"
      ? <ul key={index} className="list-disc space-y-1 ps-5">{block.lines.map((line, i) => <li key={i}>{inline(line)}</li>)}</ul>
      : block.kind === "heading"
        ? <p key={index} className="font-semibold">{inline(block.lines[0] ?? "")}</p>
        : <p key={index}>{inline(block.lines[0] ?? "")}</p>)}
  </div>;
}
