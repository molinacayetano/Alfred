'use strict';
/* 30-12-2026 (alfred-86): el repaso del banco se resuelve solo.
   Antes de preguntar, Alfred quita lo que se explica por sí mismo: devoluciones, traspasos propios,
   regalos entre varios, su parte de lo compartido y los cafés sueltos de la semana.
   También puede traer un repaso ya resuelto (archivo .json hecho por Claude). */
let audSol = null; // { key, sol: [{ r: [n], t, a: [enlaces], duda }], parts: { apartado: [[nombre, su parte, precio]] } }

const repGross = x => r2((x.amount || 0) + sum(x.back || [], b => b.amount));
// El grupo más pequeño que suma «target». Devuelve null si no hay, o si hay dos formas distintas.
function repSubset(list, target, tol, max, first, unique) {
  for (let size = 1; size <= Math.min(max, list.length); size++) {
    const hits = [], sig = new Set();
    const go = (from, pick, acc) => {
      if (hits.length > 1) return;
      if (pick.length === size) { if (Math.abs(acc - target) <= tol) { const s = pick.map(x => (unique ? list.indexOf(x) : x.amt)).sort().join(); if (!sig.has(s)) { sig.add(s); hits.push(pick.slice()); } } return; }
      for (let i = from; i < list.length; i++) { if (acc + list[i].amt > target + tol) continue; pick.push(list[i]); go(i + 1, pick, r2(acc + list[i].amt)); pick.pop(); }
    };
    go(0, [], 0);
    if (hits.length === 1 || (first && hits.length)) return hits[0];
    if (hits.length) return null;
  }
  return null;
}
/* Los importes sueltos de un gasto: los cachos escritos a mano o, si no hay, los sumandos de su suma («35,95+12-6»).
   Cada uno: [nombre, lo suyo, precio entero, Bizum restados]. El nombre sale de lo que puso al sumar. */
function repPieces(it) {
  if (it.parts && it.parts.length) return it.parts;
  const de = (it.de || []).slice(), out = [];
  const f = it.formula ? String(it.formula).replace(/\s/g, '') : '';
  if (f && !/[()]/.test(f)) {
    (f.replace(/^=/, '').match(/[+-]?[^+-]+/g) || []).forEach(t => {
      const v = r2(evalAmt(t.replace(/^\+/, ''))), last = out[out.length - 1]; if (isNaN(v)) return;
      const j = de.findIndex(d => Math.abs(d.a - v) < 0.006), n = j < 0 ? '' : de.splice(j, 1)[0].n;
      if (v < 0) { if (last) { last[1] = r2(last[1] + v); last[3] = (last[3] || []).concat(-v); } return; }
      const div = t.match(/^\+?([\d.,]+)\/\d+$/), full = div ? parseNum(div[1]) : v;
      if (v > 0) out.push([n, v, full]);
    });
  } else if (de.length && Math.abs(sum(de, d => d.a) - it.amount) < 0.011) de.filter(d => d.a > 0).forEach(d => out.push([d.n, d.a]));
  return out.length > 1 || (out.length && out[0][3]) ? out : [];
}
const repShop = r => plain(r.desc).replace(/^(compra bizum|compra internet en|compra|pago movil en|bizum a favor de|bizum de)\s+/, '').split(/[\s,*.]+/).filter(w => !/\d/.test(w)).slice(0, 2).join(' ');

/* Gastos compartidos fijos. fin().comp = [{ item: 'Claude', bank: 'claude', n: 3, who: [['Nombre', 1]] }]
   El precio sale del banco cada mes; cada persona paga las partes que tenga. */
function repShared(rows, key) {
  const m = fin().months[key], per = audPeriod(key), inside = r => r.date >= per.from && r.date <= per.to, out = { groups: [], fixes: [] };
  const list = (fin().comp || []).map(c => {
    const e = m.expenses.find(x => plain(x.name).trim() === plain(c.item).trim()), w = plain(c.item).split(/[^a-z0-9]+/).filter(x => x.length >= 5);
    const all = rows.filter(r => inside(r) && r.amount < 0 && plain(r.desc).split(/[^a-z0-9]+/).some(t => w.some(x => t.startsWith(x))));
    const cost = -sum(all.filter(r => plain(r.desc).includes(plain(c.bank))), r => r.amount);
    return { c, e, all, each: r2(cost / c.n), back: [] };
  }).filter(x => x.e && x.each > 0);
  const people = [...new Set([].concat(...list.map(x => x.c.who.map(w => w[0]))))], used = [];
  people.forEach(p => {
    const owes = list.map(x => ({ x, v: r2(x.each * (x.c.who.find(w => w[0] === p) || [0, 0])[1]) })).filter(o => o.v > 0), due = r2(sum(owes, o => o.v));
    const b = rows.filter(r => inside(r) && r.amount > 0 && /bizum|transfer/i.test(r.desc) && !used.includes(r) && plain(r.desc).includes(plain(p)) && Math.abs(r.amount - due) <= due * 0.35).sort((a, c) => Math.abs(a.amount - due) - Math.abs(c.amount - due))[0];
    if (!b) { out.groups.push({ who: p, due, row: null }); return; }
    used.push(b); let rest = b.amount;
    owes.forEach((o, i) => { const v = i === owes.length - 1 ? rest : Math.min(rest, o.v); rest = r2(rest - v); if (v > 0) o.x.back.push({ who: p, amount: r2(v), date: b.date }); });
    out.groups.push({ who: p, due, row: b });
  });
  out.list = list;
  list.forEach(x => {
    const gross = r2(-sum(x.all, r => r.amount)), mine = r2(gross - sum(x.back, b => b.amount));
    if (x.back.length && mine >= 0 && Math.abs(mine - x.e.amount) > 0.05) out.fixes.push({ id: 'c' + x.e.id, ref: x.e, name: x.e.name, to: mine, back: x.back, raw: [gross].concat(x.back.map(b => b.amount)).map(v => amtText(v)).join('-'), why: 'El banco cobró ' + money(gross) + ' y le pagaron ' + x.back.map(b => b.who + ' ' + money(b.amount)).join(' y ') + '.' });
  });
  return out;
}
const compText = () => (fin().comp || []).map(c => c.item + ' | ' + c.bank + ' | ' + c.n + ' | ' + c.who.map(w => w[0] + (w[1] > 1 ? ' x' + w[1] : '')).join(', ')).join('\n');
ACTIONS.finComp = () => openModal('Gastos compartidos', '<p class="note">Una línea por gasto: nombre en Alfred | palabra del banco | entre cuántos | quién le paga. «x2» si alguien paga dos partes.</p><textarea class="input" name="comp" rows="6" placeholder="Música | spotify | 3 | Ana, Luis x2">' + esc(compText()) + '</textarea>', fd => {
  const out = [];
  for (const l of String(fd.get('comp')).split('\n').map(x => x.trim()).filter(Boolean)) {
    const [item, bank, n, who] = l.split('|').map(x => x.trim());
    if (!item || !bank || !(Number(n) > 1) || !who) { toast('Revise la línea «' + l.slice(0, 30) + '»'); return false; }
    out.push({ item, bank, n: Number(n), who: who.split(',').map(w => w.trim()).filter(Boolean).map(w => { const x = w.match(/^(.*?)\s+x(\d+)$/i); return x ? [x[1], Number(x[2])] : [w, 1]; }) });
  }
  fin().comp = out; save(); render(); toast('Guardado');
  if (aud) setTimeout(() => ACTIONS.audWiz ? audWizStart() : 0, 50);
});

// Aprende: esta tienda o persona fue este gasto. Si un día es otra cosa, deja de darlo por seguro.
function repLearn(desc, name) {
  const f = fin(), k = merchantKey(desc), n = plain(name || '').trim(); if (!k || !n) return;
  f.aprende = f.aprende || {}; const l = f.aprende[k] = f.aprende[k] || [];
  if (!l.includes(n)) { l.push(n); if (l.length > 3) l.shift(); }
}
/* 30-12-2026: el extracto va de cobro a cobro, y no coincide con las semanas del mes.
   Lo semanal es de su semana. Lo fijo o variable pagado después de cobrar es del sueldo nuevo, aunque la semana sea del mes viejo.
   pay: el cobro de este mes · next: el cobro siguiente · sig: filas que son del mes siguiente */
function repMes(rows, key) {
  const f = fin(), m = f.months[key], per = audPeriod(key), n = f.months[addMonths(key + '-01', 1).slice(0, 7)], sig = new Set();
  const isExtra = r => m.extra && m.extra.income > 0 && Math.abs(r.amount - m.extra.income) <= m.extra.income * 0.01;
  const like = (r, t) => m.salary > 0 && r.amount > 0 && !isExtra(r) && Math.abs(r.amount - m.salary) <= m.salary * t;
  const pay = rows.filter(r => like(r, 0.01) && r.date >= addDays(per.from, -12) && r.date <= addDays(per.from, 12)).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  const who = r => plain(r.desc).replace(/,? ?concepto.*$/, '').trim();
  const next = rows.filter(r => r !== pay && r.date >= addDays(per.to, -10) && (like(r, 0.01) || (pay && like(r, 0.3) && who(r) === who(pay))) && (!pay || diffDays(pay.date, r.date) >= 20)).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  if (next) {
    sig.add(next);
    const later = n ? n.expenses.slice() : [], know = f.aprende || {};
    rows.filter(r => r.amount < 0 && r.date >= next.date && r.date <= per.to).forEach(r => {
      const j = later.findIndex(e => Math.abs(repGross(e) + r.amount) < 0.11 || (audOverlap(r.desc, e.name) && Math.abs(repGross(e) + r.amount) <= Math.max(2.5, e.amount * 0.1)));
      if (j >= 0) { later.splice(j, 1); sig.add(r); return; }
      // Se repite cada mes (préstamo, cuotas, suscripciones): ya salió una vez con el sueldo anterior
      const again = Math.abs(r.amount) > 5 && rows.some(o => o.amount < 0 && diffDays(o.date, r.date) >= 20 && diffDays(o.date, r.date) <= 40 && merchantKey(o.desc) === merchantKey(r.desc) && Math.abs(o.amount - r.amount) <= Math.abs(r.amount) * 0.05);
      // Un traspaso a sus ahorros después de cobrar sale del sueldo nuevo
      const own = /^transferencia/i.test(r.desc) && m.alloc.some(a => !isWeekly(a) && !noTransfer(a) && plain(a.name).split(/[^a-z0-9]+/).some(x => x.length > 3 && plain(r.desc).replace(/\bamz\b/, 'amazon').includes(x))) && !/paga extra/i.test(r.desc);
      if (again || own) { sig.add(r); return; }
      // Sin el mes nuevo apuntado: es de los fijos si se llama igual o si ya aprendió que esa tienda es un fijo
      const k = know[merchantKey(r.desc)] || [], fuel = /gasolin|repsol|cepsa|moeve|ballenoil|petroprix|plenoil|galp|shell|\bbp\b|estacion de servicio/.test(plain(r.desc));
      if (m.expenses.some(e => e.kind === 'fijo' && (audOverlap(r.desc, e.name) || (fuel && /gasolin|combustible|gasoil/.test(plain(e.name))) || (k.length === 1 && plain(e.name).trim() === k[0])))) sig.add(r);
    });
  }
  return { pay, next, sig };
}
// Con los importes sueltos y sin ellos: se queda con el camino que deja menos cosas sin explicar
function repasoSolve(rows, key) {
  const a = repasoTry(rows, key, true), b = repasoTry(rows, key, false);
  return a.left <= b.left ? a : b;
}
function repasoTry(rows, key, loose) {
  const m = fin().months[key], done = new Set(), ids = new Set(m.audIds || []), auto = [];
  const items = [];
  const add = (pre, ref, name, amt, week, kind) => { if (amt > 0 && !ids.has(ref.id)) items.push({ pre, ref, name, amt: r2(amt), week, kind }); };
  m.spends.forEach(s => add('s', s, s.note || s.cat || 'Gasto', repGross(s), s.week));
  m.expenses.forEach(e => add('e', e, e.name, repGross(e), null, e.kind));
  (m.extra ? m.extra.items : []).forEach(i => add('x', i, i.name, repGross(i)));
  m.alloc.filter(a => !isWeekly(a)).forEach(a => add('a', a, a.name, a.amount));
  const free = () => items.filter(i => !ids.has(i.ref.id)), left = f => rows.filter(r => !done.has(r) && f(r));
  const no = (m.audNo || []).slice(), isNo = r => no.includes(r.date + '|' + r2(Math.abs(r.amount)) + '|' + (r.desc || ''));
  const take = (rs, txt, its, duda) => { if (rs.some(isNo)) return; rs.forEach(r => done.add(r)); (its || []).forEach(i => ids.add(i.ref.id)); auto.push({ rows: rs, txt, duda: duda || '', items: (its || []).map(i => i.ref.id) }); };
  const per = audPeriod(key), inside = r => r.date >= per.from && r.date <= per.to;
  // Mismo importe y, si es un gasto de la semana, también su semana
  const same = (i, r, tol) => Math.abs(i.amt + r.amount) < tol && (i.week == null || (r.date >= m.weeks[i.week] && r.date <= addDays(m.weeks[i.week], 9)));

  // 0. Lo que ya viene resuelto
  if (audSol && audSol.key === key) audSol.sol.forEach(s => {
    const rs = [];
    s.r.map(n => audSol.rows[n]).forEach(k => { const r = rows.find(x => !done.has(x) && !rs.includes(x) && x.date === k.date && x.amount === k.amount && x.desc === k.desc); if (r) rs.push(r); });
    if (!rs.length) return;
    const its = [], lost = [];
    (s.a || []).forEach(([where, amt]) => {
      const pool = free().filter(i => !its.includes(i));
      if (typeof where === 'number') { const h = repSubset(pool.filter(i => i.pre === 's' && i.week === where), amt, 0.03, 5, true); if (h) its.push(...h); else lost.push(money(amt) + ' en la semana ' + (where + 1)); return; }
      const h = pool.find(i => plain(i.name).trim() === plain(where).trim() && Math.abs(i.amt - amt) < 0.11) || pool.find(i => plain(i.name).includes(plain(where).trim()));
      if (h) its.push(h); else if (!items.some(i => plain(i.name).includes(plain(where).trim()))) lost.push('«' + where + '»');
    });
    take(rs, s.t, its, s.duda);
    if (lost.length && done.has(rs[0])) auto[auto.length - 1].lost = lost;
  });

  // Cobró antes de la primera semana: lo fijo, lo variable y los traspasos de esos días ya son de este mes
  const pay0 = repMes(rows, key).pay;
  if (pay0 && pay0.date < per.from) left(r => r.amount < 0 && r.date >= pay0.date && r.date < per.from).forEach(o => {
    const n = (fin().aprende || {})[merchantKey(o.desc)] || [];
    const l = free().filter(i => i.pre !== 's' && (Math.abs(i.amt + o.amount) < 0.11 || ((audOverlap(o.desc, i.name) || (n.length === 1 && plain(i.name).trim() === n[0])) && Math.abs(i.amt + o.amount) <= Math.max(2.5, i.amt * 0.1)))).sort((a, b) => Math.abs(a.amt + o.amount) - Math.abs(b.amt + o.amount));
    if (l.length) take([o], l[0].name + ' (ya había cobrado)', [l[0]]);
  });

  // Compartidos de todos los meses
  const sh = repShared(rows, key);
  if (sh.list.length) {
    const rs = [...new Set([].concat(...sh.list.map(x => x.all)).concat(sh.groups.map(g => g.row).filter(Boolean)))].filter(r => !done.has(r));
    const bad = sh.groups.filter(g => !g.row || g.due - g.row.amount > 0.5).map(g => g.who + (g.row ? ' pagó ' + money(g.row.amount) + ' y le tocaban ' + money(g.due) : ' aún no ha pagado sus ' + money(g.due)));
    if (rs.length) take(rs, 'Compartido: ' + sh.list.map(x => x.e.name + ' entre ' + x.c.n).join(' y '), sh.list.map(x => items.find(i => i.ref === x.e)).filter(Boolean), bad.length ? bad.join('. ') + '.' : '');
  }
  // 1. Devoluciones: la compra y su devolución se anulan
  const isBack = r => r.amount > 0 && /devoluci[oó]n compra|reembolso|refund/i.test(r.desc);
  left(isBack).forEach(b => {
    const o = left(r => r.amount < 0 && Math.abs(r.amount + b.amount) < 0.011 && /compra|movil/i.test(r.desc) && r.date <= addDays(b.date, 1)).sort((x, y) => y.date.localeCompare(x.date))[0];
    if (o) take([o, b], 'Comprado y devuelto');
  });
  const backs = left(isBack);
  if (backs.length > 1) left(r => r.amount < 0 && /compra/i.test(r.desc)).forEach(o => {
    const h = repSubset(backs.filter(b => !done.has(b)).map(b => ({ amt: b.amount, b })), -o.amount, 0.011, 3);
    if (h) take([o].concat(h.map(x => x.b)), 'Comprado y devuelto');
  });
  // 2. Traspasos de ida y vuelta
  const moved = r => /^transferencia/i.test(r.desc);
  left(r => r.amount > 0 && moved(r)).forEach(i => {
    const o = left(r => r.amount === -i.amount && moved(r) && Math.abs(diffDays(r.date, i.date)) <= 4)[0];
    if (o) take([o, i], 'Traspaso de ida y vuelta');
  });
  // 3. Una compra entre muchos: varios Bizum casi iguales
  left(r => r.amount < -20).filter(inside).forEach(o => {
    const near = left(r => r.amount > 0 && /bizum/i.test(r.desc) && !isBack(r) && diffDays(o.date, r.date) >= -3 && diffDays(o.date, r.date) <= 12);
    const n = {}; near.forEach(r => { n[r.amount] = (n[r.amount] || 0) + 1; });
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; if (!top || top[1] < 4) return;
    const each = Number(top[0]), grp = near.filter(r => Math.abs(r.amount - each) <= 0.3), got = sum(grp, r => r.amount), k = -o.amount / each;
    if (Math.abs(k - Math.round(k)) > 0.15 || got > -o.amount + 0.5 || got < -o.amount * 0.6) return;
    const mine = free().filter(i => i.pre !== 'a' && Math.abs(i.amt - each) < 0.06).slice(0, 1);
    take([o].concat(grp), 'Compra entre ' + Math.round(k) + ': ' + grp.length + ' Bizum recibidos', mine);
  });
  // Lo que aprendió de otros meses: esta tienda o persona es siempre este gasto
  const know = fin().aprende || {};
  left(r => r.amount < 0 && inside(r)).forEach(o => {
    const n = know[merchantKey(o.desc)]; if (!n || n.length !== 1) return;
    const i = free().filter(x => x.pre !== 'a' && plain(x.name).trim() === n[0] && Math.abs(x.amt + o.amount) <= Math.max(0.11, x.amt * 0.05)).sort((a, b) => Math.abs(a.amt + o.amount) - Math.abs(b.amt + o.amount))[0];
    if (i) take([o], i.name, [i]);
  });
  // «10 míos»: el concepto dice cuánto era suyo
  left(r => r.amount < 0 && inside(r)).forEach(o => {
    const x = plain(o.desc).match(/(\d+(?:[.,]\d+)?) ?(?:€|euros?)? mios?\b/), v = x && parseNum(x[1]); if (!v || v >= -o.amount) return;
    const i = free().find(y => y.pre !== 'a' && Math.abs(y.amt - v) < 0.06 && (y.week == null || (o.date >= m.weeks[y.week] && o.date <= addDays(m.weeks[y.week], 13))));
    if (i) take([o], i.name + ': suyos ' + money(v) + ' de ' + money(-o.amount), [i]);
  });
  // Regalos por cachos: un pago puede ser uno o varios trozos, con o sin el Bizum de quien puso su parte
  const pieces = [];
  (m.extra ? m.extra.items.filter(i => !extraPot(i)) : []).concat(m.expenses, m.spends).filter(i => (m.audPz || []).some(z => z.startsWith(i.id + '#')) || !ids.has(i.id) || i.dest || /regal/i.test(i.name || '')).forEach(i => (loose || (i.parts && i.parts.length) ? repPieces(i) : []).forEach((p, n) =>
    pieces.push({ amt: p[2] || p[1], net: p[1], less: p[3] || [], id: i.id + '#' + n, name: p[0], week: i.week, of: { ref: i, name: i.name || i.note || i.cat || 'Gasto' }, used: (m.audPz || []).includes(i.id + '#' + n) })));
  // Primero lo más seguro (un trozo exacto), después con Bizum y al final sumas de varios trozos
  const isShop = r => /^(compra|pago)/i.test(r.desc);
  const plainPay = r => r.amount < -7 && inside(r) && !moved(r) && !free().some(i => same(i, r, 0.021));
  const give = (rs, h, more) => {
    if (rs.some(isNo)) return;
    // Los Bizum que ya restó en la suma («91,39-30-30»)
    [].concat(...h.map(p => p.less)).forEach(v => { const b = left(r => r.amount > 0 && /bizum/i.test(r.desc) && !isBack(r) && !rs.includes(r) && Math.abs(r.amount - v) < 0.011 && Math.abs(diffDays(rs[0].date, r.date)) <= 20)[0]; if (b) rs.push(b); });
    h.forEach(p => { p.used = true; }); take(rs, h.map(p => p.of.name + ': ' + (p.name || money(p.amt))).join(' · ') + (more || ''), [...new Set(h.map(p => p.of))]);
    auto[auto.length - 1].pz = h.map(p => p.id);
  };
  const open1 = () => pieces.filter(p => !p.used);
  const only1 = (l, hint) => { if (l.length > 1) l = l.filter(p => audOverlap(hint, p.of.name) || audOverlap(hint, p.name)); return l.length === 1 ? l : null; };
  const pass = fn => { if (open1().length) left(plainPay).forEach(o => { const x = fn(o); if (x) give(x[0], x[1], x[2]); }); };
  const inWeek = (p, o) => p.week == null || (o.date >= m.weeks[p.week] && o.date <= addDays(m.weeks[p.week], 9));
  pass(o => { const h = only1(open1().filter(p => inWeek(p, o) && Math.abs(p.amt + o.amount) < 0.011), o.desc); return h && [[o], h]; });
  pass(o => { const h = only1(open1().filter(p => p.name && inWeek(p, o) && audOverlap(o.desc, p.name) && Math.abs(p.amt + o.amount) <= 0.5), ''); return h && [[o], h]; });
  pass(o => { if (!isShop(o)) return null; for (const b of left(r => r.amount > 7 && /bizum/i.test(r.desc) && !isBack(r) && Math.abs(diffDays(o.date, r.date)) <= 12)) { const h = only1(open1().filter(p => Math.abs(p.amt - (-o.amount - b.amount)) <= 0.06), b.desc); if (h) return [[o, b], h]; } return null; });
  pass(o => { if (!isShop(o)) return null; for (const g of new Set(open1().map(p => p.of.ref))) { const h = repSubset(open1().filter(p => p.of.ref === g), -o.amount, 0.021, 5); if (h) return [[o], h]; } return null; });
  pass(o => { const h = isShop(o) && repSubset(open1().filter(p => p.name), -o.amount, 0.011, 4, false, true); return h && [[o], h]; });
  // Importe parecido: vale si solo hay una compra y un trozo de regalo que se parezcan
  const like = (p, o) => p.week == null && p.amt > 7 && /regal/i.test(p.of.name + ' ' + (destOf(p.of.ref) || '')) && Math.abs(p.amt + o.amount) <= Math.max(0.5, p.amt * 0.02);
  pass(o => { if (!isShop(o)) return null; const h = open1().filter(p => like(p, o)); return h.length === 1 && left(plainPay).filter(r => isShop(r) && like(h[0], r)).length === 1 ? [[o], h, ' (apuntó ' + money(h[0].amt) + ', el banco ' + money(-o.amount) + ')'] : null; });
  // Jubilación va a eToro, y la mentoría sale del apartado de Amazon
  left(r => r.amount < 0 && inside(r) && /etoro/i.test(r.desc)).forEach(o => { const i = free().find(x => /jubil/i.test(x.name) && Math.abs(x.amt + o.amount) < 1); if (i) take([o], 'Jubilación en eToro', [i]); });
  m.alloc.filter(x => x.amount - xferAmt(key, x) > 1).forEach(x => { const o = left(r => inside(r) && isShop(r) && Math.abs(-r.amount - (x.amount - xferAmt(key, x))) < 1)[0]; if (o) take([o], 'Mentoría, sale de «' + x.name + '»'); });
  // 4. Traspasos a los ahorros: los apartados del sueldo y de la paga extra
  // El concepto nombra sus propios apartados («Viajes, Amz, Coche»): manda el concepto, aunque no cuadre al céntimo.
  // Vale aunque el apartado ya estuviera unido en otra revisión. Primero los que cuadran justo.
  // Lo que pasó con el botón «Pasar desde Santander»
  ((S.trade || {}).movs || []).filter(x => x.san && x.date).forEach(x => { const o = left(r => moved(r) && Math.abs(r.amount + x.amount) < 0.01 && Math.abs(diffDays(x.date, r.date)) <= 5)[0]; if (o) take([o], 'Pasado a Trade Republic: ' + trLabel(x.pot)); });
  const mine = m.alloc.filter(a => !isWeekly(a) && !noTransfer(a)).map(a => ({ pre: 'a', ref: a, name: a.name, amt: xferAmt(key, a) })).concat((m.extra ? m.extra.items : []).filter(i => extraPot(i)).map(i => ({ pre: 'x', ref: i, name: i.name, amt: i.amount }))).filter(i => i.amt > 0);
  [true, false].forEach(justo => left(r => r.amount < 0 && moved(r) && inside(r)).forEach(o => {
    const c = plain(o.desc).split(/concepto:?\s*/)[1]; if (!c) return;
    const w = c.split(/[^a-z0-9]+/).map(x => x === 'amz' ? 'amazon' : x).filter(x => x.length > 3 && !/^(parte|paga|extra|para|ahorros?)$/.test(x));
    const pool = mine.filter(i => w.some(x => plain(i.name).includes(x)) && (!/paga extra/.test(c) || i.pre === 'x'));
    if (!pool.length || w.filter(x => pool.some(i => plain(i.name).includes(x))).length < Math.min(2, w.length)) return;
    const sin = pool.filter(i => !ids.has(i.ref.id)), h = repSubset(sin, -o.amount, 0.5, 6, true) || repSubset(pool, -o.amount, 0.5, 6, true) || (justo ? null : sin.length ? sin : pool);
    if (!h) return;
    const t = r2(sum(h, i => i.amt));
    take([o], 'Traspaso a sus ahorros' + (Math.abs(t + o.amount) > 0.5 ? ' (tenía apuntados ' + money(t) + ')' : ''), h);
  }));
  const pots = () => free().filter(i => (i.pre === 'a' && !noTransfer(i.ref)) || (i.pre === 'x' && extraPot(i.ref))).map(i => Object.assign({}, i, { amt: i.pre === 'a' ? xferAmt(key, i.ref) : i.amt })).filter(i => i.amt > 0);
  const outT = left(r => r.amount < 0 && moved(r) && inside(r));
  const all = outT.length > 1 && repSubset(pots(), -sum(outT, r => r.amount), 0.5, 8, true);
  if (all) take(outT, 'Traspaso a sus ahorros', all);
  else outT.forEach(o => { const h = repSubset(pots(), -o.amount, 0.5, 5); if (h) take([o], 'Traspaso a sus ahorros', h); });
  // 5. Lo fijo que comparte: el banco cobra el total y en Alfred está su parte
  free().filter(i => i.pre === 'e' && i.kind === 'fijo').forEach(i => {
    const w = plain(i.name).split(/[^a-z0-9]+/).filter(x => x.length >= 5), hit = r => plain(r.desc).split(/[^a-z0-9]+/).some(t => w.some(x => t.startsWith(x)));
    const rs = left(r => inside(r) && r.amount < 0 && hit(r)); if (!w.length || !rs.length) return;
    const got = left(r => inside(r) && r.amount > 0 && hit(r));
    // Quien no escribió el concepto, pero pagó lo mismo que otro que sí lo escribió
    if (got.length > 1) left(r => inside(r) && r.amount > 0 && /bizum/i.test(r.desc) && !isBack(r) && !got.includes(r) && got.some(g => g.amount === r.amount)).forEach(r => { if (-sum(rs, x => x.amount) - sum(got, x => x.amount) - r.amount > -0.5) got.push(r); });
    take(rs.concat(got), Math.abs(-sum(rs, r => r.amount) - i.amt) < 0.11 ? i.name : i.name + ': en Alfred está su parte, ' + money(i.amt), [i]);
  });
  // 6. Dos o tres pagos a la misma tienda que juntos son un gasto apuntado
  const shops = {}; left(r => r.amount < 0 && inside(r)).forEach(r => { (shops[repShop(r)] = shops[repShop(r)] || []).push(r); });
  Object.values(shops).filter(l => l.length > 1 && l.length < 16).forEach(l => free().filter(i => i.pre === 'e').forEach(i => {
    const h = repSubset(l.filter(r => !done.has(r)).map(r => ({ amt: -r.amount, r })), i.amt, 0.05, l.length < 9 ? 3 : 2);
    if (h && h.length > 1) take(h.map(x => x.r), i.name, [i]);
  }));
  // Un pago menos un ingreso que habla de lo mismo («dinero para el jersey»)
  left(r => r.amount > 0 && inside(r)).forEach(b => free().filter(i => i.pre !== 'a' && audOverlap(b.desc, i.name)).forEach(i => {
    if (done.has(b)) return;
    const o = left(r => r.amount < 0 && Math.abs(-r.amount - b.amount - i.amt) < 0.06)[0];
    if (o) take([o, b], i.name, [i]);
  }));
  // 7. Los cafés sueltos: todos los pagos pequeños del mismo sitio en una semana
  m.weeks.forEach((start, w) => {
    const g = {}; left(r => r.amount < 0 && r.amount > -5 && r.date >= start && r.date <= addDays(start, 6)).forEach(r => { (g[repShop(r)] = g[repShop(r)] || []).push(r); });
    Object.values(g).filter(l => l.length > 1).forEach(l => {
      const h = repSubset(free().filter(i => i.pre === 's' && i.week === w).sort((a, b) => a.amt - b.amt), r2(-sum(l, r => r.amount)), 0.03, 6, true);
      if (h) take(l, 'Pagos pequeños de la semana ' + (w + 1), h);
    });
  });
  // Ayuda a casa: el asunto del Bizum dice qué ticket descontó («menos ticket Mercadona»)
  const casa = free().find(i => i.pre === 'a' && /ayuda a casa/i.test(i.name));
  let other = null;
  if (casa) left(r => r.amount < 0 && /bizum|transfer/i.test(r.desc) && r.date >= per.from && r.date <= addDays(per.to, 10)).some(b => {
    const x = plain(b.desc).match(/concepto:?.*?\b(?:menos|descontando|quitando|sin contar)\b(.*)$/); if (!x) return false;
    const t = left(r => r.amount < 0 && isShop(r) && r.date <= b.date && diffDays(r.date, b.date) <= 14 && audOverlap(r.desc, x[1]) && !free().some(i => i.pre !== 'a' && same(i, r, 0.11))).sort((p, q) => q.date.localeCompare(p.date))[0];
    if (!t) return false;
    // Lo de casa es lo que falta hasta la ayuda del mes; el resto del ticket era para otra cosa
    const home = r2(casa.amt + b.amount), rest = r2(-t.amount - home), mixed = home > 0 && rest > 0.5;
    take([b, t], 'Ayuda a casa: ' + money(mixed ? home : -t.amount) + ' en compras y ' + money(-b.amount) + ' por Bizum', [casa]);
    if (mixed && done.has(t)) other = { g: auto[auto.length - 1], rest };
    return true;
  });
  // 8. Un viaje o un sitio: los pagos que lo nombran suman ese gasto, solo o con algo de la semana
  free().filter(i => i.pre === 'e').forEach(i => {
    const l = left(r => r.amount < 0 && inside(r) && audOverlap(r.desc, i.name)); if (l.length < 2) return;
    const tot = r2(-sum(l, r => r.amount)); if (Math.abs(tot - i.amt) < 0.06) return take(l, i.name, [i]);
    const more = tot > i.amt && repSubset(free().filter(x => x.pre === 's' && l.some(r => r.date >= m.weeks[x.week] && r.date <= addDays(m.weeks[x.week], 6))), r2(tot - i.amt), 0.03, 3);
    if (more) take(l, i.name + ' y ' + more.map(x => x.name).join(', '), [i].concat(more));
  });
  // 9. A medias: le devolvieron justo la mitad o un tercio. Y varios pagos que juntos son un apunte de la semana
  const exact = r => free().some(i => same(i, r, 0.11));
  const packs = left(r => r.amount < -5 && inside(r) && isShop(r) && !exact(r)).map(o => {
    const b = left(r => r.amount > 0 && /bizum/i.test(r.desc) && !isBack(r) && diffDays(o.date, r.date) >= 0 && diffDays(o.date, r.date) <= 5 && [2, 3].some(n => Math.abs(r.amount + o.amount / n) < 0.011))[0];
    return { rows: b ? [o, b] : [o], amt: r2(-o.amount - (b ? b.amount : 0)), date: o.date, half: !!b };
  });
  free().filter(i => i.pre === 's').forEach(i => {
    const a = m.weeks[i.week], z = addDays(a, 6), l = packs.filter(p => p.date >= a && p.date <= z && !p.rows.some(r => done.has(r)));
    const h = repSubset(l, i.amt, 0.03, 3); if (!h || (h.length === 1 && !h[0].half)) return;
    take([].concat(...h.map(p => p.rows)), i.name + (h.some(p => p.half) ? ', menos lo que le pagaron' : ''), [i]);
  });
  // 10. El concepto nombra el regalo
  // De un regalo a medio explicar solo cuentan los trozos que faltan
  const isGift = i => i.pre === 'x' && !extraPot(i.ref) && /regal/i.test(i.name + ' ' + (destOf(i.ref) || ''));
  const gifts = () => free().filter(isGift).concat(items.filter(i => isGift(i) && ids.has(i.ref.id)).map(i => Object.assign({}, i, { amt: r2(sum(pieces.filter(p => !p.used && p.of.ref === i.ref), p => p.net)) })).filter(i => i.amt > 0.5));
  // 11. Los regalos juntos: compras sin dueño menos los Bizum sin dueño
  if (gifts().length > 1) {
    const g = gifts(), a0 = addDays(per.from, -10), inG = r => r.date >= a0 && r.date <= per.to; // los regalos se compran unos días antes
    const named = r => g.some(i => audOverlap(r.desc.replace(/^.*concepto:?/i, ''), i.name));
    const buys = left(r => r.amount < -7 && inG(r) && ((isShop(r) && !/mercadona|\baldi\b|lidl|carrefour|\bdia\b|ahorramas|alcampo|eroski|consum\b|supermerc|alimentacion|gasolin|repsol|cepsa|ballenoil|restaur|burger|donald|parking/.test(plain(r.desc))) || named(r)) && !free().some(i => i.pre !== 'x' && same(i, r, 0.11)));
    const pays = left(r => r.amount > 7 && /bizum/i.test(r.desc) && !isBack(r) && inG(r));
    const all = buys.concat(pays), full = -sum(all, r => r.amount);
    // Se busca dejando fuera lo mínimo; las compras grandes y lo que nombra un regalo siempre cuentan
    let best = null;
    [null].concat(g.length > 2 ? g : []).forEach(skip => { // puede faltar un regalo: en efectivo o en otra cuenta
    const goal = r2(sum(g, i => i.amt) - (skip ? skip.amt : 0));
    const loose = all.filter(r => !named(r) && Math.abs(r.amount) < goal * 0.12);
    const tryOut = (from, out, acc) => {
      const d = Math.abs(acc - goal), s = d + (out.length + (skip ? 1 : 0)) * goal * 0.004;
      if (d <= Math.max(1, goal * 0.006) && (!best || s < best.s)) best = { s, d, goal, skip, out: out.slice() };
      if (out.length < 4) for (let i = from; i < loose.length; i++) { out.push(loose[i]); tryOut(i + 1, out, acc + loose[i].amount); out.pop(); }
    };
    tryOut(0, [], full);
    });
    if (best && buys.length > 1) take(all.filter(r => !best.out.includes(r)), 'Regalos: compras menos Bizum. Tiene apuntados ' + money(best.goal) + (best.skip ? '; no veo «' + best.skip.name + '»' : ''), g.filter(i => i !== best.skip));
  }
  // Lo que quede y sea igual que un solo importe de un regalo, es de ese regalo
  if (!loose) (m.extra ? m.extra.items : []).filter(i => isGift({ pre: 'x', ref: i, name: i.name })).forEach(i => repPieces(i).forEach((p, n) => { if (!pieces.some(x => x.id === i.id + '#' + n)) pieces.push({ amt: p[2] || p[1], net: p[1], less: p[3] || [], id: i.id + '#' + n, name: p[0], of: { ref: i, name: i.name }, used: (m.audPz || []).includes(i.id + '#' + n) }); }));
  pass(o => { const h = isShop(o) && only1(open1().filter(p => inWeek(p, o) && Math.abs(p.amt + o.amount) < 0.011), o.desc); return h && [[o], h]; });
  // El resto de ese ticket: si solo queda un regalo sin pagos, es suyo
  if (other) {
    const g = gifts().filter(i => i.amt >= other.rest - 0.5), one = g.length === 1 ? g[0] : null;
    other.g.txt += '. Los otros ' + money(other.rest) + ' del ticket: ' + (one ? '«' + one.name + '»' : 'no son de casa');
    if (one) { ids.add(one.ref.id); other.g.items.push(one.ref.id); auto.forEach(x => { x.txt = x.txt.replace('; no veo «' + one.name + '»', ''); }); }
  }
  // Aprendido el 30-12: a un apunte explicado a medias le completan los pagos que suman justo lo que falta (wok + Aldi = cena)
  const last = fin().months[addMonths(key + '-01', -1).slice(0, 7)] || {};
  m.spends.map(s => ({ pre: 's', ref: s, name: s.note || s.cat || 'Gasto', amt: r2(repGross(s)), week: s.week }))
    .concat((m.extra ? m.extra.items : []).map(x => ({ pre: 'x', ref: x, name: x.name, amt: r2(repGross(x)) })).filter(isGift)).forEach(i => {
    const had = [].concat((last.audPay || {})[i.ref.id] || [], (m.audPay || {})[i.ref.id] || []).map(x => x[1])
      .concat(auto.filter(a => !a.duda && a.items.length === 1 && a.items[0] === i.ref.id).map(a => r2(-sum(a.rows, r => r.amount))));
    const rest = r2(i.amt - sum(had, v => v)); if (!had.length || rest < 1) return;
    const l = left(r => r.amount < 0 && inside(r) && isShop(r) && (i.week == null || (r.date >= m.weeks[i.week] && r.date <= addDays(m.weeks[i.week], 9)))).map(r => ({ amt: -r.amount, r }));
    const h = repSubset(l, rest, 0.05, 3, false, true);
    if (h) take(h.map(x => x.r), 'Completa «' + i.name + '»: faltaban ' + money(rest), [i]);
  });
  const loosen = free().filter(i => i.pre !== 'a'), amts = loosen.map(i => i.amt), pend = left(r => r.amount < 0 && inside(r)).filter(r => { const j = amts.findIndex(v => Math.abs(v + r.amount) < 0.11); if (j < 0) return true; amts.splice(j, 1); return false; });
  return { auto, done, ids: [...ids], left: pend.length + amts.length };
}

/* ---------- Regalos y destinos por cachos ---------- */
const partsText = i => repPieces(i).map(p => (p[0] || 'Sin nombre') + ' ' + amtText(p[1])).join('\n');
ACTIONS.finParts = el => {
  const it = fin().months[el.dataset.key].extra.items.find(x => x.id === el.dataset.id); if (!it) return;
  openModal('Cachos de «' + it.name + '»', '<p class="note">Una línea por cosa: el nombre y, al final, lo que paga usted. Si es a medias, escriba 35,95/3. El total se suma solo.</p><textarea class="input" name="cachos" rows="7" placeholder="Camisa 12,50">' + esc(partsText(it)) + '</textarea>', fd => {
    const out = [], bad = [];
    String(fd.get('cachos')).split('\n').map(x => x.trim()).filter(Boolean).forEach(l => { const x = l.match(/^(.*\S)\s+([\d.,+\-*\/()]+)\s*€?$/), v = x ? evalAmt(x[2]) : NaN; if (v > 0) { const old = (it.parts || []).find(p => p[0] === x[1]); const div = x[2].match(/^([\d.,]+)\/\d+$/); out.push([x[1], v].concat(div ? [parseNum(div[1])] : old && old[2] ? [old[2]] : [])); } else bad.push(l); });
    if (bad.length) { toast('Falta el importe en «' + bad[0] + '»'); return false; }
    it.parts = out; const t = r2(sum(out, p => p[1]));
    if (out.length && Math.abs(t - it.amount) > 0.05) setAmount(it, amtText(t));
    save(); render(); toast('Guardado');
  });
};

/* ---------- Traer un repaso resuelto ---------- */
const repFile = audFile;
audFile = async function (file) {
  audSol = null;
  if (/\.json$/i.test(file.name)) {
    try {
      const d = JSON.parse(await file.text());
      if (d.alfred !== 'repaso' || !fin().months[d.key]) throw new Error('no es un repaso de un mes que tenga aquí');
      const rows = d.rows.map(r => ({ date: r[0], desc: r[1], amount: r[2] }));
      audSol = { key: d.key, rows, sol: d.sol, parts: d.parts || {}, quitar: d.quitar || [] };
      if (d.comp) fin().comp = d.comp;
      aud = Object.assign(audBuild(rows, d.key, file.name), { kind: 'personal', check: d.check });
      finTab = 'personal'; render(); audWizStart();
      if (d.resp) bkResp(d.resp);
    } catch (e) { aud = null; audSol = null; dice('No he podido abrir el repaso: ' + e.message + '.'); }
    return;
  }
  return repFile(file);
};

/* ---------- Seguir luego ---------- */
// Se guarda solo en este aparato: las líneas del extracto no van a la nube
const REP_KEY = 'alfred_repaso';
function repGuarda(falta, extra) { if (aud && aud.kind === 'personal') try { localStorage.setItem(REP_KEY, JSON.stringify(Object.assign({ key: aud.key, file: aud.file, check: aud.check, rows: aud.rows, falta }, extra))); } catch (e) { /* sin sitio: se sigue mientras la aplicación esté abierta */ } }
function repBorra() { localStorage.removeItem(REP_KEY); }
function repGuardado() { try { const g = JSON.parse(localStorage.getItem(REP_KEY)); return g && Array.isArray(g.rows) && fin().months[g.key] ? g : null; } catch (e) { return null; } }

// Desde cuándo y hasta cuándo pedir el extracto de un mes
function repCuando(key) {
  if (!fin().months[key] || !fin().months[key].weeks.length) return '';
  const to = audPeriod(key).to, mes = monthLabel(key).split(' ')[0].toLowerCase();
  return '<p class="note" style="text-align:center">Extracto de ' + mes + ': desde el día que cobró hasta el domingo ' + fmtShort(to) + '. ' + (today() > to ? 'Ya puede subirlo.' : 'Súbalo ese domingo por la noche o el lunes.') + '</p>';
}
