import htmlStyle from "./fluid/github-markdown.css.txt";
import css from "./fluid/main.css.txt";
import dark from "./fluid/highlight-dark.css.txt";
import light from "./fluid/highlight.css.txt";
import hljs from "highlight.js/lib/common";
import { marked } from "marked";
const style =
  htmlStyle +
  "\n" +
  css.replaceAll(":root", ".fluid-root") +
  `
.fluid-root{--font-family-sans-serif:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; color:var(--text-color);font:16px/1.5 var(--font-family-sans-serif);background:var(--board-bg-color)}
*{box-sizing:border-box}figure{margin:0 0 1rem}
.markdown-body>img{max-width:100%;height:auto}.markdown-body{padding:20px;display:flow-root;margin:0}
.markdown-body>:first-child,.markdown-body .sync-point:first-child+*{margin-top:0}
.markdown-body pre{white-space:pre}
.markdown-body table{border-collapse:collapse}
.sync-point{display:block;height:0;pointer-events:none}
.full{background:var(--body-bg-color);padding-bottom:3rem}
.full .markdown-body{padding:0 8%}
#board{width:min(92%,940px);margin:-2rem auto 0}
.cover{background:linear-gradient(#0005,#0005),var(--cover) center/cover;min-height:min(480px,48vh);display:flex;align-items:center;justify-content:center;text-align:center;color:white;flex-direction:column;padding:2rem 1rem 3rem;text-shadow:0 1px 4px #0007}
.cover b{font-size:2rem;overflow-wrap:anywhere}
.cover span{margin-top:12px}
.foot{margin:2rem 8% 0;border-top:1px solid var(--line-color);padding-top:1rem;color:var(--sec-text-color)}
mjx-assistive-mml{position:absolute!important;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}mjx-container svg{vertical-align:middle}
mjx-container{display:inline-block;max-width:100%}
mjx-container[display=true]{display:block;text-align:center;overflow:auto;margin:1rem 0}
mjx-container svg{max-width:100%;height:auto}
`;
export function appearance(pane) {
  if (!pane?.shadowRoot) return;
  const root = pane.shadowRoot,
    sun = document.documentElement.classList.contains("light");
  root.querySelector(".fluid-root").dataset.userColorScheme = sun
    ? "light"
    : "dark";
  root.querySelector(".highlights").textContent = sun ? light : dark;
}
export function template(pane, full, title, date, tags, body) {
  const root = pane.shadowRoot || pane.attachShadow({ mode: "open" });
  if (!root.childElementCount) {
    root.innerHTML =
      '<style></style><style class="highlights"></style><div class="fluid-root"></div>';
    root.querySelector("style").textContent = style;
  }
  const wrap = root.querySelector(".fluid-root");
  wrap.classList.toggle("full", full);
  if (!wrap.firstChild || full !== !!wrap.querySelector(".cover"))
    wrap.innerHTML = full
      ? '<div class="cover"><b></b><span></span></div><div id="board"><div class="markdown-body"></div><div class="foot"></div></div>'
      : '<div class="markdown-body"></div>';
  if (full) {
    wrap.querySelector("b").textContent = (title || "无标题") + "_";
    wrap.querySelector(".cover span").textContent =
      date.replace("T", " ").slice(0, 16) +
      "　·　约 " +
      body.replace(/\s/g, "").length +
      " 字符";
    wrap.querySelector(".foot").textContent = tags;
  }
  appearance(pane);
  return wrap.querySelector(".markdown-body");
}
export function formatBlocks(el, refresh, staticHTML) {
  if (staticHTML) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walk.nextNode())
      if (
        !walk.currentNode.parentElement.closest("code,pre") &&
        walk.currentNode.data.includes("$")
      )
        texts.push(walk.currentNode);
    for (const node of texts) {
      const frag = document.createDocumentFragment();
      let pos = 0;
      for (const m of node.data.matchAll(/(\$\$|\$)([\s\S]+?)\1/g)) {
        const span = document.createElement("span");
        span.className = "formula";
        span.dataset.block = m[1].length === 2 ? "yes" : "no";
        span.textContent = m[2];
        frag.append(node.data.slice(pos, m.index), span);
        pos = m.index + m[0].length;
      }
      frag.append(node.data.slice(pos));
      node.replaceWith(frag);
    }
  }

  for (const code of el.querySelectorAll("pre > code")) {
    if (code.closest("figure.highlight")) continue;
    const lang = code.className.replace(/^language-/, "").split(" ")[0];
    const text = code.textContent.replace(/\n$/, "");
    const fig = document.createElement("figure");
    fig.className = "highlight";
    fig.innerHTML =
      '<table><tbody><tr><td class="gutter"><pre></pre></td><td class="code"><pre></pre></td></tr></tbody></table>';
    fig.querySelector(".gutter pre").textContent = text
      .split("\n")
      .map((_, i) => i + 1)
      .join("\n");
    if (lang && hljs.getLanguage(lang))
      code.innerHTML = hljs.highlight(text, {
        language: lang,
        ignoreIllegals: true,
      }).value;
    else code.textContent = text;
    code.classList.add("hljs");
    code.parentElement.replaceWith(fig);
    fig.querySelector(".code pre").append(code);
  }
  const markers = el.querySelectorAll(".formula");
  if (!markers.length) return;
  window.MathJax.startup.promise.then(() => {
    if (!el.isConnected) return;
    for (const m of markers) {
      if (!m.isConnected) continue;
      try {
        m.replaceWith(
          window.MathJax.tex2svg(m.textContent, {
            display: m.dataset.block === "yes",
          }),
        );
      } catch {}
    }
    refresh();
  });
}

function renderFormula(token) {
  const el = document.createElement(
    token.type === "displayMath" ? "div" : "span",
  );
  el.className = "formula";
  el.dataset.block = token.display ? "yes" : "no";
  el.textContent = token.value;
  return el.outerHTML;
}
marked.use({
  extensions: [
    {
      name: "displayMath",
      level: "block",
      start: (s) => s.search(/^(?:\$\$|\\\[)/m),
      tokenizer(src) {
        const m =
          /^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n|$)/.exec(src);
        if (m)
          return {
            type: "displayMath",
            raw: m[0],
            value: (m[1] ?? m[2]).trim(),
            display: true,
          };
      },
      renderer: renderFormula,
    },
    {
      name: "formula",
      level: "inline",
      start: (s) => s.search(/\$|\\[([]/),
      tokenizer(src) {
        const m =
          /^(?:\$\$([\s\S]+?)\$\$|\$(?![\s$])((?:\\.|[^\n\\$])+?)\$(?![\d$])|\\\((.+?)\\\)|\\\[([\s\S]+?)\\\])/.exec(
            src,
          );
        if (m)
          return {
            type: "formula",
            raw: m[0],
            value: (m[1] ?? m[2] ?? m[3] ?? m[4]).trim(),
            display: !!(m[1] || m[4]),
          };
      },
      renderer: renderFormula,
    },
  ],
});
