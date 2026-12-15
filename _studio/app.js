import { annotated, linkScroll } from "./sync.js";
let linked;

import { marked } from "marked";
import DOMPurify from "dompurify";
import { load, dump } from "js-yaml";
import { createCode } from "./code.js";
import { appearance, template, formatBlocks } from "./fluid.js";
import { zipSync, strToU8 } from "fflate";
let cm,
  folder = "",
  pickerFolder = "",
  remoteSHA = {},
  busy = false;
import {
  createIcons,
  Files,
  FileText,
  Images,
  Cloud,
  Plus,
  Search,
  ChevronRight,
  ChevronLeft,
  Bold,
  Italic,
  Heading2,
  Code,
  Quote,
  Image,
  Link,
  List,
  ArrowLeft,
  Download,
  Check,
  NotebookPen,
} from "lucide";
const icons = () =>
  createIcons({
    icons: {
      Files,
      FileText,
      Images,
      Cloud,
      Plus,
      Search,
      ChevronRight,
      ChevronLeft,
      Bold,
      Italic,
      Heading2,
      Code,
      Quote,
      Image,
      Link,
      List,
      ArrowLeft,
      Download,
      Check,
      NotebookPen,
    },
  });
const $ = (s) => document.querySelector(s),
  main = $("section"),
  head = $("header"),
  dialog = $("dialog");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (n) => `<i data-lucide="${n}"></i>`;
const parse = (name, raw, sha) => {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*\r?\n?/);
  if (!m) throw Error("文章格式异常 " + name);
  return { name, meta: load(m[1]), body: raw.slice(m[0].length), sha };
};
const seed = JSON.parse($("#seed").textContent);
let posts = seed.posts.map((a) => parse(...a)),
  images = seed.images,
  repo = "",
  token = "",
  tab = 0,
  page = 0,
  q = "",
  sort = "date",
  current,
  timer,
  storageOK = true;
const key = () => "studio-v1:" + (repo || "offline");
function drafts() {
  try {
    return JSON.parse(localStorage.getItem(key()) || "{}");
  } catch {
    storageOK = false;
    return {};
  }
}
function remember(p, remove = false) {
  const data = drafts();
  if (remove) delete data[p.id];
  else data[p.id] = p;
  try {
    localStorage.setItem(key(), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
const urlFor = (k) =>
  /^data:image\/(png|jpeg|webp|gif);base64,/i.test(k)
    ? k
    : Object.hasOwn(images, k)
      ? images[k]
      : "";
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const now = () =>
  new Date(Date.now() + 28800000).toISOString().slice(0, 19).replace("T", " ");
const names = ["全部文章", "草稿箱", "媒体库"];
function entries() {
  const local = Object.values(drafts());
  return [
    ...local,
    ...posts.filter((p) => !local.some((d) => d.name === p.name)),
  ];
}
function nav() {
  const a = entries();
  $("nav").innerHTML = names
    .map(
      (n, i) =>
        `<button title="${n}" class="${i === tab ? "active" : ""}">${icon(["files", "notebook-pen", "images"][i])}<span>${n}</span><small>${[a.length, a.filter((p) => p.id || p.meta.published === false).length, Object.keys(images).length][i]}</small></button>`,
    )
    .join("");
  $("nav")
    .querySelectorAll("button")
    .forEach(
      (b, i) =>
        (b.onclick = () => {
          if (leave()) {
            tab = i;
            q = "";
            page = 0;
            home();
          }
        }),
    );
  icons();
}
function leave() {
  if (
    current &&
    current.dirty &&
    !saveLocal() &&
    !confirm("未能保存，确定放弃本次修改？")
  )
    return false;
  clearTimeout(timer);
  current = null;
  return true;
}
function home() {
  linked?.destroy();
  cm?.destroy();
  cm = null;
  document.body.classList.remove("writing");
  current = null;
  nav();
  head.innerHTML = `<div class="hero">jietiDdd 的写作台<span>_</span></div>`;
  main.innerHTML = `<div class="bar"><h1>${names[tab]}<span id="count"></span></h1><div class="tools">${tab === 2 ? "" : '<button id="import">导入 MD</button>'}<button class="primary" id="new">${icon("plus")}${tab === 2 ? "添加图片" : "新建文章"}</button></div></div>
 <div class="bar filters"><div class="search">${icon("search")}<input id="search" value="${esc(q)}" placeholder="${tab === 2 ? "搜索图片" : "搜索标题、标签或分类…"}"></div>
 ${tab === 2 ? "<small>可拖入图片 · 点击缩略图复制引用</small>" : '<select id="sort"><option value="date">日期从新到旧</option><option value="old">日期从旧到新</option><option value="title">按标题排序</option></select>'}</div>
 <div id="results"></div><div class="end muted"></div>`;
  if ($("#import"))
    $("#import").onclick = () => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".md,.markdown";
      input.onchange = async () => {
        try {
          const f = input.files[0];
          if (!f) return;
          const raw = await f.text(),
            slug = f.name.replace(/\.markdown$|\.md$/i, "");
          const p = raw.startsWith("---")
            ? parse("", raw)
            : { meta: { title: slug }, body: raw };
          if (!p.meta || typeof p.meta !== "object" || Array.isArray(p.meta))
            throw Error("请检查 Markdown 文件头");
          p.slug = slug;
          p.meta.date ||= now();
          p.meta.published = false;
          edit(p);
          changed();
        } catch (e) {
          alert(e.message);
        }
      };
      input.click();
    };
  if (tab === 2) setupFolders();
  else picked.clear();
  $("#new").onclick = () =>
    tab === 2
      ? $("#upload").click()
      : edit({ meta: { title: "", date: now(), published: false }, body: "" });
  $("#search").oninput = (e) => {
    q = e.target.value;
    page = 0;
    rows();
  };
  if ($("#sort")) {
    $("#sort").value = sort;
    $("#sort").onchange = (e) => {
      sort = e.target.value;
      page = 0;
      rows();
    };
  }
  rows();
}
function rows() {
  const filter = (s) => s.toLowerCase().includes(q.trim().toLowerCase());
  const a =
    tab === 2
      ? Object.keys(images)
          .filter((k) => (!folder || directory(k) === folder) && filter(k))
          .reverse()
      : entries()
          .filter(
            (p) =>
              (!tab || p.id || p.meta.published === false) &&
              filter(
                [p.meta.title, p.meta.tags, p.meta.categories, p.name].join(
                  " ",
                ),
              ),
          )
          .sort((a, b) =>
            sort === "title"
              ? String(a.meta.title).localeCompare(b.meta.title, "zh")
              : String(b.meta.date).localeCompare(String(a.meta.date)) *
                (sort === "date" ? 1 : -1),
          );
  const pages = Math.max(1, Math.ceil(a.length / 12));
  page = Math.max(0, Math.min(page, pages - 1));
  const items = a.slice(page * 12, page * 12 + 12);
  $("#count").textContent = a.length;
  $("#results").innerHTML = !a.length
    ? `<div class="frame empty">${q ? "没有匹配结果" : tab === 2 ? "将图片拖到这里，或点击添加图片" : tab === 1 ? "草稿箱为空" : repo ? "暂无内容" : "可以新建文章，或连接 GitHub 载入内容"}</div>`
    : tab === 2
      ? '<div class="gallery">' +
        items.map((k, i) => card(k, i)).join("") +
        "</div>"
      : `<div class="frame"><table><thead><tr><th>文章标题</th><th>状态</th><th>标签</th><th>文章日期</th><th></th></tr></thead><tbody>${items
          .map((p, i) => {
            const m = p.meta,
              d = p.id || m.published === false;
            return `<tr data-id="${i}"><td><div class="name">${icon("file-text")}<span>${esc(m.title || "无标题")}</span></div></td><td><span class="status ${d ? "draft" : ""}">${p.id ? "本机草稿" : d ? "仓库草稿" : "已发布"}</span></td><td>${list(
              m.tags,
            )
              .slice(0, 3)
              .map((t) => '<span class="tag">' + esc(t) + "</span>")
              .join(
                "",
              )}</td><td class="muted">${esc(String(m.date || "").slice(0, 10))}</td><td>${icon("chevron-right")}</td></tr>`;
          })
          .join("")}</tbody></table></div>`;
  if (tab === 2) bindCards($("#results"), items, false);
  else
    main
      .querySelectorAll("[data-id]")
      .forEach(
        (b) => (b.onclick = () => edit(structuredClone(items[b.dataset.id]))),
      );
  $(".end").innerHTML =
    `<span>共 ${a.length} 项</span><div class="tools"><button id="prev" ${page ? "" : "disabled"}>${icon("chevron-left")}</button>${page + 1} / ${pages}<button id="next" ${page + 1 < pages ? "" : "disabled"}>${icon("chevron-right")}</button></div>`;
  $("#prev").onclick = () => {
    page--;
    rows();
  };
  $("#next").onclick = () => {
    page++;
    rows();
  };
  icons();
}
function read() {
  const p = current,
    m = p.meta;
  m.title = $(".title").value;
  p.body = cm.state.doc.toString();
  m.date = $("#date").value.replace("T", " ");
  if (m.date.length === 16) m.date += ":00";
  for (const id of ["tags", "categories"])
    m[id] = $("#" + id)
      .value.split(/[,，]/)
      .map((x) => x.trim())
      .filter(Boolean);
  if (!p.name) p.slug = $("#slug").value;
  if (!p.id) p.id = crypto.randomUUID();
  return p;
}
function saveLocal() {
  clearTimeout(timer);
  const p = read();
  const ok = remember(p);
  p.dirty = !ok;
  $("#saved").textContent = ok ? "已保存到本机" : "保存失败，请立即导出";
  return ok;
}
// Count only prose. Use the same Markdown and math tokens as the preview.
function wordCount(tokens) {
  let total = 0;
  function visit(items) {
    for (const t of items) {
      if (t.type === "image") continue;
      if (t.type === "table") {
        for (const row of [t.header, ...t.rows])
          for (const cell of row) visit(cell.tokens);
      } else if (t.items) visit(t.items);
      else if (t.tokens) visit(t.tokens);
      else if (t.type === "text" || t.type === "escape") {
        const prose = t.text.replace(
          /https?:\/\/[^\s<>\p{Script=Han}，。！？]+|&(?:#\d+|#x[\da-f]+|[a-z]+);/giu,
          " ",
        );
        total +=
          prose.match(
            /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[\p{L}\p{N}](?:(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])[\p{L}\p{M}\p{N}]|['’](?=[a-z])|\.(?=\d))*/giu,
          )?.length ?? 0;
      }
    }
  }
  visit(tokens);
  return total;
}
function formatStats(text, tokens = marked.lexer(text)) {
  return (
    wordCount(tokens) + " 字 · " + text.replace(/\s/g, "").length + " 字符"
  );
}

function selectionStats(view) {
  clearTimeout(selectionStats.timer);
  const label = $("#selectionStats");
  if (!label) return;
  const { from, to } = view.state.selection.main;
  if (from === to || $("#source").hidden) {
    label.hidden = true;
    return;
  }
  // Only parse the selected fragment, without rerendering or saving on drag.
  selectionStats.timer = setTimeout(() => {
    if (!label.isConnected) return;
    label.textContent = "已选 " + formatStats(view.state.sliceDoc(from, to));
    label.hidden = false;
  }, 60);
}

function preview() {
  const pane = $(".preview"),
    s = cm.state.doc.toString();
  const tokens = marked.lexer(s);
  $("#words").textContent = formatStats(s, tokens);
  selectionStats(cm);
  if (pane.hidden) {
    linked.refresh();
    return;
  }
  const inner = template(
    pane,
    $("#source").hidden,
    $(".title").value,
    $("#date").value,
    [$("#categories").value, $("#tags").value].filter(Boolean).join("　·　"),
    s,
  );
  const real =
    !repo &&
    $("#source").hidden &&
    current.name &&
    !localEdits[current.name] &&
    posts.find((p) => p.name === current.name)?.body.replace(/\r\n/g, "\n") ===
      s
      ? seed.rendered?.[current.name]
      : null;
  inner.innerHTML = DOMPurify.sanitize(real?.html || annotated(s, tokens), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      "style",
      "form",
      "input",
      "button",
      "video",
      "audio",
      "source",
    ],
    FORBID_ATTR: ["style", "id", "name", "srcset"],
  });
  inner.querySelectorAll("img").forEach((img) => {
    const k = (img.getAttribute("src") || "").replace(
      /^\/20\d\d\/\d\d\/\d\d\//,
      "",
    );
    let url = urlFor(k);
    if (!url)
      try {
        url = urlFor(decodeURIComponent(k));
      } catch {}
    if (url) img.src = url;
    else {
      img.removeAttribute("src");
      img.alt = "[图片] " + k;
      hydrate(img, k);
    }
  });
  inner.querySelectorAll("a").forEach((a) => a.removeAttribute("href"));
  if ($("#source").hidden) {
    const date = $("#date").value,
      hr = Number(date.slice(11, 13));
    const when =
      date.slice(0, 10).replace("-", "年").replace("-", "月") +
      "日 " +
      (hr < 6 ? "凌晨" : hr < 12 ? "上午" : hr < 18 ? "下午" : "晚上");
    const text = inner.textContent.replace(/\s/g, "");
    const count =
      (text.match(/[\u4e00-\u9fa5]/g) || []).length +
      (text.replace(/[\u4e00-\u9fa5]/g, "").match(/\w+/g) || []).length;
    const meta =
      real?.meta?.length === 3
        ? [...real.meta]
        : [when, count + " 字", Math.floor(count / 120) + 1 + " 分钟"];
    if (
      real &&
      date.slice(0, 16).replace("T", " ") !==
        String(current.meta.date).slice(0, 16)
    )
      meta[0] = when;
    pane.shadowRoot.querySelector(".cover span").textContent =
      meta.join("　·　");
  }
  formatBlocks(inner, () => linked?.remeasure(), !!real);
  linked.refresh();
}
function changed() {
  current.dirty = true;
  $("#saved").textContent = "编辑中…";
  clearTimeout(timer);
  timer = setTimeout(saveLocal, 450);
  clearTimeout(changed.t);
  changed.t = setTimeout(() => {
    if (current) preview();
  }, 180);
}
function insert(left, right = "", placeholder = "") {
  if ($("#source").hidden) $("#mode button:nth-child(2)").click();
  const { from, to } = cm.state.selection.main;
  const v = right ? cm.state.sliceDoc(from, to) || placeholder : "";
  const start = from + left.length;
  cm.dispatch({
    changes: { from, to, insert: left + v + right },
    selection: { anchor: start, head: start + v.length },
    scrollIntoView: true,
  });
  cm.focus();
}
function serial(p, published) {
  return (
    "---\n" +
    dump({ ...p.meta, published }, { lineWidth: -1 }) +
    "---\n" +
    p.body
  );
}
function fileName(p) {
  const slug = (p.slug || p.meta.title)
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return p.name || (slug || "article") + ".md";
}
function edit(p) {
  linked?.destroy();
  cm?.destroy();
  cm = null;
  document.body.classList.add("writing");
  window.scrollTo(0, 0);
  current = p;
  p.dirty = false;
  const m = p.meta;
  head.innerHTML = `<button class="bare" id="back">${icon("arrow-left")}文章</button><div class="tools"><small id="saved">${p.id ? "本机草稿" : ""}</small><button id="package">连图导出</button><button id="download">${icon("download")}导出 MD</button><button id="save">保存草稿</button>${repo ? '<button class="primary" id="publish">提交发布</button>' : ""}</div>`;
  main.innerHTML = `<input class="title" placeholder="输入文章标题…" value="${esc(m.title)}">
 <div class="editor"><div><div class="frame"><div class="bar format"><div class="tools" id="format"></div><div class="tools"><button id="sync"></button><div class="tools" id="mode"><button>编辑</button><button>分栏</button><button>预览</button></div></div></div>
 <div class="panes"><div id="source"></div><article class="preview"></article></div></div>
 <div class="end"><small id="stats" title="字数按正文统计，汉字逐字计，英文和数字按词计，略去代码、公式和图片。字符数包含 Markdown 源码，不含空白。"><strong id="selectionStats" hidden></strong><span>全文 <span id="words"></span></span></small><small>Ctrl / ⌘ + S 保存本机草稿</small></div></div>
 <div class="panel"><div id="assets"><b>文章图片</b><small id="dir"></small><button id="library">选择图片</button><small>拖入图片或粘贴截图</small></div><b>文章设置</b><label>文件名<input id="slug" ${p.name ? "disabled" : ""} value="${esc(p.name || p.slug)}" placeholder="默认使用标题"></label>
 <label>文章日期 · 上海时间<input id="date" type="datetime-local" step="1" value="${esc(String(m.date).replace(" ", "T"))}"></label>
 <label>标签<input id="tags" value="${esc(list(m.tags).join(", "))}" placeholder="使用逗号分隔"></label>
 <label>分类路径<input id="categories" value="${esc(list(m.categories).join(", "))}" placeholder="大类, 子类"></label>
 <small>${repo ? "保存草稿只存本机。提交发布会写入源码仓库，网站更新取决于部署配置。" : "离线试写。草稿保存在当前浏览器，请及时导出备份。"}</small>
 ${p.id ? '<br><button id="discard">丢弃本机草稿</button>' : ""}</div></div>`;
  cm = createCode($("#source"), p.body, changed, selectionStats);
  const commands = [
    ["heading-2", "## "],
    ["bold", "**", "**", "粗体"],
    ["italic", "*", "*", "斜体"],
    ["list", "- "],
    ["quote", "> "],
    ["code", "```\n", "\n```", "代码"],
    ["link", "[", "](https://)", "链接"],
    ["image"],
  ];
  $("#format").innerHTML = commands
    .map(
      ([n]) =>
        '<button class="bare" title="' + n + '">' + icon(n) + "</button>",
    )
    .join("");
  $("#format")
    .querySelectorAll("button")
    .forEach(
      (b, i) =>
        (b.onclick = () =>
          i === 7 ? $("#upload").click() : insert(...commands[i].slice(1))),
    );
  linked = linkScroll(cm, $(".preview"), $("#sync"));
  const modes = [...document.querySelectorAll("#mode button")];
  modes.forEach(
    (b, i) =>
      (b.onclick = () => {
        modes.forEach((x) => x.classList.toggle("active", x === b));
        $("#source").hidden = i === 2;
        cm.requestMeasure();
        $(".preview").hidden = i === 0;
        if (i === 2) $(".preview").scrollTop = 0;
        preview();
      }),
  );
  modes[innerWidth < 960 ? 0 : 1].click();
  main.querySelectorAll("input").forEach((e) => (e.oninput = changed));
  $("#library").onclick = () => openPicker();
  $("#package").onclick = exportBundle;
  $("#slug").disabled = !!(p.name || p.assetDir);
  $("#dir").textContent =
    p.assetDir || p.name?.slice(0, -3) || "根据文件名创建";
  $("#back").onclick = () => {
    if (leave()) home();
  };
  $("#save").onclick = saveLocal;
  if ($("#discard"))
    $("#discard").onclick = () => {
      if (confirm("丢弃此本机草稿？仓库内容将保留。") && remember(p, true)) {
        clearTimeout(timer);
        home();
      }
    };
  $("#download").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([serial(read(), m.published !== false)], {
        type: "text/markdown",
      }),
    );
    a.download = fileName(p);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  if (repo) $("#publish").onclick = publish;
  icons();
}
document.addEventListener("keydown", (e) => {
  if (
    current &&
    !org.open &&
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "s"
  ) {
    e.preventDefault();
    saveLocal();
  }
});
window.addEventListener("beforeunload", (e) => {
  if (current?.dirty && !saveLocal()) {
    e.preventDefault();
    e.returnValue = "";
  }
});

async function api(path, body, method) {
  if (!checkTime() || !token) throw Error("连接已过期，请重新连接。");
  const result = await fetch("https://api.github.com/repos/" + repo + path, {
    method: method || (body ? "PUT" : "GET"),
    redirect: "error",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (result.status === 401) {
    if (!connecting) disconnect("令牌失效，请重新登录。");
    throw Error("GitHub 401：令牌无效或已过期，请重新连接。");
  }
  if (result.status === 404 && connecting)
    throw Error(
      path === ""
        ? "GitHub 404：请检查仓库名，并在令牌设置中的 Only select repositories 选中 " +
            repo +
            "。"
        : "GitHub 404：仓库可见，但无法读取 " +
            (path.startsWith("/git/trees/") ? "main 分支" : "文章文件") +
            "。请检查 Contents 读写权限。",
    );
  if (!result.ok)
    throw Error(
      "GitHub " +
        result.status +
        ([409, 422].includes(result.status)
          ? "：文件已变化或同名，请刷新后核对。"
          : "：请检查仓库、分支和权限。"),
    );
  return result.json();
}
const encode = (s) => s.split("/").map(encodeURIComponent).join("/");
const base64 = async (blob) =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = no;
    r.readAsDataURL(blob);
  });
async function publish() {
  const p = read(),
    name = fileName(p);
  if (!p.meta.title.trim() || !p.meta.date || name.startsWith("_"))
    return alert("请补全标题和日期，文件名不能以下划线开头。");
  if (
    !confirm("将 " + name + " 写入 " + repo + " 的 main 分支，标记为公开文章？")
  )
    return;
  saveLocal();
  $("main").inert = $("aside").inert = true;
  try {
    const content = (await base64(new Blob([serial(p, true)]))).split(",")[1];
    const r = await api("/contents/source/_posts/" + encodeURIComponent(name), {
      message: "Publish " + name,
      content,
      sha: p.sha,
      branch: "main",
    });
    remember(p, true);
    p.name = name;
    p.sha = r.content.sha;
    p.meta.published = true;
    delete p.id;
    posts = [p, ...posts.filter((x) => x.name !== name)];
    tab = 0;
    q = "";
    page = 0;
    home();
    alert("源码已提交。请在 GitHub Actions 查看部署结果。");
  } catch (e) {
    alert(e.message);
  } finally {
    $("main").inert = $("aside").inert = false;
  }
}
// Only ciphertext lives in tab storage. The non-exportable key alone cannot
// reconnect another tab. Same-origin scripts must still be trusted.
const sessionId = "studio.github.tab.v1";
const hours = 3600000;
let expiry = 0,
  expiryTimer,
  connecting = false;
function keyStore(action) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("BlogStudio-keys", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("keys");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction("keys", "readwrite"),
          keys = tx.objectStore("keys");
        const scan = keys.openCursor();
        scan.onsuccess = () => {
          const cursor = scan.result;
          if (cursor) {
            if (cursor.value.until <= Date.now()) cursor.delete();
            cursor.continue();
          }
        };
        const result = action(keys);
        tx.oncomplete = () => resolve(result.result);
        tx.onabort = () => reject(tx.error);
      } catch (e) {
        reject(e);
      } finally {
        db.close();
      }
    };
  });
}
function forget() {
  clearTimeout(expiryTimer);
  expiry = 0;
  try {
    const raw = sessionStorage.getItem(sessionId);
    sessionStorage.removeItem(sessionId);
    const id = raw && JSON.parse(raw).id;
    if (id) keyStore((keys) => keys.delete(id)).catch(() => {});
  } catch {}
}
const validRepo = (name) =>
  typeof name === "string" &&
  /^[a-zA-Z0-9-]+\/[\w.-]+$/.test(name) &&
  !/\/\.{1,2}$/.test(name);
const aad = (name, until) =>
  new TextEncoder().encode(JSON.stringify([name, until]));
async function retain(name, value, until) {
  const id = crypto.randomUUID(),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad(name, until) },
    key,
    new TextEncoder().encode(value),
  );
  await keyStore((keys) => keys.put({ key, until }, id));
  sessionStorage.setItem(
    sessionId,
    JSON.stringify({
      id,
      name,
      until,
      iv: [...iv],
      data: [...new Uint8Array(sealed)],
    }),
  );
}
async function restore() {
  try {
    const raw = sessionStorage.getItem(sessionId);
    if (!raw) return;
    const { id, name, until, iv, data } = JSON.parse(raw);
    if (
      !validRepo(name) ||
      !Number.isSafeInteger(until) ||
      until <= Date.now() ||
      until > Date.now() + 8 * hours
    )
      throw Error();
    const saved = await keyStore((keys) => keys.get(id));
    if (!saved || saved.until !== until) throw Error();
    const plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: new Uint8Array(iv),
        additionalData: aad(name, until),
      },
      saved.key,
      new Uint8Array(data),
    );
    if (Date.now() >= until) throw Error();
    return { name, value: new TextDecoder().decode(plain), until };
  } catch {
    forget();
    notice("上次连接已过期或不可用，请重新连接 GitHub。");
  }
}
function disconnect(reason) {
  token = "";
  forget();
  if (current?.dirty && !saveLocal()) {
    $("#state").textContent = "已断开，请导出未保存的草稿";
    notice("草稿保存失败，请先导出再刷新。");
    return;
  }
  if (reason)
    try {
      sessionStorage.setItem("studio.logout", reason);
    } catch {}
  location.reload();
}
function checkTime() {
  if (expiry && Date.now() >= expiry) {
    if (connecting) {
      token = "";
      forget();
    } else disconnect("连接已到期，重新连接可继续编辑本机草稿。");
    return false;
  }
  return true;
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted && repo) location.reload();
  else checkTime();
});
document.addEventListener("visibilitychange", checkTime);
$("#connect").onclick = () => {
  if (repo) {
    disconnect();
    return;
  }
  if (current && !leave()) return;
  home();
  $("#msg").textContent = "";
  dialog.showModal();
};
dialog.addEventListener("close", () => {
  $("#key").value = "";
});
$("#cancel").onclick = () => dialog.close();
$("form").onsubmit = (e) => {
  e.preventDefault();
  const name = $("#repo").value.trim(),
    value = $("#key").value.trim();
  $("#key").value = "";
  if (!validRepo(name) || !value) {
    $("#msg").textContent = "请填写 用户名/仓库名 和有效的令牌";
    return;
  }
  forget();
  const ttl = Number($("#ttl").value);
  connect(name, value, ttl ? Date.now() + ttl * hours : 0, false);
};
async function connect(name, value, until, resuming) {
  if (connecting) return;
  connecting = true;
  repo = name;
  token = value;
  expiry = until;
  $("#repo").value = name;
  if (!dialog.open) dialog.showModal();
  dialog.oncancel = (e) => e.preventDefault();
  $("form").inert = true;
  try {
    $("#msg").textContent = "正在检查仓库…";
    const info = await api("");
    if (!info.private || info.default_branch !== "main")
      throw Error("请选择默认分支为 main 的私有源码仓库。");
    const tree = await api("/git/trees/main?recursive=1");
    if (tree.truncated || !tree.tree.some((f) => f.path === "_config.yml"))
      throw Error("未识别到完整的 Hexo 项目。");
    const files = tree.tree.filter((f) =>
      /^source\/_posts\/[^/]+\.md$/i.test(f.path),
    );
    const loaded = [],
      pics = {};
    for (const f of tree.tree)
      if (/^source\/(img|_posts)\/.*\.(jpg|jpeg|gif|png|webp)$/i.test(f.path))
        pics[
          f.path.replace(/^source\/_posts\//, "").replace(/^source\//, "/")
        ] = "";
    for (let i = 0; i < files.length; i += 4) {
      $("#msg").textContent = "正在载入文章 " + i + " / " + files.length;
      loaded.push(
        ...(await Promise.all(
          files.slice(i, i + 4).map(async (f) => {
            const data = await api("/git/blobs/" + f.sha);
            const raw = new TextDecoder().decode(
              Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0)),
            );
            return parse(f.path.slice(14), raw, f.sha);
          }),
        )),
      );
    }
    if (!token || (until && Date.now() >= until))
      throw Error("连接已到期，请重新登录。");
    if (until && !resuming) {
      try {
        await retain(name, value, until);
      } catch {
        forget();
        until = 0;
        notice("此浏览器不支持保留连接，刷新后需重新登录。");
      }
    }
    if (until)
      expiryTimer = setTimeout(checkTime, Math.max(0, until - Date.now()) + 5);
    posts = loaded;
    images = pics;
    reloadDirs();
    picked.clear();
    folder = "";
    remoteSHA = Object.fromEntries(
      tree.tree
        .filter((f) => /^source\/(img|_posts)\//.test(f.path))
        .map((f) => [
          f.path.replace(/^source\/_posts\//, "").replace(/^source\//, "/"),
          f.sha,
        ]),
    );
    $("#state").textContent = until
      ? "已连接 · " +
        new Date(until).toLocaleTimeString("zh-CN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }) +
        " 到期"
      : "仅本页连接";
    $("#state").title =
      repo + (until ? " · " + new Date(until).toLocaleString() : "");
    $("#connect span").textContent = "断开连接";
    dialog.close();
    tab = page = 0;
    q = "";
    home();
  } catch (e) {
    forget();
    repo = token = "";
    $("#msg").textContent = e.message;
  } finally {
    connecting = false;
    $("form").inert = false;
    dialog.oncancel = null;
  }
}
async function hydrate(img, k) {
  if (
    !repo ||
    !Object.hasOwn(images, k) ||
    images[k] ||
    !k ||
    k.split("/").includes("..")
  )
    return;
  try {
    const path = k.startsWith("/") ? "source" + k : "source/_posts/" + k;
    const r = await api("/git/blobs/" + remoteSHA[k]);
    if (!r.content || !Object.hasOwn(images, k)) return;
    images[k] =
      "data:image/" +
      k.split(".").pop().toLowerCase().replace("jpg", "jpeg") +
      ";base64," +
      r.content.replace(/\s/g, "");
    if (img.isConnected) img.src = images[k];
  } catch {
    img.alt = "图片暂不可用";
  }
}
try {
  for (const k of Object.keys(localStorage))
    if (k.startsWith("studio-image:"))
      images[k.slice(13)] = localStorage.getItem(k);
} catch {}
function theme(light) {
  document.documentElement.classList.toggle("light", light);
  cm?.dispatch({});
  appearance($(".preview"));
  $("#theme").title = light ? "切换深色模式" : "切换浅色模式";
  $("#theme").textContent = light ? "☾" : "☀";
  try {
    localStorage.setItem("fluid-theme", light ? "light" : "dark");
  } catch {}
}
let light = false;
try {
  light = localStorage.getItem("fluid-theme") === "light";
} catch {}
theme(light);
$("#theme").onclick = () =>
  theme(!document.documentElement.classList.contains("light"));

const directory = (k) => k.slice(0, k.lastIndexOf("/"));
const articleDir = (p) => p.assetDir || fileName(p).slice(0, -3);
const picker = $("#picker");
const sourcePath = (k) =>
  k.startsWith("/img/") ? "source" + k : "source/_posts/" + k;
let database, noticeTimer;
function notice(s) {
  const el = $("#notice");
  if (picker.open) picker.append(el);
  else document.body.append(el);
  el.textContent = s;
  el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (el.hidden = true), 4200);
}
async function startMedia() {
  try {
    database = await new Promise((ok, no) => {
      const r = indexedDB.open("BlogStudio-media-1", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("images");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    await new Promise((ok, no) => {
      const scan = database
        .transaction("images")
        .objectStore("images")
        .openCursor();
      scan.onsuccess = () => {
        const c = scan.result;
        if (!c) return ok();
        if (c.key === ":edits") localEdits = c.value;
        else if (c.value === null) delete images[c.key];
        else images[c.key] = c.value;
        c.continue();
      };
      scan.onerror = () => no(scan.error);
    });
  } catch {
    notice("此浏览器未开放图片存储，请在普通窗口打开文件");
  }
  posts = posts.map((p) => localEdits[p.name] || p);
  home();
}
function writeImage(k, data) {
  if (!database) throw Error("无法使用本机图片存储，请检查浏览器设置");
  return new Promise((ok, no) => {
    const tx = database.transaction("images", "readwrite");
    tx.objectStore("images").put(data, k);
    tx.oncomplete = () => ok();
    tx.onabort = () => no(Error("图片未保存，请检查浏览器存储空间"));
  });
}
function folders(selected, all) {
  const dirs = new Set([
    "/img/uploads",
    ...customDirs,
    ...Object.keys(images).map(directory),
    ...entries()
      .filter((p) => p.name || p.assetDir)
      .map(articleDir),
  ]);
  if (selected) dirs.add(selected);
  return (
    (all ? '<option value="">全部文件夹</option>' : "") +
    [...dirs]
      .sort()
      .map(
        (dir) =>
          `<option value="${esc(dir)}" ${selected === dir ? "selected" : ""}>${esc(dir)} （${Object.keys(images).filter((k) => directory(k) === dir).length}）</option>`,
      )
      .join("")
  );
}
function setupFolders() {
  $(".filters").insertAdjacentHTML(
    "afterend",
    `<div class="folderbar"><select id="folder" aria-label="图片文件夹">${folders(folder, true)}</select>${folderActions(folder)}<button id="movePicked">移动所选</button><small>${folder ? "上传至 " + esc(folder) : "未选文件夹时上传到 /img/uploads"}　·　支持多选、拖放、粘贴</small></div>`,
  );
  bindFolders(main, folder);
  refreshPicked();
  $("#movePicked").onclick = () => organize("move", [...picked]);
  $("#folder").onchange = (e) => {
    picked.clear();
    folder = e.target.value;
    page = 0;
    home();
  };
}
function card(k, i) {
  const name = k.split("/").pop();
  return `<div class="photo"><button data-id="${i}" title="${esc(k)}"><img draggable="false" alt="" src="${esc(images[k])}"><span>${esc(name)}</span><small>${esc(directory(k))}</small></button><button class="remove" data-delete="${i}" title="删除图片" aria-label="删除 ${esc(name)}"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4L12 12M12 4L4 12"/></svg></button>
 <div class="cardops">${!picker.open && !current ? '<input type="checkbox" aria-label="选择 ' + esc(name) + '" data-pick="' + i + '" ' + (picked.has(k) ? "checked" : "") + ">" : ""}<button data-edit="${i}">移动 / 改名</button></div></div>`;
}
function bindCards(root, items, select) {
  root
    .querySelectorAll("[data-edit]")
    .forEach(
      (b) => (b.onclick = () => organize("edit", [items[b.dataset.edit]])),
    );
  root.querySelectorAll("[data-pick]").forEach(
    (b) =>
      (b.onchange = () => {
        if (b.checked) picked.add(items[b.dataset.pick]);
        else picked.delete(items[b.dataset.pick]);
        refreshPicked();
      }),
  );

  root.querySelectorAll("[data-id]").forEach((b) => {
    const k = items[b.dataset.id];
    hydrate(b.querySelector("img"), k);
    b.onclick = async () => {
      if (select) {
        if (!k.startsWith("/") && directory(k) !== articleDir(read())) {
          try {
            const data = await getImage(k);
            const file = new File([bytes(data)], k.split("/").pop(), {
              type: data.slice(5, data.indexOf(";")),
            });
            picker.close();
            await addFiles([file]);
          } catch (e) {
            alert(e.message);
          }
          return;
        }
        picker.close();
        if (!k.startsWith("/")) lockFolder();
        insert("![](" + k + ")");
        return;
      }
      try {
        await navigator.clipboard.writeText("![](" + k + ")");
        notice("已复制 Markdown 图片引用");
      } catch {
        prompt("复制图片引用", "![](" + k + ")");
      }
    };
  });
  root
    .querySelectorAll("[data-delete]")
    .forEach((b) => (b.onclick = () => removeImage(items[b.dataset.delete])));
}
function openPicker(dir = articleDir(read())) {
  pickerFolder = dir;
  const items = Object.keys(images)
    .filter((k) => directory(k) === dir)
    .reverse();
  if (picker.contains($("#notice"))) document.body.append($("#notice"));
  picker.innerHTML = `<div class="bar"><h1>插入图片</h1><button id="closePicker">关闭</button></div>
 <div class="folderbar"><select id="pickDir" aria-label="浏览文件夹">${folders(dir, false)}</select><button id="choose" class="primary">上传到本文</button>${folderActions(dir)}</div>
 <p>点击插入，或拖入图片。选择其他文章的图片时，会复制到本文目录。</p>
 <div class="gallery">${items.map(card).join("")}</div>${items.length ? "" : '<div class="empty">这个目录还没有图片</div>'}`;
  if (!picker.open) picker.showModal();
  $("#pickDir").onchange = (e) => openPicker(e.target.value);
  $("#closePicker").onclick = () => picker.close();
  bindFolders(picker, dir);
  $("#choose").onclick = () => $("#upload").click();
  bindCards(picker, items, true);
}
function refers(p, k) {
  const raw = p.body + "\n" + JSON.stringify(p.meta);
  let decoded = raw;
  try {
    decoded = decodeURI(raw);
  } catch {}
  return [raw, decoded].some(
    (s) =>
      s.includes(k) ||
      s.includes(encodeURI(k)) ||
      (articleDir(p) === directory(k) && s.includes(k.split("/").pop())),
  );
}
async function removeImage(k) {
  if (busy) return;
  if (
    [
      "/img/aleister.jpg",
      "/img/toaru.jpg",
      "/img/avatar.jpg",
      "/img/default.png",
    ].includes(k)
  )
    return alert("这是博客主题资源，已保护。");
  const refs = [
    ...posts,
    ...Object.values(drafts()),
    ...(current ? [read()] : []),
  ].filter((p) => refers(p, k));
  if (refs.length)
    return alert(
      "图片仍被以下文章引用，先移除引用并保存：\n" +
        [...new Set(refs.map((p) => p.meta.title || p.name))].join("\n"),
    );
  if (
    !confirm(
      (repo
        ? "将从 GitHub 源码仓库删除并提交，可能影响已发布网页。"
        : "将从本机媒体库删除，不会改动原始项目。") +
        "\n" +
        k +
        "\n确认删除？",
    )
  )
    return;
  busy = true;
  try {
    if (repo) {
      if (!remoteSHA[k]) throw Error("请刷新后重试");
      await api(
        "/contents/" + encode(sourcePath(k)),
        { message: "Remove " + k, branch: "main", sha: remoteSHA[k] },
        "DELETE",
      );
      delete remoteSHA[k];
    } else await writeImage(k, null);
    picked.delete(k);
    delete images[k];
    if (picker.open) openPicker(pickerFolder);
    else home();
    notice("已删除图片");
  } catch (e) {
    alert(e.message);
  } finally {
    busy = false;
  }
}
function lockFolder() {
  const p = read();
  if (!p.name && !p.assetDir) {
    p.assetDir = articleDir(p);
    p.slug = p.assetDir;
    $("#slug").value = p.slug;
    $("#slug").disabled = true;
    $("#dir").textContent = p.slug;
    saveLocal();
  }
  return articleDir(p);
}
function bytes(data) {
  return Uint8Array.from(atob(data.split(",")[1]), (c) => c.charCodeAt(0));
}
async function getImage(k) {
  if (!images[k]) await hydrate(new window.Image(), k);
  if (!images[k]) throw Error("图片读取失败：" + k);
  return images[k];
}
async function addFiles(files) {
  if (!files.length || busy || org.open) return;
  const target = current;
  if (
    repo &&
    !confirm(
      "将立即向私有源码仓库提交 " +
        files.length +
        " 张图片，部署后图片可能公开。继续？",
    )
  )
    return;
  if (
    target &&
    !target.name &&
    !$("#slug").value.trim() &&
    !$(".title").value.trim()
  ) {
    const value = prompt(
      "输入文章文件名来创建同名图片目录",
      "post-" + Date.now(),
    );
    if (!value?.trim()) return;
    $("#slug").value = value;
  }
  const dir = target ? lockFolder() : folder || "/img/uploads";
  if (
    !dir ||
    dir.split("/").some((s) => s === ".." || s === ".") ||
    (!dir.startsWith("/img/") && dir !== "/img" && dir.includes("/"))
  )
    return alert("请先选择有效的文章目录");
  if (picker.open) picker.close();
  busy = true;
  const added = [],
    errors = [];
  $("main").inert = $("aside").inert = true;
  try {
    for (const f of files) {
      try {
        if (
          !/^image\/(png|jpeg|gif|webp)$/i.test(f.type) ||
          f.size > 10 * 1024 * 1024
        )
          throw Error("仅支持 10 MB 以内的 PNG、JPEG、GIF、WebP");
        const data = await base64(f);
        const img = new window.Image();
        img.src = data;
        await img.decode().catch(() => {
          throw Error("图片内容不可读");
        });
        const stem =
          f.name
            .replace(/\.[^.]+$/, "")
            .replace(/[^\p{L}\p{N}_-]+/gu, "-")
            .slice(0, 65) || "image";
        const ext = f.type.split("/")[1].replace("jpeg", "jpg");
        let k = dir + "/" + stem + "." + ext,
          i = 1;
        while (Object.hasOwn(images, k))
          k = dir + "/" + stem + "-" + i++ + "." + ext;
        if (repo) {
          const r = await api("/contents/" + encode(sourcePath(k)), {
            message: "Add " + k,
            branch: "main",
            content: data.split(",")[1],
          });
          remoteSHA[k] = r.content.sha;
        } else await writeImage(k, data);
        images[k] = data;
        added.push(k);
      } catch (e) {
        errors.push(f.name + " · " + e.message);
      }
    }
  } finally {
    busy = false;
    $("main").inert = $("aside").inert = false;
  }
  if (added.length) {
    if (target && current === target) {
      insert(added.map((k) => "![](" + k + ")").join("\n\n"));
      saveLocal();
    } else {
      folder = dir;
      page = 0;
      q = "";
      home();
    }
    notice("已添加 " + added.length + " 张图片到 " + dir);
  }
  if (errors.length) alert(errors.join("\n"));
}
$("#upload").onchange = (e) => {
  const files = Array.from(e.target.files);
  e.target.value = "";
  addFiles(files);
};
async function exportBundle() {
  const p = read(),
    name = fileName(p);
  const files = Object.create(null);
  files["source/_posts/" + name] = strToU8(
    serial(p, p.meta.published !== false),
  );
  try {
    for (const k of Object.keys(images).filter((k) => refers(p, k))) {
      const path = sourcePath(k);
      if (path.split("/").includes("..") || path.includes("\\"))
        throw Error("路径错误");
      files[path] = bytes(await getImage(k));
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }),
    );
    a.download = name.slice(0, -3) + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) {
    alert(e.message);
  }
}

function dropURL(d) {
  const html = d.getData("text/html");
  const template = document.createElement("template");
  template.innerHTML = html;
  return (
    template.content.querySelector("img")?.getAttribute("src") ||
    d
      .getData("text/uri-list")
      .split(/\r?\n/)
      .find((x) => x && !x.startsWith("#")) ||
    ""
  );
}
async function importURL(src) {
  const original = current,
    workspace = repo,
    selected = folder;
  try {
    const url = new URL(src);
    let blob;
    if (/^data:image\/(png|gif|jpeg|webp);base64,/i.test(src))
      blob = new Blob([bytes(src)], { type: src.slice(5, src.indexOf(";")) });
    else {
      if (url.protocol !== "https:") throw Error();
      if (!confirm("从 " + url.hostname + " 下载图片并保存到图片目录？"))
        return;
      const r = await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(15000),
      });
      if (
        !r.ok ||
        !r.headers.get("Content-Type")?.startsWith("image/") ||
        Number(r.headers.get("Content-Length")) > 10485760
      )
        throw Error();
      blob = await r.blob();
    }
    if (current !== original || repo !== workspace || folder !== selected)
      return notice("工作区已改变，请重新拖入图片");
    await addFiles([
      new File(
        [blob],
        url.protocol === "data:"
          ? "image.png"
          : url.pathname.split("/").pop() || "image.png",
        { type: blob.type },
      ),
    ]);
  } catch {
    alert(
      "网页没有提供可读取的图片，或该站点限制跨域下载。请复制图片后粘贴，或保存到电脑后拖入。",
    );
  }
}
document.addEventListener(
  "paste",
  (e) => {
    if (!(current || tab === 2) || dialog.open || e.target.matches("input"))
      return;
    const files = Array.from(e.clipboardData.files);
    if (files.length) {
      e.preventDefault();
      e.stopPropagation();
      addFiles(files);
    }
  },
  true,
);
const dropZone = () =>
  picker.open ? picker : current ? $(".panes") : tab === 2 ? main : null;
document.addEventListener(
  "dragover",
  (e) => {
    if (
      dialog.open ||
      !dropZone() ||
      !e.dataTransfer.types.some((t) =>
        ["Files", "text/uri-list", "text/html"].includes(t),
      )
    )
      return;
    e.preventDefault();
    dropZone().classList.add("dragging");
  },
  true,
);
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) dropZone()?.classList.remove("dragging");
});
document.addEventListener("dragend", () =>
  dropZone()?.classList.remove("dragging"),
);
document.addEventListener(
  "drop",
  (e) => {
    dropZone()?.classList.remove("dragging");
    const files = Array.from(e.dataTransfer.files),
      url = dropURL(e.dataTransfer);
    if (!files.length && !url) return;
    e.preventDefault();
    e.stopPropagation();
    if (!dropZone() || dialog.open || org.open) return;
    if (current && !picker.open && $("#source").contains(e.target)) {
      const pos = cm.posAtCoords({ x: e.clientX, y: e.clientY }, false);
      if (pos != null) cm.dispatch({ selection: { anchor: pos } });
    }
    if (files.length) addFiles(files);
    else importURL(url);
  },
  true,
);

picker.onclose = () => {
  if (!picker.open) {
    if (picker.contains($("#notice"))) document.body.append($("#notice"));
    picker.replaceChildren();
  }
};

const org = document.createElement("dialog");
org.id = "organizer";
document.body.append(org);
const picked = new Set();
const protectedAssets = new Set([
  "/img/aleister.jpg",
  "/img/avatar.jpg",
  "/img/default.png",
  "/img/toaru.jpg",
]);
let customDirs = [],
  localEdits = {};
const folderKey = () => key() + ":folders";
function reloadDirs() {
  try {
    customDirs = JSON.parse(localStorage.getItem(folderKey()) || "[]");
  } catch {
    customDirs = [];
  }
}
function rememberDirs(dirs) {
  customDirs = [...new Set(dirs)];
  try {
    localStorage.setItem(folderKey(), JSON.stringify(customDirs));
  } catch {
    notice("浏览器无法记住空文件夹");
  }
}
function knownDirs() {
  return [
    ...new Set([
      "/img/uploads",
      ...customDirs,
      ...Object.keys(images).map(directory),
      ...entries()
        .filter((p) => p.name || p.assetDir)
        .map(articleDir),
    ]),
  ].sort((a, b) => a.localeCompare(b, "zh"));
}
function folderActions(dir) {
  const canRename = dir.startsWith("/img/") && dir !== "/img/uploads";
  return `<button class="mkdir">＋ 新建文件夹</button>${canRename ? '<button class="rename-dir">重命名文件夹</button><button class="delete-dir">删除空目录</button>' : ""}${dir && Object.keys(images).some((k) => directory(k) === dir) ? '<button class="move-dir">整组移动</button>' : ""}`;
}
function bindFolders(root, dir) {
  const act = (sel, handler) => {
    const b = root.querySelector(sel);
    if (b) b.onclick = handler;
  };
  act(".mkdir", () => organize("new", [], dir));
  act(".rename-dir", () =>
    organize(
      "rename",
      Object.keys(images).filter((k) => directory(k) === dir),
      dir,
    ),
  );
  act(".move-dir", () =>
    organize(
      "move",
      Object.keys(images).filter(
        (k) => directory(k) === dir && !protectedAssets.has(k),
      ),
      dir,
    ),
  );
  act(".delete-dir", () => {
    if (
      Object.keys(images).some((k) => k.startsWith(dir + "/")) ||
      customDirs.some((d) => d.startsWith(dir + "/"))
    )
      return alert("请先移出目录中的图片和子目录。");
    if (!confirm("移除空目录 " + dir + "？")) return;
    rememberDirs(customDirs.filter((d) => d !== dir));
    showDirectory("/img/uploads");
  });
}
function showDirectory(dir) {
  picked.clear();
  if (picker.open) {
    openPicker(dir);
    return;
  }
  folder = dir;
  page = 0;
  q = "";
  home();
}
function refreshPicked() {
  const button = $("#movePicked");
  if (button) {
    button.disabled = !picked.size;
    button.textContent = "移动所选 (" + picked.size + ")";
  }
}
function organize(action, keys = [], dir = "") {
  if (action === "move" && !keys.length)
    return alert("此目录没有可移动的图片。");
  const create = action === "new",
    rename = action === "rename",
    one = action === "edit";
  const dest = one ? directory(keys[0]) : "/img/uploads";
  const stem = one
    ? keys[0]
        .split("/")
        .pop()
        .replace(/\.[^.]+$/, "")
    : rename
      ? dir.slice(5)
      : "";
  if (rename && knownDirs().some((d) => d.startsWith(dir + "/")))
    return alert("请先整理子目录，再重命名父目录。");
  const title = create
    ? "新建公共文件夹"
    : rename
      ? "重命名公共文件夹"
      : one
        ? "移动或重命名图片"
        : "移动 " + keys.length + " 张图片";
  org.innerHTML = `<h2>${title}</h2>
 ${one ? "<small>" + esc(keys[0]) + "</small>" : ""}
 ${!create && !rename ? '<label>目标文件夹<select id="dest">' + folders(dest, false) + '<option value=":new">＋ 新建公共文件夹…</option></select></label>' : ""}
 <label id="dirLabel" ${create || rename ? "" : "hidden"}>公共文件夹名称 <small>位于 /img/ 下，可用中文、字母、数字、短横线或下划线</small><input id="dirName" value="${rename ? esc(stem) : ""}" placeholder="例如 课程插图" maxlength="80"></label>
 ${one ? '<label>文件名（保留原扩展名）<input id="fileStem" maxlength="120" value="' + esc(stem) + '"></label>' : ""}
 <p>${create ? "空目录保存在当前浏览器，加入图片后才会出现在导出的项目文件中。" : (repo ? "确认后会提交到 GitHub。" : "仅修改本机工作区。") + "会同步更新已加载文章中的 Markdown 图片路径，已有文件不会被覆盖。"}</p>
 <p role="alert" id="orgError"></p><div class="tools"><button id="cancelOrg">取消</button><button id="applyOrg" class="primary">${create ? "创建" : "确认更改"}</button></div>`;
  if ($("#dest"))
    $("#dest").onchange = () =>
      ($("#dirLabel").hidden = $("#dest").value !== ":new");
  $("#cancelOrg").onclick = () => org.close();
  org.showModal();
  $("#applyOrg").onclick = async () => {
    if (busy) return;
    const custom = !$("#dirLabel").hidden,
      name = $("#dirName").value.trim();
    const to = custom ? "/img/" + name : $("#dest").value;
    const stem2 = one ? $("#fileStem").value.trim() : "";
    const err = $("#orgError");
    try {
      if (custom && !/^[\p{L}\p{N}-][\p{L}\p{N}_-]*$/u.test(name))
        throw Error("请填写有效的文件夹名称。");
      if (
        custom &&
        knownDirs().some((d) => d.toLowerCase() === to.toLowerCase())
      )
        throw Error("该文件夹已存在。");
      if (
        one &&
        stem !== stem2 &&
        !/^[\p{L}\p{N}-][\p{L}\p{N}_.-]*$/u.test(stem2)
      )
        throw Error("请填写有效的文件名。");
      const pairs = keys
        .map((k) => [
          k,
          to +
            "/" +
            (one ? stem2 + k.slice(k.lastIndexOf(".")) : k.split("/").pop()),
        ])
        .filter(([a, b]) => a !== b);
      if (!pairs.length && !custom)
        throw Error("请更改文件名或选择另一个目录。");
      busy = true;
      $("#applyOrg").disabled = true;
      $("#cancelOrg").disabled = true;
      org.oncancel = (e) => e.preventDefault();
      if (pairs.length) await relocate(pairs);
      const dirs = customDirs.filter((d) => !rename || d !== dir);
      if (custom) dirs.push(to);
      rememberDirs(dirs);
      org.close();
      showDirectory(to);
      notice(create ? "文件夹已创建" : "已更新 " + pairs.length + " 张图片");
    } catch (e) {
      err.textContent = e.message;
    } finally {
      busy = false;
      org.oncancel = null;
      $("#applyOrg").disabled = false;
      $("#cancelOrg").disabled = false;
    }
  };
}
function rewritePost(p, pairs) {
  const out = structuredClone(p);
  for (const [a, b] of pairs) {
    if (!refers(p, a)) continue;
    const before = out.body + JSON.stringify(out.meta);
    if (!b.startsWith("/") && directory(b) !== articleDir(p))
      throw Error(
        "「" +
          p.meta.title +
          "」正在引用该图。请改用公共目录，避免其他文章无法显示。",
      );
    for (const source of new Set([a, encodeURI(a)])) {
      const path = source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const ref = new RegExp(
        '(!\\[[^\\]\\n]*\\]\\(\\s*<?|<img\\b[^>\\n]*?\\bsrc=["\\x27]|^\\[[^\\]\\n]+\\]:\\s*<?)(?:\\./)?' +
          path +
          '(?=[>\\s)"\\x27?#]|$)',
        "gm",
      );
      out.body = out.body.replace(ref, (_, before) => before + b);
      for (const k of Object.keys(out.meta))
        if (out.meta[k] === source) out.meta[k] = b;
    }
    if (
      before === out.body + JSON.stringify(out.meta) ||
      out.body.includes(a) ||
      out.body.includes(encodeURI(a)) ||
      JSON.stringify(out.meta).includes(a)
    )
      throw Error(
        "「" +
          p.meta.title +
          "」包含特殊路径，无法安全更新。请先手动修改引用。",
      );
  }
  return out;
}
async function relocate(pairs) {
  const used = new Set(Object.keys(images).map((k) => k.toLowerCase()));
  for (const [a, b] of pairs) {
    if (protectedAssets.has(a)) throw Error("主题资源已保护。");
    if (
      !Object.hasOwn(images, a) ||
      [a, b].some((x) => x.split("/").some((v) => v === "." || v === ".."))
    )
      throw Error("路径无效。请刷新。");
    if (used.has(b.toLowerCase()))
      throw Error("目标已存在 " + b + "，请先重命名。");
    used.add(b.toLowerCase());
  }
  if (current?.dirty && !saveLocal()) throw Error("当前草稿尚未保存。");
  const changes = new Map();
  for (const post of posts) {
    const next = rewritePost(post, pairs);
    if (JSON.stringify(post) !== JSON.stringify(next))
      changes.set(post.name, next);
  }
  const before = drafts(),
    after = {};
  for (const [id, p] of Object.entries(before))
    after[id] = rewritePost(p, pairs);
  const active = current ? rewritePost(current, pairs) : null;
  if (
    repo &&
    !confirm(
      "在 " +
        repo +
        " 提交 " +
        pairs.length +
        " 个图片路径变更，并更新 " +
        changes.size +
        " 篇文章？",
    )
  )
    throw Error("已取消。");
  const saveDrafts = JSON.stringify(before) !== JSON.stringify(after);
  if (saveDrafts) localStorage.setItem(key(), JSON.stringify(after));
  try {
    if (repo) {
      const previous = new Map(posts.map((p) => [p.name, p.sha]));
      await commitPaths(pairs, changes);
      for (const draft of Object.values(after))
        if (changes.has(draft.name) && draft.sha === previous.get(draft.name))
          draft.sha = changes.get(draft.name).sha;
      if (
        active &&
        changes.has(active.name) &&
        active.sha === previous.get(active.name)
      )
        current.sha = changes.get(active.name).sha;
      try {
        if (saveDrafts) localStorage.setItem(key(), JSON.stringify(after));
      } catch {
        notice("远程已更新，请重新载入草稿");
      }
    } else {
      const edits = { ...localEdits, ...Object.fromEntries(changes) };
      await new Promise((ok, no) => {
        const tx = database.transaction("images", "readwrite"),
          store = tx.objectStore("images");
        for (const [a, b] of pairs) {
          store.put(images[a], b);
          store.put(null, a);
        }
        store.put(edits, ":edits");
        tx.oncomplete = ok;
        tx.onabort = () => no(Error("存储失败，未移动图片。"));
      });
      localEdits = edits;
    }
  } catch (e) {
    if (saveDrafts) localStorage.setItem(key(), JSON.stringify(before));
    throw e;
  }
  for (const [a, b] of pairs) {
    images[b] = images[a];
    delete images[a];
    if (repo) {
      remoteSHA[b] = remoteSHA[a];
      delete remoteSHA[a];
    }
  }
  posts = posts.map((p) => changes.get(p.name) || p);
  if (current) {
    current.meta = active.meta;
    if (active.body !== cm.state.doc.toString()) {
      cm.dispatch({
        changes: { from: 0, to: cm.state.doc.length, insert: active.body },
      });
      saveLocal();
    }
    preview();
  }
}
async function commitPaths(pairs, changes) {
  const head = await api("/git/ref/heads/main");
  const parent = head.object.sha;
  const base = await api("/git/commits/" + parent);
  const snapshot = await api("/git/trees/" + base.tree.sha + "?recursive=1");
  const index = new Map(snapshot.tree.map((f) => [f.path, f.sha]));
  if (
    snapshot.truncated ||
    [...index].some(
      ([p, s]) =>
        /^source\/_posts\/[^/]+\.md$/.test(p) &&
        !posts.some((post) => post.name === p.slice(14) && post.sha === s),
    )
  )
    throw Error("远程文章有变化，请刷新后重新连接。");
  const tree = [];
  for (const [a, b] of pairs) {
    if (
      !remoteSHA[a] ||
      index.get(sourcePath(a)) !== remoteSHA[a] ||
      index.has(sourcePath(b))
    )
      throw Error("远程图片已变化，请重新连接。");
    tree.push(
      { path: sourcePath(a), mode: "100644", type: "blob", sha: null },
      { path: sourcePath(b), mode: "100644", type: "blob", sha: remoteSHA[a] },
    );
  }
  for (const [name, p] of changes) {
    const path = "source/_posts/" + name;
    if (index.get(path) !== p.sha) throw Error("文章已有更新，请先刷新。");
    const blob = await api(
      "/git/blobs",
      { encoding: "utf-8", content: serial(p, p.meta.published !== false) },
      "POST",
    );
    p.sha = blob.sha;
    tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const newTree = await api(
    "/git/trees",
    { base_tree: base.tree.sha, tree },
    "POST",
  );
  const commit = await api(
    "/git/commits",
    {
      tree: newTree.sha,
      parents: [parent],
      message: "Organize blog images and update references",
    },
    "POST",
  );
  await api("/git/refs/heads/main", { sha: commit.sha, force: false }, "PATCH");
}

async function boot() {
  document.body.inert = true;
  reloadDirs();
  await startMedia();
  const saved = await restore();
  document.body.inert = false;
  if (saved) await connect(saved.name, saved.value, saved.until, true);
  try {
    const message = sessionStorage.getItem("studio.logout");
    if (message) {
      sessionStorage.removeItem("studio.logout");
      notice(message);
    }
  } catch {}
}
boot().catch(() => {
  document.body.inert = false;
  notice("恢复失败，请手动连接。");
});
