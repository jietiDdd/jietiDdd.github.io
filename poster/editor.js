(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const overlay = $('canvas-overlay');
  const wrap = $('canvas-wrap');
  const stage = $('stage');
  const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const emptyDesign = {edits:{}, items:[]};
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  function bounds(nodes) {
    if (!nodes.length) return null;
    const x = Math.min(...nodes.map(n => n.x));
    const y = Math.min(...nodes.map(n => n.y));
    return {x, y, w:Math.max(...nodes.map(n => n.x + n.w)) - x, h:Math.max(...nodes.map(n => n.y + n.h)) - y};
  }

  function cssRect(element, rect, view) {
    Object.assign(element.style, {
      left:rect.x / view.width * 100 + '%', top:rect.y / view.height * 100 + '%',
      width:rect.w / view.width * 100 + '%', height:rect.h / view.height * 100 + '%'
    });
  }

  function cleanCrop(value) {
    if (!value || !PosterCrop.goodRatio(value.ratio) || !PosterCrop.goodRatio(value.originalRatio)) return null;
    return {
      gray:value.gray===true, ratio:value.ratio, originalRatio:value.originalRatio, zoom:clamp(Number(value.zoom) || 1, 1, 12),
      x:clamp(Number(value.x) || 0, -30, 30), y:clamp(Number(value.y) || 0, -30, 30)
    };
  }

  function cleanEdit(raw) {
    if (!raw || typeof raw !== 'object') return {};
    const edit = {};
    for (const [attr, min, max] of [['x',-3200,3200], ['y',-4000,4000], ['w',1,3200], ['h',1,4000], ['size',4,220], ['z',-40000,40000]]) {
      if (Number.isFinite(raw[attr])) edit[attr] = clamp(raw[attr], min, max);
    }
    if (Object.hasOwn(PosterStyles.faces, raw.face)) edit.face = raw.face;
    if (['left','center','right'].includes(raw.align)) edit.align = raw.align;
    if (['cover','contain'].includes(raw.fit)) edit.fit = raw.fit;
    if (raw.hidden === true) edit.hidden = true;
    const color = PosterStyles.hex(raw.color);
    if (color) edit.color = color;
    return edit;
  }

  function cleanDesigns(raw, imageSource) {
    if (!raw || typeof raw !== 'object') return {};
    const designs = {};
    for (const [key, design] of Object.entries(raw)) {
      if (!/^(ranking|overview|detail|cover|bars|blank)-(wide|square|portrait)$/.test(key) || !design || typeof design !== 'object') continue;
      const edits = {};
      for (const [id, edit] of Object.entries(design.edits || {})) {
        if (/^[a-z][a-z0-9-]{0,75}$/.test(id) && id !== 'constructor') edits[id] = cleanEdit(edit);
      }
      const ids = new Set();
      const items = (Array.isArray(design.items) ? design.items : []).slice(0, 240).flatMap(item => {
        if (!item || !/^item-[a-f0-9]{32}$/.test(item.id) || ids.has(item.id) ||
            !['text','shape','image'].includes(item.kind) || !Number.isFinite(item.page)) return [];
        ids.add(item.id);
        const node = {
          id:item.id, label:String(item.label ?? '').slice(0, 100), kind:item.kind,
          x:0, y:0, w:100, h:60, color:'#d32f36', ...cleanEdit(item), page:clamp(Math.floor(item.page), 0, Number.MAX_SAFE_INTEGER-1)
        };
        delete node.hidden;
        if (item.kind === 'text') Object.assign(node, {value:String(item.value ?? '').slice(0, 600), size:node.size || 32, align:node.align || 'left', face:node.face || 'song'});
        if (item.kind === 'image') Object.assign(node, {source:imageSource(item.source), original:imageSource(item.original, false), crop:cleanCrop(item.crop)});
        return [node];
      });
      designs[key] = {edits, items};
    }
    return designs;
  }

  function create(options) {
    let view;
    let currentKey;
    let selected = new Set();
    let before = [];
    let after = [];
    let gesture;
    let guides = {};
    let layerSignature = '';

    function project() {return options.project();}
    function design() {return project().designs[currentKey] || emptyDesign;}
    function nodes() {return view?.nodes || [];}
    function chosen() {return nodes().filter(node => selected.has(node.id));}
    function itemId(id) {return id.startsWith('item-');}

    function refresh(force = false) {
      if (force) layerSignature = '';
      options.draw();
      buttons();
    }

    function buttons() {
      $('undo-layout').disabled = !before.length;
      $('redo-layout').disabled = !after.length;
    }

    function remember(previous) {
      if (before.length === 40) before.shift();
      before.push(previous);
      after = [];
    }

    function patch(next, previous = project().designs, history = true) {
      if (history) remember(previous);
      project().designs = {...project().designs, [currentKey]:next};
      if (history) options.change();
      refresh();
    }

    function revise(entries, settings = {}) {
      const active = design();
      const edits = {...active.edits};
      for (const [id, change] of entries) edits[id] = {...edits[id], ...change};
      patch({...active, edits}, settings.previous, settings.history);
    }

    function undo(forward = false) {
      const from = forward ? after : before;
      const to = forward ? before : after;
      if (!from.length) return;
      to.push(project().designs);
      project().designs = from.pop();
      options.change();
      refresh(true);
    }

    function fit() {
      if (!view) return;
      const zoom = $('canvas-zoom').value;
      const css = getComputedStyle(stage);
      const available = stage.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const targetHeight = matchMedia('(max-width:760px)').matches ? window.innerHeight*.56 :
        Math.max(190,stage.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom));
      const size = zoom === 'fit' ? Math.max(80, Math.min(available, targetHeight * view.width / view.height)) : view.width * Number(zoom) / 100;
      const px = Math.round(size) + 'px';
      if (wrap.style.width !== px) wrap.style.width = px;
    }

    function select(id, toggle = false) {
      if (toggle) {
        if (selected.has(id)) selected.delete(id);
        else selected.add(id);
      } else selected = new Set(id ? [id] : []);
      if (selected.size) {
        $('element-settings').open = true;
        document.querySelector('.settings').scrollTop=0;
      }
      paintOverlay();
      inspector();
    }

    function overlayPart(className, rect) {
      const node = document.createElement('div');
      node.className = className;
      cssRect(node, rect, view);
      return node;
    }

    function paintOverlay() {
      if (!view) return;
      const fragment = document.createDocumentFragment();
      const list = chosen();
      const box = bounds(list);
      if (list.length > 1) {
        for (const node of list) fragment.append(overlayPart('selection-member', node));
      }
      if (box) {
        const line = overlayPart('selection-box', box);
        for (const handle of handles) {
          const corner = document.createElement('span');
          corner.className = 'resize-handle';
          corner.dataset.handle = handle;
          line.append(corner);
        }
        fragment.append(line);
      }
      if (Number.isFinite(guides.x)) fragment.append(overlayPart('canvas-guide', {x:guides.x, y:0, w:0, h:view.height}));
      if (Number.isFinite(guides.y)) fragment.append(overlayPart('canvas-guide horizontal', {x:0, y:guides.y, w:view.width, h:0}));
      overlay.replaceChildren(fragment);
    }

    function inspector() {
      if (!view) return;
      const list = chosen();
      const node = list[0];
      const single = list.length === 1;
      const picker = $('layer-picker');
      const signature = nodes().map(n => n.id + ':' + n.label).join('|');
      if (signature !== layerSignature) {
        picker.replaceChildren(new Option('选择元素…', ''), ...[...nodes()].reverse().map(n => new Option(n.label, n.id)));
        layerSignature = signature;
      }
      picker.value = single ? node.id : '';
      $('find-layer').hidden = !!list.length;
      $('restore-hidden').hidden = !Object.values(design().edits).some(edit => edit.hidden);
      $('selected-fields').hidden = !list.length;
      $('select-hint').hidden = !!list.length;
      $('selection-count').textContent = list.length ? list.length + ' 项' : '';
      $('single-element').hidden = !single;
      $('layer-text-fields').hidden = !single || node.kind !== 'text';
      $('selected-metrics').hidden = !single || node.kind !== 'metrics';
      $('layer-image-fields').hidden = !single || node.kind !== 'image';
      document.querySelectorAll('[data-layout-align^="space-"]').forEach(btn => {btn.disabled = list.length < 3;});
      document.querySelector('.settings').classList.toggle('editing',!!node);
      if (!node) return;
      $('element-settings').open=true;
      PosterStyles.colorButton($('layer-color'), node.color || project().accent);
      if (!single) return;
      for (const attr of ['x','y','w','h']) {
        const input = $('layer-' + attr);
        if (document.activeElement !== input) input.value = Math.round(node[attr] * 10) / 10;
      }
      if (node.kind === 'text') {
        const field = !itemId(node.id) && options.fieldFor(node);
        $('layer-content-label').hidden = !field && !itemId(node.id);
        if (document.activeElement !== $('layer-content')) {
          $('layer-content').value = field ? field.value : node.rawText ?? node.value;
          $('layer-content').maxLength = field ? field.maxLength : 600;
        }
        $('layer-font').value = node.face;
        if (document.activeElement !== $('layer-size')) $('layer-size').value = Math.round(node.size);
        $('layer-text-align').value = node.align || 'left';
      }
      if (node.kind === 'image') $('layer-fit').value = node.fit || 'cover';
    }

    function rendered(next) {
      const key = PosterRender.key(project());
      if (view && (currentKey !== key || view.page !== next.page)) selected.clear();
      currentKey = key;
      view = next;
      const available = new Set(next.nodes.map(node => node.id));
      selected = new Set([...selected].filter(id => available.has(id)));
      fit();
      paintOverlay();
      inspector();
    }

    function coords(event) {
      const box = overlay.getBoundingClientRect();
      return {x:(event.clientX - box.left) * view.width / box.width, y:(event.clientY - box.top) * view.height / box.height};
    }

    function hit(point) {
      // Dense columns have small targets. Prefer an exact hit before edge tolerance.
      const direct=nodes().findLast(n=>point.x>=n.x && point.x<n.x+n.w && point.y>=n.y && point.y<n.y+n.h);
      if(direct) return direct;
      const wiggle = 3 * view.width / overlay.clientWidth;
      return nodes().findLast(n => point.x >= n.x - wiggle && point.x <= n.x + n.w + wiggle &&
        point.y >= n.y - wiggle && point.y <= n.y + n.h + wiggle);
    }

    function snap(locs, targets, tolerance) {
      let best = tolerance;
      let offset = 0;
      let line;
      for (const target of targets) {
        for (const loc of locs) {
          const distance = target - loc;
          if (Math.abs(distance) <= best) {
            best = Math.abs(distance);
            offset = distance;
            line = target;
          }
        }
      }
      return {offset, line};
    }

    function snapTargets(startNodes) {
      const xs = [0, view.width / 2, view.width];
      const ys = [0, view.height / 2, view.height];
      for (const node of startNodes) {
        if (selected.has(node.id)) continue;
        xs.push(node.x, node.x + node.w / 2, node.x + node.w);
        ys.push(node.y, node.y + node.h / 2, node.y + node.h);
      }
      return {xs, ys};
    }

    function resize(box, dx, dy, handle, proportional) {
      const left = handle.includes('w');
      const top = handle.includes('n');
      const horizontal = /[we]/.test(handle);
      const vertical = /[ns]/.test(handle);
      let w = horizontal ? Math.max(1, box.w + dx * (left ? -1 : 1)) : box.w;
      let h = vertical ? Math.max(1, box.h + dy * (top ? -1 : 1)) : box.h;
      if (proportional && horizontal && vertical) {
        const sx = w / box.w;
        const sy = h / box.h;
        const scale = Math.abs(sx - 1) > Math.abs(sy - 1) ? sx : sy;
        w = box.w * scale;
        h = box.h * scale;
      }
      return {x:left ? box.x + box.w - w : box.x, y:top ? box.y + box.h - h : box.y, w, h};
    }

    function frameChange(node, box, next) {
      const sx = next.w / box.w;
      const sy = next.h / box.h;
      return {
        x:next.x + (node.x - box.x) * sx, y:next.y + (node.y - box.y) * sy,
        w:Math.max(1, node.w * sx), h:Math.max(1, node.h * sy),
        ...(node.kind === 'text' ? {size:clamp(node.size * sy, 4, 220)} : {})
      };
    }

    overlay.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !view || gesture) return;
      const point = coords(event);
      const handle = event.target.dataset.handle;
      if (!handle) {
        const node = hit(point);
        if (!node) {if (!event.shiftKey) select(null); return;}
        if (event.shiftKey || !selected.has(node.id)) select(node.id, event.shiftKey);
        if (!selected.has(node.id)) return;
      }
      event.preventDefault();
      overlay.focus({preventScroll:true});
      overlay.setPointerCapture(event.pointerId);
      const list = chosen();
      gesture = {id:event.pointerId, point, handle, box:bounds(list), list, previous:project().designs, targets:snapTargets(nodes()), changed:false};
    });

    overlay.addEventListener('pointermove', event => {
      if (gesture?.id !== event.pointerId) return;
      const point = coords(event);
      const {box, handle, list, targets} = gesture;
      let dx = point.x - gesture.point.x;
      let dy = point.y - gesture.point.y;
      const threshold = 2 * view.width / overlay.clientWidth;
      if (!gesture.changed && Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;
      gesture.changed = true;
      guides = {};
      if (handle) {
        const next = resize(box, dx, dy, handle, event.shiftKey);
        revise(list.map(n => [n.id, frameChange(n, box, next)]), {history:false});
      } else {
        if (!event.altKey) {
          const tolerance = threshold * 2.5;
          const sx = snap([box.x + dx, box.x + box.w / 2 + dx, box.x + box.w + dx], targets.xs, tolerance);
          const sy = snap([box.y + dy, box.y + box.h / 2 + dy, box.y + box.h + dy], targets.ys, tolerance);
          dx += sx.offset;
          dy += sy.offset;
          guides = {x:sx.line, y:sy.line};
        }
        revise(list.map(n => [n.id, {x:n.x + dx, y:n.y + dy}]), {history:false});
      }
    });

    function finish(event, cancel) {
      if (gesture?.id !== event.pointerId) return;
      if (gesture.changed) {
        if (cancel) project().designs = gesture.previous;
        else {
          remember(gesture.previous);
          options.change();
        }
      }
      gesture = null;
      guides = {};
      refresh();
    }
    overlay.addEventListener('pointerup', event => finish(event, false));
    overlay.addEventListener('pointercancel', event => finish(event, true));
    overlay.addEventListener('lostpointercapture', event => finish(event, true));

    function align(direction) {
      const list = chosen();
      if (!list.length) return;
      const box = list.length === 1 ? {x:0,y:0,w:view.width,h:view.height} : bounds(list);
      if (direction.startsWith('space-')) {
        if (list.length < 3) return;
        const axis = direction.at(-1);
        const length = axis === 'x' ? 'w' : 'h';
        list.sort((a, b) => a[axis] - b[axis]);
        const gap = (box[length] - list.reduce((sum, n) => sum + n[length], 0)) / (list.length - 1);
        let next = box[axis];
        const entries = list.map(node => {
          const change = {[axis]:next};
          next += node[length] + gap;
          return [node.id, change];
        });
        revise(entries);
        return;
      }
      revise(list.map(n => {
        const edit = {
          left:{x:box.x}, center:{x:box.x + (box.w - n.w) / 2}, right:{x:box.x + box.w - n.w},
          top:{y:box.y}, middle:{y:box.y + (box.h - n.h) / 2}, bottom:{y:box.y + box.h - n.h}
        };
        return [n.id, edit[direction]];
      }));
    }

    function remove() {
      const list = chosen();
      if (!list.length) return;
      const active = design();
      const items = active.items.filter(n => !selected.has(n.id));
      const edits = {...active.edits};
      for (const node of list) {
        if (itemId(node.id)) delete edits[node.id];
        else edits[node.id] = {...edits[node.id], hidden:true};
      }
      selected.clear();
      patch({items, edits});
    }

    function add(kind, photo, point) {
      const active = design();
      if (active.items.length >= 240) {
        options.change('当前版式最多添加 240 个元素');
        return;
      }
      const id = 'item-' + uid();
      const labels = {text:'自定义文字', shape:'矩形', image:'自定义图片'};
      let w = {text:260, shape:160, image:220}[kind];
      const ratio = photo?.crop?.ratio || [4,3];
      const h = kind==='image' ? clamp(w*ratio[1]/ratio[0],1,330) : kind==='text'?58:90;
      if (kind==='image') w=clamp(h*ratio[0]/ratio[1],1,220);
      const item = {
        id, kind, label:labels[kind], page:view.page, x:(view.width - w) / 2, y:(view.height - h) / 2,
        w, h, color:kind === 'text' ? project().foreground : project().accent,
        z:Math.max(0, ...nodes().map(n => n.z || 0)) + 1
      };
      if (kind === 'text') Object.assign(item, {value:'双击编辑文字', face:PosterStyles.fonts(project())[0], size:34, align:'center'});
      if (kind === 'image') {
        Object.assign(item, photo);
        if (point) {
          item.x=clamp(point.x-w/2,0,view.width-w);
          item.y=clamp(point.y-h/2,0,view.height-h);
        }
      }
      selected = new Set([id]);
      $('element-settings').open = true;
      patch({...active, items:[...active.items, item]});
    }

    function replacePhoto(node, photo) {
      const active = design();
      patch({...active, items:active.items.map(item => item.id === node.id ? {...item, ...photo} : item)});
    }

    stage.addEventListener('pointerdown',event=>{
      if (event.target===stage) select(null);
    });
    $('done').onclick=()=>select(null);
    $('layer-picker').onchange = event => select(event.target.value);
    $('find-layer').onclick = () => {
      const top = nodes().at(-1);
      if (top) {
        select(top.id);
        $('layer-picker').focus();
        try { $('layer-picker').showPicker?.(); } catch {}
      }
    };
    $('canvas-zoom').onchange = fit;
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    window.addEventListener('resize', fit);
    $('undo-layout').onclick = () => undo();
    $('redo-layout').onclick = () => undo(true);
    $('add-text').onclick = () => add('text');
    $('add-shape').onclick = () => add('shape');
    $('add-image').onclick = () => options.addImage(add);
    $('layer-photo').onclick = () => {
      const node = chosen()[0];
      if (node) options.editImage(node, replacePhoto);
    };
    $('layer-color').onclick = () => {
      const list = chosen();
      if (!list.length) return;
      PosterStyles.openColor('元素颜色', list[0].color || project().accent, color => revise(list.map(n => [n.id, {color}])));
    };
    $('remove-layers').onclick = remove;
    $('restore-hidden').onclick = () => {
      const active = design();
      const edits = Object.fromEntries(Object.entries(active.edits).map(([id, edit]) => {
        const {hidden, ...visible} = edit;
        return [id, visible];
      }));
      patch({...active, edits});
    };
    $('reset-layout').onclick = () => {
      const active = design();
      const edits = {...active.edits};
      for (const id of selected) delete edits[id];
      patch({...active, edits});
    };
    document.querySelectorAll('[data-layout-align]').forEach(button => {
      button.onclick = () => align(button.dataset.layoutAlign);
    });
    for (const [id, sign] of [['bring-front',1], ['send-back',-1]]) {
      $(id).onclick = () => {
        const levels = nodes().map(n => n.z || 0);
        const edge = sign === 1 ? Math.max(...levels) : Math.min(...levels);
        const list = chosen();
        if (sign === -1) list.reverse();
        revise(list.map((node, i) => [node.id, {z:edge + sign * (i + 1)}]));
      };
    }
    for (const [attr, id] of [['x','x'], ['y','y'], ['w','w'], ['h','h'], ['size','size'], ['face','font'], ['align','text-align'], ['fit','fit']]) {
      $('layer-' + id).onchange = event => {
        const node = chosen()[0];
        if (!node) return;
        const input = event.target;
        if (input.type === 'number' && !Number.isFinite(input.valueAsNumber)) {
          inspector();
          return;
        }
        let change = cleanEdit({[attr]:input.type === 'number' ? input.valueAsNumber : input.value});
        if (attr === 'h' && node.kind === 'text') change.size = clamp(node.size * change.h / node.h, 4, 220);
        revise([[node.id, change]]);
      };
    }
    $('layer-content').oninput = event => {
      const node = chosen()[0];
      if (!node || itemId(node.id)) return;
      const field = options.fieldFor(node);
      if (field) {
        field.value = event.target.value;
        field.dispatchEvent(new Event('input',{bubbles:true}));
      }
    };
    $('layer-content').onchange = event => {
      const node = chosen()[0];
      if (!node || !itemId(node.id)) return;
      const active = design();
      const value = event.target.value;
      patch({...active, items:active.items.map(item => item.id === node.id ? {...item, value, label:value.split(/\n/)[0].slice(0, 42) || '自定义文字'} : item)});
    };
    overlay.addEventListener('dblclick', event => {
      const node = hit(coords(event));
      if (!node) return;
      select(node.id);
      if (node.kind === 'metrics') options.editMetrics();
      else if (node.kind === 'image') $('layer-photo').click();
      else if (node.kind === 'text') {
        $('layer-content').focus();
        $('layer-content').select();
      }
    });
    overlay.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        select(null);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        selected = new Set(nodes().map(n => n.id));
        $('element-settings').open = true;
        refresh();
      } else if ((event.ctrlKey || event.metaKey) && ['z','y'].includes(event.key.toLowerCase())) {
        event.preventDefault();
        undo(event.shiftKey || event.key.toLowerCase() === 'y');
      } else if (['Delete','Backspace'].includes(event.key)) {
        event.preventDefault();
        remove();
      } else if (event.key.startsWith('Arrow')) {
        const moves = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
        const list = chosen();
        if (!list.length) return;
        event.preventDefault();
        const [x, y] = moves[event.key];
        const step = event.shiftKey ? 10 : 1;
        revise(list.map(node => [node.id, {x:node.x + x * step, y:node.y + y * step}]));
      }
    });
    buttons();

    return {
      rendered,
      placeImage(event, paste=false) {
        const point=event && coords(event);
        const target=point ? hit(point) : paste && chosen()[0];
        if (target?.kind==='image') options.editImage(target,replacePhoto);
        else options.addImage((kind,photo)=>add(kind,photo,point));
      },
      resetHistory() {before = []; after = []; selected.clear(); buttons();},
      select
    };
  }

  window.PosterEditor = {create, uid, cleanCrop, cleanDesigns};
})();

