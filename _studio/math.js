import { Decoration, ViewPlugin } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";

// Keep offsets in CodeMirror UTF-16 coordinates, including when the source contains emoji.
const pairs = { $: "$", $$: "$$", "\\(": "\\)", "\\[": "\\]" };
function escaped(s, i) {
  let n = 0;
  while (i > 0 && s[--i] === "\\") n++;
  return n % 2 !== 0;
}
function decorate(state) {
  const s = state.doc.toString(),
    marks = [],
    skip = [];
  syntaxTree(state).iterate({
    enter(node) {
      if (
        [
          "FencedCode",
          "CodeBlock",
          "InlineCode",
          "URL",
          "HTMLBlock",
          "CommentBlock",
        ].includes(node.name)
      ) {
        skip.push([node.from, node.to]);
        return false;
      }
    },
  });
  let j = 0;
  const mark = (from, to, name) => {
    if (from < to)
      marks.push(Decoration.mark({ class: "tex-" + name }).range(from, to));
  };
  const delimiters = /\$\$?|\\[\[(]/g;
  for (let m; (m = delimiters.exec(s));) {
    const from = m.index,
      d = m[0],
      begin = from + d.length;
    while (j < skip.length && skip[j][1] <= from) j++;
    if (skip[j]?.[0] <= from) {
      delimiters.lastIndex = skip[j][1];
      continue;
    }
    if (escaped(s, from) || (d === "$" && /\s/.test(s[begin]))) continue;
    const endToken = pairs[d],
      single = d === "$" || d === "\\(";
    let bound = skip[j]?.[0] ?? s.length;
    if (single) {
      const nl = s.indexOf("\n", begin);
      if (nl !== -1) bound = Math.min(bound, nl);
    }
    let end = s.indexOf(endToken, begin);
    while (end >= 0 && end < bound && escaped(s, end))
      end = s.indexOf(endToken, end + endToken.length);
    if (
      end <= begin ||
      end >= bound ||
      (d === "$" &&
        (/\s/.test(s[end - 1]) || /\d/.test(s[end + 1]) || s[end + 1] === "$"))
    )
      continue;
    mark(from, begin, "delimiter");
    const raw = s.slice(begin, end);
    let depth = 0;
    for (const part of raw.matchAll(
      /\\(?:[a-zA-Z]+[*]?|.)|%[^\n]*|[0-9]+(?:\.[0-9]+)?|[a-zA-Z]+|[^\s]/gu,
    )) {
      const token = part[0],
        a = begin + part.index;
      let type = "operator";
      if (token[0] === "\\")
        type =
          /^\\(?:alpha|beta|gamma|delta|epsilon|eta|theta|lambda|mu|nu|pi|rho|sigma|phi|psi|omega|infty|partial|nabla)$/i.test(
            token,
          )
            ? "symbol"
            : "command";
      else if (token[0] === "%") type = "comment";
      else if (/^[a-z]/i.test(token)) type = "variable";
      else if (/^\d/.test(token)) type = "number";
      else if ("({[".includes(token)) type = "bracket" + (depth++ % 3);
      else if (")}]".includes(token)) {
        depth = Math.max(0, depth - 1);
        type = "bracket" + (depth % 3);
      } else if (token === "_" || token === "^") type = "script";
      mark(a, a + token.length, type);
    }
    delimiters.lastIndex = end + endToken.length;
    mark(end, delimiters.lastIndex, "delimiter");
  }
  return Decoration.set(marks, true);
}
export const mathColors = ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = decorate(view.state);
    }
    update(update) {
      if (
        update.docChanged ||
        syntaxTree(update.state) !== syntaxTree(update.startState)
      )
        this.decorations = decorate(update.state);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
