export function initPopup({ button, popup, render, focus }) {
  function open() {
    render();
    popup.hidden = false;
    popup.style.left = '0';
    const overflow = popup.getBoundingClientRect().right - (document.documentElement.clientWidth - 12);
    popup.style.left = `${-Math.max(0, overflow)}px`;
    button.setAttribute('aria-expanded', 'true');
    popup.scrollIntoView({ block: 'nearest' });
    focus();
  }

  function close() {
    popup.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }

  button.addEventListener('click', () => popup.hidden ? open() : close());
  popup.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); button.focus(); }
  });
  popup.addEventListener('focusout', e => {
    if (e.relatedTarget && e.relatedTarget !== button && !popup.contains(e.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', e => {
    if (!popup.hidden && !popup.contains(e.target) && !button.contains(e.target)) close();
  }, true);
  return { close };
}
