// Grid overlay for development. Does nothing on the live page.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) addEventListener('keydown', e => {
  if (e.key.toLowerCase() !== 'g' || e.ctrlKey || e.metaKey || e.target.closest?.('input,textarea')) return;
  const old = document.querySelector('.guide'); if (old) return old.remove();
  const g = document.createElement('div'); g.className = 'guide'; g.innerHTML = '<i></i>'.repeat(+getComputedStyle(document.documentElement).getPropertyValue('--cols')); document.body.append(g);
});
