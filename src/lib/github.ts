// Browser GitHub client — repo padhna, files fix karna aur push karna.
// Token user ke browser me hi rehta hai (Settings me save hota hai).

const API = "https://api.github.com";

export type PushFile = { path: string; content: string };

const GITHUB_TOKEN_PATTERN =
  "\\b(?:gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255})\\b";

/** Detects common GitHub access-token formats without logging or returning the value. */
export function containsGithubToken(value: string): boolean {
  return new RegExp(GITHUB_TOKEN_PATTERN, "i").test(value);
}

/** Returns the first GitHub token in the text so the app can connect with it. */
export function extractGithubToken(value: string): string | null {
  return new RegExp(GITHUB_TOKEN_PATTERN, "i").exec(value)?.[0] ?? null;
}

/** Removes GitHub access tokens before chat content is displayed, sent, or saved. */
export function redactGithubTokens(value: string): string {
  return value.replace(new RegExp(GITHUB_TOKEN_PATTERN, "gi"), "[GitHub token removed]");
}

/** Detects repo-related requests to add, edit, fix, or push code. */
export function isGithubActionRequest(text: string): boolean {
  const mentionsGithub = /\b(?:github|git[\s-]?hub|repo|repository)\b/i.test(text);
  const asksForWork =
    /\b(?:add\w*|fix\w*|change\w*|push\w*|commit\w*|edit\w*|update\w*|work\w*|modify\w*|build\w*|code|kar(?:na|ni|ne|ke|wa\w*|o|e|oge|doge)?|sakte|sakta|sakti|chahiye)\b/i.test(
      text,
    );

  return mentionsGithub && asksForWork;
}

/** Detects "GitHub se connect ho jao / token deta hu / box kholo" style requests. */
export function isGithubConnectRequest(text: string): boolean {
  const mentionsGithub = /\b(?:github|git[\s-]?hub)\b/i.test(text);
  const asksToConnect =
    /\b(?:connect\w*|token|login|log\s?in|sign\s?in|jod\w*|jud\w*|box)\b/i.test(text);
  const justAsking = /\b(?:what\s+is|what's|kya\s+(?:hai|hota|hoti))\b/i.test(text);
  return mentionsGithub && asksToConnect && !justAsking;
}

export type GithubUser = { login: string; name: string | null };

/** Token verify karke GitHub account ka naam lata hai. */
export async function fetchGithubUser(token: string): Promise<GithubUser> {
  const user = await gh<{ login: string; name?: string | null }>("/user", token);
  return { login: user.login, name: user.name ?? null };
}

export function githubConnectedReply(user: GithubUser): string {
  const who = user.name ? `**${user.name}** (@${user.login})` : `**@${user.login}**`;
  return `✅ GitHub connect ho gaya — account: ${who}.\n\nAb repo ka link (\`https://github.com/owner/repo\`) aur kya karna hai woh bhejo. Main files padh kar change tayyar karunga aur Push button se seedha repo me daal dunga.`;
}

export const GITHUB_BOX_OPENED_REPLY =
  "🔑 GitHub token ka box khol diya hai. Usme token paste karo aur **Connect** dabao — connect hote hi main aapka account naam bata dunga.";

type GhRepo = { full_name: string; default_branch: string; description?: string };
type GhTree = { tree: { path: string; type: string; size?: number }[]; truncated?: boolean };
type GhContent = { content?: string; encoding?: string; name?: string; type?: string };

/** GitHub ne token reject kiya (401) — token galat hai ya expire ho gaya. */
export class GithubAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GithubAuthError";
  }
}

export const GITHUB_EXPIRED_REPLY =
  "⚠️ Aapka GitHub token expire ho gaya hai. Naye token se dobara connect kare — token ka box khol diya hai, naya token paste karke **Connect** dabao.";

const GITHUB_SESSION_KEY = "pixelgram.github";
type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Connect hone ke baad token + account isi browser me save — refresh par dobara connect nahi karna padta. */
export function saveGithubSession(store: KeyValueStore, token: string, user: GithubUser): void {
  store.setItem(GITHUB_SESSION_KEY, JSON.stringify({ token, user }));
}

export function loadGithubSession(store: KeyValueStore): { token: string; user: GithubUser } | null {
  try {
    const raw = store.getItem(GITHUB_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown; user?: { login?: unknown; name?: unknown } };
    if (typeof parsed.token !== "string" || !parsed.token.trim()) return null;
    if (typeof parsed.user?.login !== "string") return null;
    return {
      token: parsed.token,
      user: { login: parsed.user.login, name: typeof parsed.user.name === "string" ? parsed.user.name : null },
    };
  } catch {
    return null;
  }
}

export function clearGithubSession(store: KeyValueStore): void {
  store.removeItem(GITHUB_SESSION_KEY);
}

async function gh<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!res.ok) {
    let detail = "";
    try {
      detail = ((await res.json()) as { message?: string })?.message ?? "";
    } catch {
      /* non-JSON error body */
    }
    if (res.status === 401)
      throw new GithubAuthError("GitHub token invalid ya expire ho gaya (401). Naya token banao.");
    if (res.status === 403)
      throw new Error(
        `GitHub ne access mana kiya (403). ${detail} Token me 'Contents: Read and write' permission aur us repo ka access check karo.`,
      );
    if (res.status === 404)
      throw new Error(`Repo ya file nahi mili (404). ${detail} Repo name sahi hai?`);
    if (res.status === 422) throw new Error(`GitHub ne request reject ki (422). ${detail}`);
    throw new Error(`GitHub error ${res.status}. ${detail}`);
  }
  return (await res.json()) as T;
}

/** "https://github.com/owner/repo" ya "git@github.com:owner/repo.git" → "owner/repo" */
export function parseRepo(text: string): string | null {
  const m =
    /github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?=$|[/?#\s.,)])/i.exec(text) ??
    /git@github\.com:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)\.git/i.exec(text);
  if (!m) return null;
  return `${m[1]}/${m[2]!.replace(/\.git$/i, "")}`;
}

/** Reuse the latest repository link from this chat for follow-up work requests. */
export function findRecentGithubRepo(
  messages: Array<{ role: string; content: string; links?: string[] }>,
): string | null {
  for (const message of [...messages].reverse()) {
    if (message.role !== "user") continue;
    const repo = parseRepo([message.content, ...(message.links ?? [])].join(" "));
    if (repo) return repo;
  }
  return null;
}

export function githubSetupReply(hasToken: boolean, alreadyAsked: boolean): string {
  if (alreadyAsked) {
    return "Abhi tak repo ka link nahi mila. `https://github.com/owner/repo` ke saath kya add/fix karna hai bhejo. Token sirf Settings → GitHub token mein rakho, chat mein nahi.";
  }
  return hasToken
    ? "Haan, PIXELGRAM repo ki files padhkar real changes tayyar karega. GitHub repo URL (`https://github.com/owner/repo`) aur exact change bhejo; token isi tab ke Settings → GitHub token mein rakho, chat mein nahi. Changes ke baad repo par commit karne ke liye Push button milega."
    : "Haan, PIXELGRAM repo ki files padhkar real changes tayyar karega. Pehle Settings → GitHub token mein token daalo—chat mein mat bhejo. Phir GitHub repo URL (`https://github.com/owner/repo`) aur exact change bhejo; changes ke baad repo par commit karne ke liye Push button milega.";
}

function decodeBase64Utf8(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

const SKIP_DIR_RE =
  /(^|\/)(node_modules|\.git|dist|build|out|\.next|\.nuxt|vendor|coverage|__pycache__|\.venv|venv|target|\.cache|\.idea|\.vscode|\.gradle|\.dart_tool)(\/|$)/;
const REPO_TEXT_EXT_RE =
  /\.(txt|md|markdown|rst|json|jsonc|xml|yml|yaml|toml|ini|env|example|csv|tsv|log|html?|htm|css|scss|sass|less|js|jsx|ts|tsx|mjs|cjs|py|rb|php|go|rs|java|kt|kts|swift|c|h|cpp|hpp|cs|sh|bash|zsh|sql|gradle|properties|svelte|vue|astro|gitignore|gitattributes|editorconfig|dockerfile|svg)$/i;
const SKIP_FILE_RE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|.*\.min\.(js|css))$/i;

const MAX_FILES = 30;
const MAX_TOTAL_CHARS = 90_000;
const MAX_FILE_CHARS = 12_000;

export type RepoContext = {
  repo: string;
  branch: string;
  fileCount: number;
  readCount: number;
  /** System-ready context block to append to the user's message. */
  prompt: string;
};

/** Repo ka default branch, file tree aur readable source files padhkar context banata hai. */
export async function fetchRepoContext(opts: {
  repo: string;
  token: string;
  /** Empty string = repo ka default branch. */
  branch: string;
  onProgress?: (label: string) => void;
}): Promise<RepoContext> {
  const { repo, token } = opts;
  opts.onProgress?.("Repo khoul raha hoon…");
  const repoResp = await gh<GhRepo>(`/repos/${repo}`, token);
  const branch = opts.branch || repoResp.default_branch || "main";

  opts.onProgress?.("File tree padh raha hoon…");
  const tree = await gh<GhTree>(`/repos/${repo}/git/trees/${branch}?recursive=1`, token);
  const allPaths = tree.tree.filter((e) => e.type === "blob").map((e) => e.path);

  const candidates = tree.tree
    .filter(
      (e) =>
        e.type === "blob" &&
        !SKIP_DIR_RE.test(e.path) &&
        REPO_TEXT_EXT_RE.test(e.path) &&
        !SKIP_FILE_RE.test(e.path) &&
        (e.size ?? 0) <= 200_000,
    )
    .sort((a, b) => score(a.path) - score(b.path) || a.path.localeCompare(b.path))
    .slice(0, MAX_FILES);

  opts.onProgress?.(`${candidates.length} files padh raha hoon…`);
  const sections: string[] = [];
  let used = 0;
  let read = 0;
  for (const entry of candidates) {
    if (used >= MAX_TOTAL_CHARS) break;
    try {
      const encoded = entry.path.split("/").map(encodeURIComponent).join("/");
      const content = await gh<GhContent>(
        `/repos/${repo}/contents/${encoded}?ref=${encodeURIComponent(branch)}`,
        token,
      );
      if (content.encoding !== "base64" || !content.content) continue;
      const text = decodeBase64Utf8(content.content).slice(0, MAX_FILE_CHARS);
      used += text.length;
      read += 1;
      sections.push(`\n--- FILE: ${entry.path} ---\n${text}`);
    } catch {
      /* single file fail hone se poora scan nahi rukega */
    }
  }

  const fileList = allPaths.slice(0, 400).map((p) => `- ${p}`).join("\n");

  const prompt = [
    `--- GITHUB REPO: ${repo} (branch: ${branch}) ---`,
    `Total files: ${allPaths.length}${tree.truncated ? " (tree truncated)" : ""}`,
    `${repoResp.description ? `Description: ${repoResp.description}` : ""}`,
    "",
    "FILE TREE:",
    fileList,
    allPaths.length > 400 ? `…and ${allPaths.length - 400} more files` : "",
    "",
    "READABLE FILE CONTENTS:",
    ...sections,
    "",
    "GITHUB MODE OUTPUT RULE (MANDATORY): User chahta hai ki tum is repo ke andar kaam karo aur changes push kar do. Sabse pehli line par `COMMIT: <short commit message>` likho. Phir sirf changed/naye files do, har file aise: `### <poora/path/file.ext>` heading, uske turant baad fenced code block sahi language tag ke saath. Poora file do, kabhi `...` ya partial snippet nahi. Push nahi karwana ho to normal jawab do.",
    "NOTE: Ye repo ka asli code hai. Isi ke andar kaam karo — file paths exactly isi tree se lo.",
    "--- END GITHUB REPO ---",
  ]
    .filter(Boolean)
    .join("\n");

  return { repo, branch, fileCount: allPaths.length, readCount: read, prompt };
}

function score(path: string): number {
  if (/^readme/i.test(path)) return 0;
  if (/^(package\.json|tsconfig|vite\.config|next\.config|requirements\.txt|pubspec\.yaml|build\.gradle|Cargo\.toml|go\.mod|pom\.xml)/i.test(path))
    return 1;
  if (/^(src|app|lib|lib\/src)\//.test(path)) return 2;
  if (/^(components?|pages|views|routes|screens|api|server|tests?|__tests__)\//.test(path)) return 3;
  return 4;
}

/** Assistant ke jawab se `### path/file.ext` + fenced code blocks nikaalta hai. */
export function extractFileBlocks(content: string): PushFile[] {
  const re =
    /(?:^|\n)#{1,6}\s*([A-Za-z0-9_./@-]+\.[A-Za-z0-9]{1,10})\s*:?\s*\n+```[\w-]*[^\n]*\n([\s\S]*?)```/g;
  const files: PushFile[] = [];
  for (const m of content.matchAll(re)) {
    const path = m[1]!.trim();
    const body = m[2]!.replace(/\s+$/, "");
    if (!body) continue;
    const existing = files.find((f) => f.path === path);
    if (existing) existing.content = body;
    else files.push({ path, content: body });
  }
  return files;
}

export function extractCommitMessage(content: string): string {
  const m = /^COMMIT:\s*(.+)$/m.exec(content);
  return (m?.[1] ?? "PIXELGRAM: update files").trim().slice(0, 200);
}

/**
 * Files ko ek commit me branch par push karta hai (blobs → tree → commit → ref).
 * Branch protected ya reject ho jaye to safe fallback branch bana kar wahan push karta hai.
 */
export async function pushFiles(opts: {
  repo: string;
  token: string;
  /** Empty string = repo ka default branch. */
  branch: string;
  files: PushFile[];
  message: string;
}): Promise<{ branch: string; sha: string; url: string }> {
  const { repo, token, files, message } = opts;
  if (!files.length) throw new Error("Push karne ke liye koi file nahi mili");

  const repoResp = await gh<GhRepo>(`/repos/${repo}`, token);
  const branch = opts.branch || repoResp.default_branch || "main";

  const ref = await gh<{ object: { sha: string } }>(`/repos/${repo}/git/ref/heads/${branch}`, token);
  const headSha = ref.object.sha;
  const headCommit = await gh<{ tree: { sha: string } }>(
    `/repos/${repo}/git/commits/${headSha}`,
    token,
  );

  const entries: { path: string; mode: string; type: string; sha: string }[] = [];
  for (const f of files) {
    const blob = await gh<{ sha: string }>(`/repos/${repo}/git/blobs`, token, {
      method: "POST",
      body: JSON.stringify({ content: f.content, encoding: "utf-8" }),
    });
    entries.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
  }

  const tree = await gh<{ sha: string }>(`/repos/${repo}/git/trees`, token, {
    method: "POST",
    body: JSON.stringify({ base_tree: headCommit.tree.sha, tree: entries }),
  });
  const commit = await gh<{ sha: string }>(`/repos/${repo}/git/commits`, token, {
    method: "POST",
    body: JSON.stringify({ message, tree: tree.sha, parents: [headSha] }),
  });

  try {
    await gh(`/repos/${repo}/git/refs/heads/${branch}`, token, {
      method: "PATCH",
      body: JSON.stringify({ sha: commit.sha, force: false }),
    });
  } catch {
    // Branch protected hai — safe fallback: naya branch bana kar wahan push karo.
    const fallback = `pixelgram/fix-${Date.now().toString(36)}`;
    await gh(`/repos/${repo}/git/refs`, token, {
      method: "POST",
      body: JSON.stringify({ ref: `refs/heads/${fallback}`, sha: commit.sha }),
    });
    return {
      branch: fallback,
      sha: commit.sha,
      url: `https://github.com/${repo}/commit/${commit.sha}`,
    };
  }

  return { branch, sha: commit.sha, url: `https://github.com/${repo}/commit/${commit.sha}` };
}
