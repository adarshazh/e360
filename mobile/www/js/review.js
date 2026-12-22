/* ---------- Spaced review (same e360rev format as the website: {cardId:{box,due}}) ---------- */
const DAY_MS = 864e5, REV_GAPS = [1, 3, 7, 14, 30];
const today0 = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
function allCards() {
  const extra = [];
  Object.entries(STATE.cs || {}).forEach(([cid, qs]) => Object.entries(qs || {}).forEach(([qid, S]) => {
    const l = L.find(x => x.id === cid);
    if (l && S?.rq?.f) extra.push({ id: `${cid}-case-${qid}`, q: `Case study: ${S.rq.f}`, a: (S.rq.a || []).map(p => `• ${p}`).join('\n'), ch: `Chapter ${l.topic}` });
  }));
  return STATE.cards.filter(c => !c.lid || canOpen(c.lid)).concat(extra);
}
const dueCards = () => allCards().filter(c => !STATE.rev[c.id] || STATE.rev[c.id].due <= today0());
function reviewQueue() {
  if (!STATE.queue) STATE.queue = dueCards();
  return STATE.queue;
}
function nextReview(card, rate) {
  const box = STATE.rev[card.id]?.box || 0;
  if (rate === 'Again') return { box: 0, days: 0 };
  if (rate === 'Hard') return { box, days: 1 };
  const nb = Math.min(5, box + (rate === 'Easy' ? 2 : 1));
  return { box: nb, days: REV_GAPS[nb - 1] };
}
function rateCard(rate) {
  const q = reviewQueue(), card = q.shift();
  if (!card) return;
  const n = nextReview(card, rate);
  STATE.rev[card.id] = { box: n.box, due: today0() + n.days * DAY_MS };
  writeJSON('e360rev', STATE.rev);
  if (!n.days) q.push(card);
  else STATE.reviewedToday++;
  STATE.cardFlipped = false;
  markStudiedToday();
  toast(n.days ? `Next review in ${n.days} day${n.days > 1 ? 's' : ''}` : 'You will see this card again shortly');
}
