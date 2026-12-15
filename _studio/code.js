import { mathColors } from "./math.js";
import { java } from "@codemirror/lang-java";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  placeholder,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { cpp } from "@codemirror/lang-cpp";
import { json } from "@codemirror/lang-json";
import {
  syntaxHighlighting,
  HighlightStyle,
  bracketMatching,
} from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
const languages = new Map();
for (const [names, parser] of [
  ["js javascript jsx", javascript({ jsx: true })],
  ["ts typescript tsx", javascript({ typescript: true, jsx: true })],
  ["java", java()],
  ["py python", python()],
  ["c c++ cpp", cpp()],
  ["json", json()],
])
  for (const name of names.split(" ")) languages.set(name, parser.language);
const colors = HighlightStyle.define([
  { tag: [t.heading], color: "var(--blue)", fontWeight: "bold" },
  { tag: [t.processingInstruction, t.list, t.quote], color: "var(--violet)" },
  { tag: [t.strong], fontWeight: "bold", color: "var(--gold)" },
  { tag: t.emphasis, fontStyle: "italic", color: "var(--peach)" },
  { tag: [t.monospace, t.string, t.special(t.string)], color: "var(--peach)" },
  { tag: [t.url, t.link], color: "var(--sky)", textDecoration: "underline" },
  {
    tag: [t.keyword, t.controlKeyword, t.operatorKeyword],
    color: "var(--violet)",
  },
  {
    tag: [t.variableName, t.propertyName, t.attributeName],
    color: "var(--sky)",
  },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName)],
    color: "var(--gold)",
  },
  { tag: [t.className, t.typeName, t.number, t.bool], color: "var(--mint)" },
  { tag: t.comment, color: "var(--comment)", fontStyle: "italic" },
]);
export function createCode(parent, doc, changed) {
  return new EditorView({
    parent,
    doc,
    extensions: [
      lineNumbers(),
      highlightActiveLine(),
      history(),
      bracketMatching(),
      EditorView.lineWrapping,
      placeholder("从这里开始写 Markdown，或将图片拖到这里…"),
      markdown({
        base: markdownLanguage,
        codeLanguages: (info) =>
          languages.get(info.trim().toLowerCase().split(/\s/)[0]) || null,
      }),
      syntaxHighlighting(colors),
      mathColors,
      keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      EditorView.contentAttributes.of({
        spellcheck: "false",
        "aria-label": "Markdown 正文",
      }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) changed();
      }),
    ],
  });
}
