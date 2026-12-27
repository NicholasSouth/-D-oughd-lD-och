// Pop-up windows, and ribbon boxes that always show what is on the page.
const Panel = (title, ...nodes) => {
  document.querySelector('dialog.panel')?.remove();
  const d = UI.el('dialog', { className: 'panel' });
  d.close_ = () => UI.leave(d, () => d.remove());
  d.append(UI.popHead(title, d.close_), ...nodes);
  d.onkeydown = e => { if (e.key === 'Escape') d.close_(); };
  document.body.append(d);
  d.show(); // not modal, so the text selection stays usable
  return d;
};

// Design rule: anything that can be changed on the page updates its box at once.
const Live = (() => {
  let cell = null, place = null;
  // Text boxes show what the cursor or selection really is; blank means "mixed".
  const elements = () => {
    const s = getSelection();
    if (s.rangeCount && Editor.page.contains(s.anchorNode)) place = s.getRangeAt(0).cloneRange();
    if (!place || !Editor.page.contains(place.startContainer)) return [];
    const up = n => n.nodeType === 1 ? n : n.parentElement;
    if (place.collapsed) return [up(place.startContainer)];
    const touched = textNodes(Editor.page).filter(n => n.length && place.intersectsNode(n)
      && !(n === place.startContainer && place.startOffset === n.length) && !(n === place.endContainer && place.endOffset === 0));
    return touched.length ? touched.map(up) : [up(place.startContainer)];
  };
  const same = read => {
    let value;
    for (const el of new Set(elements())) {
      const next = read(el);
      if (value === undefined) value = next; else if (next !== value) return ''; // mixed: stop looking
    }
    return value ?? '';
  };
  const block = el => el.closest('p,td') || el;
  const round = n => Math.round(n * 100) / 100;
  const current = () => {
    const n = getSelection().anchorNode, el = n?.nodeType === 1 ? n : n?.parentElement;
    if (el && Editor.page.contains(el)) cell = el.closest('td');
    return cell?.isConnected ? cell : null;
  };
  const cm = px => px ? (px * 2.54 / 96).toFixed(2) : '';
  const orientation = () => {
    const found = new Set([...Editor.page.children].map((_, i) => { const [w, h] = Editor.sizeOf(i); return w > h ? 'landscape' : 'portrait'; }));
    return found.size === 1 ? [...found][0] : '';
  };
  const get = {
    orientation,
    size: () => same(el => round(parseFloat(getComputedStyle(el).fontSize) * 0.75)),
    font: () => same(el => ((f) => /onestroke/i.test(f) ? 'OneStroke' : /consolas/i.test(f) ? 'Consolas' : 'Times New Roman')(getComputedStyle(el).fontFamily.split(',')[0])),
    spacing: () => same(el => { const c = getComputedStyle(block(el)); return round(parseFloat(c.lineHeight) / parseFloat(c.fontSize)); }),
    before: () => same(el => round(parseFloat(getComputedStyle(block(el)).marginTop) * 0.75)),
    after: () => same(el => round(parseFloat(getComputedStyle(block(el)).marginBottom) * 0.75)),
    top: () => Editor.setup.top, bottom: () => Editor.setup.bottom, left: () => Editor.setup.left, right: () => Editor.setup.right,
    column: () => cm(current()?.offsetWidth), row: () => cm(current()?.offsetHeight),
    imgW: () => cm(Picker.picked()?.offsetWidth), imgH: () => cm(Picker.picked()?.offsetHeight)
  };
  const show = (key, value) => document.querySelectorAll(`[data-live="${key}"]`).forEach(i => { if (document.activeElement !== i) i.value = value; });
  const sync = () => Object.keys(get).forEach(k => show(k, get[k]()));
  function input(label, key, onChange) {
    const field = UI.input(label, 'number', get[key](), v => { onChange(+v); sync(); });
    field.lastChild.dataset.live = key;
    return field;
  }
  let waiting = false;
  document.addEventListener('selectionchange', () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; sync(); });
  });
  return { input, sync, show, orientation };
})();

// View-only DOCX and PDF.
const Viewer = (() => {
  const box = UI.el('div', { id: 'viewer' }), note = UI.el('span');
  const close = () => { document.body.classList.remove('viewing'); box.replaceChildren(); };
  const bar = UI.el('div', { id: 'viewbar', className: 'card row' }, [note, UI.button('Close viewer', close)]);
  document.querySelector('header').append(bar);
  document.querySelector('main').append(box);
  async function open(file) {
    const pdf = /\.pdf$/i.test(file.name);
    if (pdf ? !window.pdfjsLib : !window.docx) throw new Error('Viewing needs an internet connection.');
    box.replaceChildren(); note.textContent = file.name + ' (view only)';
    document.body.classList.add('viewing');
    try {
      const data = await file.arrayBuffer();
      if (pdf) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const doc = await pdfjsLib.getDocument({ data, isEvalSupported: false }).promise; // never run code from a PDF
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n), view = page.getViewport({ scale: 2 });
          const canvas = UI.el('canvas', { width: view.width, height: view.height });
          canvas.style.width = view.width / 1.5 + 'px';
          box.append(canvas);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
        }
      } else {
        await docx.renderAsync(data, box, null, { renderAltChunks: false });
        box.querySelectorAll('a[href]').forEach(a => { if (!/^(https?:|#)/i.test(a.getAttribute('href'))) a.removeAttribute('href'); });
      }
    } catch (e) { close(); throw new Error('Could not open this file.'); }
  }
  return { open, close };
})();
