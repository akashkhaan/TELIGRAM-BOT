import type { ReactNode } from "react";
import { CodeBlock } from "./CodeBlock";

function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    if (part.startsWith("`") && part.endsWith("`"))
      return (
        <code
          key={i}
          className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.85em] text-primary"
        >
          {part.slice(1, -1)}
        </code>
      );
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link)
      return (
        <a
          key={i}
          href={link[2]}
          target="_blank"
          rel="noreferrer"
          className="text-primary underline underline-offset-2"
        >
          {link[1]}
        </a>
      );
    return <span key={i}>{part}</span>;
  });
}

export function Markdown({
  content,
  onOpenCode,
}: {
  content: string;
  onOpenCode?: ((code: string, lang: string) => void) | undefined;
}) {
  const segments = content.split(/```/);

  return (
    <div className="text-[14.5px] leading-relaxed text-foreground/90">
      {segments.map((segment, index) => {
        if (index % 2 === 1) {
          const nl = segment.indexOf("\n");
          const lang = nl === -1 ? segment.trim() : segment.slice(0, nl).trim();
          const code = nl === -1 ? "" : segment.slice(nl + 1).replace(/\n$/, "");
          return <CodeBlock key={index} code={code} lang={lang || "text"} onOpen={onOpenCode} />;
        }

        const lines = segment.split("\n");
        const out: ReactNode[] = [];
        let list: string[] = [];
        let table: string[] = [];

        const flushList = (k: string) => {
          if (!list.length) return;
          out.push(
            <ul key={k} className="my-2 space-y-1 pl-5">
              {list.map((li, i) => (
                <li key={i} className="list-disc marker:text-primary">
                  {inline(li)}
                </li>
              ))}
            </ul>,
          );
          list = [];
        };
        const flushTable = (k: string) => {
          if (!table.length) return;
          const rows = table
            .filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r))
            .map((r) =>
              r
                .trim()
                .replace(/^\||\|$/g, "")
                .split("|")
                .map((c) => c.trim()),
            );
          const [head, ...body] = rows;
          out.push(
            <div key={k} className="glass my-3 overflow-x-auto rounded-xl">
              <table className="w-full text-left text-[13px]">
                <thead className="text-muted-foreground">
                  <tr>
                    {head?.map((c, i) => (
                      <th key={i} className="border-b border-border/60 px-3 py-2 font-medium">
                        {inline(c)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {body.map((r, i) => (
                    <tr key={i} className="border-b border-border/40 last:border-0">
                      {r.map((c, j) => (
                        <td key={j} className="px-3 py-2">
                          {inline(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>,
          );
          table = [];
        };

        lines.forEach((line, i) => {
          const key = `${index}-${i}`;
          if (/^\s*\|.*\|\s*$/.test(line)) {
            flushList(`l${key}`);
            table.push(line);
            return;
          }
          flushTable(`t${key}`);
          if (/^\s*[-*]\s+/.test(line)) {
            list.push(line.replace(/^\s*[-*]\s+/, ""));
            return;
          }
          flushList(`l${key}`);
          if (/^\s*\d+\.\s+/.test(line)) {
            out.push(
              <p key={key} className="my-1 pl-4">
                {inline(line.trim())}
              </p>,
            );
            return;
          }
          const h = line.match(/^(#{1,4})\s+(.*)$/);
          if (h) {
            const size = ["text-xl", "text-lg", "text-base", "text-sm"][h[1]!.length - 1];
            out.push(
              <p key={key} className={`mt-4 mb-1 font-semibold ${size} text-foreground`}>
                {inline(h[2]!)}
              </p>,
            );
            return;
          }
          if (line.trim() === "") {
            out.push(<div key={key} className="h-2" />);
            return;
          }
          out.push(
            <p key={key} className="my-1">
              {inline(line)}
            </p>,
          );
        });
        flushList(`l-end-${index}`);
        flushTable(`t-end-${index}`);
        return <div key={index}>{out}</div>;
      })}
    </div>
  );
}
