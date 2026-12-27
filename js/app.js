// Lays out the ribbon and connects it to the editor.
(() => {
  const { button: btn, tool: tool_, more, icon, select, input, row, section, colorPicker } = UI;
  const $ = id => document.getElementById(id);
  const file = $('file');
  const name = UI.el('input', { id: 'name', type: 'text', value: 'Untitled', ariaLabel: 'File name' });
  const fileName = () => name.value.trim() || 'Untitled';
  const discardOk = async () => !Editor.dirty || UI.dialog('Discard unsaved changes?', 'Discard', 'Keep editing');
  const run = cmd => () => Editor.run(cmd);
  const paste = async () => {
    try { Editor.run('insertText', await navigator.clipboard.readText()); }
    catch { UI.dialog('Your browser blocked the Paste button. Press Ctrl+V instead.'); }
  };
  let ready = false;
  const pictureFile = UI.el('input', { type: 'file', accept: 'image/*' });
  pictureFile.onchange = () => { if (pictureFile.files[0]) Picker.insert(pictureFile.files[0]); pictureFile.value = ''; };
  const margin = (top, bottom, left, right) => ({ top, bottom, left, right });
  const MARGINS = { Normal: margin(2, 2, 2.5, 2), Narrow: margin(1.27, 1.27, 1.27, 1.27), Moderate: margin(2.54, 2.54, 1.91, 1.91), Wide: margin(2.54, 2.54, 5.08, 5.08) };
  const marks = () => {
    const b = btn('¶', () => b.setAttribute('aria-pressed', Marks.toggle()), 'Show or hide ¶');
    b.setAttribute('aria-pressed', Marks.on);
    b.classList.add('glyph');
    return b;
  };
  const autoButton = () => {
    const b = btn('', () => { Autosave.set({ on: !Autosave.prefs.on }); sync(); });
    const sync = () => { b.textContent = Autosave.prefs.on ? 'On' : 'Off'; b.setAttribute('aria-pressed', Autosave.prefs.on); };
    sync();
    return b;
  };

  const field = (label, type, key, fix = v => v) => input(label, type, Editor.setup[key], v => Editor.setPage({ [key]: fix(v) }));
  const clamp = (lo, hi) => v => Math.min(hi, Math.max(lo, Math.round(+v) || lo));

  function numberPanel() {
    const list = UI.el('div', { className: 'body' });
    const on = UI.el('input', { type: 'checkbox', checked: Editor.setup.numbers });
    const add = (set = { from: 1, to: null, start: 1 }) => {
      const boxes = [set.from, set.to ?? '', set.start].map(value => UI.el('input', { type: 'number', min: 0, value }));
      const line = UI.row(UI.field('From page', boxes[0]), UI.field('To page', boxes[1]), UI.field('First number', boxes[2]), UI.button('Remove', () => line.remove()));
      line.boxes = boxes; list.append(line);
    };
    Editor.setup.sets.forEach(add);
    const apply = () => {
      const sets = [...list.children].map(l => ({ from: +l.boxes[0].value, to: +l.boxes[1].value || null, start: +l.boxes[2].value })).sort((a, b) => a.from - b.from);
      if (sets.some(s => !(s.from >= 1) || (s.to && s.to < s.from))) return UI.dialog('Each range needs a From page of 1 or more, and a To page not before it.');
      if (sets.some((s, i) => i && s.from <= (sets[i - 1].to || Infinity))) return UI.dialog('Two ranges overlap.');
      Editor.setPage({ numbers: on.checked, sets }); d.close_();
    };
    const d = Panel('Page numbers', UI.field('Show page numbers', on),
      UI.el('p', { textContent: 'With no ranges, every page is numbered from 1. Leave "To page" blank for "to the end".' }),
      list, UI.row(UI.button('Add range', () => add()), UI.button('Apply', apply)));
  }
  const paragraphPanel = () => Panel('Paragraph',
    Live.input('Line spacing', 'spacing', v => Editor.paragraph('lineHeight', Math.max(1, v || 1.5))),
    Live.input('Space before (pt)', 'before', v => Editor.paragraph('marginTop', v + 'pt')),
    Live.input('Space after (pt)', 'after', v => Editor.paragraph('marginBottom', v + 'pt')),
    input('Tab length (cm)', 'number', Tabs.prefs.cm, v => Tabs.set({ cm: v })),
    input('Tab fill (blank, . _ or letters)', 'text', Tabs.prefs.fill, v => Tabs.set({ fill: v.trim().slice(0, 10) })));
  function tablePanel() {
    const rows = UI.el('input', { type: 'number', min: 1, value: 2 }), cols = rows.cloneNode();
    cols.value = 3;
    const d = Panel('Insert table', UI.field('Rows', rows), UI.field('Columns', cols),
      UI.row(UI.button('Insert', () => { d.close_(); Editor.table(+rows.value, +cols.value); })));
  }
  const tableOptions = () => Panel('Borders and AutoFit',
    UI.row(btn('AutoFit contents', Table.fitContents), btn('AutoFit window', Table.fitWindow), btn('Auto width', Table.autoWidth), btn('Auto height', Table.autoHeight)),
    select('Borders', [['Choose', ''], ...Table.kinds.map(k => [k, k])], v => { if (v) Table.borders(v); }),
    input('Thickness (pt)', 'number', Table.line.width, v => Table.style({ width: v })),
    colorPicker('pen', 'Border color', Table.line.color, v => Table.style({ color: v })));
  const headerPanel = () => Panel('Header and footer', field('Header', 'text', 'header', v => v.slice(0, 200)), field('Footer', 'text', 'footer', v => v.slice(0, 200)));
  const patternPanel = () => Panel('Page pattern',
    select('Style', [['None','none'],['Lines','lines'],['Grid','grid'],['Dots','dots']], v => Editor.setPage({ pattern: v }), Editor.setup.pattern),
    field('Rows', 'number', 'patRows', clamp(1, 200)), field('Columns', 'number', 'patCols', clamp(1, 200)),
    colorPicker('pen', 'Pattern color', Editor.setup.patColor, v => Editor.setPage({ patColor: v })));
  function sizePanel() {
    const s = Editor.setup, base = () => s.size === 'Custom' ? [Editor.setup.width, Editor.setup.height] : Editor.SIZES[Editor.setup.size];
    Panel('Page size',
      select('Size', [...Object.keys(Editor.SIZES), 'Custom'].map(v => [v, v]), v => { Editor.setPage({ size: v }); sizePanel(); }, s.size),
      ...['width','height'].map((k, i) => input(k + ' (mm)', 'number', base()[i], v => {
        const [width, height] = base();
        Editor.setPage({ size: 'Custom', width, height, [k]: Math.min(2000, Math.max(50, +v || 210)) }); sizePanel();
      })));
  }

  function drawTab() {
    const { tool } = Ink.state, p = Ink.prefs[tool], g = Editor.setup.grid;
    const toggle = (name, label, on, click) => { const b = icon(name, label, click, label); b.setAttribute('aria-pressed', on); return b; };
    const number = (label, value, lo, hi, save) => input(label, 'number', value, v => save(Math.min(hi, Math.max(lo, +v || lo))));
    const grid = patch => Editor.setPage({ grid: { ...Editor.setup.grid, ...patch } });
    return [
      section('Tools', row(...[[null,'type','Type'],['select','select','Select'],['lasso','lasso','Lasso'],['pen','pen','Pen'],['hi','marker','Highlighter'],['erase','eraser','Eraser'],['stroke','strokeErase','Stroke eraser']]
        .map(([t, i, label]) => toggle(i, label, tool === t, () => { Ink.use(t); build('Draw'); })))),
      ...(p ? [section('Tool settings',
        row(number('Size', p.size, 1, 100, v => p.size = v), select('Tip', [['Round','round'],['Square','square']], v => p.cap = v, p.cap)),
        ...(p.color ? [row(colorPicker('color', 'Ink color', p.color, v => p.color = v), ...(tool === 'hi' ? [number('Opacity %', p.op * 100, 5, 100, v => p.op = v / 100)] : []))] : []))] : []),
      section('Objects', row(select('Layer', [['In front of text', ''], ['Behind text', '1']], v => Ink.layer(!!v), Ink.state.behind ? '1' : '')),
        row(tool_('copy', 'Copy', () => Ink.copyObjects()), tool_('paste', 'Paste', Ink.pasteObjects), tool_('trash', 'Delete', Ink.remove))),
      section('Shapes', row(toggle('shapes', 'Auto shapes', Ink.state.auto, () => { Ink.state.auto = !Ink.state.auto; build('Draw'); }))),
      more(section('Drawing grid', row(toggle('grid', 'Grid', g.on, () => { grid({ on: !g.on }); build('Draw'); }))), 'Grid size',
        () => Panel('Grid size', number('Rows', Editor.setup.grid.rows, 1, 200, v => grid({ rows: Math.round(v) })), number('Columns', Editor.setup.grid.cols, 1, 200, v => grid({ cols: Math.round(v) }))))
    ];
  }

  async function editWord(f) {
    const converted = await DocxImport.read(f);
    if (!(await discardOk())) return;
    Viewer.close(); Files.apply(converted); DocxImport.fitTabs();
    name.value = f.name.replace(/\.docx$/i, ''); Editor.dirty = true; build();
  }

  function liveOrientation() {
    const field = select('All pages', [['Portrait','portrait'],['Landscape','landscape'],['Mixed','']], v => { if (v) Editor.setPage({ orientation: v, turned: [] }); });
    const menu = field.matches('select') ? field : field.querySelector('select');
    menu.dataset.live = 'orientation';
    menu.value = Live.orientation();
    return field;
  }
  function liveFont() {
    const field = select('', [['Times New Roman', 'Times New Roman'], ['Consolas', 'Consolas'], ['OneStroke', 'OneStroke']], v => Editor.run('fontName', v));
    (field.matches('select') ? field : field.querySelector('select')).dataset.live = 'font';
    return field;
  }

  function build(tab = 'Home') {
    const s = Editor.setup;
    const opts = list => list.map(v => [v, v]);
    const stack = (...n) => UI.el('div', { className: 'body' }, n);
    UI.tabs($('tabs'), $('ribbon'), {
      File: [section('Document',
        row(icon('file', 'New', async () => { if (await discardOk()) { name.value = 'Untitled'; Editor.load(); build();
  Autosave.start(fileName, restored => { name.value = restored; build(); }); } }, 'New'),
          icon('open', 'Open .docf', () => file.click(), 'Open'),
          icon('save', 'Save (Ctrl+S)', () => Files.save(fileName()), 'Save'),
          icon('pdf', 'Export as PDF', () => Exporter.pdf(fileName()).catch(e => UI.dialog(e.message)), 'Export PDF'),
          icon('word', 'Export as Word', () => Exporter.docx(fileName()), 'Export Word'))),
        section('Import', row(
          icon('find', 'View a PDF (read only)', () => DropPanel('View PDF', '.pdf', Viewer.open), 'View PDF'),
          icon('word', 'View a Word file (read only)', () => DropPanel('View Word', '.docx', Viewer.open), 'View Word'),
          icon('type', 'Turn a Word file into an editable document', () => DropPanel('Edit Word', '.docx', editWord), 'Edit Word'))),
        section('App font', select('', [['Consolas', 'consolas'], ['OneStroke', 'onestroke']], Theme.setFont, document.documentElement.dataset.font)),
        section('Autosave', row(autoButton()), row(input('Every (min)', 'number', Autosave.prefs.minutes, v => Autosave.set({ minutes: v }))))],
      Home: [
        section('Clipboard', row(icon('paste', 'Paste', paste, 'Paste'), stack(icon('cut', 'Cut', run('cut')), icon('copy', 'Copy', run('copy'))))),
        section('Font',
          row(liveFont(),
            Live.input('', 'size', v => { if (v > 0) Editor.fontSize(v); }), icon('clear', 'Clear formatting', Editor.clear)),
          row(btn('B', run('bold'), 'Bold (Ctrl+B)'), btn('I', run('italic'), 'Italic (Ctrl+I)'), btn('U', run('underline'), 'Underline (Ctrl+U)'),
            colorPicker('pen', 'Highlight', '#fff3a3', v => Editor.run('hiliteColor', v)),
            colorPicker('color', 'Font color', '#c00000', v => Editor.run('foreColor', v)))),
        more(section('Paragraph',
          row(icon('left', 'Align left', run('justifyLeft')), icon('center', 'Center', run('justifyCenter')),
            icon('right', 'Align right', run('justifyRight')), icon('justify', 'Justify', run('justifyFull'))),
          row(marks())), 'Line spacing, paragraph spacing and tabs', paragraphPanel),
        section('Editing', row(tool_('find', 'Find', Finder.open, 'Find (Ctrl+F)')), row(tool_('replace', 'Replace', Finder.open, 'Replace (Ctrl+H)')))],
      Insert: [
        section('Pages', row(icon('page', 'Page break (Ctrl+Enter)', Editor.pageBreak, 'Page break'), icon('header', 'Header and footer', headerPanel, 'Header'))),
        section('Table', row(icon('table', 'Insert table', tablePanel, 'Table'))),
        more(section('Rows, columns and cell size (cm)', UI.el('div', { className: 'cells' }, [
          tool_('rowAdd', 'Add row', Table.addRow), tool_('rowDel', 'Delete row', Table.deleteRow), Live.input('Column', 'column', Table.colWidth),
          tool_('colAdd', 'Add column', Table.addColumn), tool_('colDel', 'Delete column', Table.deleteColumn), Live.input('Row', 'row', Table.rowHeight)])), 'Borders and AutoFit', tableOptions),
        section('Picture', row(icon('picture', 'Picture from file', () => pictureFile.click(), 'Picture'),
          ...[['inline', 'Inline'], ['behind', 'Behind text'], ['front', 'In front']].map(([m, t]) => icon(m, t, () => Picker.wrap(m), t)))),
        section('Picture size (cm)', row(Live.input('Width', 'imgW', v => Picker.size(v, 0))), row(Live.input('Height', 'imgH', v => Picker.size(0, v))))],
      Draw: drawTab(),
      Layout: [
        more(section('Page',
          row(icon('size', 'Page size', sizePanel, 'Size'), icon('turn', 'Turn this page only', Editor.turnPage, 'Turn page'),
            UI.el('div', { className: 'body' }, [liveOrientation(),
              row(colorPicker('color', 'Page color', s.color, v => Editor.setPage({ color: v })), UI.el('span', { textContent: 'Page color' }))]))), 'Page size', sizePanel),
        section('Margins (cm)', ...[['top','bottom'],['left','right']].map(pair => row(...pair.map(k =>
          Live.input(k[0].toUpperCase() + k.slice(1), k, v => Editor.setPage({ [k]: Math.max(0, v) })))))),
        section('Margin presets', select('', [['Choose',''], ...opts(Object.keys(MARGINS))], v => { if (v) { Editor.setPage(MARGINS[v]); Live.sync(); } })),
        section('Design', row(icon('pattern', 'Page pattern', patternPanel, 'Pattern'), icon('number', 'Page numbers', numberPanel, 'Numbers')))]
    }, tab);
  }

  function ruler() {
    const s = Editor.setup;
    const [w] = Editor.sizeOf(Editor.current());
    const bar = $('ruler');
    bar.style.width = w + 'mm';
    bar.style.setProperty('--ml', s.left + 'cm');
    bar.style.setProperty('--mr', s.right + 'cm');
    const count = Math.max(0, Math.floor(w / 10 - s.left - s.right));
    bar.replaceChildren(...Array.from({ length: count }, (_, i) => {
      const n = UI.el('span', { textContent: i + 1 });
      n.style.left = (s.left + i + 1) + 'cm';
      return n;
    }));
    PageArt.ruler(bar, w);
  }

  let pending = false, counting;
  const count = () => $('words').textContent = `Pages: ${Editor.page.children.length}, Words: ${Editor.page.innerText.trim().split(/\s+/).filter(Boolean).length}`;
  Editor.onChange = () => {
    if (!ready) return;
    clearTimeout(counting); counting = setTimeout(count, 400); // counting reads the whole document
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { // at most once per screen frame
      pending = false;
      ruler(); PageArt.decorate(); Live.sync(); Ink.render(); Marks.draw(); Finder.refresh();
    });
  };
  let folding = null;
  const showRibbon = show => {
    const ribbon = $('ribbon');
    if ((hide.getAttribute('aria-pressed') !== 'true') === show) return;
    hide.setAttribute('aria-pressed', !show); // also turns the arrow
    folding?.cancel(); ribbon.hidden = false;
    const open = { height: ribbon.offsetHeight + 'px', opacity: 1 };
    const shut = { height: '0px', paddingTop: 0, paddingBottom: 0, marginTop: `-${getComputedStyle(ribbon.parentElement).rowGap}`, opacity: 0 };
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    ribbon.style.overflow = 'hidden';
    folding = ribbon.animate(show ? [shut, open] : [open, shut], { duration: still ? 0 : 320, easing: 'cubic-bezier(.2,.9,.3,1)' });
    folding.onfinish = () => { ribbon.hidden = !show; ribbon.style.overflow = ''; };
  };
  const hide = icon('chevron', 'Hide or show the ribbon', () => showRibbon(hide.getAttribute('aria-pressed') === 'true'));
  hide.id = 'hideRibbon'; hide.setAttribute('aria-pressed', false);
  $('top').prepend(UI.el('a', { className: 'brand', href: 'index.html', textContent: "D'oughd'lD'och", title: 'About this website', onclick: e => { e.preventDefault(); about(); } }), name);
  $('top').append(Theme.controls(), hide);
  $('tabs').addEventListener('click', e => { if (e.target.textContent !== 'Draw') Ink.use(null); showRibbon(true); });
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      if (/\.(docx|pdf)$/i.test(f.name)) await Viewer.open(f);
      else if (await discardOk()) { Viewer.close(); await Files.open(f); name.value = f.name.replace(/\.docf$/i, ''); build(); }
    } catch (e) { UI.dialog(e.message || 'Could not open this file.'); }
    file.value = '';
  };
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); Files.save(fileName()); }
    if ((e.ctrlKey || e.metaKey) && ['f', 'h'].includes(e.key.toLowerCase())) { e.preventDefault(); Finder.open(); }
  });
  const setZoom = percent => { // zooms the page only, never the whole site
    const z = Math.round(Math.min(200, Math.max(25, percent)));
    $('zoom').value = z; $('zoomValue').value = z;
    Editor.page.style.zoom = z / 100; $('viewer').style.zoom = z / 100; $('ruler').style.zoom = z / 100; Marks.draw(); Picker.place(); Ink.render();
  };
  $('zoom').oninput = e => setZoom(+e.target.value);
  $('zoomOut').onclick = () => setZoom(+$('zoom').value - 10);
  $('zoomIn').onclick = () => setZoom(+$('zoom').value + 10);
  $('zoomValue').onchange = e => setZoom(+e.target.value || 100); // out-of-range values are clamped to 50–200
  let exact = 100; // keeps small pinch steps from being lost to rounding
  addEventListener('wheel', e => { // a touchpad pinch arrives as Ctrl + wheel
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (Math.abs(exact - $('zoom').value) > 1) exact = +$('zoom').value;
    exact = Math.min(200, Math.max(25, exact * Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) / 300)));
    setZoom(exact);
  }, { passive: false });
  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || !['+', '=', '-', '0'].includes(e.key)) return;
    e.preventDefault();
    setZoom(e.key === '0' ? 100 : +$('zoom').value + (e.key === '-' ? -10 : 10));
  });
  addEventListener('beforeunload', e => { if (Editor.dirty) e.preventDefault(); });
  const toggles = { 'Bold (Ctrl+B)': 'bold', 'Italic (Ctrl+I)': 'italic', 'Underline (Ctrl+U)': 'underline' };
  document.addEventListener('selectionchange', () => Object.entries(toggles).forEach(([title, cmd]) =>
    document.querySelector(`[title="${title}"]`)?.setAttribute('aria-pressed', document.queryCommandState(cmd))));
  ready = true;
  Editor.load(); build();
})();

// The pill that glides between ribbon tab names.
(() => {
  const head = document.querySelector('header'), tabs = document.getElementById('tabs');
  const pill = UI.el('span', { id: 'tabpill', ariaHidden: 'true' });
  head.append(pill);
  const move = () => {
    const on = tabs.querySelector('[aria-selected="true"]'), box = on?.getBoundingClientRect();
    pill.hidden = !box?.width;
    if (pill.hidden) return;
    const base = head.getBoundingClientRect();
    Object.assign(pill.style, { width: box.width + 'px', height: box.height + 'px', transform: `translate(${box.left - base.left}px, ${box.top - base.top}px)` });
  };
  new MutationObserver(move).observe(tabs, { childList: true, subtree: true, attributes: true });
  new ResizeObserver(move).observe(head);
  document.fonts?.ready.then(move);
  move();
})();

// With pages side by side, the ruler sits over the page that holds the cursor.
(() => {
  const ruler = document.getElementById('ruler'), page = Editor.page;
  let current = null, queued = false;
  const place = () => {
    queued = false;
    const node = getSelection().anchorNode, el = node?.nodeType === 1 ? node : node?.parentElement;
    if (el && page.contains(el)) current = el.closest('.sheet') || current;
    const sheet = current?.isConnected ? current : page.firstElementChild;
    if (!sheet) return;
    if (ruler.dataset.page !== String([...page.children].indexOf(sheet))) { ruler.dataset.page = [...page.children].indexOf(sheet); Editor.onChange(); }
    ruler.style.translate = '';
    const a = sheet.getBoundingClientRect(), b = ruler.getBoundingClientRect(), zoom = +page.style.zoom || 1;
    ruler.style.translate = `${(a.left + a.width / 2 - b.left - b.width / 2) / zoom}px 0`;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => requestAnimationFrame(place)); } };
  document.addEventListener('selectionchange', queue);
  new ResizeObserver(queue).observe(page);
  new ResizeObserver(queue).observe(ruler);
  document.getElementById('zoom').addEventListener('input', queue);
})();

// The ribbon animates only when you change tab or show it, not each time it refreshes.
(() => {
  const ribbon = document.getElementById('ribbon'), tabs = document.getElementById('tabs');
  const chosen = () => tabs.querySelector('[aria-selected="true"]')?.textContent;
  const play = name => { ribbon.classList.remove('enter', 'unfold'); void ribbon.offsetWidth; ribbon.classList.add(name); };
  let last = chosen(), timer;
  const run = name => { play(name); clearTimeout(timer); timer = setTimeout(() => ribbon.classList.remove(name), 700); };
  tabs.addEventListener('click', () => requestAnimationFrame(() => { if (chosen() !== last) { last = chosen(); run('enter'); } }));
})();

(() => {
  const change = Editor.setPage;
  Editor.setPage = patch => {
    if (!['turned', 'size', 'orientation', 'width', 'height'].some(k => k in patch)) return change(patch);
    const boxes = () => [...Editor.page.children].map(s => s.getBoundingClientRect());
    const old = boxes(), result = change(patch), now = boxes();
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return result;
    now.forEach((to, i) => {
      const from = old[i];
      if (!from || (Math.abs(from.width - to.width) < 1 && Math.abs(from.height - to.height) < 1) || to.top > innerHeight) return;
      const ghost = UI.el('div', { className: 'ghost' }), sheet = Editor.page.children[i];
      const at = r => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
      document.body.append(ghost);
      sheet.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: 520 }); // fade only: the page is never scaled
      ghost.animate([{ ...at(from), opacity: 1 }, { ...at(to), opacity: 1, offset: 0.8 }, { ...at(to), opacity: 0 }], { duration: 520, easing: 'cubic-bezier(.3,1.2,.5,1)' }).onfinish = () => ghost.remove();
    });
    return result;
  };
})();

// Credits, opened by clicking the website name.
function about() {
  const libraries = [
    ['html2canvas', 'niklasvh/html2canvas', 'PDF export', 'MIT'],
    ['jsPDF', 'parallax/jsPDF', 'PDF export', 'MIT'],
    ['JSZip', 'Stuk/jszip', 'reading Word files', 'MIT or GPLv3'],
    ['PDF.js', 'mozilla/pdf.js', 'viewing PDFs', 'Apache 2.0'],
    ['docx-preview', 'VolodymyrBaydalka/docxjs', 'viewing Word files', 'Apache 2.0']
  ].map(([name, repo, use, license]) => UI.el('p', {}, [
    UI.el('a', { href: 'https://github.com/' + repo, target: '_blank', rel: 'noopener', textContent: name }), ` for ${use}, ${license}`]));
  Panel("D'oughd'lD'och", UI.el('p', { textContent: 'Version 1.0' }),
    UI.el('p', { textContent: 'Intellectual property of Nguyen Thien Nhan, HCMUTE-24110114' }),
    UI.el('h3', { textContent: 'Third-party libraries' }), ...libraries).classList.add('about');
}

// The logo beside the website name: click to see it large and download it.
(() => {
  const picture = () => UI.el('img', { src: 'icon.png', alt: '' });
  const logo = UI.button('', () => {
    const link = UI.el('a', { href: 'icon.png', download: 'doughdldoch-icon.png', target: '_blank', className: 'accent download', textContent: 'Download' });
    const panel = Panel("D'oughd'lD'och", picture(), UI.el('div', { className: 'row' }, [link]));
    panel.classList.add('logo');
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const from = logo.getBoundingClientRect(), to = panel.getBoundingClientRect(); // grow out of the small logo
    panel.animate([{ translate: `${from.left + from.width / 2 - to.left - to.width / 2}px ${from.top + from.height / 2 - to.top - to.height / 2}px`, scale: from.width / to.width, opacity: 0 },
      { translate: '0px 0px', scale: 1, opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.3,.5,1)' });
  }, 'Show the logo');
  logo.id = 'logo';
  logo.ariaLabel = 'Show the logo';
  logo.append(picture());
  document.querySelector('#top .brand').before(logo);
})();

// A web font arrives after the first layout, so lay the pages out again when it does.
document.fonts?.load('13px OneStroke').then(() => { Editor.reflow(); Editor.onChange(); }).catch(() => {});
