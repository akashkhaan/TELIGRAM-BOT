import { Loader2, Mic, MicOff, Play, Smartphone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";

type StoreHit = { app_name: string; url: string };

/**
 * ChatGPT-style full-screen voice mode: glowing orb, mute mic + close X,
 * live captions for both speakers, Play Store handoff from voice commands.
 */
export function VoiceMode({
  onClose,
  onPlayStore,
}: {
  onClose: () => void;
  onPlayStore: (hit: StoreHit) => void;
}) {
  const [userCaption, setUserCaption] = useState("");
  const [aiCaption, setAiCaption] = useState("");
  const [speaking, setSpeaking] = useState<"user" | "ai" | null>(null);
  const storeSeen = useRef(false);
  const speakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Koi bolna band kare to 1.8s baad status wapas normal.
  const markSpeaking = (who: "user" | "ai") => {
    setSpeaking(who);
    if (speakTimer.current) clearTimeout(speakTimer.current);
    speakTimer.current = setTimeout(() => setSpeaking(null), 1800);
  };

  const handleEvent = (event: LiveEvent) => {
    // Voice se Play Store command — app turant khol do.
    if (event.type === "app.playstore") {
      const store = (event as { store?: StoreHit }).store;
      if (store?.url && !storeSeen.current) {
        storeSeen.current = true;
        window.open(store.url, "_blank", "noopener");
        onPlayStore(store);
      }
      return;
    }
    if (event.type === "session.input_transcript.delta") {
      const delta = (event as { delta?: string }).delta;
      if (typeof delta === "string") {
        setUserCaption((c) => c + delta);
        markSpeaking("user");
      }
      return;
    }
    if (event.type === "session.output_transcript.delta") {
      const delta = (event as { delta?: string }).delta;
      if (typeof delta === "string") {
        setAiCaption((c) => c + delta);
        markSpeaking("ai");
      }
    }
  };

  const voice = useLiveVoice({ onEvent: handleEvent });

  // Mic button dabate hi call start — hook ki internal guards double-start
  // aur dev double-mount dono handle karte hain.
  useEffect(() => {
    voice.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Naya call = naye captions.
  useEffect(() => {
    if (voice.status === "connecting") {
      setUserCaption("");
      setAiCaption("");
      setSpeaking(null);
      storeSeen.current = false;
      if (speakTimer.current) clearTimeout(speakTimer.current);
    }
  }, [voice.status]);

  useEffect(() => () => {
    if (speakTimer.current) clearTimeout(speakTimer.current);
  }, []);

  // Page chhup jaye to bhi call zinda rahe — sirf explicit close band karta hai.
  const status = voice.status;
  const connecting = status === "connecting" || status === "idle";
  const connected = status === "connected";
  const canStart = status === "idle" || status === "closed";

  const retry = () => {
    if (canStart) voice.start();
  };

  const close = () => {
    voice.stop();
    onClose();
  };

  const statusText = voice.error
    ? voice.error
    : connecting
      ? "Jod raha hoon…"
      : status === "stopping"
        ? "Band ho raha hai…"
        : connected
          ? speaking === "user"
            ? "Tum bol rahe ho — sun raha hoon…"
            : speaking === "ai"
              ? "Jawab de raha hoon…"
              : "Bolkar baat karo"
          : "";

  return (
    <div className="pop-in fixed inset-0 z-[60] flex flex-col items-center justify-between overflow-hidden bg-background px-6 pb-10 pt-16">
      {/* Ambient glow backdrop */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 45% at 50% 42%, color-mix(in oklab, var(--primary) 18%, transparent), transparent 70%)",
        }}
      />

      <button
        onClick={close}
        aria-label="Voice mode band karo"
        className="absolute right-5 top-5 flex size-11 items-center justify-center rounded-full border border-border/60 bg-secondary/40 text-muted-foreground transition hover:text-foreground"
      >
        <X className="size-5" />
      </button>

      <div className="relative z-10 mt-6 flex flex-col items-center">
        <p className="mb-8 text-xs uppercase tracking-[0.3em] text-muted-foreground">PIXELGRAM Voice</p>

        {/* Glowing orb */}
        <div className="relative flex size-56 items-center justify-center">
          {(connecting || connected) && (
            <>
              <span className="orb-ring" />
              <span className="orb-ring [animation-delay:1s]" />
              <span className="orb-ring [animation-delay:2s]" />
            </>
          )}
          <div
            className={`orb-core ${speaking === "ai" && connected ? "orb-speaking" : ""} ${
              speaking === "user" && connected ? "orb-listening" : ""
            } ${connecting ? "animate-pulse" : ""}`}
          />
        </div>

        {/* Live status — jod raha hoon / sun raha hoon / jawab de raha hoon */}
        {statusText && (
          <p className="mt-5 text-center text-sm text-muted-foreground" aria-live="polite">
            {statusText}
          </p>
        )}

        {/* Captions */}
        <div className="mt-10 flex min-h-32 w-full max-w-md flex-col gap-3 text-center">
          {userCaption && (
            <p className="rounded-2xl bg-secondary/50 px-4 py-2 text-sm text-muted-foreground">
              {userCaption}
            </p>
          )}
          {aiCaption && (
            <p className="glass rounded-2xl px-4 py-2 text-sm text-foreground">{aiCaption}</p>
          )}
          {!userCaption && !aiCaption && connected && (
            <p className="text-sm text-muted-foreground">
              Jaise bolo — "play store se WhatsApp download kar do" ya koi bhi sawal.
            </p>
          )}
        </div>

        {voice.error && (
          <p role="alert" className="mt-4 max-w-md text-center text-sm text-destructive">
            {voice.error}
          </p>
        )}
        {voice.playbackBlocked && (
          <button
            onClick={voice.resumePlayback}
            className="bg-brand-gradient mt-4 flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium text-primary-foreground"
          >
            <Play className="size-4" /> Awaaz chalao
          </button>
        )}
        {voice.error && canStart && (
          <button
            onClick={retry}
            className="bg-brand-gradient mt-4 flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium text-primary-foreground"
          >
            <Loader2 className="size-4" /> Dobara try karo
          </button>
        )}
      </div>

      {/* Bottom controls — mute mic + close, ChatGPT voice jaisa */}
      <div className="relative z-10 flex items-center gap-5">
        <button
          onClick={() => voice.setMuted(!voice.muted)}
          disabled={!connected}
          aria-pressed={voice.muted}
          aria-label={voice.muted ? "Mic chalu karo" : "Mic band karo"}
          className={`flex size-14 items-center justify-center rounded-full border transition ${
            voice.muted
              ? "border-destructive/60 bg-destructive/15 text-destructive"
              : "border-border/70 bg-secondary/40 text-foreground hover:bg-secondary"
          } ${!connected ? "opacity-40" : ""}`}
        >
          {voice.muted ? <MicOff className="size-6" /> : <Mic className="size-6" />}
        </button>
        <button
          onClick={close}
          aria-label="Call khatam karo"
          className="flex size-14 items-center justify-center rounded-full border border-border/70 bg-secondary/40 text-muted-foreground transition hover:bg-destructive/20 hover:text-destructive"
        >
          <X className="size-6" />
        </button>
      </div>

      <audio ref={voice.audioRef} className="hidden" />
    </div>
  );
}

/** Voice ke andar Play Store command mila — chat me bhi record karo. */
export function VoicePlayStoreNote({ hit }: { hit: StoreHit }) {
  return (
    <span className="flex items-center gap-2 text-xs text-muted-foreground">
      <Smartphone className="size-3.5" /> Voice se Play Store khula: <b>{hit.app_name}</b> —{" "}
      <a href={hit.url} target="_blank" rel="noopener" className="text-primary underline">
        wapas kholo ↗
      </a>
    </span>
  );
}
