// Browser tests: editing, keyboard and mouse use, downloads, page errors, sideways scrolling and axe rules.
// PDFs are saved in test-output/ so that veraPDF and PAC can check them.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { chromium } from 'playwright';
import { Diagram, TEMPLATES } from './content.mjs';
import { serve } from './serve.mjs';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const OUT = fileURLToPath(new URL('../test-output/', import.meta.url));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/`;
// CHROMIUM_PATH points to a browser that is already installed
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const problems = [];

async function open(options) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`Script error: ${e.message}`));
  return page;
}
async function audit(page, label) {
  if (!(await page.evaluate('!!window.axe'))) await page.evaluate(axe);
  const found = await page.evaluate(
    `axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 160)))`,
  );
  problems.push(...found.map((f) => `${label}: ${f}`));
  if (await page.evaluate('document.documentElement.scrollWidth > innerWidth'))
    problems.push(`${label}: scrolls sideways`);
}
const focused = (page) => page.evaluate('document.activeElement.id || document.activeElement.dataset.id');
const saved = (page) =>
  page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ph-diagrams-v1'));
    return s.items.find((i) => i.id === s.cur).d;
  });
const grab = async (page, button) => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
  return { name: file.suggestedFilename(), data: readFileSync(await file.path()) };
};
const box = (page, text) => page.locator('#canvas .box', { hasText: text }).first();

// Every shape in a PDF must be painted before anything else happens (ISO 32000, figure 9). PAC checks this
// and veraPDF does not. Returns the first operator found in the wrong place.
function brokenShape(pdf) {
  for (let at = 0; (at = pdf.indexOf('stream\n', at)) > 0; at += 7) {
    if (pdf.subarray(at - 3, at).toString() === 'end') continue;
    let text;
    try {
      text = inflateSync(pdf.subarray(at + 7)).toString('latin1');
    } catch {
      continue; // not compressed
    }
    if (!/\bBT\b/.test(text)) continue; // not a page
    let drawing = false;
    for (const line of text.split('\n')) {
      const op = line.trim().split(/\s+/).at(-1);
      if (/^(m|l|c|v|y|h|re)$/.test(op)) drawing = true;
      else if (/^(f|F|f\*|S|s|B|B\*|b|b\*|n)$/.test(op)) drawing = false;
      else if (drawing && !/^W\*?$/.test(op)) return op;
    }
  }
  return null;
}

try {
  const page = await open({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });

  /* ---------- a new flowchart, by keyboard ---------- */
  await page.goto(url);
  await page.click('#connect-close');
  await page.focus('#new-flow');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#d-title');
  assert.equal(await focused(page), 'd-title', 'a new diagram asks for its title');
  await page.keyboard.type('Clinic check-in');
  assert.equal(await page.innerText('#h-edit'), 'Clinic check-in');
  await page.locator('#canvas .box').nth(1).focus();
  await page.keyboard.press('Enter');
  assert.equal(await focused(page), 'b-text', 'Enter on a box opens its words');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Greet the client');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Is there an appointment?');
  let d = await saved(page);
  assert.equal(d.nodes.length, 4, 'Enter adds the next step');
  const added = d.nodes.find((n) => n.text === 'Is there an appointment?');
  assert.equal(added.to[0].id, 'c', 'a new step goes in between');
  await page.selectOption('#b-type', 'ask');
  assert.equal(await page.inputValue('#w-l0'), 'Yes');
  assert.equal(await page.inputValue('#w-l1'), 'No');
  await page.selectOption('#w-t1', 'b');
  d = await saved(page);
  assert.equal(d.nodes.find((n) => n.id === added.id).to[1].id, 'b', 'an answer can go back');
  assert.match(await page.getAttribute(`[data-id="${added.id}"]`, 'aria-label'), /If “No”, go back to 2/);

  // arrows move between boxes, Delete removes one and undo brings it back
  await page.keyboard.press('Escape');
  assert.equal(await focused(page), added.id, 'Escape returns to the drawing');
  await page.keyboard.press('ArrowUp');
  assert.equal(await focused(page), 'b');
  await page.keyboard.press('Delete');
  assert.equal((await saved(page)).nodes.length, 3);
  assert.equal((await saved(page)).nodes.find((n) => n.id === 'a').to[0].id, added.id, 'the gap is closed');
  await page.keyboard.press('ControlOrMeta+z');
  assert.equal((await saved(page)).nodes.length, 4, 'undo');
  await page.click('#redo');
  assert.equal((await saved(page)).nodes.length, 3, 'redo');
  await page.click('#undo');
  await page.reload();
  assert.equal(await page.locator('#canvas .box').count(), 4, 'work survives a reload');

  /* ---------- mouse ---------- */
  await box(page, 'Greet the client').click();
  await page.click('[data-plus]');
  assert.equal((await saved(page)).nodes.length, 5, 'the plus adds a box');
  await page.click('#undo');
  const pull = async (from, to, dx = 0, dy = 0) => {
    const a = await from.boundingBox(),
      b = to ? await to.boundingBox() : a;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 6 });
    await page.mouse.up();
  };
  await pull(box(page, 'Greet the client'), null, 120, 0);
  assert.ok((await saved(page)).nodes.find((n) => n.id === 'b').x > 60, 'a box can be dragged');
  await page.click('#m-back');
  assert.equal((await saved(page)).nodes.find((n) => n.id === 'b').x, 0, 'and put back');
  await page.click('#m-left');
  assert.equal((await saved(page)).nodes.find((n) => n.id === 'b').x, -20, 'and moved without dragging');

  await page.goto(`${url}?use=public-message-approval`);
  await pull(box(page, 'Draft in plain language'), box(page, 'Approve the message'), 0, -60);
  assert.equal(
    (await saved(page)).nodes.find((n) => n.id === 'draft').who,
    'Health director',
    'lanes accept a drop',
  );

  await page.goto(`${url}?use=small-health-department`);
  assert.equal(new URL(page.url()).search, '', 'the template address is used once');
  await pull(box(page, 'Health Educator'), box(page, 'Nursing Supervisor'));
  assert.equal(
    (await saved(page)).nodes.find((n) => n.id === 'he').boss,
    'don',
    'dropping changes the manager',
  );
  await pull(box(page, 'Nursing Supervisor'), box(page, 'Medical Assistant'));
  assert.equal(
    (await saved(page)).nodes.find((n) => n.id === 'don').boss,
    'dir',
    'nobody reports to their own staff',
  );
  await box(page, 'Office Manager').click();
  await page.click('[data-move="1"]');
  await page.check('#k-vacant');
  assert.match(await box(page, 'Office Manager').innerHTML(), /Vacant/);
  await page.keyboard.press('Escape');

  /* ---------- lists and spreadsheets ---------- */
  await page.click('#n-start');
  await page.click('#new-list');
  await page.click('#list-form .go');
  assert.match(await page.innerText('#list-err'), /at least one line/);
  await page.check('[name=list-kind][value=org]');
  await page.fill(
    '#list-t',
    'Name\tTitle\tReports to\nAna Ruiz\tDirector\t\nSam Lee\tNurse\tAna Ruiz\nJo Kim\tClerk\tPat',
  );
  await page.click('#list-form .go');
  await page.waitForSelector('#v-edit:not([hidden])');
  d = await saved(page);
  assert.equal(d.nodes[1].boss, d.nodes[0].id);
  await page.waitForFunction(() => /pat/.test(document.querySelector('#note')?.textContent));
  await page.click('#n-start');
  await page.click('#new-list');
  await page.check('[name=list-kind][value=flow]');
  await page.click('#list-eg');
  await page.click('#list-form .go');
  assert.equal((await saved(page)).nodes.filter((n) => n.type === 'ask').length, 1);

  /* ---------- downloads ---------- */
  await page.goto(`${url}?use=incident-command`);
  await page.click('#tab-out');
  const png = await grab(page, '#x-png');
  assert.equal(png.name, 'public-health-incident-command.png');
  assert.ok(png.data.readUInt32BE(16) > 1500, 'the picture is large enough to print');
  const svg = (await grab(page, '#x-svg')).data.toString();
  assert.match(svg, /<title[^>]*>Public health incident command/);
  assert.match(svg, /data:font\/woff2/);
  const backup = (await grab(page, '#x-json')).data;
  await page.click('#n-start');
  await page.waitForSelector('#mine-list li');
  const before = await page.locator('#mine-list li').count();
  await page.locator('[data-drop]').first().click();
  await page.click('#ask-yes');
  assert.equal(await page.locator('#mine-list li').count(), before - 1, 'delete');
  const file = { name: 'b.json', mimeType: 'application/json', buffer: backup };
  await page.setInputFiles('#restore-file', file);
  await page.waitForFunction(() =>
    /1 diagram opened/.test(document.querySelector('#restore-msg').textContent),
  );
  await page.setInputFiles('#restore-file', file);
  await page.waitForFunction(() => /already here/.test(document.querySelector('#restore-msg').textContent));
  await page.setInputFiles('#restore-file', { ...file, buffer: Buffer.from('{"x":1}') });
  await page.waitForFunction(() => /does not hold/.test(document.querySelector('#restore-msg').textContent));

  /* ---------- PDFs: every template, every paper size and some awkward content ---------- */
  const long = 'Coordinación de vacunación, Łódź and naïve façade “quotes” ';
  const extra = {
    'stress-org': {
      kind: 'org',
      title: long.repeat(3),
      sub: long.repeat(3),
      key: { blue: long, coral: 'Coral things' },
      nodes: Array.from({ length: 90 }, (_, i) => ({
        id: 'n' + i,
        text: i % 7 ? `Position ${i}` : long.repeat(2),
        name: 'Zoë Núñez',
        note: i % 5 ? '' : long,
        color: ['', 'blue', 'coral'][i % 3],
        vacant: i % 11 === 3,
        boss: i ? 'n' + Math.floor((i - 1) / 4) : '',
        dot: i > 20 && i % 9 === 0 ? 'n2' : '',
      })),
    },
    'stress-deep': {
      kind: 'org',
      title: 'Thirty levels',
      nodes: Array.from({ length: 30 }, (_, i) => ({
        id: 'n' + i,
        text: 'Level ' + i,
        boss: i ? 'n' + (i - 1) : '',
      })),
    },
    'stress-flow': {
      kind: 'flow',
      numbers: true,
      nodes: Array.from({ length: 40 }, (_, i) => ({
        id: 'n' + i,
        type: ['step', 'ask', 'doc', 'sub'][i % 4],
        text: i % 6 ? `Step ${i}` : long.repeat(3),
        to: [
          { id: 'n' + (i + 1), label: 'Yes' },
          { id: 'n' + ((i * 7) % 40), label: i % 2 ? 'No' : '' },
        ],
      })),
    },
    untitled: { kind: 'flow', nodes: [{ id: 'a', text: '' }] },
  };
  await page.goto(url);
  const pdfs = [
    ...TEMPLATES.map((t) => [t.slug, t.diagram, 'letter']),
    ...Object.entries(extra).map(([k, v]) => [k, v, 'tabloid']),
    ['legal', TEMPLATES[0].diagram, 'legal'],
    ['poster', extra['stress-org'], 'poster'],
  ];
  for (const [name, diagram, paper] of pdfs) {
    const bytes = await page.evaluate(
      async ([x, p]) => {
        const blob = await DiagramPdf.make(Diagram.normalize(x), p);
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      },
      [diagram, paper],
    );
    const pdf = Buffer.from(bytes);
    writeFileSync(`${OUT}${name}.pdf`, pdf);
    assert.equal(brokenShape(pdf), null, `${name}: a shape is interrupted`);
    for (const mark of [
      '/StructTreeRoot',
      '/Figure',
      '/Alt',
      '/BBox',
      '/Outlines',
      '/DisplayDocTitle true',
      '(en-US)',
    ])
      assert.ok(pdf.includes(mark), `${name}: PDF has ${mark}`);
  }
  await page.goto(`${url}?use=quality-improvement-cycle`);
  await page.click('#tab-out');
  const pdf = await grab(page, '#x-pdf');
  assert.equal(pdf.name, 'quality-improvement-cycle.pdf');
  await page.click('#tab-look');
  await page.fill('#d-title', 'Report 報告');
  await page.click('#tab-out');
  await page.click('#x-pdf');
  await page.waitForFunction(() => /does not have 報 告/.test(document.querySelector('#note')?.textContent));

  /* ---------- accessibility ---------- */
  const pages = ['', '404.html', 'templates/', 'guide/', ...TEMPLATES.map((t) => `templates/${t.slug}.html`)];
  let views = 0;
  for (const [width, height, colorScheme] of [
    [1400, 900, 'light'],
    [1400, 900, 'dark'],
    [360, 740, 'light'],
    [320, 640, 'dark'],
  ]) {
    const at = `at ${width}px, ${colorScheme}`;
    const view = await open({ viewport: { width, height }, colorScheme });
    for (const path of pages) {
      await view.goto(url + path);
      await audit(view, `${path || 'home'} ${at}`);
      views++;
    }
    for (const slug of ['closed-loop-referral', 'small-health-department', 'community-health-improvement']) {
      await view.goto(`${url}?use=${slug}`);
      await audit(view, `${slug} list ${at}`);
      for (const i of [1, 2]) {
        await view.locator('.box').nth(i).dispatchEvent('click');
        await audit(view, `${slug} box ${i} ${at}`);
      }
      for (const tab of ['look', 'out']) {
        await view.click('#tab-' + tab);
        for (const s of await view.locator('#side summary').all()) await s.click();
        await audit(view, `${slug} ${tab} ${at}`);
      }
      views += 5;
    }
    await view.goto(`${url}#start`);
    await view.click('#new-list');
    await view.click('#list-form .go');
    await audit(view, `list dialog ${at}`);
    await view.click('#list-x');
    await view.locator('[data-drop]').first().click();
    await audit(view, `delete dialog ${at}`);
    views += 2;
  }
  // text on every box color
  const light = (hex) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  };
  const contrast = (a, b) => Math.max(light(a), light(b)) / Math.min(light(a), light(b));
  for (const [name, [, fill, line, ink, soft]] of Object.entries(Diagram.COLORS)) {
    assert.ok(Math.min(contrast(fill, ink), contrast(fill, soft)) >= 4.5, `${name}: text contrast`);
    assert.ok(contrast('#ffffff', line) >= 3, `${name}: outline contrast`);
  }
  assert.deepEqual(problems, []);
  console.log(
    `Features work, ${pdfs.length} PDFs are ready in test-output, and ${views} views have no automated accessibility violations.`,
  );
} finally {
  await browser.close();
  server.close();
}
