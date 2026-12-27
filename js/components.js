// Reusable UI builders. They know nothing about documents.
const UI = {
  el(tag, props = {}, kids = []) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  },
  button(label, onClick, title = label) {
    return UI.el('button', { type: 'button', textContent: label, title, onclick: onClick,
      onmousedown: e => e.preventDefault() }); // keeps the text selection
  },
  field(label, control) { return UI.el('label', { className: 'field' }, [label, control]); },
  select(label, options, onChange, value) {
    const s = UI.el('select', {}, options.map(([text, v]) => new Option(text, v)));
    if (value !== undefined) s.value = value;
    s.onchange = () => onChange(s.value);
    return UI.field(label, s);
  },
  input(label, type, value, onChange) {
    const i = UI.el('input', { type, value });
    i.onchange = () => onChange(i.value);
    return UI.field(label, i);
  },
  group(...items) { return UI.el('div', { className: 'group' }, items); },
  tabs(bar, panel, defs, start) {
    const show = name => {
      panel.replaceChildren(...defs[name]);
      [...bar.children].forEach(b => b.setAttribute('aria-selected', b.textContent === name));
    };
    bar.replaceChildren(...Object.keys(defs).map(n => UI.button(n, () => show(n))));
    show(start || Object.keys(defs)[0]);
  }
};

// Modal. Resolves true when the main button is chosen.
UI.dialog = (message, ok = 'OK', cancel) => new Promise(done => {
  const d = UI.el('dialog');
  const close = value => { done(value); UI.leave(d, () => { d.close(); d.remove(); }); };
  const yes = UI.button(ok, () => close(true));
  yes.className = 'accent';
  d.append(UI.popHead("D'oughd'lD'och", () => close(false)), UI.el('p', { textContent: message }),
    UI.el('div', { className: 'row' }, [...(cancel ? [UI.button(cancel, () => close(false))] : []), yes]));
  d.oncancel = () => close(false);
  document.body.append(d);
  d.showModal();
});

// Ribbon pieces
UI.icon = (name, title, onClick, caption) => {
  const b = UI.button('', onClick, title);
  b.innerHTML = ICONS[name];
  b.ariaLabel = title;
  if (caption) { b.classList.add('big'); b.append(caption); }
  return b;
};
UI.row = (...items) => UI.el('div', { className: 'row' }, items);
UI.section = (label, ...rows) => UI.el('section', {}, [UI.el('div', { className: 'body' }, rows), UI.el('small', { textContent: label })]);

// The one color picker: pastel presets plus any custom color.
// Small button with an icon beside its label.
UI.tool = (name, label, onClick, title = label) => {
  const b = UI.button('', onClick, title);
  b.innerHTML = ICONS[name];
  b.append(label);
  return b;
};
// Word's corner arrow: opens the group's full settings.
UI.more = (section, title, onClick) => {
  const b = UI.icon('launch', title, onClick);
  b.classList.add('launch');
  section.append(b);
  return section;
};

// Every pop-up: centred on screen, title on the left, × on the top right.
UI.popHead = (title, onClose) => {
  const x = UI.icon('close', 'Close', onClose);
  return UI.el('div', { className: 'pop-head' }, [UI.el('h3', { textContent: title }), x]);
};

// The closing "pop": swell a little, then shrink away. `then` removes or hides the element.
UI.leave = (el, then) => {
  if (el.dataset.leaving) return;
  el.dataset.leaving = '1'; el.inert = true;
  const done = () => { delete el.dataset.leaving; el.inert = false; then(); };
  const time = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--leave'));
  el.animate([{ scale: 1, opacity: 1 }, { scale: 1.06, opacity: 1, offset: 0.3 }, { scale: 0.85, opacity: 0 }], { duration: time, easing: 'ease-in' }).onfinish = done;
};

