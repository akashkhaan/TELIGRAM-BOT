import {
  Download,
  FileImage,
  FileVideo,
  MessageSquare,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { Attachment, Conversation } from "@/lib/ai";

export function Sidebar({
  conversations,
  activeId,
  files,
  open,
  onClose,
  onNew,
  onSelect,
  onDelete,
  onClear,
  onExport,
  onSettings,
}: {
  conversations: Conversation[];
  activeId: string;
  files: Attachment[];
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onExport: () => void;
  onSettings: () => void;
}) {
  return (
    <aside
      className={`glass-strong fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col rounded-r-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1.25,0.36,1)] lg:static lg:translate-x-0 lg:rounded-2xl ${
        open ? "translate-x-0" : "-translate-x-[calc(100%+12px)]"
      }`}
    >
      <div className="flex items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2">
          <span className="bg-brand-gradient flex size-8 items-center justify-center rounded-xl">
            <Sparkles className="size-4 text-primary-foreground" />
          </span>
          <span className="font-display text-[15px] font-semibold tracking-tight">
            PIXEL<span className="text-brand-gradient">GRAM</span>
          </span>
        </div>
        <button
          onClick={onClose}
          className="rounded-md p-1 text-muted-foreground lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="px-3">
        <button
          onClick={onNew}
          className="bg-brand-gradient flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-primary-foreground shadow-[0_10px_30px_-12px_var(--glow)] transition hover:opacity-90"
        >
          <Plus className="size-4" /> New session
        </button>
      </div>

      <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-3">
        <p className="px-1 pb-2 text-[11px] uppercase tracking-widest text-muted-foreground">
          History
        </p>
        <div className="space-y-1">
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm transition ${
                c.id === activeId
                  ? "bg-secondary/80 text-foreground ring-1 ring-primary/25"
                  : "text-muted-foreground hover:bg-secondary/60"
              }`}
            >
              <MessageSquare className="size-3.5 shrink-0" />
              <button onClick={() => onSelect(c.id)} className="flex-1 truncate text-left">
                {c.title}
              </button>
              <button
                onClick={() => onDelete(c.id)}
                className="opacity-0 transition group-hover:opacity-100 hover:text-destructive"
                aria-label="Delete conversation"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>

        <p className="px-1 pb-2 pt-6 text-[11px] uppercase tracking-widest text-muted-foreground">
          Project files
        </p>
        {files.length === 0 ? (
          <p className="px-1 text-xs text-muted-foreground/70">
            Uploaded images and videos land here.
          </p>
        ) : (
          <div className="space-y-1">
            {files.map((f) => (
              <div
                key={f.id}
                className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-muted-foreground"
              >
                {f.type === "video" ? (
                  <FileVideo className="size-3.5 shrink-0 text-accent" />
                ) : (
                  <FileImage className="size-3.5 shrink-0 text-primary" />
                )}
                <span className="flex-1 truncate">{f.name}</span>
                <span className="shrink-0 text-[10px]">{Math.round(f.size / 1024)}kb</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1 border-t border-border/60 p-3">
        <button
          onClick={onExport}
          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          <Download className="size-4" /> Export chat as Markdown
        </button>
        <button
          onClick={onClear}
          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-muted-foreground transition hover:bg-secondary hover:text-destructive"
        >
          <Trash2 className="size-4" /> Clear chat
        </button>
        <button
          onClick={onSettings}
          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          <Settings className="size-4" /> Settings & API keys
        </button>
      </div>
    </aside>
  );
}
