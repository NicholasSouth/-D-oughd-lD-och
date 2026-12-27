// PDF and Word export. Both contain only the document pages.
const Exporter = (() => {
  const download = (blob, filename) => {
    const a = UI.el('a', { href: URL.createObjectURL(blob), download: filename });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const sizeMm = () => Editor.pageSize();

  // PDF: one picture per sheet (libraries loaded in index.html).
  async function pdf(name) {
    if (!window.html2canvas || !window.jspdf) throw new Error('PDF export needs an internet connection.');
    const page = Editor.page, zoom = page.style.zoom, s = Editor.setup;
    const way = ([w, h]) => w > h ? 'l' : 'p';
    const out = new jspdf.jsPDF({ unit: 'mm', format: Editor.sizeOf(0), orientation: way(Editor.sizeOf(0)) });
    page.classList.add('exporting'); page.style.zoom = 1;
    PageArt.decorate(true);
    try {
      let first = true;
      for (const [i, sheet] of [...page.children].entries()) {
        const [w, h] = Editor.sizeOf(i), orientation = way([w, h]);
        const canvas = await html2canvas(sheet, { scale: 2, backgroundColor: Editor.setup.color });
        const front = await Ink.image(i + 1, false);
        if (front) { const ink = new Image(); ink.src = front; await ink.decode(); const g = canvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ink, 0, 0, canvas.width, canvas.height); }
        const height = canvas.height * w / canvas.width, img = canvas.toDataURL('image/jpeg', 0.92);
        for (let top = 0; top < height - 1; top += h) { // an over-long sheet spans several pages
          if (!first) out.addPage([w, h], orientation);
          first = false;
          out.addImage(img, 'JPEG', 0, -top, w, height);
          out.setFont('times'); out.setFontSize(11); out.setTextColor(0);
          const low = h - s.bottom * 5 + 1;
          for (const [x, y, t, align] of [[s.left * 10, s.top * 5 + 1, s.header], [s.left * 10, low, s.footer], [w - s.right * 10, low, PageArt.label(i + 1), 'right']])
            if (t !== '' && PageArt.latin(t)) out.text(String(t), x, y, { align: align || 'left' });
        }
      }
      out.save(name + '.pdf');
    } finally { page.classList.remove('exporting'); page.style.zoom = zoom; PageArt.decorate(); }
  }

  // Word
  const esc = s => s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const hex = c => (c.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join('');
  const isBlock = n => ['P', 'DIV', 'TABLE'].includes(n.nodeName);

  let pictures = [];
  function picture(img) {
    pictures.push(img.getAttribute('src'));
    const n = pictures.length, e = v => Math.round(v * 9525), size = `<wp:extent cx="${e(img.offsetWidth)}" cy="${e(img.offsetHeight)}"/>`;
    const graphic = `<wp:docPr id="${n}" name="Picture ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${e(img.offsetWidth)}" cy="${e(img.offsetHeight)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    if (img.style.position !== 'absolute') return `<w:r><w:drawing><wp:inline>${size}${graphic}</wp:inline></w:drawing></w:r>`;
    const pos = (tag, v) => `<wp:position${tag} relativeFrom="page"><wp:posOffset>${e(v)}</wp:posOffset></wp:position${tag}>`;
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${n}" behindDoc="${img.style.zIndex === '-1' ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${pos('H', img.offsetLeft)}${pos('V', img.offsetTop)}${size}<wp:wrapNone/>${graphic}</wp:anchor></w:drawing></w:r>`;
  }

  const leader = f => ({ '': 'none', '.': 'dot', '_': 'underscore', '-': 'hyphen' })[f];
  function tabStops(nodes, el) {
    const zoom = +Editor.page.style.zoom || 1;
    const left = el.getBoundingClientRect().left + (parseFloat(getComputedStyle(el).paddingLeft) || 0) * zoom;
    const stops = nodes.flatMap(n => n.nodeType !== 1 ? [] : n.matches('.tab') ? [n] : [...n.querySelectorAll('.tab')])
      .filter(t => leader(t.dataset.char || ''))
      .map(t => `<w:tab w:val="left" w:leader="${leader(t.dataset.char || '')}" w:pos="${Math.round((t.getBoundingClientRect().right - left) / zoom * 15)}"/>`);
    return stops.length ? `<w:tabs>${stops.join('')}</w:tabs>` : '';
  }
  function run(node) {
    if (node.nodeName === 'IMG') return picture(node);
    if (node.nodeName === 'BR') return node.nextSibling ? '<w:r><w:br/></w:r>' : '';
    if (node.classList?.contains('tab')) {
      const fill = node.dataset.char || '';
      if (leader(fill)) return '<w:r><w:tab/></w:r>';
      const ctx = document.createElement('canvas').getContext('2d'); // Word has no letter leaders: write the letters
      ctx.font = getComputedStyle(node).font;
      const text = fill.repeat(Math.max(1, Math.floor(node.offsetWidth / ctx.measureText(fill).width)));
      return `<w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
    }
    if (node.nodeType !== 3) return [...node.childNodes].map(run).join('');
    const el = node.parentElement, css = getComputedStyle(el);
    let underline = false, fill = '';
    for (let e = el; e && !e.classList.contains('sheet'); e = e.parentElement) {
      if (e.nodeName === 'U' || e.style.textDecorationLine.includes('underline')) underline = true;
      if (!fill && e.style.backgroundColor && e.style.backgroundColor !== 'transparent') fill = hex(e.style.backgroundColor);
    }
    const font = css.fontFamily.includes('OneStroke') ? 'OneStroke' : css.fontFamily.includes('Consolas') ? 'Consolas' : 'Times New Roman';
    return `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${+css.fontWeight >= 600 ? '<w:b/>' : ''}${css.fontStyle === 'italic' ? '<w:i/>' : ''}<w:color w:val="${hex(css.color)}"/><w:sz w:val="${Math.round(parseFloat(css.fontSize) * 1.5)}"/>${underline ? '<w:u w:val="single"/>' : ''}${fill ? `<w:shd w:val="clear" w:fill="${fill}"/>` : ''}</w:rPr>${node.textContent.split('\t').map(t => `<w:t xml:space="preserve">${esc(t)}</w:t>`).join('<w:tab/>')}</w:r>`;
  }
  function para(nodes, el, breakBefore) {
    const s = el.classList.contains('sheet') ? {} : el.style;
    const align = { center: 'center', right: 'right', end: 'right', justify: 'both' }[s.textAlign || getComputedStyle(el).textAlign] || 'left';
    const tw = v => Math.round((parseFloat(v) || 0) * 20);
    return `<w:p><w:pPr>${breakBefore ? '<w:pageBreakBefore/>' : ''}${tabStops(nodes, el)}<w:spacing w:before="${tw(s.marginTop)}" w:after="${tw(s.marginBottom)}" w:line="${Math.round((+s.lineHeight || 1.5) * 240)}" w:lineRule="auto"/><w:jc w:val="${align}"/></w:pPr>${nodes.map(run).join('')}</w:p>`;
  }
  function blocks(el, width) {
    const out = []; let inline = [];
    const flush = () => { if (inline.length) out.push(para(inline, el)); inline = []; };
    for (const n of el.childNodes) {
      if (n.classList?.contains('pb')) continue;
      if (!isBlock(n)) { inline.push(n); continue; }
      flush();
      if (n.nodeName === 'TABLE') out.push(table(n, width));
      else out.push([...n.children].some(isBlock) ? blocks(n, width) : para([...n.childNodes], n));
    }
    flush();
    return out.join('');
  }
  function table(t, width) {
    const cols = Math.max(...[...t.rows].map(r => r.cells.length)), col = Math.floor(width / cols);
    const widths = [...t.rows[0].cells].map(c => Math.round(c.offsetWidth * 15));
    const side = (c, k) => { const p = 'border' + k[0].toUpperCase() + k.slice(1);
      if (c.style[p + 'Style'] === 'none') return `<w:${k} w:val="nil"/>`;
      const color = c.style[p + 'Color'];
      return `<w:${k} w:val="single" w:sz="${Math.round((parseFloat(c.style[p + 'Width']) || 0.75) * 8)}" w:color="${color.startsWith('rgb') ? hex(color) : 'auto'}"/>`; };
    const borders = ['top','left','bottom','right','insideH','insideV'].map(k => `<w:${k} w:val="single" w:sz="4"/>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${[...t.rows].map(r => `<w:tr>${r.cells[0].style.height ? `<w:trPr><w:trHeight w:val="${Math.round(parseFloat(r.cells[0].style.height) * 567)}"/></w:trPr>` : ''}${[...r.cells].map(c => `<w:tc><w:tcPr><w:tcBorders>${['top','left','bottom','right'].map(k => side(c, k)).join('')}</w:tcBorders></w:tcPr>${blocks(c, col) || '<w:p/>'}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
  }

  // Minimal uncompressed ZIP, which is all a .docx needs.
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = []; let offset = 0;
    const crc = bytes => { let c = -1; for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return (c ^ -1) >>> 0; };
    const head = (len, fields) => { const v = new DataView(new ArrayBuffer(len)); fields.forEach(([at, val, size]) => v['setUint' + size](at, val, true)); return new Uint8Array(v.buffer); };
    for (const [path, text] of Object.entries(files)) {
      const name = enc.encode(path), data = typeof text === 'string' ? enc.encode(text) : text, sum = crc(data);
      const meta = at => [[at, sum, 32], [at + 4, data.length, 32], [at + 8, data.length, 32], [at + 12, name.length, 16]];
      parts.push(head(30, [[0, 0x04034b50, 32], [4, 20, 16], [12, 33, 16], ...meta(14)]), name, data);
      dir.push(head(46, [[0, 0x02014b50, 32], [4, 20, 16], [6, 20, 16], [14, 33, 16], ...meta(16), [42, offset, 32]]), name);
      offset += 30 + name.length + data.length;
    }
    const count = dir.length / 2, size = dir.reduce((n, p) => n + p.length, 0);
    return new Blob([...parts, ...dir, head(22, [[0, 0x06054b50, 32], [8, count, 16], [10, count, 16], [12, size, 32], [16, offset, 32]])],
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  async function docx(name) {
    const s = Editor.setup, mm = v => Math.round(v * 1440 / 25.4);
    const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
    const all = 'xmlns:r="' + rel + '" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    const wrap = list => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list}</Relationships>`;
    const one = (id, kind, target) => `<Relationship Id="${id}" Type="${rel}/${kind}" Target="${target}"/>`;
    const run = t => `<w:r><w:t xml:space="preserve">${esc(String(t))}</w:t></w:r>`;
    const bytes = src => Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));
    const files = {}, links = [], types = [], sheets = [...Editor.page.children];
    pictures = [];
    const layers = [];
    for (let i = 0; i < sheets.length; i++) layers.push([...await Ink.crops(i + 1, true), ...await Ink.crops(i + 1, false)]);
    // One section per page, so each footer can hold its page number as ordinary text.
    const body = sheets.map((sheet, i) => {
      const [w, h] = Editor.sizeOf(i), width = mm(w - (s.left + s.right) * 10), n = i + 1;
      const back = PageArt.patternUrl(w, h);
      let art = '';
      if (back) {
        const emu = v => Math.round(v * 36000), ext = `cx="${emu(w)}" cy="${emu(h)}"`;
        const at = t => `<wp:position${t} relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:position${t}>`;
        art = `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${at('H')}${at('V')}<wp:extent ${ext}/><wp:wrapNone/><wp:docPr id="${900 + n}" name="Pattern"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${900 + n}" name="Pattern"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="r1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${ext}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
        files[`word/media/pattern${n}.png`] = bytes(back);
        files[`word/_rels/header${n}.xml.rels`] = wrap(one('r1', 'image', `media/pattern${n}.png`));
      }
      const number = PageArt.label(n);
      files[`word/header${n}.xml`] = `<w:hdr ${ns} ${all}><w:p>${art}${run(s.header)}</w:p></w:hdr>`;
      files[`word/footer${n}.xml`] = `<w:ftr ${ns}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="${width}"/></w:tabs></w:pPr>${run(s.footer)}<w:r><w:tab/></w:r>${run(number)}</w:p></w:ftr>`;
      for (const [tag, kind] of [['header', 'header'], ['footer', 'footer']]) {
        links.push(one(tag + n, tag, `${tag}${n}.xml`));
        types.push(`<Override PartName="/word/${tag}${n}.xml" ContentType="${type}.${kind}+xml"/>`);
      }
      const sect = `<w:sectPr><w:headerReference w:type="default" r:id="header${n}"/><w:footerReference w:type="default" r:id="footer${n}"/><w:pgSz w:w="${mm(w)}" w:h="${mm(h)}"${w > h ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${mm(s.top * 10)}" w:right="${mm(s.right * 10)}" w:bottom="${mm(s.bottom * 10)}" w:left="${mm(s.left * 10)}" w:header="${mm(s.top * 5)}" w:footer="${mm(s.bottom * 5)}"/></w:sectPr>`;
      let xml = blocks(sheet, width);
      const marks = layers[i].map(({ src, x, y, w: cw, h: ch, behind }, k) => {
        const id = `ink${n}_${k}`, emu = px => Math.round(px * 9525), ext = `cx="${emu(cw)}" cy="${emu(ch)}"`, uid = 2000 + n * 1000 + k;
        files[`word/media/${id}.png`] = bytes(src);
        links.push(one(id, 'image', `media/${id}.png`));
        const at = (t, v) => `<wp:position${t} relativeFrom="page"><wp:posOffset>${emu(v)}</wp:posOffset></wp:position${t}>`;
        return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${5000 + k}" behindDoc="${behind ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${at('H', x)}${at('V', y)}<wp:extent ${ext}/><wp:wrapNone/><wp:docPr id="${uid}" name="${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${uid}" name="${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${ext}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
      }).join('');
      if (marks) {
        if (!xml.startsWith('<w:p>')) xml = '<w:p><w:pPr></w:pPr></w:p>' + xml;
        const cut = xml.indexOf('</w:pPr>') + 8;
        xml = xml.slice(0, cut) + marks + xml.slice(cut);
      }
      if (n === sheets.length) return xml + sect;
      if (!xml.endsWith('</w:p>')) xml += '<w:p><w:pPr></w:pPr></w:p>';
      const at = xml.lastIndexOf('</w:pPr>');
      return xml.slice(0, at) + sect + xml.slice(at);
    }).join('');
    const kind = src => src.startsWith('data:image/jpeg') ? 'jpeg' : 'png';
    pictures.forEach((src, i) => {
      files[`word/media/img${i + 1}.${kind(src)}`] = bytes(src);
      links.push(one('img' + (i + 1), 'image', `media/img${i + 1}.${kind(src)}`));
    });
    download(zip({
      ...files,
      '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${type}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${type}.styles+xml"/><Override PartName="/word/settings.xml" ContentType="${type}.settings+xml"/>${types.join('')}</Types>`,
      '_rels/.rels': wrap(one('r1', 'officeDocument', 'word/document.xml')),
      'word/_rels/document.xml.rels': wrap(one('r1', 'settings', 'settings.xml') + one('r2', 'styles', 'styles.xml') + links.join('')),
      'word/styles.xml': `<w:styles ${ns}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style></w:styles>`,
      'word/settings.xml': `<w:settings ${ns}><w:displayBackgroundShape/></w:settings>`,
      'word/document.xml': `<w:document ${ns} ${all}><w:background w:color="${s.color.slice(1)}"/><w:body>${body}</w:body></w:document>`
    }), name + '.docx');
  }
  return { pdf, docx };
})();
