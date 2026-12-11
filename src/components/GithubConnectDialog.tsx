import { Github, Loader2 } from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { fetchGithubUser, type GithubUser } from "@/lib/github";

/** Chat se khulne wala token box: token paste → Connect → account verify. */
export function GithubConnectDialog({
  open,
  onOpenChange,
  onConnected,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConnected: (token: string, user: GithubUser) => void;
}) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const connect = async () => {
    const value = token.trim();
    if (!value || busy) return;
    setBusy(true);
    setError("");
    try {
      const user = await fetchGithubUser(value);
      setToken("");
      onConnected(value, user);
      onOpenChange(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-strong data-[state=open]:pop-in max-w-md border-border/60">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Github className="size-4 text-primary" /> GitHub se connect karo
          </DialogTitle>
          <DialogDescription>
            Apna GitHub token yahan paste karo aur Connect dabao. Token isi browser me save rehta
            hai, refresh par dobara connect nahi karna padega. Chat me nahi jata.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void connect();
          }}
        >
          <Input
            aria-label="GitHub token"
            type="password"
            autoComplete="off"
            placeholder="ghp_… ya github_pat_…"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
          <button
            type="submit"
            disabled={!token.trim() || busy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50"
          >
            {busy && <Loader2 className="size-4 animate-spin" />}
            {busy ? "Connect ho raha hai…" : "Connect"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
