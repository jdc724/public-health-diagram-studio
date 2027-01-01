'use strict';
// What a diagram is, how it is laid out, and how it is described in words.
// Nothing here touches the page, so the browser, the build and the tests all share it.
//
// A diagram:  { kind: 'flow' | 'org', title, sub, about, dir: 'down' | 'right', key: { blue: 'Name' }, nodes }
// Flow node:  { id, type, text, who, note, color, to: [{ id, label }], x, y }   (x and y nudge it by hand)
// Org node:   { id, text, name, note, color, boss, dot, staff, vacant }
const Diagram = (() => {
  const TYPES = {
    start: 'Start',
    step: 'Step',
    ask: 'Decision',
    doc: 'Form or record',
    sub: 'Other process',
    end: 'End',
  };
  // name, fill, outline, text, small text. Small text has at least 4.5:1 contrast on its fill.
  const COLORS = {
    white: ['White', '#ffffff', '#0b5c4e', '#10231f', '#3f554f'],
    green: ['Green', '#dff1ea', '#0b5c4e', '#10231f', '#34504a'],
    blue: ['Blue', '#dff0fb', '#1b658f', '#10231f', '#34505f'],
    coral: ['Coral', '#ffe5db', '#a8452a', '#10231f', '#5d4036'],
    yellow: ['Yellow', '#fdf3bf', '#776300', '#10231f', '#55491c'],
    purple: ['Purple', '#ebe5fa', '#5f4aa8', '#10231f', '#4a4166'],
    gray: ['Gray', '#e9eeec', '#566963', '#10231f', '#3f4f4a'],
    dark: ['Dark green', '#0c3a34', '#0c3a34', '#ffffff', '#d5e7e1'],
  };
  const LINE = '#48605a',
    INK = '#10231f',
    MUTED = '#48605a';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  /* ---------- text ---------- */
  function textWidth(text, size, bold) {
    const table = bold ? WIDTHS.bold : WIDTHS.regular;
    let w = 0;
    for (const c of text) {
      const code = c.codePointAt(0);
      w += table[code - 32] ?? WIDTHS.more[code]?.[bold ? 1 : 0] ?? (code > 0x2e80 ? 1000 : 640);
    }
    return (w * size) / 1000;
  }
  function wrap(text, max, size, bold) {
    const lines = [];
    for (const part of String(text).split('\n')) {
      let line = '';
      for (let word of part.split(/\s+/).filter(Boolean)) {
        const next = line ? line + ' ' + word : word;
        if (textWidth(next, size, bold) <= max) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        while (textWidth(word, size, bold) > max) {
          let n = word.length - 1;
          while (n > 1 && textWidth(word.slice(0, n), size, bold) > max) n--;
          lines.push(word.slice(0, n));
          word = word.slice(n);
        }
        line = word;
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  /* ---------- tidy anything that is opened, pasted or stored ---------- */
  const str = (v, n = 400) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
  const num = (v) => (Number.isFinite(v) ? Math.max(-4000, Math.min(4000, Math.round(v))) : 0);
  function normalize(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    const kind = d.kind === 'org' ? 'org' : 'flow';
    const seen = new Set();
    const nodes = (Array.isArray(d.nodes) ? d.nodes : [])
      .filter((n) => n && typeof n === 'object')
      .slice(0, 400)
      .map((n, i) => {
        let id = str(n.id, 40).replace(/[^\w-]/g, '') || 'n' + i;
        while (seen.has(id)) id += 'x';
        seen.add(id);
        const base = {
          id,
          text: str(n.text),
          note: str(n.note),
          color: Object.hasOwn(COLORS, n.color) ? n.color : '',
        };
        return kind === 'org'
          ? {
              ...base,
              name: str(n.name),
              boss: str(n.boss, 40),
              dot: str(n.dot, 40),
              staff: !!n.staff,
              vacant: !!n.vacant,
            }
          : {
              ...base,
              type: Object.hasOwn(TYPES, n.type) ? n.type : 'step',
              who: str(n.who, 120),
              to: (Array.isArray(n.to) ? n.to : [])
                .map((t) =>
                  typeof t === 'string'
                    ? { id: t, label: '' }
                    : { id: str(t?.id, 40), label: str(t?.label, 120) },
                )
                .slice(0, 12),
              x: num(n.x),
              y: num(n.y),
            };
      });
    const by = new Map(nodes.map((n) => [n.id, n]));
    for (const n of nodes) {
      if (kind === 'flow') {
        // an answer may lead nowhere yet, and the checks point that out
        for (const t of n.to) if (!by.has(t.id) || t.id === n.id) t.id = '';
        if (n.type !== 'ask') n.to = n.to.filter((t) => t.id);
      } else {
        if (!by.has(n.boss) || n.boss === n.id) n.boss = '';
        if (!by.has(n.dot) || n.dot === n.id || n.dot === n.boss) n.dot = '';
      }
    }
    if (kind === 'org')
      for (const n of nodes) {
        const path = new Set([n.id]);
        for (let at = n; at.boss; at = by.get(at.boss)) {
          if (path.has(at.boss)) {
            at.boss = '';
            break;
          }
          path.add(at.boss);
        }
      }
    const key = {};
    for (const c in COLORS) if (d.key && str(d.key[c], 80)) key[c] = str(d.key[c], 80);
    return {
      kind,
      title: str(d.title, 200),
      sub: str(d.sub, 200),
      about: str(d.about, 2000),
      dir: d.dir === 'right' ? 'right' : 'down',
      lanes: kind === 'flow' && !!d.lanes,
      numbers: kind === 'flow' && !!d.numbers,
      stack: d.stack !== false,
      key,
      nodes,
    };
  }

  /* ---------- boxes ---------- */
  const autoColor = (d, n) =>
    n.color ||
    (d.kind === 'org'
      ? n.boss
        ? 'white'
        : 'dark'
      : { start: 'dark', end: 'dark', ask: 'blue', doc: 'yellow', sub: 'gray' }[n.type] || 'white');
  function box(d, n) {
    const org = d.kind === 'org';
    const size = 15,
      small = 13;
    const main = n.text.trim() || (org ? 'Untitled position' : 'Empty ' + TYPES[n.type].toLowerCase());
    const extra = [];
    if (org) {
      if (n.vacant) extra.push(['Vacant', false]);
      else if (n.name.trim()) extra.push([n.name, false]);
    } else if (n.who.trim() && !d.lanes) extra.push([n.who, false]);
    if (n.note.trim()) extra.push([n.note, false]);
    const other = org && n.dot && d.nodes.find((o) => o.id === n.dot);
    if (other) extra.push([`Also reports to ${label(other)}`, false]);
    const fit = (max) => [
      ...wrap(main, max, size, true).map((t) => ({ t, size, bold: true, h: 19 })),
      ...extra.flatMap(([text], i) =>
        wrap(text, max, small).map((t, j) => ({ t, size: small, bold: false, h: 17 + (j ? 0 : i ? 2 : 4) })),
      ),
    ];
    if (!org && n.type === 'ask') {
      // the widest rectangle inside a diamond: text width / w + text height / h = 1
      let best;
      for (let w = 210; w <= 360; w += 10) {
        const lines = fit(w * 0.56);
        const h = Math.max(86, sum(lines.map((l) => l.h)) / 0.42);
        best = { w, h: Math.round(h), lines };
        if (h <= w * 0.62) break;
      }
      return best;
    }
    const w = org ? 190 : 210;
    const lines = fit(w - (n.type === 'sub' ? 48 : n.type === 'start' || n.type === 'end' ? 44 : 28));
    return { w, h: Math.max(48, sum(lines.map((l) => l.h)) + (n.type === 'doc' ? 34 : 24)), lines };
  }

  /* ---------- placing a row of things as close as possible to where they want to be ---------- */
  // items: [{ want, weight, half }] in order. Returns centers that keep every gap.
  function settle(items, gap) {
    const shift = [0];
    for (let i = 1; i < items.length; i++)
      shift[i] = shift[i - 1] + items[i - 1].half + items[i].half + gap(items[i - 1], items[i]);
    const groups = [];
    items.forEach((it, i) => {
      groups.push({ v: it.want - shift[i], w: it.weight, n: 1 });
      while (groups.length > 1 && groups.at(-2).v > groups.at(-1).v) {
        const b = groups.pop(),
          a = groups.at(-1);
        a.v = (a.v * a.w + b.v * b.w) / (a.w + b.w);
        a.w += b.w;
        a.n += b.n;
      }
    });
    return groups.flatMap((g) => Array(g.n).fill(g.v)).map((v, i) => v + shift[i]);
  }

  /* ---------- flowchart layout ----------
     Works along "m" (the way the chart runs) and "c" (across it), so down and right share one method.
     Steps sit in rows. Lines only travel between rows, so they never pass through a box. */
  const laneNames = (d) => {
    const names = [...new Set(d.nodes.map((n) => n.who.trim()).filter(Boolean))];
    return d.nodes.some((n) => !n.who.trim()) ? [...names, ''] : names;
  };
  function flow(d) {
    const right = d.dir === 'right';
    const lanes = d.lanes && d.nodes.some((n) => n.who.trim()) ? laneNames(d) : null;
    const N = new Map(
      d.nodes.map((n, i) => {
        const b = box(d, n);
        return [
          n.id,
          {
            id: n.id,
            n,
            i,
            b,
            M: right ? b.w : b.h,
            C: right ? b.h : b.w,
            lane: lanes ? lanes.indexOf(n.who.trim()) : 0,
            out: [],
            in: [],
          },
        ];
      }),
    );
    const all = [...N.values()];
    const edges = [];
    for (const a of all)
      a.n.to.forEach((t, k) => {
        if (!t.id || a.n.to.findIndex((o) => o.id === t.id && o.label === t.label) !== k) return;
        const lines = t.label.trim() ? wrap(t.label, 120, 13, true) : [];
        const w = lines.length ? Math.max(...lines.map((l) => textWidth(l, 13, true))) + 12 : 0,
          h = lines.length ? lines.length * 16 + 4 : 0;
        const e = { a, b: N.get(t.id), k, lines, w, h, lm: right ? w : h, lc: right ? h : w };
        edges.push(e);
        a.out.push(e);
        e.b.in.push(e);
      });

    // steps that go back to an earlier one
    const state = new Map();
    const seq = [];
    const visit = (a) => {
      state.set(a, 1);
      seq.push(a);
      for (const e of a.out) {
        if (state.get(e.b) === 1) e.back = true;
        else if (!state.has(e.b)) visit(e.b);
      }
      state.set(a, 2);
    };
    const first = [...all.filter((a) => a.n.type === 'start'), ...all.filter((a) => !a.in.length), ...all];
    for (const a of first) if (!state.has(a)) visit(a);

    // rows: as early as possible, but after everything that leads there
    const row = (a) => (a.row ??= Math.max(-1, ...a.in.filter((e) => !e.back).map((e) => row(e.a))) + 1);
    all.forEach(row);
    for (const a of all)
      if (!a.in.length && a.n.type !== 'start') {
        const next = a.out.filter((e) => !e.back).map((e) => e.b.row);
        if (next.length) a.row = Math.min(...next) - 1;
      }
    const rows = Array.from({ length: Math.max(0, ...all.map((a) => a.row)) + 1 }, () => []);
    for (const a of seq) rows[a.row].push(a);

    // a line that skips rows holds a place in each one; lines to the same box share it
    const places = new Map();
    const links = [];
    for (const e of edges.filter((x) => !x.back)) {
      let from = e.a;
      for (let r = e.a.row + 1; r < e.b.row; r++) {
        const id = e.b.id + '@' + r;
        let p = places.get(id);
        if (!p) {
          p = { id, pass: true, row: r, M: 0, C: 0, lane: e.b.lane, target: e.b };
          places.set(id, p);
          rows[r].push(p);
        }
        links.push({ from, to: p, first: e.k, src: e.a.i });
        from = p;
      }
      links.push({ from, to: e.b, first: e.k, src: e.a.i });
    }
    const ups = new Map(),
      downs = new Map();
    for (const l of links) {
      (ups.get(l.to) ?? ups.set(l.to, []).get(l.to)).push(l);
      (downs.get(l.from) ?? downs.set(l.from, []).get(l.from)).push(l);
    }

    // order inside each row: fewest crossings found in a few sweeps
    const index = () => rows.forEach((r) => r.forEach((it, i) => (it.o = i)));
    const crossings = () => {
      let n = 0;
      for (let r = 0; r < rows.length - 1; r++) {
        const ls = links.filter((l) => l.from.row === r);
        for (let i = 0; i < ls.length; i++)
          for (let j = i + 1; j < ls.length; j++)
            if ((ls[i].from.o - ls[j].from.o) * (ls[i].to.o - ls[j].to.o) < 0) n++;
      }
      return n;
    };
    if (lanes) rows.forEach((r) => r.sort((a, b) => a.lane - b.lane));
    index();
    let best = { n: crossings(), rows: rows.map((r) => [...r]) };
    for (let pass = 0; pass < 10 && best.n; pass++) {
      const down = pass % 2 === 0;
      for (let k = 0; k < rows.length; k++) {
        const r = rows[down ? k : rows.length - 1 - k];
        const near = new Map(
          r.map((it) => {
            const ls = (down ? ups : downs).get(it) ?? [];
            const mean = ls.length
              ? sum(ls.map((l) => (down ? l.from.o + l.first * 0.01 : l.to.o))) / ls.length
              : it.o;
            return [it, mean];
          }),
        );
        r.sort((a, b) => a.lane - b.lane || near.get(a) - near.get(b) || a.o - b.o);
        r.forEach((it, i) => (it.o = i));
      }
      const n = crossings();
      if (n < best.n) best = { n, rows: rows.map((r) => [...r]) };
    }
    rows.splice(0, rows.length, ...best.rows);
    index();
    if (lanes) {
      // inside a lane, a passing line keeps to one side of the boxes all the way down
      const came = new Map();
      for (const l of links)
        if (l.to.pass && !l.from.pass && !came.has(l.to.target)) came.set(l.to.target, l.from.lane);
      const side = (it) => (!it.pass ? 0 : came.get(it.target) < it.lane ? -1 : 1);
      for (const r of rows) r.sort((a, b) => a.lane - b.lane || side(a) - side(b) || a.o - b.o);
      index();
    }

    // across: the first way out of each box carries straight on, other branches step aside
    const gap = (a, b) => (a.pass && b.pass ? 22 : a.pass || b.pass ? 30 : right ? 30 : 44);
    const main = (it, list) => {
      const ls = list.get(it) ?? [];
      return ls.length ? [...ls].sort((a, b) => a.first - b.first || a.src - b.src)[0] : null;
    };
    let bands = null;
    for (const r of rows) {
      settle(
        r.map((it) => ({ want: 0, weight: 1, half: it.C / 2, pass: it.pass })),
        gap,
      ).forEach((c, i) => (r[i].c = c));
    }
    if (!lanes) {
      const sweep = (down) => {
        for (let k = 1; k < rows.length; k++) {
          const r = rows[down ? k : rows.length - 1 - k];
          const wants = r.map((it) => {
            const l = main(it, down ? ups : downs);
            if (!l) return { want: it.c, weight: 0.1, half: it.C / 2, pass: it.pass };
            const other = down ? l.from : l.to;
            const straight =
              (it.pass && other.pass) || (l.first === 0 && main(other, down ? downs : ups) === l);
            return {
              want: other.c,
              weight: straight ? 1000 : it.pass ? 3 : 1,
              half: it.C / 2,
              pass: it.pass,
            };
          });
          settle(wants, gap).forEach((c, i) => (r[i].c = c));
        }
      };
      sweep(true);
      sweep(false);
      sweep(true);
      sweep(false);
      sweep(true);
    } else {
      bands = lanes.map((name) => ({ name, lo: 0, hi: 0 }));
      for (let pass = 0; pass < 12; pass++)
        for (const r of pass % 2 ? [...rows].reverse() : rows)
          lanes.forEach((_, k) => {
            const own = r.filter((it) => it.lane === k);
            if (!own.length) return;
            settle(
              own.map((it) => {
                const near = [
                  ...(ups.get(it) ?? []).map((l) => l.from),
                  ...(downs.get(it) ?? []).map((l) => l.to),
                ]
                  .filter((o) => o.pass && o.lane === k)
                  .map((o) => o.c);
                return it.pass
                  ? { want: near.length ? sum(near) / near.length : it.c, weight: 1, half: 0, pass: true }
                  : { want: 0, weight: 1000, half: it.C / 2 };
              }),
              gap,
            ).forEach((c, i) => (own[i].c = c));
          });
      let at = 0;
      bands.forEach((b, k) => {
        const own = rows.flat().filter((it) => it.lane === k);
        const lo = Math.min(...own.map((it) => it.c - it.C / 2)) - 26,
          hi = Math.max(...own.map((it) => it.c + it.C / 2)) + 26;
        own.forEach((it) => (it.c += at - lo));
        b.lo = at;
        b.hi = at += hi - lo;
      });
    }
    for (const it of rows.flat()) it.c = Math.round(it.c);
    // take out tiny kinks where there is room
    for (const r of rows)
      for (const it of r.filter((x) => x.pass)) {
        const from = ups.get(it)?.find((l) => l.from.pass)?.from;
        if (!from || Math.abs(from.c - it.c) > 14) continue;
        const near = [r[it.o - 1], r[it.o + 1]].filter(Boolean);
        if (near.every((n) => Math.abs(n.c - from.c) - n.C / 2 > 12)) it.c = from.c;
      }

    // lines that go back run outside everything else, on the nearer side
    const low = bands ? 0 : Math.min(0, ...rows.flat().map((it) => it.c - it.C / 2)),
      high = bands ? bands.at(-1).hi : Math.max(0, ...rows.flat().map((it) => it.c + it.C / 2));
    const backs = new Map();
    for (const e of edges.filter((x) => x.back)) {
      const g = backs.get(e.b) ?? { to: e.b, from: [] };
      g.from.push(e);
      backs.set(e.b, g);
      e.gutter = g;
    }
    const used = { left: 0, right: 0 };
    const need = Math.max(0, ...edges.filter((e) => e.back).map((e) => e.lc)) + 18;
    const base = bands ? Math.max(0, need - 26) : Math.max(26, need);
    for (const g of [...backs.values()].sort(
      (a, b) =>
        Math.max(...a.from.map((e) => e.a.row)) -
        a.to.row -
        (Math.max(...b.from.map((e) => e.a.row)) - b.to.row),
    )) {
      const mid = (sum(g.from.map((e) => e.a.c)) / g.from.length + g.to.c) / 2;
      g.side = mid < (low + high) / 2 - 1 ? 'left' : 'right';
      const room = base + used[g.side]++ * 16;
      g.c = g.side === 'left' ? low - room : high + room;
    }
    if (bands) {
      if (used.left) {
        bands[0].lo -= base + used.left * 16;
      }
      if (used.right) bands.at(-1).hi += base + used.right * 16;
    }

    // where each line leaves its box
    const claimed = rows.map(() => []);
    const clear = (a, to) => {
      const lo = Math.min(a.c, to) - 10,
        hi = Math.max(a.c, to) + 10;
      return (
        !rows[a.row].some((it) => it !== a && it.c + it.C / 2 > lo && it.c - it.C / 2 < hi) &&
        !claimed[a.row].some(([x, y]) => x < hi && y > lo)
      );
    };
    const nextPlace = (e) => (e.b.row > e.a.row + 1 ? places.get(e.b.id + '@' + (e.a.row + 1)) : e.b);
    for (const a of all) {
      const outs = a.out.map((e) => ({ e, c: e.back ? e.gutter.c : nextPlace(e).c }));
      outs.sort((x, y) => x.c - y.c);
      const sides = [];
      // tasks that start together leave from one point; answers leave from their own
      if (a.n.type !== 'ask' && outs.every((o) => !o.e.lines.length)) {
        for (const o of outs) o.e.port = outs.length === 1 && Math.abs(o.c - a.c) <= 6 ? o.c : a.c;
        continue;
      }
      if (a.n.type === 'ask' && outs.length > 1)
        for (const o of [outs[0], outs.at(-1)]) {
          const beyond = Math.abs(o.c - a.c) > a.C / 2 + 12;
          if (!beyond || sides.some((s) => Math.sign(s.c - a.c) === Math.sign(o.c - a.c)) || !clear(a, o.c))
            continue;
          o.e.side = Math.sign(o.c - a.c);
          claimed[a.row].push([Math.min(a.c, o.c), Math.max(a.c, o.c)]);
          sides.push(o);
        }
      const rest = outs.filter((o) => !sides.includes(o));
      let center = rest.find((o) => Math.abs(o.c - a.c) <= 6);
      if (rest.length === 1) center = rest[0];
      const spread = (list, way) =>
        list.forEach(
          (o, i) => (o.e.port = a.c + way * (a.C / 2) * (0.25 + (0.5 * (i + 1)) / (list.length + 1))),
        );
      if (center) center.e.port = Math.abs(center.c - a.c) <= 6 ? center.c : a.c;
      spread(rest.filter((o) => o !== center && o.c < a.c).reverse(), -1);
      spread(
        rest.filter((o) => o !== center && o.c >= a.c),
        1,
      );
    }
    // a line going back may enter from the side when nothing is in the way
    for (const g of backs.values()) {
      const way = g.side === 'left' ? -1 : 1;
      g.enter = g.to.n.type !== 'ask' && !g.to.out.some((e) => e.side === way) && clear(g.to, g.c);
      if (g.enter) claimed[g.to.row].push([Math.min(g.to.c, g.c), Math.max(g.to.c, g.c)]);
    }

    // tracks: lines that would sit on top of each other between two rows get their own level
    const channels = Array.from({ length: rows.length + 1 }, () => ({ nets: new Map(), head: 14 }));
    const net = (r, id) => {
      const nets = channels[r + 1].nets;
      return nets.get(id) ?? nets.set(id, { tops: [], ends: [], level: 0 }).get(id);
    };
    for (const e of edges) {
      const start = e.side ? (e.back ? null : nextPlace(e).c) : e.port;
      if (!e.side || (e.back ? false : Math.abs(start - e.a.c) - e.a.C / 2 < e.lc + 16))
        channels[e.a.row + 1].head = Math.max(channels[e.a.row + 1].head, e.lm + 14);
      if (e.back) {
        const g = e.gutter;
        if (!e.side) {
          const n = net(e.a.row, '^' + e.b.id);
          n.tops.push(start);
          n.out = g.c;
        }
        if (!g.enter) {
          const n = net(e.b.row - 1, e.b.id);
          n.ends.push(e.b.c);
          n.out = g.c;
        }
      } else net(e.a.row, e.b.id).tops.push(start);
    }
    for (const l of links) {
      const n = net(l.from.row, (l.to.target ?? l.to).id);
      n.ends.push(l.to.c);
      if (l.from.pass) n.tops.push(l.from.c);
    }
    for (const ch of channels) {
      let nets = [...ch.nets.values()];
      for (const n of nets) {
        const xs = [...n.tops, ...n.ends, ...(n.out === undefined ? [] : [n.out])];
        n.lo = Math.min(...xs);
        n.hi = Math.max(...xs);
      }
      nets = nets.filter((n) => n.hi - n.lo > 0.5);
      const inside = (x, n) => x > n.lo - 1 && x < n.hi + 1;
      const cost = (up, dn) =>
        sum(
          up.ends.map((x) => (inside(x, dn) ? 1 : 0) + (dn.tops.some((t) => Math.abs(t - x) < 8) ? 1000 : 0)),
        ) + sum(dn.tops.map((x) => (inside(x, up) ? 1 : 0)));
      const total = (list) => sum(list.flatMap((a, i) => list.slice(i + 1).map((b) => cost(a, b))));
      nets.sort((a, b) => a.hi - a.lo - (b.hi - b.lo));
      for (let again = true, n = 0; again && n < 20; n++) {
        again = false;
        for (let i = 0; i < nets.length; i++)
          for (let j = 0; j < nets.length; j++) {
            const trial = [...nets];
            trial.splice(j, 0, ...trial.splice(i, 1));
            if (total(trial) < total(nets)) {
              nets = trial;
              again = true;
            }
          }
      }
      nets.forEach((n, i) => {
        n.level =
          Math.max(
            -1,
            ...nets
              .slice(0, i)
              .filter(
                (o) =>
                  o.lo < n.hi + 12 &&
                  o.hi > n.lo - 12 &&
                  !(o.tops.length === 1 && n.tops.length === 1 && o.tops[0] === n.tops[0]),
              )
              .map((o) => o.level),
          ) + 1;
      });
      ch.levels = nets.length ? Math.max(...nets.map((n) => n.level)) + 1 : 0;
    }

    // along: rows and the space between them
    const headM = lanes ? (right ? 150 : 46) : 0;
    let m = headM + (lanes ? 22 : 0);
    channels.forEach((ch, r) => {
      const outer = r === 0 || r === rows.length;
      ch.m = m;
      if (outer) m += ch.levels ? (r === 0 ? ch.levels * 14 + 24 : ch.head + ch.levels * 14) : 0;
      else m += Math.max(right ? 52 : 46, ch.head + Math.max(0, ch.levels - 1) * 14 + 26);
      if (r === 0) ch.head = 4;
      if (r < rows.length) {
        const size = Math.max(0, ...rows[r].map((it) => it.M));
        for (const it of rows[r]) it.m = m + size / 2;
        m += size;
      }
    });
    const track = (r, id) => {
      const ch = channels[r + 1];
      return ch.m + ch.head + (ch.nets.get(id)?.level ?? 0) * 14;
    };

    // paths
    for (const e of edges) {
      const { a, b } = e;
      const pts = [];
      let c;
      const go = (cc, mm) => pts.push([cc, mm]);
      if (e.side) {
        c = e.back ? e.gutter.c : nextPlace(e).c;
        go(a.c + (e.side * a.C) / 2, a.m);
        go(c, a.m);
        const run = Math.abs(c - a.c) - a.C / 2;
        e.at =
          run >= e.lc + 16
            ? [a.c + e.side * (a.C / 2 + Math.min(run / 2, e.lc / 2 + 12)), a.m]
            : [c, a.m + (e.back ? -1 : 1) * (e.back ? 12 + e.lm / 2 : a.M / 2 + 4 + e.lm / 2)];
      } else {
        c = e.port;
        const slope = a.n.type === 'ask' ? 1 - Math.abs(c - a.c) / (a.C / 2) : 1;
        go(c, a.m + (a.M / 2) * slope - (a.n.type === 'doc' && !right ? 7 : 0));
        e.at = [c, a.m + a.M / 2 + 5 + e.lm / 2];
      }
      const turn = (r, id, to) => {
        if (Math.abs(to - c) > 0.5) {
          const t = track(r, id);
          go(c, t);
          go(to, t);
        }
        c = to;
      };
      if (e.back) {
        const g = e.gutter;
        if (!e.side) turn(a.row, '^' + b.id, g.c);
        if (g.enter) {
          go(g.c, b.m);
          go(b.c + ((g.side === 'left' ? -1 : 1) * b.C) / 2, b.m);
        } else {
          turn(b.row - 1, b.id, b.c);
          go(b.c, b.m - b.M / 2);
        }
      } else {
        for (let r = a.row; r < b.row; r++)
          turn(r, b.id, r + 1 === b.row ? b.c : places.get(b.id + '@' + (r + 1)).c);
        go(b.c, b.m - b.M / 2);
      }
      e.pts = pts.map(([cc, mm]) => (right ? [mm, cc] : [cc, mm]));
      e.at = right ? [e.at[1], e.at[0]] : e.at;
    }
    const nodes = all.map((a) => ({
      id: a.id,
      n: a.n,
      lines: a.b.lines,
      w: a.b.w,
      h: a.b.h,
      x: (right ? a.m : a.c) - a.b.w / 2,
      y: (right ? a.c : a.m) - a.b.h / 2,
      row: a.row,
      c: a.c,
    }));
    const at = new Map(nodes.map((n) => [n.id, n]));
    nodes
      .slice()
      .sort((p, q) => p.row - q.row || p.c - q.c)
      .forEach((p, i) => (p.n0 = i + 1));
    if (!lanes) {
      // boxes moved by hand, and the lines that touch them
      for (const p of nodes) {
        p.x += p.n.x;
        p.y += p.n.y;
      }
      for (const e of edges)
        if (e.a.n.x || e.a.n.y || e.b.n.x || e.b.n.y) freehand(e, at.get(e.a.id), at.get(e.b.id));
    }
    return {
      nodes,
      edges: edges.map((e) => ({
        from: e.a.id,
        to: e.b.id,
        k: e.k,
        pts: tidy(e.pts),
        at: e.at,
        lines: e.lines,
        w: e.w,
        h: e.h,
      })),
      lanes: bands?.map((b) =>
        right
          ? { name: b.name, x: 0, y: b.lo, w: m + 24, h: b.hi - b.lo, head: headM }
          : { name: b.name, x: b.lo, y: 0, w: b.hi - b.lo, h: m + 24, head: headM },
      ),
      right,
    };
  }
  // The simplest right-angled line between two boxes
  function freehand(e, a, b) {
    const ax = a.x + a.w / 2,
      ay = a.y + a.h / 2,
      bx = b.x + b.w / 2,
      by = b.y + b.h / 2;
    const way = Math.sign(bx - ax) || 1;
    if (b.y - (a.y + a.h) > 24) {
      const mid = (a.y + a.h + b.y) / 2;
      e.pts = [
        [ax, a.y + a.h],
        [ax, mid],
        [bx, mid],
        [bx, b.y],
      ];
      e.at = [ax, a.y + a.h + 5 + e.h / 2];
    } else if (Math.abs(bx - ax) - (a.w + b.w) / 2 > 24) {
      const x1 = ax + (way * a.w) / 2,
        x2 = bx - (way * b.w) / 2,
        mid = (x1 + x2) / 2;
      e.pts = [
        [x1, ay],
        [mid, ay],
        [mid, by],
        [x2, by],
      ];
      e.at = [x1 + way * (e.w / 2 + 6), ay];
    } else {
      const x = Math.max(a.x + a.w, b.x + b.w) + 28;
      e.pts = [
        [a.x + a.w, ay],
        [x, ay],
        [x, by],
        [b.x + b.w, by],
      ];
      e.at = [x, (ay + by) / 2];
    }
  }
  const tidy = (pts) =>
    pts
      .filter((p, i) => !i || Math.abs(p[0] - pts[i - 1][0]) + Math.abs(p[1] - pts[i - 1][1]) > 0.5)
      .filter((p, i, a) => {
        if (!i || i === a.length - 1) return true;
        const [q, r] = [a[i - 1], a[i + 1]];
        return !(
          (Math.abs(p[0] - q[0]) < 0.5 && Math.abs(p[0] - r[0]) < 0.5) ||
          (Math.abs(p[1] - q[1]) < 0.5 && Math.abs(p[1] - r[1]) < 0.5)
        );
      });

  /* ---------- organizational chart layout ---------- */
  function org(d) {
    const right = d.dir === 'right';
    const all = d.nodes.map((n) => {
      const b = box(d, n);
      return { id: n.id, n, b, M: right ? b.w : b.h, C: right ? b.h : b.w, kids: [], aides: [] };
    });
    const by = new Map(all.map((a) => [a.id, a]));
    const leads = new Set(d.nodes.map((n) => n.boss));
    const roots = [];
    for (const a of all) {
      const boss = by.get(a.n.boss);
      if (!boss) roots.push(a);
      else (a.n.staff && !leads.has(a.id) ? boss.aides : boss.kids).push(a);
    }
    const stacked = (a, depth) =>
      d.stack &&
      !right &&
      a.kids.length > (depth ? 1 : 5) &&
      a.kids.every((k) => !k.kids.length && !k.aides.length);
    const GAP = 26,
      DROP = 44;
    // the height of each level, and the room its advisers need below it
    const level = [],
      aideRoom = [];
    const measure = (a, depth) => {
      level[depth] = Math.max(level[depth] ?? 0, a.M);
      let room = 0;
      for (let i = 0; i < a.aides.length; i += 2) room += Math.max(a.aides[i].M, a.aides[i + 1]?.M ?? 0) + 14;
      aideRoom[depth] = Math.max(aideRoom[depth] ?? 0, room ? room + 8 : 0);
      a.stack = stacked(a, depth);
      if (!a.stack) a.kids.forEach((k) => measure(k, depth + 1));
    };
    roots.forEach((r) => measure(r, 0));
    const top = [0];
    for (let i = 1; i <= level.length; i++) top[i] = top[i - 1] + level[i - 1] + aideRoom[i - 1] + DROP;

    // each branch is a set of boxes centered on its lead; branches slide together until they nearly touch
    const place = (a, depth) => {
      a.m = top[depth];
      const own = [[a, 0]];
      let low = top[depth] + a.M + 18;
      for (let i = 0; i < a.aides.length; i += 2) {
        const pair = a.aides.slice(i, i + 2);
        pair.forEach((s, j) => {
          s.m = low;
          own.push([s, (j ? -1 : 1) * (s.C / 2 + 18)]);
        });
        low += Math.max(...pair.map((s) => s.M)) + 14;
      }
      if (a.stack) {
        let at = top[depth] + a.M + 20;
        if (a.aides.length) at = low + 16;
        for (const k of a.kids) {
          k.m = at;
          at += k.M + 12;
          own.push([k, 30]);
        }
        return own;
      }
      const placed = [];
      const centers = [];
      for (const k of a.kids) {
        const branch = place(k, depth + 1);
        let shift = placed.length ? -Infinity : 0;
        for (const [p, pc] of placed)
          for (const [q, qc] of branch)
            if (p.m < q.m + q.M + 16 && q.m < p.m + p.M + 16)
              shift = Math.max(shift, pc + p.C / 2 + GAP + q.C / 2 - qc);
        if (shift === -Infinity) shift = centers.at(-1) + k.C + GAP;
        shift = Math.max(shift, centers.length ? centers.at(-1) + GAP : shift);
        centers.push(shift);
        for (const [q, qc] of branch) placed.push([q, qc + shift]);
      }
      const mid = centers.length ? (centers[0] + centers.at(-1)) / 2 : 0;
      if (centers.length) own.push([{ m: top[depth] + a.M, M: top[depth + 1] - top[depth] - a.M, C: 4 }, 0]);
      // the bar above the next level takes up room too, so nothing from another branch slides under it
      if (centers.length > 1)
        own.push([{ m: top[depth + 1] - DROP / 2 - 2, M: 4, C: centers.at(-1) - centers[0] }, 0]);
      return [...own, ...placed.map(([p, c]) => [p, c - mid])];
    };
    let edge = 0;
    for (const r of roots) {
      const branch = place(r, 0);
      const lo = Math.min(...branch.map(([p, c]) => c - p.C / 2));
      for (const [p, c] of branch) p.c = Math.round(c - lo + edge);
      edge = Math.max(...branch.map(([p]) => p.c + p.C / 2)) + GAP * 2;
    }

    const edges = [];
    const add = (a, b, pts) =>
      edges.push({ from: a.id, to: b.id, pts: tidy(pts.map(([c, m]) => (right ? [m, c] : [c, m]))) });
    const walk = (a, depth) => {
      const foot = a.m + a.M;
      for (const s of a.aides)
        add(a, s, [
          [a.c, foot],
          [a.c, s.m + s.M / 2],
          [s.c + (Math.sign(a.c - s.c) * s.C) / 2, s.m + s.M / 2],
        ]);
      if (a.stack) {
        const x = a.c - a.C / 2 + 14;
        for (const k of a.kids) {
          const turn = a.kids[0].m - 12;
          const start = a.aides.length
            ? [
                [a.c, foot],
                [a.c, turn],
                [x, turn],
              ]
            : [[x, foot]];
          add(a, k, [...start, [x, k.m + k.M / 2], [k.c - k.C / 2, k.m + k.M / 2]]);
        }
        return;
      }
      for (const k of a.kids) {
        add(a, k, [
          [a.c, foot],
          [a.c, k.m - DROP / 2],
          [k.c, k.m - DROP / 2],
          [k.c, k.m],
        ]);
        walk(k, depth + 1);
      }
    };
    roots.forEach((r) => walk(r, 0));
    const nodes = all.map((a, i) => ({
      id: a.id,
      n: a.n,
      lines: a.b.lines,
      w: a.b.w,
      h: a.b.h,
      x: right ? a.m : a.c - a.b.w / 2,
      y: right ? a.c - a.b.h / 2 : a.m,
      n0: i + 1,
    }));
    return { nodes, edges, right };
  }
  const layout = (d) => (d.kind === 'org' ? org(d) : flow(d));

  /* ---------- drawing: a plain list of shapes that SVG and PDF both follow ---------- */
  const r1 = (v) => Math.round(v * 10) / 10;
  function curve(pts, radius = 7) {
    let p = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
      const near = (q) => {
        const len = Math.hypot(q[0] - b[0], q[1] - b[1]);
        const t = Math.min(radius, len / 2) / (len || 1);
        return `${r1(b[0] + (q[0] - b[0]) * t)} ${r1(b[1] + (q[1] - b[1]) * t)}`;
      };
      p += `L${near(a)}Q${r1(b[0])} ${r1(b[1])} ${near(c)}`;
    }
    return p + `L${r1(pts.at(-1)[0])} ${r1(pts.at(-1)[1])}`;
  }
  const rounded = (x, y, w, h, r) =>
    `M${r1(x + r)} ${r1(y)}H${r1(x + w - r)}Q${r1(x + w)} ${r1(y)} ${r1(x + w)} ${r1(y + r)}V${r1(y + h - r)}Q${r1(x + w)} ${r1(y + h)} ${r1(x + w - r)} ${r1(y + h)}H${r1(x + r)}Q${r1(x)} ${r1(y + h)} ${r1(x)} ${r1(y + h - r)}V${r1(y + r)}Q${r1(x)} ${r1(y)} ${r1(x + r)} ${r1(y)}Z`;
  function outline(type, x, y, w, h) {
    if (type === 'ask')
      return `M${r1(x + w / 2)} ${r1(y)}L${r1(x + w)} ${r1(y + h / 2)}L${r1(x + w / 2)} ${r1(y + h)}L${r1(x)} ${r1(y + h / 2)}Z`;
    if (type === 'doc') {
      const b = y + h - 7;
      return `M${r1(x)} ${r1(y)}H${r1(x + w)}V${r1(b)}C${r1(x + w * 0.75)} ${r1(b - 14)} ${r1(x + w * 0.62)} ${r1(b - 8)} ${r1(x + w / 2)} ${r1(b)}C${r1(x + w * 0.36)} ${r1(b + 9)} ${r1(x + w * 0.2)} ${r1(b + 9)} ${r1(x)} ${r1(b)}Z`;
    }
    if (type === 'start' || type === 'end') {
      const r = Math.min(h / 2, 26);
      return rounded(x, y, w, h, r);
    }
    return rounded(x, y, w, h, type === 'sub' ? 2 : 8);
  }
  function usedKey(d) {
    return [...new Set(d.nodes.map((n) => autoColor(d, n)))].filter((c) => d.key[c]?.trim());
  }
  // Everything needed to draw the diagram. "heading" adds the title, which a PDF writes as real text instead.
  function scene(d, { heading = true } = {}) {
    const L = layout(d);
    const back = [],
      lines = [],
      front = [];
    for (const [i, b] of (L.lanes ?? []).entries()) {
      back.push({
        d: `M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}Z`,
        fill: i % 2 ? '#ffffff' : '#f4f8f6',
        stroke: '#9db3ab',
      });
      back.push({
        d: L.right
          ? `M${b.x} ${b.y}h${b.head}v${b.h}h${-b.head}Z`
          : `M${b.x} ${b.y}h${b.w}v${b.head}h${-b.w}Z`,
        fill: '#dff1ea',
        stroke: '#9db3ab',
      });
      const text = wrap(b.name || 'Not assigned', (L.right ? b.head : b.w) - 20, 15, true).slice(
        0,
        L.right ? 8 : 2,
      );
      const cx = L.right ? b.x + b.head / 2 : b.x + b.w / 2,
        cy = L.right ? b.y + b.h / 2 : b.y + b.head / 2;
      text.forEach((t, k) =>
        back.push({
          t,
          x: cx,
          y: cy + (k - (text.length - 1) / 2) * 18 + 5,
          size: 15,
          bold: true,
          fill: INK,
        }),
      );
    }
    for (const e of L.edges) {
      lines.push({
        d: curve(d.kind === 'org' ? e.pts : shorten(e.pts), d.kind === 'org' ? 0.01 : 7),
        stroke: LINE,
        width: 1.7,
      });
      if (d.kind === 'flow') {
        const [p, q] = e.pts.slice(-2);
        const ux = Math.sign(r1(q[0] - p[0])),
          uy = Math.sign(r1(q[1] - p[1]));
        lines.push({
          d: `M${r1(q[0])} ${r1(q[1])}L${r1(q[0] - ux * 10 - uy * 5)} ${r1(q[1] - uy * 10 - ux * 5)}L${r1(q[0] - ux * 10 + uy * 5)} ${r1(q[1] - uy * 10 + ux * 5)}Z`,
          fill: LINE,
        });
      }
    }
    for (const e of L.edges)
      if (e.lines?.length) {
        const [x, y] = e.at;
        front.push({ d: rounded(x - e.w / 2, y - e.h / 2, e.w, e.h, 4), fill: '#ffffff' });
        e.lines.forEach((t, i) =>
          front.push({ t, x, y: y - e.h / 2 + 14.5 + i * 16, size: 13, bold: true, fill: INK }),
        );
      }
    const nodes = L.nodes.map((p) => {
      const [, fill, stroke, ink, soft] = COLORS[autoColor(d, p.n)];
      const { x, y, w, h, n } = p;
      const art = [
        { d: outline(n.type, x, y, w, h), fill, stroke, width: 1.7, dash: n.vacant ? [6, 4] : null },
      ];
      if (n.vacant && autoColor(d, n) === 'dark') art[0].stroke = '#8fb5ab';
      if (n.type === 'sub') {
        art.push({ d: `M${r1(x + 10)} ${r1(y)}V${r1(y + h)}`, stroke, width: 1.7 });
        art.push({ d: `M${r1(x + w - 10)} ${r1(y)}V${r1(y + h)}`, stroke, width: 1.7 });
      }
      if (d.numbers) {
        const ask = n.type === 'ask';
        const cx = ask ? x + w * 0.2 - 4 : x + 4,
          cy = ask ? y + h * 0.3 - 6 : y + 2;
        art.push({
          d: rounded(cx - 11, cy - 11, 22, 22, 11),
          fill: '#0c3a34',
          stroke: '#ffffff',
          width: 1.5,
        });
        art.push({ t: String(p.n0), x: cx, y: cy + 4.5, size: 12, bold: true, fill: '#ffffff' });
      }
      let ty = y + (h - (n.type === 'doc' ? 10 : 0) - sum(p.lines.map((l) => l.h))) / 2;
      for (const l of p.lines) {
        ty += l.h;
        art.push({
          t: l.t,
          x: x + w / 2,
          y: ty - 4.5,
          size: l.size,
          bold: l.bold,
          fill: l.bold ? ink : soft,
        });
      }
      // the words exactly as they appear, so that voice control can find a box by them
      const seen = [d.numbers ? p.n0 : '', ...p.lines.map((l) => l.t)].filter(Boolean).join(' ');
      return { id: p.id, x, y, w, h, n0: p.n0, n, art, seen };
    });

    // frame, title and key
    const xs = [],
      ys = [];
    for (const p of nodes) {
      xs.push(p.x - (d.numbers ? 8 : 0), p.x + p.w);
      ys.push(p.y - (d.numbers ? 10 : 0), p.y + p.h);
    }
    for (const b of L.lanes ?? []) {
      xs.push(b.x, b.x + b.w);
      ys.push(b.y, b.y + b.h);
    }
    for (const e of L.edges) {
      for (const [x, y] of e.pts) {
        xs.push(x);
        ys.push(y);
      }
      if (e.lines?.length) {
        xs.push(e.at[0] - e.w / 2, e.at[0] + e.w / 2);
        ys.push(e.at[1] - e.h / 2, e.at[1] + e.h / 2);
      }
    }
    const PAD = 28;
    let x0 = Math.min(0, ...xs),
      x1 = Math.max(xs.length ? -Infinity : 300, ...xs),
      y0 = Math.min(0, ...ys),
      y1 = Math.max(ys.length ? -Infinity : 60, ...ys);
    if (xs.length) {
      x0 = Math.min(...xs);
      y0 = Math.min(...ys);
    }
    const extra = [];
    const wide = Math.max(x1 - x0, heading ? 420 : 200);
    x0 -= (wide - (x1 - x0)) / 2;
    x1 = x0 + wide;
    const keys = usedKey(d);
    const items = keys.map((c) => ({ c, t: d.key[c].trim() }));
    if (items.length) {
      let x = x0,
        y = y1 + 40;
      for (const k of items) {
        const w = textWidth(k.t, 13) + 46;
        if (x > x0 && x + w > x1 + 18) {
          x = x0;
          y += 24;
        }
        extra.push({
          d: rounded(x + 1, y - 12, 20, 15, 3),
          fill: COLORS[k.c][1],
          stroke: COLORS[k.c][2],
          width: 1.5,
        });
        extra.push({ t: k.t, x: x + 29, y, size: 13, fill: INK, left: true });
        x1 = Math.max(x1, x + w - 18);
        x += w;
      }
      y1 = y + 4;
    }
    if (heading) {
      const title = wrap(
        d.title.trim() || (d.kind === 'org' ? 'Untitled chart' : 'Untitled flowchart'),
        x1 - x0,
        24,
        true,
      );
      const sub = d.sub.trim() ? wrap(d.sub, x1 - x0, 14) : [];
      let y = y0 - 26 - sub.length * 19 - title.length * 29;
      y0 = y;
      for (const t of title)
        extra.push({ t, x: x0, y: (y += 29) - 7, size: 24, bold: true, fill: '#0c3a34', left: true });
      for (const t of sub) extra.push({ t, x: x0, y: (y += 19) - 3, size: 14, fill: MUTED, left: true });
    }
    return {
      view: [r1(x0 - PAD), r1(y0 - PAD), r1(x1 - x0 + PAD * 2), r1(y1 - y0 + PAD * 2)],
      back,
      lines,
      front,
      nodes,
      extra,
      lanes: L.lanes,
      edges: L.edges,
    };
  }
  // Stop the line inside its arrowhead
  const shorten = (pts) => {
    const [p, q] = pts.slice(-2);
    return [
      ...pts.slice(0, -1),
      [q[0] - Math.sign(r1(q[0] - p[0])) * 7, q[1] - Math.sign(r1(q[1] - p[1])) * 7],
    ];
  };
  const shape = (s) =>
    s.t === undefined
      ? `<path d="${s.d}" fill="${s.fill ?? 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.width ?? 1}"` : ''}${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`
      : `<text x="${r1(s.x)}" y="${r1(s.y)}" font-size="${s.size}"${s.bold ? ' font-weight="700"' : ''} fill="${s.fill}"${s.left ? '' : ' text-anchor="middle"'}>${esc(s.t)}</text>`;
  // the spaces keep words apart for software that reads the text of a box
  const shapes = (list) => list.map(shape).join(' ');
  // A complete SVG image with a name and description. "style" can carry embedded fonts.
  function svg(d, { heading = true, style = '', id = '', size = true } = {}) {
    const s = scene(d, { heading });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.view.join(' ')}"${size ? ` width="${s.view[2]}" height="${s.view[3]}"` : ''} role="img" aria-labelledby="${id}t ${id}d" font-family="'Public Sans', Arial, Helvetica, sans-serif"><title id="${id}t">${esc(d.title.trim() || 'Untitled diagram')}</title><desc id="${id}d">${esc(summary(d))}</desc>${style ? `<style>${style}</style>` : ''}<rect x="${s.view[0]}" y="${s.view[1]}" width="${s.view[2]}" height="${s.view[3]}" fill="#fff"/>${shapes(s.back)}${shapes(s.lines)}${s.nodes.map((n) => shapes(n.art)).join('')}${shapes(s.front)}${shapes(s.extra)}</svg>`;
  }

  /* ---------- the same diagram in words ---------- */
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const label = (n) => n.text.trim() || 'Empty ' + (n.type ? TYPES[n.type].toLowerCase() : 'box');
  function order(d) {
    if (d.kind === 'flow') return [...flow(d).nodes].sort((a, b) => a.n0 - b.n0).map((p) => p.n);
    const out = [];
    const walk = (boss) => d.nodes.filter((n) => n.boss === boss).forEach((n) => (out.push(n), walk(n.id)));
    walk('');
    return out;
  }
  function summary(d) {
    const about = d.about.trim() ? d.about.trim().replace(/([^.!?])$/, '$1.') + ' ' : '';
    if (!d.nodes.length) return about + 'The diagram is empty.';
    if (d.kind === 'org') {
      const tops = d.nodes.filter((n) => !n.boss);
      const direct = d.nodes.filter((n) => n.boss === tops[0]?.id);
      return `${about}Organizational chart with ${plural(d.nodes.length, 'position')}. ${label(tops[0])} is at the top${direct.length ? `, with ${plural(direct.length, 'direct report')}: ${direct.map(label).join(', ')}` : ''}.`;
    }
    const seq = order(d);
    const asks = d.nodes.filter((n) => n.type === 'ask').length;
    const ends = seq.filter((n) => n.type === 'end');
    return `${about}Flowchart with ${plural(d.nodes.length, 'box', 'boxes')}, including ${plural(asks, 'decision')}. It starts with “${label(seq[0])}”${ends.length ? ` and ends with ${ends.map((n) => `“${label(n)}”`).join(' or ')}` : ''}.`;
  }
  // Flow: [{ n, kind, text, meta: [], next: [] }]. Org: the same, with kids.
  function words(d) {
    if (d.kind === 'org') {
      const by = new Map(d.nodes.map((n) => [n.id, n]));
      const branch = (boss) =>
        d.nodes
          .filter((n) => n.boss === boss)
          .map((n) => ({
            id: n.id,
            text: label(n),
            meta: [
              n.vacant ? 'Vacant' : n.name.trim(),
              n.note.trim(),
              n.staff ? 'Advises or assists' : '',
              n.dot ? `Also reports to ${label(by.get(n.dot))}` : '',
            ].filter(Boolean),
            next: [],
            kids: branch(n.id),
          }));
      return branch('');
    }
    const seq = order(d);
    const at = new Map(seq.map((n, i) => [n.id, i + 1]));
    return seq.map((n, i) => ({
      id: n.id,
      n: i + 1,
      kind: TYPES[n.type],
      text: label(n),
      meta: [n.who.trim() && `Who: ${n.who.trim()}`, n.note.trim()].filter(Boolean),
      next: n.to
        .filter((t) => t.id)
        .map((t) => {
          const to = `go ${at.get(t.id) <= i + 1 ? 'back ' : ''}to ${at.get(t.id)}, ${label(seq[at.get(t.id) - 1])}`;
          const all = t.label.trim() ? `If “${t.label.trim()}”, ${to}` : to[0].toUpperCase() + to.slice(1);
          return /[.?!]$/.test(all) ? all : all + '.';
        }),
      kids: [],
    }));
  }
  const head = (w) => (w.kind ? `${w.kind}: ${w.text}` : w.text);
  function toHtml(d) {
    const tag = d.kind === 'org' ? 'ul' : 'ol';
    const list = (items) =>
      `<${tag}>${items
        .map(
          (w) =>
            `<li><strong>${esc(head(w))}</strong>${w.meta.map((m) => `<br>${esc(m)}`).join('')}${w.next.length ? `<ul>${w.next.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}${w.kids.length ? list(w.kids) : ''}</li>`,
        )
        .join('')}</${tag}>`;
    return d.nodes.length ? list(words(d)) : '<p>The diagram is empty.</p>';
  }
  function toText(d) {
    const out = [d.title.trim() || 'Untitled diagram', d.sub.trim(), '', summary(d), ''];
    const walk = (items, pad) => {
      for (const w of items) {
        out.push(
          `${pad}${w.n ? w.n + '.' : '-'} ${head(w)}${w.meta.length ? ` (${w.meta.join('; ')})` : ''}`,
        );
        for (const t of w.next) out.push(`${pad}   ${t}`);
        walk(w.kids, pad + '  ');
      }
    };
    walk(words(d), '');
    return out.filter((l, i) => i !== 1 || l).join('\n') + '\n';
  }

  /* ---------- checks before sharing ---------- */
  // [{ ok, name, fail, id }]. id is a box to open.
  function check(d) {
    const out = [];
    const test = (name, bad, fail) =>
      out.push({ name, ok: !bad.length, fail: bad.length ? fail(bad) : '', id: bad[0]?.id });
    const names = (list) =>
      list
        .slice(0, 3)
        .map((n) => `“${label(n)}”`)
        .join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
    out.push({
      name: 'Has a title',
      ok: !!d.title.trim(),
      fail: 'Add a title so people know what they are looking at.',
      go: 'd-title',
    });
    test(
      'Every box has words',
      d.nodes.filter((n) => !n.text.trim()),
      (b) => `${plural(b.length, 'box is', 'boxes are')} empty.`,
    );
    test(
      'Boxes are short',
      d.nodes.filter((n) => n.text.trim().length > 90),
      (b) => `Shorten ${names(b)}. Put detail in the note or in a procedure.`,
    );
    if (d.kind === 'flow') {
      const into = new Set(d.nodes.flatMap((n) => n.to.map((t) => t.id)));
      const starts = d.nodes.filter((n) => n.type === 'start');
      out.push({
        name: 'Has one clear start',
        ok: starts.length === 1,
        fail: starts.length
          ? 'There is more than one start. Split the chart or keep one.'
          : 'Make the first box a start.',
        id: starts[1]?.id ?? d.nodes[0]?.id,
      });
      test(
        'Every path reaches an end',
        d.nodes.filter((n) => n.type !== 'end' && !n.to.some((t) => t.id)),
        (b) => `Nothing comes after ${names(b)}. Add what happens next, or make it an end.`,
      );
      test(
        'Every box can be reached',
        d.nodes.filter((n) => n.type !== 'start' && !into.has(n.id)),
        (b) => `Nothing leads to ${names(b)}.`,
      );
      test(
        'Every decision has two or more answers',
        d.nodes.filter((n) => n.type === 'ask' && n.to.length < 2),
        (b) => `Add answers to ${names(b)}.`,
      );
      test(
        'Every answer is labeled and leads somewhere',
        d.nodes.filter((n) => n.type === 'ask' && n.to.some((t) => !t.id || !t.label.trim())),
        (b) => `Finish the answers to ${names(b)}.`,
      );
      if (d.nodes.some((n) => n.who.trim()))
        test(
          'Every step says who does it',
          d.nodes.filter((n) => !n.who.trim()),
          (b) => `Add who does ${names(b)}.`,
        );
    } else {
      const tops = d.nodes.filter((n) => !n.boss);
      test(
        'One position at the top',
        tops.slice(1),
        (b) => `${names(b)} ${b.length > 1 ? 'do' : 'does'} not report to anyone.`,
      );
      test(
        'Every position is filled or marked vacant',
        // some charts name only the leads, which is fine
        d.nodes.filter((n) => n.name.trim() || n.vacant).length > d.nodes.length / 2
          ? d.nodes.filter((n) => !n.name.trim() && !n.vacant)
          : [],
        (b) => `Add a name or mark vacant: ${names(b)}.`,
      );
    }
    const own = [...new Set(d.nodes.map((n) => n.color).filter(Boolean))];
    const bare = own.filter((c) => !d.key[c]?.trim());
    out.push({
      name: 'Colors are explained',
      ok: own.length < 2 || !bare.length,
      fail: `Say what ${bare.map((c) => COLORS[c][0].toLowerCase()).join(', ')} ${bare.length > 1 ? 'mean' : 'means'} in the key.`,
      go: 'key-' + bare[0],
    });
    return out;
  }

  /* ---------- turning a pasted list into a diagram ---------- */
  const clean = (s) => s.replace(/^[\s>]*(?:[-*•–]|\d+[.)]|[a-z][.)])\s+/i, '').trim();
  const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function rows(text) {
    const sep = text.split('\n')[0].includes('\t') ? '\t' : ',';
    const out = [[]];
    let cell = '',
      quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') cell += text[++i];
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && !cell.trim()) quoted = true;
      else if (c === sep || c === '\n') {
        out.at(-1).push(cell.trim());
        cell = '';
        if (c === '\n') out.push([]);
      } else cell += c;
    }
    out.at(-1).push(cell.trim());
    return out.filter((r) => r.some(Boolean));
  }
  // Staff list with columns such as Name, Title, Reports to
  function fromTable(text) {
    const [top, ...body] = rows(text);
    const find = (re) => top.findIndex((h) => re.test(h));
    const c = {
      boss: find(/report|manager|supervis|boss/i),
      title: find(/title|position|role|job/i),
      name: find(/^(?!.*(report|manager|supervis)).*(name|employee|staff)/i),
      note: find(/fte|unit|division|program|department|note|phone|email/i),
    };
    if (c.boss < 0 || (c.title < 0 && c.name < 0) || !body.length) return null;
    const get = (r, k) => (c[k] < 0 ? '' : (r[c[k]] ?? ''));
    const nodes = body.map((r, i) => {
      const name = get(r, 'name');
      const vacant = /^(vacant|open|tbd|unfilled)\b/i.test(name);
      return {
        id: 'p' + i,
        text: get(r, 'title') || name,
        name: get(r, 'title') && !vacant ? name : '',
        vacant,
        note: (() => {
          const n = get(r, 'note');
          return n && /fte/i.test(top[c.note]) && !/fte/i.test(n) ? n + ' FTE' : n;
        })(),
        ask: get(r, 'boss').toLowerCase(),
      };
    });
    const missing = [];
    for (const n of nodes) {
      if (!n.ask) continue;
      const match =
        nodes.find((o) => o !== n && o.name.toLowerCase() === n.ask) ??
        nodes.find((o) => o !== n && o.text.toLowerCase() === n.ask);
      if (match) n.boss = match.id;
      else missing.push(n.ask);
    }
    return { diagram: normalize({ kind: 'org', nodes }), missing: [...new Set(missing)] };
  }
  function fromOutline(text) {
    const nodes = [],
      path = [];
    for (const raw of text.split('\n')) {
      if (!raw.trim()) continue;
      const depth = raw.match(/^[\t ]*/)[0].replace(/\t/g, '    ').length;
      while (path.length && path.at(-1).depth >= depth) path.pop();
      const line = clean(raw);
      const [, title, rest] = line.match(/^(.+?)(?::\s+|\s+[–—-]\s+)(.+)$/) ?? [null, line, ''];
      const vacant = /^(vacant|open|tbd)\b/i.test(rest);
      const n = {
        id: 'p' + nodes.length,
        text: title,
        name: vacant ? '' : rest,
        vacant,
        boss: path.at(-1)?.id ?? '',
      };
      nodes.push(n);
      path.push({ depth, id: n.id });
    }
    return { diagram: normalize({ kind: 'org', nodes }), missing: [] };
  }
  // Steps, one per line. A line ending in "?" is a decision, and the "Yes:" and "No:" lines after it are its answers.
  function fromSteps(text) {
    const main = [],
      nodes = [];
    const ANSWER = /^(yes|no|if [^:,]{1,60}|[^:]{1,40})\s*:\s*(.+)$/i;
    let id = 0;
    const make = (line, type = 'step') => {
      const who = type === 'ask' ? null : line.match(/^([A-Z][\w&/’' -]{2,40}):\s+(.+)$/);
      const body = who ? who[2] : line;
      const n = {
        id: 's' + id++,
        type,
        text: capital(body.replace(/[.;]$/, '')),
        who: who?.[1] ?? '',
        to: [],
      };
      nodes.push(n);
      return n;
    };
    for (const raw of text.split('\n')) {
      const line = clean(raw);
      if (!line) continue;
      const last = main.at(-1);
      const answer = last?.type === 'ask' && line.match(ANSWER);
      if (answer && (last.answers.length < 2 || /^(yes|no|if )/i.test(line))) {
        last.answers.push([capital(answer[1].replace(/^if /i, '').trim()), answer[2].trim()]);
        continue;
      }
      const n = make(line, line.endsWith('?') ? 'ask' : 'step');
      if (n.type === 'ask') n.answers = [];
      main.push(n);
    }
    if (main.length && main[0].type === 'step') main[0].type = 'start';
    if (main.length > 1 && main.at(-1).type === 'step') main.at(-1).type = 'end';
    main.forEach((n, i) => {
      const next = main[i + 1];
      if (n.type !== 'ask') {
        if (next) n.to.push({ id: next.id, label: '' });
        return;
      }
      if (!n.answers.length) n.answers.push(['Yes', 'continue'], ['No', '']);
      for (const [name, then] of n.answers) {
        const jump = then.match(/^(?:go |return )?(?:back )?to (?:step )?(\d+)\b/i);
        const t = { id: '', label: name };
        n.to.push(t);
        if (jump) t.id = main[jump[1] - 1]?.id ?? '';
        else if (/^(continue|carry on|next|go on)\b/i.test(then)) t.id = next?.id ?? '';
        else if (/^(end|stop|done|finish)\.?$/i.test(then))
          t.id = (main.at(-1).type === 'end' ? main.at(-1) : make('Done', 'end')).id;
        else if (then) {
          const b = make(then);
          t.id = b.id;
          if (next) b.to.push({ id: next.id, label: '' });
          else b.type = 'end';
        }
      }
      // the answer that carries straight on is drawn straight on
      n.to.sort((a, b) => (b.id === next?.id) - (a.id === next?.id));
      delete n.answers;
    });
    const diagram = normalize({ kind: 'flow', nodes });
    return { diagram, missing: [] };
  }
  const parse = (kind, text) => {
    const t = String(text)
      .replace(/\r/g, '')
      .replace(/^\n+|\s+$/g, '');
    if (!t.trim()) return null;
    return kind === 'flow' ? fromSteps(t) : (fromTable(t) ?? fromOutline(t));
  };

  return {
    TYPES,
    COLORS,
    normalize,
    layout,
    scene,
    shapes,
    svg,
    order,
    summary,
    words,
    head,
    toHtml,
    toText,
    check,
    parse,
    autoColor,
    laneNames,
    label,
    textWidth,
    esc,
  };
})();
