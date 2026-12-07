const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const KEYWORDS: Record<string, string[]> = {
  js: [
    "const","let","var","function","return","if","else","for","while","import","export","from","default","class","new","await","async","try","catch","finally","typeof","of","in","null","undefined","true","false",
  ],
  python: [
    "def","return","if","elif","else","for","while","import","from","as","class","try","except","finally","with","lambda","None","True","False","print","in","not","and","or","yield","pass",
  ],
  css: [],
  html: [],
};

export function normalizeLang(lang?: string) {
  const l = (lang ?? "").toLowerCase();
  if (["js", "javascript", "jsx", "ts", "tsx", "typescript"].includes(l)) return "js";
  if (["py", "python"].includes(l)) return "python";
  if (["html", "xml", "svg"].includes(l)) return "html";
  if (["css", "scss"].includes(l)) return "css";
  return l || "text";
}

/** Tiny dependency-free syntax highlighter producing token spans. */
export function highlight(code: string, lang: string): string {
  const l = normalizeLang(lang);
  let html = escapeHtml(code);

  if (l === "html") {
    return html
      .replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="tok-comment">$1</span>')
      .replace(
        /&lt;(\/?)([a-zA-Z][\w-]*)([^&]*?)(\/?)&gt;/g,
        (_m, slash: string, tag: string, attrs: string, close: string) => {
          const inner = attrs
            .replace(/(&quot;[^&]*?&quot;)/g, '<span class="tok-string">$1</span>')
            .replace(/(^|\s)([a-zA-Z-]+)=/g, '$1<span class="tok-attr">$2</span>=');
          return `&lt;${slash}<span class="tok-tag">${tag}</span>${inner}${close}&gt;`;
        },
      );
  }

  if (l === "css") {
    return html
      .replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="tok-comment">$1</span>')
      .replace(/([a-z-]+)(\s*:)/g, '<span class="tok-attr">$1</span>$2')
      .replace(/(#[0-9a-fA-F]{3,8}\b)/g, '<span class="tok-number">$1</span>');
  }

  const words: string[] = KEYWORDS[l] ?? KEYWORDS["js"] ?? [];
  html = html
    .replace(/(&quot;[^\n]*?&quot;|'[^\n']*'|`[^`]*`|"[^"\n]*")/g, '<span class="tok-string">$1</span>')
    .replace(/(^|[^\w])(#[^\n]*|\/\/[^\n]*)/g, '$1<span class="tok-comment">$2</span>')
    .replace(/\b(\d+(\.\d+)?)\b/g, '<span class="tok-number">$1</span>');

  if (words.length) {
    const re = new RegExp(`\\b(${words.join("|")})\\b`, "g");
    html = html.replace(re, '<span class="tok-key">$1</span>');
  }
  html = html.replace(/\b([a-zA-Z_]\w*)(\()/g, '<span class="tok-fn">$1</span>$2');
  return html;
}
