import {
  Check,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Terminal,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { highlight, normalizeLang } from "@/lib/highlight";

type Tab = "preview" | "console";
type View = "split" | "code" | "preview";

declare global {
  interface Window {
    loadPyodide?: (opts: { indexURL: string }) => Promise<{
      runPythonAsync: (code: string) => Promise<unknown>;
      setStdout: (o: { batched: (s: string) => void }) => void;
    }>;
  }
}

let pyodidePromise: Promise<{
  runPythonAsync: (code: string) => Promise<unknown>;
  setStdout: (o: { batched: (s: string) => void }) => void;
}> | null = null;

async function getPyodide() {
  if (!pyodidePromise) {
    pyodidePromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
      script.onload = () => {
        window
          .loadPyodide?.({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/" })
          .then(resolve, reject);
      };
      script.onerror = () => reject(new Error("Failed to load the Python runtime"));
      document.head.appendChild(script);
    });
  }
  return pyodidePromise;
}

export function Playground({
  code,
  lang,
  streaming = false,
  fullscreen = false,
  onToggleFullscreen,
  onCodeChange,
  onClose,
}: {
  code: string;
  lang: string;
  streaming?: boolean;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onCodeChange: (code: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("preview");
  const [view, setView] = useState<View>("split");
  const [srcDoc, setSrcDoc] = useState("");
  const [logs, setLogs] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const preRef = useRef<HTMLPreElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const l = normalizeLang(lang);
  const highlighted = useMemo(() => highlight(code + "\n", l), [code, l]);

  const run = async () => {
    setRunning(true);
    setLogs([]);
    try {
      if (l === "html" || l === "css") {
        const doc = l === "css" ? `<style>${code}</style><div class="demo">Preview</div>` : code;
        setSrcDoc(doc);
        setTab("preview");
        setView("preview");
      } else if (l === "js") {
        const out: string[] = [];
        const originalLog = console.log;
        console.log = (...args: unknown[]) => {
          out.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" "));
          originalLog(...args);
        };
        try {
          const result = await new Function(`return (async () => {${code}})()`)();
          if (result !== undefined) out.push(String(result));
        } finally {
          console.log = originalLog;
        }
        setLogs(out.length ? out : ["(no output)"]);
        setTab("console");
      } else if (l === "python") {
        setLogs(["Booting Python runtime…"]);
        setTab("console");
        const py = await getPyodide();
        const out: string[] = [];
        py.setStdout({ batched: (s: string) => out.push(s) });
        const result = await py.runPythonAsync(code);
        if (result !== undefined && result !== null) out.push(String(result));
        setLogs(out.length ? out : ["(no output)"]);
      } else {
        setLogs(["This language can't be executed here — HTML, CSS, JS and Python are supported."]);
        setTab("console");
      }
    } catch (error) {
      setLogs([`Error: ${(error as Error).message}`]);
      setTab("console");
    } finally {
      setRunning(false);
    }
  };

  // Live preview: keep the iframe in sync while the AI is still writing the file.
  useEffect(() => {
    if (l === "html") setSrcDoc(code);
  }, [code, l]);

  // Auto-scroll the editor to the newest line while the AI is typing,
  // so you always see what's being written — no manual scrolling needed.
  useEffect(() => {
    if (!streaming) return;
    const ta = textareaRef.current;
    if (ta) ta.scrollTop = ta.scrollHeight;
    const pre = preRef.current;
    if (pre) pre.scrollTop = pre.scrollHeight;
  }, [code, streaming]);

  const openInNewTab = () => {
    const doc =
      l === "html" ? code : l === "css" ? `<style>${code}</style><div class="demo">Preview</div>` : "";
    if (!doc) return;
    const blob = new Blob([doc], { type: "text/html" });
    window.open(URL.createObjectURL(blob), "_blank", "noopener");
  };

  const download = () => {
    const ext = l === "python" ? "py" : l === "js" ? "js" : l === "css" ? "css" : "html";
    const blob = new Blob([code], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pixelgram.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="glass-strong pop-in flex h-full flex-col overflow-hidden rounded-2xl">
      <div className="flex flex-col gap-2 border-b border-border/60 px-3 py-2">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full bg-destructive/70" />
            <span className="size-2.5 shrink-0 rounded-full bg-primary/60" />
            <span className="size-2.5 shrink-0 rounded-full bg-accent/60" />
            <span className="ml-1 shrink-0 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
              {l}
            </span>
            {streaming && (
              <span className="ring-glow flex min-w-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] text-primary">
                <RefreshCw className="size-3 shrink-0 animate-spin" />
                <span className="truncate">building live</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {onToggleFullscreen && (
              <button
                onClick={onToggleFullscreen}
                className="rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                aria-label={fullscreen ? "Exit full screen" : "Full screen preview"}
              >
                {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            )}
            <button
              onClick={run}
              disabled={running}
              className="bg-brand-gradient flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              <Play className="size-3.5" /> {running ? "Running…" : "Run"}
            </button>
            <button
              onClick={onClose}
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-destructive"
              aria-label="Close playground"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 pb-0.5">
          <div className="mr-1 flex shrink-0 items-center rounded-lg border border-border/70 p-0.5">
            {(["split", "code", "preview"] as View[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-md px-2 py-1 text-[11px] capitalize transition ${
                  view === v ? "bg-secondary text-foreground" : "text-muted-foreground"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <button
            onClick={openInNewTab}
            className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] text-muted-foreground transition hover:bg-secondary hover:text-primary"
            aria-label="Open website in a new tab"
          >
            <ExternalLink className="size-3.5" /> Open
          </button>
          <button
            onClick={copy}
            className="rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            aria-label="Copy code"
          >
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          </button>
          <button
            onClick={download}
            className="rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            aria-label="Download file"
          >
            <Download className="size-4" />
          </button>
          <button
            onClick={() => onCodeChange("")}
            className="shrink-0 rounded-md p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            aria-label="Clear editor"
          >
            <Eraser className="size-4" />
          </button>
        </div>
      </div>

      {view !== "preview" && (
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[12.5px] leading-[1.6]"
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
          <textarea
            ref={textareaRef}
            value={code}
            spellCheck={false}
            onChange={(e) => onCodeChange(e.target.value)}
            onScroll={(e) => {
              if (preRef.current) preRef.current.scrollTop = e.currentTarget.scrollTop;
            }}
            className="absolute inset-0 resize-none whitespace-pre-wrap break-words bg-transparent p-4 font-mono text-[12.5px] leading-[1.6] text-transparent caret-primary outline-none"
          />
        </div>
      )}

      {view !== "code" && (
        <>
          <div className="flex items-center gap-1 border-y border-border/60 px-2 py-1.5">
            {(["preview", "console"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-md px-2.5 py-1 text-xs capitalize transition ${
                  tab === t
                    ? "bg-secondary text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t === "console" ? (
                  <span className="flex items-center gap-1.5">
                    <Terminal className="size-3.5" /> console
                  </span>
                ) : (
                  t
                )}
              </button>
            ))}
          </div>

          <div
            className={`overflow-auto bg-background/40 ${
              view === "preview" ? "min-h-0 flex-1" : "h-[45%] min-h-[160px]"
            }`}
          >
            {tab === "preview" ? (
              srcDoc ? (
                <iframe
                  title="Code preview"
                  srcDoc={srcDoc}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups"
                  className="h-full w-full border-0 bg-white"
                />
              ) : (
                <p className="p-4 text-xs text-muted-foreground">
                  Run HTML or CSS to see the live preview here.
                </p>
              )
            ) : (
              <pre className="p-4 font-mono text-[12px] leading-relaxed text-foreground/85">
                {logs.length ? logs.join("\n") : "Console output will appear here."}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  );
}
