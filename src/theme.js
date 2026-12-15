export function initTheme(select) {
  const root = document.documentElement;
  select.value = root.dataset.theme ?? '';
  select.addEventListener('change', () => {
    if (select.value) root.dataset.theme = select.value; else delete root.dataset.theme;
    localStorage.setItem('theme', select.value);
  });
}
