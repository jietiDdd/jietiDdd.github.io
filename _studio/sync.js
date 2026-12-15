import { marked } from "marked";
// Keep Markdown's full-document parsing and mark only top-level blocks.
export function annotated(text, tokens = marked.lexer(text)) {
  const expanded = [];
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
  const root = preview.attachShadow({ mode: "open" });
  let markers = [],
    dirty = true,
    destroyed = false;
  let observedBody,
    correctingUntil = 0;
  const resize = new ResizeObserver(() => queue(true));
  resize.observe(editor);
  resize.observe(view.contentDOM);
  resize.observe(preview);

  function measure() {
    // Cache only the Fluid layout. CodeMirror refines wrapped line heights
    // as new regions enter its viewport, even without document changes.
    if (dirty) {
      const top = preview.getBoundingClientRect().top - preview.scrollTop;
      markers = Array.from(root.querySelectorAll(".sync-point"), (a) => [
        Number(a.dataset.offset),
        a.getBoundingClientRect().top - top,
      ]);
      dirty = false;
    }
    const maxX = limit(editor),
      maxY = limit(preview);
    const pad = view.documentPadding.top;
    const focus = Math.min(96, editor.clientHeight * 0.18);
    points = [[0, 0]];
    for (const [pos, y] of markers) {
      if (!Number.isInteger(pos) || pos < 0 || pos > view.state.doc.length)
        continue;
      const x = view.lineBlockAt(pos).top + pad;
      const [px, py] = points.at(-1);
      if (
        x - focus > px + 1 &&
        y - focus > py + 1 &&
        x - focus < maxX &&
        y - focus < maxY
      )
        points.push([x - focus, y - focus]);
    }
    points.push([maxX, maxY]);
  }

  function queue(layout = false) {
    if (layout) dirty = true;
    if (destroyed || scheduled || !enabled || !split()) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      if (destroyed || !enabled || !split() || !editor.isConnected) return;
      measure();
      follow(last);
    });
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
      // A jump into unmeasured lines can generate extra CodeMirror scroll
      // events while it corrects its own scroll anchor. Keep preview in charge.
      if (to === editor) correctingUntil = performance.now() + 120;
    }
  }
  function refresh() {
    toggle.hidden = !split();
    toggle.setAttribute("aria-pressed", enabled);
    toggle.textContent = enabled ? "同步滚动" : "独立滚动";
    toggle.title = enabled ? "点击切换为独立滚动" : "点击开启双向同步滚动";
    const body = root.querySelector(".markdown-body");
    if (body !== observedBody) {
      if (observedBody) resize.unobserve(observedBody);
      if (body) resize.observe(body);
      observedBody = body;
    }
    queue(true);
  }
  toggle.onclick = () => {
    enabled = !enabled;
    try {
      localStorage.setItem("fluid-sync", enabled ? "yes" : "no");
    } catch {}
    refresh();
  };
  for (const el of [editor, preview]) {
    const takeControl = () => {
      expected.delete(el);
      correctingUntil = 0;
      last = el;
    };
    for (const event of ["wheel", "touchstart", "pointerdown", "keydown"])
      el.addEventListener(event, takeControl, { passive: true });
    el.addEventListener("scroll", () => {
      if (!enabled || !split()) return;
      const programmed = expected.get(el);
      expected.delete(el);
      if (Math.abs(el.scrollTop - programmed) < 1) return;
      if (
        el === editor &&
        last === preview &&
        performance.now() < correctingUntil
      ) {
        queue();
        return;
      }
      last = el;
      queue();
    });
  }
  root.addEventListener("load", () => queue(true), true);
  document.fonts.ready.then(() => queue(true));
  return {
    remeasure() {
      queue(true);
    },
    refresh() {
      last = editor;
      refresh();
    },
    destroy() {
      destroyed = true;
      resize.disconnect();
      cancelAnimationFrame(scheduled);
    },
  };
}
