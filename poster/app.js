(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const key = 'jietiddd:poster-studio:v1';
  const maxRows = 300;
  const palettes = {
    night: {background:'#262021', foreground:'#fff2df', accent:'#ff8969'},
    paper: {background:'#f8efe0', foreground:'#292321', accent:'#a93a27'},
    ocean: {background:'#121e33', foreground:'#edf6ff', accent:'#75dfdc'},
    mono: {background:'#202020', foreground:'#ffffff', accent:'#ffffff'},
    print: {background:'#34323b', foreground:'#fffaf0', accent:'#ff8f8b'}
  };
  const fields = [
    ['rank', '名次', ['名次', '排名', '序号', 'rank', 'no']],
    ['name', '名称', ['名称', '姓名', '角色', '项目', '标签', 'name', 'title', 'label']],
    ['value', '数值', ['数值', '得分', '分数', '积分', '票数', 'points', 'score', 'value']],
    ['note', '备注', ['备注', '说明', '描述', '介绍', 'note', 'description']],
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
      detail:0, fontPreset:'auto', titleFace:'', bodyFace:'', numberFace:'', designs:{}, ...palettes.mono,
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
    if (!value || value.version !== 1 || !Array.isArray(value.rows) ||
        value.rows.length > maxRows || value.rows.some(row => !row || Array.isArray(row) || typeof row !== 'object')) {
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
    if (['ranking', 'detail', 'cover', 'bars', 'blank'].includes(value.template)) state.template = value.template;
    if (['wide', 'square', 'portrait'].includes(value.ratio)) state.ratio = value.ratio;
    if (Object.hasOwn(PosterStyles.presets, value.fontPreset)) state.fontPreset = value.fontPreset;
    for (const field of ['titleFace', 'bodyFace', 'numberFace']) {
      if (Object.hasOwn(PosterStyles.faces, value[field])) state[field] = value[field];
    }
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
        value:String(row.value ?? '').slice(0, 50), note:String(row.note ?? '').slice(0, 600),
        image:imageSource(row.image), metrics:String(row.metrics ?? '').slice(0, 3000),
        photoColor:PosterStyles.hex(row.photoColor), original:imageSource(row.original, false), crop:PosterEditor.cleanCrop(row.crop)
      };
    });
    return state;
  }

  let project = example();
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
    if (saved) { project = readProject(JSON.parse(saved)); storageStatus='已恢复本地草稿'; }
  } catch {
    storageStatus = '无法读取本地草稿';
  }

  function saveDraft() {
    clearTimeout(saveTimer);
    try {
      localStorage.setItem(key, JSON.stringify(project));
      storageStatus = '草稿已保存在此浏览器';
    } catch {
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
    $('pages').hidden = view.pageCount < 2;
    $('page-number').textContent = (page + 1) + ' / ' + view.pageCount;
    $('previous').disabled = page === 0;
    $('next').disabled = page >= view.pageCount - 1;
    $('export').firstChild.textContent = view.pageCount > 1 ? '下载本页 PNG ' : '下载 PNG ';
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
    $('captions').hidden = ['ranking','detail','blank'].includes(project.template);
    $('detail-picker').hidden = project.template !== 'detail';
    $('cover-picker').hidden = project.template !== 'cover';
    $('clear-cover').disabled = !project.cover && !project.coverColor;
    for (const button of document.querySelectorAll('[data-theme-color]')) {
      PosterStyles.colorButton(button, project[button.dataset.themeColor]);
    }
    showDetailRows();
  }

  function showDetailRows() {
    const picker = $('detail-row');
    picker.replaceChildren(...project.rows.map((row, index) => new Option(row.rank ? row.rank + ' · ' + row.name : (row.name || '第 ' + (index + 1) + ' 行'), index)));
    picker.disabled = !project.rows.length;
    picker.value = String(project.detail);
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

  function showRows() {
    const fragment = document.createDocumentFragment();
    project.rows.forEach((row, index) => {
      const tr = document.createElement('tr');
      for (const [field, label, limit] of [['rank', '名次', 32], ['name', '名称', 160], ['value', '数值', 50], ['note', '备注', 600]]) {
        const td = tr.insertCell();
        const input = document.createElement(field === 'note' ? 'textarea' : 'input');
        if (field === 'note') input.rows = 1;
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
    });
    $('rows').replaceChildren(fragment);
    $('row-count').textContent = project.rows.length + ' 行';
    $('add').disabled = project.rows.length >= maxRows;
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
    project.detail = 0;
    page = 0;
    showRows();
    edit(text);
  }

  function moveRow(index, next) {
    const selected = project.rows[project.detail];
    const [row] = project.rows.splice(index, 1);
    project.rows.splice(next, 0, row);
    project.detail = project.rows.indexOf(selected);
    showRows();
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
        showRows();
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
    if (['title','subtitle','footer'].includes(node.id)) {
      return document.querySelector('[data-field="' + node.id + '"]');
    }
    const match = /^(row-[a-f0-9]{32})-(rank|name|value|note)$/.exec(node.id);
    if (!match) return;
    const index = project.rows.findIndex(row => row.id === match[1]);
    return $('rows').querySelector('[data-row="' + index + '"][data-row-field="' + match[2] + '"]');
  }

  const editor = PosterEditor.create({
    project:() => project, draw:requestDraw, change:edit, editImage:editCanvasImage, fieldFor:editCanvasText,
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

  function offerMapping(matrix) {
    const data = ChartCore.normalize(matrix);
    if (!data.rows.length) throw Error('请在表头下添加至少一行数据。');
    if (data.rows.length > maxRows) throw Error('每个项目最多导入 ' + maxRows + ' 行。');
    imported = data;
    $('mapping-count').textContent = data.rows.length + ' 行 · ' + data.headers.length + ' 列';
    $('mapping-error').textContent = '';
    const headers = imported.headers.map(columnName);
    $('mapping-fields').replaceChildren(...fields.map(([field, title, aliases]) => {
      const label = document.createElement('label');
      label.textContent = title;
      const select = document.createElement('select');
      select.dataset.map = field;
      select.add(new Option('不导入', '-1'));
      imported.headers.forEach((header, index) => select.add(new Option((index + 1) + ' · ' + header, index)));
      const matched = headers.findIndex(header => aliases.includes(header));
      select.value = String(matched < 0 && field === 'name' ? 0 : matched);
      label.append(select);
      return label;
    }));
    $('mapping-dialog').showModal();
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
    if (file.size > 12 * 1024 * 1024) throw Error('请选择 12 MB 以内的表格。');
    if (/\.xlsx?$/i.test(file.name)) {
      const XLSX = await excel();
      const workbook = XLSX.read(await file.arrayBuffer(), {type:'array', sheets:0});
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet?.['!ref']) throw Error('Excel 的第一个工作表没有数据。');
      const range = XLSX.utils.decode_range(sheet['!ref']);
      if (range.e.r - range.s.r > maxRows || range.e.c - range.s.c >= 30) throw Error('Excel 最多支持 ' + maxRows + ' 行数据和 30 列。');
      return XLSX.utils.sheet_to_json(sheet, {header:1, raw:false, defval:'', blankrows:false});
    }
    return ChartCore.parseCSV(await file.text());
  }

  document.querySelectorAll('[data-field]').forEach(input => input.addEventListener('input', () => {
    const field = input.dataset.field;
    project[field] = input.value;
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
    page = 0;
    showSettings();
    edit();
  });
  document.querySelectorAll('[data-palette]').forEach(button => button.addEventListener('click', () => {
    Object.assign(project, palettes[button.dataset.palette]);
    showSettings();
    edit();
  }));
  $('detail-row').addEventListener('change', event => {
    project.detail = Number(event.target.value);
    edit();
  });
  $('cover-edit').onclick = () => editCover();
  $('clear-cover').onclick = () => {
    Object.assign(project, {cover:'', coverOriginal:'', coverCrop:null, coverColor:''});
    showSettings();
    edit();
  };
  $('previous').addEventListener('click', () => {page--; requestDraw();});
  $('next').addEventListener('click', () => {page++; requestDraw();});

  $('rows').addEventListener('input', event => {
    const {row, rowField} = event.target.dataset;
    if (!rowField) return;
    project.rows[row][rowField] = event.target.value;
    if (rowField === 'rank' || rowField === 'name') showDetailRows();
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
        if (index < project.detail) project.detail--;
        project.detail = Math.max(0, Math.min(project.detail, project.rows.length - 1));
        showRows();
        ($('rows').querySelector('[data-index="' + Math.min(index, project.rows.length - 1) + '"][data-action="delete"]') || $('add')).focus({preventScroll:true});
        edit();
        break;
    }
  });
  $('add').addEventListener('click', () => {
    project.rows.push(blankRow());
    const view = PosterRender.layout(project,page);
    page = view.pageCount-1;
    if (project.template==='detail') project.detail = project.rows.length-1;
    showRows();
    $('rows').querySelector('[data-row="' + (project.rows.length - 1) + '"][data-row-field="name"]').focus();
    edit();
  });
  $('sort').addEventListener('click', () => {
    const selected = project.rows[project.detail];
    const scores = project.rows.map(row => ({row, value:ChartCore.num(row.value)}));
    scores.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
    let rank = 0;
    project.rows = scores.map(({row, value}, index) => {
      if (index === 0 || value !== scores[index - 1].value) rank = index + 1;
      row.rank = value === null ? '' : String(rank);
      return row;
    });
    project.detail = project.rows.indexOf(selected);
    page = 0;
    showRows();
    edit('已按数值排序，相同数值并列');
  });
  $('clear').addEventListener('click', () => {
    if (confirm('清空当前数据表？')) replaceRows([], '已清空数据表');
  });
  $('example').addEventListener('click', () => {
    if (project.rows.length && !confirm('用示例替换当前海报和数据？')) return;
    project = example();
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
      offerMapping(ChartCore.parseCSV($('paste-text').value));
      $('paste-dialog').close();
    } catch (error) {
      $('paste-error').textContent = error.message;
    }
  });
  $('mapping-confirm').addEventListener('click', () => {
    const mappings = Array.from(document.querySelectorAll('[data-map]'), select => [select.dataset.map, Number(select.value)]);
    if (mappings.find(([field]) => field === 'name')[1] < 0) {
      $('mapping-error').textContent = '请选择名称列。';
      return;
    }
    const rows = imported.rows.map(values => {
      const row = blankRow();
      for (const [field, column] of mappings) {
        if (column >= 0) row[field] = values[column];
      }
      row.image = imageSource(row.image, false);
      return row;
    });
    $('mapping-dialog').close();
    $('paste-text').value = '';
    replaceRows(readProject({...project, rows}).rows, '已导入 ' + rows.length + ' 行');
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
      if (file.size > 50 * 1024 * 1024) throw Error('项目文件须在 50 MB 以内。');
      const next = readProject(JSON.parse(await file.text()));
      if (!confirm('用导入的文件替换当前项目？')) return;
      project = next;
      page = 0;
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
    const theme = {background:project.background, foreground:project.foreground, accent:project.accent};
    const view = PosterRender.layout(project, page);
    const scene = PosterRender.scene(project, view);
    const images = new Map([...pictures].filter(([, record]) => record.state === 'loaded').map(([source, record]) => [source, record.image]));
    const name = filename() + (view.pageCount > 1 ? '-' + (page + 1) : '') + '.png';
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
      PosterRender.draw(full,demo,0,src => photos[posterPortraits.indexOf(src)]);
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

