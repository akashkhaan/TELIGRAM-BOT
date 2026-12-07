import {
  Archive,
  ArrowUp,
  FileCode2,
  Film,
  Globe,
  Link2,
  Loader2,
  Mic,
  Package,
  Paperclip,
  Smartphone,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { extractUrls, fileToAttachment, prettySize, type Attachment } from "@/lib/ai";

type Progress = { id: string; name: string; percent: number; label: string };

export function ChatInput({
  onSend,
  busy,
  onStop,
  onVoice,
}: {
  onSend: (
    text: string,
    attachments: Attachment[],
    links: string[],
    imageMode: boolean,
    target: "web" | "android",
    viaVoice: boolean,
  ) => void;
  busy: boolean;
  onStop: () => void;
  /** Mic button — pura ChatGPT-jaisa voice mode kholta hai. */
  onVoice: () => void;
}) {
  const [value, setValue] = useState("");
  const [imageMode, setImageMode] = useState(false);
  const [target, setTarget] = useState<"web" | "android">("web");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const links = extractUrls(value);
  const loadingFiles = progress.length > 0;


  const addFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    const started = files.map((f, i) => ({
      id: `${Date.now()}-${i}`,
      name: f.name,
      percent: 5,
      label: "Starting…",
    }));
    setProgress((p) => [...p, ...started]);

    await Promise.all(
      files.map(async (file, i) => {
        const trackId = started[i]!.id;
        const update = (percent: number, label: string) =>
          setProgress((p) => p.map((x) => (x.id === trackId ? { ...x, percent, label } : x)));
        try {
          const attachment = await fileToAttachment(file, update);
          setAttachments((a) => [...a, attachment]);
        } catch (error) {
          toast.error(`${file.name}: ${(error as Error).message}`);
        } finally {
          setProgress((p) => p.filter((x) => x.id !== trackId));
        }
      }),
    );
  };

  const submit = (viaVoice = false, overrideText?: string) => {
    if (busy || loadingFiles) return;
    const text = (overrideText ?? value).trim();
    if (!text && !attachments.length) return;
    onSend(text, attachments, links, imageMode, target, viaVoice);
    setValue("");
    setAttachments([]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="glass-strong rounded-2xl p-2.5 transition duration-300 focus-within:border-primary/40 focus-within:shadow-[0_0_40px_-12px_var(--glow)]">
      {(attachments.length > 0 || links.length > 0 || loadingFiles) && (
        <div className="mb-2 flex flex-wrap gap-2 px-1">
          {attachments.map((a) => (
            <div
              key={a.id}
              className="group relative size-20 overflow-hidden rounded-xl border border-border/70 bg-secondary/40"
            >
              {a.type === "image" ? (
                <img src={a.url} alt={a.name} className="size-full object-cover" />
              ) : a.type === "video" ? (
                <video src={a.url} className="size-full object-cover" muted playsInline />
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-1 text-primary">
                  {a.type === "archive" ? (
                    <Package className="size-6" />
                  ) : a.type === "binary" ? (
                    <Archive className="size-6" />
                  ) : (
                    <FileCode2 className="size-6" />
                  )}
                  <span className="text-[9px] text-muted-foreground">{prettySize(a.size)}</span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-background/75 px-1.5 py-0.5 text-[9px] text-muted-foreground">
                {a.type === "video" && <Film className="size-2.5" />}
                <span className="truncate">{a.name}</span>
              </div>
              <button
                onClick={() => setAttachments((list) => list.filter((x) => x.id !== a.id))}
                className="absolute right-1 top-1 rounded-full bg-background/80 p-0.5 text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:text-foreground"
                aria-label={`Remove ${a.name}`}
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
          {progress.map((p) => (
            <div
              key={p.id}
              className="ring-glow flex w-[220px] flex-col gap-1 rounded-xl px-3 py-2 text-[11px] text-primary"
            >
              <span className="flex items-center gap-1.5">
                <Loader2 className="size-3 animate-spin" />
                <span className="truncate">{p.name}</span>
              </span>
              <span className="h-1 overflow-hidden rounded-full bg-secondary">
                <span
                  className="bg-brand-gradient block h-full transition-all duration-200"
                  style={{ width: `${p.percent}%` }}
                />
              </span>
              <span className="text-[10px] text-muted-foreground">
                {p.label} {p.percent}%
              </span>
            </div>
          ))}
          {links.map((link) => (
            <div
              key={link}
              className="ring-glow flex h-8 max-w-[260px] items-center gap-2 self-center rounded-full px-3 text-[11px] text-primary"
            >
              <Loader2 className="size-3 animate-spin" />
              <span className="truncate">Scanning link… {link.replace(/^https?:\/\//, "")}</span>
            </div>
          ))}
        </div>
      )}


      <div className="mb-2 flex items-center gap-1.5 px-1">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Build:</span>
        <button
          onClick={() => setTarget("web")}
          aria-pressed={target === "web"}
          className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition ${
            target === "web"
              ? "bg-brand-gradient border-transparent text-primary-foreground"
              : "border-border/70 text-muted-foreground hover:text-primary"
          }`}
        >
          <Globe className="size-3" /> Web
        </button>
        <button
          onClick={() => setTarget("android")}
          aria-pressed={target === "android"}
          className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition ${
            target === "android"
              ? "bg-brand-gradient border-transparent text-primary-foreground"
              : "border-border/70 text-muted-foreground hover:text-primary"
          }`}
        >
          <Smartphone className="size-3" /> Android App
        </button>
      </div>

      <div className="flex items-end gap-2">
        <input ref={fileRef} type="file" multiple hidden onChange={addFiles} />
        <button
          onClick={() => fileRef.current?.click()}
          className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 text-muted-foreground transition hover:bg-secondary hover:text-primary"
          aria-label="Attach a file"
        >
          <Paperclip className="size-4.5" />
        </button>

        <button
          onClick={() => setImageMode((v) => !v)}
          title="Image mode — photo banao ya edit karo"
          aria-pressed={imageMode}
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl border transition ${
            imageMode
              ? "bg-brand-gradient border-transparent text-primary-foreground shadow-lg"
              : "border-border/70 text-muted-foreground hover:bg-secondary hover:text-primary"
          }`}
        >
          <Sparkles className="size-4.5" />
        </button>

        <button
          onClick={onVoice}
          title="Voice mode — ChatGPT jaisi awaaz me baat karo"
          aria-label="Voice mode kholo"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 text-muted-foreground transition hover:bg-secondary hover:text-primary"
        >
          <Mic className="size-4.5" />
        </button>

        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          rows={1}
          placeholder={
            imageMode ? "Kaisi image chahiye? Ya photo attach karke edit bolo…" : "Kuch bhi pucho…"
          }
          className="max-h-32 min-h-10 flex-1 resize-none self-center overflow-y-auto bg-transparent py-2 text-sm leading-6 outline-none placeholder:text-muted-foreground"
        />

        {busy ? (
          <button
            onClick={onStop}
            className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 text-muted-foreground transition hover:text-destructive"
            aria-label="Stop generating"
          >
            <Square className="size-4" />
          </button>
        ) : (
          <button
            onClick={() => submit()}
            className="bg-brand-gradient flex size-10 shrink-0 items-center justify-center rounded-xl text-primary-foreground shadow-[0_10px_30px_-10px_var(--glow)] transition hover:opacity-90"
            aria-label="Send message"
          >
            <ArrowUp className="size-5" />
          </button>
        )}
      </div>

      <p className="mt-1.5 hidden items-center gap-1.5 px-1 text-[11px] text-muted-foreground sm:flex">
        <Link2 className="size-3" /> Images, video, PDF, code files, ZIP projects and URLs — sab
        samajhta hai.
      </p>

    </div>
  );
}
