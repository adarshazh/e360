/* Drag and drop for sorting exercises. Tapping an item and then a box still works. */
{
  let d = null;
  const binAt = (x, y) => document.elementsFromPoint(x, y).map(n => n.closest?.('[data-dbin]')).find(b => b && b.dataset.dbin.split(':')[0] === d.k) || null;
  const move = () => {
    d.ghost.style.transform = `translate(${d.x - d.dx}px, ${d.y - d.dy}px)`;
    const b = binAt(d.x, d.y);
    if (b !== d.bin) { d.bin?.classList.remove('over'); b?.classList.add('over'); d.bin = b; }
  };
  const edgeScroll = () => {
    if (!d?.ghost) return;
    const el = $('#screen'), r = el.getBoundingClientRect(), top = d.y - r.top, bot = r.bottom - d.y;
    const by = top < 70 ? top - 70 : bot < 110 ? 110 - bot : 0;
    if (by) { el.scrollTop += Math.max(-12, Math.min(12, by / 5)); move(); }
    d.raf = requestAnimationFrame(edgeScroll);
  };
  const end = (drop) => {
    if (!d) return;
    const { chip, ghost, bin, k, i } = d;
    cancelAnimationFrame(d.raf);
    d = null;
    if (!ghost) return;
    Motion.dropped = { id: `${k}:${i}`, rect: ghost.getBoundingClientRect() };
    ghost.remove();
    bin?.classList.remove('over');
    chip.classList.remove('dragging');
    // A drag must not also count as a tap.
    const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
    addEventListener('click', eat, true);
    setTimeout(() => removeEventListener('click', eat, true), 60);
    if (!drop) return;
    placeItem(Number(k), i, bin ? Number(bin.dataset.dbin.split(':')[1]) : null);
  };
  document.addEventListener('pointerdown', (e) => {
    const chip = e.target.closest?.('[data-dpick],[data-dunplace]');
    if (!chip || e.button > 0 || !e.isPrimary) return;
    const [k, i] = (chip.dataset.dpick || chip.dataset.dunplace).split(':'), r = chip.getBoundingClientRect();
    d = { chip, k, i: Number(i), x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId, bin: null };
  });
  document.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.ghost) {
      if (Math.hypot(d.x - d.x0, d.y - d.y0) < 8) return;
      d.ghost = d.chip.cloneNode(true);
      d.ghost.className = 'sort-chip drag-ghost';
      d.ghost.style.width = `${d.chip.offsetWidth}px`;
      d.chip.classList.add('dragging');
      document.body.appendChild(d.ghost);
      d.raf = requestAnimationFrame(edgeScroll);
    }
    move();
  });
  document.addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); });
  document.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
}
