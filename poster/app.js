(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const key = 'jietiddd:poster-studio:v1';
  const batchSize = 100;
  let batchStart = 0;
  const palettes = {
    night: {background:'#262021', foreground:'#fff2df', accent:'#ff8969'},
    paper: {background:'#f8efe0', foreground:'#292321', accent:'#a93a27'},
    ocean: {background:'#121e33', foreground:'#edf6ff', accent:'#75dfdc'},
    mono: {background:'#202020', foreground:'#ffffff', accent:'#ffffff'},
    print: {background:'#34323b', foreground:'#fffaf0', accent:'#ff8f8b'}
  };
  const fields = [
    ['rank', '名次', ['名次', '排名', '序号', 'rank', 'no']],
    ['name', '名称', ['名称', '姓名', '角色名', '角色名称', '人物', '角色', '项目', '标签', 'name', 'title', 'label']],
    ['value', '数值', ['数值', '分值', '得分', '分数', '积分', '票数', '总分', '总票数', '数量', 'pts', 'points', 'score', 'value']],
    ['note', '原样导入单列备注', ['备注', '说明', '描述', '介绍', 'note', 'description']],
    ['image', '配图', ['配图', '图片', '图片网址', '图像', 'image', 'imageurl', 'photo']],
    ['metrics', '明细', ['明细', '指标', 'metrics', 'details']]
  ];

  function blankRow() {
    return {id:'row-' + PosterEditor.uid(), rank:'', name:'', value:'', note:'', image:'', metrics:'', photoColor:''};
  }

  function example() {
    return {
      version: 1, template:'ranking', ratio:'wide', title:'とある暗部の少女共棲　キャラクター人気投票',
      subtitle:'第１巻　／　投票結果', footer:'「アイテム」メンバーの人気ランキング　総合結果発表！',
      unit:'Pts', cover:posterPortraits[5], coverOriginal:'', coverCrop:null, coverColor:'',
      detail:0, detailBackground:'blur', fontPreset:'auto', titleFace:'', bodyFace:'', numberFace:'', designs:{}, ...palettes.mono,
      rows: [
        ['麦野沈利','418','第四位','原子崩し'],
        ['滝壺理后','271','レベル4','能力追跡'],
        ['フレンダ＝セイヴェルン','180','アイテム','戦闘担当'],
        ['絹旗最愛','135','レベル4','窒素装甲'],
        ['蜜蟻愛愉','102','レベル4','心理穿孔']
      ].map(([name,value,level,skill],i)=>({
        ...blankRow(),rank:String(i+1),name,value,image:posterPortraits[i],
        note:'所属：'+(i===4?'常盤台中学':'アイテム')+'\n'+level+'\n'+skill,
        metrics:[0,0,0,0,0,10,22,3,5,5,170,5,0,0,0,30,0,48,0,5,20,35,60,0]
          .map((n,j)=>(j+1)+'巻:'+(Math.round(n*Number(value)/418)||'—')).join('\n')
      }))
    };
  }

  function imageSource(value, allowSample = true) {
    if (allowSample && value === 'sample') return value;
    if (/^data:image\/(jpeg|png|webp);base64,[a-z\d+/]+=*$/i.test(value) && value.length <= 2_000_000) return value;
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 2048) return url.href;
    } catch {}
    return '';
  }

  function readProject(value) {
    if(value?.version===2 && value.book) {
      const state=legacy({...value,version:1,rows:[]});
      return PosterSheets.attach(state,value.book,cleanRows);
    }
    return PosterSheets.attach(legacy(value));
  }
  function cleanRows(rows) {
    return legacy({version:1,rows}).rows;
  }
  function legacy(value) {
    if (!value || value.version !== 1 || !Array.isArray(value.rows) ||
        value.rows.some(row => !row || Array.isArray(row) || typeof row !== 'object')) {
      throw Error('无法读取海报项目，请选择此页面导出的 JSON 文件。');
    }
    const state = example();
    const limits = {title:100, subtitle:150, footer:150, unit:15};
    for (const [field, limit] of Object.entries(limits)) {
      if (typeof value[field] === 'string') state[field] = value[field].slice(0, limit);
    }
    for (const field of ['background', 'foreground', 'accent']) {
      if (/^#[0-9a-f]{6}$/i.test(value[field])) state[field] = value[field];
    }
    if (['ranking', 'overview', 'detail', 'cover', 'bars', 'blank'].includes(value.template)) state.template = value.template;
    if (['wide', 'square', 'portrait'].includes(value.ratio)) state.ratio = value.ratio;
    if (Object.hasOwn(PosterStyles.presets, value.fontPreset)) state.fontPreset = value.fontPreset;
    for (const field of ['titleFace', 'bodyFace', 'numberFace']) {
      if (Object.hasOwn(PosterStyles.faces, value[field])) state[field] = value[field];
    }
    if (['blur','black','solid'].includes(value.detailBackground)) state.detailBackground=value.detailBackground;
    state.cover = imageSource(value.cover);
    state.coverOriginal = imageSource(value.coverOriginal, false);
    state.coverCrop = PosterEditor.cleanCrop(value.coverCrop);
    state.coverColor = PosterStyles.hex(value.coverColor);
    state.designs = PosterEditor.cleanDesigns(value.designs, imageSource);
    state.detail = Number.isInteger(value.detail) ? Math.max(0, Math.min(value.detail, value.rows.length - 1)) : 0;
    const ids = new Set();
    state.rows = value.rows.map(row => {
      const id = /^row-[a-f0-9]{32}$/.test(row.id) && !ids.has(row.id) ? row.id : 'row-' + PosterEditor.uid();
      ids.add(id);
      return {
        id, rank:String(row.rank ?? '').slice(0, 32), name:String(row.name ?? '').slice(0, 160),
        value:String(row.value ?? '').slice(0, 50), note:String(row.note ?? ''),
        ...(Array.isArray(row.noteCells)?{noteCells:row.noteCells.map(v=>String(v??'')),originalNote:String(row.originalNote??'')}:{}),
        image:imageSource(row.image), metrics:String(row.metrics ?? ''),
        photoColor:PosterStyles.hex(row.photoColor), original:imageSource(row.original, false), crop:PosterEditor.cleanCrop(row.crop)
      };
    });
    return state;
  }

  let project = PosterSheets.attach(example());
  let storageStatus = '示例数据 · 编辑后自动保存';
  let message = '';
  let page = 0;
  let pendingFrame = 0;
  let saveTimer;
  let imported;
  let excelLoading;
  let visibleImages = new Set();
  const pictures = new Map();
  let fontSignature = '';
  let exportBusy = false;
  let fontTimer;

  try {
    const saved = localStorage.getItem(key);
    if (saved) { project = readProject(JSON.parse(saved)); page=project.route.page; storageStatus='已恢复本地草稿'; }
  } catch {
    storageStatus = '无法读取本地草稿';
  }

  function saveDraft() {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(key, JSON.stringify(project));
      storageStatus = '草稿已保存在此浏览器';
    } catch {
      message='';
      storageStatus = '本地草稿保存失败，请下载项目 JSON';
    }
  }

  function edit(text = '') {
    message = text;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveDraft();
      updateStatus();
    }, 350);
    requestDraw();
  }
  addEventListener('pagehide', () => {
    if (saveTimer) saveDraft();
  });

  function loadImage(source) {
    if (!source || source === 'sample') return null;
    visibleImages.add(source);
    if (!pictures.has(source)) {
      const image = new Image();
      if (source.startsWith('https:')) {
        image.crossOrigin = 'anonymous';
        image.referrerPolicy = 'no-referrer';
      }
      const record = {image, state:'loading'};
      pictures.set(source, record);
      image.onload = () => {record.state = 'loaded'; requestDraw();};
      image.onerror = () => {record.state = 'failed'; requestDraw();};
      image.src = source;
    }
    const record = pictures.get(source);
    return record.state === 'loaded' ? record.image : null;
  }

  function updateStatus() {
    const records = [...visibleImages].map(source => pictures.get(source));
    const pending = records.some(record => record.state === 'loading');
    const failures = records.filter(record => record.state === 'failed').length;
    const imageStatus = pending ? '正在加载配图' : failures ? failures + ' 张配图加载失败，可上传本地图片' : '';
    $('status').textContent = [message || storageStatus, imageStatus].filter(Boolean).join(' · ');
    $('export').disabled = pending || exportBusy;
  }

  function draw() {
    visibleImages = new Set();
    const canvas = $('poster');
    const view = PosterRender.draw(canvas, project, page, loadImage);
    page = view.page;
    editor.rendered(view);
    const signature = JSON.stringify(view.nodes.filter(n => n.face).map(n => [n.face, n.value, n.pairs]));
    if (signature !== fontSignature) {
      fontSignature = signature;
      clearTimeout(fontTimer);
      fontTimer = setTimeout(() => loadFonts(view.nodes), 120);
    }
    $('dimensions').textContent = canvas.width + ' × ' + canvas.height + ' px';
    const {position,visible,removed}=project.route;
    $('page-number').textContent = (position + 1) + ' / ' + visible;
    $('previous').disabled = position === 0;
    $('next').disabled = position >= visible - 1;
    $('remove-page').disabled=visible===1;
    $('restore-page').hidden=!removed.length;
    $('export').firstChild.textContent = visible > 1 ? '下载本页 PNG ' : '下载 PNG ';
    if (pictures.size > 36) {
      for (const source of pictures.keys()) {
        if (!visibleImages.has(source)) pictures.delete(source);
      }
    }
    updateStatus();
  }

  function loadFonts(nodes) {
    const fontReady = PosterStyles.loadFonts(nodes);
    fontReady.then(requestDraw);
    return fontReady;
  }

  function requestDraw() {
    if (pendingFrame) return;
    pendingFrame = requestAnimationFrame(() => {
      pendingFrame = 0;
      draw();
    });
  }

  function showSettings() {
    for (const input of document.querySelectorAll('[data-field]')) input.value = project[input.dataset.field];
    for (const button of document.querySelectorAll('[data-template]')) {
      button.setAttribute('aria-pressed', button.dataset.template === project.template);
    }
    $('captions').hidden = ['ranking','overview','detail','blank'].includes(project.template);
    $('reverse-order').checked=!!project.book.reverse[project.template];
    $('overview-options').hidden=project.template!=='overview';
    if(project.template==='overview') {
      const opts=project.book.overview;
      const {rule,indices,visible,position}=project.route;
      $('local-page').textContent='第 '+(position+1)+' 页 · '+(rule?'自定义':'自动');
      $('local-mode').value=rule?.from?'range':'count';
      $('local-size').value=String(rule?.size||opts.size);
      const ranks=indices.map(i=>PosterSheets.rankOf(project.rows[i],i));
      $('local-from').value=rule?.from??(ranks.length?Math.min(ranks[0],ranks.at(-1)):'');
      $('local-to').value=rule?.to??(ranks.length?Math.max(ranks[0],ranks.at(-1)):'');
      $('local-next').textContent=position+1<visible?'下一页 →':'＋ 新增页';
      $('local-error').textContent='';
      showLocalMode();
      for(const field of ['size','columns','from','to']) $('overview-'+field).value=field==='to'&&!opts.to?'':String(opts[field]);
      $('overview-avatars').checked=opts.avatars;
      $('overview-error').textContent='';
      $('overview-title').value=opts.title;
      $('overview-rank').value=opts.rankLabel;
      $('overview-name').value=opts.nameLabel;
    }
    $('detail-bg-field').hidden = project.template !== 'detail';
    $('detail-picker').hidden = project.template !== 'detail';
    $('cover-picker').hidden = project.template !== 'cover';
    $('cover-options').hidden = project.template !== 'cover';
    $('clear-cover').disabled = !project.cover && !project.coverColor;
    for (const button of document.querySelectorAll('[data-theme-color]')) {
      PosterStyles.colorButton(button, project[button.dataset.themeColor]);
    }
    showDetailRows();
  }

  // For very large lists keep the number field instead of building thousands
  // of options on each edit. Both controls use the same zero-based model.
  function chooseIndex(id,count,index,label) {
    const picker=$(id), input=$(id+'-number');
    picker.hidden=count>1500;
    input.hidden=!picker.hidden;
    if(picker.hidden) {
      picker.replaceChildren();
      input.max=String(count);
      input.value=String(index+1);
      input.onchange=()=>{
        if(input.value && input.checkValidity()) {
          picker.onchange({target:{value:input.valueAsNumber-1}});
        } else input.value=String(index+1);
      };
    } else {
      picker.replaceChildren(...Array.from({length:count},(_,i)=>new Option(label(i),i)));
      picker.value=String(index);
      picker.disabled=!count;
    }
  }

  function showDetailRows() {
    if(project.template!=='detail') return;
    chooseIndex('detail-row',project.rows.length,project.detail,i=>{
      const row=project.rows[i];
      return row.rank ? row.rank+' · '+row.name : row.name||'第 '+(i+1)+' 行';
    });
  }

  function rowButton(label, action, index, description, disabled = false) {
    const button = document.createElement('button');
    button.dataset.action = action;
    button.dataset.index = index;
    button.textContent = label;
    button.setAttribute('aria-label', description + '第 ' + (index + 1) + ' 行');
    button.disabled = disabled;
    return button;
  }

  $('data-prev').onclick=()=>showRows(batchStart-batchSize);
  $('data-next').onclick=()=>showRows(batchStart+batchSize);
  $('data-jump').onchange=e=>showRows((Math.floor(Number(e.target.value)||1)-1)*batchSize);
  function showRows(anchor=project.route.start) {
    const total=project.rows.length;
    const last=Math.max(0,total-1);
    batchStart=Math.floor(Math.max(0,Math.min(anchor,last))/batchSize)*batchSize;
    const end=Math.min(total,batchStart+batchSize);
    $('data-pager').hidden=total<=batchSize;
    $('data-prev').disabled=batchStart===0;
    $('data-next').disabled=end===total;
    $('data-jump').max=Math.ceil(total/batchSize);
    $('data-jump').value=1+batchStart/batchSize;
    $('data-range').textContent='共 '+Math.ceil(total/batchSize)+' 页 · 第 '+(batchStart+1)+'–'+end+' 行';
    const fragment = document.createDocumentFragment();
    for(let index=batchStart;index<end;index++) {
      const row=project.rows[index];
      const tr = document.createElement('tr');
      for (const [field, label, limit] of [['rank', '名次', 32], ['name', '名称', 160], ['value', '数值', 50], ['note', '备注', 2147483647]]) {
        const td = tr.insertCell();
        const input = document.createElement(field === 'note' ? 'textarea' : 'input');
        if (field === 'note') input.rows = Math.min(4,row.note.split('\n').length);
        if (field === 'value') input.inputMode = 'decimal';
        input.maxLength = limit;
        input.value = row[field];
        input.dataset.row = index;
        input.dataset.rowField = field;
        input.setAttribute('aria-label', '第 ' + (index + 1) + ' 行' + label);
        td.append(input);
      }
      const image = tr.insertCell();
      const photo = rowButton('配图 / 明细','edit',index,'编辑配图和明细');
      if (row.image.startsWith('data:')) {
        const preview = new Image();
        preview.src = row.image;
        preview.alt = '';
        photo.prepend(preview);
      }
      image.append(photo);
      tr.dataset.index = index;
      tr.insertCell().append(
        rowButton('↑', 'up', index, '上移', index === 0),
        rowButton('↓', 'down', index, '下移', index === project.rows.length - 1),
        rowButton('删除', 'delete', index, '删除')
      );
      fragment.append(tr);
    }
    $('rows').replaceChildren(fragment);
    showBindings();

    $('clear').disabled = !project.rows.length;
    $('sort').disabled = !project.rows.length;
    showDetailRows();
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function filename() {
    return project.title.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 75) || '图表海报';
  }

  function replaceRows(rows, text) {
    project.rows = rows;
    navigate(page,text);
  }

  function moveRow(index, next) {
    const [row] = project.rows.splice(index, 1);
    project.rows.splice(next, 0, row);
    PosterSheets.activate(project,page);
    showRows(next);
    $('rows').querySelector('[data-index="' + next + '"][data-action="edit"]').focus({preventScroll:true});
    edit();
  }

  function openRow(index, ratio) {
    const row = project.rows[index];
    if (!row) return;
    const view = PosterRender.layout(project, page);
    const frame = PosterRender.scene(project, view).find(node => node.id === row.id + '-image');
    PosterCrop.open({
      title:'第 ' + (index + 1) + ' 行 · 配图和明细', source:row.image, name:row.name, metrics:row.metrics,
      original:row.original, crop:row.crop, color:row.photoColor,
      ratio:ratio || (frame ? PosterCrop.ratioOf(frame.w, frame.h) : [1,1]),
      apply({source, original, crop, color, metrics}) {
        if (!project.rows.includes(row)) return;
        Object.assign(row, {image:source, original, crop, photoColor:color, metrics});
        showRows(index);
        edit();
      }
    });
  }

  function editCover(node) {
    const frame = node || PosterRender.scene(project, PosterRender.layout(project, page)).find(element => element.id === 'cover-image');
    PosterCrop.open({
      title:'封面图片', source:project.cover, original:project.coverOriginal, crop:project.coverCrop,
      color:project.coverColor, ratio:frame ? PosterCrop.ratioOf(frame.w, frame.h) : [4,5],
      apply({source, original, crop, color}) {
        Object.assign(project, {cover:source, coverOriginal:original, coverCrop:crop, coverColor:color});
        showSettings();
        edit();
      }
    });
  }

  function editCanvasImage(node, replace) {
    if (node.id === 'cover-image') {
      editCover(node);
    } else if (node.id.startsWith('item-')) {
      const originalItem = project.designs[PosterRender.key(project)]?.items.find(item => item.id === node.id);
      PosterCrop.open({
        title:'编辑画布图片', source:node.source, original:node.original, crop:node.crop,
        color:originalItem?.color || '', ratio:PosterCrop.ratioOf(node.w, node.h),
        apply: result => replace(node, result)
      });
    } else {
      const rowId = node.id.slice(0, -'-image'.length);
      openRow(project.rows.findIndex(row => row.id === rowId), PosterCrop.ratioOf(node.w, node.h));
    }
  }

  function editCanvasText(node) {
    if(node.id==='overview-title') return $('overview-title');
    const header=/^overview-\d+-(rank|name|value)$/.exec(node.id);
    if(header) return header[1]==='value'?document.querySelector('[data-field="unit"]'):$('overview-'+header[1]);
    if (['title','subtitle','footer'].includes(node.id)) {
      return document.querySelector('[data-field="' + node.id + '"]');
    }
    const match = /^(row-[a-f0-9]{32})-(rank|name|value|note)$/.exec(node.id);
    if (!match) return;
    const index = project.rows.findIndex(row => row.id === match[1]);
    const field=$('rows').querySelector('[data-row="' + index + '"][data-row-field="' + match[2] + '"]');
    if(field || index<0) return field;
    // A canvas element may belong to another table batch.
    const key=match[2], row=project.rows[index];
    return {value:row[key],maxLength:{rank:32,name:160,value:50,note:2147483647}[key],
      dispatchEvent(){row[key]=this.value;if(key==='rank'&&project.template==='overview') page=PosterSheets.activate(project,page);showDetailRows();showBindings();edit();}};
  }

  const editor = PosterEditor.create({
    project:() => project, draw:requestDraw, change:edit, editImage:editCanvasImage, fieldFor:editCanvasText, editMetrics,
    addImage(add) {
      PosterCrop.open({title:'添加画布图片', ratio:[4,3], apply:result => add('image', result)});
    }
  });

  const styleNames = Object.entries(PosterStyles.faces).map(([value, font]) => [value, font.label]);
  PosterStyles.putOptions($('font-preset'), Object.entries(PosterStyles.presets).map(([value, [label]]) => [value, label]));
  for (const id of ['title-font','body-font','number-font']) PosterStyles.putOptions($(id), [['', '随字体搭配'], ...styleNames]);
  PosterStyles.putOptions($('layer-font'), styleNames);
  for (const button of document.querySelectorAll('[data-theme-color]')) {
    const color = button.dataset.themeColor;
    button.onclick = () => PosterStyles.openColor(button.textContent + '颜色', project[color], value => {
      project[color] = value;
      PosterStyles.colorButton(button, value);
      edit();
    });
  }

  function columnName(value) {
    return value.trim().toLowerCase().replace(/[\s_\-]/g, '');
  }

  function sheetOptions(select, value, fallback) {
    const choices=project.book.sheets.map((s,i)=>new Option(s.name,i));
    if(fallback) choices.unshift(new Option(fallback,-1));
    select.replaceChildren(...choices);
    select.value=String(value);
  }

  function coverSheet() {
    return project.book.sheets[project.route.sheet];
  }

  function showCoverOptions() {
    const settings=coverSheet().coverOptions;
    const limit=settings?.limit||0;
    $('cover-limit').value=limit||'';
    const entries=PosterRender.coverEntries(project,PosterRender.layout(project,page));
    const ranks=new Map();
    for(const {rank,avatar} of entries) ranks.set(rank,avatar||ranks.get(rank)===true);
    $('cover-summary').textContent=(limit?'截止第 '+limit+' 名':'自动分页')+' · 本页 '+entries.length+' 人'+
      (entries.length>12?'，人数较多，字号将缩小':'');
    const fragment=document.createDocumentFragment();
    for(const [rank,checked] of ranks) {
      const label=document.createElement('label');
      const input=document.createElement('input');
      input.type='checkbox';
      input.checked=checked;
      input.value=String(rank);
      input.onchange=()=>{
        const selected=new Set(settings?.avatars==='all'
          ? PosterRender.coverEntries(project,{start:0,pageSize:project.rows.length}).map(e=>e.rank)
          : Array.isArray(settings?.avatars)?settings.avatars:entries.filter(e=>e.avatar).map(e=>e.rank));
        if(input.checked) selected.add(rank);
        else selected.delete(rank);
        setAvatars([...selected]);
      };
      label.append(input,rank+' 名');
      fragment.append(label);
    }
    const container=$('cover-ranks');
    const scroll=container.scrollTop;
    container.replaceChildren(fragment);
    container.scrollTop=scroll;
  }

  function setAvatars(avatars) {
    const sheet=coverSheet();
    sheet.coverOptions={...sheet.coverOptions,avatars};
    showCoverOptions();
    edit();
  }
  function setCoverLimit(limit) {
    const sheet=coverSheet();
    sheet.coverOptions={...sheet.coverOptions,limit};
    navigate(project.route.override?page:0);
  }
  $('cover-limit').onchange=event=>{
    const input=event.target;
    const limit=Number(input.value);
    if(!Number.isSafeInteger(limit) || limit<0) {
      showCoverOptions();
      return;
    }
    setCoverLimit(limit);
  };
  Array.from($('cover-top').children).forEach((button,i)=>{
    button.onclick=()=>setCoverLimit([3,5,10,0][i]);
  });
  Array.from($('cover-quick').children).forEach((button,i)=>{
    button.onclick=()=>setAvatars(['leader',[1,2,3],'all',[]][i]);
  });
  $('cover-reset').onclick=()=>{
    delete coverSheet().coverOptions;
    navigate(project.route.override?page:0);
  };

  function showBindings() {
    const {book,template,route:r,rows}=project;
    const detail=template==='detail';
    $('sheet-shortcut').textContent='数据 · '+book.sheets[r.sheet].name;
    $('sheet-shortcut').title='设置模板和当前页的数据来源';
    $('blank-hint').hidden=template!=='blank';
    sheetOptions($('template-sheet'),book.templates[template]??-1,'默认 · '+book.sheets[book.defaultSheet].name);
    sheetOptions($('page-sheet'),r.override?.sheet??-1,'跟随模板');
    chooseIndex('jump-page',r.visible,r.position,i=>'第 '+(i+1)+' 页');
    $('start-field').hidden=!r.override || detail || !!r.rule?.from;
    if(r.override && !detail) chooseIndex('start-row',rows.length,r.override.start,i=>(i+1)+' · '+rows[i].name);
    const name=book.sheets[r.sheet].name;
    $('source-info').textContent=name+' · '+(r.indices.length?'第 '+(r.start+1)+'–'+(r.indices.at(-1)+1)+' 行':'本页没有匹配数据');
    if(template==='overview') {
      $('overview-info').textContent=r.indices.length
        ? '本页 '+r.indices.length+' 条 · 第 '+PosterSheets.rankOf(rows[r.start],r.start)+'–'+PosterSheets.rankOf(rows[r.indices.at(-1)],r.indices.at(-1))+' 名'
        : '没有符合条件的数据，请调整名次范围或工作表。';
    }
    if(template==='cover') {
      showCoverOptions();
      if(coverSheet().coverOptions?.limit) $('source-info').textContent=name+' · 按名次展示';
    }
    $('row-count').textContent=name+' · '+rows.length+' 行';
    $('notes-edit').hidden=!(detail || template==='ranking') || !book.sheets[r.sheet].noteHeaders?.length;
    $('metrics-edit').hidden=!detail;
    $('metrics-edit').disabled=!rows[r.start];
  }

  function navigate(next,message='') {
    editor.select(null);
    page=PosterSheets.activate(project,next);
    showSettings();
    showRows();
    edit(message);
  }
  function assign(scope,index,target=page,start=0) {
    navigate(PosterSheets.bind(project,scope,index,target,start));
  }
  $('reverse-order').onchange=event=>{
    project.book.reverse[project.template]=event.target.checked;
    navigate(project.route.override?page:0);
  };
  function showLocalMode() {
    const range=$('local-mode').value==='range';
    $('local-count').hidden=range;
    $('local-range').hidden=!range;
    $('local-help').textContent=range?'直接从本页工作表取指定名次，包含并列，不受默认条数限制。':
      project.route.override?'从本页指定的起始行取数。':'接续上一页，后面的自动页随条数调整。';
    $('local-error').textContent='';
  }
  $('local-mode').onchange=showLocalMode;
  $('local-apply').onclick=()=>{
    const range=$('local-mode').value==='range';
    const rule={};
    for(const field of range?['from','to']:['size']) {
      const input=$('local-'+field);
      const n=Number(input.value);
      if(!Number.isSafeInteger(n)||n<1||input.validity?.valid===false) {
        $('local-error').textContent='请填写正整数。';
        return;
      }
      rule[field]=n;
    }
    if(range && rule.to<rule.from) {
      $('local-error').textContent='截止名次不能小于起始名次。';
      return;
    }
    project.book.overviewPages[page]=rule;
    navigate(page,'已更新第 '+(project.route.position+1)+' 页');
  };
  $('local-reset').onclick=()=>{
    delete project.book.overviewPages[page];
    navigate(page);
  };
  $('local-next').onclick=()=>{
    if(project.route.position+1<project.route.visible) turnPage(1);
    else $('extra-page').click();
  };
  for(const field of ['size','from','to']) $('local-'+field).onkeydown=e=>{
    if(e.key==='Enter') $('local-apply').click();
  };
  $('overview-apply').onclick=()=>{
    const size=Number($('overview-size').value);
    const from=Number($('overview-from').value||1);
    const to=Number($('overview-to').value||0);
    if(['size','from','to'].some(k=>$('overview-'+k).validity?.valid===false) ||
       ![size,from,to].every(Number.isSafeInteger) || size<1 || from<1 || (to && to<from)) {
      $('overview-error').textContent='请填写正整数，截止名次不得小于起始名次。倒序请用上方开关。';
      return;
    }
    Object.assign(project.book.overview,{size,from,to});
    navigate(project.route.override?page:0);
  };
  $('overview-reset').onclick=()=>{
    Object.assign(project.book.overview,{size:96,from:1,to:0});
    navigate(project.route.override?page:0);
  };
  for(const field of ['size','from','to']) $('overview-'+field).onkeydown=event=>{
    if(event.key==='Enter') $('overview-apply').click();
  };
  $('overview-avatars').onchange=event=>{project.book.overview.avatars=event.target.checked;edit();};
  $('overview-columns').onchange=event=>{project.book.overview.columns=Number(event.target.value);edit();};
  for(const [id,field] of [['title','title'],['name','nameLabel'],['rank','rankLabel']]) {
    $('overview-'+id).addEventListener('input',e=>{project.book.overview[field]=e.target.value;edit();});
  }
  $('template-sheet').onchange=e=>{
    const index=Number(e.target.value);
    assign('template',index,0);
    if(project.route.override) edit('第 1 页单独指定了表，选择「跟随模板」可切回');
  };
  $('page-sheet').onchange=e=>assign('page',Number(e.target.value));
  $('jump-page').onchange=e=>navigate(project.route.slot(Number(e.target.value)));
  $('start-row').onchange=e=>assign('page',project.route.sheet,page,Number(e.target.value));
  $('append-page').onclick=$('extra-page').onclick=()=>{
    const {sheet,count,removalKey}=project.route;
    const list=project.book.removed[removalKey];
    if(list) project.book.removed[removalKey]=list.filter(i=>i!==count);
    assign('page',sheet,count);
    edit('已追加一页，可在「数据来源」更换工作表或起始行');
  };
  $('remove-page').onclick=()=>{
    if(project.route.visible<=1) return;
    navigate(PosterSheets.changePage(project,false),'已删除本页，工作表数据保留');
  };
  $('restore-page').onclick=()=>navigate(PosterSheets.changePage(project,true),'已恢复页面');
  $('sheet-shortcut').onclick=()=>{
    editor.select(null);
    $('template-sheet').focus();
  };
  $('import-here').onclick=()=>$('import').click();

  $('notes-edit').onclick=()=>{
    const sheet=project.book.sheets[project.route.sheet];
    const order=[...sheet.noteOrder];
    const hidden=new Set(sheet.hiddenHeaders);
    const sample=sheet.rows[project.route.start]?.noteCells || [];
    $('notes-title').textContent='备注列 · '+sheet.name;
    noteChooser('change-notes',sheet.noteHeaders,order,i=>sample[i],hidden);
    $('apply-notes').onclick=()=>{
      sheet.noteOrder=order;
      sheet.hiddenHeaders=[...hidden];
      for(const row of sheet.rows) {
        if(!row.noteCells) continue;
        row.note=order.length?noteText(sheet.noteHeaders,order,i=>row.noteCells[i],hidden):row.originalNote;
      }
      $('notes-dialog').close();
      showRows();
      edit('已更新本表备注');
    };
    $('notes-dialog').showModal();
  };

  function metricCell(label='',value='') {
    const grid=$('metric-grid');

    const line=document.createElement('div');
    for(const [placeholder,text] of [['项目 / 卷名',label],['数值',value]]) {
      const input=document.createElement('input');
      input.placeholder=placeholder;
      input.value=text;
      line.append(input);
    }
    const remove=document.createElement('button');
    remove.type='button';
    remove.textContent='删除';
    remove.onclick=()=>{line.remove();$('metric-add').disabled=false;};
    line.append(remove);
    grid.append(line);

  }
  function fillGrid(pairs) {
    $('metric-grid').replaceChildren();
    $('metric-add').disabled=false;
    $('metric-error').textContent='';
    pairs.forEach(pair=>metricCell(...pair));
    if(!pairs.length) metricCell();
  }
  function editMetrics() {
    const row=project.rows[project.detail];
    if(!row) return;
    $('metrics-title').textContent='详情表格 · '+row.name;
    sheetOptions($('metric-source'),project.route.sheet);
    fillGrid(PosterRender.metricPairs(row.metrics));
    $('metrics-dialog').showModal();
  }
  $('selected-metrics').onclick=$('metrics-edit').onclick=editMetrics;
  $('metric-add').onclick=()=>metricCell();
  $('fill-metrics').onclick=()=>{
    const source=project.book.sheets[Number($('metric-source').value)];
    fillGrid(source.rows.map(row=>[row.name,row.value]));
  };
  $('metric-grid').onpaste=event=>{
    const text=event.clipboardData.getData('text/plain');
    if(!text.includes('\t')) return;
    event.preventDefault();
    try {
      const pairs=ChartCore.parseCSV(text,'\t');
      if(pairs.some(p=>p.length!==2)) throw Error('请粘贴两列。');
      fillGrid(pairs);
    } catch(error) {$('metric-error').textContent=error.message;}
  };
  $('metric-save').onclick=()=>{
    const pairs=[];
    for(const line of $('metric-grid').children) {
      const [label,value]=Array.from(line.querySelectorAll('input'),input=>input.value.trim());
      if(!label&&!value) continue;
      if(!label || /[:：|｜]/.test(label) || /[|｜]/.test(value)) {
        $('metric-error').textContent='请填写项目名，项目名不能含冒号，内容不能含竖线。';
        return;
      }
      pairs.push(label+':'+value);
    }
    const text=pairs.join('\n');
    project.rows[project.detail].metrics=text;
    $('metrics-dialog').close();
    edit('已更新详情表格');
  };

  function noteText(headers, order, get, hidden) {
    const lines=[];
    for(const i of order) {
      const value=String(get(i)??'').replace(/[\r\n]+/g,' ').trim();
      if(!value) continue;
      const label=headers[i].replace(/[\r\n]+/g,' ').trim().replace(/[:：]+$/,'');
      lines.push(hidden.has(i) ? value : label+'：'+value);
    }
    return lines.join('\n');
  }

  function noteChooser(prefix,headers,order,get,hidden,single) {
    const boxes=[];
    function preview() {
      if(single) single.disabled=order.length>0;
      const output=$(prefix+'-preview');
      output.textContent=order.length ? noteText(headers,order,get,hidden)||'本行所选列均为空'
        : single ? '勾选后预览第一行备注' : '将恢复导入时的单列备注';
      boxes.forEach((box,i)=>{
        const n=order.indexOf(i);
        box.input.checked=n>=0;
        box.toggle.hidden=n<0;
        box.show.checked=!hidden.has(i);
        box.badge.textContent=n>=0?String(n+1):'';
      });
    }
    $(prefix+'-columns').replaceChildren(...headers.map((header,i)=>{
      const label=document.createElement('label');
      const input=document.createElement('input');
      const badge=document.createElement('b');
      const line=document.createElement('div');
      const toggle=document.createElement('label');
      const show=document.createElement('input');
      show.type='checkbox';
      show.setAttribute('aria-label',header+' · 显示列头');
      show.onchange=()=>{
        if(show.checked) hidden.delete(i);
        else hidden.add(i);
        preview();
      };
      toggle.append(show,'显示列头');
      boxes.push({input,badge,toggle,show});
      input.type='checkbox';
      input.onchange=()=>{
        if(input.checked) order.push(i);
        else order.splice(order.indexOf(i),1);
        preview();
      };
      label.append(input,header,badge);
      line.append(label,toggle);
      return line;
    }));
    $(prefix+'-clear').onclick=()=>{order.length=0;preview();};
    preview();
  }

  function prepareSheet({name,matrix}) {
    const data=PosterSheets.normalize(matrix);
    const headers=data.headers.map(columnName);
    const map={};
    for(const [field,,aliases] of fields) map[field]=headers.findIndex(h=>aliases.includes(h));
    if(map.name<0) map.name=0;
    if(map.value<0 && headers.length===2 && map.rank<0 && map.note<0 && map.image<0 && map.metrics<0) map.value=1-map.name;
    const cols=new Set();
    headers.forEach((h,i)=>{
      if(!Object.values(map).includes(i) && /卷|巻|^vol\.?\d|^第?\d+期/.test(h)) cols.add(i);
    });
    return {...data,map,cols,name,include:true,notes:[],hidden:new Set(),retain:false};
  }

  function refreshPrimary() {
    const primary=$('primary-sheet'), previous=primary.value;
    primary.replaceChildren(...imported.flatMap((s,i)=>s.include?[new Option(s.name,i)]:[]));
    if(previous && imported[previous]?.include) primary.value=previous;
    $('mapping-confirm').disabled=!primary.options.length;
  }
  function showMapping() {
    const s=imported[Number($('sheet-list').value)];
    $('include-sheet').checked=s.include;
    $('include-sheet').onchange=e=>{s.include=e.target.checked;refreshPrimary();};
    $('mapping-count').textContent=s.rows.length+' 行 · '+s.headers.length+' 列';
    let single;
    $('mapping-fields').replaceChildren(...fields.map(([field,title])=>{
      const label=document.createElement('label'), select=document.createElement('select');
      if(field==='note') single=select;
      label.textContent=title;
      select.add(new Option('不导入',-1));
      s.headers.forEach((h,i)=>select.add(new Option((s.indices[i]+1)+' · '+h,i)));
      select.value=String(s.map[field]);
      select.onchange=()=>{s.map[field]=Number(select.value);};
      label.append(select);
      return label;
    }));
    $('metric-cols').replaceChildren(...s.headers.map((h,i)=>{
      const label=document.createElement('label'), input=document.createElement('input');
      input.type='checkbox';
      input.checked=s.cols.has(i);
      input.onchange=()=>input.checked?s.cols.add(i):s.cols.delete(i);
      label.append(input,h);
      return label;
    }));
    $('more-columns').open=!!s.cols.size;
    $('retain-columns').checked=s.retain;
    $('retain-columns').onchange=e=>{s.retain=e.target.checked;};
    noteChooser('notes',s.headers,s.notes,i=>s.rows[0][s.indices[i]],s.hidden,single);
  }
  function offerMapping({list,skipped=[]}) {
    imported=list.map(prepareSheet);
    $('mapping-error').textContent='';
    $('skipped').textContent=skipped.length?'已跳过 '+skipped.join('、'):'';
    $('sheet-list').replaceChildren(...imported.map((s,i)=>new Option(s.name,i)));
    $('sheet-list').onchange=showMapping;
    $('scope').value=project.route.override?'page':project.book.templates[project.template]!=null?'template':'default';
    $('primary-sheet').replaceChildren();
    refreshPrimary();
    showMapping();
    $('mapping-dialog').showModal();
  }

  function mappedRows(s) {
    if(s.map.name<0) throw Error(s.name+' 请选择名称列。');
    const kept=s.retain?s.headers.map((_,i)=>i):[...s.notes].sort((a,b)=>a-b);
    s.noteHeaders=kept.map(i=>s.headers[i]);
    s.noteOrder=s.notes.map(i=>kept.indexOf(i));
    s.hiddenHeaders=kept.flatMap((i,j)=>s.hidden.has(i)?[j]:[]);
    const metrics=Array.from(s.cols).sort((a,b)=>a-b);
    const rows=s.rows.map(values=>{
      const get=i=>String(values[s.indices[i]]??'');
      const row=blankRow();
      for(const [field,i] of Object.entries(s.map)) if(i>=0) row[field]=get(i);
      if(kept.length) {
        row.originalNote=row.note;
        row.noteCells=kept.map(get);
        if(s.notes.length) row.note=noteText(s.headers,s.notes,get,s.hidden);
      }
      const pairs=PosterRender.metricPairs(row.metrics);
      for(const i of metrics) {
        const label=s.headers[i].replace(/[:：|｜\n]/g,' ');
        pairs.push([label,get(i).replace(/[|｜\n]/g,' ')||'—']);
      }
      row.metrics=pairs.map(p=>p.join(':')).join('\n');
      row.image=imageSource(row.image,false);
      return row;
    });
    return cleanRows(rows);
  }

  function excel() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!excelLoading) {
      excelLoading = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '../charts/vendor/xlsx.full.min.js';
        script.onload = () => window.XLSX ? resolve(window.XLSX) : reject(Error('Excel 组件加载失败，可另存为 CSV 后导入。'));
        script.onerror = () => {
          script.remove();
          reject(Error('Excel 组件加载失败，可另存为 CSV 后导入。'));
        };
        document.head.append(script);
      }).catch(error => {
        excelLoading = null;
        throw error;
      });
    }
    return excelLoading;
  }

  async function importFile(file) {
    if (/\.xlsx?$/i.test(file.name)) {
      const XLSX = await excel();
      return PosterSheets.worksheets(XLSX,await file.arrayBuffer());
    }
    return {list:[{name:file.name,matrix:ChartCore.parseCSV(await file.text())}]};
  }

  document.querySelectorAll('[data-field]').forEach(input => input.addEventListener('input', () => {
    const field = input.dataset.field;
    project[field] = input.value;
    if(field==='ratio') return navigate(page);
    if (field === 'fontPreset') {
      project.titleFace = project.bodyFace = project.numberFace = '';
      showSettings();
    }
    edit();
  }));
  $('templates').addEventListener('click', event => {
    const button = event.target.closest('[data-template]');
    if (!button) return;
    editor.select(null);
    project.template = button.dataset.template;
    navigate(project.book.positions[project.template]||0);
  });
  document.querySelectorAll('[data-palette]').forEach(button => button.addEventListener('click', () => {
    Object.assign(project, palettes[button.dataset.palette]);
    showSettings();
    edit();
  }));
  $('detail-row').onchange=event=>{
    const i=Number(event.target.value);
    const target=project.route.reverse?project.rows.length-1-i:i;
    if(project.route.override || project.book.pages['detail:'+target]) assign('page',project.route.sheet,page,i);
    else navigate(target);
  };
  $('cover-edit').onclick = () => editCover();
  $('clear-cover').onclick = () => {
    Object.assign(project, {cover:'', coverOriginal:'', coverCrop:null, coverColor:''});
    showSettings();
    edit();
  };
  function turnPage(delta) {
    const {position,slot,visible}=project.route;
    const target=position+delta;
    if(target>=0 && target<visible) navigate(slot(target));
  }
  $('previous').addEventListener('click', () => turnPage(-1));
  $('next').addEventListener('click', () => turnPage(1));

  $('rows').addEventListener('input', event => {
    const {row, rowField} = event.target.dataset;
    if (!rowField) return;
    project.rows[row][rowField] = event.target.value;
    if(rowField==='rank' && project.template==='overview') page=PosterSheets.activate(project,page);
    if (rowField === 'rank' || rowField === 'name') {showDetailRows(); showBindings();}
    edit();
  });
  $('rows').addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const index = Number(button.dataset.index);
    switch (button.dataset.action) {
      case 'up': moveRow(index, index - 1); break;
      case 'down': moveRow(index, index + 1); break;
      case 'edit': openRow(index); break;
      case 'delete':
        project.rows.splice(index, 1);
        page=PosterSheets.activate(project,page);
        showRows(index);
        ($('rows').querySelector('[data-index="' + Math.min(index, project.rows.length - 1) + '"][data-action="delete"]') || $('add')).focus({preventScroll:true});
        edit();
        break;
    }
  });
  $('add').addEventListener('click', () => {
    project.rows.push(blankRow());
    const {override,sheet,size}=project.route;
    const last=project.rows.length-1;
    const target=project.route.reverse?0:Math.floor(last/size);
    if(project.template==='overview' || (project.template==='cover' && coverSheet().coverOptions?.limit)) navigate(page);
    else if(override) assign('page',sheet,page,target*size);
    else if(!project.book.pages[project.template+':'+target]) navigate(target);
    else navigate(page,'已添加行，目标页使用了单独的数据表');
    showRows(last);
    $('rows').querySelector('[data-row="' + (project.rows.length - 1) + '"][data-row-field="name"]').focus();
    edit();
  });
  $('sort').addEventListener('click', () => {
    const scores = project.rows.map(row => ({row, value:ChartCore.num(row.value)}));
    scores.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
    let rank = 0;
    project.rows = scores.map(({row, value}, index) => {
      if (index === 0 || value !== scores[index - 1].value) rank = index + 1;
      row.rank = value === null ? '' : String(rank);
      return row;
    });
    navigate(page,'已按数值排序，相同数值并列');
  });
  $('clear').addEventListener('click', () => {
    if (confirm('清空当前数据表？')) replaceRows([], '已清空数据表');
  });
  $('example').addEventListener('click', () => {
    if (!confirm('用示例替换当前海报和所有工作表？')) return;
    project = PosterSheets.attach(example());
    page = 0;
    editor.resetHistory();
    showSettings();
    showRows();
    edit('已载入示例');
  });

  $('paste-open').addEventListener('click', () => {
    $('paste-error').textContent = '';
    $('paste-dialog').showModal();
  });
  $('paste-next').addEventListener('click', () => {
    try {
      offerMapping({list:[{name:'粘贴数据',matrix:ChartCore.parseCSV($('paste-text').value)}]});
      $('paste-dialog').close();
    } catch (error) {
      $('paste-error').textContent = error.message;
    }
  });
  $('mapping-confirm').addEventListener('click', () => {
    try {
      const names=new Set(project.book.sheets.map(s=>s.name));
      const selected=imported[Number($('primary-sheet').value)];
      const included=imported.filter(s=>s.include);
      const additions=included.map(s=>{
        const base=s.name.slice(0,130);
        let name=base, i=2;
        while(names.has(name)) name=base+' ('+(i++)+')';
        names.add(name);
        const rows=mappedRows(s);
        return {name,rows,noteHeaders:s.noteHeaders,noteOrder:s.noteOrder,hiddenHeaders:s.hiddenHeaders};
      });
      const sheet=project.book.sheets.length+included.indexOf(selected);
      const scope=$('scope').value;
      project.book.sheets.push(...additions);
      $('mapping-dialog').close();
      $('paste-text').value='';
      imported=null;
      const next=PosterSheets.bind(project,scope,sheet,scope==='page'?page:0);
      navigate(next,'已加入 '+additions.length+' 张表 · '+project.book.sheets[project.route.sheet].name);
    } catch(error) {
      $('mapping-error').textContent=error.message;
    }
  });
  $('import').addEventListener('click', () => $('table-file').click());
  $('table-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    const button = $('import');
    button.disabled = true;
    try {
      offerMapping(await importFile(file));
    } catch (error) {
      message = '导入失败 · ' + error.message;
      updateStatus();
    } finally {
      event.target.value = '';
      button.disabled = false;
    }
  });

  $('open-project').addEventListener('click', () => $('project-file').click());
  $('project-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const next = readProject(JSON.parse(await file.text()));
      if (!confirm('用导入的文件替换当前项目？')) return;
      project = next;
      page = project.route.page;
      editor.resetHistory();
      showSettings();
      showRows();
      edit('已打开项目');
    } catch (error) {
      message = '打开失败 · ' + (error instanceof SyntaxError ? '文件不是有效的 JSON' : error.message);
      updateStatus();
    } finally {
      event.target.value = '';
    }
  });
  $('save-project').addEventListener('click', () => {
    download(new Blob([JSON.stringify(project)], {type:'application/json'}), filename() + '.json');
  });
  $('export').addEventListener('click', async () => {
    if (exportBusy) return;
    draw();
    if ($('export').disabled) return;
    const theme = {template:project.template, detailBackground:project.detailBackground, background:project.background, foreground:project.foreground, accent:project.accent};
    const view = PosterRender.layout(project, page);
    const scene = PosterRender.scene(project, view);
    const images = new Map([...pictures].filter(([, record]) => record.state === 'loaded').map(([source, record]) => [source, record.image]));
    const name = filename() + (project.route.visible > 1 ? '-' + (project.route.position + 1) : '') + '.png';
    exportBusy = true;
    updateStatus();
    clearTimeout(fontTimer);
    try {
      let timer;
      const complete = await Promise.race([
        loadFonts(scene),
        new Promise(resolve => {timer = setTimeout(() => resolve(false), 6500);})
      ]);
      clearTimeout(timer);
      const output = document.createElement('canvas');
      PosterRender.paint(output, theme, view, scene, source => images.get(source));
      const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png'));
      if (blob) {
        download(blob, name);
        if (!complete) message = '已使用当前可用字体导出';
      } else message = '无法生成 PNG，请重试';
    } catch {
      message = '无法生成 PNG，请重试';
    } finally {
      exportBusy = false;
      updateStatus();
    }
  });

  // Render the template gallery independently of the user's draft.
  const demo = example();
  const photos = posterPortraits.map(source => {
    const image = new Image();
    image.src = source;
    return image;
  });
  function gallery() {
    for (const button of $('templates').children) {
      const small = button.querySelector('canvas');
      const full = document.createElement('canvas');
      demo.template = button.dataset.template;
      if (demo.template==='blank') continue;
      const sample=demo.template==='overview'?{...demo,rows:Array.from({length:48},(_,i)=>({
        ...demo.rows[i%demo.rows.length],rank:String(i+1),value:String(190-i*3)
      }))}:demo;
      PosterRender.draw(full,sample,0,src => photos[posterPortraits.indexOf(src)]);
      small.getContext('2d').drawImage(full,0,0,small.width,small.height);
    }
  }
  Promise.allSettled(photos.map(img => img.decode())).then(gallery);

  const stage = $('stage');
  document.addEventListener('dragover',event=>{
    if (!event.dataTransfer.types.includes('Files') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    stage.classList.toggle('over',stage.contains(event.target));
  });
  stage.addEventListener('dragleave',event=>{
    if (!stage.contains(event.relatedTarget)) stage.classList.remove('over');
  });
  document.addEventListener('drop',event=>{
    stage.classList.remove('over');
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    const file = [...event.dataTransfer.files].find(f=>f.type.startsWith('image/'));
    if (!file) return;
    const row = event.target.closest('#rows tr');
    if (row) openRow(Number(row.dataset.index));
    else editor.placeImage(stage.contains(event.target)?event:null);
    PosterCrop.begin(file);
  });
  document.addEventListener('paste',event=>{
    if (document.querySelector('dialog[open]')) return;
    const file = [...event.clipboardData.files].find(f=>f.type.startsWith('image/'));
    if (!file) return;
    event.preventDefault();
    editor.placeImage(null,true);
    PosterCrop.begin(file);
  });
  $('edit-data').onclick=()=>$('data-title').scrollIntoView({behavior:'smooth'});
  $('to-stage').onclick=()=>window.scrollTo({top:0,behavior:'smooth'});
  showSettings();
  showRows();
  draw();
})();

