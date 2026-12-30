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
    const sp = m.spends, ex = m.expenses, xt = m.extra, al = m.alloc, free = x => !ids.includes(x.id);
    m.spends = sp.filter(free); m.expenses = ex.filter(free); m.alloc = al.filter(free);
    if (xt) m.extra = Object.assign({}, xt, { items: xt.items.filter(free) });
    let out;
    try { out = build(keep, key, file); } finally { m.spends = sp; m.expenses = ex; m.alloc = al; m.extra = xt; }
    out.rows = rows; out.handled = rows.length - keep.length;
    const ins = (m.audIns || []).slice(); // Bizum ya restados
    out.inNew = out.inNew.filter(r => { const i = ins.indexOf(rowKey(r)); if (i < 0) return true; ins.splice(i, 1); return false; });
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
  // 30-12-2026: cada parte se une a CUALQUIER cosa apuntada (semanas, fijos, variables, paga extra, reparto)
  // y los Bizum que le devolvieron se restan: usted paga el total menos los Bizum.
  const back = x => r2(sum(x.back || [], b => b.amount));
  const gross = x => r2(x.amount + back(x));
  const txt = n => amtText(n);
  const near = (a, b) => Math.abs(a - b) <= 0.05;
  const extraKey = () => {
    const ms = fin().months, prev = addMonths(aud.key + '-01', -1).slice(0, 7);
    return ms[aud.key].extra ? aud.key : ms[prev] && ms[prev].extra ? prev : null;
  };
  const dia = d => fmtShort(d);
  const tramo = (a, b) => a.slice(0, 7) === b.slice(0, 7) ? Number(a.slice(8)) + '–' + dia(b) : dia(a) + ' – ' + dia(b);
  // Todo lo apuntado, ordenado en grupos. Con «casa» o «lo debía» solo valen los gastos semanales.
  function catalog(kind) {
    const m = fin().months[aud.key], ids = m.audIds || [], out = [];
    const taken = new Map(aud.matched.filter(x => !menu || x !== menu.match).concat(aud.doubts.filter(x => x.ok && x.seen)).map(x => [x.i.ref, x.o.desc || money(x.o.abs)]));
    const add = (pre, ref, name, sub, group) => {
      if (!(ref.amount > 0 || back(ref) > 0)) return;
      const t = taken.get(ref);
      out.push({ v: pre + ':' + ref.id, pre, ref, name, group, sub: [sub, t ? 'ya cuadra con «' + t + '»' : ids.includes(ref.id) ? 'ya unido en otra revisión' : ''].filter(Boolean).join(' · ') });
    };
    m.weeks.forEach((start, i) => m.spends.filter(s => s.week === i).sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).forEach(s =>
      add('s', s, s.note && !/^[\d\s.,+*\/()\-]*$/.test(s.note) ? s.note : s.cat || 'Gasto', [s.date ? dia(s.date) : '', s.cat].filter(Boolean).join(' · '), 'w' + i)));
    if (kind === 'casa' || kind === 'debia') return out;
    m.expenses.forEach(e => add('e', e, e.name, e.group || '', e.kind === 'fijo' ? 'fijo' : 'libre'));
    const xk = extraKey();
    if (xk) fin().months[xk].extra.items.forEach(i => add('x', i, i.name, destOf(i) || '', 'extra'));
    m.alloc.forEach(a => add('a', a, a.name, '', 'alloc'));
    return out;
  }
  const chosen = p => p.u ? catalog(p.kind).find(k => k.v === p.u) : null;

  // Ingresos del extracto que pueden ser Bizum: aún sin usar, y cerca de la fecha del gasto.
  function incoming(i) {
    const m = fin().months[aud.key], seen = (m.audIns || []).slice(), pays = new Set(aud.inOk.map(x => x.r));
    const other = new Set([].concat(...menu.parts.filter((p, n) => n !== i).map(p => p.ins)));
    const free = aud.rows.map((r, n) => ({ r, n })).filter(x => {
      if (!(x.r.amount > 0) || pays.has(x.r) || other.has(x.n)) return false;
      const j = seen.indexOf(rowKey(x.r)); if (j >= 0) { seen.splice(j, 1); return false; }
      return Math.abs(diffDays(x.r.date, menu.o.date)) <= 45;
    });
    const rank = x => (/bizum/i.test(x.r.desc || '') ? 0 : 1000) + Math.abs(diffDays(x.r.date, menu.o.date));
    return free.sort((a, b) => rank(a) - rank(b));
  }
  const whoOf = desc => { const s = String(desc || ''); const m = s.match(/bizum(?:\s+(?:recibido|a su favor))?(?:\s+de)?\s+(.+)/i); return (m ? m[1] : '').replace(/\s*(concepto|ref).*$/i, '').trim().slice(0, 30); };

  // Las cuentas de una parte: total pagado, Bizum que se restan y lo que queda apuntado.
  function sums(p) {
    const total = r2(evalAmt(p.a) || 0), found = chosen(p), old = found ? (found.ref.back || []) : [];
    const picked = p.ins.map(n => aud.rows[n]).map(r => ({ amount: r2(r.amount), who: whoOf(r.desc), date: r.date }));
    const hand = evalAmt(p.hand); if (hand > 0) picked.push({ amount: r2(hand), who: '', date: menu.o.date });
    // Un Bizum que ya se restó a mano no se resta otra vez
    const rest = old.map(b => b.amount);
    const fresh = picked.filter(x => { const j = rest.findIndex(v => near(v, x.amount)); if (j < 0) return true; rest.splice(j, 1); return false; });
    const add = r2(sum(fresh, x => x.amount)), was = r2(sum(old, b => b.amount)), net = r2(total - was - add);
    let now = null;
    if (found && picked.length) {
      const v = found.ref.amount;
      now = near(v + was, total) || near(v, total) || near(v, net) ? net : r2(v - add);
    }
    return { total, found, fresh, picked, add, was, net, now };
  }
  const effect = p => {
    if (p.u === null) return 'Elija a qué gasto corresponde.';
    if (p.kind === 'casa') return 'Sale de los ' + money(casaBudget(fin().months[aud.key])) + ' de ayuda. No se suma como gasto aparte.';
    if (p.kind === 'debia') return 'No cuenta como gasto suyo' + (p.u ? ': se resta de lo que tenía apuntado.' : '.');
    const s = sums(p), pend = p.kind === 'deben' ? ' Queda pendiente hasta que le llegue el Bizum.' : '';
    const calc = s.picked.length ? 'Usted paga ' + money(s.total) + ' − ' + money(r2(s.was + s.add)) + ' de Bizum = <b>' + money(s.net) + '</b>. ' : '';
    if (s.net < 0 || (s.now !== null && s.now < 0)) return 'Los Bizum suman más que el gasto. Quite alguno.';
    if (!s.found) return calc + 'Se apunta como gasto nuevo' + (s.picked.length ? ' de ' + money(s.net) : '') + '.' + pend;
    const name = '«' + esc(s.found.name) + '»', v = s.found.ref.amount;
    if (s.now !== null && !near(s.now, v)) return calc + name + ' pasa de ' + money(v) + ' a ' + money(s.now) + '.' + pend;
    return calc + 'Se une a ' + name + '. No se suma otra vez.' + (!near(v, s.total) && !near(v, s.net) ? ' En Alfred sigue en ' + money(v) + '.' : '') + pend;
  };
  const left = () => r2(menu.o.abs - sum(menu.parts, p => evalAmt(p.a) || 0));

  /* ---------- El selector ---------- */
  const fold = (id, title, count, body, cls) => '<details class="bk-g ' + (cls || '') + '" data-bkg="' + id + '"' + (menu.open.has(id) ? ' open' : '') + '><summary><span>' + title + '</span><small>' + count + '</small></summary><div class="bk-in">' + body + '</div></details>';
  function option(i, k, used) {
    const p = menu.parts[i], on = p.u === k.v;
    return '<button type="button" class="bk-opt' + (on ? ' on' : '') + '"' + (used.has(k.v) ? ' disabled' : '') + ' data-act="bkPick" data-i="' + i + '" data-v="' + k.v + '"><span>' + esc(k.name) + (k.sub ? '<small>' + esc(k.sub) + '</small>' : '') + '</span><b>' + money(k.ref.amount) + '</b></button>';
  }
  function picker(p, i) {
    const all = catalog(p.kind), m = fin().months[aud.key], amt = evalAmt(p.a) || 0;
    const used = new Set(menu.parts.filter((x, n) => n !== i && x.u).map(x => x.u));
    const cur = chosen(p);
    let h = '<label class="note">¿A qué gasto corresponde?</label><button type="button" class="bk-pick' + (p.u === null ? ' falta' : '') + '" data-act="bkOpen" data-i="' + i + '" aria-expanded="' + !!p.open + '"><span>' +
      (p.u === null ? 'Tocar para elegir' : cur ? esc(cur.name) + '<small>' + money(cur.ref.amount) + '</small>' : 'Es un gasto nuevo') + '</span><i>' + (p.open ? '▴' : '▾') + '</i></button>';
    if (!p.open) return h;
    const list = l => l.map(k => option(i, k, used)).join('');
    const count = l => l.length + ' · ' + money(sum(l, k => k.ref.amount));
    const entra = !menu.vista.has(p); menu.vista.add(p); // la animación solo al abrir, no en cada repintado
    h += '<div class="bk-list' + (entra ? ' entra' : '') + '"><button type="button" class="bk-opt new' + (p.u === '' ? ' on' : '') + '" data-act="bkPick" data-i="' + i + '" data-v=""><span>＋ Es un gasto nuevo<small>No lo tenía apuntado</small></span></button>';
    const close = all.map(k => {
      const d = Math.min(Math.abs(k.ref.amount - amt), Math.abs(gross(k.ref) - amt)), name = audOverlap(menu.o.desc, k.name);
      return d <= Math.max(1.5, amt * 0.03) || name ? { k, score: d - (name ? 1000 : 0) } : null;
    }).filter(Boolean).sort((a, b) => a.score - b.score).slice(0, 4).map(x => x.k);
    if (close.length) h += '<div class="bk-h">Se parecen</div>' + list(close);
    const weeks = m.weeks.map((start, w) => {
      const l = all.filter(k => k.group === 'w' + w);
      return fold(i + 'w' + w, 'Semana ' + (w + 1) + ' · ' + tramo(start, addDays(start, 6)), count(l), l.length ? list(l) : '<p class="note">Nada apuntado.</p>', 'sub');
    }).join('');
    h += fold(i + 'sem', 'Gastos semanales', count(all.filter(k => k.pre === 's')), weeks);
    if (p.kind === 'casa' || p.kind === 'debia') return h + '</div>';
    const sec = (g, title) => { const l = all.filter(k => k.group === g); return l.length ? '<div class="bk-h">' + title + '</div>' + list(l) : ''; };
    const fv = all.filter(k => k.pre === 'e'), ex = all.filter(k => k.pre === 'x'), al = all.filter(k => k.pre === 'a'), xk = extraKey();
    h += fold(i + 'fv', 'Gastos fijos y variables', count(fv), sec('fijo', 'Fijos') + sec('libre', 'Variables y libres') || '<p class="note">Nada apuntado.</p>');
    h += fold(i + 'ex', 'Paga extra' + (xk && xk !== aud.key ? ' de ' + monthLabel(xk).toLowerCase() : ''), count(ex), ex.length ? list(ex) : '<p class="note">Este mes no hay paga extra.</p>');
    if (al.length) h += fold(i + 'al', 'Reparto del sueldo', count(al), list(al));
    return h + '</div>';
  }
  function bizums(p, i) {
    const found = chosen(p), old = found ? (found.ref.back || []) : [], rows = incoming(i), s = sums(p), n = s.picked.length + old.length;
    const inside = (old.length ? '<p class="note">Ya restados antes: ' + esc(backText(found.ref)) + '.</p>' : '') +
      (rows.length ? '<div class="bk-ins">' + rows.map(x => {
        const on = p.ins.includes(x.n), dup = old.some(b => near(b.amount, x.r.amount));
        return '<button type="button" class="bk-opt' + (on ? ' on' : '') + '" data-act="bkIn" data-i="' + i + '" data-v="' + x.n + '"><i class="bk-tick">' + (on ? '✓' : '') + '</i><span>' + esc(x.r.desc || 'Ingreso') + '<small>' + dia(x.r.date) + (dup ? ' · parece ya restado' : '') + '</small></span><b>+' + money(x.r.amount) + '</b></button>';
      }).join('') + '</div>' : '<p class="note">En este extracto no hay ingresos sin usar.</p>') +
      '<input class="input" data-bk="hand" data-i="' + i + '" inputmode="decimal" autocomplete="off" placeholder="Otro que no sale aquí (total)" value="' + esc(p.hand) + '" aria-label="Otro Bizum">';
    return fold(i + 'bz', 'Me devolvieron parte (Bizum)', n ? money(r2(s.was + s.add)) : 'ninguno', inside, 'bk-bz');
  }
  function drawMenu() {
    box('<h2>Asócielo usted</h2>' + bankRow(menu.o) + '<div class="bk-split">' + menu.parts.map(() => '<i></i>').join('') + '<i class="rest"></i></div>' +
      menu.parts.map((p, i) => '<div class="bk-part" style="--c:' + KINDS[p.kind][1] + '"><div class="bk-top"><input class="input" inputmode="decimal" data-bk="a" data-i="' + i + '" value="' + esc(p.a) + '" aria-label="Importe"><span>€</span>' + (menu.parts.length > 1 ? '<button type="button" class="bk-chip" data-act="bkDel" data-i="' + i + '">×</button>' : '') + '</div>' +
        '<div class="bk-chips">' + Object.entries(KINDS).map(([k, x]) => '<button type="button" class="bk-chip' + (p.kind === k ? ' on' : '') + '" style="--c:' + x[1] + '" data-act="bkKind" data-i="' + i + '" data-v="' + k + '">' + x[0] + '</button>').join('') + '</div>' +
        (p.kind === 'debia' || p.kind === 'deben' ? '<input class="input" data-bk="who" data-i="' + i + '" placeholder="¿A quién?" value="' + esc(p.who) + '">' : '') +
        picker(p, i) +
        (p.u === '' && (p.kind === 'mio' || p.kind === 'deben') ? '<select class="input" data-bk="cat" data-i="' + i + '" aria-label="En qué fue"><option value="">¿En qué?</option>' + fin().cats.map(c => '<option' + (c === p.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' : '') +
        (p.u !== null && (p.kind === 'mio' || p.kind === 'deben') && (!chosen(p) || chosen(p).pre !== 'a') ? bizums(p, i) : '') +
        '<p class="note bk-eff" data-eff="' + i + '">' + effect(p) + '</p></div>').join('') +
      '<p class="note" id="bkLeft"></p><button type="button" class="btn small ghost" data-act="bkAdd">+ Partir en más</button><div class="wiz-btns">' + btn('bkSave', '', 'Guardar') + btn('bkBack', '', 'Volver', 'ghost') + '</div>');
    total();
  }
  function total() {
    const bar = $('.bk-split'), l = left();
    menu.parts.forEach((p, i) => { bar.children[i].style.setProperty('--c', KINDS[p.kind][1]); bar.children[i].style.flex = Math.max(0, evalAmt(p.a) || 0); });
    bar.lastChild.style.flex = Math.max(0, l);
    $('#bkLeft').innerHTML = l === 0 ? '' : l > 0 ? 'Quedan ' + money(l) + ' por repartir' : '<span class="neg">Se pasa en ' + money(-l) + '</span>';
    $$('[data-eff]').forEach(el => { el.innerHTML = effect(menu.parts[el.dataset.eff]); });
  }
  function apply() {
    const m = fin().months[aud.key], o = menu.o;
    if (left() !== 0) return 'El reparto debe sumar ' + money(o.abs) + '.';
    const plan = [];
    for (const p of menu.parts) {
      if (!(evalAmt(p.a) > 0)) return 'Cada parte necesita un importe.';
      if (p.u === null) return 'Elija a qué gasto corresponde.';
      if (p.u === '' && (p.kind === 'mio' || p.kind === 'deben') && !p.cat) return 'Elija en qué fue.';
      const mine = p.kind === 'mio' || p.kind === 'deben';
      const s = sums(mine ? p : Object.assign({}, p, { ins: [], hand: '' }));
      if (p.u && !s.found) return 'Ese gasto ya no está.';
      if (s.net < 0 || (s.now !== null && s.now < 0)) return 'Los Bizum suman más que el gasto.';
      plan.push({ p, s, mine });
    }
    const ids = (m.audIds = m.audIds || []), linked = [];
    // Deja el importe con la cuenta a la vista («91,39-30-30») y la lista de Bizum
    const setBack = (x, amount, s) => {
      if (!near(x.amount, amount)) {
        if (near(amount, x.amount - s.add)) s.fresh.forEach(b => lessAmount(x, b.amount));
        else setAmount(x, [txt(s.total)].concat((x.back || []).concat(s.fresh).map(b => txt(b.amount))).join('-'));
      }
      s.fresh.forEach(b => (x.back = x.back || []).push({ id: uid(), who: b.who, amount: b.amount, date: b.date }));
    };
    for (const { p, s, mine } of plan) {
      const amount = s.total, found = s.found, who = p.who.trim();
      if (found) linked.push(found);
      if (!mine) {
        // No es gasto: si estaba apuntado como gasto, se le quita esa parte
        if (found && found.pre === 's') {
          const x = found.ref;
          if (amount >= x.amount - 0.004) m.spends = m.spends.filter(y => y !== x); else lessAmount(x, amount);
        }
        const list = p.kind === 'casa' ? (m.casa = m.casa || []) : (m.debia = m.debia || []);
        list.push({ id: uid(), date: o.date, amount, desc: o.desc || '', who });
      } else if (found) {
        if (s.now !== null) setBack(found.ref, s.now, s);
        if (p.kind === 'deben') found.ref.note = ((found.ref.note || '') + ' · me lo devuelve ' + who).trim();
      } else {
        const w = findWeek(o.date), month = w ? fin().months[w.key] : m;
        const x = { id: uid(), week: w ? w.i : 0, cat: p.cat, note: (p.kind === 'deben' ? 'Me lo devuelve ' + who + ' · ' : '') + (o.desc || ''), date: o.date };
        setAmount(x, [txt(amount)].concat(s.fresh.map(b => txt(b.amount))).join('-'));
        if (s.fresh.length) x.back = s.fresh.map(b => ({ id: uid(), who: b.who, amount: b.amount, date: b.date }));
        month.spends.push(x); ids.push(x.id);
      }
    }
    linked.forEach(k => ids.push(k.ref.id));
    (m.audRows = m.audRows || []).push(rowKey({ date: o.date, amount: o.abs, desc: o.desc }));
    // Los ingresos usados como Bizum no se vuelven a ofrecer
    const bz = new Set([].concat(...plan.filter(x => x.mine).map(x => x.p.ins)).map(n => aud.rows[n]));
    bz.forEach(r => (m.audIns = m.audIns || []).push(rowKey(r)));
    aud.inNew = aud.inNew.filter(r => !bz.has(r));
    // Se quita de lo pendiente de esta revisión
    const used = linked.map(k => k.ref);
    aud.doubts = aud.doubts.filter(x => x !== menu.doubt);
    if (menu.doubt && !used.includes(menu.doubt.i.ref)) aud.only.push(menu.doubt.i);
    aud.missing = aud.missing.filter(x => x !== o);
    if (menu.match) { aud.matched = aud.matched.filter(x => x !== menu.match); if (!used.includes(menu.match.i.ref)) aud.only.push(menu.match.i); }
    // Si tomó algo que cuadraba con otro movimiento, ese movimiento vuelve a quedar suelto
    aud.matched.filter(x => used.includes(x.i.ref)).forEach(x => aud.missing.push(x.o));
    aud.matched = aud.matched.filter(x => !used.includes(x.i.ref));
    aud.only = aud.only.filter(i => !used.includes(i.ref));
    aud.doubts.forEach(x => { if (used.includes(x.i.ref)) aud.missing.push(x.o); });
    aud.doubts = aud.doubts.filter(x => !used.includes(x.i.ref));
    aud.solved = (aud.solved || 0) + 1; aud.gone = (aud.gone || 0) + 1;
    return '';
  }
  const PRE = { gasto: 's', lista: 'e', extra: 'x', reparto: 'a' };
  const part = o => ({ a: txt(o.abs), kind: 'mio', who: '', u: null, cat: '', open: true, ins: [], hand: '' });
  // Abre de entrada la semana del movimiento
  const openAt = o => { const w = findWeek(o.date); return new Set(w && w.key === aud.key ? ['0sem', '0w' + w.i] : ['0sem']); };
  Object.assign(ACTIONS, {
    bkMatched(el) {
      const x = aud.matched[el.dataset.i]; if (!x) return;
      menu = { vista: new Set(), o: x.o, match: x, doubt: null, open: openAt(x.o), parts: [Object.assign(part(x.o), { u: PRE[x.i.src] + ':' + x.i.ref.id, open: false })] };
      aud.intro = false; audWizShow();
    },
    bkMenu() {
      const cur = audQueue()[0]; if (!cur) return;
      const o = cur.t === 'doubt' ? cur.x.o : cur.o;
      menu = { vista: new Set(), o, doubt: cur.t === 'doubt' ? cur.x : null, open: openAt(o), parts: [part(o)] };
      audWizShow();
    },
    bkOpen(el) { const p = menu.parts[el.dataset.i]; p.open = !p.open; menu.vista.delete(p); drawMenu(); },
    bkPick(el) { const p = menu.parts[el.dataset.i]; p.u = el.dataset.v; p.open = false; drawMenu(); },
    bkIn(el) { const p = menu.parts[el.dataset.i], n = Number(el.dataset.v), j = p.ins.indexOf(n); if (j < 0) p.ins.push(n); else p.ins.splice(j, 1); drawMenu(); },
    bkKind(el) { const p = menu.parts[el.dataset.i]; p.kind = el.dataset.v; p.u = null; p.open = true; p.ins = []; p.hand = ''; drawMenu(); },
    bkAdd() { menu.parts.push(Object.assign(part(menu.o), { a: txt(Math.max(0, left())) })); drawMenu(); },
    bkDel(el) { menu.parts.splice(Number(el.dataset.i), 1); menu.open = new Set(); drawMenu(); },
    bkBack() { menu = null; audWizShow(); },
    bkSave() {
      const err = apply(); if (err) { toast(err); return; }
      menu = null; save(); render(); audWizShow();
    }
  });
  document.addEventListener('toggle', e => {
    const id = e.target.dataset && e.target.dataset.bkg; if (!menu || !id) return;
    if (e.target.open) menu.open.add(id); else menu.open.delete(id);
  }, true);
  document.addEventListener('input', e => {
    const el = e.target; if (!menu || !el.dataset || !el.dataset.bk) return;
    menu.parts[el.dataset.i][el.dataset.bk] = el.value;
    if (el.dataset.bk === 'a' || el.dataset.bk === 'hand') total();
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!menu || !el.dataset || !el.dataset.bk) return;
    menu.parts[el.dataset.i][el.dataset.bk] = el.value;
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
