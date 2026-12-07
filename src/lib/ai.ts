export type AttachmentKind =
  | "image"
  | "video"
  | "audio"
  | "pdf"
  | "text"
  | "archive"
  | "binary";

export type Attachment = {
  id: string;
  name: string;
  /** Broad bucket used for previews and how we send it to the model. */
  type: AttachmentKind;
  mime: string;
  /** Object URL for local preview (images / video). */
  url: string;
  /** base64 data URL sent to the model for image / video / pdf. */
  dataUrl?: string;
  /** Extracted text for code, text and zip archives. */
  text?: string;
  /** Short human label shown in the chat bubble, e.g. "APK · 412 files". */
  summary?: string;
  size: number;
};

export const prettySize = (bytes: number) =>
  bytes > 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
  links?: string[];
  /** Images generated / edited by PIXELGRAM, as data URLs. */
  images?: string[];
  /** Build target the user picked for this request. */
  target?: "web" | "android";
  createdAt: number;
};

/** Detects "make/edit an image" style requests (Hinglish + English). */
const IMAGE_INTENT_RE =
  /\b(image|photo|pic|picture|poster|logo|wallpaper|thumbnail|banner|avatar)\b|edit\s*(kar|karo|kro)|photo\s*(bana|banao|edit)|background\s*(hata|remove|change|badal)|(bana|banao|generate|create|draw)\s*(do|de|kar)?\s*(image|photo|pic|poster|logo)/i;

export function wantsImage(text: string, hasImage: boolean) {
  if (!IMAGE_INTENT_RE.test(text)) return false;
  if (hasImage) return /edit|change|badal|hata|remove|add|lagao|banao|bana|convert|style/i.test(text);
  return /bana|banao|generate|create|draw|design/i.test(text);
}

export async function generateImage(opts: {
  prompt: string;
  images: string[];
  signal?: AbortSignal;
}) {
  const res = await fetch("/api/image", {
    method: "POST",
    signal: opts.signal ?? null,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: opts.prompt, images: opts.images }),
  });
  if (!res.ok) throw new Error((await res.text().catch(() => "")) || "Image banane me dikkat aayi");
  const json = (await res.json()) as { image?: string };
  if (!json.image) throw new Error("Image nahi mili");
  return json.image;
}

export type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
};

export type Settings = {
  openaiKey: string;
  huggingfaceKey: string;
  replicateKey: string;
  /** GitHub personal access token — repo padhne aur push karne ke liye. */
  githubToken: string;
  model: string;
  streaming: boolean;
};

export const MODELS = [
  { id: "google/gemini-3.7-flash", label: "PIXELGRAM Flash — fast & multi-modal" },
  { id: "google/gemini-3-pro-preview", label: "PIXELGRAM Pro — deep reasoning" },
  { id: "openai/gpt-5.6-sol", label: "PIXELGRAM Sol — coding specialist" },
];

export const defaultSettings: Settings = {
  openaiKey: "",
  huggingfaceKey: "",
  replicateKey: "",
  githubToken: "",
  model: MODELS[0]!.id,
  streaming: true,
};

export const uid = () => Math.random().toString(36).slice(2, 10);

const URL_RE = /https?:\/\/[^\s<>"')]+/gi;
export const extractUrls = (text: string) => text.match(URL_RE) ?? [];

export const ARCHIVE_RE = /\.(zip|apk|xapk|aab|ipa|jar|aar|war)$/i;
const BINARY_EXT_RE =
  /\.(exe|dmg|msi|bin|dex|so|dll|class|o|a|obj|pdf|psd|ai|sketch|db|sqlite|ttf|otf|woff2?|mp3|wav|ogg|iso|7z|rar|tar|gz)$/i;
const TEXT_EXT_RE =
  /\.(txt|md|markdown|json|jsonc|xml|yml|yaml|toml|ini|env|csv|tsv|log|html?|css|scss|sass|less|js|jsx|ts|tsx|mjs|cjs|py|rb|php|go|rs|java|kt|kts|swift|c|h|cpp|cs|sh|bash|sql|gradle|properties|svelte|vue|gitignore|lock)$/i;

export function kindFor(file: File): AttachmentKind {
  const t = file.type;
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  if (t === "application/pdf") return "pdf";
  if (ARCHIVE_RE.test(file.name) || t.includes("zip")) return "archive";
  if (BINARY_EXT_RE.test(file.name)) return "binary";
  return "text";
}

export const readAsDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });

const MAX_TOTAL_TEXT = 90_000;
const MAX_FILE_TEXT = 12_000;

/**
 * Fast archive reader for zip / apk / ipa / jar.
 * Always builds a complete file manifest, then adds the source of readable
 * text files only, capped so even a huge project stays fast.
 */
export async function readArchive(
  file: File,
  onProgress?: (percent: number, label: string) => void,
): Promise<{ text: string; summary: string }> {
  onProgress?.(10, "Unpacking…");
  const { unzipSync, strFromU8 } = await import("fflate");
  const buf = new Uint8Array(await file.arrayBuffer());
  onProgress?.(40, "Reading entries…");
  const entries = unzipSync(buf);
  const paths = Object.keys(entries).filter((p) => !p.endsWith("/"));

  const isApk = /\.(apk|xapk|aab)$/i.test(file.name);
  const isIpa = /\.ipa$/i.test(file.name);
  const label = isApk ? "Android APK" : isIpa ? "iOS IPA" : "Archive";

  const manifest = paths
    .slice(0, 800)
    .map((p) => `- ${p} (${entries[p]!.length} bytes)`)
    .join("\n");

  const out: string[] = [
    `${label}: ${file.name} (${prettySize(file.size)})`,
    `Total entries: ${paths.length}`,
    "",
    "FILE LIST:",
    manifest,
    paths.length > 800 ? `…and ${paths.length - 800} more files` : "",
    "",
    "READABLE FILE CONTENTS:",
  ];

  let used = 0;
  let read = 0;
  for (const path of paths) {
    if (used >= MAX_TOTAL_TEXT) break;
    if (path.includes("node_modules/") || path.includes(".git/")) continue;
    if (!TEXT_EXT_RE.test(path) || BINARY_EXT_RE.test(path)) continue;
    const bytes = entries[path]!;
    if (bytes.length > 400_000) continue;
    let content: string;
    try {
      content = strFromU8(bytes);
    } catch {
      continue;
    }
    // Binary XML (APK manifests) — skip the garbage instead of sending it.
    if (/[\u0000-\u0008\u000e-\u001f]/.test(content.slice(0, 200))) continue;
    const slice = content.slice(0, MAX_FILE_TEXT);
    used += slice.length;
    read += 1;
    out.push(`\n### ${path}\n${slice}`);
    if (read % 25 === 0) onProgress?.(Math.min(95, 40 + read), "Scanning files…");
  }

  if (isApk) {
    out.push(
      "\nNOTE: This is a compiled Android package. Source code is inside DEX bytecode and cannot be read as text — describe the app from its file list, resources, assets and readable config files.",
    );
  }

  onProgress?.(100, "Ready");
  return {
    text: out.filter(Boolean).join("\n"),
    summary: `${label} · ${paths.length} files · ${read} readable`,
  };
}

export async function fileToAttachment(
  file: File,
  onProgress?: (percent: number, label: string) => void,
): Promise<Attachment> {
  const kind = kindFor(file);
  const base = {
    id: uid(),
    name: file.name,
    mime: file.type || "application/octet-stream",
    size: file.size,
  };

  if (kind === "image" || kind === "video" || kind === "pdf" || kind === "audio") {
    onProgress?.(30, "Encoding…");
    const dataUrl = await readAsDataUrl(file);
    onProgress?.(100, "Ready");
    return {
      ...base,
      type: kind,
      url: URL.createObjectURL(file),
      dataUrl,
      summary: `${kind.toUpperCase()} · ${prettySize(file.size)}`,
    };
  }

  if (kind === "archive") {
    const { text, summary } = await readArchive(file, onProgress);
    return { ...base, type: "archive", url: "", text, summary };
  }

  if (kind === "binary") {
    onProgress?.(100, "Ready");
    return {
      ...base,
      type: "binary",
      url: "",
      summary: `Binary · ${prettySize(file.size)}`,
      text: `BINARY FILE: ${file.name} (${base.mime}, ${prettySize(file.size)}). Contents are not text-readable; answer from the file name, type and size, and ask what the user wants done with it.`,
    };
  }

  onProgress?.(40, "Reading…");
  const raw = await file.text();
  onProgress?.(100, "Ready");
  return {
    ...base,
    type: "text",
    url: "",
    text: raw.slice(0, MAX_TOTAL_TEXT),
    summary: `${prettySize(file.size)}`,
  };
}

export async function streamChat(opts: {
  messages: Message[];
  settings: Settings;
  attachments: Attachment[];
  links: string[];
  /** Build target: web (single HTML file) or android (native project). */
  targetPlatform?: "web" | "android";
  onDelta: (chunk: string) => void;
  /** Live reasoning text, so the UI can show what the AI is thinking. */
  onReasoning?: (chunk: string) => void;
  signal?: AbortSignal;
}) {
  const { messages, settings, onDelta, onReasoning, signal } = opts;

  const res = await fetch("/api/chat", {
    method: "POST",
    signal: signal ?? null,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: settings.model,
      targetPlatform: opts.targetPlatform ?? "web",
      messages: messages.map((m) => ({
        role: m.role,
        content: m.content,
        links: m.links ?? [],
        files: (m.attachments ?? []).map((a) => ({
          name: a.name,
          kind: a.type,
          mime: a.mime,
          dataUrl: a.dataUrl,
          text: a.text,
        })),
      })),
    }),
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(detail || `AI request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const json = JSON.parse(payload);
        const d = json.choices?.[0]?.delta;
        const reasoning = d?.reasoning_content ?? d?.reasoning;
        if (typeof reasoning === "string" && reasoning) onReasoning?.(reasoning);
        if (d?.content) onDelta(d.content);
      } catch {
        /* ignore keep-alive fragments */
      }
    }
  }
}
