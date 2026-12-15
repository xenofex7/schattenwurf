export const daysInMonth = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
const weekday = date => (new Date(Date.UTC(date.y, date.mo - 1, date.d)).getUTCDay() + 6) % 7;

export function monthWeeks(y, mo) {
  const cells = [...Array(weekday({ y, mo, d: 1 })).fill(null), ...Array.from({ length: daysInMonth(y, mo) }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

export function addDays({ y, mo, d }, n) {
  const t = new Date(Date.UTC(y, mo - 1, d + n));
  return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function addMonths({ y, mo, d }, n) {
  const i = y * 12 + mo - 1 + n, ny = Math.floor(i / 12), nmo = i % 12 + 1;
  return { y: ny, mo: nmo, d: Math.min(d, daysInMonth(ny, nmo)) };
}

const KEYS = {
  ArrowLeft: c => addDays(c, -1),
  ArrowRight: c => addDays(c, 1),
  ArrowUp: c => addDays(c, -7),
  ArrowDown: c => addDays(c, 7),
  Home: c => addDays(c, -weekday(c)),
  End: c => addDays(c, 6 - weekday(c)),
  PageUp: (c, shift) => addMonths(c, shift ? -12 : -1),
  PageDown: (c, shift) => addMonths(c, shift ? 12 : 1)
};
const same = (a, b) => a.y === b.y && a.mo === b.mo && a.d === b.d;

export function initCalendar({ button, popup, months, selected, today, onPick }) {
  const title = popup.querySelector('.cal-title'), body = popup.querySelector('tbody');
  let cursor;

  function render() {
    title.textContent = `${months[cursor.mo - 1]} ${cursor.y}`;
    body.replaceChildren(...monthWeeks(cursor.y, cursor.mo).map(week => {
      const tr = document.createElement('tr');
      tr.append(...week.map(d => {
        const td = document.createElement('td');
        if (d) td.append(dayButton({ y: cursor.y, mo: cursor.mo, d }));
        return td;
      }));
      return tr;
    }));
  }

  function dayButton(date) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = date.d;
    b.tabIndex = same(date, cursor) ? 0 : -1;
    b.setAttribute('aria-label', `${date.d}. ${months[date.mo - 1]} ${date.y}`);
    b.setAttribute('aria-pressed', same(date, selected()));
    if (same(date, today())) b.setAttribute('aria-current', 'date');
    b.addEventListener('click', () => { close(); button.focus(); onPick(date); });
    return b;
  }

  const focusDay = () => body.querySelector('[tabindex="0"]').focus();

  function open() {
    cursor = selected();
    render();
    popup.hidden = false;
    popup.style.left = '0';
    const overflow = popup.getBoundingClientRect().right - (document.documentElement.clientWidth - 12);
    popup.style.left = `${-Math.max(0, overflow)}px`;
    button.setAttribute('aria-expanded', 'true');
    popup.scrollIntoView({ block: 'nearest' });
    focusDay();
  }

  function close() {
    popup.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  button.addEventListener('click', () => popup.hidden ? open() : close());
  for (const b of popup.querySelectorAll('[data-months]')) {
    b.addEventListener('click', () => { cursor = addMonths(cursor, Number(b.dataset.months)); render(); });
  }
  body.addEventListener('keydown', e => {
    const move = KEYS[e.key];
    if (!move) return;
    e.preventDefault();
    cursor = move(cursor, e.shiftKey);
    render();
    focusDay();
  });
  popup.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); button.focus(); }
  });
  popup.addEventListener('focusout', e => {
    if (e.relatedTarget && e.relatedTarget !== button && !popup.contains(e.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', e => {
    if (!popup.hidden && !popup.contains(e.target) && !button.contains(e.target)) close();
  }, true);
}
