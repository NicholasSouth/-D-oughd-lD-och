// Page decoration (pattern, header, footer, page numbers) and the draggable ruler margins.
const PageArt = (() => {
  const cache = new Map();
  function patternUrl(w, h) {
    const s = Editor.setup, key = [w, h, s.pattern, s.patRows, s.patCols, s.patColor].join();
    if (cache.has(key)) return cache.get(key);
    if (s.pattern === 'none') return '';
    const px = Math.min(4, 2400 / Math.max(w, h)), c = UI.el('canvas', { width: w * px, height: h * px }), g = c.getContext('2d');
    g.fillStyle = g.strokeStyle = s.patColor; g.lineWidth = Math.max(1, px / 4);
    const dx = c.width / s.patCols, dy = c.height / s.patRows;
    const line = (a, b, x, y) => { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); };
    if (s.pattern !== 'dots') for (let i = 1; i < s.patRows; i++) line(0, i * dy, c.width, i * dy);
    if (s.pattern === 'grid') for (let j = 1; j < s.patCols; j++) line(j * dx, 0, j * dx, c.height);
    if (s.pattern === 'dots') for (let i = 1; i < s.patRows; i++) for (let j = 1; j < s.patCols; j++) { g.beginPath(); g.arc(j * dx, i * dy, px / 2, 0, 7); g.fill(); }
    cache.set(key, c.toDataURL());
    return cache.get(key);
  }
  function label(n) {
    const { numbers, sets } = Editor.setup;
    if (!numbers) return '';
    if (!sets.length) return n;
    const set = sets.find(x => n >= x.from && (!x.to || n <= x.to));
    return set ? set.start + n - set.from : '';
  }
  const xml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const latin = t => !/[^\x20-\xff]/.test(String(t)); // what a PDF's built-in Times can write
  function decorate(forPdf = false) {
    const s = Editor.setup;
    const text = (x, y, t, anchor = 'start') => forPdf && latin(t) ? '' : `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Times New Roman" font-size="3.9">${xml(t)}</text>`;
    [...Editor.page.children].forEach((sheet, i) => {
      const [w, h] = Editor.sizeOf(i), back = patternUrl(w, h);
      sheet.style.backgroundSize = `${w}mm ${h}mm`;
      const low = h - s.bottom * 5 + 1;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><g transform="scale(${25.4 / 96})">${Ink.backdrop(i + 1)}</g>${text(s.left * 10, s.top * 5 + 1, s.header)}${text(s.left * 10, low, s.footer)}${text(w - s.right * 10, low, label(i + 1), 'end')}</svg>`;
      const art = svg + back;
      if (sheet._art === art) return; // unchanged pages are not repainted
      sheet._art = art;
      sheet.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(svg)}")` + (back ? `, url("${back}")` : '');
    });
  }
  function ruler(bar, width) {
    for (const side of ['left', 'right']) {
      const h = UI.el('i', { className: 'stop', title: side + ' margin' });
      const put = cm => h.style.left = (side === 'left' ? cm : width / 10 - cm) + 'cm';
      put(Editor.setup[side]);
      h.onpointerdown = e => {
        e.preventDefault(); h.setPointerCapture(e.pointerId);
        let cm = Editor.setup[side];
        h.onpointermove = ev => {
          const at = (ev.clientX - bar.getBoundingClientRect().left) / (document.getElementById('zoom').value / 100) / (96 / 2.54);
          const other = Editor.setup[side === 'left' ? 'right' : 'left'];
          cm = Math.min(width / 10 - other - 2, Math.max(0, Math.round((side === 'left' ? at : width / 10 - at) * 4) / 4));
          put(cm); Live.show(side, cm);
        };
        h.onpointerup = () => { h.onpointermove = null; Editor.setPage({ [side]: cm }); };
      };
      bar.append(h);
    }
  }
  return { decorate, ruler, patternUrl, label, latin };
})();
