import { mathColors } from "./math.js";
import {
  EditorView,
  keymap,
  highlightActiveLine,
  placeholder,
  Decoration,
  ViewPlugin,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { bracketMatching } from "@codemirror/language";
import { createHighlighterCoreSync } from "@shikijs/core";
import { createJavaScriptRegexEngine } from "@shikijs/engine-javascript";
import {
  EncodedTokenMetadata as meta,
  FontStyle,
  INITIAL,
} from "@shikijs/vscode-textmate";
import light from "@shikijs/themes/light-plus";
import dark from "@shikijs/themes/dark-plus";
import md from "@shikijs/langs/markdown";
import python from "@shikijs/langs/python";
import java from "@shikijs/langs/java";
import shell from "@shikijs/langs/shellscript";
import cpp from "@shikijs/langs/cpp";
import c from "@shikijs/langs/c";
import json from "@shikijs/langs/json";
import javascript from "@shikijs/langs/javascript";
import typescript from "@shikijs/langs/typescript";
import yaml from "@shikijs/langs/yaml";
import sql from "@shikijs/langs/sql";

let highlighter;
const themeName = () =>
  document.documentElement.classList.contains("light")
    ? "light-plus"
    : "dark-plus";
function tokenDecoration(id, palette, foreground) {
  const color = palette[meta.getForeground(id)];
  const flags = meta.getFontStyle(id);
  if (!flags && (!color || color === foreground)) return null;
  const styles = [];
  if (color) styles.push("--token:" + color);
  if (flags & FontStyle.Bold) styles.push("font-weight:700");
  if (flags & FontStyle.Italic) styles.push("font-style:italic");
  const lines = [];
  if (flags & FontStyle.Underline) lines.push("underline");
  if (flags & FontStyle.Strikethrough) lines.push("line-through");
  if (lines.length) styles.push("text-decoration:" + lines.join(" "));
  return Decoration.mark({
    class: "tm-token",
    attributes: { style: styles.join(";") },
  });
}

// TextMate carries the grammar state over line boundaries. A change to a fence
// must invalidate the following lines until their previous start state matches.
const textMate = ViewPlugin.fromClass(
  class {
    constructor(view) {
      highlighter ??= createHighlighterCoreSync({
        langs: [
          md,
          python,
          java,
          shell,
          cpp,
          c,
          json,
          javascript,
          typescript,
          yaml,
          sql,
        ],
        themes: [light, dark],
        engine: createJavaScriptRegexEngine({ forgiving: true }),
      });
      this.render(view);
    }
    update(u) {
      if (u.docChanged || u.viewportChanged || this.name !== themeName())
        this.render(u.view);
    }
    render(view) {
      if (this.name !== themeName()) {
        this.name = themeName();
        const { theme, colorMap } = highlighter.setTheme(this.name);
        this.grammar = highlighter.getLanguage("markdown");
        this.palette = colorMap;
        this.fg = theme.fg;
        this.styles = new Map();
        this.cache = [];
      }
      const doc = view.state.doc,
        from = doc.lineAt(view.viewport.from).number;
      const to = doc.lineAt(view.viewport.to).number;
      const spans = [];
      this.cache.length = Math.min(doc.lines + 1, this.cache.length);
      let start = INITIAL;
      for (let i = 1; i <= to; i++) {
        const line = doc.line(i);
        let entry = this.cache[i];
        if (!entry || line.text !== entry.text || !entry.start.equals(start)) {
          const result =
            line.length > 12000
              ? null
              : this.grammar.tokenizeLine2(line.text, start, 60);
          entry = this.cache[i] = {
            text: line.text,
            start,
            end: result?.ruleStack ?? start,
            tokens: result?.tokens ?? [],
          };
        }
        start = entry.end;
        if (i < from) continue;
        // Anchor each number to its logical line, including wrapped and empty lines.
        spans.push(
          Decoration.line({ attributes: { "data-line": String(i) } }).range(
            line.from,
          ),
        );
        const t = entry.tokens;
        for (let j = 0; j < t.length; j += 2) {
          const end = Math.min(t[j + 2] ?? line.length, line.length);
          if (t[j] >= end) continue;
          const id = t[j + 1];
          if (!this.styles.has(id))
            this.styles.set(id, tokenDecoration(id, this.palette, this.fg));
          const mark = this.styles.get(id);
          if (mark) spans.push(mark.range(line.from + t[j], line.from + end));
        }
      }
      this.decorations = Decoration.set(spans);
    }
  },
  { decorations: (v) => v.decorations },
);

export function createCode(parent, doc, changed, selectionStats) {
  return new EditorView({
    parent,
    doc,
    extensions: [
      highlightActiveLine(),
      history(),
      bracketMatching(),
      EditorView.lineWrapping,
      placeholder("从这里开始写 Markdown，或将图片拖到这里…"),
      markdown({ base: markdownLanguage }),
      textMate,
      mathColors,
      keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      EditorView.contentAttributes.of({
        spellcheck: "false",
        "aria-label": "Markdown 正文",
      }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) changed();
        if (u.selectionSet || u.docChanged) selectionStats(u.view);
      }),
    ],
  });
}
