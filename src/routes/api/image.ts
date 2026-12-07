import { createFileRoute } from "@tanstack/react-router";

type Body = { prompt?: string; images?: string[] };

export const Route = createFileRoute("/api/image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env["LOVABLE_API_KEY"];
        if (!key) return new Response("AI is not configured", { status: 500 });

        const { prompt, images } = (await request.json()) as Body;
        if (!prompt?.trim() && !images?.length) {
          return new Response("Prompt is required", { status: 400 });
        }

        const content: unknown[] = [
          {
            type: "text",
            text:
              prompt?.trim() ||
              "Edit this image tastefully and return the edited image.",
          },
          ...(images ?? []).map((url) => ({ type: "image_url", image_url: { url } })),
        ];

        const res = await fetch("https://ai.gateway.lovable.dev/v1/images/generations", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model: "google/gemini-3-pro-image",
            messages: [{ role: "user", content }],
            modalities: ["image", "text"],
          }),
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => "");
          const message =
            res.status === 429
              ? "Rate limit — thoda ruk ke dobara try karo."
              : res.status === 402
                ? "AI credits khatam ho gaye. Workspace me credits add karo."
                : `Image request failed (${res.status}). ${detail.slice(0, 200)}`;
          return new Response(message, { status: res.status });
        }

        const json = (await res.json()) as { data?: { b64_json?: string }[] };
        const b64 = json.data?.[0]?.b64_json;
        if (!b64) return new Response("Image nahi bani, dobara try karo.", { status: 502 });

        return new Response(JSON.stringify({ image: `data:image/png;base64,${b64}` }), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
