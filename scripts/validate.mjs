// Checks the templates, the layout, pasted lists and every internal link in the built pages.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Diagram, GROUPS, LINKS, TEMPLATES } from './content.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const errors = [];
const need = (ok, message) => ok || errors.push(message);

/* ---------- layout: no box covers another, and no line runs through a box ---------- */
function problems(d) {
  const { nodes, edges } = Diagram.layout(d);
  const out = [];
  for (const [i, a] of nodes.entries()) {
    if (![a.x, a.y, a.w, a.h].every(Number.isFinite)) out.push(`${a.id} has no place`);
    for (const b of nodes.slice(i + 1))
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        out.push(`${a.id} covers ${b.id}`);
  }
  for (const e of edges)
    for (let i = 1; i < e.pts.length; i++) {
      const [p, q] = [e.pts[i - 1], e.pts[i]];
      if (Math.abs(p[0] - q[0]) > 0.6 && Math.abs(p[1] - q[1]) > 0.6)
        out.push(`${e.from} to ${e.to} is slanted`);
      const [x0, x1, y0, y1] = [
        Math.min(p[0], q[0]),
        Math.max(p[0], q[0]),
        Math.min(p[1], q[1]),
        Math.max(p[1], q[1]),
      ];
      for (const n of nodes) {
        if (n.n.type === 'ask' && (n.id === e.from || n.id === e.to)) continue; // lines touch the slopes
        if (
          x0 < n.x + n.w - 2 &&
          x1 > n.x + 2 &&
          y0 < n.y + n.h - 2 - (n.n.type === 'doc' ? 7 : 0) &&
          y1 > n.y + 2
        )
          out.push(`${e.from} to ${e.to} runs through ${n.id}`);
      }
    }
  return out;
}
const styles = [
  {},
  { dir: 'right' },
  { dir: 'down' },
  { lanes: true },
  { lanes: true, dir: 'right' },
  { stack: false },
];

need(new Set(TEMPLATES.map((t) => t.slug)).size === TEMPLATES.length, 'Template slugs must be unique');
for (const t of TEMPLATES) {
  const d = Diagram.normalize(t.diagram);
  need(GROUPS[d.kind], `${t.slug}: unknown kind`);
  need(d.nodes.length === t.diagram.nodes.length, `${t.slug}: a box was dropped`);
  need(t.refs.every(Boolean), `${t.slug}: a reference is missing from LINKS`);
  const ids = new Set(d.nodes.map((n) => n.id));
  for (const n of t.diagram.nodes)
    for (const to of [n.boss, n.dot, ...(n.to ?? []).map((w) => w.id)].filter(Boolean))
      need(ids.has(to), `${t.slug}: ${n.id} leads to "${to}", which does not exist`);
  for (const c of Diagram.check(d)) need(c.ok, `${t.slug}: ${c.name}. ${c.fail}`);
  for (const s of styles)
    for (const p of problems(Diagram.normalize({ ...t.diagram, ...s })))
      errors.push(`${t.slug} ${JSON.stringify(s)}: ${p}`);
}
const cited = TEMPLATES.flatMap((t) => t.refs);
for (const [id, l] of Object.entries(LINKS)) {
  need(l.length === 2 && l[1].startsWith('https://'), `Link ${id}: needs a title and an https address`);
  need(cited.includes(l), `Link ${id}: not used by any template`);
}

// made-up diagrams of every shape, the same ones each time
let seed = 7;
const roll = (n) => (seed = (seed * 48271) % 2147483647) % n;
for (let k = 0; k < 400; k++) {
  const size = 2 + roll(16);
  const types = ['step', 'step', 'ask', 'doc', 'sub', 'end'];
  const nodes = Array.from({ length: size }, (_, i) => ({
    id: 'n' + i,
    type: i ? types[roll(6)] : 'start',
    text: 'word '.repeat(1 + roll(14)),
    who: ['', 'Nurse', 'Front desk', 'Lab'][roll(4)],
    boss: i ? 'n' + roll(i) : '',
    staff: !roll(4),
    to: Array.from({ length: roll(4) }, () => ({
      id: 'n' + roll(size),
      label: ['', 'Yes', 'No', 'Not sure yet'][roll(4)],
    })),
  }));
  const base = { dir: roll(2) ? 'down' : 'right', lanes: !roll(2), stack: !roll(2), nodes };
  for (const kind of ['flow', 'org'])
    for (const p of problems(Diagram.normalize({ ...base, kind }))) errors.push(`Made-up ${kind} ${k}: ${p}`);
}

/* ---------- pasted lists ---------- */
const steps = Diagram.parse(
  'flow',
  'Call comes in\n1. Nurse: Check the record.\n- Is it urgent?\nYes: Call the doctor\nNo: go to step 2\nClose the call',
).diagram;
const byText = (d, t) => d.nodes.find((n) => n.text === t);
assert.equal(steps.nodes[0].type, 'start');
assert.equal(byText(steps, 'Check the record').who, 'Nurse');
assert.equal(byText(steps, 'Close the call').type, 'end');
const urgent = byText(steps, 'Is it urgent?');
assert.equal(urgent.type, 'ask');
assert.equal(urgent.to.find((t) => t.label === 'No').id, byText(steps, 'Check the record').id);
assert.equal(byText(steps, 'Call the doctor').to[0].id, byText(steps, 'Close the call').id);

const outline = Diagram.parse('org', 'Director: Ana Ruiz\n\tNurse: Vacant\n\tInspector - Dee Cole').diagram;
assert.equal(outline.nodes[1].boss, outline.nodes[0].id);
assert.ok(outline.nodes[1].vacant);
assert.equal(outline.nodes[2].name, 'Dee Cole');

const sheet = Diagram.parse(
  'org',
  'Employee name,Job title,Reports to,FTE\n"Ruiz, Ana",Director,,1.0\nSam Lee,Nurse,"Ruiz, Ana",0.5\nVacant,Clerk,Director,1.0\nJo,Aide,Pat,1',
);
assert.equal(sheet.diagram.nodes[1].boss, sheet.diagram.nodes[0].id, 'managers are found by name');
assert.equal(sheet.diagram.nodes[2].boss, sheet.diagram.nodes[0].id, 'or by title');
assert.ok(sheet.diagram.nodes[2].vacant);
assert.equal(sheet.diagram.nodes[1].note, '0.5 FTE');
assert.equal(sheet.missing.join(), 'pat');
assert.equal(Diagram.parse('org', ' \n'), null);

/* ---------- opened files cannot break the page ---------- */
const hostile = Diagram.normalize({
  kind: 'flow',
  title: '<img src=x onerror=alert(1)>',
  key: { white: '<script>' },
  nodes: [
    { id: '"><script>', text: '<script>', color: 'red;}', to: ['a', { id: 'b' }] },
    null,
    7,
    { id: 'a', to: 'x' },
  ],
});
assert.ok(!/<script|<img/i.test(Diagram.svg(hostile) + Diagram.toHtml(hostile)), 'text is escaped');
const ring = Diagram.normalize({
  kind: 'org',
  nodes: [
    { id: 'a', boss: 'b' },
    { id: 'b', boss: 'c' },
    { id: 'c', boss: 'a' },
  ],
});
assert.equal(ring.nodes.filter((n) => !n.boss).length, 1, 'a loop of managers is broken');
for (const bad of [null, {}, { nodes: 'x' }, { kind: 'org' }]) Diagram.svg(Diagram.normalize(bad));

/* ---------- pages ---------- */
const files = [
  'index.html',
  ...['templates', 'guide'].flatMap((d) =>
    readdirSync(join(ROOT, d))
      .filter((f) => f.endsWith('.html'))
      .map((f) => `${d}/${f}`),
  ),
];
const text = new Map(files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]));
const titles = new Map();
for (const [file, page] of text) {
  const title = page.match(/<title>(.*?)<\/title>/)[1];
  need(!titles.has(title), `${file}: same title as ${titles.get(title)}`);
  titles.set(title, file);
  const description = page.match(/<meta name="description" content="(.*?)"/)[1];
  need(description.length <= 200, `${file}: description is ${description.length} characters`);
  for (const [, json] of page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g))
    JSON.parse(json);
  for (const [, href] of page.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(href)) continue;
    const [address, hash] = href.split('#');
    const [path, query] = address.split('?');
    if (query)
      need(
        TEMPLATES.some((t) => query === `use=${t.slug}`),
        `${file}: unknown template ${href}`,
      );
    let target = path ? normalize(join(dirname(file), path)) : file;
    if (target === '.' || target === './') target = 'index.html';
    if (target.endsWith('/') || ['templates', 'guide'].includes(target)) target = join(target, 'index.html');
    need(existsSync(join(ROOT, target)), `${file}: broken link ${href}`);
    if (hash && target === 'index.html')
      need(['start', 'edit', 'main'].includes(hash), `${file}: unknown view ${href}`);
    else if (hash) need(text.get(target)?.includes(`id="${hash}"`), `${file}: no section for ${href}`);
  }
}
if (errors.length) {
  console.error([...errors.slice(0, 40), `${errors.length} problems`].join('\n'));
  process.exit(1);
}
console.log(
  `${TEMPLATES.length} templates, 800 made-up diagrams, ${Object.keys(LINKS).length} links and ${files.length} pages are valid.`,
);
