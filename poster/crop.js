(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const photoDialog = $('row-dialog');
  const cropDialog = $('crop-dialog');
  const canvas = $('crop-canvas');
  const common = [[1,1], [4,3], [3,4], [16,9], [9,16], [2,3], [3,2], [4,5]];
  let photo;
  let crop;
  let serial = 0;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function goodRatio(value) {
    return Array.isArray(value) && value.length === 2 && value.every(n => Number.isInteger(n) && n >= 1 && n <= 9999);
  }

  function ratioOf(width, height) {
    let a = Math.max(1, Math.round(width));
    let b = Math.max(1, Math.round(height));
    const original = [a, b];
    while (b) [a, b] = [b, a % b];
    const factor = Math.max(a, Math.max(...original) / 9999);
    return original.map(n => Math.max(1, Math.round(n / factor)));
  }

  function dimensions(ratio, max) {
    const value = ratio[0] / ratio[1];
    return [Math.max(1, Math.round(max * Math.min(1, value))), Math.max(1, Math.round(max / Math.max(1, value)))];
  }

  function drawPlacement(state, width, height) {
    const scale = Math.max(width / state.image.naturalWidth, height / state.image.naturalHeight) * state.zoom;
    const w = state.image.naturalWidth * scale;
    const h = state.image.naturalHeight * scale;
    const padX = Math.max(0, (w - width) / 2);
    const padY = Math.max(0, (h - height) / 2);
    const x = clamp(state.x * width, -padX, padX);
    const y = clamp(state.y * height, -padY, padY);
    return {x:(width - w) / 2 + x, y:(height - h) / 2 + y, w, h, dx:x / width, dy:y / height};
  }

  // Always start with the color original so toggling never compounds edits.
  function paintCrop(ctx, place) {
    ctx.drawImage(crop.image, place.x, place.y, place.w, place.h);
    if (!crop.gray) return;
    const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      const gray = .2126 * data[i] + .7152 * data[i+1] + .0722 * data[i+2];
      data[i] = data[i+1] = data[i+2] = gray;
    }
    ctx.putImageData(pixels, 0, 0);
  }

  function showGrayMode() {
    $('crop-gray').setAttribute('aria-pressed', String(crop.gray));
    $('crop-gray').textContent = crop.gray ? '恢复彩色' : '转为黑白';
  }

  $('crop-gray').onclick = () => {
    if (!crop) return;
    crop.gray = !crop.gray;
    showGrayMode();
    drawCrop();
  };

  function drawCrop() {
    if (!crop) return;
    const ctx = canvas.getContext('2d');
    const place = drawPlacement(crop, canvas.width, canvas.height);
    crop.x = place.dx;
    crop.y = place.dy;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    paintCrop(ctx, place);
    $('crop-zoom-value').value = crop.zoom.toFixed(1) + '×';
  }

  function setRatio(ratio, reset = true) {
    if (!goodRatio(ratio)) {
      $('crop-error').textContent = '宽和高请输入 1–9999 的整数。';
      return;
    }
    crop.ratio = ratio;
    if (reset) Object.assign(crop, {zoom:1, x:0, y:0});
    const [w, h] = dimensions(ratio, 360);
    canvas.width = w;
    canvas.height = h;
    $('crop-zoom').value = crop.zoom;
    $('crop-ratio-w').value = ratio[0];
    $('crop-ratio-h').value = ratio[1];
    $('crop-error').textContent = '';
    for (const button of $('crop-ratios').children) {
      button.setAttribute('aria-pressed', String(button.dataset.ratio === ratio.join(':')));
    }
    drawCrop();
  }

  function displayPhoto() {
    const preview = $('photo-preview');
    preview.replaceChildren();
    preview.style.background = photo.color || '#ede9e1';
    if (photo.source && photo.source !== 'sample') {
      const image = new Image();
      image.alt = '配图预览';
      image.referrerPolicy = 'no-referrer';
      image.src = photo.source;
      preview.append(image);
    } else {
      preview.textContent = photo.source === 'sample' ? '示例' : (Array.from(photo.name || '').slice(0, 2).join('') || '＋');
    }
    $('photo-upload-label').textContent = photo.source ? '更换图片' : '上传图片';
    $('photo-recrop').disabled = !photo.source || photo.source === 'sample';
    $('photo-remove').disabled = !photo.source && !$('row-url').value;
    PosterStyles.colorButton($('photo-color'), photo.color || '#ede9e1');
  }

  function open(options) {
    serial++;
    photo = {
      original:'', color:'', source:'', name:'', metrics:null, ratio:[1,1], ...options
    };
    $('row-dialog-title').textContent = options.title;
    $('row-url').value = photo.source.startsWith('https:') ? photo.source : '';
    $('row-metrics-label').hidden = photo.metrics === null;
    $('row-metrics').value = photo.metrics ?? '';
    $('row-file').value = '';
    $('row-error').textContent = '';
    displayPhoto();
    photoDialog.showModal();
  }

  function urlSource(value) {
    try {
      const parsed = new URL(value);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password && parsed.href.length <= 2048) return parsed.href;
    } catch {}
    return '';
  }

  function readImage(source) {
    const image = new Image();
    if (source.startsWith('https:')) {
      image.crossOrigin = 'anonymous';
      image.referrerPolicy = 'no-referrer';
    }
    image.src = source;
    return image.decode().then(() => image);
  }

  function imageData(image, max) {
    const out = document.createElement('canvas');
    const size = Math.max(image.naturalWidth, image.naturalHeight);
    const ratio = Math.min(1, max / size);
    out.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    out.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    out.getContext('2d').drawImage(image, 0, 0, out.width, out.height);
    return out.toDataURL('image/webp', .83);
  }

  async function begin(source, options = {}) {
    const request = ++serial;
    const error = $('row-error');
    error.textContent = '正在读取图片…';
    let objectUrl;
    try {
      if (source instanceof File) {
        if (!source.type.startsWith('image/')) throw Error('请选择图片文件。');
        if (source.size > 30 * 1024 * 1024) throw Error('图片请小于 30 MB。');
        objectUrl = URL.createObjectURL(source);
      }
      const image = await readImage(objectUrl || source);
      if (request !== serial || !photoDialog.open) return;
      const originalRatio = options.originalRatio || ratioOf(image.naturalWidth, image.naturalHeight);
      const saved = options.saved;
      crop = {
        image, originalRatio, original:options.original || (objectUrl ? imageData(image, 1600) : source),
        gray:saved?.gray === true, ratio:saved?.ratio || photo.ratio, zoom:saved?.zoom || 1, x:saved?.x || 0, y:saved?.y || 0
      };
      error.textContent = '';
      showGrayMode();
      setRatio(goodRatio(crop.ratio) ? crop.ratio : [1,1], false);
      cropDialog.showModal();
    } catch (reason) {
      if (request === serial && photoDialog.open) {
        error.textContent = reason.message === 'The source image cannot be decoded.'
          ? '无法读取图片。网址图片须允许跨域访问，也可上传本地文件。'
          : (reason.message || '无法读取图片。');
      }
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  function saveCrop() {
    if (!crop) return;
    const [w, h] = dimensions(crop.ratio, 900);
    const result = document.createElement('canvas');
    result.width = w;
    result.height = h;
    const ctx = result.getContext('2d');
    const place = drawPlacement(crop, w, h);
    paintCrop(ctx, place);
    photo.source = result.toDataURL('image/webp', .88);
    photo.original = crop.original;
    photo.crop = {gray:crop.gray, ratio:crop.ratio, originalRatio:crop.originalRatio, zoom:crop.zoom, x:crop.x, y:crop.y};
    $('row-url').value = '';
    cropDialog.close();
    displayPhoto();
  }

  function openUrl() {
    const value = urlSource($('row-url').value.trim());
    if (!value) {
      $('row-error').textContent = '请输入有效的 HTTPS 图片网址。';
      return;
    }
    begin(value);
  }

  $('row-file').addEventListener('change', event => {
    if (event.target.files[0]) begin(event.target.files[0]);
    event.target.value = '';
  });
  $('row-url').addEventListener('input', () => {
    $('photo-remove').disabled = !photo.source && !$('row-url').value;
  });
  $('crop-url').onclick = openUrl;
  $('photo-remove').onclick = () => {
    serial++;
    Object.assign(photo, {source:'', original:'', crop:null});
    $('row-url').value = '';
    $('row-error').textContent = '';
    displayPhoto();
  };
  $('photo-recrop').onclick = () => {
    const original = photo.original || photo.source;
    begin(original, {original, saved:photo.crop, originalRatio:photo.crop?.originalRatio});
  };
  $('photo-color').onclick = () => PosterStyles.openColor('无图底色', photo.color || '#ede9e1', color => {
    photo.color = color;
    displayPhoto();
  });
  $('row-save').onclick = () => {
    const input = $('row-url').value.trim();
    const url = urlSource(input);
    if (input && !url) {
      $('row-error').textContent = '请输入有效的 HTTPS 图片网址。';
      return;
    }
    const source = url || (photo.source.startsWith('https:') ? '' : photo.source);
    const keepCrop = source === photo.source;
    const result = {
      source, original:keepCrop ? photo.original : '', crop:keepCrop ? photo.crop || null : null, color:photo.color,
      metrics:photo.metrics === null ? null : $('row-metrics').value
    };
    photoDialog.close();
    photo.apply(result);
  };

  const drop = $('photo-drop');
  drop.addEventListener('dragover', event => {
    if (Array.from(event.dataTransfer.types).includes('Files')) {
      event.preventDefault();
      drop.classList.add('file-over');
      event.dataTransfer.dropEffect = 'copy';
    }
  });
  drop.addEventListener('dragleave', event => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove('file-over');
  });
  drop.addEventListener('drop', event => {
    event.preventDefault();
    drop.classList.remove('file-over');
    const files = [...event.dataTransfer.files];
    if (files.length) begin(files.find(file => file.type.startsWith('image/')) || files[0]);
  });
  photoDialog.addEventListener('paste', event => {
    if (cropDialog.open) return;
    const file = [...event.clipboardData.files].find(item => item.type.startsWith('image/'));
    if (file) {
      event.preventDefault();
      begin(file);
    }
  });
  $('crop-ratios').replaceChildren(...common.map(ratio => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.ratio = ratio.join(':');
    button.textContent = button.dataset.ratio;
    button.onclick = () => setRatio(ratio);
    return button;
  }));
  $('crop-original').onclick = () => setRatio(crop.originalRatio);
  $('crop-frame').onclick = () => setRatio(photo.ratio);
  $('crop-custom').onclick = () => setRatio([$('crop-ratio-w').valueAsNumber, $('crop-ratio-h').valueAsNumber]);
  $('crop-zoom').oninput = event => {
    crop.zoom = Number(event.target.value);
    drawCrop();
  };
  $('crop-apply').onclick = saveCrop;
  cropDialog.addEventListener('close', () => {crop = null;});

  canvas.addEventListener('pointerdown', event => {
    if (!crop || event.button !== 0 || crop.pointer) return;
    canvas.setPointerCapture(event.pointerId);
    crop.pointer = {id:event.pointerId, x:event.clientX, y:event.clientY};
  });
  canvas.addEventListener('pointermove', event => {
    if (crop?.pointer?.id !== event.pointerId) return;
    const box = canvas.getBoundingClientRect();
    crop.x += (event.clientX - crop.pointer.x) / box.width;
    crop.y += (event.clientY - crop.pointer.y) / box.height;
    Object.assign(crop.pointer, {x:event.clientX, y:event.clientY});
    drawCrop();
  });
  for (const name of ['lostpointercapture', 'pointercancel']) {
    canvas.addEventListener(name, event => {
      if (crop?.pointer?.id === event.pointerId) crop.pointer = null;
    });
  }
  canvas.addEventListener('wheel', event => {
    if (!crop || !event.deltaY) return;
    event.preventDefault();
    const box = canvas.getBoundingClientRect();
    const w = canvas.width;
    const h = canvas.height;
    const px = (event.clientX - box.left) / box.width * w;
    const py = (event.clientY - box.top) / box.height * h;
    const old = drawPlacement(crop, w, h);
    const before = crop.zoom;
    crop.zoom = clamp(before * (event.deltaY < 0 ? 1.08 : 1 / 1.08), 1, 12);
    const factor = crop.zoom / before;
    crop.x = (px - (px - old.x) * factor - (w - old.w * factor) / 2) / w;
    crop.y = (py - (py - old.y) * factor - (h - old.h * factor) / 2) / h;
    $('crop-zoom').value = crop.zoom;
    drawCrop();
  }, {passive:false});

  window.PosterCrop = {open, begin, ratioOf, goodRatio};
})();

