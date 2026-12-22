/* Motion: one place for how screens, cards and pop-ups move. Only position and opacity are animated, so it stays smooth on
   slower phones, and everything is still when the phone asks for reduced motion. */
const Motion = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)', IN = 'cubic-bezier(0.4, 0, 1, 1)';
  const WAYS = { // [new screen from, old screen to, milliseconds, old screen on top]
    push: [{ transform: 'translateX(100%)' }, { transform: 'translateX(-22%)', opacity: 0.6 }, 340, false],
    pop: [{ transform: 'translateX(-22%)', opacity: 0.6 }, { transform: 'translateX(100%)' }, 300, true],
    next: [{ transform: 'translateX(36px)', opacity: 0 }, { transform: 'translateX(-36px)', opacity: 0 }, 240, false],
    prev: [{ transform: 'translateX(-36px)', opacity: 0 }, { transform: 'translateX(36px)', opacity: 0 }, 240, false],
    fade: [{ opacity: 0 }, { opacity: 0 }, 200, false],
    soft: [{ opacity: 0.35 }, null, 180, false],
  };
  const off = (el) => calm.matches || !el.animate;
  let running = [];
  const M = {
    dropped: null,
    swap(el, html, dir) {
      running.forEach(a => a.cancel());
      running = [];
      $$('.leaving').forEach(x => x.remove());
      const way = WAYS[dir];
      if (!way || off(el) || !el.firstElementChild) { el.innerHTML = html; el.scrollTop = 0; return; }
      const [from, to, ms, oldOnTop] = way;
      let old = null;
      if (to) {
        // The old screen keeps its own elements and scroll position while it leaves.
        const inner = document.createElement('div');
        inner.style.transform = `translateY(${-el.scrollTop}px)`;
        old = document.createElement('div');
        old.className = `leaving${oldOnTop ? ' top' : ''}`;
        old.setAttribute('aria-hidden', 'true');
        old.style.padding = getComputedStyle(el).padding;
        inner.append(...el.childNodes);
        old.append(inner);
        old.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
      }
      el.innerHTML = html;
      el.scrollTop = 0;
      running.push(el.animate([from, { transform: 'none', opacity: 1 }], { duration: ms, easing: OUT }));
      if (old) {
        el.after(old);
        const a = old.animate([{ transform: 'none', opacity: 1 }, to], { duration: dir === 'fade' ? 90 : ms, easing: dir === 'fade' ? IN : OUT, fill: 'forwards' });
        running.push(a);
        a.onfinish = () => old.remove();
      }
      if (dir === 'fade') M.stagger(el);
    },
    stagger(el) {
      const box = el.firstElementChild, list = box ? [...box.children].slice(0, 8) : [];
      list.forEach((n, i) => running.push(n.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 30 + i * 28, easing: OUT, fill: 'backwards' })));
    },
    // In-place refresh: cards glide to their new place and new feedback opens gently.
    remember(el) {
      if (off(el)) return null;
      const at = {};
      el.querySelectorAll('[data-dpick],[data-dunplace]').forEach(c => { at[c.dataset.dpick || c.dataset.dunplace] = c.getBoundingClientRect(); });
      if (M.dropped) at[M.dropped.id] = M.dropped.rect;
      M.dropped = null;
      return { at, fb: new Set([...el.querySelectorAll('.ex-fb,.aside-box')].map(x => x.textContent)) };
    },
    settle(el, was) {
      if (!was) return;
      el.querySelectorAll('[data-dpick],[data-dunplace]').forEach(c => {
        const a = was.at[c.dataset.dpick || c.dataset.dunplace];
        if (!a) return;
        const b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) + Math.abs(dy) > 2) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 260, easing: OUT });
      });
      el.querySelectorAll('.ex-fb').forEach(x => { if (!was.fb.has(x.textContent)) x.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: OUT }); });
    },
    leave(x) {
      if (off(x)) { x.remove(); return; }
      x.className = `${x.className.replace(/\bxw\b/, 'xw-out').replace(/\bxbar\b/, 'xbar-out')}`;
      x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: IN, fill: 'forwards' }).onfinish = () => x.remove();
    },
  };
  return M;
})();

/* Outline shown while something loads */
function skeleton(kind) {
  const bar = (w, h = 14) => `<i style="width:${w}%;height:${h}px"></i>`;
  const text = bar(100) + bar(96) + bar(99) + bar(72);
  return `<div class="skel" role="status" aria-label="Loading">${kind === 'reader'
    ? bar(100, 52) + bar(34, 11) + bar(78, 26) + `<b></b>${text}<b></b>${text}<b></b>${bar(100, 150)}`
    : bar(38, 11) + bar(66, 24) + bar(100, 74) + bar(100, 52) + bar(100, 52) + bar(100, 210)}</div>`;
}

/* Bottom sheets can be pulled down to close */
$$('.sheet-backdrop').forEach(sheet => {
  const panel = sheet.querySelector('.sheet-panel'), head = sheet.querySelector('.sheet-head');
  let y0 = null, t0 = 0, dy = 0;
  head?.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,input')) return;
    y0 = e.clientY; t0 = performance.now(); dy = 0;
    head.setPointerCapture(e.pointerId);
    panel.style.setProperty('transition', 'none', 'important');
  });
  head?.addEventListener('pointermove', (e) => { if (y0 != null) { dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; } });
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    panel.style.removeProperty('transition');
    void panel.offsetHeight;
    panel.style.transform = '';
    if (dy > 90 || (dy > 24 && dy / (performance.now() - t0) > 0.6)) closeSheet(sheet.id);
  };
  head?.addEventListener('pointerup', end);
  head?.addEventListener('pointercancel', end);
});
