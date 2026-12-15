import { marked } from "marked";
// Keep Markdown's full-document parsing and mark only top-level blocks.
export function annotated(text) {
  const tokens = marked.lexer(text),
    expanded = [];
  let start = 0;
  for (const token of tokens) {
    const pos = text.indexOf(token.raw, start);
    if (pos >= 0) {
      if (token.type !== "space" && token.type !== "def") {
        const tag =
          '<span class="sync-point" data-offset="' + pos + '"></span>';
        expanded.push({ type: "html", raw: tag, text: tag, block: true });
      }
      start = pos + token.raw.length;
    }
    expanded.push(token);
  }
  expanded.links = tokens.links;
  return marked.parser(expanded);
}
export function linkScroll(view, preview, toggle) {
  const editor = view.scrollDOM;
  let enabled = true,
    scheduled = 0,
    points = [],
    last = editor;
  const expected = new WeakMap();
  try {
    enabled = localStorage.getItem("fluid-sync") !== "no";
  } catch {}
  const split = () => !editor.closest("#source").hidden && !preview.hidden;
  const limit = (el) => Math.max(0, el.scrollHeight - el.clientHeight);
  function measure() {
    const markers = preview.shadowRoot?.querySelectorAll(".sync-point") || [];
    const maxX = limit(editor),
      maxY = limit(preview);
    const top = preview.getBoundingClientRect().top - preview.scrollTop;
    points = [[0, 0]];
    for (const a of markers) {
      const pos = Number(a.dataset.offset);
      if (!Number.isInteger(pos) || pos < 0 || pos > view.state.doc.length)
        continue;
      const x = view.lineBlockAt(pos).top;
      const y =
        a.getBoundingClientRect().top -
        top -
        parseFloat(getComputedStyle(preview).paddingTop);
      const [px, py] = points.at(-1);
      if (x > px + 1 && y > py + 1 && x < maxX && y < maxY) points.push([x, y]);
    }
    points.push([maxX, maxY]);
  }
  function follow(from) {
    if (!enabled || !split() || !points.length || !limit(from)) return;
    const axis = from === editor ? 0 : 1,
      to = axis ? editor : preview;
    const pos = Math.min(limit(from), Math.max(0, from.scrollTop));
    let i = 1;
    while (i < points.length - 1 && points[i][axis] < pos) i++;
    const l = points[i - 1],
      r = points[i],
      t = (pos - l[axis]) / Math.max(1, r[axis] - l[axis]);
    const target =
      pos >= limit(from) - 1
        ? limit(to)
        : l[1 - axis] + t * (r[1 - axis] - l[1 - axis]);
    if (Math.abs(target - to.scrollTop) > 0.5) {
      to.scrollTop = target;
      expected.set(to, to.scrollTop);
    }
  }
  function refresh() {
    toggle.hidden = !split();
    toggle.setAttribute("aria-pressed", enabled);
    toggle.textContent = enabled ? "同步滚动" : "独立滚动";
    toggle.title = enabled ? "点击切换为独立滚动" : "点击开启双向同步滚动";
    cancelAnimationFrame(scheduled);
    if (enabled && split())
      scheduled = requestAnimationFrame(() => {
        if (!editor.isConnected) return;
        measure();
        follow(last);
      });
  }
  toggle.onclick = () => {
    enabled = !enabled;
    try {
      localStorage.setItem("fluid-sync", enabled ? "yes" : "no");
    } catch {}
    refresh();
  };
  for (const el of [editor, preview]) {
    el.addEventListener("scroll", () => {
      const programmed = expected.get(el);
      expected.delete(el);
      if (!enabled || !split() || Math.abs(el.scrollTop - programmed) < 1)
        return;
      last = el;
      follow(el);
    });
  }
  const resize = new ResizeObserver(refresh);
  resize.observe(editor);
  resize.observe(preview);
  preview
    .attachShadow({ mode: "open" })
    .addEventListener("load", refresh, true);
  document.fonts.ready.then(refresh);
  return {
    refresh() {
      last = editor;
      refresh();
    },
    destroy() {
      resize.disconnect();
      cancelAnimationFrame(scheduled);
    },
  };
}
