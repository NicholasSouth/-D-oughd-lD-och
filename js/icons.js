// Original line icons. Trusted constants, the only strings used as markup.
const ICONS = Object.fromEntries(Object.entries({
  paste: 'M8 4H5v17h14V4h-3M9 2h6v4H9z', cut: 'M8 3l8 13M16 3L8 16M7 16a2.5 2.5 0 1 0 .1 0M17 16a2.5 2.5 0 1 0 .1 0',
  copy: 'M9 8h11v13H9zM6 16H4V3h11v2', clear: 'M5 16l9-11 6 5-8 10H9zM9 11l6 5M14 21h7',
  pen: 'M5 17l10-13 4 3L9 20l-5 1z', color: 'M5 19L12 4l7 15M8 13h8',
  left: 'M3 5h18M3 10h12M3 15h18M3 20h12', center: 'M3 5h18M6 10h12M3 15h18M6 20h12',
  right: 'M3 5h18M9 10h12M3 15h18M9 20h12', justify: 'M3 5h18M3 10h18M3 15h18M3 20h18',
  page: 'M5 3h14v7M5 21v-7h14v7M2 12h20', table: 'M3 4h18v16H3zM3 10h18M3 15h18M9 4v16M15 4v16',
  file: 'M6 2h9l4 4v16H6zM14 2v5h5', open: 'M3 6h6l2 3h10v11H3z', save: 'M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6',
  pdf: 'M6 2h9l4 4v16H6zM12 9v8M9 14l3 3 3-3', word: 'M6 2h9l4 4v16H6zM9 11l1.5 7 2-5 2 5 1.5-7',
  chevron: 'M6 15l6-6 6 6'
}).map(([k, d]) => [k, `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`]));
// Ribbon icons added for the clearer buttons.
Object.entries({
  header: 'M6 2h12v20H6zM9 6h6M9 18h6', tableSet: 'M3 4h18v16H3zM3 10h18M9 4v16M15 14h4M17 12v4',
  rowAdd: 'M3 3h18v8H3zM12 14v8M8 18h8', colAdd: 'M3 3h8v18H3zM18 8v8M14 12h8',
  rowDel: 'M3 3h18v8H3zM9 15l6 6M15 15l-6 6', colDel: 'M3 3h8v18H3zM15 9l6 6M21 9l-6 6',
  picture: 'M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 6M15 8h.1', inline: 'M3 4h18M3 20h18M3 12h4M17 12h4M9 9h6v6H9z',
  behind: 'M7 7h10v10H7zM2 9h5M17 9h5M2 15h5M17 15h5M9 12h6', front: 'M2 5h20M2 19h20M6 8h12v8H6zM9 12h6',
  pattern: 'M4 4h16v16H4zM4 9h16M4 15h16M9 4v16M15 4v16', number: 'M10 3L8 21M16 3l-2 18M4 9h16M3 15h16',
  turn: 'M4 9h11v11H4zM10 4h4a6 6 0 016 6v2M17 9l3 3 3-3', size: 'M6 2h9l4 4v16H6zM9 11h7M9 15h7',
  find: 'M10 4a6 6 0 100 12 6 6 0 000-12zM15 15l6 6', replace: 'M4 8h14l-4-4M20 16H6l4 4', launch: 'M4 4v8M4 4h8M9 9l10 10M19 11v8h-8'
}).forEach(([k, d]) => ICONS[k] = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`);
ICONS.close = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
Object.entries({
  type: 'M5 5h14M12 5v14M9 19h6', select: 'M5 3l14 9-6 1-3 6z', lasso: 'M12 4c5 0 9 2.500 9 6s-4 6-9 6-9-2.500-9-6 4-6 9-6zM7 15c-2 2 0 4 2 6',
  marker: 'M9 14l-3 3v3h5l2-2M9 14l8-10 4 4-8 10z', eraser: 'M5 15l9-10 6 6-8 9H9zM4 21h16', strokeErase: 'M3 9c4-8 8 8 12 0M14 14l6 6M20 14l-6 6',
  undo: 'M9 5L4 10l5 5M4 10h10a6 6 0 010 12', redo: 'M15 5l5 5-5 5M20 10H10a6 6 0 000 12', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',
  shapes: 'M3 3h9v9H3zM16 13a5 5 0 100 10 5 5 0 000-10zM4 21l7-7', grid: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18'
}).forEach(([k, d]) => ICONS[k] = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`);
