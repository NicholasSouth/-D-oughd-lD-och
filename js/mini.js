// Word-style floating toolbars for selected text, table cells and pictures.
(() => {
  const page = Editor.page;
  let bar = null, menu = null;
  const close = () => {
    for (const el of [bar, menu]) if (el) UI.leave(el, () => el.remove());
    bar = menu = null;
  };
  const place = (el, box, below) => { // above the target when there is room
    document.body.append(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(innerWidth - w - 8, box.left)) + 'px';
    el.style.top = Math.max(8, Math.min(innerHeight - h - 8, !below && box.top - h - 8 > 0 ? box.top - h - 8 : box.bottom + 8)) + 'px';
  };
  const holdSelection = el => el.addEventListener('mousedown', e => { if (e.target.closest('button') && !e.target.closest('[popover]')) e.preventDefault(); });
  const act = command => () => Editor.run(command);

  function textBar(cell) {
    const font = UI.select('', [['Times New Roman', 'Times New Roman'], ['Consolas', 'Consolas'], ['OneStroke', 'OneStroke']], v => Editor.run('fontName', v));
    (font.matches('select') ? font : font.querySelector('select')).dataset.live = 'font';
    const size = Live.input('', 'size', v => { if (v > 0) Editor.fontSize(v); });
    const bump = step => () => { Editor.fontSize((+size.querySelector('input').value || 13) + step); Live.sync(); };
    const top = [font, size, UI.button('A▲', bump(1), 'Grow font'), UI.button('A▼', bump(-1), 'Shrink font'), UI.icon('clear', 'Clear formatting', Editor.clear)];
    const low = [UI.button('B', act('bold'), 'Bold (Ctrl+B)'), UI.button('I', act('italic'), 'Italic (Ctrl+I)'), UI.button('U', act('underline'), 'Underline (Ctrl+U)'),
      UI.colorPicker('pen', 'Highlight', '#fff3a3', v => Editor.run('hiliteColor', v)), UI.colorPicker('color', 'Font color', '#c00000', v => Editor.run('foreColor', v)),
      UI.icon('left', 'Align left', act('justifyLeft')), UI.icon('center', 'Center', act('justifyCenter')), UI.icon('right', 'Align right', act('justifyRight'))];
    if (cell) {
      low.push(UI.select('', [['Borders', ''], ...Table.kinds.map(k => [k, k])], v => { if (v) Table.borders(v); }));
      top.push(UI.tool('rowAdd', 'Add row', Table.addRow), UI.tool('colAdd', 'Add column', Table.addColumn));
      low.push(UI.tool('rowDel', 'Delete row', Table.deleteRow), UI.tool('colDel', 'Delete column', Table.deleteColumn));
    }
    return UI.el('div', { className: 'card mini' }, [UI.el('div', { className: 'row' }, top), UI.el('div', { className: 'row' }, low)]);
  }

  function showText(point) {
    close();
    const s = getSelection();
    if (Ink.state.tool || !s.rangeCount || !page.contains(s.anchorNode) || (s.isCollapsed && !point)) return;
    const node = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement, cell = node.closest('td');
    let box = point || s.getRangeAt(0).getBoundingClientRect();
    if (!box.height && !point) box = (cell || node).getBoundingClientRect();
    bar = textBar(cell);
    holdSelection(bar);
    place(bar, box);
    Live.sync();
  }

  // The little Layout Options button beside a selected picture.
  function showPicture() {
    close();
    const img = Picker.picked();
    if (!img) return;
    const r = img.getBoundingClientRect();
    const open = UI.icon('inline', 'Layout options', () => {
      if (menu) { const old = menu; menu = null; return UI.leave(old, () => old.remove()); }
      const current = img.style.position !== 'absolute' ? 'inline' : img.style.zIndex === '-1' ? 'behind' : 'front';
      const choice = ([mode, label]) => {
        const b = UI.icon(mode, label, () => { Picker.wrap(mode); setTimeout(showPicture); }, label);
        b.setAttribute('aria-pressed', mode === current);
        return b;
      };
      menu = UI.el('div', { className: 'card mini' }, [UI.popHead('Layout options', close),
        UI.el('div', { className: 'row' }, [['inline', 'In line'], ['behind', 'Behind text'], ['front', 'In front']].map(choice)),
        Live.input('Width (cm)', 'imgW', v => { Picker.size(v, 0); }), Live.input('Height (cm)', 'imgH', v => { Picker.size(0, v); })]);
      holdSelection(menu);
      place(menu, open.getBoundingClientRect(), true);
    });
    bar = UI.el('div', { className: 'card mini float' }, [open]);
    holdSelection(bar);
    document.body.append(bar);
    bar.style.left = Math.min(innerWidth - bar.offsetWidth - 8, r.right + 8) + 'px';
    bar.style.top = Math.max(8, r.top) + 'px';
  }

  document.addEventListener('pointerdown', e => { if (!e.target.closest('.mini, .handle, dialog')) close(); }, true);
  document.addEventListener('pointerup', e => {
    if (e.button !== 0 || e.target.closest('.mini, dialog') || !e.target.closest('#page, .handle')) return;
    setTimeout(() => Picker.picked() ? showPicture() : showText()); // after the selection settles
  });
  page.addEventListener('contextmenu', e => { // the browser's own menu stays, for paste and spelling
    if (Ink.state.tool) return;
    setTimeout(() => showText({ left: e.clientX, right: e.clientX, top: e.clientY - 16, bottom: e.clientY, height: 16 }));
  });
  page.addEventListener('keydown', e => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.querySelector('main').addEventListener('scroll', close, { passive: true });
  document.getElementById('tabs').addEventListener('click', close);
  addEventListener('resize', close);
})();
