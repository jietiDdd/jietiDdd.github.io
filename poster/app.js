(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const key = 'jietiddd:poster-studio:v1';
  const maxRows = 300;
  const palettes = {
    night: {background:'#262021', foreground:'#fff2df', accent:'#ff8969'},
    paper: {background:'#f8efe0', foreground:'#292321', accent:'#a93a27'},
    ocean: {background:'#121e33', foreground:'#edf6ff', accent:'#75dfdc'}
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
    return {rank:'', name:'', value:'', note:'', image:'', metrics:''};
  }

  function example() {
    return {
      version: 1, template:'ranking', ratio:'wide', title:'深空观测榜',
      subtitle:'观测日志 / 五座星云的亮度评分', footer:'深空观测日志 · 示例数据',
      unit:' 分', cover:'sample', detail:0, ...palettes.night,
      rows: [
        ['1', '猎户座星云', '98', '恒星形成区'],
        ['2', '礁湖星云', '91', '发射星云'],
        ['3', '北美洲星云', '86', '发射星云'],
        ['4', '环状星云', '74', '行星状星云'],
        ['5', '蟹状星云', '69', '超新星遗迹']
      ].map(([rank, name, value, note]) => ({
        rank, name, value, note, image:'sample', metrics:'夏季:23\n秋季:31\n冬季:36\n春季:20'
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
    if (['ranking', 'detail', 'cover', 'bars'].includes(value.template)) state.template = value.template;
    if (['wide', 'square', 'portrait'].includes(value.ratio)) state.ratio = value.ratio;
    state.cover = imageSource(value.cover);
    state.detail = Number.isInteger(value.detail) ? Math.max(0, Math.min(value.detail, value.rows.length - 1)) : 0;
    state.rows = value.rows.map(row => ({
      rank:String(row.rank ?? '').slice(0, 32), name:String(row.name ?? '').slice(0, 160),
      value:String(row.value ?? '').slice(0, 50), note:String(row.note ?? '').slice(0, 600),
      image:imageSource(row.image), metrics:String(row.metrics ?? '').slice(0, 3000)
    }));
    return state;
  }

  let project = example();
  let storageStatus = '草稿会保存在此浏览器';
  let message = '';
  let page = 0;
  let pendingFrame = 0;
  let saveTimer;
  let imported;
  let editingRow = -1;
  let excelLoading;
  let visibleImages = new Set();
  const pictures = new Map();

  try {
    const saved = localStorage.getItem(key);
    if (saved) project = readProject(JSON.parse(saved));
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
    $('export').disabled = pending;
  }

  function draw() {
    visibleImages = new Set();
    const canvas = $('poster');
    const view = PosterRender.draw(canvas, project, page, loadImage);
    page = view.page;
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
    $('detail-picker').hidden = project.template !== 'detail';
    $('cover-picker').hidden = project.template !== 'cover';
    $('clear-cover').disabled = !project.cover;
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
      image.append(rowButton(row.image ? '已配图' : '添加', 'edit', index, '编辑配图和明细'));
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

  async function localImage(file) {
    if (!file || !file.type.startsWith('image/') || file.size > 18 * 1024 * 1024) {
      throw Error('请选择 18 MB 以内的图片。');
    }
    const objectURL = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = objectURL;
      await image.decode();
      const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/webp', .82);
    } catch {
      throw Error('无法读取图片，请尝试 PNG、JPG 或 WebP 格式。');
    } finally {
      URL.revokeObjectURL(objectURL);
    }
  }

  function openRow(index) {
    editingRow = index;
    const row = project.rows[index];
    $('row-dialog-title').textContent = '第 ' + (index + 1) + ' 行 · 配图和明细';
    $('row-url').value = row.image.startsWith('https:') ? row.image : '';
    $('row-file').value = '';
    $('row-clear').checked = false;
    $('row-metrics').value = row.metrics;
    $('row-error').textContent = '';
    $('row-dialog').showModal();
  }

  $('row-save').addEventListener('click', async () => {
    const index = editingRow;
    const row = project.rows[index];
    const button = $('row-save');
    const file = $('row-file').files[0];
    const input = $('row-url').value.trim();
    const metrics = $('row-metrics').value.slice(0, 3000);
    const clear = $('row-clear').checked;
    button.disabled = true;
    try {
      let image = row.image.startsWith('https:') ? '' : row.image;
      if (clear) image = '';
      else if (file) image = await localImage(file);
      else if (input) {
        image = imageSource(input, false);
        if (!image) throw Error('请输入有效的 HTTPS 图片网址。');
      }
      if (!$('row-dialog').open || project.rows[index] !== row) return;
      Object.assign(row, {image, metrics});
      $('row-dialog').close();
      showRows();
      $('rows').querySelector('[data-index="' + index + '"][data-action="edit"]').focus({preventScroll:true});
      edit();
    } catch (error) {
      $('row-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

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
    project[input.dataset.field] = input.value;
    edit();
  }));
  $('templates').addEventListener('click', event => {
    const button = event.target.closest('[data-template]');
    if (!button) return;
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
  $('cover-file').addEventListener('change', async event => {
    const input = event.target;
    if (!input.files[0]) return;
    const current = project;
    input.disabled = $('clear-cover').disabled = true;
    try {
      const source = await localImage(input.files[0]);
      if (project === current) {
        project.cover = source;
        edit();
      }
    } catch (error) {
      message = error.message;
      updateStatus();
    } finally {
      input.value = '';
      input.disabled = false;
      $('clear-cover').disabled = !project.cover;
    }
  });
  $('clear-cover').addEventListener('click', () => {
    project.cover = '';
    $('clear-cover').disabled = true;
    edit();
  });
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
    project.rows = readProject({...project, rows}).rows;
    $('mapping-dialog').close();
    $('paste-text').value = '';
    replaceRows(project.rows, '已导入 ' + rows.length + ' 行');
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
  $('export').addEventListener('click', () => {
    draw();
    if ($('export').disabled) return;
    const view = PosterRender.layout(project, page);
    const name = filename() + (view.pageCount > 1 ? '-' + (page + 1) : '') + '.png';
    $('poster').toBlob(blob => {
      if (blob) download(blob, name);
      else {
        message = '无法生成 PNG，请重试';
        updateStatus();
      }
    }, 'image/png');
  });

  showSettings();
  showRows();
  draw();
})();
