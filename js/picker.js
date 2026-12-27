// Color picker: compact view (six pastels) that expands from its corner into wheel, hex and RGB.
UI.colorPicker = (name, title, value, onPick) => {
  const pop = UI.el('div', { className: 'card pop color', popover: 'auto' });
  const open = UI.icon(name, title, () => {
    const r = open.getBoundingClientRect();
    pop.style.left = r.left + 'px'; pop.style.top = r.bottom + 'px';
    pop.togglePopover(); fit();
  });
  const fit = () => { // keep the whole box on screen
    const r = pop.getBoundingClientRect();
    if (!r.width) return;
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(r.top, innerHeight - pop.offsetHeight - 8)) + 'px';
  };
  const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const hsvRgb = (h, s, v) => [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); });
  const rgbHsv = ([r, g, b]) => {
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, max ? d / max : 0, max / 255];
  };
  let current = /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#c00000', hsv = rgbHsv(toRgb(current)), before = current;

  const before_ = UI.button('', () => set(before, true), 'Before (click to go back)'), after = UI.el('span', { title: 'After' });
  const hex = UI.el('input', { type: 'text', maxLength: 7, ariaLabel: 'Hex color' });
  const rgb = ['Red', 'Green', 'Blue'].map(n => UI.el('input', { type: 'number', min: 0, max: 255, ariaLabel: n, title: n }));
  const wheel = UI.el('canvas', { width: 180, height: 180, className: 'wheel', ariaLabel: 'Color wheel' });
  const R = 90, RING = 70, DISC = 56;
  let drawnHue = -1, base = null;
  function paint() {
    const g = wheel.getContext('2d');
    if (Math.round(hsv[0]) !== drawnHue) { // ring = hue, disc = saturation and brightness
      drawnHue = Math.round(hsv[0]);
      base = g.createImageData(180, 180);
      for (let y = 0; y < 180; y++) for (let x = 0; x < 180; x++) {
        const dx = x - R, dy = y - R, d = Math.hypot(dx, dy);
        let c = null;
        if (d <= R && d >= RING) c = hsvRgb((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, 1, 1);
        else if (d <= DISC) { // stretch the disc to a square so every shade can be reached
          const k = d / (Math.max(Math.abs(dx), Math.abs(dy)) || 1);
          c = hsvRgb(drawnHue, (dx * k / DISC + 1) / 2, (1 - dy * k / DISC) / 2);
        }
        if (c) base.data.set([...c, 255], (y * 180 + x) * 4);
      }
    }
    g.putImageData(base, 0, 0);
    const sx = hsv[1] * 2 - 1, sy = 1 - hsv[2] * 2, k = Math.max(Math.abs(sx), Math.abs(sy)) / (Math.hypot(sx, sy) || 1);
    const angle = hsv[0] * Math.PI / 180;
    for (const [x, y] of [[R + Math.cos(angle) * 80, R + Math.sin(angle) * 80], [R + sx * k * DISC, R + sy * k * DISC]]) {
      for (const [color, width] of [['#000', 4], ['#fff', 2]]) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); }
    }
  }
  function show() {
    open.style.setProperty('--chip', current);
    before_.style.setProperty('--chip', before); after.style.setProperty('--chip', current);
    if (document.activeElement !== hex) hex.value = current;
    toRgb(current).forEach((v, i) => { if (document.activeElement !== rgb[i]) rgb[i].value = v; });
    if (pop.classList.contains('wide')) paint();
  }
  function set(color, apply, keepHsv) {
    current = color.toLowerCase();
    if (!keepHsv) hsv = rgbHsv(toRgb(current));
    show();
    if (apply) onPick(current);
  }
  wheel.onpointerdown = e => {
    e.preventDefault(); wheel.setPointerCapture(e.pointerId);
    let ring = null;
    const move = ev => {
      const r = wheel.getBoundingClientRect(), dx = (ev.clientX - r.left) * 180 / r.width - R, dy = (ev.clientY - r.top) * 180 / r.height - R, d = Math.hypot(dx, dy);
      ring ??= d > (RING + DISC) / 2;
      if (ring) hsv[0] = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
      else {
        const k = Math.min(d, DISC) / DISC / (Math.max(Math.abs(dx), Math.abs(dy)) || 1);
        hsv[1] = (dx * k + 1) / 2; hsv[2] = (1 - dy * k) / 2;
      }
      set(toHex(hsvRgb(...hsv)), false, true);
    };
    move(e);
    wheel.onpointermove = move;
    wheel.onpointerup = () => { wheel.onpointermove = null; onPick(current); };
  };
  hex.onchange = () => /^#?[0-9a-f]{6}$/i.test(hex.value.trim()) ? set('#' + hex.value.trim().replace('#', ''), true) : show();
  rgb.forEach(box => box.onchange = () => set(toHex(rgb.map(x => Math.min(255, Math.max(0, +x.value || 0)))), true));

  const dots = [1, 2, 3, 4, 5, 6].map(i => {
    const color = getComputedStyle(document.documentElement).getPropertyValue('--p' + i).trim();
    const dot = UI.button('', () => { set(color, true); if (!pop.classList.contains('wide')) pop.hidePopover(); }, 'Pastel color ' + i);
    dot.className = 'dot'; dot.ariaLabel = dot.title; dot.style.setProperty('--chip', color);
    return dot;
  });
  const more = UI.el('div', { className: 'more' }, [UI.el('div', { className: 'compare' }, [before_, after]),
    UI.el('label', { className: 'field' }, ['Hex', hex]), UI.el('div', { className: 'field' }, ['RGB', ...rgb])]);
  function spin() {
    pop.querySelectorAll('.layer').forEach(x => x.remove());
    const parts = [['ring', 360], ['disc', -360]].map(([kind, turn]) => {
      const copy = UI.el('canvas', { width: 180, height: 180, className: 'wheel layer ' + kind, ariaHidden: 'true' });
      copy.getContext('2d').drawImage(wheel, 0, 0);
      wheel.parentNode.append(copy);
      return [copy, copy.animate([{ rotate: '0deg' }, { rotate: turn + 'deg' }], { duration: 800, easing: 'cubic-bezier(.3,.7,.3,1)' })];
    });
    wheel.style.visibility = 'hidden';
    parts[0][1].onfinish = () => { parts.forEach(([copy]) => copy.remove()); wheel.style.visibility = ''; };
  }
  const expand = UI.icon('launch', 'Expand or shrink', () => {
    const from = { width: pop.offsetWidth + 'px', height: pop.offsetHeight + 'px' };
    const wide = pop.classList.toggle('wide');
    expand.title = wide ? 'Normal view' : 'Expand view';
    show();
    const to = { width: pop.offsetWidth + 'px', height: pop.offsetHeight + 'px' };
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (wide && !still) spin();
    pop.animate([{ ...from, overflow: 'hidden' }, { ...to, overflow: 'hidden' }], { duration: still ? 0 : 280, easing: 'cubic-bezier(.3,1.3,.5,1)' }).onfinish = () => {
      fit();
    };
  });
  expand.classList.add('expand');
  pop.addEventListener('toggle', e => { if (e.newState === 'open') { before = current; show(); } });
  pop.append(UI.el('div', { className: 'left' }, [UI.el('div', { className: 'dots' }, dots), more]), UI.el('div', { className: 'wheelbox' }, [wheel]), expand);
  open.classList.add('picker');
  show();
  return UI.el('span', {}, [open, pop]);
};
