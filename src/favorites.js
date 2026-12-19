import { initPopup } from './popup.js';

const STORE = 'favorites';
const coord = n => Number(n.toFixed(6));
export const samePlace = (a, b) => coord(a.lat) === coord(b.lat) && coord(a.lon) === coord(b.lon);
export const withoutPlace = (list, place) => list.filter(f => !samePlace(f, place));
export const withPlace = (list, { lat, lon, h, label }) =>
  [...withoutPlace(list, { lat, lon }), { lat: coord(lat), lon: coord(lon), h, label }]
    .sort((a, b) => a.label.localeCompare(b.label, 'de-CH'));

const load = () => JSON.parse(localStorage.getItem(STORE) ?? '[]');

export function initFavorites({ button, popup, current, onSave, onPick }) {
  const form = popup.querySelector('form'), input = popup.querySelector('input');
  const list = popup.querySelector('ul'), empty = popup.querySelector('p.none');
  const removeIcon = popup.querySelector('template');
  let favorites = load();

  const refresh = () => button.classList.toggle('saved', favorites.some(f => samePlace(f, current())));

  function store(next) {
    favorites = next;
    localStorage.setItem(STORE, JSON.stringify(favorites));
    render();
  }

  function row(favorite) {
    const li = document.createElement('li'), go = document.createElement('button'), remove = document.createElement('button');
    go.type = remove.type = 'button';
    go.className = 'go';
    go.textContent = favorite.label;
    if (samePlace(favorite, current())) go.setAttribute('aria-current', 'true');
    go.addEventListener('click', () => { close(); button.focus(); onPick(favorite); });
    remove.title = 'Favorit entfernen';
    remove.setAttribute('aria-label', `${favorite.label} aus den Favoriten entfernen`);
    remove.append(removeIcon.content.cloneNode(true));
    remove.addEventListener('click', () => { store(withoutPlace(favorites, favorite)); input.focus(); });
    li.append(go, remove);
    return li;
  }

  function render() {
    input.value = current().label;
    list.replaceChildren(...favorites.map(row));
    empty.hidden = favorites.length > 0;
    refresh();
  }

  const { close } = initPopup({
    button, popup, render, focus: () => (list.querySelector('.go') ?? input).focus()
  });
  input.addEventListener('focus', () => input.select());
  form.addEventListener('submit', e => {
    e.preventDefault();
    const label = input.value.trim();
    if (!label) return;
    onSave(label);
    store(withPlace(favorites, current()));
  });
  window.addEventListener('storage', e => {
    if (e.key === STORE || e.key === null) { favorites = load(); render(); }
  });
  return { refresh };
}
