(() => {
  'use strict';

  const heights = {wide: 450, square: 800, portrait: 1000};
  const tones = ['#dc604b', '#8a666f', '#527f87', '#a16c36', '#67688d'];
  const width = 800;
  const inset = 36;

  function fitText(ctx, value, x, y, maxWidth, size, color, options = {}) {
    const {align = 'left', weight = 700, family = 'system-ui, sans-serif', min = size * .55} = options;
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
      if (theme.fit === 'contain') {
        const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
        const dw = image.naturalWidth * scale;
        const dh = image.naturalHeight * scale;
        ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
        return;
      }
      const ratio = Math.max(w / image.naturalWidth, h / image.naturalHeight);
      const sw = w / ratio;
      const sh = h / ratio;
      ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
    } else if (source === 'sample') {
      illustration(ctx, x, y, w, h, index);
    } else {
      rect(ctx, x, y, w, h, theme.placeholder || theme.foreground, theme.placeholder ? 1 : .09);
      fitText(ctx, theme.placeholder ? (theme.initials || '—') : '—', x + w / 2, y + h / 2, w * .8, Math.min(w, h) * .40, theme.placeholder ? PosterStyles.ink(theme.placeholder) : theme.accent, {align:'center', family:PosterStyles.faces.sans.family});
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
    return {width, height, bodyTop, bodyHeight, pageSize, pageCount, page, start: page * pageSize};
  }

  function key(theme) {
    return theme.template + '-' + theme.ratio;
  }

  function scene(theme, view) {
    const nodes = [];
    const [titleFace, textFace, numberFace] = PosterStyles.fonts(theme);
    const text = (id, label, value, x, y, w, h, size, color, align = 'left', face = textFace) =>
      nodes.push({id, label, value, kind:'text', x, y, w, h, size, color, align, face});
    const shape = (id, label, x, y, w, h, color, alpha = 1) =>
      nodes.push({id, label, kind:'shape', x, y, w, h, color, alpha});
    const photo = (id, label, x, y, w, h, source, index, row) =>
      nodes.push({id, label, kind:'image', x, y, w, h, source, index, color:row?.photoColor, initials:row ? Array.from(row.name.trim()).slice(0, 2).join('') : ''});
    const line = (id, x, y, w) => shape(id, '分隔线', x, y, w, 1.5, theme.foreground, .32);
    const rank = (row, i) => row.rank || String(view.start + i + 1);
    const value = row => row.value + (row.value ? theme.unit : '');
    const rows = theme.rows.slice(view.start, view.start + view.pageSize);

    shape('header-mark', '标题装饰', inset, 25, 37, 4, theme.accent);
    text('title', '海报标题', theme.title, inset, 34, 728, 51, 42, theme.foreground, 'left', titleFace);
    text('subtitle', '海报副标题', theme.subtitle, inset, 84, 728, 20, 15, theme.foreground);
    line('header-rule', inset, 108, 728);
    line('footer-rule', inset, view.height - 45, 728);
    text('footer', '页脚', theme.footer, inset, view.height - 36, view.pageCount > 1 ? 625 : 728, 23, 13, theme.foreground);
    if (view.pageCount > 1) {
      text('page-number', '页码', (view.page + 1) + ' / ' + view.pageCount, 678, view.height - 36, 86, 23, 15, theme.accent, 'right', numberFace);
    }

    if (rows.length && theme.template === 'ranking') {
      const rowH = Math.min(89, view.bodyHeight / rows.length);
      rows.forEach((row, i) => {
        const id = row.id + '-';
        const y = view.bodyTop + i * rowH;
        shape(id + 'band', '行底色 · ' + row.name, inset, y, 728, rowH - 3, theme.foreground, i % 2 ? .025 : .055);
        text(id + 'rank', '名次 · ' + row.name, rank(row, i), 40, y, 66, rowH - 3, 31, theme.accent, 'right', numberFace);
        photo(id + 'image', '配图 · ' + row.name, 123, y + 4, 78, rowH - 11, row.image, view.start + i, row);
        text(id + 'name', '名称 · ' + row.name, row.name, 219, y, 237, rowH - 3, Math.min(29, rowH * .48), theme.foreground, 'left', titleFace);
        text(id + 'value', '数值 · ' + row.name, value(row), 467, y, 113, rowH - 3, 29, theme.accent, 'right', numberFace);
        text(id + 'note', '备注 · ' + row.name, row.note, 608, y + 2, 145, rowH - 7, 15, theme.foreground);
      });
    } else if (rows.length && theme.template === 'detail') {
      const row = theme.rows[theme.detail] || rows[0];
      const id = row.id + '-';
      const x = 436;
      const imageW = x - inset - 23;
      const pairs = metricPairs(row.metrics);
      const gridH = pairs.length ? (view.height === 450 ? 104 : 168) : 0;
      const y = view.bodyTop + 4;
      const imageH = view.bodyHeight - gridH - (gridH ? 8 : 0) - 4;
      photo(id + 'image', '详情配图', inset, y, imageW, imageH, row.image, theme.detail, row);
      text(id + 'rank', '详情名次', '第 ' + (row.rank || theme.detail + 1) + ' 名', x, y, 320, 40, 25, theme.accent, 'left', numberFace);
      text(id + 'name', '详情名称', row.name, x, y + 40, 320, 52, 48, theme.foreground, 'left', titleFace);
      line(id + 'detail-rule', x, y + 97, 328);
      text(id + 'value', '详情数值', value(row), x, y + 103, 324, 76, 64, theme.accent, 'left', numberFace);
      text(id + 'note', '详情备注', row.note, x, y + 190, 318, view.bodyHeight - 196, 17, theme.foreground);
      if (pairs.length) {
        nodes.push({id:id + 'metrics', label:'明细表', kind:'metrics', x:inset, y:y + imageH + 8,
          w:imageW, h:gridH, pairs, color:theme.accent, face:numberFace});
      }
    } else if (theme.template === 'cover') {
      const featured = theme.rows.find(row => row.image);
      photo('cover-image', '封面主图', inset, view.bodyTop + 4, 250, view.bodyHeight - 8, theme.cover || (theme.coverColor ? '' : featured?.image), 0,
        theme.cover || theme.coverColor ? {name:theme.title, photoColor:theme.coverColor} : featured);
      const x = 309;
      const leaderH = Math.min(88, view.bodyHeight * .31);
      const rowH = Math.min(75, (view.bodyHeight - leaderH) / Math.max(1, rows.length - 1));
      rows.forEach((row, i) => {
        const id = row.id + '-';
        const leader = i === 0 && view.page === 0;
        const h = i ? rowH : leaderH;
        const y = view.bodyTop + (i ? leaderH + (i - 1) * rowH : 0);
        if (leader) shape(id + 'band', '榜首底色', x, y + 3, 455, h - 5, theme.accent, .13);
        text(id + 'rank', '名次 · ' + row.name, rank(row, i), x + 13, y, 51, h, leader ? 31 : 22, theme.accent, 'left', numberFace);
        text(id + 'name', '名称 · ' + row.name, row.name, x + 74, y, 243, h, leader ? 42 : 30, theme.foreground, 'left', titleFace);
        text(id + 'value', '数值 · ' + row.name, value(row), 642, y, 109, h, leader ? 36 : 25, theme.accent, 'right', numberFace);
        line(id + 'rule', x, y + h - 1, 455);
      });
    } else if (rows.length) {
      const values = theme.rows.map(row => ChartCore.num(row.value)).filter(n => n !== null);
      const lo = Math.min(0, ...values);
      const hi = Math.max(0, ...values);
      const scale = Math.max(1, Math.abs(lo), Math.abs(hi));
      const range = hi / scale - lo / scale || 1;
      const zero = 230 - lo / scale / range * 384;
      const rowH = Math.min(74, view.bodyHeight / rows.length);
      shape('bar-axis', '数值基线', zero, view.bodyTop, 1.5, rowH * rows.length, theme.foreground, .35);
      rows.forEach((row, i) => {
        const id = row.id + '-';
        const y = view.bodyTop + i * rowH;
        const number = ChartCore.num(row.value);
        text(id + 'name', '名称 · ' + row.name, row.name, inset, y, 177, rowH, 22, theme.foreground);
        if (number !== null && number !== 0) {
          const length = number / scale / range * 384;
          shape(id + 'bar', '条形 · ' + row.name, zero + Math.min(length, 0), y + rowH * .28, Math.abs(length), rowH * .44, theme.accent);
        }
        text(id + 'value', '数值 · ' + row.name, number === null ? '—' : value(row), 625, y, 133, rowH, 27, theme.accent, 'right', numberFace);
        line(id + 'rule', inset, y + rowH - 1, 728);
      });
    }
    const design = theme.designs?.[key(theme)];
    if (design) {
      nodes.push(...design.items.filter(item => item.page === view.page));
      return nodes.filter(node => !design.edits[node.id]?.hidden).map(node => {
        const edit = design.edits[node.id];
        if (!edit) return node;
        const merged = {...node, ...edit};
        if (node.kind === 'text' && edit.h && edit.size === undefined) merged.size = Math.min(220, node.size * edit.h / node.h);
        return merged;
      }).sort((a, b) => (a.z || 0) - (b.z || 0));
    }
    return nodes;
  }

  function drawMetrics(ctx, node, theme) {
    const columns = Math.min(node.pairs.length, node.pairs.length > 12 ? 6 : 4);
    const tileW = node.w / columns;
    const tileH = node.h / Math.ceil(node.pairs.length / columns);
    node.pairs.forEach(([label, value], i) => {
      const x = node.x + i % columns * tileW;
      const y = node.y + Math.floor(i / columns) * tileH;
      rect(ctx, x, y, Math.max(0, tileW - 2), Math.max(0, tileH - 2), node.color, .22);
      fitText(ctx, label, x + tileW / 2, y + tileH * .26, Math.max(1, tileW - 5), Math.min(16, tileH * .32), theme.foreground, {align:'center', family:PosterStyles.faces.sans.family});
      fitText(ctx, value, x + tileW / 2, y + tileH * .68, Math.max(1, tileW - 5), Math.min(26, tileH * .39), node.color, {align:'center', family:PosterStyles.faces[node.face].family});
    });
  }

  function paintingText(ctx, node) {
    const lines = String(node.value ?? '').split(/\r?\n/);
    const lineHeight = Math.max(2, Math.min(node.size * 1.18, node.h));
    const visible = lines.slice(0, Math.max(1, Math.floor(node.h / lineHeight)));
    const x = node.align === 'right' ? node.x + node.w : node.align === 'center' ? node.x + node.w / 2 : node.x;
    const face = PosterStyles.faces[node.face] || PosterStyles.faces.sans;
    ctx.save();
    ctx.beginPath();
    ctx.rect(node.x, node.y, node.w, node.h);
    ctx.clip();
    visible.forEach((line, i) => {
      fitText(ctx, line, x, node.y + node.h / 2 + (i - (visible.length - 1) / 2) * lineHeight,
        node.w, Math.min(node.size, lineHeight), node.color, {family:face.family, weight:face.weight, align:node.align});
    });
    ctx.restore();
  }

  function paint(canvas, theme, view, nodes, getImage) {
    if (canvas.width !== view.width * 2) canvas.width = view.width * 2;
    if (canvas.height !== view.height * 2) canvas.height = view.height * 2;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    rect(ctx, 0, 0, width, view.height, theme.background);
    for (const node of nodes) {
      if (node.kind === 'text') paintingText(ctx, node);
      if (node.kind === 'shape') rect(ctx, node.x, node.y, node.w, node.h, node.color, node.alpha);
      if (node.kind === 'metrics') drawMetrics(ctx, node, theme);
      if (node.kind === 'image') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(node.x, node.y, node.w, node.h);
        ctx.clip();
        picture(ctx, node.x, node.y, node.w, node.h, node.source, getImage(node.source), node.index || 0,
          {...theme, placeholder:node.color, initials:node.initials, fit:node.fit});
        ctx.restore();
      }
    }
  }

  function draw(canvas, theme, page, getImage) {
    const view = layout(theme, page);
    const nodes = scene(theme, view);
    paint(canvas, theme, view, nodes, getImage);
    return {...view, nodes};
  }

  window.PosterRender = {draw, paint, layout, key, scene};
})();
