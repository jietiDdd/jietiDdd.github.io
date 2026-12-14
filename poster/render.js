(() => {
  'use strict';

  const heights = {wide: 450, square: 800, portrait: 1000};
  const tones = ['#dc604b', '#8a666f', '#527f87', '#a16c36', '#67688d'];
  const width = 800;
  const inset = 36;

  function fitText(ctx, value, x, y, maxWidth, size, color, options = {}) {
    const {align = 'left', weight = 700, family = 'system-ui, sans-serif'} = options;
    const label = String(value ?? '').replace(/\s+/g, ' ').trim();
    const font = n => {ctx.font = weight + ' ' + n + 'px ' + family;};
    if (!label || maxWidth <= 0 || size <= 0) return;
    // Fit the complete string, even when a long name needs a very small font.
    font(size);
    const width = ctx.measureText(label).width;
    const available = maxWidth * (options.outline ? .94 : .98);
    const fitted = width > available ? size * available / width : size;
    if (fitted < size) font(fitted);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (options.outline) {
      ctx.lineJoin='round';
      ctx.lineWidth=Math.min(6, fitted * .1);
      ctx.strokeStyle='#111';
      ctx.strokeText(label,x,y,available);
    }
    ctx.fillText(label, x, y, available);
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
      if (!theme.placeholder) {
        rect(ctx,x,y,w,h,'#cacaca');
        ctx.fillStyle='#eeeeee';
        const size=Math.min(w,h);
        ctx.beginPath();
        ctx.arc(x+w/2,y+h*.22,size*.29,0,Math.PI*2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x+w/2,y+h*.98,size*.46,0,Math.PI*2);
        ctx.fill();
        fitText(ctx,'no image',x+w/2,y+h*.8,w*.9,size*.2,'#737373',{align:'center'});
        return;
      }
      rect(ctx,x,y,w,h,theme.placeholder);
      fitText(ctx, theme.placeholder ? (theme.initials || '—') : '—', x + w / 2, y + h / 2, w * .8, Math.min(w, h) * .40, theme.placeholder ? PosterStyles.ink(theme.placeholder) : theme.accent, {align:'center', family:PosterStyles.faces.sans.family});
    }
  }

  function metricPairs(value) {
    return String(value ?? '').split(/[\n|｜]+/).map(line => {
      const separator = line.search(/[:：]/);
      if (separator < 0) return [line.trim(), ''];
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }).filter(pair => pair[0]);
  }

  function layout(project, requestedPage) {
    const height = heights[project.ratio];
    const bodyTop = 118;
    const bodyHeight = height - bodyTop - 58;
    if(project.route) {
      const {page,size:pageSize,count:pageCount,start}=project.route;
      return {width,height,bodyTop,bodyHeight,pageSize,pageCount,page,start,indices:project.route.indices};
    }
    const pageSize = project.template === 'overview' ? 96 : project.template === 'blank' ? 300 : project.template === 'detail' ? 1 : Math.min(12, Math.round(height / 90));
    const pageCount = project.template === 'detail' ? 1 : Math.max(1, Math.ceil(project.rows.length / pageSize));
    const page = Math.max(0, Math.min(requestedPage, pageCount - 1));
    return {width, height, bodyTop, bodyHeight, pageSize, pageCount, page, start: page * pageSize};
  }

  function key(theme) {
    return theme.template + '-' + theme.ratio;
  }

  function coverEntries(theme,view) {
    const settings=theme.book?.sheets[theme.route?.sheet]?.coverOptions;
    const limit=settings?.limit;
    const avatars=settings?.avatars??'leader';
    const selected=new Set(Array.isArray(avatars)?avatars:[]);
    const entries=[];
    const start=limit?(theme.route?.override?.start||0):view.start;
    const indices=!limit && view.indices ? view.indices :
      Array.from({length:Math.max(0,Math.min(theme.rows.length-start,limit?Infinity:view.pageSize))},(_,i)=>start+i);
    if(limit && theme.route?.reverse) indices.reverse();
    for(const index of indices) {
      const row=theme.rows[index];
      const rank=PosterSheets.rankOf(row,index);
      if(limit && rank>limit) continue;
      const avatar=avatars==='leader'?entries.length===0:avatars==='all'||selected.has(rank);
      entries.push({row,index,rank,avatar});
    }
    return entries;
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
    const entries=theme.template==='cover'?coverEntries(theme,view):null;
    const sourceIndex=i=>entries?.[i]?.index??view.indices?.[i]??(view.start+i);
    const rank = (row, i) => row.rank || String(sourceIndex(i)+1);
    const value = row => row.value + (row.value ? theme.unit : '');
    const rows = entries ? entries.map(e=>e.row) : view.indices ? view.indices.map(i=>theme.rows[i]) : theme.rows.slice(view.start, view.start + view.pageSize);

    const fg = theme.foreground;
    const H = view.height;
    const place = (row,i) => {
      const r = rank(row,i);
      return /^\d+$/.test(r) ? r + '位' : r;
    };
    if (theme.template === 'bars') {
      shape('header-mark','标题装饰',inset,22,38,4,theme.accent);
      text('title','标题',theme.title,inset,31,728,48,38,fg,'left',titleFace);
      text('subtitle','副标题',theme.subtitle,inset,81,728,22,16,fg);
      text('footer','页脚',theme.footer,inset,H-42,728,32,17,fg);
    }
    if (theme.template === 'overview') {
      const opts=theme.book?.overview||PosterSheets.overviewSettings();
      const count=rows.length;
      const auto=Math.min(H===450?4:3,Math.max(1,Math.ceil(Math.sqrt(count/(H===450?6:12)))));
      const columns=Math.min(count||1,opts.columns||auto);
      const margin=9, gutter=14;
      const cw=(width-2*margin-(columns-1)*gutter)/columns;
      const top=H===450?68:86;
      const maxRows=Math.ceil(count/columns)||1;
      const step=Math.min(66,(H-top-10)/maxRows);
      const font=Math.min(step*.78,cw*.082,25);
      const head=Math.min(cw*.075,17);
      const rankW=cw*.19, pointsW=cw*.16;
      const side=opts.avatars?Math.min(step*.86,cw*.145):0;
      const gap=Math.min(5,cw*.021);
      const nameLeft=rankW+gap+(side?side+gap:0);
      const nameW=cw-nameLeft-pointsW-gap;
      text('overview-title','总榜标题',opts.title?'■ '+opts.title:'',12,6,776,40,24,fg,'center',titleFace);
      let i=0;
      for(let c=0;c<columns && i<count;c++) {
        const x=margin+c*(cw+gutter);
        const num=Math.floor(count/columns)+(c<count%columns?1:0);
        const key='overview-'+c+'-';
        text(key+'rank','名次列头',opts.rankLabel,x,top-21,rankW,19,head,fg,'center',titleFace);
        text(key+'name','姓名列头',opts.nameLabel,x+rankW,top-21,cw-rankW-pointsW,19,head,fg,'center',titleFace);
        text(key+'value','分数列头',theme.unit.trim(),x+cw-pointsW,top-21,pointsW,19,head,fg,'right',numberFace);
        for(let j=0;j<num;j++,i++) {
          const row=rows[i], id=row.id+'-', y=top+j*step;
          text(id+'rank','名次 · '+row.name,place(row,i),x,y,rankW,step,font,fg,'right',numberFace);
          if(side) photo(id+'image','头像 · '+row.name,x+rankW+gap,y+(step-side)/2,side,side,row.image,sourceIndex(i),row);
          text(id+'name','名称 · '+row.name,row.name,x+nameLeft,y,nameW,step,font,fg,'left',titleFace);
          text(id+'value','分数 · '+row.name,row.value,x+cw-pointsW,y,pointsW,step,font,fg,'right',numberFace);
        }
      }
    } else if (theme.template === 'ranking') {
      const h = H / Math.max(3,rows.length);
      rows.forEach((row,i) => {
        const id = row.id + '-', y = i*h;
        text(id+'rank','名次 · '+row.name,place(row,i),6,y,101,h,39,fg,'center',numberFace);
        const side=Math.min(h,123);
        photo(id+'image','配图 · '+row.name,121+(123-side)/2,y+(h-side)/2,side,side,row.image,sourceIndex(i),row);
        text(id+'name','名称 · '+row.name,row.name,273,y,217,h,32,fg,'left',titleFace);
        text(id+'value','数值 · '+row.name,value(row),500,y,94,h,36,theme.accent,'center',numberFace);
        text(id+'note','备注 · '+row.name,row.note,609,y+3,185,h-6,19,fg,'left',textFace);
      });
    } else if (theme.template === 'detail' && rows.length) {
      const row = theme.rows[theme.detail] || rows[0];
      const id = row.id + '-';
      const pairs = metricPairs(row.metrics);
      if (!pairs.length) pairs.push(['名次',place(row,0)],['数值',value(row)||'—']);
      const wide = H === 450;
      const x = wide ? 548 : 46, y = wide ? 0 : H*.53;
      const w = wide ? 240 : 708;
      const table = pairs.length ? (wide ? 117 : 150) : 0;
      const bottom = wide ? 442 : H-28;
      photo(id+'image','详情配图',wide?50:46,wide?42:28,wide?480:708,
        wide?bottom-table-48:y-42,row.image,theme.detail,row);
      nodes.at(-1).backdrop = (theme.detailBackground ?? 'blur') === 'blur';
      text(id+'rank','名次',place(row,0),x,y+8,102,65,54,fg,'center',numberFace);
      shape(id+'rule','名次横线',x+117,y+63,w-117,2,fg);
      text(id+'name','名称',row.name,x,y+73,w,66,55,fg,'center',titleFace);
      shape(id+'detail-rule','姓名横线',x,y+142,w,2,fg);
      text(id+'value','得分',value(row),wide?x:430,y+152,wide?w:320,74,61,theme.accent,'center',numberFace);
      nodes.at(-1).outline = true;
      text(id+'note','备注',row.note,x,y+(wide?231:154),wide?w:374,wide?144:H-y-table-186,wide?28:24,fg);
      if (pairs.length) nodes.push({id:id+'metrics',label:'分卷明细',kind:'metrics',
        x:wide?50:46,y:bottom-table,w:wide?480:708,h:table,pairs,
        color:theme.accent==='#ffffff'?'#ff8282':theme.accent,face:numberFace});
    } else if (theme.template === 'cover') {
      const wide = H===450;
      const x = wide?236:20, top = wide?69:H*.48;
      const end = H-80;
      text('title','标题',theme.title,12,9,776,37,26,fg,'left',titleFace);
      text('subtitle','副标题',theme.subtitle,13,49,770,22,16,fg);
      photo('cover-image','封面主图',12,76,wide?208:776,wide?end-76:top-85,
        theme.cover,0,{name:theme.title,photoColor:theme.coverColor});
      const custom=theme.book?.sheets[theme.route?.sheet]?.coverOptions;
      const leaderHeight=wide?95:85;
      const first = !custom ? leaderHeight : rows.length===1 ? end-top : Math.min(leaderHeight,(end-top)*3/(rows.length+2));
      const other = (end-top-first)/Math.max(1,rows.length-1);
      rows.forEach((row,i)=>{
        const id = row.id+'-', y = i?top+first+(i-1)*other:top;
        const h = i?other:first;
        const {avatar,index}=entries[i];
        const gap=Math.min(5,h*.1);
        const side=avatar?Math.min(i?48:125,h-2*gap):0;
        if(avatar) photo(id+'image','头像 · '+row.name,x,y+(h-side)/2,side,side,row.image,index,row);
        const offset=avatar?side+gap*2:4;
        const contentH=custom && rows.length===1?125:h;
        const contentY=y+(h-contentH)/2;
        const rankH=i?0:Math.min(36,contentH*.43);
        const regularSize=custom?Math.min(26,h*.68):26;
        const nameX=x+offset+(i?57:0);
        const nameWidth=custom ? 578-nameX : (i?323:297);
        text(id+'rank','名次 · '+row.name,place(row,i),x+offset,contentY,i?54:120,i?h:rankH,i?Math.min(23,regularSize):33,fg,'left',numberFace);
        text(id+'name','名称 · '+row.name,row.name,nameX,contentY+rankH,nameWidth,contentH-rankH,i?regularSize:43,fg,'left',titleFace);
        text(id+'value','得分 · '+row.name,value(row),586,contentY+rankH,197,contentH-rankH,i?regularSize:40,theme.accent,'right',numberFace);
        shape(id+'rule','分隔线',x,y+h-Math.min(1,h*.08),790-x,Math.min(1.3,h*.1),fg);
      });
      text('footer','页脚',theme.footer,12,H-67,776,57,26,fg,'center',titleFace);
    } else if (theme.template==='bars' && rows.length) {
      const values = theme.rows.map(row => ChartCore.num(row.value)).filter(n => n !== null);
      const lo = values.reduce((a,b)=>Math.min(a,b),0);
      const hi = values.reduce((a,b)=>Math.max(a,b),0);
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
      for(const item of design.items) {
        if(item.page!==view.page) continue;
        if(item.kind!=='text') {nodes.push(item);continue;}
        const fields={'名称':'name','名次':'rank','数值':'value','备注':'note'};
        const value=item.value.replace(/\{(名称|名次|数值|备注)(\d*)\}/g,(_,key,n)=>{
          const index=Number(n||1)-1;
          const row=rows[index];
          if(!row) return '';
          return key==='名次'?rank(row,index):row[fields[key]];
        });
        nodes.push({...item,rawText:item.value,value});
      }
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
    const count=node.pairs.length;
    if(!count) return;
    // Balance the bands before computing cell widths (16 -> 8 + 8).
    const capacity=Math.max(12,Math.ceil(Math.sqrt(count*node.w/node.h)));
    const bands=count<=24 ? Math.ceil(count/12) : Math.max(3,Math.ceil(count/capacity));
    const columns=Math.ceil(count/bands);
    const w=node.w/columns, h=node.h/bands;
    const header=h*.37;
    const rule=Math.min(1,w*.08,h*.07);
    const labelColor=PosterStyles.ink(node.color);
    const labelStyle={align:'center',family:PosterStyles.faces.black.family};
    const numberStyle={align:'center',family:PosterStyles.faces[node.face].family};
    ctx.save();
    ctx.font='700 27px '+numberStyle.family;
    const maxScoreWidth=node.pairs.reduce((width,pair)=>Math.max(width,ctx.measureText(pair[1]).width),1);
    const scoreSize=Math.min(27,h*.48,27*w*.86/maxScoreWidth);
    ctx.strokeStyle='#fff';
    ctx.lineWidth=rule;
    for(let i=0;i<bands*columns;i++) {
      const x=node.x+i%columns*w;
      const y=node.y+Math.floor(i/columns)*h;
      rect(ctx,x,y,w,header,node.color);
      rect(ctx,x,y+header,w,h-header,'#f3d49e');
      ctx.beginPath();
      ctx.rect(x,y,w,h);
      ctx.moveTo(x,y+header);
      ctx.lineTo(x+w,y+header);
      const pair=node.pairs[i];
      if(!pair) {
        // Distinguish unused slots from real entries with a missing score.
        ctx.moveTo(x,y);
        ctx.lineTo(x+w,y+header);
        ctx.moveTo(x,y+header);
        ctx.lineTo(x+w,y+h);
      }
      ctx.stroke();
      if(!pair) continue;
      fitText(ctx,pair[0],x+w/2,y+header/2,w*.89,Math.min(13,h*.28),labelColor,labelStyle);
      fitText(ctx,pair[1],x+w/2,y+(header+h)/2,w*.88,scoreSize,'#141414',numberStyle);
    }
    ctx.restore();
  }

  function paintingText(ctx, node) {
    const lines = String(node.value ?? '').split(/\r?\n/);
    const isNote=node.id.endsWith('-note');
    let lineHeight = Math.min(node.size*1.16,node.h/lines.length);
    const x = node.align === 'right' ? node.x + node.w : node.align === 'center' ? node.x + node.w / 2 : node.x;
    const face = PosterStyles.faces[node.face] || PosterStyles.faces.sans;
    ctx.save();
    ctx.beginPath();
    ctx.rect(node.x, node.y, node.w, node.h);
    ctx.clip();
    if(isNote) {
      // Size all lines together so short and long fields share a baseline rhythm.
      ctx.font=face.weight+' 20px '+face.family;
      const widest=lines.reduce((w,line)=>Math.max(w,ctx.measureText(line).width),1);
      lineHeight=Math.min(lineHeight,Math.max(lineHeight*.7,22*node.w/widest));
    }
    lines.forEach((line, i) => {
      fitText(ctx, line, x, node.y + node.h / 2 + (i - (lines.length - 1) / 2) * lineHeight,
        node.w, Math.min(node.size, lineHeight*.91), node.color, {outline:node.outline, family:face.family, weight:face.weight, align:node.align});
    });
    ctx.restore();
  }

  function paint(canvas, theme, view, nodes, getImage) {
    if (canvas.width !== view.width * 2) canvas.width = view.width * 2;
    if (canvas.height !== view.height * 2) canvas.height = view.height * 2;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const black = theme.template === 'detail' && theme.detailBackground === 'black';
    const back = nodes.find(n=>n.backdrop);
    const img = back && getImage(back.source);
    // A neutral base keeps the translucent grayscale backdrop free of palette tint.
    rect(ctx, 0, 0, width, view.height, (black || img?.naturalWidth) ? '#202020' : theme.background);
    if (img?.naturalWidth) {
      ctx.save();
      ctx.globalAlpha=.42;
      if ('filter' in ctx) {
        ctx.filter='blur(8px) grayscale(1)';
        picture(ctx,-16,-16,width+32,view.height+32,back.source,img,0,{});
      } else {
        // Downsample and interpolate on browsers without Canvas filters.
        const small=document.createElement('canvas');
        small.width=96;
        small.height=Math.round(view.height*small.width/width);
        const buffer=small.getContext('2d');
        picture(buffer,0,0,small.width,small.height,back.source,img,0,{});
        const pixels=buffer.getImageData(0,0,small.width,small.height);
        const data=pixels.data;
        for(let i=0;i<data.length;i+=4) {
          const gray=.213*data[i]+.715*data[i+1]+.072*data[i+2];
          data[i]=data[i+1]=data[i+2]=gray;
        }
        buffer.putImageData(pixels,0,0);
        ctx.imageSmoothingEnabled=true;
        ctx.drawImage(small,0,0,width,view.height);
      }
      ctx.restore();
    }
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

  window.PosterRender = {coverEntries, draw, paint, layout, key, scene, metricPairs};
})();

