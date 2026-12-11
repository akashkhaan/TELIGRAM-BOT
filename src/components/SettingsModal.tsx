import { KeyRound } from "lucide-react";
import { MODELS, type Settings } from "@/lib/ai";
import type { GithubUser } from "@/lib/github";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export function SettingsModal({
  open,
  onOpenChange,
  settings,
  onChange,
  githubUser,
  onConnectGithub,
  onDisconnectGithub,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  settings: Settings;
  onChange: (s: Settings) => void;
  githubUser: GithubUser | null;
  onConnectGithub: () => void;
  onDisconnectGithub: () => void;
}) {
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange({ ...settings, [key]: value });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong data-[state=open]:pop-in max-w-lg border-border/60">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" /> API keys & model
          </DialogTitle>
          <DialogDescription>
            PIXELGRAM AI is built in. GitHub connection isi browser me save rehta hai; token
            expire hone tak dobara connect nahi karna padega.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="model">PIXELGRAM engine</Label>
            <select
              id="model"
              value={settings.model}
              onChange={(e) => set("model", e.target.value)}
              className="h-10 w-full rounded-md border border-border/70 bg-secondary/40 px-3 text-sm outline-none"
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="openai">OpenAI (optional)</Label>
            <Input
              id="openai"
              type="password"
              placeholder="sk-..."
              value={settings.openaiKey}
              onChange={(e) => set("openaiKey", e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hf">Hugging Face</Label>
              <Input
                id="hf"
                type="password"
                placeholder="hf_..."
                value={settings.huggingfaceKey}
                onChange={(e) => set("huggingfaceKey", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep">Replicate</Label>
              <Input
                id="rep"
                type="password"
                placeholder="r8_..."
                value={settings.replicateKey}
                onChange={(e) => set("replicateKey", e.target.value)}
              />
            </div>
          </div>

          <div className="glass flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-medium">GitHub</p>
              <p className="truncate text-xs text-muted-foreground">
                {githubUser ? `Connected: @${githubUser.login}` : "Connect nahi hai"}
              </p>
            </div>
            <button
              type="button"
              onClick={githubUser ? onDisconnectGithub : onConnectGithub}
              className="shrink-0 rounded-lg border border-border/70 px-3 py-1.5 text-xs font-semibold"
            >
              {githubUser ? "Disconnect" : "Connect"}
            </button>
          </div>

          <div className="glass flex items-center justify-between rounded-xl px-3 py-2.5">
            <div>
              <p className="text-sm font-medium">Streaming responses</p>
              <p className="text-xs text-muted-foreground">Type out answers token by token</p>
            </div>
            <Switch
              checked={settings.streaming}
              onCheckedChange={(v) => set("streaming", v)}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
