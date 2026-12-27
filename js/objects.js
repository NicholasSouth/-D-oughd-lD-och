// Selectable objects (page break, pictures) and table editing.
const Picker = (() => {
  const page = Editor.page, main = document.querySelector('main');
  const handles = ['nw','n','ne','e','se','s','sw','w'].map(d => {
    const h = UI.el('div', { className: 'handle', hidden: true });
    h.dataset.d = d; h.style.cursor = d + '-resize'; main.append(h);
    return h;
  });
  let picked = null;
  const zoom = () => +page.style.zoom || 1;
  function place() {
    const show = !!(picked?.isConnected && picked.tagName === 'IMG');
    handles.forEach(h => h.hidden = !show);
    if (!show) return;
    const r = picked.getBoundingClientRect(), b = main.getBoundingClientRect();
    handles.forEach(h => {
      const d = h.dataset.d;
      h.style.left = r.left + r.width * (d.includes('w') ? 0 : d.includes('e') ? 1 : 0.5) - b.left + main.scrollLeft + 'px';
      h.style.top = r.top + r.height * (d.includes('n') ? 0 : d.includes('s') ? 1 : 0.5) - b.top + main.scrollTop + 'px';
    });
  }
  function pick(node) {
    picked?.classList.remove('selected');
    picked = node; node?.classList.add('selected'); place(); Live.sync();
  }
  const end = node => { const r = document.createRange(); r.selectNodeContents(node); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r); };
  const changed = () => { place(); Editor.touch(); };
  const edge = e => { // is the pointer on a cell's right or bottom border?
    const c = e.target.closest?.('td');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return r.right - e.clientX < 6 ? [c, 'col'] : r.bottom - e.clientY < 6 ? [c, 'row'] : null;
  };
  page.addEventListener('pointermove', e => { if (!e.buttons) page.style.cursor = edge(e) ? edge(e)[1] + '-resize' : ''; });
  page.addEventListener('pointerdown', e => {
    const hit = edge(e);
    if (!hit) return;
    e.stopImmediatePropagation();
    const [c, way] = hit, t = c.closest('table'), i = c.cellIndex, height = c.offsetHeight;
    const widths = [...t.rows[0].cells].map(x => x.offsetWidth);
    const css = getComputedStyle(t.closest('.sheet'));
    const max = t.closest('.sheet').clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const total = widths.reduce((a, b) => a + b, 0);
    drag(e, (dx, dy) => {
      if (way === 'row') [...c.parentElement.cells].forEach(x => x.style.height = Math.max(20, height + dy) + 'px');
      else {
        const next = [...widths], last = i === widths.length - 1;
        const d = Math.max(20 - widths[i], Math.min(dx, last ? max - total : widths[i + 1] - 20));
        next[i] += d; if (!last) next[i + 1] -= d;
        [...t.rows].forEach(r => [...r.cells].forEach((x, j) => x.style.width = next[j] + 'px'));
        Object.assign(t.style, { tableLayout: 'fixed', width: next.reduce((a, b) => a + b, 0) + 'px' });
      }
      Live.show('column', (c.offsetWidth * 2.54 / 96).toFixed(2)); Live.show('row', (c.offsetHeight * 2.54 / 96).toFixed(2));
    });
  }, true);
  function drag(e, move) {
    e.preventDefault();
    const x = e.clientX, y = e.clientY;
    const on = ev => { move((ev.clientX - x) / zoom(), (ev.clientY - y) / zoom(), ev); place(); Live.show('imgW', picked ? (picked.offsetWidth * 2.54 / 96).toFixed(2) : ''); Live.show('imgH', picked ? (picked.offsetHeight * 2.54 / 96).toFixed(2) : ''); };
    addEventListener('pointermove', on);
    addEventListener('pointerup', () => { removeEventListener('pointermove', on); changed(); }, { once: true });
  }
  function float(img, behind) {
    if (img.style.position !== 'absolute') Object.assign(img.style, { left: img.offsetLeft + 'px', top: img.offsetTop + 'px', position: 'absolute' });
    img.style.zIndex = behind ? '-1' : '1';
  }
  const overText = (sheet, x, y) => textNodes(sheet).some(n => {
    const r = document.createRange(); r.selectNodeContents(n);
    return [...r.getClientRects()].some(b => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);
  });
  page.addEventListener('pointerdown', e => {
    let node = e.target.closest('img,.pb');
    const sheet = e.target.closest('.sheet');
    if (!node && sheet && !overText(sheet, e.clientX, e.clientY)) // pictures behind text
      node = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.tagName === 'IMG' && page.contains(n));
    if (node?.classList.contains('pb')) {
      const box = node.getBoundingClientRect(), before = node.previousElementSibling;
      if (e.clientX < box.left + box.width / 2 && before?.tagName === 'P') { e.preventDefault(); pick(null); page.focus(); end(before); return; }
    }
    pick(node || null);
    if (!node) return;
    e.preventDefault(); page.focus(); getSelection().removeAllRanges();
    if (node.tagName !== 'IMG') return;
    if (node.style.position !== 'absolute') { // inline: drop it at another place in the text
      const x = e.clientX, y = e.clientY;
      addEventListener('pointerup', up => {
        if (Math.abs(up.clientX - x) + Math.abs(up.clientY - y) < 4) return;
        let r = document.caretRangeFromPoint?.(up.clientX, up.clientY);
        const pos = !r && document.caretPositionFromPoint?.(up.clientX, up.clientY);
        if (pos) { r = document.createRange(); r.setStart(pos.offsetNode, pos.offset); }
        const from = node.parentElement, el = r && (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement);
        if (!el || !page.contains(el) || el.closest('.pb')) return;
        const block = el.closest('p,td');
        if (block) r.insertNode(node);
        else el.closest('.sheet')?.querySelector(':scope > p:last-of-type')?.append(node);
        if (!from.textContent && !from.querySelector('br,img,.tab')) from.append(UI.el('br'));
        changed();
      }, { once: true });
      return;
    }
    let start;
    drag(e, (dx, dy) => {
      if (!start) { if (Math.abs(dx) + Math.abs(dy) < 4) return; float(node, node.style.zIndex === '-1'); start = [node.offsetLeft, node.offsetTop]; }
      const host = node.closest('.sheet');
      node.style.left = Ink.snap(start[0] + dx, host, 'x') + 'px'; node.style.top = Ink.snap(start[1] + dy, host, 'y') + 'px';
    });
  });
  handles.forEach(handle => handle.addEventListener('pointerdown', e => {
    const img = picked, d = handle.dataset.d, w = img.offsetWidth, h = img.offsetHeight, x = img.offsetLeft, y = img.offsetTop;
    const css = getComputedStyle(img.closest('.sheet'));
    const max = img.closest('.sheet').clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    drag(e, (dx, dy, ev) => { // corners keep proportions (Shift frees); edges stretch one side
      const sx = d.includes('e') ? 1 : d.includes('w') ? -1 : 0, sy = d.includes('s') ? 1 : d.includes('n') ? -1 : 0;
      const host = img.closest('.sheet'), float = img.style.position === 'absolute';
      let rw = w + sx * dx, rh = h + sy * dy; // the dragged edge snaps to the grid
      if (float && sx) rw = sx > 0 ? Ink.snap(x + rw, host, 'x') - x : x + w - Ink.snap(x + w - rw, host, 'x');
      if (float && sy) rh = sy > 0 ? Ink.snap(y + rh, host, 'y') - y : y + h - Ink.snap(y + h - rh, host, 'y');
      const width = Math.min(max, Math.max(20, rw));
      const height = sx && sy && !ev.shiftKey ? h * width / w : Math.max(20, rh);
      Object.assign(img.style, { width: width + 'px', height: height + 'px' });
      if (img.style.position !== 'absolute') return;
      if (sx < 0) img.style.left = x + w - width + 'px';
      if (sy < 0) img.style.top = y + h - height + 'px';
    });
  }));
  addEventListener('keydown', e => {
    if (!picked?.isConnected || !['Delete', 'Backspace'].includes(e.key) || e.target.closest?.('input')) return;
    e.preventDefault(); e.stopPropagation();
    const node = picked; pick(null); const before = node.classList.contains('pb') && node.previousElementSibling;
    const next = before && node.parentElement.nextElementSibling;
    if (next && !next.textContent && !next.querySelector('img,table,.tab,.pb') && next.children.length === 1) next.remove();
    node.remove(); Editor.repage(); Editor.touch();
    if (before) { page.focus(); end(before); }
  }, true);
  new ResizeObserver(place).observe(page);

  function insert(file) {
    const url = URL.createObjectURL(file), source = new Image();
    source.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
      const canvas = UI.el('canvas', { width: source.width * scale, height: source.height * scale });
      canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
      const width = Math.min(canvas.width, 400);
      Editor.run('insertHTML', `<img src="${canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png')}" style="width:${width}px;height:${width * canvas.height / canvas.width}px">`);
      URL.revokeObjectURL(url);
    };
    source.onerror = () => UI.dialog('This file is not a picture the browser can read.');
    source.src = url;
  }
  const wrap = mode => {
    if (picked?.tagName !== 'IMG') return UI.dialog('Click a picture first.');
    if (mode === 'inline') Object.assign(picked.style, { position: '', left: '', top: '', zIndex: '' });
    else float(picked, mode === 'behind');
    changed();
  };
  const current = () => picked?.isConnected && picked.tagName === 'IMG' ? picked : null;
  function size(w, h) { // one side in cm, the other keeps the proportions
    const img = current(), v = (w || h) * 96 / 2.54;
    if (!img || !(v > 0)) return;
    const ratio = img.offsetHeight / img.offsetWidth;
    Object.assign(img.style, { width: (w ? v : v / ratio) + 'px', height: (w ? v * ratio : v) + 'px' });
    changed();
  }
  let taken = null;
  const takePicture = e => {
    const img = current();
    if (!img || e.target.closest?.('input')) return;
    e.preventDefault();
    taken = img.cloneNode(); taken.classList.remove('selected');
    e.clipboardData.setData('text/html', taken.outerHTML);
    if (e.type === 'cut') { img.remove(); pick(null); changed(); }
  };
  document.addEventListener('copy', takePicture);
  document.addEventListener('cut', takePicture);
  document.addEventListener('paste', e => { // with a picture selected, paste its copy beside it
    const img = current();
    if (!img || !taken || e.target.closest?.('input')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const twin = taken.cloneNode();
    if (twin.style.position === 'absolute') { twin.style.left = parseFloat(twin.style.left) + 20 + 'px'; twin.style.top = parseFloat(twin.style.top) + 20 + 'px'; }
    img.after(twin); pick(twin); changed();
  }, true);
  return { insert, wrap, place, size, picked: current };
})();

const Table = (() => {
  const need = action => () => {
    const cell = Editor.cell();
    if (!cell) return UI.dialog('Click inside a table first.');
    action(cell, cell.closest('table'));
    Editor.touch();
  };
  const fresh = cell => { const c = cell.cloneNode(); c.innerHTML = '<br>'; return c; };
  const edges = ['Top', 'Right', 'Bottom', 'Left'];
  const line = { width: 0.75, color: '#000000' };
  function style(patch) {
    Object.assign(line, patch);
    line.width = Math.min(12, Math.max(0.25, +line.width || 0.75));
    const t = Editor.cell()?.closest('table');
    if (!t) return; // kept for the next border choice
    t.querySelectorAll('td').forEach(c => edges.forEach(side => {
      if (c.style['border' + side + 'Style'] !== 'none') c.style['border' + side] = `${line.width}pt solid ${line.color}`;
    }));
    Editor.touch();
  }
  function borders(kind) {
    need((_, t) => [...t.rows].forEach((row, i) => [...row.cells].forEach((c, j) => {
      const outer = { Top: i === 0, Right: j === row.cells.length - 1, Bottom: i === t.rows.length - 1, Left: j === 0 };
      for (const side of edges) {
        const prop = 'border' + side, has = c.style[prop + 'Style'] !== 'none';
        let on = has;
        if (kind === 'All') on = true;
        else if (kind === 'None') on = false;
        else if (kind === 'Outside') on = outer[side];
        else if (kind === 'Inside') on = !outer[side];
        else if (kind === side && outer[side]) on = !has;
        if (!on) c.style[prop] = 'none';
        else if (!has || kind === 'All' || kind === side) c.style[prop] = `${line.width}pt solid ${line.color}`;
      }
    })))();
  }
  return {
    colWidth: cm => need((cell, t) => {
      if (!(cm > 0)) return;
      const css = getComputedStyle(t.closest('.sheet'));
      const max = t.closest('.sheet').clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
      const widths = [...t.rows[0].cells].map(c => c.offsetWidth), i = cell.cellIndex;
      widths[i] = Math.min(cm * 96 / 2.54, max - 20 * (widths.length - 1));
      const others = widths.reduce((a, b) => a + b, 0) - widths[i];
      if (others + widths[i] > max) widths.forEach((w, j) => { if (j !== i) widths[j] = w * (max - widths[i]) / others; });
      [...t.rows].forEach(r => [...r.cells].forEach((c, j) => c.style.width = widths[j] + 'px'));
      Object.assign(t.style, { tableLayout: 'fixed', width: widths.reduce((a, b) => a + b, 0) + 'px' });
    })(),
    rowHeight: cm => need(cell => { if (cm > 0) [...cell.parentElement.cells].forEach(c => c.style.height = Math.min(cm, 25) + 'cm'); })(),
    autoWidth: need((cell, t) => [...t.rows].forEach(r => { if (r.cells[cell.cellIndex]) r.cells[cell.cellIndex].style.width = ''; })),
    autoHeight: need(cell => [...cell.parentElement.cells].forEach(c => c.style.height = '')),
    fitContents: need((_, t) => { t.querySelectorAll('td').forEach(c => c.style.width = ''); Object.assign(t.style, { tableLayout: 'auto', width: 'auto' }); }),
    fitWindow: need((_, t) => {
      const widths = [...t.rows[0].cells].map(c => c.offsetWidth), sum = widths.reduce((a, b) => a + b, 0);
      [...t.rows].forEach(r => [...r.cells].forEach((c, j) => c.style.width = widths[j] / sum * 100 + '%'));
      Object.assign(t.style, { tableLayout: 'fixed', width: '100%' });
    }),
    borders, style, line, kinds: ['All', 'Outside', 'Inside', 'None', ...edges],
    addRow: need(cell => { const row = cell.parentElement; const next = row.cloneNode(); next.append(...[...row.cells].map(fresh)); row.after(next); }),
    deleteRow: need((cell, t) => { cell.parentElement.remove(); if (!t.rows.length) t.remove(); }),
    addColumn: need((cell, t) => { const i = cell.cellIndex; [...t.rows].forEach(r => r.cells[i].after(fresh(r.cells[i]))); }),
    deleteColumn: need((cell, t) => { const i = cell.cellIndex; [...t.rows].forEach(r => r.cells[i]?.remove()); if (!t.rows[0]?.cells.length) t.remove(); })
  };
})();
