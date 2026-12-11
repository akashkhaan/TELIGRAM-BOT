import { CheckCircle2, ExternalLink, Loader2, Upload, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { GithubAuthError, pushFiles, type PushFile } from "@/lib/github";

export function GithubPushBar({
  repo,
  branch,
  token,
  files,
  commitMessage,
  busy,
  pushed,
  onPushed,
  onAuthExpired,
}: {
  repo: string;
  branch: string;
  token: string;
  files: PushFile[];
  commitMessage: string;
  busy: boolean;
  pushed?: { url: string; branch: string } | undefined;
  onPushed: (info: { url: string; branch: string }) => void;
  onAuthExpired?: () => void;
}) {
  const [state, setState] = useState<"idle" | "pushing" | "error">("idle");
  const [error, setError] = useState("");

  if (pushed) {
    return (
      <div className="glass mt-3 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 text-xs">
        <CheckCircle2 className="size-4 text-green-400" />
        <span className="font-medium">
          GitHub par push ho gaya — branch <code className="text-primary">{pushed.branch}</code>
        </span>
        <a
          href={pushed.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-primary hover:underline"
        >
          Commit dekho <ExternalLink className="size-3" />
        </a>
      </div>
    );
  }

  const push = async () => {
    setState("pushing");
    setError("");
    try {
      const info = await pushFiles({
        repo,
        token,
        branch,
        files,
        message: commitMessage,
      });
      onPushed({ url: info.url, branch: info.branch });
      toast.success(`GitHub par push ho gaya (${info.branch})`);
      setState("idle");
    } catch (e) {
      if (e instanceof GithubAuthError) onAuthExpired?.();
      setError((e as Error).message);
      setState("error");
    }
  };

  return (
    <div className="glass mt-3 rounded-xl px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={push}
          disabled={busy || state === "pushing"}
          className="bg-brand-gradient flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
        >
          {state === "pushing" ? (
            <>
              <Loader2 className="size-3.5 animate-spin" /> Push ho raha hai…
            </>
          ) : (
            <>
              <Upload className="size-3.5" /> {repo} par push karo ({files.length}{" "}
              {files.length === 1 ? "file" : "files"})
            </>
          )}
        </button>
        <span className="text-[11px] text-muted-foreground">
          {branch ? `branch: ${branch}` : "default branch"} · commit:{" "}
          <span className="truncate">{commitMessage}</span>
        </span>
      </div>
      {state === "error" && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-destructive">
          <XCircle className="mt-0.5 size-3.5 shrink-0" /> {error}
        </p>
      )}
    </div>
  );
}
