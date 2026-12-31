'use strict';
/* =========================================================
   Alfred — Finanzas
   Los datos de partida son privados y no van en este archivo.
   ========================================================= */
const FIN_COLORS = ['#FFB35C', '#8FDB97', '#F29AAE', '#7FC0F5', '#C9A6F5', '#F5DC6B', '#6FD9C8', '#FF7F66', '#D8C3A5'];
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const sum = (arr, f) => r2(arr.reduce((s, x) => s + (Number(f ? f(x) : x) || 0), 0));
const money = n => eur(r2(n) || 0);
function fin() {
  if (!S.finance) {
    S.finance = { months: JSON.parse(JSON.stringify(window.ALFRED_FIN_2026 || {})), pots: {}, loanLeft: null, loanDate: null };
    save();
  }
  if ((S.finance.v || 1) < 2) { upgradeFin(S.finance, window.ALFRED_FIN_SNAP); save(); }
  if ((S.finance.v || 1) < 3) { upgradeFin3(S.finance, window.ALFRED_FIN_SNAP); save(); }
  if (!S.finance.noteRules && window.ALFRED_FIN_SNAP) S.finance.noteRules = window.ALFRED_FIN_SNAP.noteRules;
  const snap = window.ALFRED_FIN_SNAP;
  if (snap && snap.loan.fee != null && S.finance.loan && !S.finance.feeSet) { if (S.finance.loan.fee == null) S.finance.loan.fee = snap.loan.fee; S.finance.feeSet = true; save(); }
  return S.finance;
}
// v2 (03-12-2026): saldos y préstamo dados por el usuario; "Lujos" pasa a llamarse "Viajes".
function upgradeFin(f, snap) {
  const old = f.loanLeft;
  f.loan = f.loan || { name: 'Préstamo', left: old == null ? null : old, payment: null, end: null, date: f.loanDate || null, tin: null, fee: null };
  delete f.loanLeft; delete f.loanDate;
  if (!snap) return;
  Object.entries(snap.rename).forEach(([from, to]) => {
    Object.values(f.months).forEach(m => m.alloc.forEach(a => { if (a.name === from) a.name = to; }));
    if (f.pots[from]) { f.pots[to] = f.pots[from]; delete f.pots[from]; }
  });
  Object.entries(snap.pots).forEach(([n, balance]) => { if (!f.pots[n] || f.pots[n].date < snap.date) f.pots[n] = { balance, date: snap.date }; });
  if (f.loan.left == null || !f.loan.date || f.loan.date < snap.date) Object.assign(f.loan, snap.loan, { date: snap.date });
  f.firstMonth = snap.firstMonth;
  f.v = 2;
}
// v3 (03-12-2026): tipos de gasto, tics en el reparto y datos del préstamo.
const BASE_CATS = ['Desayunos y cafés', 'Comidas y cenas', 'Salir y copas', 'Ocio', 'Regalos', 'Compra y casa', 'Viajes', 'Coche'];
function upgradeFin3(f, snap) {
  f.cats = f.cats || BASE_CATS.slice();
  Object.values(f.months).forEach(m => {
    if (!m.transferred) return;
    m.alloc.forEach(a => { if (a.name in m.transferred.added) a.done = { date: m.transferred.date, added: m.transferred.added[a.name], pot: a.name }; });
    delete m.transferred;
  });
  if (snap && f.loan) ['tin', 'initial', 'opened'].forEach(k => { if (f.loan[k] == null) f.loan[k] = snap.loan[k]; });
  if (snap && snap.noteRules) f.noteRules = snap.noteRules;
  f.v = 3;
}
const finKeys = () => Object.keys(fin().months).sort();
const monthLabel = k => { const n = parseYmd(k + '-01').toLocaleDateString('es-ES', { month: 'long' }); return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + k.slice(0, 4); };
function findWeek(date) {
  for (const k of finKeys()) {
    const w = fin().months[k].weeks;
    for (let i = 0; i < w.length; i++) if (date >= w[i] && date <= addDays(w[i], 6)) return { key: k, i };
  }
  return null;
}
/* ---------- Sobrantes: mover dinero y pasar de mes ---------- */
// Norma del 28-12-2026: el saldo de la última semana sigue en la semana 1 del mes nuevo, aunque empiece antes del día 1.
// Lo que sobra de fijos, variables y paga extra es del mes viejo hasta el día 1; ese día pasa a fijos y variables del nuevo.
const CARRY_FROM = '2027-01';
const BAGS = { fijos: 'Fijos y variables', finde: 'Fin de semana', extra: 'Paga extra' };
// Dinero que ha entrado (o salido) de una bolsa por los traspasos del mes.
const netMove = (m, bag, week) => r2((m.moves || []).reduce((a, x) => week != null && x.week !== week ? a : a + (x.to === bag ? x.amount : 0) - (x.from === bag ? x.amount : 0), 0));
const extraLeft = m => r2((m.extra ? m.extra.income - sum(m.extra.items, i => i.amount) : 0) + netMove(m, 'extra'));
// Lo que sobró el mes anterior. Si la hoja ya ha sumado algo a este mes (restAdj), manda la hoja.
function carryInfo(m) {
  const off = { on: false, total: 0, week: 0, wait: 0 }, months = (S.finance || {}).months || {};
  const key = Object.keys(months).find(k => months[k] === m);
  if (!key || key < CARRY_FROM) return off;
  const prevKey = addMonths(key + '-01', -1).slice(0, 7), prev = months[prevKey];
  if (!prev) return off;
  if (Math.abs(m.restAdj || 0) >= 0.01) return Object.assign({ sheet: true }, off);
  const rows = weekRows(prev);
  const parts = { fijos: totals(prev).rest, finde: rows.length ? rows[rows.length - 1].left : 0, extra: extraLeft(prev) };
  const bags = r2(parts.fijos + parts.extra), open = today() >= key + '-01';
  return { on: true, key: prevKey, parts, week: parts.finde, total: open ? bags : 0, wait: open ? 0 : bags };
}
function carryText(m, c) {
  const de = monthLabel(c.key).toLowerCase(), nuevo = Object.keys(fin().months).find(k => fin().months[k] === m);
  return 'La semana 1 empezó con ' + money(c.week) + ' de la última semana de ' + de + '. ' +
    (today() < nuevo + '-01' ? 'El día 1 entrarán en fijos y variables ' + money(c.wait) + '. Hasta entonces siguen en ' + de + '.' : 'En fijos y variables entraron ' + money(c.total) + ' que sobraron en ' + de + '.');
}
// Lo que se va de este mes al siguiente
function carryOut(key) {
  const next = addMonths(key + '-01', 1).slice(0, 7), n = fin().months[next], c = n ? carryInfo(n) : null;
  if (!c || !c.on) return '';
  const a = monthLabel(next).toLowerCase();
  return '<p class="note">' + (c.wait || today() < next + '-01' ? 'Fijos, variables y paga extra: ' + money(c.wait) + '. Son de este mes hasta el día 1; luego pasan a ' + a + '.' : 'El día 1 pasaron ' + money(c.total) + ' a fijos y variables de ' + a + '.') + '</p>';
}

/* ---------- Semanas a caballo entre dos meses: el señor decide en cuál cuentan ---------- */
const mondayOf = d => addDays(d, -((parseYmd(d).getDay() + 6) % 7));
// Lunes de la semana que reparte sus días entre el mes anterior y este (null si el mes empieza en lunes).
const straddle = key => { const d = mondayOf(key + '-01'); return d === key + '-01' ? null : d; };
const weekOwner = d => finKeys().find(k => fin().months[k].weeks.includes(d)) || null;
const edgeWeeks = key => [straddle(key), straddle(addMonths(key + '-01', 1).slice(0, 7))].filter(Boolean);
const weekPer = m => m.weeks.length ? r2(m.weekBudget / m.weeks.length) : 0;
// Costumbre: desde cuántos días del mes nuevo suele contar la semana en él (lo que mejor encaja con su histórico).
const newDays = d => Number(addDays(d, 6).slice(8)); // el domingo de una semana a caballo cae en el día 1 a 6
function weekHabit() {
  const past = finKeys().map(k => [straddle(k), k]).filter(x => x[0] && weekOwner(x[0])).map(x => [newDays(x[0]), weekOwner(x[0]) === x[1]]);
  const best = { min: 4, ok: past.filter(p => p[0] >= 4 === p[1]).length, total: past.length };
  [3, 5, 2, 6, 1].forEach(min => { const ok = past.filter(p => p[0] >= min === p[1]).length; if (ok > best.ok) { best.min = min; best.ok = ok; } });
  return best;
}
function monthWeeks(key, mine) {
  const out = [], next = addMonths(key + '-01', 1).slice(0, 7);
  for (let d = mondayOf(key + '-01'); d < next + '-01'; d = addDays(d, 7)) if (edgeWeeks(key).includes(d) ? mine(d) : true) out.push(d);
  return out;
}
function setPer(m, per) {
  const total = r2(per * m.weeks.length), g = m.alloc.find(a => a.name === 'Gasto semanal');
  if (Math.abs(total - m.weekBudget) < 0.01) return;
  if (g) put(g, total);
  m.weekBudget = total;
}
function weekBlock(d, to) {
  const from = weekOwner(d), m = from && fin().months[from];
  if (m && !fin().months[to] && m.spends.some(s => s.week === m.weeks.indexOf(d))) return 'Esa semana ya tiene gastos. Cree antes ' + monthLabel(to).toLowerCase() + '.';
  return m && m.weeks.length < 2 ? 'El mes se quedaría sin semanas.' : '';
}
// Pasa una semana, con sus gastos, de un mes a otro. Si el destino no existe, la deja libre.
function weekMove(d, to) {
  const from = weekOwner(d), a = from && fin().months[from], b = fin().months[to];
  if (from === to) return;
  let gone = [];
  if (a) {
    const i = a.weeks.indexOf(d), per = weekPer(a);
    gone = a.spends.filter(s => s.week === i); a.spends = a.spends.filter(s => s.week !== i); a.weeks.splice(i, 1);
    a.spends.forEach(s => { if (s.week > i) s.week--; });
    (a.moves || []).forEach(x => { if (x.week > i || x.week >= a.weeks.length) x.week = Math.max(0, x.week - 1); });
    setPer(a, per);
  }
  if (b) {
    const per = weekPer(b); b.weeks.push(d); b.weeks.sort();
    const i = b.weeks.indexOf(d);
    b.spends.forEach(s => { if (s.week >= i) s.week++; });
    (b.moves || []).forEach(x => { if (x.week >= i) x.week++; });
    gone.forEach(s => { s.week = i; b.spends.push(s); });
    setPer(b, per);
  }
}
function weekFields(key, per) {
  const h = weekHabit(), toNew = d => newDays(d) >= h.min, edges = edgeWeeks(key), first = straddle(key), nom = k => monthLabel(k).split(' ')[0].toLowerCase(), libre = edges.some(d => !weekOwner(d));
  return edges.map(d => {
    const nuevo = d === first ? key : addMonths(key + '-01', 1).slice(0, 7), viejo = addMonths(nuevo + '-01', -1).slice(0, 7), on = weekOwner(d) || (toNew(d) ? nuevo : viejo);
    return field('Semana del ' + fmtShort(d) + ' al ' + fmtShort(addDays(d, 6)), '<select class="input" name="w_' + d + '" data-wk="' + key + '">' + [viejo, nuevo].filter(k => k === key || k >= finKeys()[0]).map(k => '<option value="' + k + '"' + (k === on ? ' selected' : '') + '>Cuenta en ' + nom(k) + '</option>').join('') + '</select>');
  }).join('') + (libre && h.total ? '<p class="note">Lo propongo según sus meses anteriores: con esta regla acierto ' + h.ok + ' de ' + h.total + '.</p>' : '') +
    field('Dinero para cada semana', moneyInput('per', amtText(per), 'required')) + '<p class="note v-cen" id="wkSum" aria-live="polite">' + weekSum(key, d => (weekOwner(d) || (toNew(d) === (d === first) ? key : '')) === key, per) + '</p>';
}
const weekSum = (key, mine, per) => { const n = monthWeeks(key, mine).length; return '<b>' + n + ' semanas × ' + money(per) + ' = ' + money(r2(n * per)) + '</b> de gasto semanal en ' + monthLabel(key).split(' ')[0].toLowerCase(); };
const weekLive = e => {
  const f = e.target.form, w = f && f.querySelector('[data-wk]'), p = document.getElementById('wkSum');
  if (!w || !p) return;
  const per = evalAmt(f.elements.per.value);
  p.innerHTML = per >= 0 ? weekSum(w.dataset.wk, d => (f.elements['w_' + d] || {}).value === w.dataset.wk, per) : 'Escriba el dinero de cada semana.';
};
document.addEventListener('input', weekLive); document.addEventListener('change', weekLive);
function weekRows(m) {
  const per = m.weeks.length ? m.weekBudget / m.weeks.length : 0;
  const c = carryInfo(m);
  let left = c.on ? c.week : m.carry || 0;
  return m.weeks.map((start, i) => {
    const available = r2(per + left + netMove(m, 'finde', i));
    const spent = sum(m.spends.filter(s => s.week === i), s => s.amount);
    left = r2(available - spent);
    return { i, start, available, spent, left };
  });
}
function totals(m) {
  const alloc = sum(m.alloc, a => a.amount);
  const list = sum(m.expenses, e => e.amount);
  return { alloc, list, rest: r2(m.salary - alloc - list + (m.restAdj || 0) + netMove(m, 'fijos') + carryInfo(m).total), spent: sum(m.spends, s => s.amount) };
}

let finSel = null, finWeek = null;
function selKey() {
  const keys = finKeys();
  if (finSel && fin().months[finSel]) return finSel;
  const now = findWeek(today());
  return (finSel = now ? now.key : keys[keys.length - 1] || null);
}

/* ---------- Bloques ---------- */
const sumSub = x => x.formula ? '<small class="sub">' + esc(x.formula) + '</small>' : '';
function catFields(sel, n) {
  const cats = fin().cats, i = n == null ? '' : n;
  return '<span class="cat-pick"><select class="input cat" name="cat' + i + '"' + (n == null ? ' required' : '') + '><option value="">¿En qué?</option>' +
    cats.map(c => '<option' + (c === sel ? ' selected' : '') + '>' + esc(c) + '</option>').join('') +
    '<option value="__new">Otro (escribir)…</option></select>' +
    '<input class="input newcat hidden" name="newcat' + i + '" placeholder="Nombre del nuevo tipo" autocomplete="off"></span>';
}
// Gastos sin tipo (dudosos al dictar o escritos en la hoja).
function pendCard(key, m) {
  const list = m.spends.filter(s => !s.cat);
  if (!list.length) return '';
  return '<section class="card wide"><h3>Por clasificar (' + list.length + ')</h3>' +
    list.map(s => '<div class="row"><span class="label">' + esc(s.note || 'Sin motivo') + '</span><span class="meta">' + money(s.amount) + '</span>' +
      '<select class="input pend" data-pend="' + s.id + '" data-key="' + key + '"><option value="">¿En qué?</option>' +
      fin().cats.map(c => '<option>' + esc(c) + '</option>').join('') + '</select></div>').join('') + '</section>';
}
document.addEventListener('change', e => {
  const el = e.target.closest('[data-pend]');
  if (!el || !el.value) return;
  const s = fin().months[el.dataset.key].spends.find(x => x.id === el.dataset.pend);
  if (!s) return;
  s.cat = el.value; save(); render(); toast('Clasificado en ' + s.cat + '.');
});
// Devuelve el tipo elegido; si es nuevo, lo guarda para la próxima vez.
function readCat(fd, n) {
  const i = n == null ? '' : n;
  let c = String(fd.get('cat' + i) || '');
  if (c !== '__new') return c;
  c = String(fd.get('newcat' + i) || '').trim();
  if (!c) return '';
  c = c.charAt(0).toUpperCase() + c.slice(1);
  const same = fin().cats.find(x => x.toLowerCase() === c.toLowerCase());
  if (same) return same;
  fin().cats.push(c); return c;
}
const onlyNums = t => /^[\d\s.,+*\/()\-]*$/.test(t || '');
// Gasto semanal y préstamo no se transfieren: el dinero ya está en la cuenta o se cobra solo.
const isWeekly = a => /^gasto semanal/i.test((a.name || '').trim());
// Regalos divididos en cachos: [nombre, su parte, precio completo]
const partsView = i => {
  const l = typeof repPieces === 'function' ? repPieces(i) : i.parts || []; // también lo que sumó con «+»
  return l.length && l.some(p => p[0]) ? '<details class="bk-cachos"><summary>' + l.length + ' cachos</summary>' + l.map(p => '<small class="sub"><span>' + esc(p[0] || 'Sin nombre') + '</span><b>' + money(p[1]) + '</b></small>').join('') + '</details>' : '';
};
const noTransfer = a => isWeekly(a) || /^pr[ée]stamo/i.test((a.name || '').trim());
// A qué ahorro de Trade Republic va un destino de la paga extra (por su nombre).
/* Categorías de la paga extra: cada destino lleva una. Tipo "ahorro" = suma a ese ahorro al marcar ✓;
   "gasto" = dinero ya gastado (sin ✓); "ninguno" = sigue en el banco. */
const EXTRA_BASE = [
  { name: 'Amazon', type: 'ahorro', fixed: true }, { name: 'Viajes', type: 'ahorro', fixed: true },
  { name: 'Emergencias / coche', type: 'ahorro', fixed: true }, { name: 'Jubilación', type: 'ahorro' },
  { name: 'Regalos', type: 'gasto' }
];
function extraCats() {
  const f = fin();
  if (!f.extraCats) { f.extraCats = EXTRA_BASE.map(c => Object.assign({}, c)); save(); }
  return f.extraCats;
}
const extraCatByName = n => extraCats().find(c => c.name === n);
function destOf(i) {
  if (i.dest != null) return i.dest;
  const n = plain(i.name || '');
  if (/regalo/.test(n)) return 'Regalos';
  if (/amazon/.test(n)) return 'Amazon';
  if (/viaje/.test(n)) return 'Viajes';
  if (/coche|emergencia/.test(n)) return 'Emergencias / coche';
  const c = extraCats().find(c => plain(c.name) === n);
  return c ? c.name : '';
}
const extraPot = i => { const c = extraCatByName(destOf(i)); return c && c.type === 'ahorro' ? c.name : ''; };
const noExtraTick = i => { const c = extraCatByName(destOf(i)); return !!c && c.type === 'gasto'; };
const spendTitle = s => esc(s.cat || s.note || 'Sin tipo') + (s.cat && s.note ? '<small class="sub">' + esc(s.note) + '</small>' : '');
function spendForm(key, rows, cur) {
  const opts = rows.map(w => '<option value="' + w.i + '"' + (w.i === cur ? ' selected' : '') + '>Semana ' + (w.i + 1) + ' · ' + fmtShort(w.start) + '</option>').join('');
  return '<form class="spend-form" data-form="spend" data-key="' + key + '">' +
    moneyInput('amount', '', 'placeholder="€ o 5+3,20" required') + catFields('') +
    '<input class="input" name="note" placeholder="Detalle (opcional)" autocomplete="off">' +
    '<select class="input wk" name="week">' + opts + '</select><button class="btn">Apuntar</button></form>';
}
let finView = 'apuntar', finPick = null;
const DAY_L = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const DAY_N = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
// Día de la semana (0 = primer día), o null si el gasto no lo tiene.
const spendDay = (s, start) => { if (!s.date) return null; const d = diffDays(start, s.date); return d >= 0 && d <= 6 ? d : null; };
const spendRows = (key, list) => {
  const m = fin().months[key];
  const one = s => {
    const d = spendDay(s, m.weeks[s.week]);
    const sub = [d == null ? '' : DAY_N[(parseYmd(s.date).getDay() + 6) % 7], s.formula, backText(s)].filter(Boolean).join(' · ');
    const ids = ' data-key="' + key + '" data-id="' + s.id + '"';
    const pick = '<select class="rowcat' + (s.cat ? '' : ' falta') + '"' + ids + ' aria-label="Categoría">' + (s.cat ? '' : '<option value="">¿En qué?</option>') +
      uniqCats(s.cat).map(c => '<option' + (c === s.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '<option value="__new">Otra…</option></select>';
    return '<div class="gasto"><i class="dot-c" style="background:' + catColor(s.cat || 'Sin tipo') + '"></i><span class="g-name" data-act="finEditSpend"' + ids + '>' + esc((onlyNums(s.note) ? '' : s.note) || s.cat || 'Sin motivo') +
      (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + pick + '<button class="g-amt" data-act="finEditSpend"' + ids + '>' + money(s.amount) + ' <i>✎</i></button></div>';
  };
  return groupRows('sem' + key, list, s => s.cat || 'Sin categoría', s => s.amount, one);
};
const uniqCats = extra => { const c = fin().cats; return extra && !c.includes(extra) ? c.concat(extra) : c; };
document.addEventListener('change', async e => {
  const el = e.target;
  if (!el.classList || !el.classList.contains('rowcat')) return;
  const s = byId(fin().months[el.dataset.key].spends, el.dataset.id);
  let c = el.value;
  if (c === '__new') {
    c = (await escribe('Nombre de la nueva categoría') || '').trim();
    if (c) { c = c.charAt(0).toUpperCase() + c.slice(1); if (!fin().cats.includes(c)) fin().cats.push(c); }
  }
  if (c) { s.cat = c; save(); }
  render();
});
// La rueda grande, igual que la del reparto: cada trozo con su dinero y su %.
function weekCharts(key, spends) {
  if (!spends.length) return '<div class="empty">Sin gastos esta semana.</div>';
  const cats = byCat(spends).filter(c => c[1] > 0), spent = sum(spends, s => s.amount);
  const total = sum(cats, c => c[1]) || 1, C = 2 * Math.PI * 80;
  const sel = finPick ? cats.findIndex(c => c[0] === finPick.v) : -1;
  const data = ([c, v], i) => ' data-seg data-act="finPick" data-v="' + esc(c) + '" data-i="' + i + '" data-n="' + esc(c) + '" data-m="' + esc(money(v)) + '" data-p="' + pct(v / total * 100) + '" data-of="de la semana"';
  let acc = 0;
  const circles = cats.map((c, i) => {
    const len = c[1] / total * C, out = '<circle' + data(c, i) + (i === sel ? ' class="on"' : '') + ' cx="110" cy="110" r="80" stroke="' + catColor(c[0]) +
      '" stroke-dasharray="' + Math.max(0.5, len - 1.5) + ' ' + C + '" stroke-dashoffset="' + (-acc) + '"/>';
    acc += len; return out;
  }).join('');
  const info = sel < 0 ? '<small>Gastado</small><b>' + money(spent) + '</b><small>Toque un trozo</small>' :
    '<small>' + esc(cats[sel][0]) + '</small><b>' + money(cats[sel][1]) + '</b><small>' + pct(cats[sel][1] / total * 100) + ' de la semana</small>';
  const picked = sel < 0 || !finPick.det ? [] : spends.filter(s => (s.cat || 'Sin tipo') === cats[sel][0]);
  const more = sel < 0 ? '' : '<button type="button" class="btn seg-more" data-act="finPickMore">' + (finPick.det ? 'Ocultar desglose' : 'Ver desglose') + '</button>';
  return '<div class="big-donut queso' + (sel < 0 ? '' : ' picked') + '"><div class="wheel"><svg viewBox="0 0 220 220"><g transform="rotate(-90 110 110)">' + circles + '</g></svg><div class="info">' + info + '</div></div>' +
    '<div class="legend">' + cats.map((c, i) => '<div' + data(c, i) + (i === sel ? ' class="on"' : '') + '><i style="background:' + catColor(c[0]) + '"></i><span>' + esc(c[0]) + '</span><b>' + money(c[1]) + ' · ' + pct(c[1] / total * 100) + '</b></div>').join('') + '</div>' + more + '</div>' +
    (picked.length ? groupHead(esc(cats[sel][0]), money(cats[sel][1])) + spendRows(key, picked) : '');
}
function weeklyCard(key, m) {
  const rows = weekRows(m);
  if (!rows.length) return '';
  const now = findWeek(today());
  const nowI = now && now.key === key ? now.i : null;
  const sel = finWeek != null && finWeek < rows.length ? finWeek : nowI != null ? nowI : rows.length - 1;
  const w = rows[sel];
  const spends = m.spends.filter(s => s.week === sel);
  const graf = finView === 'graficas';
  return '<section class="card wide c-week semana"><h3>Gasto semanal <button class="link" data-act="finView" data-v="' + (graf ? 'apuntar' : 'graficas') + '">' + (graf ? '‹ Lista' : 'Gráficas ›') + '</button></h3>' +
    '<div class="sem-tabs">' + rows.map(x => '<button class="sem-tab' + (x.i === sel ? ' on' : '') + '" data-act="finWeek" data-i="' + x.i + '">' +
      '<small>Sem. ' + (x.i + 1) + (x.i === nowI ? ' · hoy' : '') + '</small><b class="' + (x.left < 0 ? 'neg' : '') + '">' + money(x.left) + '</b></button>').join('') + '</div>' +
    '<div class="sem-big' + (w.left < 0 ? ' neg' : '') + '">' + money(w.left) + '</div>' +
    '<p class="note">' + (w.left < 0 ? 'Se ha pasado' : 'Le quedan') + ' · gastado ' + money(w.spent) + ' · ' + fmtShort(w.start) + ' a ' + fmtShort(addDays(w.start, 6)) + '</p>' +
    (graf ? weekCharts(key, spends) :
      (spends.length ? spendRows(key, spends) : '<div class="empty">Sin gastos esta semana.</div>') +
      '<button class="btn sem-add" data-act="finAddSpend" data-key="' + key + '" data-i="' + sel + '">+ Añadir gasto</button><button class="btn ghost sem-add" data-act="bizum">Me han hecho un Bizum</button>') +
    '<button type="button" class="btn ghost sem-add" data-act="finWeeks" data-key="' + key + '">Cambiar las semanas del mes</button></section>';
}
// Un color fijo para cada cosa, en toda la app y en las cuatro paletas (norma del 30-12-2026).
const COLOR_DE = [[/^gasto semanal|^d[ií]a a d[ií]a/i, 'hab'], [/^viajes/i, 'inv'], [/^pr[ée]stamo/i, 'h0'], [/ayuda a casa/i, 'sue'], [/coche|emergencia/i, 'aho'], [/^amazon/i, 'coc'], [/^lista de gastos/i, 'age'], [/^sobrante|^sin repartir/i, 'din']];
function colorDe(n) {
  const c = COLOR_DE.find(x => x[0].test(n || '')); if (c) return 'var(--' + c[1] + ')';
  // Las huchas que cree usted usan los dos colores libres, siempre el mismo para el mismo nombre.
  const otras = [...new Set(Object.keys(fin().pots).concat(...Object.values(fin().months).map(m => m.alloc.map(a => a.name))))].filter(x => !COLOR_DE.some(y => y[0].test(x))).sort();
  return 'var(--h' + (1 + Math.max(0, otras.indexOf(n)) % 2) + ')';
}
function splitSegs(m) {
  const t = totals(m);
  const segs = m.alloc.filter(a => a.amount > 0).map(a => ({ n: a.name, v: a.amount }));
  if (t.list > 0) segs.push({ n: 'Lista de gastos', v: t.list });
  if (t.rest > 0) segs.push({ n: 'Sobrante', v: t.rest });
  const total = sum(segs, s => s.v) || 1;
  segs.forEach(s => { s.p = s.v / total * 100; s.c = colorDe(s.n); });
  return segs;
}
const pct = p => (p < 10 ? Math.round(p * 10) / 10 : Math.round(p)).toString().replace('.', ',') + ' %';
const groupHead = (title, value) => '<div class="grp"><span>' + title + '</span>' + (value == null ? '' : '<b>' + value + '</b>') + '</div>';
function bigDonut(key) {
  const m = fin().months[key], segs = splitSegs(m), C = 2 * Math.PI * 80;
  let acc = 0;
  const circles = segs.map((s, i) => {
    const len = s.p / 100 * C, c = '<circle data-seg data-act="finSeg" data-i="' + i + '" data-n="' + esc(s.n) + '" data-v="' + esc(money(s.v)) + '" data-p="' + pct(s.p) + '" cx="110" cy="110" r="80" stroke="' + s.c +
      '" stroke-dasharray="' + Math.max(0.5, len - 1.5) + ' ' + C + '" stroke-dashoffset="' + (-acc) + '"/>';
    acc += len; return c;
  }).join('');
  return '<div class="big-donut" data-key="' + key + '"><div class="wheel"><svg viewBox="0 0 220 220"><g transform="rotate(-90 110 110)">' + circles + '</g></svg>' +
    '<div class="info"><small>Sueldo</small><b>' + money(m.salary) + '</b><small>Pase por una parte</small></div></div>' +
    '<div class="legend">' + segs.map((s, i) => '<div data-seg data-act="finSeg" data-i="' + i + '" data-n="' + esc(s.n) + '" data-v="' + esc(money(s.v)) + '" data-p="' + pct(s.p) + '"><i style="background:' + s.c + '"></i><span>' + esc(s.n) + '</span><b>' + money(s.v) + ' · ' + pct(s.p) + '</b></div>').join('') + '</div></div>';
}
// Ventana emergente encima de todo, con su desglose
function openPop(title, html) {
  closePop();
  const d = document.createElement('div');
  d.id = 'pop'; d.className = 'pop';
  d.innerHTML = '<div class="pop-box" role="dialog" aria-label="' + esc(title) + '"><div class="pop-head"><h2>' + esc(title) + '</h2><button type="button" class="icon-btn" data-act="closePop" aria-label="Cerrar">✕</button></div>' + html +
    '<button type="button" class="btn ghost pop-close" data-act="closePop">Cerrar</button></div>';
  d.addEventListener('click', e => { if (e.target === d) closePop(); });
  document.body.appendChild(d);
}
function closePop() { const d = document.getElementById('pop'); if (d) d.remove(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });
function segDetail(key, name) {
  const m = fin().months[key], t = totals(m), rows = [];
  const line = (n, v, cls) => '<div class="pop-row' + (cls ? ' ' + cls : '') + '"><span>' + n + '</span><b>' + money(v) + '</b></div>';
  let body = '', foot = '';
  if (name === 'Lista de gastos') {
    rows.push(groupRows('seg' + key, m.expenses.filter(e => e.amount), e => e.name, e => e.amount, e => line(esc(e.name) + (e.formula ? '<small>' + esc(e.formula) + '</small>' : ''), e.amount)));
    foot = line('Total', t.list, 'tot');
  } else if (name === 'Sobrante') {
    rows.push(line('Sueldo', m.salary));
    m.alloc.filter(a => a.amount > 0).forEach(a => rows.push(line('− ' + esc(a.name), a.amount)));
    rows.push(line('− Lista de gastos', t.list));
    if (Math.abs(m.restAdj || 0) >= 0.01) rows.push(line('Arrastres y ajustes de la hoja', m.restAdj));
    if (carryInfo(m).total) rows.push(line('Sobrante del mes anterior', carryInfo(m).total));
    if (netMove(m, 'fijos')) rows.push(line('Traspasos', netMove(m, 'fijos')));
    foot = line('Sobrante', t.rest, 'tot');
  } else {
    const a = m.alloc.find(x => x.name === name);
    if (a && isWeekly(a)) {
      const by = {}; m.spends.forEach(s => { const k = (onlyNums(s.note) ? '' : s.note) || s.cat || 'Sin tipo'; by[s.cat || k] = (by[s.cat || k] || 0) + s.amount; });
      Object.keys(by).sort((x, y) => by[y] - by[x]).forEach(k => rows.push(line(esc(k), by[k])));
      if (!rows.length) rows.push('<p class="note">Aún no hay gastos este mes.</p>');
      foot = line('Gastado en el mes', sum(m.spends, s => s.amount), 'tot') + line('Reparto del mes', a.amount);
    } else if (a) {
      const terms = (a.formula && typeof hojaTerms === 'function' && hojaTerms(a.formula)) || [];
      if (terms.length > 1) terms.forEach((v, i) => rows.push(line('Parte ' + (i + 1), v)));
      else rows.push(line(esc(name), a.amount));
      const x = xferAmt(key, a);
      if (x !== a.amount) { rows.push(line('− Mentoría (no es ahorro)', a.amount - x)); foot = line('A transferir', x, 'tot'); }
      else foot = line(noTransfer(a) ? 'Se cobra solo' : 'A transferir', a.amount, 'tot');
      const info = [a.where, a.note].filter(Boolean).join(' · ');
      if (info) foot += '<p class="note">' + esc(info) + '</p>';
      foot += (noTransfer(a) ? '' : '<p class="note">' + (a.done ? 'Hecho el ' + fmtShort(a.done.date) + '.' : 'Pendiente de transferir.') + '</p>');
    }
  }
  return '<div class="pop-body">' + rows.join('') + '</div>' + foot;
}
function showSeg(el) {
  const box = el.closest('.big-donut'); if (!box) return;
  box.querySelector('.info').innerHTML = '<small>' + esc(el.dataset.n) + '</small><b>' + esc(el.dataset.m || el.dataset.v) + '</b><small>' + esc(el.dataset.p) + ' ' + esc(el.dataset.of || 'del sueldo') + '</small>';
  box.querySelectorAll('[data-seg]').forEach(x => x.classList.toggle('on', x.dataset.i === el.dataset.i));
  box.classList.add('picked');
}
document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-seg]'); if (el) showSeg(el); });
document.addEventListener('change', e => {
  if (!e.target.classList || !e.target.classList.contains('cat')) return;
  const box = e.target.parentNode.querySelector('.newcat'), on = e.target.value === '__new';
  box.classList.toggle('hidden', !on); box.required = on; if (on) box.focus();
});
// Sumar varias transferencias: se eligen tocando las filas y Alfred suma
let sumMode = false, sumSel = {};
const sumAttr = (id, amt) => ' data-sid="' + id + '" data-amt="' + amt + '"' + (sumSel[id] != null ? ' data-sel="1"' : '');
const sumBtn = () => '<div class="btn-row" style="margin:6px 0"><button type="button" class="btn small ghost" data-act="finSumMode">' + (sumMode ? 'Dejar de sumar' : 'Sumar varias') + '</button></div>';
function updateSumBar() {
  let b = document.getElementById('sumbar');
  if (!sumMode) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'sumbar'; b.className = 'sumbar'; document.body.appendChild(b); }
  const ids = Object.keys(sumSel), tot = r2(ids.reduce((a, k) => a + sumSel[k], 0));
  b.innerHTML = '<span>' + (ids.length ? ids.length + (ids.length === 1 ? ' elegida' : ' elegidas') : 'Toque las que quiera sumar') + '</span><b>' + money(tot) + '</b>' +
    (ids.length ? '<button type="button" class="btn small" data-act="finSumDone">Completado</button>' : '') +
    '<button type="button" class="icon-btn" data-act="finSumClear" title="Cerrar" aria-label="Cerrar">×</button>';
}
document.addEventListener('click', e => {
  if (!sumMode) return;
  const r = e.target.closest && e.target.closest('.row.tx[data-sid]');
  if (!r || e.target.closest('[data-act="finSumMode"]')) return;
  e.stopPropagation(); e.preventDefault();
  const id = r.dataset.sid;
  if (sumSel[id] != null) { delete sumSel[id]; delete r.dataset.sel; } else { sumSel[id] = Number(r.dataset.amt) || 0; r.dataset.sel = '1'; }
  updateSumBar();
}, true);
window.addEventListener('hashchange', () => { if (sumMode) { sumMode = false; sumSel = {}; updateSumBar(); } });
function splitCard(key, m) {
  const t = totals(m), segs = splitSegs(m);
  let acc = 0;
  const stops = segs.map(s => { const a = acc; acc += s.p; return s.c + ' ' + a + '% ' + acc + '%'; });
  const doneList = m.alloc.filter(a => a.amount > 0 && !noTransfer(a)), done = doneList.filter(a => a.done);
  const pending = sum(doneList.filter(a => !a.done), a => xferAmt(key, a));
  return '<section class="card c-split"><h3>Reparto del sueldo <button class="icon-btn" data-act="finSalary" data-key="' + key + '" title="Cambiar sueldo">✎</button></h3>' +
    '<div class="donut-wrap zoom" data-act="finDonut" data-key="' + key + '" title="Ampliar"><div class="donut" style="background:conic-gradient(' + (stops.join(',') || '#3A3029 0 100%') + ')"><div><b>' + money(m.salary) + '</b><small>sueldo</small></div></div>' +
    '<div class="legend">' + segs.map(s => '<div><i style="background:' + s.c + '"></i><span>' + esc(s.n) + '</span><b>' + Math.round(s.p) + '%</b></div>').join('') + '</div></div>' +
    '<button class="btn small ghost" data-act="finDonut" data-key="' + key + '">Ampliar la rueda</button>' +
    groupHead('Reparto', money(t.alloc)) +
    '<p class="note">Marque ✓ cuando haya hecho cada transferencia. ' + done.length + ' de ' + doneList.length + ' hechas' + (pending ? ' · faltan ' + money(pending) : ' · todo hecho') + '.</p>' +
    sumBtn() + m.alloc.map(a => '<div class="row tx' + (a.done ? ' tx-done' : '') + '"' + (noTransfer(a) ? '' : sumAttr('a' + a.id, xferAmt(key, a))) + '>' + (noTransfer(a) ? '<span class="box" style="visibility:hidden"></span>' : '<span class="box" data-act="finTick" data-key="' + key + '" data-id="' + a.id + '">✓</span>') +
      '<span class="label" data-act="finEditAlloc" data-key="' + key + '" data-id="' + a.id + '">' + esc(a.name) +
      '<small class="sub">' + (a.done ? '<em>Hecho el ' + fmtShort(a.done.date) + (a.done.added ? ' · sumado al ahorro' : '') + '</em> · ' : '') + esc([a.where, a.note, a.formula, xferAmt(key, a) !== a.amount ? 'A transferir ' + money(xferAmt(key, a)) + ' (' + money(a.amount) + ' menos la mentoría)' : ''].filter(Boolean).join(' · ')) + '</small></span><span class="meta editable" data-act="finEditAlloc" data-key="' + key + '" data-id="' + a.id + '" title="Editar importe">' + money(xferAmt(key, a)) + '</span>' +
      addBtn('alloc', a.id, key) + '<button class="icon-btn del" data-act="finDel" data-key="' + key + '" data-list="alloc" data-id="' + a.id + '">×</button></div>').join('') +
    '<div style="margin-top:10px"><button class="btn small ghost" data-act="finAddAlloc" data-key="' + key + '">+ Apartado</button></div>' +
    '<div class="sum-line"><span>Sobrante del mes</span><b class="' + (t.rest < 0 ? 'neg' : '') + '">' + money(t.rest) + '</b></div>' +
    (Math.abs(m.restAdj || 0) >= 0.01 ? '<p class="note">Incluye ' + money(m.restAdj) + ' de arrastres y ajustes de la hoja.</p>' : '') +
    '</section>';
}
// Los fijos no se pagan solos: desde enero de 2027 llevan casilla, y sin marcar siguen en el banco.
const PAID_FROM = '2027-01';
const tickFijo = (key, e) => key >= PAID_FROM && e.kind === 'fijo';
const sinPagar = (key, e) => tickFijo(key, e) && !e.paid && !e.date;
const esSemifijo = e => /gasolin|gasoil|combustible/i.test(e.name || '');
function expenseCard(key, m) {
  const block = (kind, title, grp) => {
    const list = m.expenses.filter(e => grp ? e.group === grp : !e.group && e.kind === kind);
    return groupHead(title, money(sum(list, e => e.amount))) +
      (list.length ? groupRows('exp' + key + title, list, e => e.name, e => e.amount, e => '<div class="row' + (tickFijo(key, e) ? ' tx' + (sinPagar(key, e) ? '' : ' tx-done') : '') + '">' + (tickFijo(key, e) ? '<span class="box" data-act="finTickE" data-key="' + key + '" data-id="' + e.id + '">✓</span>' : '') + '<span class="label" data-act="finEditExp" data-key="' + key + '" data-id="' + e.id + '">' + esc(e.name) + (e.paid ? '<small class="sub"><em data-act="finPaidDate" data-key="' + key + '" data-id="' + e.id + '">Pagado el ' + fmtShort(e.paid) + ' · cambiar</em></small>' : '') + sumSub(e) + recNote(e) + (e.back && e.back.length ? '<small class="sub">' + esc(backText(e)) + '</small>' : '') + '</span>' +
        '<span class="meta editable" data-act="finEditExp" data-key="' + key + '" data-id="' + e.id + '" title="Editar importe">' + money(e.amount) + '</span>' + addBtn('expenses', e.id, key) + '<button class="icon-btn del" data-act="finDel" data-key="' + key + '" data-list="expenses" data-id="' + e.id + '">×</button></div>') : '<div class="empty">Nada.</div>');
  };
  return '<section class="card c-exp"><h3>Gastos fijos y libres <span class="count">' + money(totals(m).list) + '</span></h3>' +
    '<div class="rest-bar ' + (totals(m).rest < 0 ? 'neg' : '') + '"><span>Queda disponible</span><b>' + money(totals(m).rest) + '</b></div>' +
    '<button class="btn small" data-act="finAddExp" data-key="' + key + '">+ Gasto</button>' + block('fijo', 'Fijos') + block('libre', 'Variables y libres') + expGroups().filter(g => m.expenses.some(e => e.group === g)).map(g => block('libre', g, g)).join('') + '</section>';
}
const NOT_POTS = ['Gasto semanal', 'Préstamo', 'Ayuda a casa'];
const potAllocs = m => m.alloc.filter(a => !NOT_POTS.includes(a.name));
function savingsCard(key) {
  const f = fin(), m = f.months[key], year = key.slice(0, 4), given = {};
  finKeys().filter(k => k.startsWith(year) && k <= key).forEach(k => potAllocs(f.months[k]).forEach(a => { given[a.name] = r2((given[a.name] || 0) + a.amount); }));
  Object.keys(f.pots).forEach(n => { if (!(n in given)) given[n] = 0; });
  const total = sum(Object.values(f.pots), p => p.balance);
  return '<section class="card c-save"><h3>Ahorro <span class="count">' + money(total) + '</span></h3>' +
    Object.entries(given).map(([n, v]) => { const p = f.pots[n]; return '<div class="row"><span class="label" data-act="finPot" data-name="' + esc(n) + '">' + esc(n) +
      '<small class="sub">' + (p ? 'Saldo a ' + fmtShortY(p.date) + (p.formula ? ' · ' + esc(p.formula) : '') : 'Falta el saldo') + ' · repartido en ' + year + ': ' + money(v) + '</small></span>' +
      '<span class="balance' + (p ? '' : ' empty-b') + '" data-act="finPot" data-name="' + esc(n) + '">' + (p ? money(p.balance) : 'Poner saldo') + '</span>' + addBtn('pot', n) + '</div>'; }).join('') +
    '<p class="note" style="margin:12px 0 0">El saldo sube solo al marcar ✓ en el reparto.</p></section>';
}

/* ---------- Préstamo ---------- */
// Cuotas que faltan para pagar L con cuota P e interés mensual i.
const monthsToPay = (L, P, i) => L <= 0 ? 0 : i === 0 ? L / P : i * L >= P ? Infinity : -Math.log(1 - i * L / P) / Math.log(1 + i);
function simulate(loan, extra) {
  const L = loan.left, P = loan.payment, i = loan.tin / 1200;
  const X = Math.min(extra, L), L2 = L - X;
  const n0 = monthsToPay(L, P, i);
  if (!isFinite(n0)) return null;
  const interest0 = P * n0 - L;
  const n1 = monthsToPay(L2, P, i);
  const P2 = P * L2 / L;
  // Sin comisión confirmada, uso el máximo legal: 1 % (0,5 % si queda un año o menos).
  const rate = loan.fee != null ? loan.fee : n0 > 12 ? 1 : 0.5;
  const fee = X * rate / 100;
  return { X, fee, rate, n0, interest0,
    short: { months: n0 - n1, saved: interest0 - (P * n1 - L2) - fee },
    lower: { payment: P2, less: P - P2, saved: interest0 - (P2 * n0 - L2) - fee } };
}
const monthsText = n => n < 1 ? 'unos ' + Math.round(n * 30) + ' días' : (Math.round(n * 10) / 10).toString().replace('.', ',') + ' meses';
let finSim = '';
function suggestions(key, loan) {
  const m = fin().months[key], out = [];
  const rest = Math.floor(totals(m).rest);
  if (rest >= 10) out.push({ label: 'El sobrante de ' + monthLabel(key).toLowerCase(), x: rest });
  if (m.extra) { const q = Math.floor(m.extra.income - sum(m.extra.items, i => i.amount)); if (q >= 10) out.push({ label: 'Lo que queda de la paga extra', x: q }); }
  return out.map(o => ({ label: o.label, x: Math.min(o.x, Math.floor(loan.left)), r: simulate(loan, o.x) })).filter(o => o.r);
}
function loanCard(key) {
  const loan = fin().loan, ready = loan.left > 0 && loan.payment > 0 && loan.tin != null;
  const paid = loan.initial > 0 && loan.left != null ? loan.initial - loan.left : null;
  const stat = (l, v) => '<div class="stat"><small>' + l + '</small><b>' + v + '</b></div>';
  let h = '<section class="card wide c-loan"><h3>' + esc(loan.name) + ' <button class="icon-btn" data-act="finLoan" title="Editar">✎</button></h3>' +
    '<div class="stats">' + stat('Pendiente', loan.left == null ? '—' : money(loan.left)) + stat('Cuota al mes', loan.payment ? money(loan.payment) : '—') +
    stat('Fecha final', loan.end ? fmtShortY(loan.end) : '—') + stat('Interés (TIN)', loan.tin == null ? 'Falta' : String(loan.tin).replace('.', ',') + ' %') +
    stat('Comisión por adelantar', loan.fee == null ? 'Sin confirmar' : String(loan.fee).replace('.', ',') + ' %') +
    (loan.initial ? stat('Capital inicial', money(loan.initial)) : '') + (loan.opened ? stat('Abierto el', fmtShortY(loan.opened)) : '') + '</div>' +
    (paid != null ? '<div class="progress"><div style="width:' + Math.max(2, paid / loan.initial * 100) + '%"></div></div><p class="note">Ya ha amortizado ' + money(paid) + ' (' + pct(paid / loan.initial * 100) + ').</p>' : '') +
    (loan.date ? '<p class="note">Datos a ' + fmtShortY(loan.date) + '.</p>' : '');
  if (!ready) return h + '<p class="note warn-note">Para simular cuánto se ahorra al adelantar dinero, falta el interés (TIN). Está en el contrato o en la app del banco.</p>' +
    '<button class="btn small" data-act="finLoan">Completar datos</button></section>';
  const base = simulate(loan, 0);
  if (!base) return h + '<p class="note warn-note">Con ese interés la cuota no llega a cubrir los intereses. Revise las cifras.</p></section>';
  const endCalc = loan.end ? addMonths(loan.date, Math.ceil(base.n0)) : null;
  if (endCalc && Math.abs(diffDays(loan.end, endCalc)) > 75) h += '<p class="note warn-note">Con estas cifras acabaría hacia ' + fmtShortY(endCalc) + ', no el ' + fmtShortY(loan.end) + '. Revise el TIN o la cuota.</p>';
  h += '<p class="note">Intereses que quedan por pagar (estimación): <b>' + money(base.interest0) + '</b></p>' +
    '<p class="note">Hoy acabaría hacia <b>' + fmtShortY(addMonths(loan.date || today(), Math.ceil(base.n0))) + '</b>.</p>' +
    '<button class="btn" data-act="finLab">🧪 Probar un adelanto en Gráficos</button>';
  return h + '<p class="note" style="margin-top:10px">Son cuentas orientativas, no asesoramiento financiero. El banco da la cifra exacta. Al adelantar de verdad, actualice lo pendiente con ✎.</p></section>';
}
const TYPE_TXT = { ahorro: 'Suma a su ahorro', gasto: 'Ya gastado', ninguno: 'Sigue en el banco' };
function destField(cur) {
  return field('Categoría', '<select class="input" name="dest"><option value="">Sin categoría (sigue en el banco)</option>' +
    extraCats().map(c => '<option' + (c.name === cur ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>',
    'Decide a qué ahorro suma el ✓ y si cuenta como gastado.');
}
function catsModal() {
  const rowH = (c, n) => '<div class="field"><div style="display:flex;gap:6px;align-items:center">' +
    '<input class="input" name="cn' + n + '" value="' + esc(c.name) + '" placeholder="Nombre nuevo"' + (c.fixed ? ' readonly' : '') + ' style="flex:1">' +
    (c.fixed ? '<span class="hint">' + TYPE_TXT.ahorro + '</span>' :
      '<select class="input" name="ct' + n + '" style="flex:1">' + Object.keys(TYPE_TXT).map(t => '<option value="' + t + '"' + (t === c.type ? ' selected' : '') + '>' + TYPE_TXT[t] + '</option>').join('') + '</select>' +
      '<label class="hint"><input type="checkbox" name="cd' + n + '"> Quitar</label>') + '</div></div>';
  const cats = extraCats();
  openModal('Categorías de la paga extra', cats.map(rowH).join('') + rowH({ name: '', type: 'ahorro' }, cats.length) +
    '<p class="note">Las tres primeras (Amazon, Viajes, Emergencias / coche) no se pueden cambiar. En la última fila vacía añade una nueva.</p>', fd => {
    const f = fin(), old = extraCats(), out = [];
    old.forEach((c, n) => {
      if (c.fixed) { out.push(c); return; }
      const name = String(fd.get('cn' + n) || '').trim();
      if (fd.get('cd' + n) || !name) { fin().months && Object.values(f.months).forEach(m => (m.extra ? m.extra.items : []).forEach(i => { if (destOf(i) === c.name) i.dest = ''; })); return; }
      if (name !== c.name) {
        Object.values(f.months).forEach(m => (m.extra ? m.extra.items : []).forEach(i => { if (destOf(i) === c.name) { i.dest = name; if (i.done && i.done.pot === c.name) i.done.pot = name; } }));
        if (f.pots[c.name] && !f.pots[name]) { f.pots[name] = f.pots[c.name]; delete f.pots[c.name]; }
      }
      out.push({ name, type: String(fd.get('ct' + n)) });
    });
    const nn = String(fd.get('cn' + old.length) || '').trim();
    if (nn && !out.some(c => c.name === nn)) out.push({ name: nn, type: String(fd.get('ct' + old.length) || 'ahorro') });
    f.extraCats = out; save(); render();
  });
}
function extraCard(key, m) {
  if (!m.extra) return '';
  const used = sum(m.extra.items, i => i.amount);
  const tk = m.extra.items.filter(i => i.amount > 0 && !noExtraTick(i)), pend = sum(tk.filter(i => !i.done), i => i.amount);
  return '<section class="card c-extra"><h3>Paga extra <span class="count">' + money(m.extra.income) + '</span></h3>' +
    (tk.length ? '<p class="note">Marque ✓ cuando haya hecho cada envío. ' + tk.filter(i => i.done).length + ' de ' + tk.length + ' hechos' + (pend ? ' · faltan ' + money(pend) : ' · todo hecho') + '.</p>' : '') +
    sumBtn() + m.extra.items.map(i => '<div class="row tx' + (i.done ? ' tx-done' : '') + '"' + sumAttr('x' + i.id, i.amount) + '>' + (noExtraTick(i) ? '' : '<span class="box" data-act="finTickX" data-key="' + key + '" data-id="' + i.id + '">✓</span>') + '<span class="label" data-act="finEditExtra" data-key="' + key + '" data-id="' + i.id + '">' + esc(i.name) + sumSub(i) + (i.back && i.back.length ? '<small class="sub">' + esc(backText(i)) + '</small>' : '') + (destOf(i) ? '<small class="sub">Categoría: ' + esc(destOf(i)) + '</small>' : '<small class="sub">Sin categoría</small>') + (i.done ? '<small class="sub"><em>Hecho el ' + fmtShort(i.done.date) + (i.done.added ? ' · sumado al ahorro' : '') + '</em></small>' : '') + '</span><span class="meta editable" data-act="finEditExtra" data-key="' + key + '" data-id="' + i.id + '" title="Editar importe">' + money(i.amount) + '</span>' + addBtn('extra', i.id, key) +
      '<button class="icon-btn del" data-act="finDel" data-key="' + key + '" data-list="extra" data-id="' + i.id + '">×</button></div>' + (noExtraTick(i) || !extraPot(i) ? '<div class="bk-cc">' + partsView(i) + '<button class="bk-chip" data-act="finParts" data-key="' + key + '" data-id="' + i.id + '">' + (i.parts && i.parts.length ? 'Cambiar' : '+ Cachos') + '</button></div>' : '')).join('') +
    '<div style="margin-top:10px"><button class="btn small ghost" data-act="finAddExtra" data-key="' + key + '">+ Destino</button> <button class="btn small ghost" data-act="finExtraCats">Categorías</button></div>' +
    (netMove(m, 'extra') ? '<p class="note">Traspasos: ' + money(netMove(m, 'extra')) + '</p>' : '') +
    '<div class="sum-line"><span>Queda</span><b>' + money(extraLeft(m)) + '</b></div></section>';
}
const catColor = c => c === 'Sin tipo' ? '#8C7D6B' : FIN_COLORS[Math.max(0, fin().cats.indexOf(c)) % FIN_COLORS.length];
function byCat(spends) {
  const o = {};
  spends.forEach(s => { const c = s.cat || 'Sin tipo'; o[c] = r2((o[c] || 0) + s.amount); });
  return Object.entries(o).sort((a, b) => b[1] - a[1]);
}
// Observaciones generales de presupuesto. Solo usan cifras del usuario.
function insights(key) {
  const f = fin(), m = f.months[key], t = totals(m), rows = weekRows(m), out = [];
  const add = (ic, txt) => out.push({ ic, txt });
  const name = monthLabel(key).split(' ')[0].toLowerCase();
  const diff = r2((m.weekBudget || 0) - t.spent);
  if (diff < 0) add('⚠️', 'El día a día supera el presupuesto de ' + name + ' en ' + money(-diff) + '. Pruebe a fijar un tope por semana y revise el tipo de gasto más alto.');
  else if (key < today().slice(0, 7) && diff >= 5) add('✅', 'Sobraron ' + money(diff) + ' del día a día. Puede pasarlos a un apartado antes de que se gasten solos.');
  const per = m.weeks.length ? m.weekBudget / m.weeks.length : 0;
  const over = rows.filter(w => w.spent > per + 0.005);
  if (over.length) add('📆', over.length + ' ' + plural(over.length, 'semana gastó', 'semanas gastaron') + ' más de ' + money(per) + '. La mayor: semana ' + (over.sort((a, b) => b.spent - a.spent)[0].i + 1) + ', con ' + money(over[0].spent) + '.');
  const cats = byCat(m.spends).filter(c => c[0] !== 'Sin tipo');
  if (cats.length && t.spent > 0 && cats[0][1] / t.spent >= 0.35) add('🔎', cats[0][0] + ' se lleva el ' + pct(cats[0][1] / t.spent * 100) + ' del día a día. Es donde un recorte se nota más.');
  const prev = finKeys().filter(k => k < key).slice(-3);
  cats.forEach(([c, v]) => {
    const past = prev.map(k => sum(f.months[k].spends.filter(s => s.cat === c), s => s.amount)).filter(x => x > 0);
    if (past.length) { const avg = sum(past) / past.length; if (v > avg * 1.25 && v - avg >= 15) add('📈', c + ': ' + money(v) + ', frente a una media de ' + money(avg) + '.'); }
  });
  if (prev.length) { const avg = sum(prev, k => totals(f.months[k]).list) / prev.length; if (t.list > avg * 1.15 && t.list - avg >= 30) add('🧾', 'La lista de gastos suma ' + money(t.list) + ', ' + money(t.list - avg) + ' más que la media reciente. Mire si hay algo que no repetir.'); }
  const loan = sum(m.alloc.filter(a => a.name === 'Préstamo'), a => a.amount), pots = sum(potAllocs(m), a => a.amount);
  if (m.salary > 0) { const r = (pots + loan) / m.salary * 100; add(r >= 20 ? '💪' : '💡', 'Aparta el ' + pct(r) + ' del sueldo a apartados y préstamo. La guía general 50/30/20 propone al menos un 20 % para ahorro y deudas.'); }
  const cushion = f.pots['Emergencias / coche'];
  const base = r2(sum(m.expenses.filter(e => e.kind === 'fijo'), e => e.amount) + loan + sum(m.alloc.filter(a => a.name === 'Ayuda a casa'), a => a.amount) + (m.weekBudget || 0));
  if (cushion && base > 0 && cushion.balance < base * 3) add('🧯', 'Su colchón de coche y emergencias (' + money(cushion.balance) + ') cubre ' + (Math.round(cushion.balance / base * 10) / 10).toString().replace('.', ',') + ' meses de lo básico (' + money(base) + '). La guía general es de 3 a 6 meses, y suele ir antes que adelantar deuda.');
  if (t.rest >= 10) add('💰', 'Quedan ' + money(t.rest) + ' de sobrante. Decida su destino: gastos fijos, colchón o préstamo.');
  if (t.rest < 0) add('⚠️', 'El reparto y la lista superan el sueldo en ' + money(-t.rest) + '. Baje algún apartado o un gasto libre.');
  const open = m.alloc.filter(a => a.amount > 0 && !a.done && !noTransfer(a));
  if (key >= (f.firstMonth || key) && open.length) add('⏳', 'Sin marcar: ' + open.map(a => a.name).join(', ') + '.');
  return out;
}
function summaryCard(key) {
  const m = fin().months[key], t = totals(m), rows = weekRows(m), cats = byCat(m.spends);
  const stat = (l, v, c) => '<div class="stat"><small>' + l + '</small><b class="' + (c || '') + '">' + v + '</b></div>';
  const maxW = Math.max(1, ...rows.map(w => w.spent));
  const unused = fin().cats.filter(c => !BASE_CATS.includes(c) && !Object.values(fin().months).some(x => x.spends.some(s => s.cat === c)));
  return '<section class="card wide c-sum" id="resumen"><h3>Resumen de ' + monthLabel(key).toLowerCase() + (key >= today().slice(0, 7) ? ' <span class="pill soon">mes en curso</span>' : '') + '</h3>' +
    '<div class="stats">' + stat('Sueldo', money(m.salary)) + stat('Apartados y préstamo', money(t.alloc - (m.weekBudget || 0))) + stat('Lista de gastos', money(t.list), 't-list') +
    stat('Día a día', money(t.spent) + ' de ' + money(m.weekBudget), 't-day') + stat('Sobrante', money(t.rest), t.rest < 0 ? 'neg' : '') + '</div>' +
    groupHead('Cada semana', null) +
    rows.map(w => '<div class="wk-row"><span class="cn">Sem. ' + (w.i + 1) + ' · ' + fmtShort(w.start) + '</span><span class="cb"><span style="width:' + (w.spent / maxW * 100) + '%">' +
      byCat(m.spends.filter(s => s.week === w.i)).map(([c, v]) => '<i style="flex:' + v + ';background:' + catColor(c) + '" data-act="finTip" data-tip="' + esc('Sem. ' + (w.i + 1) + ' · ' + c + ': ' + money(v)) + '"></i>').join('') + '</span></span><span class="cv">' + money(w.spent) + '</span></div>').join('') +
    groupHead('En qué se ha ido el día a día', money(t.spent)) +
    (cats.length ? cats.map(([c, v]) => '<div class="wk-row" data-act="finTip" data-tip="' + esc(c + ': ' + money(v) + ' · ' + pct(v / (t.spent || 1) * 100)) + '"><span class="cn"><i class="dot-c" style="background:' + catColor(c) + '"></i>' + esc(c) + '</span><span class="cb"><span style="width:' + (v / cats[0][1] * 100) + '%"><i style="flex:1;background:' + catColor(c) + '"></i></span></span><span class="cv">' + money(v) + ' · ' + pct(v / (t.spent || 1) * 100) + '</span></div>').join('') : '<div class="empty">Sin gastos este mes.</div>') +
    (cats.some(c => c[0] === 'Sin tipo') ? '<p class="note">«Sin tipo» son gastos antiguos o sin clasificar. Toque uno en su semana para ponerle tipo.</p>' : '') +
    (unused.length ? '<p class="note">Tipos suyos sin usar: ' + unused.map(c => '<button class="link" data-act="finCatDel" data-name="' + esc(c) + '">' + esc(c) + ' ×</button>').join(' ') + '</p>' : '') +
    groupHead('Observaciones de Alfred', null) +
    insights(key).map(o => '<div class="alert"><span class="ic">' + o.ic + '</span><span>' + esc(o.txt) + '</span></div>').join('') +
    '<p class="note" style="margin:10px 0 0">Son pautas generales de presupuesto, no asesoramiento financiero. Usted decide.</p></section>';
}
let finYearKey = null, finDet = null;
// Globo con la cifra, al pasar o tocar.
function showTip(el) {
  let t = document.getElementById('tip');
  if (!t || !t.classList) return;
  const r = el.getBoundingClientRect();
  t.textContent = el.dataset.tip; t.classList.add('show');
  t.style.left = Math.max(8, Math.min(window.innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2)) + 'px';
  t.style.top = Math.max(8, r.top - t.offsetHeight - 8) + 'px';
}
const hideTip = () => { const t = document.getElementById('tip'); if (t && t.classList) t.classList.remove('show'); };
document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) showTip(el); else hideTip(); });
document.addEventListener('scroll', hideTip, true);
window.addEventListener('hashchange', hideTip);
// Todo el sueldo del mes. Lo apartado a otra cuenta es ahorro, salvo préstamo, ayuda y mentoría.
const MENTOR_FROM = '2026-02', MENTOR_END = '2027-01';
// La cuota sale de la nota del apartado (dato privado); vale para todos los meses de la mentoría.
function mentorFee() {
  for (const m of Object.values(fin().months)) for (const a of m.alloc) {
    const f = /mentor[ií]a/i.test(a.note || '') && /(\d+(?:,\d+)?)\s*€/.exec(a.note);
    if (f) return { name: a.name, amount: Number(f[1].replace(',', '.')) };
  }
  return null;
}
// Lo que de verdad se transfiere: en los meses de mentoría, el apartado sin la cuota.
const xferAmt = (key, a) => {
  const fee = key >= MENTOR_FROM && key <= MENTOR_END ? mentorFee() : null;
  return fee && a.name === fee.name ? r2(a.amount - Math.min(fee.amount, a.amount)) : a.amount;
};
// Lo que DEBERÍA haber hoy en Santander: sueldo, menos lo ya sacado (préstamo, cuota de mentoría,
// transferencias marcadas como hechas, lista de gastos y gasto semanal anotado).
// Transferencias del mes sin marcar: ese dinero sigue en el banco aunque empiece otro mes.
function sinHacer(key) {
  const m = fin().months[key], out = [];
  if (!m) return out;
  m.alloc.forEach(a => { const v = xferAmt(key, a); if (v > 0 && !a.done && !noTransfer(a)) out.push({ list: 'alloc', id: a.id, name: a.name, amount: v }); });
  (m.extra ? m.extra.items : []).forEach(i => { if (i.amount > 0 && !i.done && !noExtraTick(i)) out.push({ list: 'extra', id: i.id, name: i.name, amount: i.amount }); });
  return out;
}
// Meses anteriores que dejaron algo sin hacer (desde el primer mes que lleva Alfred).
const mesesSinHacer = key => key < CARRY_FROM ? [] : finKeys().filter(k => k < key && k >= (fin().firstMonth || CARRY_FROM) && sinHacer(k).length);
function santanderParts(key) {
  const m = fin().months[key];
  if (!m) return null;
  // Antes del día 1 aún manda el mes viejo: se le resta lo ya gastado del nuevo.
  const old = addMonths(key + '-01', -1).slice(0, 7);
  if (today() < key + '-01' && fin().months[old]) {
    const p = santanderParts(old), ya = r2(totals(m).spent + sum(m.expenses.filter(e => (e.date && e.date <= today()) || (tickFijo(key, e) && e.paid)), e => e.amount)),
      env = r2(sum(m.alloc.filter(a => a.done && !noTransfer(a)), a => xferAmt(key, a)) + sum(m.extra ? m.extra.items.filter(i => i.done && !noExtraTick(i)) : [], i => i.amount));
    p.rows.push(['Ya gastado de ' + monthLabel(key).toLowerCase(), -ya], ['Transferencias de ' + monthLabel(key).toLowerCase() + ' ya hechas', -env]); p.total = r2(p.total - ya - env);
    return p;
  }
  const fee = key >= MENTOR_FROM && key <= MENTOR_END ? mentorFee() : null;
  let loan = 0, mentor = 0, done = 0, pend = 0;
  m.alloc.forEach(a => {
    if (isWeekly(a)) return;
    if (/^pr[ée]stamo/i.test((a.name || '').trim())) { loan += a.amount; return; }
    if (fee && a.name === fee.name) mentor += Math.min(fee.amount, a.amount);
    if (a.done) done += xferAmt(key, a); else pend += xferAmt(key, a);
  });
  const t = totals(m), ex = m.extra;
  const exDone = ex ? sum(ex.items.filter(i => i.done && !noExtraTick(i)), i => i.amount) : 0;
  const gifts = ex ? sum(ex.items.filter(noExtraTick), i => i.amount) : 0;
  const rows = [
    ['Sueldo', m.salary],
    ['Ajustes y sobrante de la hoja', m.restAdj || 0],
    ['Sobrante del mes anterior', carryInfo(m).total],
    ['Saldo semanal del mes anterior', carryInfo(m).on ? carryInfo(m).week : m.carry || 0],
    ...mesesSinHacer(key).map(k => ['Transferencias de ' + monthLabel(k).toLowerCase() + ' sin hacer', sum(sinHacer(k), x => x.amount)]),
    ...finKeys().filter(k => k <= key && fin().months[k].bankAdj).map(k => [(fin().months[k].bankAdj.v < 0 ? 'Falta, según el banco' : 'Sin repartir, según el banco') + ' (' + monthLabel(k).toLowerCase() + ')', fin().months[k].bankAdj.v]),
    ['Pasado a Trade Republic con el botón', r2(-sum(sanMovs(key), x => x.amount))],
    ['Pagos del banco aún sin apuntar', r2(sum(finKeys().filter(k => k <= key), k => sum(bankLate(k, k < key), x => x.a)))],
    ['Paga extra: lo que sigue en el banco', ex ? r2(ex.income - exDone - gifts) : 0],
    ['Sueldo nuevo, ya cobrado', cobradoHoy(key)],
    ['Sueldo aún sin cobrar', m.sinCobrar && today() <= addDays(key + '-01', 6) ? -m.salary : 0],
    ['Préstamo (sale a primeros de mes)', -loan],
    ['Cuota de mentoría', -mentor],
    ['Transferencias ya marcadas ✓', -done],
    ['Gastos de la lista', -t.list],
    ['Fijos aún sin marcar como pagados', r2(sum(finKeys().filter(k => k <= key), k => sum(fin().months[k].expenses.filter(e => sinPagar(k, e)), e => e.amount)))],
    ['Gastos del día a día ya apuntados', -t.spent]
  ];
  apartaPrestamo(rows, key);
  return { rows, total: r2(sum(rows, r => r[1])), pend: r2(pend), weekly: r2(sum(m.alloc.filter(isWeekly), a => a.amount)) };
}
/* 30-12-2026 (alfred-102): el sueldo suele entrar antes del día 1. «Ya he cobrado» lo cuenta desde ese momento.
   El día 1 manda ya el mes nuevo, con su sueldo, y esto deja de sumar. */
/* alfred-109: si el mes nuevo trae la nómina redondeada (1.000) y la anterior tenía céntimos (1.000,31), mandan los céntimos. */
function sueldoSig(key) {
  const m = fin().months[key], n = fin().months[addMonths(key + '-01', 1).slice(0, 7)];
  if (n && n.salary > 0 && Number.isInteger(n.salary) && !Number.isInteger(m.salary) && Math.abs(m.salary - n.salary) < 1) {
    if (m.cobrado && Math.abs(m.cobrado.v - n.salary) < 1) m.cobrado.v = m.salary;
    n.salary = m.salary; save();
  }
  return (n && n.salary) || m.salary || 0;
}
const puedeCobrar = key => { const n = addMonths(key + '-01', 1); return !!fin().months[key] && today() >= addDays(n, -10) && today() < n && sueldoSig(key) > 0; };
function cobradoHoy(key) {
  const m = fin().months[key], c = m && m.cobrado, n = addMonths(key + '-01', 1);
  // Desde el día 1 lo cuenta ya el mes nuevo, si está creado
  if (!c || (today() >= n && fin().months[n.slice(0, 7)])) return 0;
  // Si el extracto ya traía ese ingreso, ya está sumado
  return (m.bankLate || []).some(x => x.a > 0 && Math.abs(x.a - c.v) <= c.v * 0.3) ? 0 : c.v;
}
ACTIONS.finCobrado = async el => {
  const key = el.dataset.key, m = fin().months[key]; if (!m) return;
  const n = fin().months[addMonths(key + '-01', 1).slice(0, 7)];
  if (m.cobrado) delete m.cobrado;
  else {
    const v = sueldoSig(key);
    if (!await pregunta('¿Ha entrado ya el sueldo de ' + money(v) + '?\nSe suma a lo que debería haber en Santander.', { si: 'Sí, ha entrado' })) return;
    m.cobrado = { v, d: today() };
    if (n) delete n.sinCobrar;
  }
  save(); render(); toast(m.cobrado ? 'Sueldo contado' : 'Sueldo quitado');
};
/* 30-12-2026 (alfred-103): Alfred pregunta cuando supone que ha cobrado. La nómina entra el último día laborable
   del mes; si el día 1 cae en lunes, ese lunes. Pregunta una vez al día, hasta una semana después del 1. */
const diaSemana = f => new Date(f + 'T12:00:00').getDay();
function diaCobro(n) { if (diaSemana(n) === 1) return n; let x = addDays(n, -1); while (diaSemana(x) % 6 === 0) x = addDays(x, -1); return x; }
function cobroPendiente() {
  const uno = today().slice(0, 7) + '-01';
  for (const n of [uno, addMonths(uno, 1)]) {
    if (today() < diaCobro(n) || today() > addDays(n, 6)) continue;
    const key = addMonths(n, -1).slice(0, 7), m = fin().months[key]; if (!m || m.cobrado) continue;
    const v = sueldoSig(key); if (!(v > 0) || (m.bankLate || []).some(x => x.a > 0 && Math.abs(x.a - v) <= v * 0.3)) continue;
    return { key, n, v };
  }
  return null;
}
/* alfred-108: el día solo cuenta como preguntado si él contesta. Si había una ventana abierta, lo reintenta.
   Al abrir «ver desglose» pregunta siempre. */
const COBRO_KEY = 'alfred_preg_cobro2';
let cobroVisto = '';
async function preguntaCobro(siempre) {
  const c = cobroPendiente(), modal = document.getElementById('modal');
  if (!c || document.querySelector('.v-dlg') || (!siempre && (localStorage.getItem(COBRO_KEY) === today() || cobroVisto === today() || (modal && !modal.classList.contains('hidden'))))) return;
  cobroVisto = today();
  const r = await elige('¿Ha cobrado ya?\nEspero una nómina de ' + money(c.v) + '.', [['si', 'Sí, ha entrado'], ['no', 'Todavía no']]);
  if (!r) return;
  localStorage.setItem(COBRO_KEY, today());
  const m = fin().months[c.key], n = fin().months[c.n.slice(0, 7)];
  if (r === 'si') { m.cobrado = { v: c.v, d: today() }; if (n) delete n.sinCobrar; }
  else if (n && today() >= c.n) n.sinCobrar = true; // el mes nuevo ya cuenta el sueldo: se quita hasta que entre
  else return;
  save(); render(); toast(r === 'si' ? 'Sueldo contado' : 'Mañana le vuelvo a preguntar');
}
setTimeout(() => preguntaCobro(), 5000);
setInterval(() => preguntaCobro(), 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => preguntaCobro(), 3000); });
// El mes que manda hoy en el banco: el último que ya ha empezado, aunque su primera semana cuente en el anterior.
const mesBanco = key => finKeys().filter(k => k + '-01' <= today()).pop() || key;
// Traspasos de Santander a una hucha hechos con el botón, hasta el final de ese mes
const sanMovs = key => ((S.trade || {}).movs || []).filter(x => x.san && x.date && x.date.slice(0, 7) <= key);
/* 31-12-2026 (alfred-107): lo que Trade Republic le prestó entra sin apuntar y quedaba dentro de «según el banco».
   Se reconoce por un ingreso con «préstamo» en el concepto, del mismo importe que un traspaso de vuelta hecho con el botón. */
function apartaPrestamo(rows, key) {
  let banco = []; try { banco = JSON.parse(localStorage.getItem('alfred_banco')) || []; } catch (e) { /* sin movimientos guardados */ }
  const usados = new Set();
  sanMovs(key).forEach(x => {
    if (!x.prestado) {
      const i = banco.findIndex((r, n) => !usados.has(n) && Math.abs(r[1] - x.amount) < 0.005 && /pr[eé]stamo/i.test(r[2] || '') && r[0] <= x.date && r[0] >= addDays(x.date, -60));
      if (i < 0) return;
      usados.add(i); x.prestado = banco[i][0]; // queda guardado: el otro aparato no tiene los movimientos del banco
    }
    const k = finKeys().find(k => k <= key && fin().months[k].bankAdj && fin().months[k].bankAdj.date >= x.prestado);
    if (!k) return;
    const fin_ = ' (' + monthLabel(k).toLowerCase() + ')', j = rows.findIndex(r => /según el banco/.test(r[0]) && r[0].endsWith(fin_));
    if (j < 0) return;
    const v = r2(rows[j][1] - x.amount);
    rows.splice(j, 1, ['Me lo prestó Trade Republic (entró el ' + fmtShort(x.prestado) + ')', x.amount], [(v < 0 ? 'Falta, según el banco' : 'Sin repartir, según el banco') + fin_, v]);
  });
}
// Movimientos del final del extracto que son de la primera semana del mes siguiente y nadie ha apuntado todavía
function bankLate(key, onlyOut) {
  const l = fin().months[key].bankLate || [], nk = addMonths(key + '-01', 1).slice(0, 7), n = fin().months[nk]; if (!l.length) return [];
  const noted = n ? n.spends.concat(n.expenses.filter(e => today() >= nk + '-01' || (e.date && e.date <= today()))).map(x => r2(x.amount + sum(x.back || [], b => b.amount))) : [];
  // Desde el día 1, el préstamo y la mentoría del mes nuevo ya se restan solos. Y las transferencias, al marcarlas
  const fixed = [], sent = [];
  if (n && today() >= nk + '-01') n.alloc.forEach(a => {
    if (/^pr[ée]stamo/i.test((a.name || '').trim())) fixed.push(a.amount);
    else if (!isWeekly(a)) { if (a.amount - xferAmt(nk, a) > 1) fixed.push(r2(a.amount - xferAmt(nk, a))); if (a.done) sent.push({ amt: xferAmt(nk, a), used: false }); }
  });
  return l.filter(x => {
    if (x.a > 0) return !onlyOut;
    let j = noted.findIndex(v => Math.abs(v + x.a) < 0.06); if (j >= 0) { noted.splice(j, 1); return false; }
    j = fixed.findIndex(v => Math.abs(v + x.a) <= Math.max(1, v * 0.01)); if (j >= 0) { fixed.splice(j, 1); return false; }
    const h = sent.length && typeof repSubset === 'function' && repSubset(sent.filter(s => !s.used), -x.a, 0.5, 6, true); if (h) { h.forEach(s => { s.used = true; }); return false; }
    return true;
  });
}
// Lo que debería haber hoy: antes del día 1, también cuenta lo ya gastado del mes nuevo
function santanderHoy(key) {
  const k = mesBanco(key), n = addMonths(k + '-01', 1).slice(0, 7);
  return santanderNow(today() < n + '-01' && fin().months[n] ? n : k);
}
function santanderNow(key) { const p = santanderParts(key); return p ? p.total : null; }
function santanderInfo(key) {
  const p = santanderParts(key);
  return p.rows.filter(r => r[1]).map(r => '<div class="row"><span class="label">' + r[0] + '</span><span class="meta ' + (r[1] < 0 ? 'neg' : '') + '">' + money(r[1]) + '</span></div>').join('') +
    '<div class="row"><span class="label"><b>Debería haber</b></span><span class="meta"><b>' + money(p.total) + '</b></span></div>' +
    '<p class="note">Dentro de esa cifra: ' + money(p.weekly) + ' de gasto semanal del mes entero (menos lo apuntado) y ' + money(p.pend) + ' de transferencias aún sin marcar.</p>';
}
function monthParts(k) {
  const m = fin().months[k], t = totals(m);
  const fee = k >= MENTOR_FROM && k <= MENTOR_END ? mentorFee() : null;
  const withNote = fee && m.alloc.find(a => a.name === fee.name);
  const mentor = withNote ? Math.min(fee.amount, withNote.amount) : 0;
  const savings = potAllocs(m).map(a => ({ name: a.name, amount: r2(a.amount - (a === withNote ? mentor : 0)) })).filter(a => a.amount);
  const paid = m.alloc.filter(a => a.name === 'Préstamo' || a.name === 'Ayuda a casa').map(a => ({ name: a.name, amount: a.amount })).filter(a => a.amount);
  if (mentor) paid.push({ name: 'Mentoría', amount: mentor });
  const save = sum(savings, a => a.amount), pay = sum(paid, a => a.amount);
  return { k, list: t.list, day: t.spent, save, pay, savings, paid, v: r2(t.list + t.spent + save + pay) };
}
function yearCard(key) {
  const year = key.slice(0, 4);
  const data = finKeys().filter(k => k.startsWith(year)).map(monthParts);
  const max = Math.max(1, ...data.map(d => d.v));
  const shown = finYearKey && data.some(d => d.k === finYearKey) ? finYearKey : key;
  const sel = data.find(d => d.k === shown);
  const stat = (what, label, value, cls) => '<button class="stat tap' + (finDet === what ? ' on' : '') + '" data-act="finDet" data-v="' + what + '"><small>' + label + '</small><b class="' + cls + '">' + value + '</b></button>';
  const past = data.filter(d => d.k < today().slice(0, 7));
  const avg = past.length ? sum(past, d => d.v) / past.length : null;
  const month = k => parseYmd(k + '-01').toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  return '<section class="card wide c-year"><h3>Dónde fue el dinero cada mes · ' + year + '</h3>' +
    '<div class="key"><span><i class="k-list"></i>Gastos de la lista (fijos y libres)</span><span><i class="k-day"></i>Día a día (gasto semanal)</span><span><i class="k-save"></i>Ahorro (otras cuentas)</span><span><i class="k-pay"></i>Préstamo, ayuda y mentoría</span></div>' +
    '<div class="stack">' + data.map(d => '<div class="b' + (d.k === shown ? ' hi' : '') + '" data-act="finYear" data-key="' + d.k + '"><span class="tot">' + num(Math.round(d.v)) + '€</span>' +
      '<div class="col" style="height:' + (d.v / max * 150) + 'px"><div class="k-pay" style="flex:' + d.pay + '"></div><div class="k-save" style="flex:' + d.save + '"></div><div class="k-day" style="flex:' + Math.max(0, d.day) + '"></div><div class="k-list" style="flex:' + Math.max(0, d.list) + '"></div></div>' +
      '<span class="lbl">' + month(d.k) + '</span></div>').join('') + '</div>' +
    '<div class="stats">' + (sel ? stat('lista', monthLabel(shown) + ' · lista ›', money(sel.list), 't-list') + stat('dia', 'Día a día ›', money(sel.day), 't-day') + stat('ahorro', 'Ahorro ›', money(sel.save), 't-save') + stat('pagos', 'Préstamo y otros ›', money(sel.pay), 't-pay') + stat('todo', 'Total del mes ›', money(sel.v), '') : '') +
    (avg != null ? '<div class="stat"><small>Media de los meses anteriores</small><b>' + money(avg) + '</b></div>' : '') + '</div>' +
    '<p class="note">Toque una barra o una cifra para verla en grande.</p>' +
    '<p class="note">Ahorro y pagos salen del reparto del sueldo. No incluye la paga extra.</p></section>';
}
// El mes en grande: una barra con sus partes, su dinero y su %.
const PARTS = [['lista', 'Gastos de la lista', 'list', 'k-list'], ['dia', 'Día a día', 'day', 'k-day'], ['ahorro', 'Ahorro', 'save', 'k-save'], ['pagos', 'Préstamo, ayuda y mentoría', 'pay', 'k-pay']];
function monthBig(key, what) {
  const p = monthParts(key), total = p.v || 1;
  const on = id => (what === id ? ' on' : '');
  const act = id => ' data-act="finPart" data-key="' + key + '" data-v="' + id + '"';
  return '<div class="big-donut mes"><div class="bigbar">' + PARTS.slice().reverse().filter(x => p[x[2]] > 0).map(([id, name, f, c]) =>
      '<button type="button" class="' + c + on(id) + '" style="flex:' + p[f] + '"' + act(id) + ' aria-label="' + name + '">' + (p[f] / total >= 0.07 ? pct(p[f] / total * 100) : '') + '</button>').join('') + '</div>' +
    '<div class="legend"><div class="mes-total"><span>Total del mes</span><b>' + money(p.v) + '</b></div>' + PARTS.map(([id, name, f, c]) =>
      '<div class="' + on(id).trim() + '"' + act(id) + '><i class="' + c + '"></i><span>' + name + '</span><b>' + money(p[f]) + ' · ' + pct(p[f] / total * 100) + '</b></div>').join('') + '</div></div>' +
    (what && what !== 'todo' ? monthDetail(key, what) : '<p class="note">Toque una parte para ver en qué se fue.</p>');
}
const openMonth = (key, what) => openModal(monthLabel(key), '<div id="mesBig">' + monthBig(key, what) + '</div>', () => {}, 'Cerrar');
// Qué fue cada cosa en un mes.
function monthDetail(key, what) {
  const m = fin().months[key], t = totals(m);
  const line = (name, sub, amount) => '<div class="row"><span class="label">' + esc(name) + (sub ? '<small class="sub">' + esc(sub) + '</small>' : '') + '</span><span class="meta">' + money(amount) + '</span></div>';
  const lista = () => groupHead('Lista de ' + monthLabel(key).toLowerCase(), money(t.list)) +
    groupRows('mes' + key, m.expenses.filter(e => e.amount).sort((a, b) => b.amount - a.amount), e => e.name, e => e.amount, e => line(e.name, e.kind === 'fijo' ? 'Fijo' : '', e.amount));
  // Una línea por categoría; al pulsar se ven sus importes sueltos.
  const grouped = list => {
    const g = {};
    list.forEach(s => { const k = s.cat || s.note || 'Sin motivo'; (g[k] = g[k] || []).push(s); });
    return Object.entries(g).map(([k, items]) => {
      const total = sum(items, s => s.amount);
      if (items.length === 1) return line(k, items[0].note !== k ? items[0].note : '', total);
      return '<details class="grupo"><summary><span>' + esc(k) + ' <small>' + items.length + ' gastos ›</small></span><span class="meta">' + money(total) + '</span></summary>' +
        items.map(s => line(s.note || 'Sin motivo', '', s.amount)).join('') + '</details>';
    }).join('');
  };
  const dia = () => groupHead('Día a día de ' + monthLabel(key).toLowerCase(), money(t.spent)) +
    m.weeks.map((start, i) => {
      const list = m.spends.filter(s => s.week === i);
      return list.length ? '<div class="sub-h">Semana ' + (i + 1) + ' · ' + fmtShort(start) + ' · ' + money(sum(list, s => s.amount)) + '</div>' +
        grouped(list) : '';
    }).join('');
  const p = monthParts(key);
  const block = (title, items, total) => groupHead(title, money(total)) + (items.length ? items.map(a => line(a.name, '', a.amount)).join('') : '<div class="empty">Nada este mes.</div>');
  const want = w => what === 'todo' || what === w;
  return '<div class="detalle">' + (want('lista') ? lista() : '') + (want('dia') ? dia() : '') + (want('ahorro') ? block('Ahorro', p.savings, p.save) : '') + (want('pagos') ? block('Préstamo, ayuda y mentoría', p.paid, p.pay) : '') + '</div>';
}
function renderFinanzas() {
  const key = selKey();
  if (!key) return '<header class="page-head"><div class="date">Finanzas</div><h1>Sus cuentas</h1></header><section class="card"><div class="empty">Aún no hay datos de dinero en este equipo. Inicie sesión en Ajustes para traerlos de la nube.</div></section>';
  const m = fin().months[key], keys = finKeys(), i = keys.indexOf(key);
  return '<header class="page-head head-row"><div><div class="date">Finanzas</div><h1>' + monthLabel(key) + '</h1></div>' +
    '<div class="btn-row"><button class="btn ghost" data-act="finGo" data-key="' + (keys[i - 1] || key) + '">‹</button>' +
    (i < keys.length - 1 ? '<button class="btn ghost" data-act="finGo" data-key="' + keys[i + 1] + '">›</button>' : '<button class="btn" data-act="finNewMonth">+ Mes siguiente</button>') + '</div></header>' +
    '<div class="grid">' + (typeof commandCard === 'function' ? commandCard('finanzas') : '') + weeklyCard(key, m) + splitCard(key, m) + expenseCard(key, m) + savingsCard(key) + extraCard(key, m) + loanCard(key) + summaryCard(key) + yearCard(key) + '</div>';
}
// Aviso de resumen: primeros días del mes (mes anterior) y últimos días (mes actual).
function summaryDue() {
  const t = today(), cur = t.slice(0, 7), day = Number(t.slice(8));
  const k = day <= 7 ? addMonths(cur + '-01', -1).slice(0, 7) : addDays(t, 3).slice(0, 7) !== cur ? cur : null;
  return k && fin().months[k] ? k : null;
}
function finHoyCard() {
  const now = findWeek(today()), due = summaryDue();
  const dueBtn = due ? '<p><button class="btn small ghost" data-act="finSummary" data-key="' + due + '">📊 Ver el resumen de ' + monthLabel(due).toLowerCase() + '</button></p>' : '';
  if (!now) return '<section class="card wide"><h3>Dinero de la semana</h3><a class="empty" href="#finanzas">Falta crear el mes en Finanzas.</a></section>';
  const rows = weekRows(fin().months[now.key]), w = rows[now.i];
  return '<section class="card wide"><h3>Dinero de la semana <a href="#finanzas">Ver finanzas ›</a></h3>' +
    '<div class="total-big ' + (w.left < 0 ? 'neg' : '') + '">' + money(w.left) + '</div><p class="note">' + (w.left < 0 ? 'Pasado' : 'Le quedan') + ' de ' + money(w.available) + '</p>' +
    spendForm(now.key, rows, now.i) + dueBtn + '</section>';
}

/* ---------- Acciones ---------- */
const addBtn = (list, id, key) => '<button class="icon-btn add" data-act="finPlus" data-list="' + list + '" data-key="' + (key || '') + '" data-id="' + esc(id) + '" title="Sumar" aria-label="Sumar importe">+</button>';
// Como en la hoja: la cantidad nueva se añade a la suma que ya había.
const plusText = (old, formula, raw) => {
  const add = String(raw).trim().replace(/^\+/, '');
  if (!old && !formula) return add;
  return amtText(old, formula) + (add.startsWith('-') ? '' : '+') + add;
};
// Sube o baja el saldo de un ahorro y lo deja en cola para la hoja de cuentas.
function potAdd(name, delta) {
  const p = fin().pots[name]; delta = r2(delta);
  if (!p || !delta) return;
  p.balance = r2(p.balance + delta); p.date = today(); delete p.formula;
  if (typeof cuQueue === 'function') cuQueue(name, delta);
}
// Algo ya marcado cambia de importe o de destino: el ahorro se corrige lo mismo.
function cuadraHecho(key, it, list) {
  const d = it.done; if (!d) return;
  const extra = list === 'extra', cuenta = d.added || d.cero, pot = extra ? extraPot(it) : d.pot;
  if (extra && noExtraTick(it)) { if (d.added) potAdd(d.pot, -d.added); delete it.done; return; }
  if (!extra && !cuenta) return;
  if (extra && pot === (d.pot || '') && !cuenta) return;
  const f = fin(), vale = pot && (cuenta || key >= (f.firstMonth || key)), now = vale ? (extra ? it.amount : xferAmt(key, it)) : 0;
  if (vale && !f.pots[pot]) { if (!extra) return; f.pots[pot] = { balance: 0, date: today() }; }
  if (pot === d.pot) potAdd(pot, now - d.added);
  else { if (d.added) potAdd(d.pot, -d.added); if (now) potAdd(pot, now); }
  d.added = now; d.pot = pot;
  if (vale && !now) d.cero = true; else delete d.cero;
}
function applyPlus(list, key, id, raw, de) {
  const f = fin(), extra = evalAmt(raw);
  if (isNaN(extra) || !String(raw).trim()) return false;
  if (list === 'pot') {
    const p = f.pots[id] || { balance: 0 }, q = { date: today() }, text = plusText(p.balance, p.formula, raw);
    put(q, evalAmt(text), formulaOf(text), 'balance'); f.pots[id] = q; return true;
  }
  const m = f.months[key], it = byId(list === 'extra' ? m.extra.items : m[list], id), text = plusText(it.amount, it.formula, raw), total = evalAmt(text);
  // Si el apartado ya estaba marcado, el ahorro sube lo mismo.
  put(it, total, formulaOf(text));
  if (de) {
    (it.de = it.de || []).push({ n: de, a: r2(extra), d: today() });
    if (it.parts && it.parts.length && extra > 0) it.parts.push([de, r2(extra)]);
  }
  if (list === 'alloc' || list === 'extra') cuadraHecho(key, it, list);
  if (list === 'alloc') syncWeekly(m);
  return true;
}
const amountField = (value) => field('Importe (€)', moneyInput('amount', value, 'required'), 'Puede escribir una suma: 25+12,50+3');
function amountModal(title, item, withName, onSave, extraHtml) {
  openModal(title, (withName ? field('Nombre', inp('name', item.name, 'required')) : '') +
    amountField(amtText(item.amount, item.formula)) + (extraHtml || ''), fd => {
    const raw = fd.get('amount'), amount = evalAmt(raw); if (isNaN(amount)) { toast('Importe no válido'); return false; }
    onSave(amount, withName ? String(fd.get('name')).trim() : '', formulaOf(raw), fd); save(); render();
  });
}
// Guarda importe y, si lo hay, la suma escrita.
function put(obj, amount, formula, key, fkey) {
  obj[key || 'amount'] = amount;
  if (formula) obj[fkey || 'formula'] = formula; else delete obj[fkey || 'formula'];
}
const byId = (list, id) => list.find(x => x.id === id);
function syncWeekly(m) { const g = m.alloc.find(a => a.name === 'Gasto semanal'); if (g) m.weekBudget = g.amount; }
Object.assign(ACTIONS, {
  finPlus(el) {
    const d = el.dataset, m = d.list === 'pot' ? null : fin().months[d.key];
    const name = m ? byId(d.list === 'extra' ? m.extra.items : m[d.list], d.id).name : d.id;
    openModal('Sumar a ' + name, field('Cuánto añadir (€)', moneyInput('amount', '', 'required'), 'Vale una suma (5+3,20). Para restar, ponga -10.') + (m ? field('¿Qué es?', inp('de', '', 'autocomplete="off" placeholder="Bufanda, entrada…"'), 'Opcional. Así Alfred sabe de dónde sale cada importe.') : ''), fd => {
      if (!applyPlus(d.list, d.key, d.id, fd.get('amount'), String(fd.get('de') || '').trim())) { toast('Importe no válido'); return false; }
      save(); render(); toast('Sumado');
    }, 'Sumar');
  },
  finGo(el) { finSel = el.dataset.key; finWeek = null; render(); },
  finWeek(el) { finWeek = Number(el.dataset.i); render(); },
  finSummary(el) { if (typeof finTab !== 'undefined') finTab = 'personal'; finSel = el.dataset.key; finWeek = null; if (currentView() !== 'finanzas') location.hash = '#finanzas'; else render(); setTimeout(() => { const r = document.getElementById('resumen'); if (r && r.scrollIntoView) r.scrollIntoView({ behavior: 'smooth' }); }, 80); },
  finDonut(el) { openModal('Reparto de ' + monthLabel(el.dataset.key).toLowerCase(), bigDonut(el.dataset.key), () => {}, 'Cerrar'); },
  finSeg(el) {
    showSeg(el);
    const b = el.closest('.big-donut'); if (!b || !b.dataset.key) return;
    let more = b.querySelector('.seg-more');
    if (!more) { more = document.createElement('button'); more.type = 'button'; more.className = 'btn seg-more'; more.dataset.act = 'finSegMore'; b.appendChild(more); }
    more.dataset.n = el.dataset.n; more.textContent = 'Ver desglose de ' + el.dataset.n;
  },
  finSegMore(el) { openPop(el.dataset.n, segDetail(el.closest('.big-donut').dataset.key, el.dataset.n)); },
  closePop() { closePop(); },
  finSumClear() { const had = Object.keys(sumSel).length; if (!had) sumMode = false; sumSel = {}; render(); updateSumBar(); },
  finSumDone() {
    const key = selKey(), m = fin().months[key]; let n = 0;
    Object.keys(sumSel).forEach(k => {
      const id = k.slice(1);
      if (k[0] === 'a') { const a = byId(m.alloc, id); if (a && !a.done) { ACTIONS.finTick({ dataset: { key, id } }); n++; } }
      else { const i = byId(m.extra.items, id); if (i && !i.done) { ACTIONS.finTickX({ dataset: { key, id } }); n++; } }
    });
    sumMode = false; sumSel = {}; render(); updateSumBar(); toast(n ? n + (n === 1 ? ' marcada como hecha' : ' marcadas como hechas') : 'Ya estaban hechas');
  },
  finSumMode() { sumMode = !sumMode; sumSel = {}; render(); updateSumBar(); },
  finTickE(el) {
    const e = byId(fin().months[el.dataset.key].expenses, el.dataset.id); if (!e) return;
    if (e.paid) delete e.paid; else if (e.date) { toast('Ya consta pagado el ' + fmtShort(e.date)); return; } else e.paid = today();
    save(); render();
  },
  finPaidDate(el) {
    const e = byId(fin().months[el.dataset.key].expenses, el.dataset.id); if (!e) return;
    openModal('¿Qué día se cobró?', '<input class="input" type="date" name="d" value="' + e.paid + '">', fd => { if (!fd.get('d')) return false; e.paid = fd.get('d'); save(); render(); });
  },
  finTickX(el) {
    const m = fin().months[el.dataset.key], i = byId(m.extra.items, el.dataset.id);
    const f = fin(), pn = extraPot(i);
    if (pn && !f.pots[pn] && !i.done) f.pots[pn] = { balance: 0, date: today() };
    const p = pn && f.pots[pn];
    if (i.done) {
      if (i.done.added && p) { p.balance = r2(p.balance - i.done.added); delete p.formula; if (typeof cuQueue === 'function') cuQueue(i.done.pot, -i.done.added); }
      delete i.done; save(); render(); toast('Desmarcado'); return;
    }
    const counts = pn && el.dataset.key >= (f.firstMonth || el.dataset.key);
    i.done = { date: today(), added: counts && p ? i.amount : 0, pot: pn || '' };
    if (i.done.added) { p.balance = r2(p.balance + i.done.added); p.date = today(); delete p.formula; if (typeof cuQueue === 'function') cuQueue(pn, i.done.added); }
    save(); render(); toast(i.done.added ? 'Hecho. ' + pn + ': ' + money(p.balance) : 'Hecho');
  },
  finTick(el) {
    const f = fin(), key = el.dataset.key, a = byId(f.months[key].alloc, el.dataset.id);
    if (a.done) {
      const p = f.pots[a.done.pot];
      if (a.done.added && p) { p.balance = r2(p.balance - a.done.added); delete p.formula; if (typeof cuQueue === 'function') cuQueue(a.done.pot, -a.done.added); }
      delete a.done; save(); render(); toast('Desmarcado'); return;
    }
    const isPot = !NOT_POTS.includes(a.name), counts = isPot && key >= (f.firstMonth || key), p = f.pots[a.name];
    a.done = { date: today(), added: counts && p ? xferAmt(key, a) : 0, pot: a.name };
    if (a.done.added) { p.balance = r2(p.balance + a.done.added); p.date = today(); delete p.formula; if (typeof cuQueue === 'function') cuQueue(a.name, a.done.added); }
    save(); render();
    toast(a.done.added ? 'Hecho. ' + a.name + ': ' + money(p.balance) : counts && !p ? 'Hecho. Sin saldo en ' + a.name + ': no sumo nada.' : 'Hecho');
  },
  finCatDel(el) { fin().cats = fin().cats.filter(c => c !== el.dataset.name); save(); render(); },
  finDel(el) {
    const key = el.dataset.key, l = el.dataset.list, m = fin().months[key], de = x => l === 'extra' ? x.extra.items : x[l];
    const list = de(m), it = byId(list, el.dataset.id); if (!it) return;
    const i = list.indexOf(it), sem = l === 'alloc' && it.name === 'Gasto semanal', wb = m.weekBudget;
    const h = it.done && it.done.added && fin().pots[it.done.pot] ? { pot: it.done.pot, n: it.done.added } : null; // lo que había sumado al ahorro
    list.splice(i, 1); if (sem) m.weekBudget = 0; if (h) potAdd(h.pot, -h.n); save(); render();
    conVuelta('Borrado: ' + (it.name || it.note || 'gasto') + ', ' + money(it.amount) + (h ? '. ' + h.pot + ' baja ' + money(h.n) : ''), () => {
      const x = fin().months[key]; if (!x || byId(de(x), it.id)) return;
      de(x).splice(i, 0, it); if (sem) x.weekBudget = wb; if (h) potAdd(h.pot, h.n);
    });
  },
  finSalary(el) { const m = fin().months[el.dataset.key]; amountModal('Sueldo del mes', { amount: m.salary, formula: m.salaryFormula }, false, (a, n, fx) => { put(m, a, fx, 'salary', 'salaryFormula'); }); },
  finTip(el) { showTip(el); },
  finYear(el) { finYearKey = el.dataset.key; hideTip(); render(); openMonth(finYearKey, 'todo'); },
  finDet(el) { openMonth(finYearKey && finYearKey.slice(0, 4) === selKey().slice(0, 4) ? finYearKey : selKey(), el.dataset.v); },
  finPart(el) { document.getElementById('mesBig').innerHTML = monthBig(el.dataset.key, el.dataset.v); },
  finView(el) { finView = el.dataset.v; finPick = null; render(); },
  finPick(el) { finPick = { v: el.dataset.v }; render(); },
  finPickMore() { finPick.det = !finPick.det; render(); },
  finDelSpend(el) {
    const key = el.dataset.key, m = fin().months[key], s = byId(m.spends, el.dataset.id); if (!s) return;
    const i = m.spends.indexOf(s);
    m.spends.splice(i, 1); closeModal(); save(); render();
    conVuelta('Borrado: ' + (s.note || s.cat || 'gasto') + ', ' + money(s.amount), () => { const x = fin().months[key]; if (x && !byId(x.spends, s.id)) x.spends.splice(i, 0, s); });
  },
  finEditSpend(el) { spendModal(el.dataset.key, byId(fin().months[el.dataset.key].spends, el.dataset.id)); },
  finAddSpend(el) { const key = el.dataset.key, m = fin().months[key], i = Number(el.dataset.i); spendModal(key, { week: i, note: '', cat: '', date: spendDay({ date: today() }, m.weeks[i]) == null ? undefined : today() }, true); },
  finEditAlloc(el) {
    const m = fin().months[el.dataset.key], a = byId(m.alloc, el.dataset.id);
    amountModal('Editar apartado', a, true, (v, n, fx) => {
      put(a, v, fx); a.name = n; cuadraHecho(el.dataset.key, a, 'alloc'); syncWeekly(m);
    });
  },
  finAddAlloc(el) { const m = fin().months[el.dataset.key]; amountModal('Nuevo apartado', {}, true, (v, n, fx) => { const a = { id: uid(), where: '', name: n }; put(a, v, fx); m.alloc.push(a); syncWeekly(m); }); },
  finEditExp(el) {
    const m = fin().months[el.dataset.key], e = byId(m.expenses, el.dataset.id);
    openModal('Editar gasto', expForm(e), fd => readExp(fd, e, el.dataset.key));
  },
  finAddExp(el) {
    const m = fin().months[el.dataset.key];
    openModal('Nuevo gasto', expForm({ kind: 'libre' }), fd => { const e = { id: uid() }; if (readExp(fd, e) === false) return false; m.expenses.push(e); recSave(e, recRead(fd), 0, el.dataset.key); recApply(); save(); render(); });
  },
  finEditExtra(el) { const m = fin().months[el.dataset.key], i = byId(m.extra.items, el.dataset.id); amountModal('Paga extra', i, true, (v, n, fx, fd) => { put(i, v, fx); i.name = n; i.dest = String(fd.get('dest') || ''); cuadraHecho(el.dataset.key, i, 'extra'); }, destField(destOf(i))); },
  finAddExtra(el) { const m = fin().months[el.dataset.key]; amountModal('Paga extra', {}, true, (v, n, fx, fd) => { const i = { id: uid(), name: n, dest: String(fd.get('dest') || '') }; if (!i.dest) delete i.dest; put(i, v, fx); m.extra.items.push(i); }, destField('')); },
  finExtraCats() { catsModal(); },
  finPot(el) {
    const n = el.dataset.name, p = fin().pots[n] || {};
    amountModal('Saldo actual · ' + n, { amount: p.balance, formula: p.formula }, false, (a, x, fx) => { const q = { date: today() }; put(q, a, fx, 'balance'); fin().pots[n] = q; });
  },
  finLoan() {
    const l = fin().loan;
    openModal('Préstamo',
      field('Nombre', inp('name', l.name, 'required')) +
      field('Pendiente de pagar (€)', moneyInput('left', amtText(l.left, l.leftFormula))) +
      field('Cuota al mes (€)', moneyInput('payment', amtText(l.payment))) +
      field('Fecha final', inp('end', l.end, 'type="date"')) +
      '<div class="field-row">' + field('Interés TIN (%)', inp('tin', amtText(l.tin), 'inputmode="decimal"')) +
      field('Comisión por adelantar (%)', inp('fee', amtText(l.fee), 'inputmode="decimal"'), 'Si no cobran, ponga 0. Vacío = máximo legal.') + '</div>', fd => {
      const read = k => { const raw = String(fd.get(k)).trim().replace('%', ''); return raw === '' ? null : evalAmt(raw); };
      const v = { left: read('left'), payment: read('payment'), tin: read('tin'), fee: read('fee') };
      if (Object.values(v).some(x => x !== null && !(x >= 0))) { toast('Hay una cifra que no se entiende'); return false; }
      if (v.left !== l.left) l.date = today();
      Object.assign(l, v, { name: String(fd.get('name')).trim() || l.name, end: fd.get('end') || null });
      const fx = formulaOf(fd.get('left')); if (fx) l.leftFormula = fx; else delete l.leftFormula;
      save(); render();
    });
  },
  finTry(el) { finSim = el.dataset.x; render(); },
  finNewMonth() {
    const keys = finKeys(), last = keys[keys.length - 1], prev = fin().months[last];
    const next = addMonths(last + '-01', 1).slice(0, 7);
    const per = weekPer(prev), rows = weekRows(prev), old = next < CARRY_FROM, leftover = old && rows.length ? rows[rows.length - 1].left : 0;
    openModal('Crear ' + monthLabel(next), '<p class="note">Copio el sueldo, el reparto y los gastos fijos. Podrá cambiar todo después.</p>' + weekFields(next, per) +
      (old ? '<label class="note" style="display:flex;gap:8px"><input type="checkbox" name="carry" checked> Arrastrar el saldo semanal: ' + money(leftover) + '</label>' : '<p class="note">El saldo de su última semana sigue en la semana 1. Lo que sobre de fijos, variables y paga extra pasa el día 1.</p>'), fd => {
      const perNew = evalAmt(fd.get('per')); if (!(perNew >= 0)) { toast('El dinero por semana no se entiende'); return false; }
      const sIn = straddle(next);
      if (sIn && fd.get('w_' + sIn) !== next && !weekOwner(sIn)) weekMove(sIn, last);
      const weeks = monthWeeks(next, d => fd.get('w_' + d) === next).filter(d => !weekOwner(d));
      const alloc = prev.alloc.map(a => {
        const c = Object.assign({}, a, { id: uid() });
        delete c.done;
        (fin().noteRules || []).forEach(r => { if (next > r.after && (c.note || '').includes(r.match)) c.note = r.text; });
        return c;
      });
      fin().months[next] = { salary: prev.salary, alloc, expenses: prev.expenses.filter(e => e.kind === 'fijo' && !e.rec && !e.norep).map(e => { const c = Object.assign({}, e, { id: uid() }); delete c.date; delete c.back; delete c.paid; if (esSemifijo(c)) { c.amount = 0; delete c.formula; } return c; }),
        weekBudget: prev.weekBudget, weeks, spends: [], carry: fd.get('carry') ? leftover : 0, restAdj: 0, extra: null };
      if (sIn && fd.get('w_' + sIn) === next && weekOwner(sIn) === last) weekMove(sIn, next);
      setPer(fin().months[next], perNew);
      recApply(); finSel = next; finWeek = null; save(); render(); toast('Mes creado');
    }, 'Crear');
  },
  finWeeks(el) {
    const key = el.dataset.key, m = fin().months[key];
    openModal('Semanas de ' + monthLabel(key).toLowerCase(), weekFields(key, weekPer(m)) + '<p class="note">Los gastos de la semana van con ella. En el otro mes, cada semana conserva su dinero.</p>', fd => {
      const per = evalAmt(fd.get('per')); if (!(per >= 0)) { toast('El dinero por semana no se entiende'); return false; }
      const go = edgeWeeks(key).map(d => [d, fd.get('w_' + d)]).filter(x => x[1] && x[1] !== weekOwner(x[0]));
      const bad = go.map(x => weekBlock(x[0], x[1])).find(Boolean); if (bad) { toast(bad); return false; }
      go.forEach(x => weekMove(x[0], x[1])); setPer(m, per);
      finWeek = null; save(); render(); toast('Semanas cambiadas');
    });
  }
});
const expGroups = () => { const o = []; Object.values(fin().months).forEach(mm => mm.expenses.forEach(e => { if (e.group && !o.includes(e.group)) o.push(e.group); })); return o; };
function expForm(e) {
  return field('Nombre', inp('name', e.name, 'required')) + amountField(amtText(e.amount, e.formula)) +
    field('Tipo', '<select class="input" name="kind"><option value="fijo"' + (e.kind === 'fijo' ? ' selected' : '') + '>Fijo</option><option value="libre"' + (e.kind !== 'fijo' ? ' selected' : '') + '>Variable o libre</option></select>') + recField(recDefault(e)) + '<input type="hidden" name="was" value="' + recDefault(e) + '">' +
    field('Categoría', '<select class="input" name="group"><option value="">Normal (Fijos o Variables)</option>' + expGroups().map(g => '<option value="' + esc(g) + '"' + (e.group === g ? ' selected' : '') + '>' + esc(g) + '</option>').join('') + '</select>' + inp('newgroup', '', 'placeholder="o escriba una categoría nueva: Ocio, Casa…"'));
}
function spendModal(key, s, isNew) {
  const m = fin().months[key];
  const weeks = m.weeks.map((d, i) => '<option value="' + i + '"' + (i === s.week ? ' selected' : '') + '>Semana ' + (i + 1) + ' · ' + fmtShort(d) + '</option>').join('');
  const cur = spendDay(s, m.weeks[s.week]);
  const days = '<option value="">Sin día</option>' + DAY_N.map((x, d) => { const n = DAY_N[(parseYmd(addDays(m.weeks[s.week], d)).getDay() + 6) % 7]; return '<option value="' + d + '"' + (d === cur ? ' selected' : '') + '>' + n.charAt(0).toUpperCase() + n.slice(1) + '</option>'; }).join('');
  openModal(isNew ? 'Nuevo gasto' : 'Cambiar gasto', amountField(amtText(s.amount, s.formula)) + field('Motivo', inp('note', s.note)) + field('Categoría', catFields(s.cat)) +
    '<div class="field-row">' + field('Semana', '<select class="input" name="week">' + weeks + '</select>') + field('Día', '<select class="input" name="day">' + days + '</select>') + '</div>' +
    (isNew ? '' : '<div class="btn-row bz-btns"><button type="button" class="btn ghost" data-act="bizum" data-id="' + s.id + '">Me devuelven parte (Bizum)</button><button type="button" class="btn ghost" data-act="splitSpend" data-key="' + key + '" data-id="' + s.id + '">Separar una parte</button></div>') +
    (isNew ? '' : '<button type="button" class="btn ghost danger-btn" data-act="finDelSpend" data-key="' + key + '" data-id="' + s.id + '">Quitar este gasto</button>'), fd => {
    const raw = fd.get('amount'); if (isNaN(evalAmt(raw)) || !String(raw).trim()) { toast('Importe no válido'); return false; }
    const cat = readCat(fd); if (!cat) { toast('Elija la categoría'); return false; }
    setAmount(s, raw); s.cat = cat; s.note = String(fd.get('note')).trim();
    const week = Number(fd.get('week'));
    if (week !== s.week) delete s.row;
    s.week = week;
    const d = String(fd.get('day'));
    if (d === '') delete s.date; else s.date = addDays(m.weeks[week], Number(d));
    if (isNew) { s.id = uid(); m.spends.push(s); }
    finWeek = week; save(); render(); toast('Guardado');
  });
}
function readExp(fd, e, key) {
  const raw = fd.get('amount'); if (isNaN(evalAmt(raw))) { toast('Importe no válido'); return false; }
  setAmount(e, raw); e.name = String(fd.get('name')).trim(); e.kind = fd.get('kind'); const ng = String(fd.get('newgroup') || '').trim(), gr = ng || fd.get('group'); if (gr) e.group = gr; else delete e.group;
  if (e.name && key) { recSave(e, recRead(fd), recWas(fd), key); save(); render(); }
}
FORMS.spend = (fd, form) => {
  const m = fin().months[form.dataset.key], raw = fd.get('amount');
  if (isNaN(evalAmt(raw))) { toast('Importe no válido'); return; }
  const cat = readCat(fd); if (!cat) { toast('Elija el tipo de gasto'); return; }
  const s = { id: uid(), week: Number(fd.get('week')), cat, note: String(fd.get('note') || '').trim(), date: today() };
  setAmount(s, raw); m.spends.push(s);
  if (currentView() === 'finanzas') finWeek = s.week;
  save(); render(); toast('Gasto apuntado');
};
FORMS.loanSim = fd => {
  const raw = String(fd.get('amount'));
  if (!(evalAmt(raw) >= 10)) { toast('El banco admite desde 10 €'); return; }
  finSim = raw; render();
};
VIEWS.finanzas = renderFinanzas;
fin();

// Una vez: la gasolina del mes ya creado se copió del anterior. Varía cada mes, así que se deja en 0.
setTimeout(() => {
  const f = fin(); if (f.gasoFix) return;
  const keys = finKeys(); let n = 0;
  keys.forEach((k, i) => {
    if (!i || k < PAID_FROM) return;
    f.months[k].expenses.filter(e => e.kind === 'fijo' && esSemifijo(e) && !e.paid && !e.date && e.amount).forEach(e => {
      if (!f.months[keys[i - 1]].expenses.some(x => sameName(x.name, e.name) && x.amount === e.amount)) return;
      e.amount = 0; delete e.formula; n++;
    });
  });
  if (keys.some(k => k >= PAID_FROM)) { f.gasoFix = true; save(); if (n) render(); }
}, 1500);
