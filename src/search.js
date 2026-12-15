const SEARCH_URL = 'https://api3.geo.admin.ch/rest/services/api/SearchServer';
const strip = s => new DOMParser().parseFromString(String(s), 'text/html').body.textContent || '';

export function initSearch({ input, list, onPick, onClear, onError }) {
  let results = [], sel = -1, timer, ctl;

  function show() {
    list.textContent = '';
    results.forEach((r, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option'); li.setAttribute('aria-selected', i === sel);
      li.textContent = r.label;
      li.addEventListener('mousedown', ev => { ev.preventDefault(); pick(i); });
      list.appendChild(li);
    });
    list.style.display = results.length ? 'block' : 'none';
    input.setAttribute('aria-expanded', results.length > 0);
  }
  const hide = () => { results = []; show(); };
  function pick(i) {
    const r = results[i]; if (!r) return;
    input.value = r.label; hide();
    onPick(r);
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const v = input.value.trim();
    if (!v) onClear?.();
    if (v.length < 3) { hide(); return; }
    timer = setTimeout(async () => {
      try {
        if (ctl) ctl.abort(); ctl = new AbortController();
        const u = `${SEARCH_URL}?type=locations&sr=4326&limit=8&lang=de&searchText=${encodeURIComponent(v)}`;
        const j = await (await fetch(u, { signal: ctl.signal })).json();
        results = (j.results || []).filter(r => r.attrs && Number.isFinite(+r.attrs.lat) && Number.isFinite(+r.attrs.lon))
          .map(r => ({ label: strip(r.attrs.label), lat: +r.attrs.lat, lon: +r.attrs.lon }));
        sel = -1; show();
      } catch (err) { if (err.name !== 'AbortError') onError(); }
    }, 250);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' && results.length) { sel = (sel + 1) % results.length; show(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && results.length) { sel = (sel - 1 + results.length) % results.length; show(); e.preventDefault(); }
    else if (e.key === 'Enter') { pick(sel < 0 ? 0 : sel); e.preventDefault(); }
    else if (e.key === 'Escape') hide();
  });
  input.addEventListener('blur', () => setTimeout(hide, 150));
}
