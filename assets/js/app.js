'use strict';
// Pages, editing and downloads. The diagram itself is in diagram.js, and templates are in data.js.
{
  const TITLE = document.title;
  const KEY = 'ph-diagrams-v1';
  const { esc, COLORS, TYPES, label } = Diagram;
  const $ = (id) => document.getElementById(id);
  const uid = () => Math.random().toString(36).slice(2, 9);

  /* ---------- saved work ---------- */
  let store = { items: [], cur: '' };
  const tidyStore = (raw) =>
    (Array.isArray(raw?.items) ? raw.items : [])
      .filter((i) => i && i.d)
      .map((i) => ({
        id: String(i.id || uid()).slice(0, 40),
        t: +i.t || Date.now(),
        d: Diagram.normalize(i.d),
      }));
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    store = { items: tidyStore(raw), cur: String(raw.cur ?? '') };
  } catch {}
  let warned = false;
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      if (!warned) say('This browser is not saving your work. Download a backup before you leave.');
      warned = true;
    }
  };
  // another tab changed something: take its version, except of the diagram that is open here
  addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      const theirs = tidyStore(JSON.parse(e.newValue));
      const mine = d && item();
      store.items = mine ? [...theirs.filter((i) => i.id !== mine.id), mine] : theirs;
      if (!$('v-start').hidden) startPage();
    } catch {}
  });
  const item = () => store.items.find((i) => i.id === store.cur);
  const say = (t) => {
    $('say').textContent = '';
    setTimeout(() => ($('say').textContent = t), 60);
  };

  /* ---------- editing state ---------- */
  let d = null, // the open diagram
    sel = '', // the selected box
    tab = 'box',
    zoom = 1,
    auto = true, // zoom follows the diagram until someone picks a zoom
    view = null, // what is drawn now
    past = [],
    future = [],
    last = { key: '', t: 0 };
  const node = (id) => d.nodes.find((n) => n.id === id);
  // Every edit goes through here, so every edit can be undone. Typing in one field counts as one edit.
  function change(edit, key = '') {
    const now = Date.now();
    if (!key || key !== last.key || now - last.t > 2500) {
      past.push(JSON.stringify(d));
      if (past.length > 100) past.shift();
    }
    last = { key, t: now };
    future = [];
    edit();
    keep();
  }
  function keep() {
    const i = item();
    i.d = d;
    i.t = Date.now();
    save();
    draw();
    buttons();
  }
  function step(from, to, word) {
    if (!from.length) return;
    to.push(JSON.stringify(d));
    d = Diagram.normalize(JSON.parse(from.pop()));
    last = { key: '', t: 0 };
    if (!node(sel)) sel = '';
    keep();
    panel();
    say(word);
  }
  const buttons = () => {
    for (const [id, list] of [
      ['undo', past],
      ['redo', future],
    ])
      $(id).setAttribute('aria-disabled', !list.length);
  };

  /* ---------- the drawing ---------- */
  const canvas = $('canvas');
  function draw() {
    view = Diagram.scene(d);
    const [x, y, w, h] = view.view;
    if (auto) {
      const fit = Math.min((canvas.clientWidth - 4) / w, (canvas.clientHeight - 4) / h);
      zoom = Math.min(1.15, Math.max(0.75, fit));
    }
    const words = new Map();
    const collect = (list) => list.forEach((i) => (words.set(i.id, i), collect(i.kids)));
    collect(Diagram.words(d));
    const order = [...words.keys()];
    const active = node(sel) ? sel : order[0];
    const had = canvas.contains(document.activeElement) ? document.activeElement.dataset?.id : '';
    const at = [canvas.scrollLeft, canvas.scrollTop];
    const boxes = new Map(view.nodes.map((n) => [n.id, n]));
    canvas.innerHTML = `<svg id="art" viewBox="${x} ${y} ${w} ${h}" width="${w * zoom}" height="${h * zoom}" role="group" aria-label="Diagram. Use the arrow keys to move between boxes and Enter to edit one."><g aria-hidden="true">${Diagram.shapes(view.back)}${Diagram.shapes(view.lines)}</g>${order
      .map((id) => {
        const n = boxes.get(id),
          i = words.get(id);
        const name = [
          n.seen,
          i.n ? `${i.kind} ${i.n}` : '',
          view.lanes && n.n.who.trim() ? i.meta[0] : '',
          ...i.next,
          i.kids.length ? `${i.kids.length} direct report${i.kids.length > 1 ? 's' : ''}` : '',
        ].filter(Boolean);
        return `<g class="box${id === sel ? ' on' : ''}" data-id="${esc(id)}" role="button" tabindex="${id === active ? 0 : -1}" aria-pressed="${id === sel}" aria-label="${esc(name.join('. ').replace(/([.?!])\. /g, '$1 '))}"><rect class="ring" x="${n.x - 7}" y="${n.y - 7}" width="${n.w + 14}" height="${n.h + 14}" rx="12"/>${Diagram.shapes(n.art)}</g>`;
      })
      .join(
        '',
      )}<g aria-hidden="true">${Diagram.shapes(view.front)}${Diagram.shapes(view.extra)}${plus()}</g></svg>`;
    canvas.scrollTo(...at);
    if (had) canvas.querySelector(`[data-id="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
    $('h-edit').textContent = d.title.trim() || 'Untitled diagram';
  }
  // A round plus under the selected box, for people using a mouse. The panel has the same button.
  function plus() {
    const n = view.nodes.find((i) => i.id === sel);
    if (!n || n.n.type === 'end') return '';
    const right = d.dir === 'right';
    const x = right ? n.x + n.w + 7 : n.x + n.w / 2,
      y = right ? n.y + n.h / 2 : n.y + n.h + 7;
    return `<g class="plus" data-plus><circle cx="${x}" cy="${y}" r="13"/><path d="M${x - 6} ${y}h12M${x} ${y - 6}v12"/></g>`;
  }
  function reveal() {
    const n = view.nodes.find((i) => i.id === sel);
    if (!n) return;
    const [x, y] = view.view;
    const box = [(n.x - x) * zoom, (n.y - y) * zoom, n.w * zoom, n.h * zoom];
    const pad = 40;
    const go = (pos, size, from, room) =>
      pos - pad < from ? pos - pad : pos + size + pad > from + room ? pos + size + pad - room : from;
    canvas.scrollTo(
      go(box[0], box[2], canvas.scrollLeft, canvas.clientWidth),
      go(box[1], box[3], canvas.scrollTop, canvas.clientHeight),
    );
  }
  function setZoom(z) {
    auto = false;
    zoom = Math.max(0.15, Math.min(3, z));
    draw();
    reveal();
  }
  const boxAt = (e) => e.target.closest?.('.box');
  const fine = matchMedia('(pointer: fine)').matches;

  function select(id, focus = '') {
    sel = id;
    if (id) tab = 'box';
    draw();
    panel();
    reveal();
    if (focus) $(focus)?.focus({ preventScroll: focus === 'b-text' && innerWidth >= 1000 });
  }

  canvas.addEventListener('keydown', (e) => {
    const g = boxAt(e);
    if (!g) return;
    const id = g.dataset.id;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      select(id, 'b-text');
    } else if (e.key === 'Delete' || (e.key === 'Backspace' && !e.repeat)) {
      e.preventDefault();
      remove(id);
    } else if (e.key === 'Escape' && sel) select('');
    else if (/^Arrow/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const here = view.nodes.find((n) => n.id === id);
      const [dx, dy] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
      let best = null,
        score = Infinity;
      for (const n of view.nodes) {
        const x = n.x + n.w / 2 - here.x - here.w / 2,
          y = n.y + n.h / 2 - here.y - here.h / 2;
        const ahead = x * dx + y * dy,
          aside = Math.abs(x * dy) + Math.abs(y * dx);
        if (n === here || ahead < 8) continue;
        const s = ahead + aside * 2;
        if (s < score) [best, score] = [n, s];
      }
      if (!best) return;
      canvas
        .querySelectorAll('.box')
        .forEach((b) => b.setAttribute('tabindex', b.dataset.id === best.id ? 0 : -1));
      const to = canvas.querySelector(`[data-id="${CSS.escape(best.id)}"]`);
      to.focus({ preventScroll: true });
      to.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });

  /* ---------- mouse: select, drag a box, drag the page ---------- */
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || e.pointerType === 'touch') return;
    const g = boxAt(e);
    if (e.target.closest?.('[data-plus]')) return;
    if (!g && (e.offsetX > canvas.clientWidth || e.offsetY > canvas.clientHeight)) return;
    drag = {
      g,
      id: g?.dataset.id,
      x: e.clientX,
      y: e.clientY,
      left: canvas.scrollLeft,
      top: canvas.scrollTop,
      on: false,
    };
  });
  const under = (e, skip) =>
    document
      .elementsFromPoint(e.clientX, e.clientY)
      .map((el) => el.closest?.('.box'))
      .find((b) => b && b.dataset.id !== skip);
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.on && Math.hypot(dx, dy) < 6) return;
    if (!drag.on) {
      drag.on = true;
      canvas.classList.add('dragging');
      if (drag.g) canvas.querySelector('[data-plus]')?.remove();
    }
    if (!drag.g) return canvas.scrollTo(drag.left - dx, drag.top - dy);
    drag.g.setAttribute('transform', `translate(${dx / zoom} ${dy / zoom})`);
    if (d.kind === 'org') {
      canvas.querySelector('.drop')?.classList.remove('drop');
      const to = under(e, drag.id);
      if (to && canReport(drag.id, to.dataset.id)) to.classList.add('drop');
    }
  });
  addEventListener('pointerup', (e) => {
    const was = drag;
    drag = null;
    canvas.classList.remove('dragging');
    if (!was?.on) return;
    // the click that ends a drag is not a click on a box
    const swallow = (c) => c.stopPropagation();
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, { capture: true }), 0);
    if (!was.g) return;
    const n = node(was.id);
    const dx = (e.clientX - was.x) / zoom,
      dy = (e.clientY - was.y) / zoom;
    if (d.kind === 'org') {
      const to = under(e, was.id)?.dataset.id;
      if (to && canReport(was.id, to) && n.boss !== to) {
        change(() => setBoss(n, to));
        say(`${label(n)} now reports to ${label(node(to))}`);
      } else draw();
    } else if (view.lanes) {
      const box = view.nodes.find((i) => i.id === was.id);
      const at = d.dir === 'right' ? box.y + box.h / 2 + dy : box.x + box.w / 2 + dx;
      const lane = view.lanes.find((l) =>
        d.dir === 'right' ? at >= l.y && at < l.y + l.h : at >= l.x && at < l.x + l.w,
      );
      if (lane && lane.name !== n.who.trim()) {
        change(() => (n.who = lane.name));
        say(`${label(n)} moved to ${lane.name || 'Not assigned'}`);
      } else draw();
    } else
      change(() => {
        n.x = Math.round((n.x + dx) / 10) * 10;
        n.y = Math.round((n.y + dy) / 10) * 10;
      });
    sel = was.id;
    tab = 'box';
    draw();
    panel();
  });
  addEventListener('pointercancel', () => {
    if (drag?.on && drag.g) draw();
    drag = null;
    canvas.classList.remove('dragging');
  });
  canvas.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-plus]')) return add(sel);
    const g = boxAt(e);
    if (g) select(g.dataset.id, fine ? 'b-text' : '');
    else if (sel) select('');
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left,
        py = e.clientY - r.top;
      const before = zoom;
      auto = false;
      zoom = Math.max(0.15, Math.min(3, zoom * Math.exp(-e.deltaY / 400)));
      const k = zoom / before;
      const to = [(canvas.scrollLeft + px) * k - px, (canvas.scrollTop + py) * k - py];
      draw();
      canvas.scrollTo(...to);
    },
    { passive: false },
  );

  /* ---------- changing boxes ---------- */
  const fresh = (kind, more) =>
    kind === 'org'
      ? {
          id: uid(),
          text: '',
          name: '',
          note: '',
          color: '',
          boss: '',
          dot: '',
          staff: false,
          vacant: false,
          ...more,
        }
      : { id: uid(), type: 'step', text: '', who: '', note: '', color: '', to: [], x: 0, y: 0, ...more };
  const insert = (n, after) => d.nodes.splice(after ? d.nodes.indexOf(after) + 1 : d.nodes.length, 0, n);
  // The natural next box: a step after a step, an answer after a decision, a report under a position
  function add(id, sibling = false) {
    const from = node(id);
    let n;
    change(() => {
      if (d.kind === 'org') {
        const boss = from ? (sibling && from.boss ? from.boss : from.id) : '';
        const mates = d.nodes.filter((o) => o.boss === boss);
        n = fresh('org', {
          boss,
          color: (sibling && from?.color) || mates[0]?.color || (from?.boss ? from.color : '') || '',
        });
        insert(n, sibling ? from : mates.at(-1) || from);
      } else {
        n = fresh('flow', { who: from?.who ?? '' });
        if (from?.type === 'ask') {
          const open = from.to.find((t) => !t.id);
          const used = from.to.map((t) => t.label.trim().toLowerCase());
          if (open) open.id = n.id;
          else
            from.to.push({
              id: n.id,
              label: !used.includes('yes') ? 'Yes' : !used.includes('no') ? 'No' : '',
            });
        } else if (from) {
          // goes in between, so the rest of the chart stays connected
          n.to = from.to;
          from.to = [{ id: n.id, label: '' }];
        } else if (!d.nodes.length) n.type = 'start';
        insert(n, from);
      }
    });
    select(n.id, 'b-text');
    say('Box added');
  }
  const below = (id) => {
    const out = new Set([id]);
    for (let grew = true; grew;) {
      grew = false;
      for (const n of d.nodes)
        if (out.has(n.boss) && !out.has(n.id)) {
          out.add(n.id);
          grew = true;
        }
    }
    return out;
  };
  const canReport = (id, boss) => !below(id).has(boss);
  function setBoss(n, boss) {
    n.boss = boss;
    if (n.dot === boss) n.dot = '';
    d.nodes.splice(d.nodes.indexOf(n), 1);
    insert(n, d.nodes.filter((o) => o.boss === boss).at(-1) ?? node(boss));
  }
  function remove(id) {
    const n = node(id);
    let next = '';
    change(() => {
      if (d.kind === 'org') {
        next = n.boss;
        for (const o of d.nodes) {
          if (o.boss === id) o.boss = n.boss;
          if (o.dot === id) o.dot = '';
          if (o.dot && o.dot === o.boss) o.dot = '';
        }
      } else {
        // whatever led here now leads to the box after it
        const on = n.type === 'ask' ? (n.to.length === 1 ? n.to[0].id : '') : (n.to[0]?.id ?? '');
        for (const o of d.nodes) {
          for (const t of o.to)
            if (t.id === id) {
              next ||= o.id;
              t.id = on === o.id ? '' : on;
            }
          if (o.type !== 'ask')
            o.to = o.to.filter((t, i) => t.id && o.to.findIndex((u) => u.id === t.id) === i);
        }
      }
      d.nodes.splice(d.nodes.indexOf(n), 1);
    });
    select('');
    (
      canvas.querySelector(next ? `[data-id="${CSS.escape(next)}"]` : '[tabindex="0"]') ??
      $('add-first') ??
      $('h-edit')
    ).focus();
    say(`${label(n)} deleted. Undo brings it back.`);
  }

  /* ---------- side panel ---------- */
  const field = (id, name, html, hint = '') =>
    `<div class="f"><label for="${id}">${name}</label>${hint ? `<small id="${id}-h">${hint}</small>` : ''}${html}</div>`;
  const text = (id, key, value, more = '') =>
    `<input id="${id}" data-k="${key}" value="${esc(value)}" autocomplete="off" ${more}>`;
  const options = (list, value) =>
    list
      .map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`)
      .join('');
  const short = (t) => (t.length > 60 ? t.slice(0, 58).trimEnd() + '…' : t);
  const tick = (key, name, on, hint = '') =>
    `<label class="tick"><input type="checkbox" data-k="${key}" id="k-${key}"${on ? ' checked' : ''}><span>${name}${hint ? `<small>${hint}</small>` : ''}</span></label>`;

  function boxPanel() {
    const list = Diagram.order(d);
    const number = new Map(list.map((n, i) => [n.id, i + 1]));
    const flow = d.kind === 'flow';
    const n = node(sel);
    const name = (o) => short((flow ? number.get(o.id) + '. ' : '') + label(o));
    if (!n) {
      const deep = (o) => (o.boss && node(o.boss) ? 1 + deep(node(o.boss)) : 0);
      return `<h2 id="h-box" tabindex="-1">${flow ? 'Steps' : 'Positions'}</h2>
<p>${list.length ? 'Choose a box here or in the drawing to change it.' : 'The diagram is empty.'}</p>
${list.length ? `<ul class="boxes">${list.map((o) => `<li><button type="button" data-open="${esc(o.id)}" style="--in:${flow ? 0 : Math.min(deep(o), 5)}"><i style="background:${COLORS[Diagram.autoColor(d, o)][1]};border-color:${COLORS[Diagram.autoColor(d, o)][2]}">${flow ? number.get(o.id) : ''}</i><span><b>${esc(label(o))}</b><small>${esc([flow ? TYPES[o.type] : o.vacant ? 'Vacant' : o.name, flow ? o.who : o.note].filter((t) => t?.trim()).join('. '))}</small></span></button></li>`).join('')}</ul>` : ''}
<button type="button" class="go" id="add-first">${list.length ? (flow ? 'Add a separate step' : 'Add a position at the top') : 'Add the first box'}</button>`;
    }
    const head = `<div class="row sp"><button type="button" class="link" id="b-back">All ${flow ? 'steps' : 'positions'}</button><button type="button" id="b-del">Delete<span class="vh"> this box</span></button></div><h2 id="h-box" tabindex="-1" class="vh">Edit box</h2>`;
    const colors = `<fieldset class="colors"><legend>Color</legend><div>${[['', 'Automatic'], ...Object.entries(COLORS).map(([c, v]) => [c, v[0]])].map(([c, t]) => `<label title="${t}"><input type="radio" name="b-color" data-k="color" value="${c}"${n.color === c ? ' checked' : ''}><i style="${c ? `background:${COLORS[c][1]};border-color:${COLORS[c][2]}` : ''}">${c ? '' : 'Auto'}</i><span class="vh">${t}</span></label>`).join('')}</div></fieldset>`;
    if (!flow) {
      const mates = d.nodes.filter((o) => o.boss === n.boss);
      const at = mates.indexOf(n);
      const under = below(n.id);
      const others = list.filter((o) => o !== n);
      return `${head}
${field('b-text', 'Position, program or group', `<textarea id="b-text" data-k="text" class="one" rows="1" aria-describedby="b-text-h">${esc(n.text)}</textarea>`, `Press Enter to add ${n.boss ? 'another at this level' : 'the next level'}.`)}
${field('b-name', 'Name (optional)', text('b-name', 'name', n.name, n.vacant ? 'disabled' : ''))}
${tick('vacant', 'This position is vacant', n.vacant)}
${field('b-note', 'Note (optional)', text('b-note', 'note', n.note, 'aria-describedby="b-note-h"'), 'For example, 1.0 FTE, a phone number or a funding source')}
<button type="button" class="go" id="b-add">Add a direct report</button>
${field('b-boss', 'Reports to', `<select id="b-boss" data-k="boss">${options([['', 'No one (top of the chart)'], ...others.filter((o) => !under.has(o.id)).map((o) => [o.id, short(label(o) + (o.name ? ', ' + o.name : ''))])], n.boss)}</select>`)}
${field('b-dot', 'Also reports to (optional)', `<select id="b-dot" data-k="dot">${options([['', 'No one else'], ...others.filter((o) => o.id !== n.boss).map((o) => [o.id, short(label(o))])], n.dot)}</select>`)}
${n.boss && !d.nodes.some((o) => o.boss === n.id) ? tick('staff', 'Place beside the line', n.staff, 'For advisers, assistants and command staff') : ''}
${colors}
${mates.length > 1 ? `<fieldset><legend>Order</legend><div class="row"><button type="button" data-move="-1" aria-disabled="${!at}">Earlier</button><button type="button" data-move="1" aria-disabled="${at === mates.length - 1}">Later</button></div></fieldset>` : ''}`;
    }
    const ask = n.type === 'ask';
    const goes = [
      ['', ask ? 'Nothing yet' : 'Nothing'],
      ...list.filter((o) => o !== n).map((o) => [o.id, name(o)]),
    ];
    const ways = ask ? n.to : n.to.length ? n.to : [{ id: '', label: '' }];
    const next =
      n.type === 'end'
        ? ''
        : `<fieldset class="ways"><legend>${ask ? 'Answers' : 'What happens next'}</legend><ul>${ways
            .map(
              (t, i) =>
                `<li>${ask ? `<div class="f"><label for="w-l${i}">Answer<span class="vh"> ${i + 1}</span></label><input id="w-l${i}" data-way="${i}" value="${esc(t.label)}" autocomplete="off"></div>` : ''}<div class="f"><label for="w-t${i}">${ask ? `Goes to<span class="vh">, answer ${i + 1}</span>` : i ? 'And at the same time' : 'Goes to'}</label><select id="w-t${i}" data-goes="${i}">${options(goes, t.id)}</select></div>${ask || n.to.length > 1 ? `<button type="button" data-cut="${i}"><span class="vh">Remove ${ask ? 'answer' : 'path'} ${i + 1}</span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" stroke="currentColor" stroke-width="2"/></svg></button>` : ''}</li>`,
            )
            .join(
              '',
            )}</ul><div class="row"><button type="button" class="go" id="b-add">${ask ? 'Add an answer' : 'Add next step'}</button>${!ask && n.to.length ? '<button type="button" id="b-also">Add one at the same time</button>' : ''}</div></fieldset>`;
    const moved = n.x || n.y;
    return `${head}
${field('b-text', ask ? 'Question' : 'Words in the box', `<textarea id="b-text" data-k="text" class="one" rows="1"${n.type === 'end' ? '' : ' aria-describedby="b-text-h"'}>${esc(n.text)}</textarea>`, n.type === 'end' ? '' : `Press Enter to add ${ask ? 'an answer' : 'the next step'}.`)}
${field('b-type', 'Kind of box', `<select id="b-type" data-k="type">${options(Object.entries(TYPES), n.type)}</select>`)}
${next}
<div class="two">${field('b-who', 'Who does it (optional)', text('b-who', 'who', n.who, 'list="whos"'))}${field('b-note', 'Note (optional)', text('b-note', 'note', n.note))}</div>
<datalist id="whos">${Diagram.laneNames(d)
      .filter(Boolean)
      .map((w) => `<option value="${esc(w)}"></option>`)
      .join('')}</datalist>
${colors}
${
  d.lanes
    ? ''
    : `<fieldset><legend>Move by hand</legend><div class="row nudge">${[
        ['left', -20, 0],
        ['right', 20, 0],
        ['up', 0, -20],
        ['down', 0, 20],
      ]
        .map(
          ([w, x, y]) =>
            `<button type="button" id="m-${w}" data-nudge="${x},${y}">${w[0].toUpperCase() + w.slice(1)}</button>`,
        )
        .join('')}${moved ? '<button type="button" id="m-back">Put back</button>' : ''}</div></fieldset>`
}`;
  }
  function lookPanel() {
    const used = [...new Set(d.nodes.map((n) => Diagram.autoColor(d, n)))];
    const dirs = [
      ['down', 'Top to bottom'],
      ['right', 'Left to right'],
    ];
    return `<h2 id="h-look" tabindex="-1">Title and layout</h2>
${field('d-title', 'Title', `<input id="d-title" data-d="title" value="${esc(d.title)}" autocomplete="off">`)}
${field('d-sub', 'Line under the title (optional)', `<input id="d-sub" data-d="sub" value="${esc(d.sub)}" autocomplete="off" aria-describedby="d-sub-h">`, 'For example, an effective date or who approved it')}
${field('d-about', 'What it shows (optional)', `<textarea id="d-about" data-d="about" class="one" rows="2" aria-describedby="d-about-h">${esc(d.about)}</textarea>`, 'One sentence. It starts the description that screen readers use for the picture.')}
<fieldset class="choice"><legend>Direction</legend>${dirs.map(([v, t]) => `<label><input type="radio" name="d-dir" data-d="dir" value="${v}"${d.dir === v ? ' checked' : ''}> ${t}</label>`).join('')}</fieldset>
${
  d.kind === 'flow'
    ? `<label class="tick"><input type="checkbox" data-d="lanes" id="d-lanes"${d.lanes ? ' checked' : ''}><span>Give each person or team a lane<small>Uses “Who does it” from each step</small></span></label>
<label class="tick"><input type="checkbox" data-d="numbers" id="d-numbers"${d.numbers ? ' checked' : ''}><span>Number the boxes</span></label>
${d.nodes.some((n) => n.x || n.y) ? '<button type="button" id="d-tidy">Put all moved boxes back</button>' : ''}`
    : d.dir === 'down'
      ? `<label class="tick"><input type="checkbox" data-d="stack" id="d-stack"${d.stack ? ' checked' : ''}><span>Stack the lowest level<small>Keeps a big chart narrow enough to read</small></span></label>`
      : ''
}
<fieldset class="keys"><legend>What the colors mean (optional)</legend><p>Named colors appear in a key under the diagram.</p>${used.map((c) => `<div><i style="background:${COLORS[c][1]};border-color:${COLORS[c][2]}"></i><label for="key-${c}">${COLORS[c][0]}</label><input id="key-${c}" data-key="${c}" value="${esc(d.key[c] ?? '')}" autocomplete="off"></div>`).join('')}</fieldset>`;
  }
  const YES =
      '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(--acc)"/><path d="m7 12 4 4 7-8" fill="none" stroke="var(--onacc)" stroke-width="2.5"/></svg>',
    TODO =
      '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="var(--edge)" stroke-width="2"/></svg>';
  let paper = 'letter';
  const PAPERS = [
    ['letter', 'Letter, 8.5 × 11 in'],
    ['legal', 'Legal, 8.5 × 14 in'],
    ['tabloid', 'Tabloid, 11 × 17 in'],
    ['poster', 'Poster, 24 × 36 in'],
  ];
  function paperNote() {
    const { text: pt } = DiagramPdf.fit(d, paper);
    return `Box text will print at ${pt} point. ${pt < 8 ? `That is hard to read. ${paper === 'poster' ? 'Split the diagram into smaller ones.' : 'Choose larger paper or split the diagram.'}` : ''}`;
  }
  function outPanel() {
    const checks = Diagram.check(d);
    const todo = checks.filter((c) => !c.ok);
    const row = (c) =>
      `<li>${c.ok ? YES : TODO}<div><b>${esc(c.name)}</b>${c.ok ? '<span class="vh"> Done</span>' : `<p>${esc(c.fail)}</p>${c.go || c.id ? `<button type="button" class="link" data-fix="${esc(c.go ?? '')}" data-id="${esc(c.id ?? '')}">Fix this<span class="vh">: ${esc(c.name)}</span></button>` : ''}`}</div></li>`;
    return `<h2 id="h-out" tabindex="-1">Download</h2>
<div class="exports"><button type="button" class="go" id="x-png">Picture (PNG)</button><button type="button" id="x-copy">Copy picture</button><button type="button" id="x-svg">Scalable picture (SVG)</button></div>
<div class="try">${field('x-paper', 'Paper size for PDF', `<select id="x-paper" aria-describedby="x-size">${options(PAPERS, paper)}</select>`)}<p id="x-size">${paperNote()}</p><button type="button" class="go" id="x-pdf">Accessible PDF</button><p class="mut">Includes the same content as text, so nobody has to rely on the picture.</p></div>
<h3>Describe the picture</h3>
<p id="x-alt">${esc(Diagram.summary(d))}</p>
<div class="row"><button type="button" id="x-alt-copy">Copy description</button><button type="button" id="x-words">Copy the diagram in words</button></div>
<p class="mut">Paste the description into the alt text box when you add the picture to a website, document or slide.</p>
<details><summary>Read the diagram in words</summary><div class="words">${Diagram.toHtml(d)}</div></details>
<h3>${todo.length ? `${todo.length} ${todo.length === 1 ? 'thing' : 'things'} to check` : 'Ready to share'}</h3>
<ul class="checks">${todo.map(row).join('')}</ul>
<details><summary>${checks.length - todo.length} of ${checks.length} checks passed</summary><ul class="checks">${checks
      .filter((c) => c.ok)
      .map(row)
      .join('')}</ul></details>
<h3>Keep an editable copy</h3>
<p>Open it later from My diagrams, on this or another computer.</p>
<button type="button" id="x-json">Download editable file</button>`;
  }
  const grow = () => {
    if (CSS.supports('field-sizing', 'content')) return;
    $('side')
      .querySelectorAll('textarea')
      .forEach((t) => {
        t.style.height = 'auto';
        t.style.height = t.scrollHeight + 2 + 'px';
      });
  };
  function panel() {
    const had = $('side').contains(document.activeElement) ? document.activeElement.id : '';
    for (const [t, make] of [
      ['box', boxPanel],
      ['look', lookPanel],
      ['out', outPanel],
    ]) {
      const on = t === tab;
      $('tab-' + t).setAttribute('aria-selected', on);
      $('tab-' + t).tabIndex = on ? 0 : -1;
      $('p-' + t).hidden = !on;
      $('p-' + t).innerHTML = on ? make() : '';
    }
    $('tip').textContent = {
      org: 'Drag a position onto another to change who it reports to.',
      lanes: 'Drag a step to another lane to change who does it.',
      flow: 'Select a box to edit it. Drag a box to move it, or drag the page to look around.',
    }[d.kind === 'org' ? 'org' : view?.lanes ? 'lanes' : 'flow'];
    grow();
    if (had) $(had)?.focus({ preventScroll: true });
  }
  const openTab = (t, focus = '') => {
    tab = t;
    panel();
    $('side').scrollTop = 0;
    if (focus) $(focus)?.focus();
  };
  document.querySelector('.tabs').addEventListener('click', (e) => {
    const t = e.target.closest('[role=tab]');
    if (t) openTab(t.id.slice(4), t.id);
  });
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    const all = ['box', 'look', 'out'];
    const i = all.indexOf(tab);
    const to = { ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3, Home: 0, End: 2 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    openTab(all[to], 'tab-' + all[to]);
  });

  /* ---------- panel events ---------- */
  $('side').addEventListener('input', (e) => {
    const t = e.target;
    const n = node(sel);
    const value = t.type === 'checkbox' ? t.checked : t.value;
    const typing = t.matches('textarea, input:not([type=checkbox], [type=radio])');
    if (t.dataset.k) {
      const k = t.dataset.k;
      change(
        () => {
          if (k === 'boss') setBoss(n, value);
          else n[k] = value;
          if (k === 'type') {
            if (value === 'ask' && n.to.length) n.to.forEach((w, i) => (w.label ||= ['Yes', 'No'][i] ?? ''));
            if (value === 'ask')
              while (n.to.length < 2) n.to.push({ id: '', label: n.to.length ? 'No' : 'Yes' });
            else {
              n.to = value === 'end' ? [] : n.to.filter((w) => w.id).map((w) => ({ id: w.id, label: '' }));
            }
          }
        },
        typing ? `${sel}-${k}` : '',
      );
      if (!typing) panel();
    } else if (t.dataset.way !== undefined)
      change(() => (n.to[t.dataset.way].label = value), `${sel}-way${t.dataset.way}`);
    else if (t.dataset.goes !== undefined) {
      change(() => {
        const i = +t.dataset.goes;
        if (n.to[i]) n.to[i].id = value;
        else n.to.push({ id: value, label: '' });
        if (n.type !== 'ask') n.to = n.to.filter((w) => w.id);
      });
      panel();
    } else if (t.dataset.d) {
      change(() => (d[t.dataset.d] = value), typing ? 'd-' + t.dataset.d : '');
      if (!typing) {
        auto = true;
        draw();
        panel();
      }
    } else if (t.dataset.key)
      change(
        () => (value.trim() ? (d.key[t.dataset.key] = value) : delete d.key[t.dataset.key]),
        'key-' + t.dataset.key,
      );
    else if (t.id === 'x-paper') {
      paper = value;
      $('x-size').textContent = paperNote();
    }
    grow();
  });
  $('side').addEventListener('keydown', (e) => {
    if (e.target.id === 'b-text' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      const n = node(sel);
      if (n.text.trim() && n.type !== 'end') add(sel, true);
    } else if (e.key === 'Escape' && sel && tab === 'box') {
      const was = sel;
      select('');
      canvas.querySelector(`[data-id="${CSS.escape(was)}"]`)?.focus();
    }
  });
  $('side').addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.getAttribute('role') === 'tab' || b.getAttribute('aria-disabled') === 'true') return;
    const n = node(sel);
    if (b.dataset.open) return select(b.dataset.open, 'b-text');
    if (b.dataset.nudge) {
      const [x, y] = b.dataset.nudge.split(',').map(Number);
      change(() => ((n.x += x), (n.y += y)), sel + '-nudge');
      panel();
      return reveal();
    }
    if (b.dataset.cut !== undefined) {
      change(() => n.to.splice(b.dataset.cut, 1));
      panel();
      $('b-add').focus();
      return say('Removed');
    }
    if (b.dataset.move) {
      const way = +b.dataset.move;
      change(() => {
        const mates = d.nodes.filter((o) => o.boss === n.boss);
        const other = mates[mates.indexOf(n) + way];
        const [i, j] = [d.nodes.indexOf(n), d.nodes.indexOf(other)];
        [d.nodes[i], d.nodes[j]] = [other, n];
      });
      panel();
      $('side').querySelector(`[data-move="${way}"]`)?.focus();
      return say(way < 0 ? 'Moved earlier' : 'Moved later');
    }
    if (b.dataset.fix !== undefined) {
      if (b.dataset.id) return select(b.dataset.id, 'b-text');
      return openTab('look', b.dataset.fix);
    }
    const act = {
      'add-first': () => add(''),
      'b-back': () => select('', 'h-box'),
      'b-del': () => remove(sel),
      'b-add': () => add(sel),
      'b-also': () => {
        const extra = fresh('flow', { who: n.who });
        change(() => {
          // both paths meet again at the same place
          const first = node(n.to[0].id);
          if (first && first.type !== 'ask') extra.to = first.to.map((t) => ({ ...t }));
          n.to.push({ id: extra.id, label: '' });
          insert(extra, first);
        });
        select(extra.id, 'b-text');
      },
      'm-back': () => {
        change(() => (n.x = n.y = 0));
        panel();
        $('m-left').focus();
      },
      'd-tidy': () => {
        change(() => d.nodes.forEach((o) => (o.x = o.y = 0)));
        openTab('look', 'd-numbers');
        say('Boxes are back in place');
      },
      'x-png': async () => download(await png(), 'png'),
      'x-copy': async () => {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
        note('Picture copied. Paste it into a document or slide.');
      },
      'x-svg': async () => download(new Blob([await picture()], { type: 'image/svg+xml' }), 'svg'),
      'x-pdf': async () => download(await DiagramPdf.make(d, paper), 'pdf'),
      'x-alt-copy': () => copy(Diagram.summary(d)),
      'x-words': () => copy(Diagram.toText(d)),
      'x-json': () => backup([item()], name()),
    }[b.id];
    if (!act) return;
    if (!b.id.startsWith('x-')) return act();
    b.setAttribute('aria-busy', 'true');
    try {
      await act();
    } catch (err) {
      console.error(err);
      note(
        err.friendly ??
          (b.id.includes('copy') || b.id === 'x-words'
            ? 'This browser did not allow copying. Download the file instead.'
            : 'The download did not work. Check your connection and try again.'),
        true,
      );
    }
    b.removeAttribute('aria-busy');
  });

  /* ---------- downloads ---------- */
  let noteTimer;
  function note(t, bad = false) {
    let p = $('note');
    if (!p) {
      p = document.createElement('p');
      p.id = 'note';
      p.setAttribute('role', 'status');
      document.body.append(p);
    }
    p.className = bad ? 'bad' : '';
    p.textContent = '';
    clearTimeout(noteTimer);
    setTimeout(() => (p.textContent = t), 40);
    noteTimer = setTimeout(() => (p.textContent = ''), bad ? 15000 : 7000);
  }
  const name = () =>
    d.title
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_]+/g, '-')
      .toLowerCase()
      .slice(0, 60) || 'diagram';
  function download(blob, ext, base = name()) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${base}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    note(`${a.download} downloaded`);
  }
  const copy = async (t) => {
    await navigator.clipboard.writeText(t);
    note('Copied');
  };
  const backup = (items, base) =>
    download(
      new Blob([JSON.stringify({ app: 'public-health-diagram-studio', items }, null, 1)], {
        type: 'application/json',
      }),
      'json',
      base,
    );
  const faces = new Map();
  const face = (file) => {
    if (!faces.has(file))
      faces.set(
        file,
        fetch(`assets/fonts/${file}.woff2`)
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(file))))
          .then(
            (blob) =>
              new Promise((done) => {
                const r = new FileReader();
                r.onload = () => done(r.result.replace(/^data:[^;,]*/, 'data:font/woff2'));
                r.readAsDataURL(blob);
              }),
          )
          .catch((e) => {
            faces.delete(file);
            throw e;
          }),
      );
    return faces.get(file);
  };
  // The typeface travels inside the picture, so it looks the same everywhere
  async function picture() {
    const sets = ['latin'];
    if (/[\u0100-\u024f\u1e00-\u1eff]/.test(JSON.stringify(d))) sets.push('latin-ext');
    const css = await Promise.all(
      sets.flatMap((s) =>
        [400, 700].map(
          async (w) =>
            `@font-face{font-family:'Public Sans';font-weight:${w};src:url(${await face(`public-sans-${s}-${w}-normal`)}) format('woff2');unicode-range:${s === 'latin' ? 'U+0-FF,U+131,U+152-153,U+2000-206F,U+20AC,U+2122,U+2212' : 'U+100-130,U+132-151,U+154-24F,U+1E00-1EFF'}}`,
        ),
      ),
    );
    return Diagram.svg(d, { style: css.join('') });
  }
  async function png() {
    const svg = await picture();
    const [, , w, h] = Diagram.scene(d).view;
    const k = Math.min(3, 12000 / w, 12000 / h, Math.sqrt(6e7 / (w * h)));
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await img.decode();
    const c = document.createElement('canvas');
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    return new Promise((done, fail) =>
      c.toBlob((b) => (b ? done(b) : fail(new Error('No picture'))), 'image/png'),
    );
  }

  /* ---------- opening and starting ---------- */
  function open(id) {
    store.cur = id;
    d = item().d;
    past = [];
    future = [];
    sel = '';
    tab = 'box';
    auto = true;
    save();
  }
  function create(diagram) {
    const i = { id: uid(), t: Date.now(), d: Diagram.normalize(diagram) };
    store.items.push(i);
    open(i.id);
    return i;
  }
  const show = (hash, focus) => {
    if (location.hash === hash) route(focus);
    else {
      pending = focus;
      location.hash = hash;
    }
  };
  let pending = '';
  const BLANK = {
    flow: {
      kind: 'flow',
      nodes: [
        { id: 'a', type: 'start', text: 'Start', to: ['b'] },
        { id: 'b', type: 'step', text: 'First step', to: ['c'] },
        { id: 'c', type: 'end', text: 'End' },
      ],
    },
    org: {
      kind: 'org',
      nodes: [
        { id: 'a', text: 'Health Director' },
        { id: 'b', text: 'First position', boss: 'a' },
        { id: 'c', text: 'Second position', boss: 'a' },
      ],
    },
  };
  for (const kind of ['flow', 'org'])
    $('new-' + kind).addEventListener('click', () => {
      create(BLANK[kind]);
      tab = 'look';
      show('#edit', 'd-title');
    });

  const when = (t) => new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' });
  function startPage() {
    const items = [...store.items].sort((a, b) => b.t - a.t);
    $('mine').hidden = !items.length;
    $('mine-list').innerHTML = items
      .map((i) => {
        const t = i.d.title.trim() || 'Untitled diagram';
        return `<li><a href="#edit" data-edit="${esc(i.id)}"><b>${esc(t)}</b><small>${i.d.kind === 'org' ? 'Organizational chart' : 'Flowchart'}, ${i.d.nodes.length} ${i.d.nodes.length === 1 ? 'box' : 'boxes'}. Changed ${when(i.t)}</small></a><div class="row"><button type="button" data-twin="${esc(i.id)}">Copy<span class="vh"> ${esc(t)}</span></button><button type="button" data-drop="${esc(i.id)}">Delete<span class="vh"> ${esc(t)}</span></button></div></li>`;
      })
      .join('');
    if (!$('sample').innerHTML)
      $('sample').innerHTML = Diagram.svg(
        Diagram.normalize(TEMPLATES.find((t) => t.slug === 'vaccine-temperature-excursion').diagram),
        { id: 'sample-', size: false },
      );
  }
  let doomed = '';
  $('mine-list').addEventListener('click', (e) => {
    const t = e.target.closest('[data-edit], [data-twin], [data-drop]');
    if (!t) return;
    if (t.dataset.edit) open(t.dataset.edit);
    else if (t.dataset.twin) {
      const from = store.items.find((i) => i.id === t.dataset.twin);
      const copyOf = structuredClone(from.d);
      copyOf.title = `${copyOf.title.trim() || 'Untitled diagram'} (copy)`;
      store.items.push({ id: uid(), t: Date.now(), d: copyOf });
      save();
      startPage();
      $('h-mine').focus();
      say('Copied');
    } else {
      doomed = t.dataset.drop;
      const title = store.items.find((i) => i.id === doomed).d.title.trim() || 'Untitled diagram';
      $('ask-h').textContent = `Delete “${title}”?`;
      $('ask-p').textContent = 'This cannot be undone.';
      $('ask').showModal();
    }
  });
  $('ask-no').addEventListener('click', () => $('ask').close());
  $('ask-yes').addEventListener('click', () => {
    store.items = store.items.filter((i) => i.id !== doomed);
    if (store.cur === doomed) {
      store.cur = '';
      d = null;
    }
    save();
    $('ask').close();
    startPage();
    nav('start');
    $(store.items.length ? 'h-mine' : 'h-start').focus();
    say('Deleted');
  });

  /* ---------- from a list ---------- */
  const EXAMPLE = {
    flow: `Client calls to cancel
Front desk: Ask if they want a new time
Do they want to rebook?
Yes: Book the next opening
No: Note the reason
Front desk: Offer the open slot to the waiting list
Update the schedule`,
    org: `Health Director: Ana Ruiz
  Nursing Supervisor: Sam Lee
    Public Health Nurse: Priya Shah
    Public Health Nurse: Vacant
  Environmental Health Supervisor: Jo Kim
    Inspector: Dee Cole`,
  };
  const listKind = () => document.querySelector('[name=list-kind]:checked').value;
  const listTip = () =>
    ($('list-tip').textContent =
      listKind() === 'flow'
        ? 'One step per line. End a decision with a question mark, then put each answer on its own line, such as “Yes: Call the client”. Add “Nurse:” before a step to say who does it.'
        : 'Indent each line under the person it reports to, as “Title: Name”. Or paste rows from a spreadsheet with a header row that includes Title, Name and Reports to.');
  $('new-list').addEventListener('click', () => {
    $('list-err').textContent = '';
    listTip();
    $('list').showModal();
  });
  document.querySelectorAll('[name=list-kind]').forEach((r) => r.addEventListener('change', listTip));
  $('list-x').addEventListener('click', () => $('list').close());
  $('list-eg').addEventListener('click', () => {
    $('list-t').value = EXAMPLE[listKind()];
    $('list-t').focus();
  });
  $('list-t').addEventListener('keydown', (e) => {
    // pasted outlines keep their tabs; the Tab key still moves on
    if (e.key === 'Enter' && listKind() === 'org' && !e.shiftKey) {
      const t = e.target;
      const line = t.value
        .slice(0, t.selectionStart)
        .split('\n')
        .at(-1)
        .match(/^[\t ]*/)[0];
      if (!line) return;
      e.preventDefault();
      t.setRangeText('\n' + line, t.selectionStart, t.selectionEnd, 'end');
    }
  });
  $('list-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const kind = listKind();
    const got = Diagram.parse(kind, $('list-t').value);
    if (!got) {
      $('list-err').textContent = 'Write or paste at least one line.';
      $('list-t').focus();
      return;
    }
    $('list').close();
    $('list-t').value = '';
    create(got.diagram);
    tab = 'look';
    show('#edit', 'd-title');
    if (got.missing.length)
      note(
        `These managers are not in the list, so their staff are at the top: ${got.missing.slice(0, 4).join(', ')}.`,
        true,
      );
  });

  /* ---------- backups ---------- */
  $('backup-all').addEventListener('click', () => {
    if (store.items.length) backup(store.items, 'diagrams-backup');
    else $('restore-msg').textContent = 'There is nothing to back up yet.';
  });
  $('restore').addEventListener('click', () => $('restore-file').click());
  $('restore-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let items = [];
    try {
      items = tidyStore(JSON.parse(await file.text()));
    } catch {}
    if (!items.length) {
      $('restore-msg').textContent =
        'That file does not hold any diagrams. Choose a .json file from Diagram Studio.';
      return;
    }
    // nothing here is overwritten: a diagram that already exists is added as a second copy
    const ids = new Set(store.items.map((i) => i.id));
    let added = 0;
    for (const i of items) {
      const same = store.items.find((o) => o.id === i.id);
      if (same && JSON.stringify(same.d) === JSON.stringify(i.d)) continue;
      store.items.push(ids.has(i.id) ? { ...i, id: uid() } : i);
      added++;
    }
    save();
    startPage();
    $('restore-msg').textContent = added
      ? `${added} ${added === 1 ? 'diagram' : 'diagrams'} opened. Find ${added === 1 ? 'it' : 'them'} under Your diagrams.`
      : 'Everything in that file is already here.';
  });

  /* ---------- toolbar and keys ---------- */
  $('undo').addEventListener('click', () => step(past, future, 'Undone'));
  $('redo').addEventListener('click', () => step(future, past, 'Redone'));
  $('zoom-in').addEventListener('click', () => setZoom(zoom * 1.25));
  $('zoom-out').addEventListener('click', () => setZoom(zoom / 1.25));
  $('zoom-fit').addEventListener('click', () => {
    const [, , w, h] = view.view;
    setZoom(Math.min((canvas.clientWidth - 4) / w, (canvas.clientHeight - 4) / h, 1.15));
  });
  addEventListener('keydown', (e) => {
    if ($('v-edit').hidden || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k !== 'z' && k !== 'y') return;
    e.preventDefault();
    if (k === 'y' || e.shiftKey) step(future, past, 'Redone');
    else step(past, future, 'Undone');
  });
  let sized;
  addEventListener('resize', () => {
    clearTimeout(sized);
    sized = setTimeout(() => d && !$('v-edit').hidden && auto && draw(), 120);
  });

  /* ---------- pages ---------- */
  function nav(v) {
    $('n-edit-item').hidden = !d;
    for (const n of ['start', 'edit'])
      n === v
        ? $('n-' + n).setAttribute('aria-current', 'page')
        : $('n-' + n).removeAttribute('aria-current');
  }
  let first = true;
  function route(focus = pending) {
    pending = '';
    if (location.hash === '#main') return;
    if (!d && item()) d = item().d;
    const v = location.hash === '#edit' && d ? 'edit' : 'start';
    $('v-start').hidden = v !== 'start';
    $('v-edit').hidden = v !== 'edit';
    document.body.classList.toggle('editing', v === 'edit');
    nav(v);
    if (v === 'edit') {
      draw();
      panel();
      buttons();
    } else startPage();
    document.title =
      v === 'edit' ? `${d.title.trim() || 'Untitled diagram'} | Public Health Diagram Studio` : TITLE;
    if (!first || focus) {
      scrollTo(0, 0);
      $(focus || 'h-' + v)?.focus();
    }
    first = false;
  }
  $('skip').addEventListener('click', (e) => {
    e.preventDefault();
    $('main').focus();
  });
  addEventListener('hashchange', () => route());
  const use = new URLSearchParams(location.search).get('use');
  const wanted = TEMPLATES.find((t) => t.slug === use);
  if (use) history.replaceState(null, '', location.pathname + (wanted ? '#edit' : ''));
  if (wanted) {
    create(wanted.diagram);
    pending = 'h-edit';
  }
  // text is measured once the typeface is ready, and the drawing does not depend on it
  route();
}
