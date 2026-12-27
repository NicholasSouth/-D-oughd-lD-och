// .docf = JSON: { version: 2, pages: [html], setup }
const Files = (() => {
  const TAGS = new Set('IMG P DIV SPAN BR B I U STRONG EM FONT TABLE TBODY TR TD HR'.split(' '));
  const ATTRS = new Set(['style', 'face', 'color', 'size', 'src']);
  // A .docf can come from anyone, so strip anything that could run or load.
  function clean(html) {
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    body.querySelectorAll('*').forEach(n => {
      if (!TAGS.has(n.tagName) || (n.tagName === 'IMG' && !/^data:image\/(png|jpeg);base64,/.test(n.getAttribute('src')))) return n.remove();
      const tab = n.tagName === 'SPAN' && n.getAttribute('class') === 'tab';
      [...n.attributes].forEach(a => {
        if (!(ATTRS.has(a.name) || (a.name === 'data-cont' && n.tagName === 'P') || (tab && ['class', 'contenteditable', 'data-fill', 'data-char', 'data-stops'].includes(a.name))) || /url\(|\\/i.test(a.value)) n.removeAttribute(a.name);
      });
    });
    return body.innerHTML;
  }
  function cleanSetup(s = {}) {
    const out = {};
    if (s.size === 'Custom' || Object.hasOwn(Editor.SIZES, s.size)) out.size = s.size;
    for (const k of ['width','height']) if (s[k] >= 50 && s[k] <= 2000) out[k] = +s[k];
    if (['portrait', 'landscape'].includes(s.orientation)) out.orientation = s.orientation;
    if (/^#[0-9a-f]{6}$/i.test(s.color)) out.color = s.color;
    for (const k of ['top','right','bottom','left']) if (Number.isFinite(s[k]) && s[k] >= 0) out[k] = s[k];
    if (['none', 'lines', 'grid', 'dots'].includes(s.pattern)) out.pattern = s.pattern;
    for (const k of ['patRows','patCols']) if (s[k] >= 1 && s[k] <= 200) out[k] = Math.round(s[k]);
    if (/^#[0-9a-f]{6}$/i.test(s.patColor)) out.patColor = s.patColor;
    for (const k of ['header','footer']) if (typeof s[k] === 'string') out[k] = s[k].slice(0, 200);
    if (typeof s.numbers === 'boolean') out.numbers = s.numbers;
    if (Array.isArray(s.sets)) out.sets = s.sets.filter(x => x && x.from >= 1 && Number.isFinite(x.start) && (!x.to || x.to >= x.from)).map(x => ({ from: +x.from, to: +x.to || null, start: +x.start }));
    if (Array.isArray(s.turned)) out.turned = s.turned.filter(n => Number.isInteger(n) && n > 0);
    const hex = c => /^#[0-9a-f]{6}$/i.test(c);
    const valid = o => o && ['pen','hi','line','rect','oval'].includes(o.t) && Array.isArray(o.pts) && o.pts.length && o.pts.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      && o.size > 0 && o.size <= 200 && hex(o.color) && o.op >= 0 && o.op <= 1 && ['round','square'].includes(o.cap);
    out.draw = Object.fromEntries(Object.entries(s.draw || {}).filter(([n, v]) => +n >= 1 && +n <= 2000 && Array.isArray(v)).map(([n, v]) => [+n, v.filter(valid).map(o => ({ t: o.t, pts: o.pts.map(p => [p[0], p[1]]), size: +o.size, color: o.color, op: +o.op, cap: o.cap, behind: !!o.behind }))]));
    const g = s.grid;
    if (g && g.rows >= 1 && g.rows <= 200 && g.cols >= 1 && g.cols <= 200) out.grid = { on: !!g.on, rows: Math.round(g.rows), cols: Math.round(g.cols) };
    return out;
  }
  return {
    data: () => ({ version: 2, pages: (() => { const all = Editor.page.cloneNode(true); Editor.unflow(all); return [...all.children]; })().map(s => { const c = s.cloneNode(true); c.querySelectorAll('.pb,.selected').forEach(n => n.classList.contains('pb') ? n.remove() : n.removeAttribute('class')); return c.innerHTML; }), setup: { ...Editor.setup } }),
    save(name) {
      const data = JSON.stringify(this.data());
      const a = UI.el('a', { href: URL.createObjectURL(new Blob([data])), download: name + '.docf' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      Editor.dirty = false;
      Autosave.now();
    },
    async open(file) {
      this.apply(JSON.parse(await file.text()));
    },
    apply(d) {
      // Version 1 marked page breaks with <hr>.
      const pages = d.version === 1 && typeof d.html === 'string' ? d.html.split(/<hr[^>]*>/i) : d.version === 2 && d.pages;
      if (!Array.isArray(pages) || !pages.every(p => typeof p === 'string')) throw new Error('Not a .docf file');
      Editor.load(pages.map(clean), cleanSetup(d.setup));
    }
  };
})();
