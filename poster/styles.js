(() => {
  'use strict';

  const faces = {
    song: {label:'思源宋体 · 中文', family:'"Noto Serif SC", "Songti SC", SimSun, "Noto Serif CJK SC", serif', web:'Noto Serif SC', weight:700},
    mincho: {label:'思源明朝 · 日文', family:'"Noto Serif JP", "Hiragino Mincho ProN", YuMincho, "Noto Serif CJK JP", serif', web:'Noto Serif JP', weight:700},
    black: {label:'思源黑体 · 特粗', family:'"Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif', web:'Noto Sans SC', weight:900},
    gothic: {label:'思源黑体 · 日文特粗', family:'"Noto Sans JP", "Hiragino Kaku Gothic ProN", Meiryo, "Noto Sans CJK JP", sans-serif', web:'Noto Sans JP', weight:900},
    sans: {label:'系统黑体 · 正文', family:'"PingFang SC", "Hiragino Sans", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif', weight:500},
    oswald: {label:'Oswald · 窄体数字', family:'"Oswald", "Noto Sans SC", "Noto Sans JP", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif', web:'Oswald', weight:700},
    playfair: {label:'Playfair Display · 衬线数字', family:'"Playfair Display", "Noto Serif SC", "Noto Serif JP", "Songti SC", "Noto Serif CJK SC", serif', web:'Playfair Display', weight:700}
  };
  const presets = {
    auto: ['随模板', null],
    'manga-sc': ['漫画榜单 · 中文', ['black', 'black', 'oswald']],
    'manga-jp': ['漫画榜单 · 日文', ['gothic', 'sans', 'oswald']],
    'mincho-jp': ['日式明朝 · 日文', ['mincho', 'mincho', 'playfair']],
    'editorial-sc': ['宋体杂志 · 中文', ['song', 'song', 'playfair']],
    clean: ['简约黑体', ['black', 'sans', 'black']]
  };
  const colors = [
    ['白色','#ffffff'], ['米白','#fff4df'], ['浅灰','#dedfe3'], ['灰色','#7e8189'], ['炭黑','#232329'], ['黑色','#000000'],
    ['正红','#d32f36'], ['酒红','#7b2439'], ['橙色','#f47b20'], ['金色','#d7a43f'], ['亮黄','#f5d344'], ['棕色','#825338'],
    ['森林绿','#28734d'], ['翠绿','#35a66f'], ['青色','#1a9f9a'], ['宝蓝','#3367c5'], ['藏青','#152944'], ['紫色','#7653b6'],
    ['珊瑚红','#f4b4aa'], ['蜜桃橙','#f8d48e'], ['奶油黄','#f4eb9f'], ['嫩绿','#c8e6a9'], ['薄荷绿','#a7dcc8'], ['湖蓝','#a9dae9'],
    ['天空蓝','#aec8f1'], ['薰衣草紫','#d2bdf0'], ['樱花粉','#f2bedd'], ['雾灰','#d5dad4'], ['陶土色','#e9a176'], ['蓝紫色','#b6b8ef']
  ];
  const context = {};
  const fontFiles = {
    song:'@fontsource/noto-serif-sc@5.3.1/700.css',
    mincho:'@fontsource/noto-serif-jp@5.3.1/700.css',
    black:'@fontsource/noto-sans-sc@5.3.1/900.css',
    gothic:'@fontsource/noto-sans-jp@5.3.1/900.css'
  };

  function hex(value, fallback = '') {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
  }

  function ink(background) {
    const channels = background.match(/[a-f0-9]{2}/gi).map(channel => {
      const x = parseInt(channel, 16) / 255;
      return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
    });
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722 > .179 ? '#252329' : '#ffffff';
  }

  function fonts(project) {
    const pair = presets[project.fontPreset]?.[1] || (['cover', 'detail'].includes(project.template)
      ? presets['editorial-sc'][1] : presets['manga-sc'][1]);
    return [project.titleFace || pair[0], project.bodyFace || pair[1], project.numberFace || pair[2]];
  }

  function putOptions(select, entries) {
    select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
  }

  function startFont(id) {
    if (!fontFiles[id]) return Promise.resolve(true);
    if (!context[id]) {
      context[id] = new Promise(resolve => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://cdn.jsdelivr.net/npm/' + fontFiles[id];
        link.onload = () => resolve(true);
        link.onerror = () => resolve(false);
        document.head.append(link);
      });
    }
    return context[id];
  }

  async function loadFonts(nodes) {
    const groups = new Map();
    const add = (id, value) => {
      const font = faces[id];
      if (!font?.web) return;
      if (!groups.has(id)) groups.set(id, new Set());
      for (const char of value) groups.get(id).add(char);
    };
    for (const node of nodes) {
      if (node.kind === 'text') {
        const value = String(node.value ?? '') || 'Aaあ中012';
        add(node.face, value);
        if (node.face === 'oswald' || node.face === 'playfair') {
          const cjk = value.replace(/[\x00-\x7f]/g, '');
          if (cjk) {
            add(node.face === 'oswald' ? 'black' : 'song', cjk);
            if (/[\u3040-\u30ff]/.test(cjk)) add(node.face === 'oswald' ? 'gothic' : 'mincho', cjk);
          }
        }
      }
      if (node.kind === 'metrics') add(node.face, node.pairs.flat().join(''));
    }
    const results = await Promise.allSettled([...groups].map(async ([id, chars]) => {
      if (!await startFont(id)) return false;
      const face = faces[id];
      await document.fonts.load(face.weight + ' 24px "' + face.web + '"', [...chars].join(''));
      return true;
    }));
    return results.every(result => result.status === 'fulfilled' && result.value);

  }

  function openColor(label, current, apply) {
    const dialog = document.getElementById('color-dialog');
    const custom = document.getElementById('custom-color');
    document.getElementById('color-title').textContent = label;
    custom.value = current;
    const grid = document.getElementById('swatches');
    grid.replaceChildren(...colors.map(([name, color]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.backgroundColor = color;
      button.className = 'swatch';
      button.title = name;
      button.setAttribute('aria-label', name);
      button.setAttribute('aria-pressed', String(color === current));
      button.onclick = () => {
        dialog.close();
        apply(color);
      };
      return button;
    }));
    document.getElementById('apply-custom-color').onclick = () => {
      dialog.close();
      apply(custom.value);
    };
    dialog.showModal();
  }

  function colorButton(button, color) {
    button.style.setProperty('--chip', color);
  }

  window.PosterStyles = {faces, presets, hex, ink, fonts, putOptions, loadFonts, openColor, colorButton};
})();

