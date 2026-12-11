import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  Code2,
  Download,
  FileCode2,
  Globe,
  ImageIcon,
  Menu,
  Settings as SettingsIcon,
  Sparkles,
  Video,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { ChatInput } from "@/components/ChatInput";
import { Markdown } from "@/components/Markdown";
import { Playground } from "@/components/Playground";
import { SettingsModal } from "@/components/SettingsModal";
import { Sidebar } from "@/components/Sidebar";
import { VoiceMode } from "@/components/VoiceMode";
import { GithubPushBar } from "@/components/GithubPushBar";
import { GithubConnectDialog } from "@/components/GithubConnectDialog";
import {
  defaultSettings,
  generateImage,
  prettySize,
  streamChat,
  uid,
  wantsImage,
  type Attachment,
  type Conversation,
  type Message,
  type Settings,
} from "@/lib/ai";
import {
  extractCommitMessage,
  extractFileBlocks,
  extractGithubToken,
  fetchGithubUser,
  clearGithubSession,
  GITHUB_EXPIRED_REPLY,
  GithubAuthError,
  loadGithubSession,
  saveGithubSession,
  fetchRepoContext,
  containsGithubToken,
  findRecentGithubRepo,
  GITHUB_BOX_OPENED_REPLY,
  githubConnectedReply,
  githubSetupReply,
  isGithubConnectRequest,
  type GithubUser,
  isGithubActionRequest,
  parseRepo,
  redactGithubTokens,
  type PushFile,
} from "@/lib/github";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PIXELGRAM — AI Website, App & Code Builder" },
      {
        name: "description",
        content:
          "Upload photos, videos, code files or ZIP projects, ask anything, and PIXELGRAM builds live websites, apps and runnable code.",
      },
      { property: "og:title", content: "PIXELGRAM — AI Website, App & Code Builder" },
      {
        property: "og:description",
        content:
          "Multi-modal AI that reads your images, videos and project files, then builds runnable websites and apps live.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Studio,
});

const newConversation = (): Conversation => ({
  id: uid(),
  title: "New session",
  messages: [],
  updatedAt: Date.now(),
});

function redactMessageSecrets(message: Message): Message {
  return {
    ...message,
    content: redactGithubTokens(message.content),
    ...(message.links ? { links: message.links.map(redactGithubTokens) } : {}),
    ...(message.attachments
      ? {
          attachments: message.attachments.map((attachment) => ({
            ...attachment,
            name: redactGithubTokens(attachment.name),
            ...(attachment.summary ? { summary: redactGithubTokens(attachment.summary) } : {}),
            ...(attachment.text ? { text: redactGithubTokens(attachment.text) } : {}),
          })),
        }
      : {}),
  };
}

function redactConversationSecrets(conversation: Conversation): Conversation {
  return {
    ...conversation,
    title: redactGithubTokens(conversation.title),
    messages: conversation.messages.map(redactMessageSecrets),
  };
}

function persistableConversations(conversations: Conversation[]) {
  return conversations.map((conversation) => {
    const safeConversation = redactConversationSecrets(conversation);
    return {
      ...safeConversation,
      messages: safeConversation.messages.map((message) => ({
        ...message,
        // Generated image payloads and uploaded file data stay out of browser storage.
        images: undefined as string[] | undefined,
        attachments: (message.attachments ?? []).map((attachment) => ({
          id: attachment.id,
          name: attachment.name,
          type: attachment.type,
          mime: attachment.mime,
          size: attachment.size,
          summary: attachment.summary,
          url: "",
        })),
      })),
    };
  });
}

const SUGGESTIONS = [
  {
    icon: Globe,
    label: "Website banao",
    text: "Ek premium portfolio website banao — dark theme, animations, responsive, single HTML file.",
  },
  {
    icon: Code2,
    label: "App banao",
    text: "Ek to-do app banao localStorage ke saath, single HTML file me, modern UI.",
  },
  {
    icon: ImageIcon,
    label: "Photo samjho",
    text: "Meri photo dekho aur batao isme kya hai, phir edit suggestions do.",
  },
  {
    icon: Video,
    label: "File / ZIP check",
    text: "Mera ZIP project upload karke poochunga isme kya hai aur usme feature add karwaunga.",
  },
];

function Studio() {
  const [autoType, setAutoType] = useState<{ id: number; text: string } | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([newConversation()]);
  const [activeId, setActiveId] = useState(() => "");
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [githubBoxOpen, setGithubBoxOpen] = useState(false);
  const [githubUser, setGithubUser] = useState<GithubUser | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [playground, setPlayground] = useState<{ code: string; lang: string } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  /** Live reasoning text streamed from the model while it works. */
  const [thinking, setThinking] = useState("");
  /** Live activity status — "HTML website likh raha hoon…" jaisa. */
  const [liveStatus, setLiveStatus] = useState("");
  /** Assistant message id → GitHub push payload, jab repo fix karke push karwaya ho. */
  const [pushTargets, setPushTargets] = useState<
    Record<
      string,
      {
        repo: string;
        branch: string;
        token: string;
        files: PushFile[];
        commitMessage: string;
        pushed?: { url: string; branch: string };
      }
    >
  >({});
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const activeIdRef = useRef("");
  /** Token expire/revoke: connection hatao, chat me batao, token box kholo. */
  const expireGithub = () => {
    clearGithubSession(localStorage);
    setSettings((current) => ({ ...current, githubToken: "" }));
    setGithubUser(null);
    setConversations((list) => {
      const targetId = activeIdRef.current || list[0]?.id;
      return list.map((c) =>
        c.id === targetId
          ? {
              ...c,
              messages: [
                ...c.messages,
                { id: uid(), role: "assistant" as const, content: GITHUB_EXPIRED_REPLY, createdAt: Date.now() },
              ],
              updatedAt: Date.now(),
            }
          : c,
      );
    });
    setGithubBoxOpen(true);
  };
  const connectGithub = (token: string, user: GithubUser) => {
    saveGithubSession(localStorage, token, user);
    setSettings((current) => ({ ...current, githubToken: token }));
    setGithubUser(user);
  };

  useEffect(() => {
    // Pehle se connect hai to refresh par wahi connection wapas lao, phir token abhi bhi chalta hai ya nahi check karo.
    const session = loadGithubSession(localStorage);
    if (session) {
      setSettings((current) => ({ ...current, githubToken: session.token }));
      setGithubUser(session.user);
    }
    let lastCheck = 0;
    const verify = () => {
      const saved = loadGithubSession(localStorage);
      if (!saved || Date.now() - lastCheck < 60_000) return;
      lastCheck = Date.now();
      fetchGithubUser(saved.token)
        .then((user) => {
          if (loadGithubSession(localStorage)?.token !== saved.token) return;
          saveGithubSession(localStorage, saved.token, user);
          setGithubUser(user);
        })
        .catch((error) => {
          // Sirf token reject hone par disconnect; net band ho to connection rehne do.
          if (error instanceof GithubAuthError && loadGithubSession(localStorage)?.token === saved.token)
            expireGithub();
        });
    };
    verify();
    // Page khula rahe aur token beech me expire ho jaye: app par wapas aate hi check karo.
    const onVisible = () => {
      if (document.visibilityState === "visible") verify();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", verify);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", verify);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const savedSettings = localStorage.getItem("pixelgram.settings");
    if (savedSettings) {
      const restored = { ...defaultSettings, ...JSON.parse(savedSettings), githubToken: "" };
      // Saved GitHub connection ko settings restore se mitne mat do.
      setSettings({ ...restored, githubToken: loadGithubSession(localStorage)?.token ?? "" });
      localStorage.setItem("pixelgram.settings", JSON.stringify(restored));
    }
    const savedChats = localStorage.getItem("pixelgram.chats");
    if (savedChats) {
      const parsed = JSON.parse(savedChats) as Conversation[];
      if (parsed.length) {
        const safeConversations = parsed.map(redactConversationSecrets);
        setConversations(safeConversations);
        setActiveId(safeConversations[0]!.id);
        // Scrub any token that may have been pasted into older saved chat history.
        localStorage.setItem("pixelgram.chats", JSON.stringify(persistableConversations(safeConversations)));
      }
    }
  }, []);

  useEffect(() => {
    // GitHub token apni alag jagah save hota hai (pixelgram.github), settings ke sath nahi.
    localStorage.setItem("pixelgram.settings", JSON.stringify({ ...settings, githubToken: "" }));
  }, [settings]);

  useEffect(() => {
    // Blob URLs and file payloads are session-scoped, so keep only light metadata.
    localStorage.setItem("pixelgram.chats", JSON.stringify(persistableConversations(conversations)));
  }, [conversations]);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? conversations[0]!,
    [conversations, activeId],
  );

  const files = useMemo(
    () => active.messages.flatMap((m) => m.attachments ?? []),
    [active],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [active.messages]);

  activeIdRef.current = active.id;
  const patchActive = (fn: (c: Conversation) => Conversation) =>
    setConversations((list) => list.map((c) => (c.id === active.id ? fn(c) : c)));

  // Voice replies: bolkar pucha to jawab bhi sunai de (ChatGPT voice jaisa).
  const speak = (text: string) => {
    if (!("speechSynthesis" in window)) return;
    const clean = text
      .replace(/```[\s\S]*?```/g, " code likh diya hai. ")
      .replace(/[#*`_>\[\]()!]/g, "")
      .replace(/https?:\/\/\S+/g, "")
      .slice(0, 600);
    if (!clean.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = /[\u0900-\u097F]/.test(clean) ? "hi-IN" : "en-IN";
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  };

  const send = async (
    text: string,
    attachments: Attachment[],
    links: string[],
    imageMode = false,
    target: "web" | "android" = "web",
    viaVoice = false,
  ) => {
    const pastedToken = extractGithubToken(
      [text, ...links, ...attachments.flatMap((attachment) => [attachment.name, attachment.text ?? ""])].join(
        "\n",
      ),
    );
    const tokenFound = Boolean(pastedToken) || containsGithubToken(text);
    if (tokenFound) {
      const safeText = redactGithubTokens(text);
      const safeLinks = links.map(redactGithubTokens);
      const safeAttachments = attachments.map((attachment) => redactMessageSecrets({
        id: attachment.id,
        role: "user",
        content: "",
        attachments: [attachment],
        createdAt: Date.now(),
      }).attachments?.[0] ?? attachment);
      // Chat me token aaya: chat se hata do, par usi se seedha connect kar do.
      let warning: string;
      try {
        const user = await fetchGithubUser(pastedToken ?? "");
        connectGithub(pastedToken ?? "", user);
        warning = `${githubConnectedReply(user)}\n\nToken chat se hata diya hai. Connection isi browser me save hai, refresh par dobara connect nahi karna padega.`;
      } catch (error) {
        setGithubBoxOpen(true);
        warning = `⚠️ Is token se connect nahi ho paya: ${(error as Error).message}\n\nToken chat se hata diya hai. Token ka box khol diya hai — sahi token wahan paste karke **Connect** dabao.`;
      }
      patchActive((conversation) => ({
        ...conversation,
        title: conversation.messages.length === 0 ? safeText.slice(0, 40) : conversation.title,
        messages: [
          ...conversation.messages.map(redactMessageSecrets),
          {
            id: uid(),
            role: "user",
            content: safeText,
            attachments: safeAttachments,
            links: safeLinks,
            createdAt: Date.now(),
          },
          { id: uid(), role: "assistant", content: warning, createdAt: Date.now() },
        ],
        updatedAt: Date.now(),
      }));
      if (viaVoice) speak(warning);
      return;
    }

    // Play Store handoff: "play store se <app> download/install kar do" —
    // browser Play Store khol deta hai; install ke liye phone par Install dabana hota hai.
    const storeMatch =
      /(?:play\s*store|प्ले\s*स्टोर)\s*(?:se|से|par|पर|me|में)?\s*(.+?)\s*(?:download|install|डाउनलोड|इंस्टॉल)/i.exec(
        text,
      ) ?? /(.+?)\s*(?:download|install)\s*(?:kar|karo|कर)\s*(?:do|दो|de|दे)/i.exec(text);
    if (storeMatch?.[1] && /play\s*store|प्ले\s*स्टोर|download|install|डाउनलोड/i.test(text)) {
      const appName = storeMatch[1].trim().slice(0, 60);
      const storeUrl = `https://play.google.com/store/search?q=${encodeURIComponent(appName)}&c=apps`;
      window.open(storeUrl, "_blank", "noopener");
      patchActive((c) => ({
        ...c,
        title: c.messages.length === 0 ? `Play Store: ${appName}`.slice(0, 40) : c.title,
        messages: [
          ...c.messages,
          { id: uid(), role: "user", content: text, attachments, links, createdAt: Date.now() },
          {
            id: uid(),
            role: "assistant",
            content: `✅ Play Store khol diya — **${appName}** search ho raha hai.\n\nApp ke page par **Install** dabao, wo tumhare phone me download ho jayega. Browser se app apne aap install nahi ho sakta — Android ki security rule hai, isliye last tap tumhe karna hota hai.\n\n[Play Store me kholo ↗](${storeUrl})`,
            createdAt: Date.now(),
          },
        ],
        updatedAt: Date.now(),
      }));
      if (viaVoice) speak(`Play Store khol diya, ${appName} search ho raha hai. Install button dabana.`);
      return;
    }

    // GitHub capability questions should use PIXELGRAM's built-in repo flow,
    // not fall through to a generic model refusal.
    const asksForGithubWork = isGithubActionRequest(text);
    const asksToConnect = isGithubConnectRequest(text);
    const hasGithubToken = Boolean(settings.githubToken.trim());
    const repoPath =
      parseRepo([text, ...links].join(" ")) ??
      (asksForGithubWork ? findRecentGithubRepo(active.messages) : null);
    const replyLocally = (reply: string) => {
      patchActive((c) => ({
        ...c,
        title: c.messages.length === 0 ? text.slice(0, 40) : c.title,
        messages: [
          ...c.messages,
          { id: uid(), role: "user", content: text, attachments, links, createdAt: Date.now() },
          { id: uid(), role: "assistant", content: reply, createdAt: Date.now() },
        ],
        updatedAt: Date.now(),
      }));
      if (viaVoice) speak(reply);
    };
    // Token nahi hai aur GitHub ka kaam / connect manga → seedha token box kholo.
    if (!hasGithubToken && (asksToConnect || asksForGithubWork || repoPath)) {
      setGithubBoxOpen(true);
      replyLocally(GITHUB_BOX_OPENED_REPLY);
      return;
    }
    if (asksToConnect && !repoPath) {
      replyLocally(
        githubUser
          ? `✅ GitHub pehle se connect hai — account: **@${githubUser.login}**. Repo ka link aur kya karna hai woh bhejo.`
          : githubSetupReply(true, false),
      );
      return;
    }
    if (asksForGithubWork && !repoPath) {
      const alreadyAsked = active.messages.some(
        (message) =>
          message.role === "assistant" &&
          /Repo ka GitHub URL|repo ka link nahi mila/i.test(message.content),
      );
      replyLocally(githubSetupReply(true, alreadyAsked));
      return;
    }

    // GitHub repo flow: repo link + token → repo padho, fix karwao, push karwao.
    let repoBranch = "";
    if (repoPath) {
      setLiveStatus("📂 Repo khoul raha hoon…");
      try {
        const ctx = await fetchRepoContext({
          repo: repoPath,
          token: settings.githubToken,
          branch: "",
          onProgress: (label) => setLiveStatus(`📂 ${label}`),
        });
        repoBranch = ctx.branch;
        attachments = [
          ...attachments,
          {
            id: uid(),
            name: `${ctx.repo} (branch: ${ctx.branch})`,
            type: "text" as const,
            mime: "text/plain",
            url: "",
            size: ctx.prompt.length,
            summary: `GitHub repo · ${ctx.fileCount} files · ${ctx.readCount} padhe`,
            text: ctx.prompt,
          },
        ];
      } catch (error) {
        if (error instanceof GithubAuthError) {
          patchActive((c) => ({
            ...c,
            messages: [
              ...c.messages,
              { id: uid(), role: "user", content: text, attachments, links, createdAt: Date.now() },
            ],
            updatedAt: Date.now(),
          }));
          expireGithub();
          if (viaVoice) speak(GITHUB_EXPIRED_REPLY);
          return;
        }
        patchActive((c) => ({
          ...c,
          messages: [
            ...c.messages,
            { id: uid(), role: "user", content: text, attachments, links, createdAt: Date.now() },
            {
              id: uid(),
              role: "assistant",
              content: `⚠️ Repo nahi khula: ${(error as Error).message}\n\nRepo ka link aur token dono sahi hon — token me \`Contents: Read and write\` permission aur us repo ka access hona chahiye.`,
              createdAt: Date.now(),
            },
          ],
          updatedAt: Date.now(),
        }));
        return;
      } finally {
        setLiveStatus("");
      }
    }

    const userMessage: Message = {
      id: uid(),
      role: "user",
      content: text,
      attachments,
      links,
      target,
      createdAt: Date.now(),
    };
    const assistantId = uid();

    patchActive((c) => ({
      ...c,
      title:
        c.messages.length === 0
          ? (text || attachments[0]?.name || "Media session").slice(0, 40)
          : c.title,
      messages: [
        ...c.messages,
        userMessage,
        { id: assistantId, role: "assistant", content: "", createdAt: Date.now() },
      ],
      updatedAt: Date.now(),
    }));

    setBusy(true);
    setLiveStatus("");
    const controller = new AbortController();
    abortRef.current = controller;

    // Image generation / editing: explicit ✨ toggle, or auto-detected
    // ("photo edit karo", "image banao", "background hatao"…).
    const sourceImages = attachments
      .filter((a) => a.type === "image" && a.dataUrl)
      .map((a) => a.dataUrl!);
    if (imageMode || wantsImage(text, sourceImages.length > 0)) {
      const setAssistant = (content: string, images?: string[]) =>
        patchActive((c) => ({
          ...c,
          messages: c.messages.map((m): Message =>
            m.id === assistantId
              ? { ...m, content, ...(images ? { images } : {}) }
              : m,
          ),
        }));
      try {
        setAssistant("🎨 Image banayi ja rahi hai… thoda ruko.");
        const dataUrl = await generateImage({
          prompt: text,
          images: sourceImages,
          signal: controller.signal,
        });
        setAssistant(
          sourceImages.length
            ? "✅ Photo edit ho gayi — neeche dekho. Download button se save kar sakte ho."
            : "✅ Image ready — neeche dekho. Download button se save kar sakte ho.",
          [dataUrl],
        );
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          toast.error((error as Error).message);
          setAssistant(`⚠️ ${(error as Error).message}`);
        }
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
      return;
    }

    let full = "";
    let queue = "";
    let timer = 0;
    let done = false;
    setThinking("");

    // Typewriter drain: even if the model sends one big chunk, the UI reveals
    // it letter by letter (DeepSeek style) instead of pasting it at once.
    const tick = () => {
      if (!queue) {
        timer = 0;
        return;
      }
      // Faster when a lot is buffered, so long answers never lag behind.
      const step = Math.max(2, Math.ceil(queue.length / 18));
      const chunk = queue.slice(0, step);
      queue = queue.slice(step);
      patchActive((c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.id === assistantId ? { ...m, content: m.content + chunk } : m,
        ),
      }));
      timer = window.setTimeout(tick, 16);
    };
    const pump = () => {
      if (!timer) timer = window.setTimeout(tick, 16);
    };
    const drainAll = async () => {
      done = true;
      while (queue) await new Promise<void>((r) => setTimeout(r, 12));
      if (timer) window.clearTimeout(timer);
      timer = 0;
    };
    void done;

    try {
      const requestMessages = repoPath
        ? [
            ...active.messages.map((message) =>
              message.attachments
                ? {
                    ...message,
                    attachments: message.attachments.filter(
                      (attachment) =>
                        !(
                          attachment.summary?.startsWith("GitHub repo ·") &&
                          attachment.name.startsWith(`${repoPath} `)
                        ),
                    ),
                  }
                : message,
            ),
            userMessage,
          ]
        : [...active.messages, userMessage];
      await streamChat({
        messages: requestMessages,
        settings,
        attachments,
        links,
        targetPlatform: target,
        signal: controller.signal,
        onReasoning: (chunk) => {
          setThinking((prev) => (prev + chunk).slice(-400));
        },
        onDelta: (chunk) => {
          if (!full) setThinking("");
          full += chunk;
          queue += chunk;
          // Live activity status — show what the AI is currently building.
          const lines = full.split("\n").length;
          if (/```html/i.test(full)) setLiveStatus(`🌐 Website ka code likh raha hoon… (${lines} lines)`);
          else if (/```(js|ts|jsx|tsx)/i.test(full)) setLiveStatus(`⚙️ JavaScript code likh raha hoon… (${lines} lines)`);
          else if (/```python/i.test(full)) setLiveStatus(`🐍 Python code likh raha hoon… (${lines} lines)`);
          else if (/```css/i.test(full)) setLiveStatus(`🎨 CSS styles likh raha hoon… (${lines} lines)`);
          else if (/```(\w*)/.test(full)) setLiveStatus(`💻 Code likh raha hoon… (${lines} lines)`);
          else if (full.length > 40) setLiveStatus(`✍️ Jawab likh raha hoon… (${full.length} chars)`);
          // Live website preview while the AI is still typing the file.
          const open = /```html\s*\n([\s\S]*)/i.exec(full);
          if (open?.[1]) {
            const live = open[1].split("```")[0]!;
            setPlayground({ code: live, lang: "html" });
          }
          pump();
        },
      });
      await drainAll();
      setThinking("");
      setLiveStatus("");
      if (viaVoice) speak(full);


      // Auto-open the live preview when a full website/app was generated.
      const html = /```html\s*\n([\s\S]*?)```/i.exec(full);
      if (html?.[1]) setPlayground({ code: html[1].trim(), lang: "html" });

      // GitHub push payload: AI ke jawab se changed files + commit message nikaalo.
      if (repoPath) {
        const blocks = extractFileBlocks(full);
        if (blocks.length)
          setPushTargets((p) => ({
            ...p,
            [assistantId]: {
              repo: repoPath,
              branch: repoBranch,
              token: settings.githubToken,
              files: blocks,
              commitMessage: extractCommitMessage(full),
            },
          }));
      }



    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        toast.error((error as Error).message);
        patchActive((c) => ({
          ...c,
          messages: c.messages.map((m) =>
            m.id === assistantId
              ? { ...m, content: `⚠️ ${(error as Error).message}` }
              : m,
          ),
        }));
      }
    } finally {
      setBusy(false);
      setThinking("");
      setLiveStatus("");
      abortRef.current = null;
    }
  };

  const exportMarkdown = () => {
    const md = active.messages
      .map(
        (m) =>
          `## ${m.role === "user" ? "You" : "PIXELGRAM"}\n\n${m.content}${
            m.attachments?.length
              ? `\n\n_Attachments: ${m.attachments.map((a) => a.name).join(", ")}_`
              : ""
          }`,
      )
      .join("\n\n---\n\n");
    const blob = new Blob([`# ${active.title}\n\n${md}`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${active.title.replace(/\s+/g, "-").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Chat exported as Markdown");
  };

  return (
    <div className="flex h-[100dvh] gap-3 overflow-hidden p-2 sm:p-3">
      <Toaster />
      {/* Nebula aurora backdrop — floats behind all glass panels */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <span className="aurora left-[-12%] top-[-18%] size-[42rem] bg-primary/20" />
        <span className="aurora right-[-16%] top-[6%] size-[36rem] bg-accent/20 [animation-delay:-8s]" />
        <span className="aurora bottom-[-24%] left-[28%] size-[40rem] bg-accent-2/15 [animation-delay:-15s]" />
      </div>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-background/70 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <Sidebar
        conversations={conversations}
        activeId={active.id}
        files={files}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNew={() => {
          const c = newConversation();
          setConversations((list) => [c, ...list]);
          setActiveId(c.id);
          setSidebarOpen(false);
          setPlayground(null);
          setFullscreen(false);
          abortRef.current?.abort();
          setBusy(false);
          toast.success("New chat ready");
        }}
        onSelect={(id) => {
          setActiveId(id);
          setSidebarOpen(false);
          setPlayground(null);
          setFullscreen(false);
        }}
        onDelete={(id) =>
          setConversations((list) => {
            const next = list.filter((c) => c.id !== id);
            const safe = next.length ? next : [newConversation()];
            if (id === active.id) setActiveId(safe[0]!.id);
            return safe;
          })
        }
        onClear={() => {
          patchActive((c) => ({ ...c, messages: [], title: "New session" }));
          toast.success("Chat cleared");
        }}
        onExport={exportMarkdown}
        onSettings={() => setSettingsOpen(true)}
      />

      <main className="flex min-w-0 flex-1 flex-col gap-3">
        <header className="glass-strong [--shadow-float:none] flex items-center justify-between rounded-2xl px-3 py-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary lg:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="size-5" />
            </button>
            <span className="bg-brand-gradient hidden size-8 items-center justify-center rounded-xl sm:flex">
              <Sparkles className="size-4 text-primary-foreground" />
            </span>
            <div>
              <h1 className="truncate text-sm font-semibold">{active.title}</h1>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-1.5 animate-pulse rounded-full bg-primary" /> PIXELGRAM AI ·
                live
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {playground && (
              <button
                onClick={() => {
                  setPlayground(null);
                  setFullscreen(false);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-border/70 px-2.5 py-1.5 text-xs text-muted-foreground transition hover:text-primary md:hidden"
              >
                <ArrowLeft className="size-3.5" /> Chat
              </button>
            )}
            <button
              onClick={() => setPlayground((p) => p ?? { code: "", lang: "html" })}
              className="hidden items-center gap-1.5 rounded-lg border border-border/70 px-2.5 py-1.5 text-xs text-muted-foreground transition hover:text-primary md:flex"
            >
              <Code2 className="size-3.5" /> Playground
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              aria-label="Settings"
            >
              <SettingsIcon className="size-4" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 gap-3">
          <section
            className={`min-w-0 flex-1 flex-col gap-3 ${playground ? "hidden md:flex" : "flex"}`}
          >
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto pr-1">
              {active.messages.length === 0 ? (
                <div className="relative flex min-h-full flex-col items-center justify-center px-4 py-10 text-center">
                  <span
                    aria-hidden
                    className="aurora float-y left-[6%] top-[14%] -z-10 size-44 bg-primary/25 [animation-delay:-4s]"
                  />
                  <span
                    aria-hidden
                    className="aurora float-y right-[8%] top-[34%] -z-10 size-36 bg-accent/25 [animation-delay:-6s]"
                  />
                  <span
                    aria-hidden
                    className="aurora float-y bottom-[6%] left-[38%] -z-10 size-40 bg-accent-2/20 [animation-delay:-9s]"
                  />

                  <span className="glass mb-5 mt-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.3em] text-muted-foreground">
                    <Sparkles className="size-3.5 text-primary" /> AI Super-App
                  </span>

                  <span className="spin-ring bg-brand-gradient isolate mb-5 flex size-16 items-center justify-center rounded-3xl">
                    <Sparkles className="size-7 text-primary-foreground" />
                  </span>

                  <h2 className="text-balance text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl">
                    <span className="text-brand-gradient inline-block pb-1">PIXELGRAM</span>
                    <span className="mt-1.5 block text-lg font-semibold text-foreground sm:text-xl">
                      bolo · dikhao · banwao — sab live
                    </span>
                  </h2>
                  <p className="mt-3 max-w-md text-sm text-muted-foreground">
                    Photo, video, PDF, code ya poora ZIP project upload karo — sawal pucho, ya
                    website/app banwao aur usi jagah live preview me chalao.
                  </p>

                  <div className="mb-auto mt-8 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {SUGGESTIONS.map((s) => (
                      <button
                        key={s.label}
                        onClick={() => setAutoType({ id: Date.now(), text: s.text })}
                        disabled={busy}
                        style={{ animationDelay: `${SUGGESTIONS.indexOf(s) * 90}ms` }}
                        className="glass glow-card pop-in flex items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-sm"
                      >
                        <span className="bg-brand-gradient flex size-9 shrink-0 items-center justify-center rounded-xl">
                          <s.icon className="size-4 text-primary-foreground" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold">{s.label}</span>
                          <span className="line-clamp-2 block text-xs text-muted-foreground">
                            {s.text}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mx-auto flex max-w-3xl flex-col gap-4 pb-4">
                  {active.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`msg-in ${
                        m.role === "user"
                          ? "flex justify-end"
                          : "flex items-start justify-start gap-2.5"
                      }`}
                    >
                      {m.role === "assistant" && (
                        <span
                          aria-hidden
                          className="glass mt-1 flex size-7 shrink-0 items-center justify-center rounded-full"
                        >
                          <Sparkles className="size-3.5 text-primary" />
                        </span>
                      )}
                      <div
                        className={
                          m.role === "user"
                            ? "bubble-user max-w-[85%] rounded-2xl rounded-br-md px-4 py-3"
                            : "min-w-0 flex-1 rounded-2xl px-1 py-1"
                        }
                      >
                        {!!m.attachments?.length && (
                          <div className="mb-2 flex flex-wrap gap-2">
                            {m.attachments.map((a) =>
                              a.type === "image" && a.url ? (
                                <img
                                  key={a.id}
                                  src={a.url}
                                  alt={a.name}
                                  className="size-28 rounded-lg object-cover"
                                />
                              ) : a.type === "video" && a.url ? (
                                <video
                                  key={a.id}
                                  src={a.url}
                                  controls
                                  className="h-28 rounded-lg object-cover"
                                />
                              ) : (
                                <span
                                  key={a.id}
                                  className="glass flex max-w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs"
                                >
                                  <FileCode2 className="size-4 shrink-0 text-primary" />
                                  <span className="min-w-0">
                                    <span className="block truncate font-medium">{a.name}</span>
                                    <span className="block text-[10px] text-muted-foreground">
                                      {a.summary ?? prettySize(a.size)}
                                    </span>
                                  </span>
                                </span>
                              ),
                            )}
                          </div>
                        )}

                        {m.role === "assistant" && !m.content ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="flex items-center gap-2 text-sm text-primary">
                              <span className="flex gap-1">
                                <i className="dot-pulse" />
                                <i className="dot-pulse [animation-delay:150ms]" />
                                <i className="dot-pulse [animation-delay:300ms]" />
                              </span>
                              <span className="shimmer-text font-medium">Likh raha hoon…</span>
                            </span>
                            {!!thinking && (
                              <span className="line-clamp-2 text-xs text-muted-foreground/80">
                                {thinking.replace(/\s+/g, " ").slice(-160)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <Markdown
                            content={m.content}
                            onOpenCode={(code, lang) => setPlayground({ code, lang })}
                          />
                        )}

                        {!!m.images?.length && (
                          <div className="mt-3 flex flex-col gap-3">
                            {m.images.map((src, i) => (
                              <figure key={i} className="overflow-hidden rounded-xl">
                                <img
                                  src={src}
                                  alt="PIXELGRAM generated"
                                  className="w-full rounded-xl"
                                />
                                <div className="mt-2 flex gap-2">
                                  <a
                                    href={src}
                                    download={`pixelgram-${Date.now()}.png`}
                                    className="bg-brand-gradient flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:opacity-90"
                                  >
                                    <Download className="size-3.5" /> Download
                                  </a>
                                </div>
                              </figure>
                            ))}
                          </div>
                        )}

                        {m.role === "assistant" && pushTargets[m.id] && (
                          <GithubPushBar
                            repo={pushTargets[m.id]!.repo}
                            branch={pushTargets[m.id]!.branch}
                            token={settings.githubToken || pushTargets[m.id]!.token}
                            onAuthExpired={expireGithub}
                            files={pushTargets[m.id]!.files}
                            commitMessage={pushTargets[m.id]!.commitMessage}
                            busy={busy}
                            pushed={pushTargets[m.id]!.pushed}
                            onPushed={(info) =>
                              setPushTargets((p) => ({
                                ...p,
                                [m.id]: { ...p[m.id]!, pushed: info },
                              }))
                            }
                          />
                        )}
                      </div>
                    </div>
                  ))}
                  {busy && liveStatus && (
                    <div className="glass ring-glow msg-in flex items-center gap-2 self-start rounded-full px-3.5 py-2 text-xs text-muted-foreground">
                      <span className="flex gap-1">
                        <i className="dot-pulse" />
                        <i className="dot-pulse [animation-delay:150ms]" />
                        <i className="dot-pulse [animation-delay:300ms]" />
                      </span>
                      <span className="shimmer-text font-medium">{liveStatus}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mx-auto w-full max-w-3xl">
              <ChatInput
                onSend={send}
                busy={busy}
                onStop={() => abortRef.current?.abort()}
                onVoice={() => setVoiceOpen(true)}
                autoType={autoType}
              />
            </div>
          </section>

          {playground && (
            <section
              className={
                fullscreen
                  ? "fixed inset-0 z-50 bg-background/95 p-2 backdrop-blur-sm sm:p-3"
                  : "min-w-0 flex-1"
              }
            >
              <Playground
                code={playground.code}
                lang={playground.lang}
                streaming={busy}
                fullscreen={fullscreen}
                onToggleFullscreen={() => setFullscreen((f) => !f)}
                onCodeChange={(code) => setPlayground((p) => (p ? { ...p, code } : p))}
                onClose={() => {
                  setPlayground(null);
                  setFullscreen(false);
                }}
              />
            </section>
          )}
        </div>
      </main>

      <GithubConnectDialog
        open={githubBoxOpen}
        onOpenChange={setGithubBoxOpen}
        onConnected={(token, user) => {
          connectGithub(token, user);
          patchActive((c) => ({
            ...c,
            messages: [
              ...c.messages,
              { id: uid(), role: "assistant", content: githubConnectedReply(user), createdAt: Date.now() },
            ],
            updatedAt: Date.now(),
          }));
        }}
      />
      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
        onChange={setSettings}
        githubUser={githubUser}
        onConnectGithub={() => {
          setSettingsOpen(false);
          setGithubBoxOpen(true);
        }}
        onDisconnectGithub={() => {
          clearGithubSession(localStorage);
          setSettings((current) => ({ ...current, githubToken: "" }));
          setGithubUser(null);
        }}
      />

      {voiceOpen && (
        <VoiceMode
          onClose={() => setVoiceOpen(false)}
          onPlayStore={(hit) =>
            patchActive((c) => ({
              ...c,
              messages: [
                ...c.messages,
                {
                  id: uid(),
                  role: "assistant" as const,
                  content: `🎙️ Voice se Play Store khola — **${hit.app_name}** search ho raha hai.\n\nApp ke page par **Install** dabao, wo tumhare phone me download ho jayega.\n\n[Play Store me kholo ↗](${hit.url})`,
                  createdAt: Date.now(),
                },
              ],
              updatedAt: Date.now(),
            }))
          }
        />
      )}
    </div>
  );
}
