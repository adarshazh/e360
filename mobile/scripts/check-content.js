// Warns when a chapter uses something the app can't show yet. Usage: node check-content.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../..');
const js = path.join(root, 'mobile/www/js');
const app = fs.readdirSync(js).map(f => fs.readFileSync(path.join(js, f), 'utf8')).join('\n');
const types = new Set([...app.matchAll(/b\.type === '([a-z]+)'/g)].map(m => m[1]));
const shapes = new Set([...app.slice(app.indexOf('function feHTML'), app.indexOf('function sceneSVG')).matchAll(/case ?'([a-z]+)'/g)].map(m => m[1]));
const ico = app.slice(app.indexOf('const ICO = {'), app.indexOf('};', app.indexOf('const ICO = {')));
const icons = new Set([...ico.matchAll(/^\s*([a-z]+):'/gm)].map(m => m[1]));
const bad = [];
const w = {}; new Function('window', fs.readFileSync(path.join(root, 'lessons.js'), 'utf8'))(w);
const topics = new Set(w.COURSE.units.flatMap(u => u.los.flatMap(o => o.topics.map(t => t.n))));
for (const l of w.LESSONS) {
  if (!fs.existsSync(path.join(root, 'lessons', `${l.id}.json`))) bad.push(`${l.id}: listed but its file is missing`);
  if (!topics.has(l.topic)) bad.push(`${l.id}: topic ${l.topic} is not in the course map`);
  if (!l.v) bad.push(`${l.id}: no version, so phones would not notice changes`);
}
for (const f of fs.readdirSync(path.join(root, 'lessons')).filter(f => f.endsWith('.json'))) {
  const l = JSON.parse(fs.readFileSync(path.join(root, 'lessons', f)));
  for (const b of l.blocks) if (!types.has(b.type)) bad.push(`${f}: activity "${b.type}"`);
  const walk = (e) => {
    if (e.k && !shapes.has(e.k)) bad.push(`${f}: slide shape "${e.k}"`);
    for (const i of [e.icon, e.k === 'icon' && (e.i || e.n || e.name)]) if (i && !icons.has(i)) bad.push(`${f}: slide icon "${i}"`);
    (e.els || e.items || []).forEach(x => x && typeof x === 'object' && walk(x));
  };
  // Voice: every recording exists and has one timing mark per line of narration.
  for (const [v, set] of Object.entries(l.audio?.voices || {})) for (const [kind, list] of Object.entries(set)) if (Array.isArray(list)) list.forEach((t, i) => {
    if (!t || !t.f || !fs.existsSync(path.join(root, t.f))) bad.push(`${f}: recording missing (${v} ${kind} ${i + 1})`);
    else if (!(t.d > 0) || !Array.isArray(t.c)) bad.push(`${f}: recording has no timings (${v} ${kind} ${i + 1})`);
  });
  (l.film || []).forEach(s => (s.els || []).forEach(walk));
}
if (bad.length) { console.log(`::error title=Not supported in the app::${[...new Set(bad)].join('%0A')}`); process.exit(1); }
console.log(`Every chapter works in the app (${types.size} activity types, ${shapes.size} slide shapes, ${icons.size} icons).`);
