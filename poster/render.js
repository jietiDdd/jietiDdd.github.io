(() => {
  'use strict';

  const heights = {wide: 450, square: 800, portrait: 1000};
  const tones = ['#dc604b', '#8a666f', '#527f87', '#a16c36', '#67688d'];
  const width = 800;
  const inset = 36;

  function fitText(ctx, value, x, y, maxWidth, size, color, options = {}) {
    const {align = 'left', weight = 700, mono = false, min = size * .56} = options;
    const family = mono ? 'ui-monospace, monospace' : 'system-ui, sans-serif';
    const label = String(value ?? '').replace(/\s+/g, ' ').trim();
    const font = n => {ctx.font = weight + ' ' + n + 'px ' + family;};
    font(size);
    if (ctx.measureText(label).width > maxWidth) {
      font(Math.max(min, size * maxWidth / ctx.measureText(label).width));
    }
    let visible = label;
    if (ctx.measureText(label).width > maxWidth) {
      const chars = Array.from(label);
      let low = 0;
      let high = chars.length;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (ctx.measureText(chars.slice(0, mid).join('') + '…').width <= maxWidth) low = mid;
        else high = mid - 1;
      }
      visible = chars.slice(0, low).join('') + '…';
    }
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (visible) ctx.fillText(visible, x, y, maxWidth);
  }

  function rect(ctx, x, y, w, h, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
  }

  function rule(ctx, x, y, w, theme) {
    rect(ctx, x, y, w, 1, theme.foreground, .22);
  }

  function illustration(ctx, x, y, w, h, rowIndex) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const color = tones[rowIndex % tones.length];
    rect(ctx, x, y, w, h, color);
    const cx = x + w * .54;
    const cy = y + h * .48;
    const radius = Math.min(w, h) * .31;
    ctx.fillStyle = '#ffddac';
    for (let i = 0; i < 32; i++) {
      const sx = x + (((i + 1) * 71 + rowIndex * 23) % 137) / 137 * w;
      const sy = y + (((i + 1) * 53 + rowIndex * 7) % 109) / 109 * h;
      ctx.fillRect(sx, sy, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
    }
    ctx.strokeStyle = '#ffe1ba';
    ctx.lineWidth = Math.max(1, radius * .025);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius * (1.45 + i * .24), radius * (.56 + i * .22), -.47, 0, Math.PI * 2);
      ctx.stroke();
    }
    const gradient = ctx.createRadialGradient(cx - radius * .38, cy - radius * .4, 0, cx, cy, radius * 1.1);
    gradient.addColorStop(0, '#ffdeae');
    gradient.addColorStop(.55, color);
    gradient.addColorStop(1, '#2b2329');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function picture(ctx, x, y, w, h, source, image, index, theme) {
    if (image?.naturalWidth) {
      const ratio = Math.max(w / image.naturalWidth, h / image.naturalHeight);
      const sw = w / ratio;
      const sh = h / ratio;
      ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
    } else if (source === 'sample') {
      illustration(ctx, x, y, w, h, index);
    } else {
      rect(ctx, x, y, w, h, theme.foreground, .09);
      fitText(ctx, '—', x + w / 2, y + h / 2, w * .75, Math.min(w, h) * .22, theme.accent, {align:'center'});
    }
  }

  function metricPairs(value) {
    return String(value ?? '').split(/[\n|｜]+/).map(line => {
      const separator = line.search(/[:：]/);
      if (separator < 0) return [line.trim(), ''];
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }).filter(pair => pair[0]).slice(0, 24);
  }

  function layout(project, requestedPage) {
    const height = heights[project.ratio];
    const bodyTop = 118;
    const bodyHeight = height - bodyTop - 58;
    const pageSize = project.template === 'detail' ? 1 : Math.min(12, Math.floor(bodyHeight / 52));
    const pageCount = project.template === 'detail' ? 1 : Math.max(1, Math.ceil(project.rows.length / pageSize));
    const page = Math.max(0, Math.min(requestedPage, pageCount - 1));
    return {height, bodyTop, bodyHeight, pageSize, pageCount, page, start: page * pageSize};
  }

  function header(ctx, theme) {
    rect(ctx, inset, 26, 36, 4, theme.accent);
    fitText(ctx, theme.title, inset, 55, 728, 38, theme.foreground, {weight:850});
    fitText(ctx, theme.subtitle, inset, 92, 728, 15, theme.foreground, {weight:450});
    rule(ctx, inset, 108, 728, theme);
  }

  function footer(ctx, theme, view) {
    rule(ctx, inset, view.height - 45, 728, theme);
    fitText(ctx, theme.footer, inset, view.height - 25, view.pageCount > 1 ? 625 : 728, 13, theme.foreground, {weight:450});
    if (view.pageCount > 1) {
      fitText(ctx, (view.page + 1) + ' / ' + view.pageCount, 764, view.height - 25, 86, 13, theme.accent, {align:'right', mono:true});
    }
  }

  function ranking(ctx, theme, view, rows, getImage) {
    const rowHeight = Math.min(89, view.bodyHeight / Math.max(rows.length, 1));
    rows.forEach((row, index) => {
      const y = view.bodyTop + index * rowHeight;
      const center = y + rowHeight / 2;
      rect(ctx, inset, y, 728, rowHeight - 3, theme.foreground, index % 2 ? .025 : .055);
      fitText(ctx, row.rank || view.start + index + 1, 105, center, 65, 28, theme.accent, {align:'right', mono:true});
      picture(ctx, 123, y + 4, 78, rowHeight - 11, row.image, getImage(row.image), view.start + index, theme);
      fitText(ctx, row.name, 219, center, 237, Math.min(29, rowHeight * .48), theme.foreground);
      fitText(ctx, row.value + (row.value ? theme.unit : ''), 580, center, 111, 24, theme.accent, {align:'right', mono:true});
      const notes = row.note.split(/\r?\n/).filter(Boolean).slice(0, 3);
      const lineHeight = Math.min(17, (rowHeight - 6) / Math.max(1, notes.length));
      notes.forEach((line, n) => {
        fitText(ctx, line, 608, center + (n - (notes.length - 1) / 2) * lineHeight, 145, lineHeight * .86, theme.foreground, {weight:500});
      });
    });
  }

  function detail(ctx, theme, view, row, getImage) {
    const x = 436;
    const imageWidth = x - inset - 23;
    const pairs = metricPairs(row.metrics);
    const gridHeight = pairs.length ? (view.height === 450 ? 104 : 168) : 0;
    const y = view.bodyTop + 4;
    const imageHeight = view.bodyHeight - gridHeight - (gridHeight ? 8 : 0) - 4;
    picture(ctx, inset, y, imageWidth, imageHeight, row.image, getImage(row.image), theme.detail, theme);
    const rank = row.rank || theme.detail + 1;
    fitText(ctx, '第 ' + rank + ' 名', x, y + 21, 318, 23, theme.accent, {mono:true});
    fitText(ctx, row.name, x, y + 65, 320, 45, theme.foreground, {weight:850});
    rule(ctx, x, y + 97, 328, theme);
    fitText(ctx, row.value + (row.value ? theme.unit : ''), x, y + 142, 322, 57, theme.accent, {mono:true});
    const lines = String(row.note).split(/\r?\n/).filter(Boolean).slice(0, view.height === 450 ? 5 : 13);
    lines.forEach((line, i) => fitText(ctx, line, x, y + 194 + i * 19, 315, 17, theme.foreground, {weight:500}));
    if (!pairs.length) return;
    const columns = pairs.length > 12 ? 6 : 4;
    const tileWidth = imageWidth / Math.min(columns, pairs.length);
    const tileHeight = gridHeight / Math.ceil(pairs.length / columns);
    pairs.forEach(([label, value], i) => {
      const tx = inset + (i % columns) * tileWidth;
      const ty = y + imageHeight + 8 + Math.floor(i / columns) * tileHeight;
      rect(ctx, tx, ty, tileWidth - 2, tileHeight - 2, theme.accent, .16);
      fitText(ctx, label, tx + tileWidth / 2, ty + tileHeight * .26, tileWidth - 6, Math.min(14, tileHeight * .32), theme.foreground, {align:'center', weight:500});
      fitText(ctx, value, tx + tileWidth / 2, ty + tileHeight * .68, tileWidth - 6, Math.min(22, tileHeight * .37), theme.accent, {align:'center', mono:true});
    });
  }

  function cover(ctx, theme, view, rows, getImage) {
    const source = theme.cover || rows.find(row => row.image)?.image;
    const x = 309;
    picture(ctx, inset, view.bodyTop + 4, x - inset - 23, view.bodyHeight - 8, source, getImage(source), 0, theme);
    const leaderHeight = Math.min(88, view.bodyHeight * .31);
    const rowHeight = Math.min(75, (view.bodyHeight - leaderHeight) / Math.max(1, rows.length - 1));
    rows.forEach((row, index) => {
      const leader = index === 0 && view.page === 0;
      const height = index ? rowHeight : leaderHeight;
      const y = view.bodyTop + (index ? leaderHeight + (index - 1) * rowHeight : 0);
      const center = y + height / 2;
      if (leader) rect(ctx, x, y + 3, 455, height - 5, theme.accent, .13);
      fitText(ctx, row.rank || view.start + index + 1, x + 13, center, 51, leader ? 27 : 19, theme.accent, {mono:true});
      fitText(ctx, row.name, x + 74, center, 243, leader ? 38 : 27, theme.foreground);
      fitText(ctx, row.value + (row.value ? theme.unit : ''), 751, center, 109, leader ? 30 : 22, theme.accent, {mono:true, align:'right'});
      rule(ctx, x, y + height - 1, 455, theme);
    });
  }

  function bars(ctx, theme, view, rows) {
    const values = theme.rows.map(row => ChartCore.num(row.value)).filter(value => value !== null);
    const lo = Math.min(0, ...values);
    const hi = Math.max(0, ...values);
    const scale = Math.max(1, Math.abs(lo), Math.abs(hi));
    const range = (hi / scale) - (lo / scale) || 1;
    const plotX = 230;
    const plotWidth = 384;
    const zero = plotX - (lo / scale) / range * plotWidth;
    const rowHeight = Math.min(74, view.bodyHeight / rows.length);
    rect(ctx, zero, view.bodyTop, 1, rowHeight * rows.length, theme.foreground, .35);
    rows.forEach((row, index) => {
      const y = view.bodyTop + index * rowHeight;
      const number = ChartCore.num(row.value);
      fitText(ctx, row.name, inset, y + rowHeight / 2, 177, 22, theme.foreground);
      if (number !== null) {
        const length = (number / scale) / range * plotWidth;
        rect(ctx, zero + Math.min(length, 0), y + rowHeight * .28, Math.abs(length), rowHeight * .44, theme.accent);
      }
      fitText(ctx, number === null ? '—' : row.value + theme.unit, 758, y + rowHeight / 2, 133, 23, theme.accent, {align:'right', mono:true});
      rule(ctx, inset, y + rowHeight - 1, 728, theme);
    });
  }

  function draw(canvas, theme, page, getImage) {
    const view = layout(theme, page);
    canvas.width = width * 2;
    canvas.height = view.height * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    rect(ctx, 0, 0, width, view.height, theme.background);
    header(ctx, theme);
    footer(ctx, theme, view);
    const rows = theme.rows.slice(view.start, view.start + view.pageSize);
    if (!theme.rows.length) {
      fitText(ctx, '添加或导入数据后即可预览', 400, view.bodyTop + view.bodyHeight / 2, 680, 24, theme.foreground, {align:'center'});
    } else if (theme.template === 'detail') {
      detail(ctx, theme, view, theme.rows[theme.detail] || theme.rows[0], getImage);
    } else {
      ({ranking, cover, bars})[theme.template](ctx, theme, view, rows, getImage);
    }
    return view;
  }

  window.PosterRender = {draw, layout};
})();
