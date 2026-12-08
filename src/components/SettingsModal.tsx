import { KeyRound } from "lucide-react";
import { MODELS, type Settings } from "@/lib/ai";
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
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  settings: Settings;
  onChange: (s: Settings) => void;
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
            PIXELGRAM AI is built in. GitHub token sirf is tab ke memory mein rahega, reload ke baad
            dobara daalna hoga—use chat mein kabhi mat bhejna.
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

          <div className="space-y-1.5">
            <Label htmlFor="github">GitHub token (repo padhne + push ke liye)</Label>
            <Input
              id="github"
              type="password"
              placeholder="ghp_… ya github_pat_…"
              value={settings.githubToken}
              onChange={(e) => set("githubToken", e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Token me <code>Contents: Read and write</code> permission honi chahiye. Yahin token
              daalo; chat me repo link aur exact change bhejo. PIXELGRAM files padhega aur commit se
              pehle Push button dikhayega.
            </p>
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
