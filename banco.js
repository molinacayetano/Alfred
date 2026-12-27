'use strict';
/* 27-12-2026: revisión del banco con pregunta de Sí o No y reparto de un gasto en partes.
   Cada parte se une a algo ya apuntado (no se suma otra vez) o se apunta como nueva. */
(function () {
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const KINDS = { mio: ['Gasto mío', 'var(--accent)'], casa: ['Ayuda a casa', 'var(--teal)'], debia: ['Lo debía', 'var(--violet)'], deben: ['Me lo devuelven', 'var(--warn)'] };
  const rowKey = r => r.date + '|' + r2(Math.abs(r.amount)) + '|' + (r.desc || '');
  let menu = null; // reparto en curso

  /* Lo ya repartido no se vuelve a preguntar aunque suba el mismo extracto */
  const build = audBuild;
  audBuild = function (rows, key, file) {
    const m = fin().months[key], seen = (m.audRows || []).slice(), ids = m.audIds || [];
    const keep = rows.filter(r => { const i = seen.indexOf(rowKey(r)); if (i < 0 || r.amount > 0) return true; seen.splice(i, 1); return false; });
    const sp = m.spends, ex = m.expenses;
    m.spends = sp.filter(s => !ids.includes(s.id)); m.expenses = ex.filter(e => !ids.includes(e.id));
    let out;
    try { out = build(keep, key, file); } finally { m.spends = sp; m.expenses = ex; }
    out.rows = rows; out.handled = rows.length - keep.length;
    return out;
  };

  const casaBudget = m => sum(m.alloc.filter(a => /ayuda a casa/i.test(a.name)), a => a.amount);
  const casaSpent = m => sum(m.casa || [], c => c.amount);

  function ring() {
    const solved = aud.matched.length + aud.doubts.filter(x => x.ok && x.seen).length + (aud.handled || 0) + (aud.solved || 0);
    const total = aud.matched.length + aud.doubts.length + aud.missing.length + (aud.handled || 0) + (aud.gone || 0);
    const L = 2 * Math.PI * 52, p = total ? Math.min(1, solved / total) : 1, c = p === 1 ? 'var(--ok)' : 'var(--accent)';
    const html = '<div class="bk-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="bg"/><circle class="v" cx="60" cy="60" r="52" style="stroke:' + c + ';color:' + c + ';stroke-dasharray:' + (L * (aud.shown || 0)) + ' ' + L + '" data-d="' + (L * p) + ' ' + L + '"/></svg><b>' + solved + '/' + total + '<small>cuadran</small></b></div>';
    aud.shown = p;
    return html;
  }
  const box = body => {
    const m = document.getElementById('modal'), old = !m.classList.contains('hidden') && $('.modal-box.bk', m), y = old ? old.scrollTop : 0;
    m.innerHTML = '<div class="modal-box aud-wiz bk' + (old ? '' : ' fresh') + '">' + body + '</div>'; m.classList.remove('hidden');
    if (menu) m.firstChild.scrollTop = y;
    setTimeout(() => $$('.bk-ring .v', m).forEach(c => { c.style.strokeDasharray = c.dataset.d; }), 60);
  };
  const bankRow = o => '<div class="row"><span class="label">' + esc(o.desc || 'Sin concepto') + '<small class="sub">' + fmtShortY(o.date) + ' · banco</small></span><span class="meta">' + money(o.abs) + '</span></div>';
  const btn = (act, v, label, cls) => '<button type="button" class="btn ' + (cls || '') + '" data-act="' + act + '" data-v="' + v + '">' + label + '</button>';

  /* ---------- Recorrido ---------- */
  const show = audWizShow;
  audWizShow = function () {
    if (menu) return drawMenu();
    const q = audQueue(), cur = q[0];
    if (aud.intro || !cur) {
      show();
      const b = $('#modal .modal-box'); b.classList.add('bk'); b.insertAdjacentHTML('afterbegin', ring());
      const m = fin().months[aud.key];
      if (!cur && !aud.intro && (m.casa || []).length) $('.wiz-btns', b).insertAdjacentHTML('beforebegin', '<div class="row"><span class="label">Puesto para casa en compras</span><span class="meta">' + money(casaSpent(m)) + '</span></div><div class="row"><span class="label"><b>Bizum que falta a casa</b></span><span class="meta pos"><b>' + money(Math.max(0, r2(casaBudget(m) - casaSpent(m)))) + '</b></span></div>');
      if (aud.matched.length) $('.wiz-btns', b).insertAdjacentHTML('beforebegin', '<details class="grupo"><summary><span>Cuadran solos <small>' + aud.matched.length + ' ›</small></span><span class="meta">' + money(sum(aud.matched, x => x.o.abs)) + '</span></summary>' +
        aud.matched.map((x, i) => '<div class="row"><span class="label">' + esc(x.o.desc || 'Sin concepto') + '<small class="sub">' + esc(x.i.name) + '</small></span><span class="meta">' + money(x.o.abs) + '</span><button type="button" class="bk-chip" data-act="bkMatched" data-i="' + i + '">Repartir</button></div>').join('') + '</details>');
      setTimeout(() => $$('.bk-ring .v', b).forEach(c => { c.style.strokeDasharray = c.dataset.d; }), 60);
      return;
    }
    const head = ring() + '<small class="wiz-step">Quedan ' + q.length + '</small>';
    if (cur.t === 'doubt') box(head + '<h2>¿Es «' + esc(cur.x.i.name) + '»?</h2>' + bankRow(cur.x.o) + '<div class="row"><span class="label">' + esc(cur.x.i.name) + '<small class="sub">ya apuntado en Alfred</small></span><span class="meta">' + money(cur.x.i.amount) + '</span></div><div class="wiz-btns">' + btn('audWizDo', 'si', 'Sí') + btn('bkMenu', '', 'No', 'ghost') + '</div>');
    else if (cur.t === 'missing') box(head + '<h2>No lo encuentro en Alfred</h2>' + bankRow(cur.o) + '<div class="wiz-btns">' + btn('bkMenu', '', 'Asociarlo') + btn('audWizDo', 'ignorar', 'Dejarlo', 'ghost') + '</div>');
    else box(head + '<h2>No sale en el banco</h2><div class="row"><span class="label">' + esc(cur.i.name) + '<small class="sub">' + audName(cur.i) + '</small></span><span class="meta">' + money(cur.i.amount) + '</span></div><div class="wiz-btns">' + btn('audWizDo', 'otra', 'Fue en efectivo u otra cuenta') + btn('audWizDo', 'mirar', 'Lo miraré yo', 'ghost') + '</div>');
  };

  /* ---------- Reparto ---------- */
  // Lo apuntado en el mes que se puede unir a una parte
  function known(kind) {
    const m = fin().months[aud.key], ids = m.audIds || [];
    const used = aud.matched.filter(x => !menu || x !== menu.match).concat(aud.doubts.filter(x => x.ok && x.seen)).map(x => x.i.ref);
    const free = x => !ids.includes(x.id) && !used.includes(x) && x.amount > 0;
    const out = m.spends.filter(free).map(s => ({ v: 's:' + s.id, ref: s, name: s.note || s.cat || 'Gasto' }));
    if (kind === 'mio') m.expenses.filter(free).forEach(e => out.push({ v: 'e:' + e.id, ref: e, name: e.name }));
    return out;
  }
  const effect = p => {
    if (p.kind === 'casa') return 'Sale de los ' + money(casaBudget(fin().months[aud.key])) + ' de ayuda. No se suma como gasto aparte.';
    if (p.kind === 'debia') return 'No cuenta como gasto suyo' + (p.u ? ': se resta de lo que tenía apuntado.' : '.');
    if (p.kind === 'deben') return 'Queda como gasto hasta que le llegue el Bizum.';
    return p.u ? 'Se une a lo ya apuntado. No se suma otra vez.' : 'Se apunta como gasto nuevo.';
  };
  const left = () => r2(menu.o.abs - sum(menu.parts, p => evalAmt(p.a) || 0));
  function drawMenu() {
    box('<h2>Asócielo usted</h2>' + bankRow(menu.o) + '<div class="bk-split">' + menu.parts.map(() => '<i></i>').join('') + '<i class="rest"></i></div>' +
      menu.parts.map((p, i) => '<div class="bk-part" style="--c:' + KINDS[p.kind][1] + '"><div class="bk-top"><input class="input" inputmode="decimal" data-bk="a" data-i="' + i + '" value="' + esc(p.a) + '" aria-label="Importe"><span>€</span>' + (menu.parts.length > 1 ? '<button type="button" class="bk-chip" data-act="bkDel" data-i="' + i + '">×</button>' : '') + '</div>' +
        '<div class="bk-chips">' + Object.entries(KINDS).map(([k, x]) => '<button type="button" class="bk-chip' + (p.kind === k ? ' on' : '') + '" style="--c:' + x[1] + '" data-act="bkKind" data-i="' + i + '" data-v="' + k + '">' + x[0] + '</button>').join('') + '</div>' +
        (p.kind === 'debia' || p.kind === 'deben' ? '<input class="input" data-bk="who" data-i="' + i + '" placeholder="¿A quién?" value="' + esc(p.who) + '">' : '') +
        '<label class="note">¿Ya lo tenía apuntado?</label><select class="input" data-bk="u" data-i="' + i + '"><option value="">No, es nuevo</option>' + known(p.kind).map(k => '<option value="' + k.v + '"' + (p.u === k.v ? ' selected' : '') + '>Sí: ' + esc(k.name) + ' · ' + money(k.ref.amount) + '</option>').join('') + '</select>' +
        (!p.u && (p.kind === 'mio' || p.kind === 'deben') ? '<select class="input" data-bk="cat" data-i="' + i + '"><option value="">¿En qué?</option>' + fin().cats.map(c => '<option' + (c === p.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' : '') +
        '<p class="note bk-eff">' + effect(p) + '</p></div>').join('') +
      '<p class="note" id="bkLeft"></p><button type="button" class="btn small ghost" data-act="bkAdd">+ Partir en más</button><div class="wiz-btns">' + btn('bkSave', '', 'Guardar') + btn('bkBack', '', 'Volver', 'ghost') + '</div>');
    total();
  }
  function total() {
    const bar = $('.bk-split'), l = left();
    menu.parts.forEach((p, i) => { bar.children[i].style.setProperty('--c', KINDS[p.kind][1]); bar.children[i].style.flex = Math.max(0, evalAmt(p.a) || 0); });
    bar.lastChild.style.flex = Math.max(0, l);
    $('#bkLeft').innerHTML = l === 0 ? '' : l > 0 ? 'Quedan ' + money(l) + ' por repartir' : '<span class="neg">Se pasa en ' + money(-l) + '</span>';
  }
  const txt = n => amtText(n);
  function apply() {
    const m = fin().months[aud.key], o = menu.o;
    if (left() !== 0) return 'El reparto debe sumar ' + money(o.abs) + '.';
    for (const p of menu.parts) {
      if (!(evalAmt(p.a) > 0)) return 'Cada parte necesita un importe.';
      if (!p.u && (p.kind === 'mio' || p.kind === 'deben') && !p.cat) return 'Elija en qué fue.';
    }
    const ids = (m.audIds = m.audIds || []), linked = [];
    for (const p of menu.parts) {
      const amount = r2(evalAmt(p.a)), found = p.u && known(p.kind).concat(linked).find(k => k.v === p.u), who = p.who.trim();
      if (found && !linked.some(k => k.v === p.u)) linked.push(found);
      if (p.kind === 'casa' || p.kind === 'debia') {
        // No es gasto: si estaba apuntado como gasto, se le quita esa parte
        if (found && p.u[0] === 's') {
          const s = found.ref;
          if (amount >= s.amount - 0.004) m.spends = m.spends.filter(x => x !== s); else lessAmount(s, amount);
        }
        const list = p.kind === 'casa' ? (m.casa = m.casa || []) : (m.debia = m.debia || []);
        list.push({ id: uid(), date: o.date, amount, desc: o.desc || '', who });
      } else if (found) {
        if (p.kind === 'deben') found.ref.note = ((found.ref.note || '') + ' · me lo devuelve ' + who).trim();
      } else {
        const w = findWeek(o.date), month = w ? fin().months[w.key] : m;
        const s = { id: uid(), week: w ? w.i : 0, cat: p.cat, note: (p.kind === 'deben' ? 'Me lo devuelve ' + who + ' · ' : '') + (o.desc || ''), date: o.date };
        setAmount(s, txt(amount)); month.spends.push(s); ids.push(s.id);
      }
    }
    linked.forEach(k => ids.push(k.ref.id));
    (m.audRows = m.audRows || []).push(rowKey({ date: o.date, amount: o.abs, desc: o.desc }));
    // Se quita de lo pendiente de esta revisión
    const used = linked.map(k => k.ref);
    aud.doubts = aud.doubts.filter(x => x !== menu.doubt);
    if (menu.doubt && !used.includes(menu.doubt.i.ref)) aud.only.push(menu.doubt.i);
    aud.missing = aud.missing.filter(x => x !== o);
    if (menu.match) { aud.matched = aud.matched.filter(x => x !== menu.match); if (!used.includes(menu.match.i.ref)) aud.only.push(menu.match.i); }
    aud.only = aud.only.filter(i => !used.includes(i.ref));
    aud.doubts.forEach(x => { if (used.includes(x.i.ref)) aud.missing.push(x.o); });
    aud.doubts = aud.doubts.filter(x => !used.includes(x.i.ref));
    aud.solved = (aud.solved || 0) + 1; aud.gone = (aud.gone || 0) + 1;
    return '';
  }
  Object.assign(ACTIONS, {
    bkMatched(el) {
      const x = aud.matched[el.dataset.i]; if (!x) return;
      menu = { o: x.o, match: x, doubt: null, parts: [{ a: txt(x.o.abs), kind: 'mio', who: '', u: (x.i.src === 'gasto' ? 's:' : x.i.src === 'lista' ? 'e:' : '') + x.i.ref.id, cat: '' }] };
      aud.intro = false; audWizShow();
    },
    bkMenu() {
      const cur = audQueue()[0]; if (!cur) return;
      const o = cur.t === 'doubt' ? cur.x.o : cur.o;
      menu = { o, doubt: cur.t === 'doubt' ? cur.x : null, parts: [{ a: txt(o.abs), kind: 'mio', who: '', u: '', cat: '' }] };
      audWizShow();
    },
    bkKind(el) { const p = menu.parts[el.dataset.i]; p.kind = el.dataset.v; p.u = ''; drawMenu(); },
    bkAdd() { menu.parts.push({ a: txt(Math.max(0, left())), kind: 'mio', who: '', u: '', cat: '' }); drawMenu(); },
    bkDel(el) { menu.parts.splice(Number(el.dataset.i), 1); drawMenu(); },
    bkBack() { menu = null; audWizShow(); },
    bkSave() {
      const err = apply(); if (err) { toast(err); return; }
      menu = null; save(); render(); audWizShow();
    }
  });
  document.addEventListener('input', e => {
    const el = e.target; if (!menu || !el.dataset || !el.dataset.bk) return;
    menu.parts[el.dataset.i][el.dataset.bk] = el.value;
    if (el.dataset.bk === 'a') total();
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!menu || !el.dataset || !el.dataset.bk) return;
    menu.parts[el.dataset.i][el.dataset.bk] = el.value;
    if (el.dataset.bk === 'u') drawMenu();
  });

  /* Mientras lee el archivo, la barra que escanea */
  const read = audFile;
  audFile = async function (file) {
    menu = null;
    box('<h2>Leyendo el extracto…</h2><div class="bk-scan">' + [80, 60, 90, 70, 50].map(w => '<i style="width:' + w + '%"></i>').join('') + '</div>');
    await new Promise(r => setTimeout(r, 900));
    await read(file);
    if (!aud) document.getElementById('modal').classList.add('hidden');
  };
})();
