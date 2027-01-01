'use strict';
// Makes a tagged PDF/UA-1 file. The first page holds the drawing, marked as a figure with a description.
// The pages after it hold the same diagram as tagged lists, so nobody has to rely on the picture.
// PDFKit and the fonts load only when someone asks for a PDF.
const DiagramPdf = (() => {
  const here = document.currentScript.src;
  const asset = (path) => new URL('../' + path, here).href;
  const INK = '#10231f',
    MUTED = '#48605a',
    GREEN = '#0b5c4e';
  const PAPERS = { letter: [612, 792], legal: [612, 1008], tabloid: [792, 1224], poster: [1728, 2592] };
  let ready;
  const load = () =>
    (ready ??= (async () => {
      const font = async (name) => {
        const res = await fetch(asset(`fonts/PublicSans-${name}.ttf`));
        if (!res.ok) throw new Error(`Font ${name}: ${res.status}`);
        return res.arrayBuffer();
      };
      const lib = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = asset('vendor/pdfkit.standalone.js');
        s.onload = resolve;
        s.onerror = () => reject(new Error('PDFKit did not load'));
        document.head.append(s);
      });
      const [regular, bold] = await Promise.all([font('Regular'), font('Bold'), lib]);
      return { regular, bold };
    })().catch((e) => {
      ready = null;
      throw e;
    }));

  const MARGIN = 48;
  // How the drawing sits on a sheet: the better way round, and how large the 15 point box text becomes
  function fit(d, paper) {
    const scene = Diagram.scene(d, { heading: false });
    const [, , w, h] = scene.view;
    const title = d.title.trim() ? 1 : 0;
    const tries = [PAPERS[paper], [...PAPERS[paper]].reverse()].map(([pw, ph]) => {
      const top = MARGIN + title * 30 + (d.sub.trim() ? 18 : 0) + 6;
      return {
        size: [pw, ph],
        top,
        scale: Math.min(1, (pw - MARGIN * 2) / w, (ph - top - MARGIN - 14) / h),
      };
    });
    const best = tries[0].scale >= tries[1].scale ? tries[0] : tries[1];
    return { ...best, scene, text: Math.round(15 * best.scale * 10) / 10 };
  }

  async function make(d, paper = 'letter') {
    const fonts = await load();
    const title = (d.title.trim() || 'Untitled diagram').replace(/\s+/g, ' ');
    const page = fit(d, paper);
    const doc = new PDFDocument({
      size: page.size,
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      pdfVersion: '1.7',
      subset: 'PDF/UA',
      tagged: true,
      displayTitle: true,
      lang: 'en-US',
      bufferPages: true,
      font: fonts.regular,
      info: {
        Title: title,
        Author: 'Public Health Diagram Studio',
        Subject: d.kind === 'org' ? 'Organizational chart' : 'Flowchart',
        Creator: 'Public Health Diagram Studio',
      },
    });
    // PDFKit adds an optional list of glyphs (CIDSet) that leaves out the parts of accented letters, which
    // fails PDF/UA. It does so only when subset is the number 1, and the file's metadata reads the same.
    doc.subset = '1';
    const chunks = [];
    const done = new Promise((resolve, reject) => {
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(new Blob(chunks, { type: 'application/pdf' })));
      doc.on('error', reject);
    });
    doc.registerFont('R', fonts.regular);
    doc.registerFont('B', fonts.bold);

    // A missing letter would print as an empty box and fail accessibility checks, so stop and say so.
    const words = Diagram.words(d);
    const about = Diagram.summary(d);
    doc.font('R');
    const face = doc._font.font;
    const every = JSON.stringify([title, d.sub, about, words, d.key, d.nodes.map((n) => n.to)]);
    const missing = [...new Set(every)].filter(
      (c) => !/\s/.test(c) && !face.hasGlyphForCodePoint(c.codePointAt(0)),
    );
    if (missing.length) {
      const error = new Error('Missing characters');
      error.friendly = `The PDF font does not have ${missing.slice(0, 6).join(' ')}. Replace ${missing.length === 1 ? 'it' : 'them'}, or download a PNG image instead.`;
      throw error;
    }

    let y = MARGIN;
    const node = (parent, type, options = {}, attrs) => {
      const e = doc.struct(type, options);
      if (attrs) e.dictionary.data.A = attrs;
      parent.add(e);
      return e;
    };
    const write = (el, text, x, w, { font = 'R', size = 11, gap = 2.5, color = INK } = {}) => {
      el.add(() => {
        doc.font(font).fontSize(size).fillColor(color).text(text, x, y, { width: w, lineGap: gap });
      });
      el.end();
      y = doc.y;
    };
    const measure = (text, w, { font = 'R', size = 11, gap = 2.5 } = {}) =>
      doc.font(font).fontSize(size).heightOfString(text, { width: w, lineGap: gap });

    const root = doc.struct('Document');
    doc.addStructure(root);
    doc.outline.addItem(title);
    const wide = page.size[0] - MARGIN * 2;
    // the title shrinks to one line, which the page fit relies on
    let size = 20;
    while (size > 9 && doc.font('B').fontSize(size).widthOfString(title) > wide) size -= 0.5;
    write(node(root, 'H1', { title }), title, MARGIN, wide, { font: 'B', size, gap: 0, color: '#0c3a34' });
    if (d.sub.trim()) {
      let small = 11;
      while (small > 7 && doc.font('R').fontSize(small).widthOfString(d.sub) > wide) small -= 0.5;
      y += 2;
      write(node(root, 'P'), d.sub.trim(), MARGIN, wide, { size: small, color: MUTED });
    }

    /* ---------- the drawing ---------- */
    const [vx, vy, vw, vh] = page.scene.view;
    const k = page.scale;
    const left = (page.size[0] - vw * k) / 2,
      top = page.top;
    const figure = node(
      root,
      'Figure',
      { alt: `${about} The same content follows as text.` },
      {
        O: 'Layout',
        Placement: 'Block',
        BBox: [left, page.size[1] - top - vh * k, left + vw * k, page.size[1] - top],
      },
    );
    figure.add(() => {
      doc.save();
      doc.translate(left, top).scale(k).translate(-vx, -vy);
      const s = page.scene;
      for (const p of [...s.back, ...s.lines, ...s.nodes.flatMap((n) => n.art), ...s.front, ...s.extra]) {
        if (p.t !== undefined) {
          doc
            .font(p.bold ? 'B' : 'R')
            .fontSize(p.size)
            .fillColor(p.fill);
          const w = doc.widthOfString(p.t);
          doc.text(p.t, p.left ? p.x : p.x - w / 2, p.y, { lineBreak: false, baseline: 'alphabetic' });
          continue;
        }
        // PDF allows no color or line settings between drawing a shape and painting it, so set them first.
        if (p.fill) doc.fillColor(p.fill);
        if (p.stroke) {
          doc.strokeColor(p.stroke).lineWidth(p.width ?? 1);
          p.dash ? doc.dash(p.dash[0], { space: p.dash[1] }) : doc.undash();
        }
        doc.path(p.d);
        if (p.fill && p.stroke) doc.fillAndStroke();
        else if (p.fill) doc.fill();
        else doc.stroke();
      }
      doc.restore();
    });
    figure.end();

    /* ---------- the same thing in words ---------- */
    const sheet = { size: 'LETTER', margins: { top: 60, bottom: 66, left: 60, right: 60 } };
    const X = 60,
      W = 612 - 120,
      BOTTOM = 792 - 66;
    const room = (h) => {
      if (y + Math.min(h, BOTTOM - 60) <= BOTTOM) return;
      doc.addPage(sheet);
      y = 60;
    };
    doc.addPage(sheet);
    y = 60;
    doc.outline.addItem('In words');
    write(node(root, 'H2', { title: 'In words' }), 'In words', X, W, { font: 'B', size: 16, color: GREEN });
    y += 4;
    write(node(root, 'P'), about, X, W);
    y += 8;
    const DECIMAL = { O: 'List', ListNumbering: 'Decimal' },
      DISC = { O: 'List', ListNumbering: 'Disc' };
    const list = (parent, items, x, w, attrs) => {
      const el = node(parent, 'L', {}, attrs);
      for (const it of items) {
        const text = typeof it === 'string' ? it : Diagram.head(it);
        const mark = it.n ? `${it.n}.` : '•';
        const indent = it.n ? 26 : 14;
        const style = typeof it === 'string' ? {} : { font: 'B' };
        room(measure(text, w - indent, style) + (it.meta?.length || it.next?.length ? 34 : 0));
        const li = node(el, 'LI');
        const at = y;
        write(node(li, 'Lbl'), mark, x, indent, style);
        y = at;
        const body = node(li, 'LBody');
        write(node(body, 'P'), text, x + indent, w - indent, style);
        for (const m of it.meta ?? []) {
          room(measure(m, w - indent));
          write(node(body, 'P'), m, x + indent, w - indent, { color: MUTED });
        }
        y += 3;
        if (it.next?.length) list(body, it.next, x + indent, w - indent, DISC);
        // very deep charts stop moving right so that there is always room for words
        const step = x > 260 ? 0 : 14;
        if (it.kids?.length) list(body, it.kids, x + step, w - step, DISC);
        body.end();
        li.end();
        y += it.n ? 4 : 1;
      }
      el.end();
    };
    if (words.length) list(root, words, X, W, words[0].n ? DECIMAL : DISC);
    const keys = [...new Set(d.nodes.map((n) => Diagram.autoColor(d, n)))].filter((c) => d.key[c]?.trim());
    if (keys.length) {
      room(70);
      y += 12;
      doc.outline.addItem('What the colors mean');
      write(node(root, 'H2', { title: 'What the colors mean' }), 'What the colors mean', X, W, {
        font: 'B',
        size: 16,
        color: GREEN,
      });
      y += 4;
      const named = keys.map((c) => {
        const own = d.nodes.filter((n) => Diagram.autoColor(d, n) === c).map(Diagram.label);
        return `${d.key[c].trim()} (${Diagram.COLORS[c][0].toLowerCase()}): ${own.join(', ')}`;
      });
      list(root, named, X, W, DISC);
    }
    root.end();

    const { count } = doc.bufferedPageRange();
    const name = title.length > 70 ? title.slice(0, 69).trimEnd() + '…' : title;
    for (let i = 0; i < count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;
      const x = doc.page.margins.left,
        w = doc.page.width - x * 2,
        at = doc.page.height - 34;
      doc.markContent('Artifact', { type: 'Pagination' });
      doc.font('R').fontSize(9).fillColor(MUTED);
      doc.text(name, x, at, { width: w - 90, lineBreak: false });
      doc.text(`Page ${i + 1} of ${count}`, x + w - 90, at, { width: 90, align: 'right', lineBreak: false });
      doc.endMarkedContent();
    }
    doc.end();
    return done;
  }
  return { make, fit, PAPERS };
})();
