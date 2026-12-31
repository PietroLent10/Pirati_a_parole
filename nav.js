// Telecomando: le frecce spostano il fuoco sul pulsante più vicino in quella direzione.
(() => {
  const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const center = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  addEventListener('keydown', (ev) => {
    if (ev.repeat && ev.key === 'Enter') return ev.preventDefault();
    const d = DIR[ev.key];
    if (!d) return;
    ev.preventDefault();
    const all = [...document.querySelectorAll('button, a[href]')].filter((e) => e.offsetParent && !e.disabled);
    const now = document.activeElement;
    if (!all.includes(now)) return all[0] && all[0].focus();
    const [x, y] = center(now);
    let best, score = Infinity;
    for (const e of all) {
      const [a, b] = center(e);
      const forward = (a - x) * d[0] + (b - y) * d[1];
      const side = Math.abs((a - x) * d[1]) + Math.abs((b - y) * d[0]);
      if (e !== now && forward > 5 && forward + side * 2 < score) { best = e; score = forward + side * 2; }
    }
    if (best) best.focus();
  });
})();
