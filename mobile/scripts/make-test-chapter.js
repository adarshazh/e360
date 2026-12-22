// Builds a made-up chapter 10.1 (book DI3) with every activity type. For tests only. Usage: node make-test-chapter.js <site copy>
const fs = require('fs'), d = process.argv[2] + '/';
const src = ['d1', 'd2', 'd3'].map(x => JSON.parse(fs.readFileSync(d + `lessons/${x}.json`)));
const pick = {}; src.forEach(l => l.blocks.forEach(b => { pick[b.type] = pick[b.type] || b; }));
const blocks = [{ type: 'section', h: 'A future section' }, ...Object.values(pick).filter(b => b.type !== 'section'),
  { type: 'order', h: 'Put the steps in order', intro: 'Arrange the permit steps.', items: ['Assess the <b>risk</b>', 'Isolate &amp; lock off', 'Issue the permit', 'Do the work'], done: 'Well ordered.' },
  { type: 'cloze', h: 'Fill the gaps', text: 'A [[hazard]] can cause harm; [[risk]] combines likelihood and [[severity]].', extra: ['control'] },
  { type: 'timeline', h: 'Key dates', items: [{ y: '1974', h: 'HSWA', p: 'The Act.' }, { y: '1999', h: 'MHSWR', p: 'Risk assessment duty.' }] },
  { type: 'table', cap: 'Limits', head: ['Agent', 'Limit'], rows: [['H<sub>2</sub>S', '&lt; 5 ppm']] },
  { type: 'hologram', h: 'Not invented yet' }];
const l = { ...src[2], id: 'd9', topic: '10.1', unit: 'id3', topicTitle: 'Safe working environment', title: 'Safe working environment', blocks, tutor: [], film: [], audio: null };
fs.writeFileSync(d + 'lessons/d9.json', JSON.stringify(l));
const w = {}, f = d + 'lessons.js', t = fs.readFileSync(f, 'utf8'); new Function('window', t)(w);
const { blocks: _, tutor: __, film: ___, explain: ____, case: c, ...stub } = l;
w.LESSONS.push({ ...stub, v: 'future1', day: 9, hasCase: 1 });
const cut = t.indexOf('window.LESSONS = ');
fs.writeFileSync(f, t.slice(0, cut) + 'window.LESSONS = ' + JSON.stringify(w.LESSONS) + ';\n');
