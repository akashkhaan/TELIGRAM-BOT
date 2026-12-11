import assert from "node:assert/strict";
import { test } from "node:test";
import {
  containsGithubToken,
  extractGithubToken,
  clearGithubSession,
  findRecentGithubRepo,
  loadGithubSession,
  saveGithubSession,
  githubSetupReply,
  isGithubActionRequest,
  isGithubConnectRequest,
  redactGithubTokens,
} from "../src/lib/github.ts";

test("recognizes the requested Hinglish GitHub add-and-push question", () => {
  assert.equal(
    isGithubActionRequest(
      "Yaar mujhe kuch apne GitHub repo me add kar ke push karna tha to tum kar doge",
    ),
    true,
  );
});

test("recognizes a repository bug-fix request", () => {
  assert.equal(isGithubActionRequest("Can you fix this bug in my GitHub repository?"), true);
});

test("does not treat a general GitHub question as a repo change request", () => {
  assert.equal(isGithubActionRequest("What is GitHub?"), false);
});

test("reuses the latest repository link for a follow-up change request", () => {
  assert.equal(
    findRecentGithubRepo([
      { role: "user", content: "Yaar ye kaam kar do" },
      {
        role: "user",
        content: "Is repo ko dekho",
        links: ["https://github.com/akash/sample-app"],
      },
      { role: "assistant", content: "Repo padh liya" },
    ]),
    "akash/sample-app",
  );
});

test("does not infer a repository from assistant messages", () => {
  assert.equal(
    findRecentGithubRepo([
      { role: "assistant", content: "https://github.com/other/project" },
      { role: "user", content: "Fix my GitHub repo" },
    ]),
    null,
  );
});

test("does not repeat the same setup explanation when the repository URL is still missing", () => {
  const first = githubSetupReply(true, false);
  const followUp = githubSetupReply(true, true);
  assert.notEqual(followUp, first);
  assert.match(followUp, /repo ka link nahi mila/i);
  assert.match(followUp, /github\.com\/owner\/repo/i);
});

test("routes GitHub credentials to Settings and asks for the exact repo change", () => {
  const reply = githubSetupReply(false, false);
  assert.match(reply, /Settings → GitHub token/);
  assert.match(reply, /chat mein mat bhejo/);
  assert.match(reply, /exact change/);
});

test("detects and redacts pasted GitHub tokens before they enter chat history", () => {
  const sample = `please use ghp_${"x".repeat(36)} for this repo`;
  assert.equal(containsGithubToken(sample), true);
  const redacted = redactGithubTokens(sample);
  assert.equal(redacted, "please use [GitHub token removed] for this repo");
  assert.equal(containsGithubToken(redacted), false);
});

test("treats a Hinglish 'connect with my GitHub token, open the box' message as a connect request", () => {
  assert.equal(
    isGithubConnectRequest("GitHub token se connect ho jaye box kholo token deta hu"),
    true,
  );
  assert.equal(isGithubConnectRequest("Mere github account se connect ho jao"), true);
});

test("does not open the connect box for a general question or unrelated message", () => {
  assert.equal(isGithubConnectRequest("GitHub token kya hota hai?"), false);
  assert.equal(isGithubConnectRequest("Ek login page bana do"), false);
});

test("pulls a pasted token out of a chat message so the app can connect with it", () => {
  const token = `ghp_${"x".repeat(36)}`;
  assert.equal(extractGithubToken(`ye lo token ${token} connect karo`), token);
  assert.equal(extractGithubToken("koi token nahi"), null);
});

function memoryStore() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

test("a connected GitHub account is still connected after a page refresh", () => {
  const store = memoryStore();
  assert.equal(loadGithubSession(store), null);
  saveGithubSession(store, "ghp_abc", { login: "akashkhaan", name: "Akash" });
  // A refresh starts from the saved storage only.
  assert.deepEqual(loadGithubSession(store), {
    token: "ghp_abc",
    user: { login: "akashkhaan", name: "Akash" },
  });
});

test("an expired or disconnected GitHub connection is forgotten", () => {
  const store = memoryStore();
  saveGithubSession(store, "ghp_abc", { login: "akashkhaan", name: null });
  clearGithubSession(store);
  assert.equal(loadGithubSession(store), null);
});

test("damaged saved connection data is ignored instead of crashing", () => {
  const store = memoryStore();
  store.setItem("pixelgram.github", "{not json");
  assert.equal(loadGithubSession(store), null);
  store.setItem("pixelgram.github", JSON.stringify({ token: "", user: { login: "x" } }));
  assert.equal(loadGithubSession(store), null);
});
