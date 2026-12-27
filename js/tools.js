// Show ¶, find and replace, autosave. None of them add markup to the document.
const textNodes = root => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) out.push(w.currentNode); return out; };
const rangeOf = (a, i, b, j) => { const r = document.createRange(); r.setStart(a, i); r.setEnd(b, j); return r; };

const Marks = (() => {
  const layer = UI.el('div', { id: 'marks' }); let on = false, queued = false;
  const paint = () => {
    queued = false; layer.replaceChildren();
    const zoom = +Editor.page.style.zoom || 1;
    Editor.page.querySelectorAll('.pb').forEach(m => { // sit at the end of the last line, taking no space
      m.removeAttribute('style');
      const p = m.previousElementSibling;
      if (p?.tagName !== 'P') return;
      const r = document.createRange(); r.selectNodeContents(p);
      const box = p.getBoundingClientRect(), line = [...r.getClientRects()].pop() || box, sheet = m.parentElement.getBoundingClientRect();
      const x = (line.right - sheet.left) / zoom;
      Object.assign(m.style, { position: 'absolute', translate: '0 -50%', left: x + 'px', top: ((line.top + line.bottom) / 2 - sheet.top) / zoom + 'px',
        width: Math.max(120, sheet.width / zoom - x - 8) + 'px' });
    });
    if (!on) return;
    const main = layer.parentElement, base = main.getBoundingClientRect();
    const view = main.getBoundingClientRect(), left = main.scrollLeft, top = main.scrollTop, found = [];
    const put = (text, x, rect, centred) => { // middle of the line, scaled with that text
      const m = UI.el('span', { textContent: text });
      Object.assign(m.style, { left: x - base.left + left + 'px', top: rect.top + rect.height / 2 - base.top + top + 'px',
        fontSize: Math.max(8, rect.height * 0.8) + 'px', translate: centred ? '-50% -50%' : '0 -50%' });
      found.push(m);
    };
    for (const sheet of Editor.page.children) {
      const seen = sheet.getBoundingClientRect();
      if (seen.bottom < view.top || seen.top > view.bottom) continue;
      for (const n of textNodes(sheet)) for (const hit of n.data.matchAll(/[ \u00a0\t]/g)) {
        const r = rangeOf(n, hit.index, n, hit.index + 1).getBoundingClientRect();
        if (r.width && r.bottom > view.top && r.top < view.bottom) put(hit[0] === '\t' ? '→' : '·', r.left + r.width / 2, r, true);
      }
      sheet.querySelectorAll('.tab').forEach(t => { const r = t.getBoundingClientRect(); put('→', r.left + r.width / 2, r, true); });
      sheet.querySelectorAll('p').forEach(p => {
        if (p.nextElementSibling?.classList.contains('pb')) return;
        const r = document.createRange(); r.selectNodeContents(p);
        const last = [...r.getClientRects()].pop(), box = p.getBoundingClientRect();
        put('¶', last ? last.right : box.left, last || box, false);
      });
    }
    layer.append(...found);
  };
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  document.querySelector('main').append(layer);
  document.querySelector('main').addEventListener('scroll', () => { if (on) draw(); }, { passive: true });
  new ResizeObserver(draw).observe(Editor.page);
  return { draw, toggle() { on = !on; Editor.page.classList.toggle('marks', on); draw(); return on; }, get on() { return on; } };
})();

const Finder = (() => {
  let hits = [], at = 0; const opt = { matchCase: false, wholeWord: false };
  const find = UI.el('input', { type: 'text', placeholder: 'Find', ariaLabel: 'Find' });
  const swap = UI.el('input', { type: 'text', placeholder: 'Replace with', ariaLabel: 'Replace with' });
  const count = UI.el('span');
  const isWord = c => /[\p{L}\p{N}_]/u.test(c || '');
  function search() {
    hits = [];
    const fold = s => { s = s.replace(/\u00a0/g, ' '); return opt.matchCase ? s : s.toLowerCase(); };
    const q = fold(find.value);
    if (q && !bar.hidden) for (const block of Editor.page.querySelectorAll('p,td,div')) {
      if (block.querySelector('p,td,div')) continue; // innermost blocks only
      const nodes = textNodes(block), text = fold(nodes.map(n => n.data).join(''));
      const point = (pos, end) => { for (const n of nodes) { if (pos < n.length || (end && pos === n.length)) return [n, pos]; pos -= n.length; } };
      for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + q.length)) {
        if (opt.wholeWord && (isWord(text[i - 1]) || isWord(text[i + q.length]))) continue;
        hits.push(rangeOf(...point(i), ...point(i + q.length, true)));
      }
    }
    at = Math.min(at, Math.max(0, hits.length - 1));
    show();
  }
  function show() {
    count.textContent = hits.length ? `${at + 1} of ${hits.length}` : 'No matches';
    if (!window.Highlight) return;
    CSS.highlights.set('find', new Highlight(...hits));
    CSS.highlights.set('current', new Highlight(...hits.slice(at, at + 1)));
  }
  const go = step => {
    if (!hits.length) return;
    at = (at + step + hits.length) % hits.length; show();
    hits[at].startContainer.parentElement.scrollIntoView({ block: 'center' });
  };
  const write = range => { // execCommand keeps the replacement undoable
    Editor.page.focus(); getSelection().removeAllRanges(); getSelection().addRange(range);
    document.execCommand(swap.value ? 'insertText' : 'delete', false, swap.value);
  };
  const one = () => { if (hits[at]) { write(hits[at]); search(); } };
  const all = () => { search(); [...hits].reverse().forEach(write); search(); };
  const toggle = (label, key) => { const b = UI.button(label, () => { opt[key] = !opt[key]; b.setAttribute('aria-pressed', opt[key]); search(); }); return b; };
  const bar = UI.el('div', { className: 'card row findbar', hidden: true }, [find, swap, count,
    UI.button('Previous', () => go(-1)), UI.button('Next', () => go(1)), UI.button('Replace', one), UI.button('Replace all', all),
    toggle('Match case', 'matchCase'), toggle('Whole word', 'wholeWord'), UI.button('Close', () => {
      const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
      bar.style.overflow = 'hidden'; bar.inert = true;
      bar.animate([{ height: bar.offsetHeight + 'px', opacity: 1 },
        { height: '0px', opacity: 0, paddingTop: 0, paddingBottom: 0, marginTop: `-${getComputedStyle(bar.parentElement).rowGap === 'normal' ? '0px' : getComputedStyle(bar.parentElement).rowGap}` }],
        { duration: still ? 0 : 180, easing: 'ease-out' }).onfinish = () => { bar.hidden = true; bar.inert = false; bar.style.overflow = ''; search(); };
    })]);
  find.oninput = () => { at = 0; search(); };
  find.onkeydown = e => { if (e.key === 'Enter') go(e.shiftKey ? -1 : 1); };
  document.querySelector('header').append(bar);
  return { open() { if (!bar.hidden) bar.animate([{ scale: 1 }, { scale: 1.04 }, { scale: 1 }], 220); bar.hidden = false; find.focus(); find.select(); search(); }, refresh() { if (!bar.hidden) search(); } };
})();

const Autosave = (() => {
  const KEY = 'doughdldoch-draft', PREF = 'doughdldoch-autosave';
  let prefs = { on: true, minutes: 2 }, timer, getName = () => 'Untitled';
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREF))); } catch {}
  const note = text => document.getElementById('saved').textContent = text;
  function now() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ name: getName(), data: Files.data() }));
      note('Autosaved ' + new Date().toLocaleTimeString());
    } catch { note('Autosave failed. Save a file instead.'); }
  }
  function set(patch) {
    Object.assign(prefs, patch);
    prefs.minutes = Math.max(1, +prefs.minutes || 2);
    try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch {}
    clearInterval(timer);
    if (prefs.on) timer = setInterval(() => { if (Editor.dirty) now(); }, prefs.minutes * 60000);
  }
  async function start(nameGetter, restored) {
    getName = nameGetter;
    let draft; try { draft = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (draft && await UI.dialog(`Restore the autosaved "${draft.name}"?`, 'Restore', 'Start blank')) {
      try { Files.apply(draft.data); Editor.dirty = true; restored(draft.name); }
      catch { UI.dialog('The autosaved copy could not be read.'); }
    }
    set({});
  }
  return { prefs, set, start, now: () => { if (prefs.on) now(); } };
})();
