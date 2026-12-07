import { Check, Copy, PanelRightOpen } from "lucide-react";
import { useState } from "react";
import { highlight, normalizeLang } from "@/lib/highlight";

export function CodeBlock({
  code,
  lang,
  onOpen,
}: {
  code: string;
  lang: string;
  onOpen?: ((code: string, lang: string) => void) | undefined;
}) {
  const [copied, setCopied] = useState(false);
  const l = normalizeLang(lang);

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="glass my-3 overflow-hidden rounded-xl">
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          {l}
        </span>
        <div className="flex items-center gap-1">
          {onOpen && (
            <button
              onClick={() => onOpen(code, l)}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <PanelRightOpen className="size-3.5" /> Playground
            </button>
          )}
          <button
            onClick={copy}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      <pre className="max-h-[420px] overflow-auto p-4 text-[12.5px] leading-relaxed">
        <code
          className="font-mono"
          dangerouslySetInnerHTML={{ __html: highlight(code, l) }}
        />
      </pre>
    </div>
  );
}
