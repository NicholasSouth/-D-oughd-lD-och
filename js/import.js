// Turns a .docx into editable .docf data: { version: 2, pages, setup }.
const DocxImport = (() => {
  const kids = (el, name) => el ? [...el.children].filter(c => c.localName === name) : [];
  const kid = (el, ...names) => names.reduce((e, n) => e && kids(e, n)[0], el);
  const find = (el, name) => el.getElementsByTagNameNS('*', name)[0];
  const at = (el, name = 'w:val') => el?.getAttribute(name);
  const on = el => el ? !['0', 'false', 'none'].includes(at(el)) : undefined;
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const clear = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
  const merge = (...l) => Object.assign({}, ...l.map(clear));

  const runProps = p => ({
    b: on(kid(p, 'b')), i: on(kid(p, 'i')), u: on(kid(p, 'u')),
    size: at(kid(p, 'sz')) / 2 || undefined,
    font: at(kid(p, 'rFonts'), 'w:ascii') ? (/onestroke/i.test(at(kid(p, 'rFonts'), 'w:ascii')) ? 'OneStroke' : /consolas|courier|mono/i.test(at(kid(p, 'rFonts'), 'w:ascii')) ? 'Consolas' : 'Times New Roman') : undefined,
    color: /^[0-9a-f]{6}$/i.test(at(kid(p, 'color'))) ? '#' + at(kid(p, 'color')) : undefined,
    bg: /^[0-9a-f]{6}$/i.test(at(kid(p, 'shd'), 'w:fill')) ? '#' + at(kid(p, 'shd'), 'w:fill') : { yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', lightGray: '#d3d3d3' }[at(kid(p, 'highlight'))]
  });
  const paraProps = p => {
    const space = kid(p, 'spacing'), num = (n, d) => at(space, n) ? at(space, n) / d : undefined;
    return { align: { center: 'center', right: 'right', end: 'right', both: 'justify', left: 'left' }[at(kid(p, 'jc'))],
      before: num('w:before', 20), after: num('w:after', 20), line: num('w:line', 240), newPage: on(kid(p, 'pageBreakBefore')), list: kid(p, 'numPr') ? true : undefined };
  };

  async function read(file) {
    if (!window.JSZip) throw new Error('Importing Word files needs an internet connection.');
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xml = async path => zip.file(path) && new DOMParser().parseFromString(await zip.file(path).async('string'), 'application/xml').documentElement;
    const doc = await xml('word/document.xml');
    if (!doc) throw new Error('This is not a Word (.docx) file.');
    const styles = await xml('word/styles.xml'), byId = new Map(kids(styles, 'style').map(s => [at(s, 'w:styleId'), s]));
    const normal = kids(styles, 'style').find(s => at(s, 'w:type') === 'paragraph' && at(s, 'w:default') === '1');
    const chain = (id, depth = 0) => { const s = byId.get(id); return s && depth < 9 ? [...chain(at(kid(s, 'basedOn')), depth + 1), s] : []; };
    const rels = new Map(kids(await xml('word/_rels/document.xml.rels'), 'Relationship').map(r => [at(r, 'Id'), at(r, 'Target')]));
    const target = id => rels.get(id) && ('word/' + rels.get(id)).replace(/^word\//, rels.get(id).startsWith('/') ? '' : 'word/').replace(/^\//, '');

    const settings = await xml('word/settings.xml');
    const step = (at(kid(settings, 'defaultTabStop')) || 720) / 15; // px
    const stopsOf = pPr => kids(kid(pPr, 'tabs'), 'tab');

    const body = kid(doc, 'body'), sect = kid(body, 'sectPr') || find(body, 'sectPr');
    const size = kid(sect, 'pgSz'), mar = kid(sect, 'pgMar');
    const cm = n => at(mar, n) ? Math.max(0, Math.round(at(mar, n) / 567 * 100) / 100) : undefined;
    const mm = n => at(size, n) / 1440 * 25.4;
    const setup = clear({ top: cm('w:top'), right: cm('w:right'), bottom: cm('w:bottom'), left: cm('w:left') });
    if (at(size, 'w:w')) Object.assign(setup, { size: 'Custom', width: Math.round(Math.min(mm('w:w'), mm('w:h'))), height: Math.round(Math.max(mm('w:w'), mm('w:h'))), orientation: mm('w:w') > mm('w:h') ? 'landscape' : 'portrait' });
    for (const tag of ['header', 'footer']) {
      const ref = kids(sect, tag + 'Reference').find(r => at(r, 'w:type') === 'default');
      const part = ref && await xml(target(at(ref, 'r:id')));
      let text = '';
      for (const n of part ? part.getElementsByTagNameNS('*', '*') : []) { if (n.localName === 'tab' && text) break; if (n.localName === 't') text += n.textContent; }
      setup[tag] = text.slice(0, 200);
    }

    async function picture(drawing) {
      const box = kid(drawing, 'anchor') || kid(drawing, 'inline'), blip = box && find(box, 'blip'), path = blip && target(at(blip, 'r:embed'));
      const ext = path?.split('.').pop().toLowerCase(), mime = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif', bmp: 'bmp', webp: 'webp' }[ext];
      if (!mime || !zip.file(path)) return '';
      let src = `data:image/${mime};base64,` + await zip.file(path).async('base64');
      if (!['png', 'jpeg'].includes(mime)) {
        const img = new Image(); img.src = src; await img.decode();
        const c = UI.el('canvas', { width: img.width, height: img.height }); c.getContext('2d').drawImage(img, 0, 0); src = c.toDataURL();
      }
      const extent = kid(box, 'extent');
      let style = `width:${Math.round(at(extent, 'cx') / 9525)}px;height:${Math.round(at(extent, 'cy') / 9525)}px`;
      if (box.localName === 'anchor') {
        const pos = (name, margin) => {
          const p = kid(box, name), from = at(p, 'relativeFrom'), off = kid(p, 'posOffset');
          return off && !['paragraph', 'line', 'character'].includes(from) ? Math.round(off.textContent / 9525 + (from === 'page' ? 0 : (margin || 2) * 37.8)) : null;
        };
        const x = pos('positionH', setup.left), y = pos('positionV', setup.top);
        if (x !== null && y !== null) style += `;position:absolute;left:${x}px;top:${y}px;z-index:${at(box, 'behindDoc') === '1' ? -1 : 1}`;
      }
      return `<img src="${src}" style="${style}">`;
    }

    // Returns the paragraph's style and its content, split wherever a page break falls.
    async function paragraph(p) {
      const pPr = kid(p, 'pPr'), list = chain(at(kid(pPr, 'pStyle')) || at(normal, 'w:styleId'));
      const props = merge(paraProps(kid(styles, 'docDefaults', 'pPrDefault', 'pPr')), ...list.map(s => paraProps(kid(s, 'pPr'))), paraProps(pPr));
      const base = merge(runProps(kid(styles, 'docDefaults', 'rPrDefault', 'rPr')), ...list.map(s => runProps(kid(s, 'rPr'))));
      const stops = new Map(), ind = {};
      for (const holder of [...list.map(s => kid(s, 'pPr')), pPr]) {
        for (const t of stopsOf(holder)) {
          const pos = Math.round(at(t, 'w:pos') / 15);
          if (at(t) === 'clear') stops.delete(pos);
          else stops.set(pos, `${pos}:${at(t) === 'end' ? 'right' : at(t)}:${{ dot: '.', underscore: '_', hyphen: '-' }[at(t, 'w:leader')] || ''}`);
        }
        const i = kid(holder, 'ind'), pt = n => at(i, n) ? at(i, n) / 20 : undefined;
        Object.assign(ind, clear({ left: pt('w:left') ?? pt('w:start'), first: pt('w:hanging') ? -pt('w:hanging') : pt('w:firstLine') }));
      }
      const tabData = [step, ...[...stops.keys()].sort((a, b) => a - b).map(k => stops.get(k))].join(';');
      const parts = [props.list ? '• ' : ''];
      const walk = async node => {
        for (const c of node.children) {
          if (c.localName === 'r') await run(c);
          else if (!['pPr', 'del', 'moveFrom'].includes(c.localName)) await walk(c);
        }
      };
      async function run(r) {
        const rPr = kid(r, 'rPr'), f = merge(base, ...chain(at(kid(rPr, 'rStyle'))).map(s => runProps(kid(s, 'rPr'))), runProps(rPr));
        const css = [f.size && `font-size:${f.size}pt`, f.font && `font-family:'${f.font}'`, f.color && `color:${f.color}`, f.bg && `background-color:${f.bg}`].filter(Boolean).join(';');
        const wrap = html => {
          for (const t of ['u', 'i', 'b']) if (f[t]) html = `<${t}>${html}</${t}>`;
          return css ? `<span style="${css}">${html}</span>` : html;
        };
        for (const c of r.children) {
          let add = '';
          if (c.localName === 't') add = wrap(esc(c.textContent));
          else if (c.localName === 'tab') add = `<span class="tab" contenteditable="false" style="width:1cm" data-fill="" data-char="" data-stops="${tabData}"></span>`;
          else if (c.localName === 'br' && at(c, 'w:type') === 'page') parts.push('');
          else if (c.localName === 'br' || c.localName === 'cr') add = '<br>';
          else if (c.localName === 'drawing') add = await picture(c);
          parts[parts.length - 1] += add;
        }
      }
      await walk(p);
      const style = [props.align && `text-align:${props.align}`, `line-height:${Math.max(1, (props.line || 1) * 1.15).toFixed(2)}`,
        ind.left && `margin-left:${ind.left}pt`, ind.first && `text-indent:${ind.first}pt`, `margin-top:${props.before || 0}pt`, `margin-bottom:${props.after || 0}pt`, base.size && `font-size:${base.size}pt`].filter(Boolean).join(';');
      return { style, parts, newPage: props.newPage, ends: kid(pPr, 'sectPr') && at(kid(pPr, 'sectPr', 'type')) !== 'continuous' };
    }

    async function table(t) {
      const widths = kids(kid(t, 'tblGrid'), 'gridCol').map(g => Math.round(at(g, 'w:w') / 15));
      let rows = '';
      for (const tr of kids(t, 'tr')) {
        let cells = '', col = 0;
        for (const tc of kids(tr, 'tc')) {
          const inner = [];
          for (const p of kids(tc, 'p')) inner.push((await paragraph(p)).parts.join(''));
          const span = +at(kid(tc, 'tcPr', 'gridSpan')) || 1;
          for (let i = 0; i < span; i++, col++) cells += `<td${widths[col] ? ` style="width:${widths[col]}px"` : ''}>${(i ? '' : inner.join('<br>')) || '<br>'}</td>`;
        }
        rows += `<tr>${cells}</tr>`;
      }
      return `<table><tbody>${rows}</tbody></table>`;
    }

    const pages = [''];
    const newPage = () => { if (pages[pages.length - 1]) pages.push(''); };
    const walk = async node => {
      for (const c of node.children) {
        if (c.localName === 'tbl') pages[pages.length - 1] += await table(c);
        else if (c.localName === 'p') {
          const p = await paragraph(c);
          if (p.newPage) newPage();
          p.parts.forEach((html, i) => {
            if (i) pages.push('');
            if (html || p.parts.length === 1) pages[pages.length - 1] += `<p style="${p.style}">${html || '<br>'}</p>`;
          });
          if (p.ends) pages.push('');
        } else if (c.localName !== 'sectPr') await walk(c);
      }
    };
    await walk(body);
    return { version: 2, pages: pages.map(p => p || '<p><br></p>'), setup };
  }
  return { read };
})();

// A pop-up to drop a file on, or click to choose one.
const DropPanel = (title, accept, handle) => {
  const input = UI.el('input', { type: 'file', accept, hidden: true });
  const zone = UI.el('label', { className: 'drop' }, [UI.el('strong', { textContent: 'Drag a file here' }), UI.el('span', { textContent: `or click to choose (${accept})` }), input]);
  const d = Panel(title, zone);
  const take = async file => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(accept)) return UI.dialog(`Please choose a ${accept} file.`);
    d.close_();
    try { await handle(file); } catch (e) { UI.dialog(e.message || 'Could not open this file.'); }
  };
  input.onchange = () => take(input.files[0]);
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); };
  zone.ondragleave = () => zone.classList.remove('over');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('over'); take(e.dataTransfer.files[0]); };
};
// A file dropped outside the box must not make the browser leave the page.
['dragover', 'drop'].forEach(type => addEventListener(type, e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); }));

// Word tabs jump to the next tab stop. Once the text is laid out, give each imported tab that width.
DocxImport.fitTabs = () => {
  const zoom = +Editor.page.style.zoom || 1;
  const tabs = [...Editor.page.querySelectorAll('.tab[data-stops]')];
  tabs.forEach(t => t.style.width = '1px');
  for (const t of tabs) {
    const block = t.closest('p,td');
    if (!block) continue;
    const css = getComputedStyle(block), box = block.getBoundingClientRect();
    const indent = block.tagName === 'P' ? parseFloat(css.marginLeft) || 0 : -parseFloat(css.paddingLeft) || 0;
    const x = (t.getBoundingClientRect().left - box.left) / zoom + indent;
    const [step, ...own] = t.dataset.stops.split(';');
    const stop = own.map(s => { const [pos, type, fill] = s.split(':'); return { pos: +pos, type, fill }; }).find(s => s.pos > x + 1)
      || { pos: (Math.floor((x + 1) / step) + 1) * step, type: 'left', fill: '' };
    let after = 0;
    if (stop.type === 'right' || stop.type === 'center') { // the text after the tab ends, or centres, on the stop
      const r = document.createRange(), next = [...block.querySelectorAll('.tab')];
      r.setStartAfter(t);
      const following = next[next.indexOf(t) + 1];
      following ? r.setEndBefore(following) : r.setEnd(block, block.childNodes.length);
      after = r.getBoundingClientRect().width / zoom / (stop.type === 'center' ? 2 : 1);
    }
    const end = Math.min(stop.pos, box.width / zoom + indent - 1);
    const width = Math.max(2, end - x - after - 0.5);
    t.style.width = width + 'px';
    t.dataset.char = stop.fill || '';
    t.dataset.fill = stop.fill ? stop.fill.repeat(Math.ceil(width / 3)) : '';
    t.removeAttribute('data-stops');
  }
  Editor.touch();
};
