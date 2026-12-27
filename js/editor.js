// Text editing and page setup.
const Editor = (() => {
  const page = document.getElementById('page');
  let saved = null;
  const api = { dirty: false, onChange: () => {} };
  const SIZES = { A0: [841,1189], A1: [594,841], A2: [420,594], A3: [297,420], A4: [210,297], A5: [148,210], Letter: [216,279] };
  const defaults = () => ({ size: 'A4', width: 210, height: 297, orientation: 'portrait', color: '#ffffff', top: 2, right: 2, bottom: 2, left: 2.5, pattern: 'none', patRows: 60, patCols: 40, patColor: '#bfcbff', header: '', footer: '', numbers: true, sets: [], turned: [], draw: {}, grid: { on: false, rows: 60, cols: 40 } });
  let setup = defaults();
  let composing = false; // moving text while an input method is composing would break it
  const changed = () => { if (!composing) flow(); api.dirty = true; api.onChange(); };

  document.addEventListener('selectionchange', () => {
    const s = getSelection();
    if (s.rangeCount && page.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange();
  });
  const restore = () => {
    page.focus();
    if (saved) { const s = getSelection(); s.removeAllRanges(); s.addRange(saved); }
  };
  const run = (cmd, value = null) => {
    restore();
    document.execCommand('styleWithCSS', false, cmd !== 'fontSize');
    document.execCommand(cmd, false, value);
    if (cmd !== 'copy') changed();
  };
  const blocks = () => {
    restore();
    const s = getSelection();
    return [...page.querySelectorAll('p,div:not(.sheet):not(.pb),td')].filter(n => s.containsNode(n, true));
  };

  const pageSize = () => {
    const [w, h] = setup.size === 'Custom' ? [setup.width, setup.height] : SIZES[setup.size];
    return setup.orientation === 'landscape' ? [h, w] : [w, h];
  };
  const sizeOf = i => { const [w, h] = pageSize(); return setup.turned.includes(i + 1) ? [h, w] : [w, h]; };
  const shape = s => {
    const [w, h] = sizeOf([...page.children].indexOf(s));
    s.style.width = w + 'mm'; s.style.minHeight = h + 'mm';
    return [w, h];
  };
  function turnPage() {
    const n = saved?.startContainer, sheet = (n?.nodeType === 1 ? n : n?.parentElement)?.closest('.sheet') || page.firstElementChild;
    const i = [...page.children].indexOf(sheet) + 1;
    api.setPage({ turned: setup.turned.includes(i) ? setup.turned.filter(x => x !== i) : [...setup.turned, i] });
  }
  function applySetup() {
    const [w, h] = pageSize();
    const m = ['top','right','bottom','left'].map(k => setup[k] + 'cm').join(' ');
    Object.entries({ pw: w + 'mm', ph: h + 'mm', pm: m, pc: setup.color }).forEach(([k, v]) => page.style.setProperty('--' + k, v));
    let tag = document.getElementById('print-page');
    if (!tag) document.head.append(tag = UI.el('style', { id: 'print-page' }));
    tag.textContent = `@page{size:${w}mm ${h}mm;margin:${m}}@media print{html{background:${setup.color}}}`;
  }

  // Each .sheet is one page. Text does not yet flow to the next sheet by itself.
  const blank = () => UI.el('p', {}, [UI.el('br')]);
  const sheet = (...nodes) => UI.el('div', { className: 'sheet' }, nodes.length ? nodes : [blank()]);
  const sheetOf = node => (node.nodeType === 1 ? node : node.parentElement)?.closest('.sheet');
  const caret = (node, atEnd) => {
    const r = document.createRange();
    r.selectNodeContents(node); r.collapse(!atEnd);
    getSelection().removeAllRanges(); getSelection().addRange(r);
  };
  const breakMark = () => UI.el('div', { className: 'pb', contentEditable: 'false' });
  // Pages: a .pb ends a page by hand. A sheet without one is a "soft" page that text flows across.
  const manual = s => s.querySelector(':scope > .pb');
  const content = s => [...s.children].filter(n => !n.classList.contains('pb'));
  const zoom = () => +page.style.zoom || 1;
  const limit = s => { const h = shape(s)[1]; return s.getBoundingClientRect().top + (h * 96 / 25.4 - parseFloat(getComputedStyle(s).paddingBottom)) * zoom(); };
  const bottom = n => n.getBoundingClientRect().bottom;
  function adopt(s, n) { // append a block, rejoining a paragraph that was split over two pages
    const last = s.lastElementChild;
    if (n.dataset?.cont && last?.tagName === 'P') { last.append(...n.childNodes); n.remove(); }
    else s.append(n);
  }
  function unflow(root) {
    for (let cur = root.firstElementChild; cur; cur = cur.nextElementSibling)
      while (!manual(cur) && cur.nextElementSibling) {
        const next = cur.nextElementSibling;
        [...next.childNodes].forEach(n => adopt(cur, n)); next.remove();
      }
  }
  const drawn = () => Math.max(0, ...Object.keys(setup.draw).filter(n => setup.draw[n].length).map(Number));
  const kept = s => [...page.children].indexOf(s) < drawn();
  const pullable = s => {
    const next = s.nextElementSibling;
    if (!next || manual(s)) return false;
    if (kept(next) && content(next).length === 1 && !content(next)[0].textContent && !content(next)[0].querySelector('img,table,.tab')) return false;
    const first = content(next)[0], last = content(s).pop();
    if (!first || !last) return true;
    const need = first.tagName === 'P' ? Math.min(first.offsetHeight, parseFloat(getComputedStyle(first).lineHeight) || 26) : first.offsetHeight;
    return limit(s) - bottom(last) > need * zoom() + 1;
  };
  const overflows = s => { const max = limit(s) + 1; return content(s).some(n => bottom(n) > max); };
  function split(p, max) { // returns the part of paragraph p that lies below the page, or null
    const nodes = textNodes(p), total = nodes.reduce((n, t) => n + t.length, 0);
    const at = i => { for (const t of nodes) { if (i < t.length) return [t, i]; i -= t.length; } };
    const low = i => { const [t, o] = at(i); return rangeOf(t, o, t, o + 1).getBoundingClientRect().bottom > max; };
    let lo = 0, hi = total;
    while (lo < hi) { const mid = (lo + hi) >> 1; low(mid) ? hi = mid : lo = mid + 1; }
    if (lo <= 0 || lo >= total) return null;
    const r = document.createRange(); r.setStart(...at(lo)); r.setEnd(p, p.childNodes.length);
    const rest = p.cloneNode(false); rest.dataset.cont = '1'; rest.append(r.extractContents());
    return rest;
  }
  function fit() {
    for (const s of page.children) {
      const css = getComputedStyle(s), [pw, ph] = shape(s).map(v => v * 96 / 25.4);
      const w = Math.max(50, s.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
      const h = Math.max(50, ph - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom));
      s.querySelectorAll('img').forEach(img => {
        const floating = img.style.position === 'absolute';
        const scale = Math.min(1, (floating ? pw : w) / img.offsetWidth, (floating ? ph : h - 8) / img.offsetHeight);
        if (scale < 1) Object.assign(img.style, { width: img.offsetWidth * scale + 'px', height: img.offsetHeight * scale + 'px' });
        if (floating) Object.assign(img.style, {
          left: Math.max(0, Math.min(parseFloat(img.style.left) || 0, pw - img.offsetWidth)) + 'px',
          top: Math.max(0, Math.min(parseFloat(img.style.top) || 0, ph - img.offsetHeight)) + 'px' });
      });
      s.querySelectorAll('table').forEach(t => {
        if (t.style.zoom) t.style.zoom = '';
        if (t.offsetWidth > w + 1) {
          Object.assign(t.style, { tableLayout: 'fixed', width: '100%' });
          t.querySelectorAll('td').forEach(c => c.style.width = '');
        }
        let k = 1;
        for (let i = 0; i < 6; i++) {
          const height = t.getBoundingClientRect().height / zoom();
          if (height <= h) break;
          t.style.zoom = k *= (h - 2) / height;
        }
      });
    }
  }
  function flow() {
    if (!page.querySelector('.sheet')) page.append(sheet());
    [...page.childNodes].filter(n => !n.classList?.contains('sheet')).forEach(n => page.querySelector('.sheet').append(n));
    fit();
    const needed = page.children.length < drawn() || [...page.children].some(s => overflows(s) || pullable(s) || !content(s).length);
    if (!needed) return;
    const sel = getSelection();
    let mark = null;
    if (sel.rangeCount && sel.isCollapsed && page.contains(sel.anchorNode) && sel.anchorNode !== page) {
      mark = UI.el('i'); sel.getRangeAt(0).insertNode(mark);
    }
    for (let cur = page.firstElementChild; cur; cur = cur.nextElementSibling) {
      while (pullable(cur)) {
        const next = cur.nextElementSibling, first = content(next)[0];
        if (first) adopt(cur, first);
        if (!content(next).length && kept(next)) { next.prepend(blank()); break; }
        if (!content(next).length) { const pb = manual(next); if (pb) cur.append(pb); next.remove(); }
        if (overflows(cur)) break;
      }
      let carry = null; // next page receiving what does not fit
      while (overflows(cur)) {
        const list = content(cur), last = list[list.length - 1];
        const rest = last.tagName === 'P' && last.getBoundingClientRect().top < limit(cur) ? split(last, limit(cur)) : null;
        if (!rest && list.length === 1) break; // one object taller than a page
        if (!carry) {
          carry = cur.nextElementSibling;
          if (!carry || manual(cur)) { carry = UI.el('div', { className: 'sheet' }); cur.after(carry); if (manual(cur)) carry.append(manual(cur)); }
        }
        const moving = rest || last, head = carry.firstElementChild;
        if (head?.dataset.cont && !rest) { delete head.dataset.cont; if (moving.tagName === 'P') { moving.append(...head.childNodes); head.remove(); } }
        carry.prepend(moving);
      }
      if (!content(cur).length) cur.prepend(blank());
    }
    while (page.children.length < drawn()) page.append(sheet());
    if (mark?.isConnected) {
      const r = document.createRange(), parent = mark.parentNode;
      r.setStartBefore(mark); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
      mark.remove(); parent.normalize();
      (parent.nodeType === 1 ? parent : parent.parentElement).scrollIntoView({ block: 'nearest' });
    }
  }
  const repage = () => changed();
  function pageBreak() {
    restore();
    const r = getSelection().getRangeAt(0);
    r.collapse(true);
    const current = sheetOf(r.startContainer) || page.lastElementChild;
    if (!current.contains(r.startContainer)) { r.selectNodeContents(current); r.collapse(false); }
    const table = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement).closest('table');
    if (table) { r.setStartAfter(table); r.collapse(true); }
    const old = current.querySelector(':scope > .pb');
    if (old) r.setEndBefore(old); else r.setEnd(current, current.childNodes.length);
    const next = sheet(...r.extractContents().childNodes);
    const tail = current.lastElementChild; // drop the empty half left by the split
    if (current.children.length > 1 && tail.tagName === 'P' && !tail.textContent && !tail.querySelector('br,img')) tail.remove();
    if (old) next.append(old);
    current.after(next);
    for (const s of [current, next]) {
      if (!s.querySelector(':scope > :not(.pb)')) s.prepend(blank());
      s.querySelectorAll('p:empty').forEach(p => p.append(UI.el('br')));
    }
    current.append(breakMark());
    caret(next.firstElementChild);
    next.scrollIntoView({ block: 'nearest' });
    changed();
  }
  // Backspace at the top of a page (or Delete at its end) joins the two pages.
  function join(e) {
    const s = getSelection();
    if (!s.isCollapsed || !s.rangeCount) return;
    const here = sheetOf(s.anchorNode);
    if (!here) return;
    const back = e.key === 'Backspace';
    const other = back ? here.previousElementSibling : here.nextElementSibling;
    const r = document.createRange();
    r.selectNodeContents(here);
    if (back) r.setEnd(s.anchorNode, s.anchorOffset);
    else { r.setStart(s.anchorNode, s.anchorOffset); const m = here.querySelector(':scope > .pb'); if (m) r.setEndBefore(m); }
    const rest = r.cloneContents();
    if (!other || rest.textContent || rest.querySelector('table,img,.tab') || rest.querySelectorAll('p').length > 1) return;
    e.preventDefault();
    const top = back ? other : here;
    if (!manual(top)) { // soft page edge: act as if the two pages were one
      const a = content(top).pop(), b = content(back ? here : other)[0];
      if (a?.tagName !== 'P' || b?.tagName !== 'P') return;
      if (b.dataset.cont) {
        const t = back ? textNodes(a).pop() : textNodes(b)[0];
        if (t) { t.deleteData(back ? t.length - 1 : 0, 1); caret(a, true); }
      } else {
        caret(a, true);
        if (b.textContent || b.querySelector('img,.tab')) { if (!a.textContent) a.querySelector(':scope > br')?.remove(); a.append(...b.childNodes); }
        b.remove();
      }
      return changed();
    }
    const last = top.querySelector(':scope > .pb')?.previousElementSibling;
    top.querySelector(':scope > .pb')?.remove();
    if (back && !here.textContent && !here.querySelector('table,img,.pb')) here.remove();
    if (last) caret(last, true);
    repage(); changed();
  }
  page.addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); Tabs.insert(); } });
  page.addEventListener('keydown', e => { if (e.key === 'Backspace' || e.key === 'Delete') join(e); });
  page.addEventListener('compositionstart', () => composing = true);
  page.addEventListener('compositionend', () => { composing = false; changed(); });
  page.addEventListener('input', changed);
  page.addEventListener('paste', e => { // plain text only, so no foreign markup gets in
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  page.addEventListener('drop', e => e.preventDefault());
  page.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); pageBreak(); }
  });
  document.execCommand('defaultParagraphSeparator', false, 'p');

  Object.defineProperty(api, 'setup', { get: () => setup }); // must stay live: load() replaces the object
  return Object.assign(api, {
    page, SIZES, sizeOf, turnPage, current: () => { const n = saved?.startContainer; const s = (n?.nodeType === 1 ? n : n?.parentElement)?.closest('.sheet'); return Math.max(0, [...page.children].indexOf(s)); }, unflow, reflow: flow, blocks, run, pageSize, repage, touch: changed,
    cell() { restore(); const n = getSelection().anchorNode; return (n?.nodeType === 1 ? n : n?.parentElement)?.closest('#page td'); },
    setPage(patch) { Object.assign(setup, patch); applySetup(); changed(); },
    load(pages, next) {
      page.replaceChildren(...(pages?.length ? pages : ['<p><br></p>']).map(html => {
        const s = sheet(); s.innerHTML = html; return s;
      }));
      [...page.children].slice(0, -1).forEach(s => s.append(breakMark()));
      setup = { ...defaults(), ...next };
      saved = null; applySetup(); flow(); api.dirty = false; api.onChange();
    },
    fontSize(pt) {
      if (!(pt > 0)) return;
      restore();
      composing = true; // hold pagination: the placeholder below is huge
      const made = [];
      try {
        document.execCommand('styleWithCSS', false, false);
        document.execCommand('fontSize', false, 7); // marker, then swapped for a real pt size
        page.querySelectorAll('font[size="7"]').forEach(f => {
          const span = UI.el('span', {}, [...f.childNodes]);
          span.style.cssText = f.style.cssText;
          span.style.fontSize = pt + 'pt';
          if (f.face) span.style.fontFamily = f.face;
          if (f.color) span.style.color = f.color;
          span.querySelectorAll('[style]').forEach(n => n.style.fontSize = ''); // old inner sizes would win
          span.querySelectorAll('font[size]').forEach(n => n.removeAttribute('size'));
          f.replaceWith(span);
          made.push(span);
        });
      } finally { composing = false; }
      if (made.length) {
        const last = made[made.length - 1];
        getSelection().setBaseAndExtent(made[0], 0, last, last.childNodes.length);
      }
      changed();
    },
    paragraph(prop, value) { blocks().forEach(b => b.style[prop] = value); changed(); },
    clear() {
      run('removeFormat');
      blocks().forEach(b => b.removeAttribute('style'));
    },
    pageBreak,
    table(rows, cols) {
      if (!(rows > 0 && cols > 0)) return;
      const tr = '<tr>' + '<td><br></td>'.repeat(cols) + '</tr>';
      run('insertHTML', `<table>${tr.repeat(rows)}</table><p><br></p>`);
    }
  });
})();

// Tabs are fixed-width objects with an optional repeated fill.
const Tabs = (() => {
  const prefs = { cm: 1, fill: '' };
  // A line must not end on a tab, or the caret has nowhere to sit after it.
  const keepCaretRoom = block => {
    if (!block) return;
    const last = [...block.childNodes].filter(n => n.nodeType !== 3 || n.length).pop();
    if (!last || last.classList?.contains('tab') || last.lastElementChild?.classList.contains('tab')) block.append(UI.el('br'));
  };
  const select = (node, offset) => getSelection().collapse(node, offset);
  // The nearest character, picture, break or tab before (or after) the caret in its line.
  const neighbour = (r, block, back) => {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT), leaves = [];
    for (let n; (n = walker.nextNode());)
      if (n.nodeType === 3 ? n.length && !n.parentElement.closest('.tab') : n.matches('br,img,.tab')) leaves.push(n);
    return (back ? leaves.reverse() : leaves).find(n => {
      if (n === r.startContainer && n.nodeType === 3) return back ? r.startOffset > 0 : r.startOffset < n.length;
      const a = document.createRange(); a.selectNode(n);
      return back ? a.compareBoundaryPoints(Range.START_TO_END, r) <= 0 : a.compareBoundaryPoints(Range.END_TO_START, r) >= 0;
    });
  };
  Editor.page.addEventListener('keydown', e => {
    const back = e.key === 'Backspace', s = getSelection();
    if ((!back && e.key !== 'Delete') || !s.isCollapsed || !s.rangeCount) return;
    const r = s.getRangeAt(0), from = r.startContainer;
    const block = (from.nodeType === 1 ? from : from.parentElement)?.closest('p,td');
    if (!block) return;
    const next = neighbour(r, block, back);
    if (next?.nodeType === 1 && next.matches('.tab')) {
      const parent = next.parentNode, at = [...parent.childNodes].indexOf(next);
      next.remove(); select(parent, at);
    } else if (!next && block.tagName === 'P') { // join two lines when a tab is involved
      const other = back ? block.previousElementSibling : block.nextElementSibling;
      if (other?.tagName !== 'P' || !(block.querySelector('.tab') || other.querySelector('.tab'))) return;
      const first = back ? other : block, second = back ? block : other;
      const filled = second.textContent || second.querySelector('img,.tab');
      if (filled && first.lastChild?.nodeName === 'BR') first.lastChild.remove();
      const at = first.childNodes.length;
      if (filled) first.append(...second.childNodes);
      second.remove(); keepCaretRoom(first); select(first, Math.min(at, first.childNodes.length));
    } else return;
    e.preventDefault(); e.stopImmediatePropagation();
    Editor.touch();
  }, true);
  const style = t => {
    t.style.width = prefs.cm + 'cm';
    t.dataset.char = prefs.fill;
    t.dataset.fill = prefs.fill && prefs.fill.repeat(Math.ceil(prefs.cm * 40 / prefs.fill.length));
  };
  return {
    prefs,
    // Placed straight into the line: the browser's own HTML insert started a new paragraph.
    insert() {
      const s = getSelection();
      if (!s.rangeCount || !Editor.page.contains(s.anchorNode)) return;
      const r = s.getRangeAt(0), t = UI.el('span', { className: 'tab', contentEditable: 'false' });
      style(t); r.deleteContents(); r.insertNode(t); keepCaretRoom(t.closest('p,td'));
      r.setStartAfter(t); r.collapse(true); s.removeAllRanges(); s.addRange(r);
      Editor.touch();
    },
    set(patch) { // new tabs, plus tabs in the selection (or current paragraph)
      Object.assign(prefs, patch);
      prefs.cm = Math.min(15, Math.max(0.2, +prefs.cm || 1));
      const inside = Editor.blocks().flatMap(b => [...b.querySelectorAll('.tab')]);
      const s = getSelection();
      const picked = s.isCollapsed ? inside : inside.filter(t => s.containsNode(t, true));
      picked.forEach(style);
      if (picked.length) Editor.touch();
    }
  };
})();
