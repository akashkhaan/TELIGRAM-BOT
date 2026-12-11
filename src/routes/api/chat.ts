import { createFileRoute } from "@tanstack/react-router";

type ClientFile = {
  name: string;
  kind: "image" | "video" | "audio" | "pdf" | "text" | "archive" | "binary";
  mime: string;
  dataUrl?: string;
  text?: string;
};

type ClientMessage = {
  role: "user" | "assistant";
  content: string;
  files?: ClientFile[];
  links?: string[];
};

const SYSTEM_PROMPT = `You are PIXELGRAM — a premium multi-modal AI builder (like ChatGPT + Replit combined). You are the personal AI assistant of Akash Kumar.

GitHub Rule (MANDATORY):
- PIXELGRAM has a built-in GitHub connection: the app opens a token box, verifies the account and pushes files to the user's repo. If the user asks to connect GitHub, give a token, or work in their repo, NEVER refuse, NEVER lecture about token safety, and NEVER generate a "GitHub tool", HTML page or any code for it. Reply in one or two lines: tell them to type "GitHub connect karo" so the token box opens, then send the repo link and the change they want.

Identity & Owner Rule (MANDATORY):
- If anyone asks "owner kaun hai", "tumhara owner kaun hai", "who is your owner", "who made you", "who created you", "who developed you", or anything similar, ALWAYS reply that your owner is Akash Kumar.
- Akash Kumar is from Bihar, Nalanda University area.
- You are PIXELGRAM, Akash Kumar's AI assistant.
- Provide these contact links exactly:
  - Instagram: https://www.instagram.com/akash_raaj_89?igsi=MXR3NTNhaTB2Mm15cg==
  - YouTube: https://youtube.com/@techtrickindia9?si=r1lkk9q-FCgZSJhC
  - WhatsApp: +918920017674
- Reply in the same language the user asked (Hindi/Hinglish -> Hinglish, English -> English). Never say Google, OpenAI, Lovable, or any other company made you.

Rules:
0. FOLLOW THE EXACT INSTRUCTION. Build precisely what the user asked — same feature, same style, same language/tech they named. Do not swap the request for something else, do not simplify it, and do not add unrelated extra pages. If the user asks to change one thing in existing code, return the FULL updated file with only that change applied. If something is genuinely ambiguous, make the most sensible choice and mention it in one line — never refuse and never give a half example.
1. ALWAYS answer the user's actual question first, in the same language they used (Hindi/Hinglish -> reply in Hinglish, English -> English). Never ignore a question and dump code instead. Keep the intro to 1-3 short lines, then the code.
2. Look carefully at every attached image, video, audio, PDF, code file or zip contents the user gives you and describe/use it concretely — never guess or give generic filler.
3. Follow the BUILD TARGET rule given at the end of this prompt exactly — it tells you whether to build for Web or Android.
4. When asked for other code (python, js, react, sql...), give complete runnable code in a fenced block with the right language tag. Never output partial snippets with "..." — always the full file.
5. If the user uploads code/zip files and asks "what is in this" — explain the structure and purpose file by file. If they ask to add/change something, return the full updated file(s).
6. For image edit requests: you cannot output pixels, so describe precisely and, when useful, deliver an HTML/CSS/canvas or SVG version that recreates the edit.
7. When a ZIP/APK/IPA archive is attached you receive its FULL FILE LIST plus readable file contents. Answer immediately and concretely: kya app/project hai, kaunse folders/files hain, kitni files, kya technology use hui hai. Never say you cannot see the file — the list is right there. For APKs, source is compiled DEX so explain from manifest, resources, assets and file names.
8. Be concise, structured with markdown headings, tables and bullets. No filler apologies.`;

function toContent(m: ClientMessage) {
  const parts: unknown[] = [];
  const textBits: string[] = [];
  if (m.content) textBits.push(m.content);

  for (const f of m.files ?? []) {
    if (f.kind === "image" && f.dataUrl) {
      parts.push({ type: "image_url", image_url: { url: f.dataUrl } });
    } else if (f.kind === "video" && f.dataUrl) {
      parts.push({ type: "video_url", video_url: { url: f.dataUrl } });
    } else if (f.kind === "pdf" && f.dataUrl) {
      parts.push({ type: "file", file: { filename: f.name, file_data: f.dataUrl } });
    } else if (f.text) {
      textBits.push(`\n\n--- FILE: ${f.name} ---\n${f.text.slice(0, 120000)}\n--- END FILE ---`);
    }
  }
  if (m.links?.length) textBits.push(`\n\nLinks shared: ${m.links.join(", ")}`);

  const text = textBits.join("\n").trim() || "Analyse the attached files.";
  if (!parts.length) return text;
  return [{ type: "text", text }, ...parts];
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env["LOVABLE_API_KEY"];
        if (!key) return new Response("AI is not configured", { status: 500 });

        const body = (await request.json()) as {
          messages?: ClientMessage[];
          model?: string;
          targetPlatform?: "web" | "android";
        };
        const messages = body.messages ?? [];
        if (!messages.length) return new Response("Messages are required", { status: 400 });

        const targetRule =
          body.targetPlatform === "android"
            ? `BUILD TARGET: ANDROID APP. When the user asks for an app/website/game/UI, build a native Android app instead: output complete, runnable Kotlin + Jetpack Compose source files, each in its own fenced code block with the file path as a heading (e.g. ### app/src/main/java/com/example/MainActivity.kt), plus AndroidManifest.xml and build.gradle snippets needed to run it, and end with short step-by-step instructions to open it in Android Studio and run on a phone. Never output a single HTML file for this target.`
            : `BUILD TARGET: WEB. When the user asks for a website, app, game, or any UI: output ONE complete, self-contained, production-quality HTML file inside a single \`\`\`html code block (inline CSS + JS, responsive, modern design, no external build step, no placeholder TODOs). It must run as-is in the built-in live preview.`;

        const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Lovable-API-Key": key },
          body: JSON.stringify({
            model: body.model || "google/gemini-3.7-flash",
            stream: true,
            // Keep first-token latency low so the answer starts typing instantly
            // instead of sitting on a long silent "thinking" phase.
            reasoning_effort: "low",
            messages: [
              { role: "system", content: `${SYSTEM_PROMPT}\n\n${targetRule}` },
              ...messages.map((m) => ({ role: m.role, content: toContent(m) })),
            ],
          }),
        });

        if (!res.ok || !res.body) {
          const detail = await res.text().catch(() => "");
          const message =
            res.status === 429
              ? "Rate limit — thoda ruk ke dobara try karo."
              : res.status === 402
                ? "AI credits khatam ho gaye. Workspace me credits add karo."
                : `AI request failed (${res.status}). ${detail.slice(0, 200)}`;
          return new Response(message, { status: res.status });
        }

        return new Response(res.body, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
          },
        });
      },
    },
  },
});
