// Drawing. Objects live in setup.draw[pageNumber], in page pixels, so typing never moves them.
const Ink = (() => {
  const main = document.querySelector('main'), layer = UI.el('div', { id: 'ink' });
  main.append(layer);
  const prefs = {
    pen: { size: 2, color: '#2d2a32', cap: 'round', op: 1 }, hi: { size: 16, color: '#e9d27a', cap: 'square', op: 0.4 },
    erase: { size: 20, cap: 'round' }, stroke: { size: 12, cap: 'round' }
  };
  const state = { tool: null, auto: true, behind: false };
  let sel = { page: 0, items: [] }, past = [], future = [], owner = null, draft = null, loop = null, queued = false, busy = 0;

  // ---- data and history
  const data = () => Editor.setup.draw;
  const list = n => data()[n] || [];
  const copy = () => JSON.stringify(data());
  const check = () => { if (owner !== Editor.setup) { owner = Editor.setup; past = []; future = []; sel.items = []; } };
  function commit(before) {
    const after = copy();
    if (before === after) return render();
    past.push(before); if (past.length > 100) past.shift(); future = [];
    Editor.dirty = true;
    if (Ink.lastPage() > Editor.page.children.length) return Editor.touch(); // only page changes need a full reflow
    if (/"behind":true/.test(before + after)) PageArt.decorate();
    render();
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(copy()); sel.items = [];
    Editor.setPage({ draw: JSON.parse(from.pop()) });
  }

  // ---- geometry
  const box = pts => { const x = pts.map(p => p[0]), y = pts.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  function poly(o) {
    if (o.t !== 'rect' && o.t !== 'oval') return o.pts;
    const [l, t, r, b] = box(o.pts);
    if (o.t === 'rect') return [[l, t], [r, t], [r, b], [l, b], [l, t]];
    return Array.from({ length: 65 }, (_, i) => [(l + r) / 2 + (r - l) / 2 * Math.cos(i * Math.PI / 32), (t + b) / 2 + (b - t) / 2 * Math.sin(i * Math.PI / 32)]);
  }
  function near(p, pts) {
    let best = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay;
      const k = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(p[0] - ax - k * dx, p[1] - ay - k * dy));
    }
    return best;
  }
  const inside = ([x, y], pts) => pts.reduce((in_, [ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length];
    return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !in_ : in_;
  }, false);

  // ---- grid: only used while placing or moving, so changing it moves nothing
  const snap = (v, sheet, axis) => {
    const g = Editor.setup.grid;
    if (!g.on) return v;
    const cell = axis === 'x' ? sheet.offsetWidth / g.cols : sheet.offsetHeight / g.rows;
    return Math.round(v / cell) * cell;
  };

  // ---- shape recognition: line, rectangle, circle
  function recognise(o) {
    const [l, t, r, b] = box(o.pts), w = r - l, h = b - t, a = o.pts[0], z = o.pts[o.pts.length - 1];
    const chord = Math.hypot(z[0] - a[0], z[1] - a[1]), diag = Math.hypot(w, h);
    if (diag < 20) return o;
    if (o.pts.every(p => near(p, [a, z]) < Math.max(5, chord * 0.06))) return { ...o, t: 'line', pts: [a, z] };
    if (chord > diag * 0.25 || Math.min(w, h) < 12) return o;
    const mean = f => o.pts.reduce((n, p) => n + f(p), 0) / o.pts.length;
    const rect = mean(([x, y]) => Math.min(x - l, r - x, y - t, b - y)) / Math.min(w, h);
    const oval = mean(([x, y]) => Math.abs(Math.hypot((x - l - w / 2) / (w / 2), (y - t - h / 2) / (h / 2)) - 1)) / 2;
    if (Math.min(rect, oval) > 0.08) return o;
    const even = oval <= rect && Math.abs(w - h) < 0.2 * Math.max(w, h), side = (w + h) / 2;
    return { ...o, t: rect < oval ? 'rect' : 'oval', pts: [[l, t], even ? [l + side, t + side] : [r, b]] };
  }

  // ---- drawing as SVG. One path per stroke keeps a highlighter even where it crosses itself.
  const dOf = o => { const p = poly(o); return 'M ' + (p.length > 1 ? p : [p[0], p[0]]).map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L '); };
  const path = o => {
    return `<path d="${dOf(o)}" fill="none" stroke="${o.color}" stroke-width="${o.size}" stroke-opacity="${o.op}" stroke-linecap="${o.cap}" stroke-linejoin="${o.cap === 'round' ? 'round' : 'miter'}"/>`;
  };
  const markup = (n, behind) => list(n).filter(o => o.behind === behind).map(path).join('');
  const handles = o => o.t === 'line' ? o.pts : (([l, t, r, b]) => [[l, t], [r, t], [r, b], [l, b]])(box(o.pts));
  function content(sheet, n) {
      const W = sheet.offsetWidth, H = sheet.offsetHeight, g = Editor.setup.grid;
      let s = busy === n ? markup(n, true) : '';
      if (g.on) {
        for (let k = 1; k < g.cols; k++) s += `<path class="guide" d="M${k * W / g.cols} 0V${H}"/>`;
        for (let k = 1; k < g.rows; k++) s += `<path class="guide" d="M0 ${k * H / g.rows}H${W}"/>`;
      }
      s += markup(n, false);
      if (loop && loop.page === n) s += `<path class="guide" d="M${loop.pts.join(' L')}Z"/>`;
      if (sel.page === n && sel.items.length) {
        const [l, t, x, y] = box(sel.items.flatMap(poly));
        s += `<rect class="pick" x="${l}" y="${t}" width="${x - l}" height="${y - t}"/>`;
        if (sel.items.length === 1) s += handles(sel.items[0]).map(([a, b]) => `<circle class="grip" cx="${a}" cy="${b}" r="5"/>`).join('');
      }
      return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="100%">${s}</svg>`;
  }
  function paint() {
    queued = false; check();
    const base = main.getBoundingClientRect();
    layer.replaceChildren(...[...Editor.page.children].map((sheet, i) => {
      const r = sheet.getBoundingClientRect(), n = i + 1;
      const div = UI.el('div', { className: state.tool ? 'sheetink on' : 'sheetink' });
      div.innerHTML = content(sheet, n);
      Object.assign(div.style, { left: r.left - base.left + main.scrollLeft + 'px', top: r.top - base.top + main.scrollTop + 'px', width: r.width + 'px', height: r.height + 'px' });
      div.dataset.n = n;
      return div;
    }));
  }
  const render = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  const backdrop = n => busy === n ? '' : markup(n, true); // during an edit the overlay draws these

  // ---- erasing
  function erase(n, p, tool) {
    const e = prefs[tool], hit = o => e.cap === 'round' ? near(p, poly(o)) <= (e.size + o.size) / 2
      : dense(poly(o)).some(q => Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) <= (e.size + o.size) / 2);
    const reach = e.size + 2;
    const close = o => { const [l, t, r, b] = box(o.pts), m = reach + o.size; return p[0] > l - m && p[0] < r + m && p[1] > t - m && p[1] < b + m; };
    const out = list(n).flatMap(o => {
      if (!close(o) || !hit(o)) return [o];
      if (tool === 'stroke') return [];
      const parts = [[]];
      for (const q of dense(poly(o))) {
        const d = e.cap === 'round' ? Math.hypot(q[0] - p[0], q[1] - p[1]) : Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
        if (d > e.size / 2) parts[parts.length - 1].push(q); else if (parts[parts.length - 1].length) parts.push([]);
      }
      return parts.filter(x => x.length > 1).map(pts => ({ ...o, t: o.t === 'hi' ? 'hi' : 'pen', pts })); // pieces are no longer shapes
    });
    data()[n] = out;
  }
  function dense(pts) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], count = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
      for (let k = 1; k <= count; k++) out.push([ax + (bx - ax) * k / count, ay + (by - ay) * k / count]);
    }
    return out;
  }

  // ---- pointer
  layer.addEventListener('pointerdown', e => {
    const div = e.target.closest('.sheetink');
    if (!state.tool || !div || (e.button !== 0 && e.button !== 2)) return;
    e.preventDefault(); check();
    const n = +div.dataset.n, sheet = Editor.page.children[n - 1], r = sheet.getBoundingClientRect();
    const at = ev => [(ev.clientX - r.left) / r.width * sheet.offsetWidth, (ev.clientY - r.top) / r.height * sheet.offsetHeight];
    const start = at(e), before = copy(), tool = e.button === 2 ? 'stroke' : state.tool; // right button: stroke eraser while held
    let move, end = () => {}, live = null, timer, frame = 0;
    const paintOne = () => div.innerHTML = content(sheet, n);
    let update = paintOne; // what to redraw while the pointer moves
    if (tool === 'pen' || tool === 'hi') {
      draft = { page: n, o: { t: tool, pts: [start], ...prefs[tool], behind: state.behind } };
      paintOne();
      div.firstElementChild.insertAdjacentHTML('beforeend', path(draft.o));
      live = div.firstElementChild.lastElementChild; // only this one line changes while drawing
      update = () => live.setAttribute('d', dOf(draft.o));
      let rest = start, held = null;
      const snapShape = o => o.pts = o.pts.map(([x, y]) => [snap(x, sheet, 'x'), snap(y, sheet, 'y')]);
      const hold = () => { // holding still turns the stroke into a shape
        if (tool !== 'pen' || !state.auto) return;
        const shape = recognise(draft.o);
        if (shape === draft.o) return;
        draft.o = shape;
        const corners = handles(shape), i = corners.reduce((best, c, k) => Math.hypot(c[0] - rest[0], c[1] - rest[1]) < Math.hypot(corners[best][0] - rest[0], corners[best][1] - rest[1]) ? k : best, 0);
        const [l, t, r, b] = box(shape.pts);
        held = { from: rest, corner: corners[i], anchor: corners[shape.t === 'line' ? 1 - i : (i + 2) % 4],
          circle: shape.t === 'oval' && Math.abs((r - l) - (b - t)) < 1 };
        update();
      };
      move = p => {
        if (held) { // keep holding and move to adjust size and direction
          let x = snap(held.corner[0] + p[0] - held.from[0], sheet, 'x'), y = snap(held.corner[1] + p[1] - held.from[1], sheet, 'y');
          const [ax, ay] = held.anchor;
          if (held.circle) { const side = Math.max(Math.abs(x - ax), Math.abs(y - ay)); x = ax + Math.sign(x - ax || 1) * side; y = ay + Math.sign(y - ay || 1) * side; }
          draft.o.pts = [[ax, ay], [x, y]];
          return;
        }
        const last = draft.o.pts[draft.o.pts.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 1.5) draft.o.pts.push(p);
        if (Math.hypot(p[0] - rest[0], p[1] - rest[1]) > 4) { rest = p; clearTimeout(timer); timer = setTimeout(hold, 550); }
      };
      timer = setTimeout(hold, 550);
      end = () => {
        const o = draft.o; draft = null;
        if (held) snapShape(o);
        data()[n] = [...list(n), o];
      };
    } else if (tool === 'erase' || tool === 'stroke') {
      let last = start;
      if (markup(n, true)) { busy = n; PageArt.decorate(); }
      erase(n, start, tool); paintOne();
      move = p => { dense([last, p]).forEach(q => erase(n, q, tool)); last = p; };
    } else {
      if (sel.page !== n) sel = { page: n, items: [] };
      const one = sel.items.length === 1 && sel.items[0];
      const grip = one ? handles(one).findIndex(h => Math.hypot(h[0] - start[0], h[1] - start[1]) < 9) : -1;
      const within = () => { const [l, t, x, y] = box(sel.items.flatMap(poly)); return start[0] >= l && start[0] <= x && start[1] >= t && start[1] <= y; };
      if (grip < 0 && !(sel.items.length && within())) {
        const found = tool === 'select' && [...list(n)].reverse().find(o => near(start, poly(o)) < o.size / 2 + 6);
        sel.items = found ? [found] : [];
        if (tool === 'lasso') {
          loop = { page: n, pts: [start] };
          move = p => loop.pts.push(p);
          // touching any part of a drawing selects it
          end = () => { sel.items = list(n).filter(o => { const q = poly(o); return dense(q).some(p => inside(p, loop.pts)) || loop.pts.some(p => near(p, q) <= o.size / 2 + 4); }); loop = null; };
        }
      }
      if (!move && sel.items.length) {
        if (sel.items.some(o => o.behind)) { busy = n; PageArt.decorate(); }
        const old = sel.items.map(o => o.pts.map(p => [...p])), [l, t] = box(sel.items.flatMap(poly));
        if (grip >= 0) {
          const [a, b, c, d] = box(one.pts), anchor = one.t === 'line' ? null : [[c, d], [a, d], [a, b], [c, b]][grip];
          move = p => {
            const q = [snap(p[0], sheet, 'x'), snap(p[1], sheet, 'y')];
            if (one.t === 'line') one.pts[grip] = q;
            else {
              const from = handles({ ...one, pts: old[0] })[grip];
              const sx = (q[0] - anchor[0]) / (from[0] - anchor[0] || 1), sy = (q[1] - anchor[1]) / (from[1] - anchor[1] || 1);
              one.pts = old[0].map(([x, y]) => [anchor[0] + (x - anchor[0]) * sx, anchor[1] + (y - anchor[1]) * sy]);
            }
          };
        } else move = p => {
          if (Math.hypot(p[0] - start[0], p[1] - start[1]) < 3) return;
          const dx = snap(l + p[0] - start[0], sheet, 'x') - l, dy = snap(t + p[1] - start[1], sheet, 'y') - t;
          sel.items.forEach((o, i) => o.pts = old[i].map(([x, y]) => [x + dx, y + dy]));
        };
      }
    }
    const redraw = () => { frame = 0; update(); };
    const on = ev => {
      if (!move) return;
      (ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]).forEach(c => move(at(c)));
      frame ||= requestAnimationFrame(redraw); // at most one redraw per screen frame
    };
    const up = () => {
      removeEventListener('pointermove', on); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      clearTimeout(timer); cancelAnimationFrame(frame);
      end();
      const was = busy; busy = 0;
      if (was) PageArt.decorate();
      commit(before);
    };
    addEventListener('pointermove', on); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    if (tool === 'select' || tool === 'lasso') paintOne();
  });

  layer.addEventListener('contextmenu', e => e.preventDefault());

  function remove() {
    if (!sel.items.length) return;
    const before = copy();
    data()[sel.page] = list(sel.page).filter(o => !sel.items.includes(o));
    sel.items = []; commit(before);
  }
  let clip = [], pastes = 0;
  function copyObjects(cut) {
    if (!sel.items.length) return;
    clip = structuredClone(sel.items); pastes = 0;
    if (cut) remove();
  }
  function pasteObjects() {
    if (!clip.length) return;
    check();
    const before = copy(), shift = 16 * ++pastes;
    const current = Editor.current() + 1, n = sel.page || current;
    const items = clip.map(o => ({ ...structuredClone(o), pts: o.pts.map(([x, y]) => [x + shift, y + shift]) }));
    data()[n] = [...list(n), ...items];
    if (!state.tool || state.tool === 'pen' || state.tool === 'hi') state.tool = 'select';
    sel = { page: n, items };
    commit(before);
  }
  addEventListener('keydown', e => {
    if (!state.tool || e.target.closest?.('input')) return;
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && (k === 'z' || k === 'y')) (k === 'y' || e.shiftKey) ? step(future, past) : step(past, future);
    else if (ctrl && (k === 'c' || k === 'x')) copyObjects(k === 'x');
    else if (ctrl && k === 'v') pasteObjects();
    else if (k === 'delete' || k === 'backspace') remove();
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  new ResizeObserver(render).observe(Editor.page);

  // Transparent PNGs for exports.
  async function raster(inner, x, y, w, h) {
    const k = Math.min(3, 3000 / Math.max(w, h)), W = Math.ceil(w * k), H = Math.ceil(h * k);
    const img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">${inner}</svg>`);
    await img.decode();
    const canvas = UI.el('canvas', { width: W, height: H });
    canvas.getContext('2d').drawImage(img, 0, 0, W, H);
    return canvas.toDataURL();
  }
  async function image(n, behind) { // a whole page layer (PDF)
    const sheet = Editor.page.children[n - 1];
    return markup(n, behind) ? raster(markup(n, behind), 0, 0, sheet.offsetWidth, sheet.offsetHeight) : null;
  }
  function crops(n, behind) { // only the drawings and their boxes (Word); touching ones share a picture
    let groups = [];
    list(n).filter(o => o.behind === behind).forEach((o, order) => {
      const [l, t, r, b] = box(poly(o)), pad = o.size * 0.75 + 2;
      let group = { l: l - pad, t: t - pad, r: r + pad, b: b + pad, items: [[order, o]] }, hit;
      while ((hit = groups.find(q => q.l <= group.r && group.l <= q.r && q.t <= group.b && group.t <= q.b))) {
        groups = groups.filter(q => q !== hit);
        group = { l: Math.min(group.l, hit.l), t: Math.min(group.t, hit.t), r: Math.max(group.r, hit.r), b: Math.max(group.b, hit.b), items: [...hit.items, ...group.items] };
      }
      groups.push(group);
    });
    return Promise.all(groups.map(async q => {
      const x = q.l, y = q.t, w = q.r - q.l, h = q.b - q.t;
      const inner = q.items.sort((a, b) => a[0] - b[0]).map(([, o]) => path(o)).join('');
      return { x, y, w, h, behind, src: await raster(inner, x, y, w, h) };
    }));
  }
  return {
    prefs, state, render, copyObjects, pasteObjects, markup, backdrop, image, crops, snap, remove,
    lastPage: () => Math.max(0, ...Object.keys(data()).filter(n => data()[n].length).map(Number)),
    use(tool) { state.tool = tool; if (tool !== 'select' && tool !== 'lasso') sel.items = []; render(); },
    layer(behind) { state.behind = behind; const before = copy(); sel.items.forEach(o => o.behind = behind); commit(before); },
    undo: () => step(past, future), redo: () => step(future, past)
  };
})();
