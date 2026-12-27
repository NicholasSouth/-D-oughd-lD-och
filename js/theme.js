// Light/dark and accent switcher. Colors themselves live in style.css.
const Theme = (() => {
  const root = document.documentElement;
  const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  root.dataset.theme = read('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  root.dataset.accent = read('accent') || 'peach';
  root.dataset.font = read('font') || 'consolas';
  const setFont = name => { root.dataset.font = name; write('font', name); };

  function controls() {
    const dark = UI.button('Dark', () => set('theme', root.dataset.theme === 'dark' ? 'light' : 'dark'));
    const accents = ['peach', 'blue', 'pink'].map(a =>
      UI.button(a[0].toUpperCase() + a.slice(1), () => set('accent', a)));
    function sync() {
      dark.setAttribute('aria-pressed', root.dataset.theme === 'dark');
      accents.forEach(b => b.setAttribute('aria-pressed', b.textContent.toLowerCase() === root.dataset.accent));
    }
    function set(key, value) { root.dataset[key] = value; write(key, value); sync(); }
    sync();
    const box = UI.group(...accents, dark);
    box.classList.add('spacer');
    return box;
  }
  return { controls, setFont };
})();
