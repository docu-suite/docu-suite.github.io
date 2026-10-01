const copyStatus = document.querySelector<HTMLElement>('#copy-status');
const copyTimers = new WeakMap<HTMLButtonElement, ReturnType<typeof setTimeout>>();
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
  button.addEventListener('click', async () => {
    const tooltip = button.querySelector<HTMLElement>('.button-tooltip');
    const label = button.getAttribute('aria-label') || 'Copy command';
    try {
      await navigator.clipboard.writeText(button.dataset.copy || '');
      button.dataset.copied = '';
      button.setAttribute('aria-label', 'Copied');
      if (tooltip) tooltip.textContent = 'Copied';
      if (copyStatus) copyStatus.textContent = 'Command copied to clipboard.';
      clearTimeout(copyTimers.get(button));
      copyTimers.set(button, setTimeout(() => {
        delete button.dataset.copied;
        button.setAttribute('aria-label', label === 'Copied' ? button.title : label);
        if (tooltip) tooltip.textContent = button.title;
      }, 1800));
    } catch {
      if (tooltip) tooltip.textContent = 'Copy unavailable';
      if (copyStatus) copyStatus.textContent = 'Clipboard access is unavailable. Select and copy the command text.';
    }
  });
}

const menu = document.querySelector<HTMLButtonElement>('.menu-toggle');
const navigation = document.querySelector<HTMLElement>('#navigation');
function closeMenu() {
  menu?.setAttribute('aria-expanded', 'false');
  menu?.setAttribute('aria-label', 'Open navigation');
  navigation?.removeAttribute('data-open');
}
menu?.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true';
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  navigation?.toggleAttribute('data-open', open);
});
navigation?.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});
document.addEventListener('click', event => {
  if (event.target instanceof Node && !navigation?.contains(event.target) && !menu?.contains(event.target)) closeMenu();
});
