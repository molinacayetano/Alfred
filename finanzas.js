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
function weekRows(m) {
  const per = m.weeks.length ? m.weekBudget / m.weeks.length : 0;
  let left = m.carry || 0;
  return m.weeks.map((start, i) => {
    const available = r2(per + left);
    const spent = sum(m.spends.filter(s => s.week === i), s => s.amount);
    left = r2(available - spent);
    return { i, start, available, spent, left };
  });
}
function totals(m) {
  const alloc = sum(m.alloc, a => a.amount);
  const list = sum(m.expenses, e => e.amount);
  return { alloc, list, rest: r2(m.salary - alloc - list + (m.restAdj || 0)), spent: sum(m.spends, s => s.amount) };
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
const spendTitle = s => esc(s.cat || s.note || 'Sin tipo') + (s.cat && s.note ? '<small class="sub">' + esc(s.note) + '</small>' : '');
function spendForm(key, rows, cur) {
  const opts = rows.map(w => '<option value="' + w.i + '"' + (w.i === cur ? ' selected' : '') + '>Semana ' + (w.i + 1) + ' · ' + fmtShort(w.start) + '</option>').join('');
  return '<form class="spend-form" data-form="spend" data-key="' + key + '">' +
    moneyInput('amount', '', 'placeholder="€ o 5+3,20" required') + catFields('') +
    '<input class="input" name="note" placeholder="Detalle (opcional)" autocomplete="off">' +
    '<select class="input wk" name="week">' + opts + '</select><button class="btn">Apuntar</button></form>';
}
function weeklyCard(key, m) {
  const rows = weekRows(m);
  if (!rows.length) return '';
  const now = findWeek(today());
  const nowI = now && now.key === key ? now.i : null;
  let sel = finWeek != null && finWeek < rows.length ? finWeek : nowI != null ? nowI : rows.length - 1;
  const w = rows[sel];
  const spends = m.spends.filter(s => s.week === sel);
  return '<section class="card wide c-week"><h3>Gasto semanal <span class="count">' + money(m.weekBudget) + ' al mes</span></h3>' +
    '<div class="week-tabs">' + rows.map(x => '<button class="week-tab' + (x.i === sel ? ' on' : '') + '" data-act="finWeek" data-i="' + x.i + '">' +
      '<small>' + (x.i === nowI ? 'Esta semana' : 'Sem. ' + (x.i + 1)) + ' · ' + fmtShort(x.start) + '</small>' +
      '<b class="' + (x.left < 0 ? 'neg' : '') + '">' + money(x.left) + '</b></button>').join('') + '</div>' +
    '<div class="total-big ' + (w.left < 0 ? 'neg' : '') + '">' + money(w.left) + '</div>' +
    '<p class="note">' + (w.left < 0 ? 'Pasado' : 'Le quedan') + ' · disponible ' + money(w.available) + ', gastado ' + money(w.spent) +
    (sel === 0 && Math.abs(m.carry || 0) >= 0.01 ? ' · incluye ' + money(m.carry) + ' de arrastres y ajustes' : '') + '</p>' +
    spendForm(key, rows, sel) +
    (spends.length ? spends.map(s => '<div class="row"><span class="label" data-act="finEditSpend" data-key="' + key + '" data-id="' + s.id + '">' + spendTitle(s) + sumSub(s) + '</span>' +
      '<span class="meta">' + money(s.amount) + '</span><button class="icon-btn del" data-act="finDel" data-key="' + key + '" data-list="spends" data-id="' + s.id + '">×</button></div>').join('') : '<div class="empty">Sin gastos esta semana.</div>') +
    '</section>';
}
function splitSegs(m) {
  const t = totals(m);
  const segs = m.alloc.filter(a => a.amount > 0).map(a => ({ n: a.name, v: a.amount }));
  if (t.list > 0) segs.push({ n: 'Lista de gastos', v: t.list });
  if (t.rest > 0) segs.push({ n: 'Sobrante', v: t.rest });
  const total = sum(segs, s => s.v) || 1;
  segs.forEach((s, i) => { s.p = s.v / total * 100; s.c = FIN_COLORS[i % FIN_COLORS.length]; });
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
  return '<div class="big-donut"><div class="wheel"><svg viewBox="0 0 220 220"><g transform="rotate(-90 110 110)">' + circles + '</g></svg>' +
    '<div class="info"><small>Sueldo</small><b>' + money(m.salary) + '</b><small>Pase por una parte</small></div></div>' +
    '<div class="legend">' + segs.map((s, i) => '<div data-seg data-act="finSeg" data-i="' + i + '" data-n="' + esc(s.n) + '" data-v="' + esc(money(s.v)) + '" data-p="' + pct(s.p) + '"><i style="background:' + s.c + '"></i><span>' + esc(s.n) + '</span><b>' + money(s.v) + ' · ' + pct(s.p) + '</b></div>').join('') + '</div></div>';
}
function showSeg(el) {
  const box = el.closest('.big-donut'); if (!box) return;
  box.querySelector('.info').innerHTML = '<small>' + esc(el.dataset.n) + '</small><b>' + esc(el.dataset.v) + '</b><small>' + esc(el.dataset.p) + ' del sueldo</small>';
  box.querySelectorAll('[data-seg]').forEach(x => x.classList.toggle('on', x.dataset.i === el.dataset.i));
}
document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[data-seg]'); if (el) showSeg(el); });
document.addEventListener('change', e => {
  if (!e.target.classList || !e.target.classList.contains('cat')) return;
  const box = e.target.parentNode.querySelector('.newcat'), on = e.target.value === '__new';
  box.classList.toggle('hidden', !on); box.required = on; if (on) box.focus();
});
function splitCard(key, m) {
  const t = totals(m), segs = splitSegs(m);
  let acc = 0;
  const stops = segs.map(s => { const a = acc; acc += s.p; return s.c + ' ' + a + '% ' + acc + '%'; });
  const doneList = m.alloc.filter(a => a.amount > 0), done = doneList.filter(a => a.done);
  const pending = sum(doneList.filter(a => !a.done), a => a.amount);
  return '<section class="card c-split"><h3>Reparto del sueldo <button class="icon-btn" data-act="finSalary" data-key="' + key + '" title="Cambiar sueldo">✎</button></h3>' +
    '<div class="donut-wrap zoom" data-act="finDonut" data-key="' + key + '" title="Ampliar"><div class="donut" style="background:conic-gradient(' + (stops.join(',') || '#3A3029 0 100%') + ')"><div><b>' + money(m.salary) + '</b><small>sueldo</small></div></div>' +
    '<div class="legend">' + segs.map(s => '<div><i style="background:' + s.c + '"></i><span>' + esc(s.n) + '</span><b>' + Math.round(s.p) + '%</b></div>').join('') + '</div></div>' +
    '<button class="btn small ghost" data-act="finDonut" data-key="' + key + '">Ampliar la rueda</button>' +
    groupHead('Reparto', money(t.alloc)) +
    '<p class="note">Marque ✓ cuando haya hecho cada transferencia. ' + done.length + ' de ' + doneList.length + ' hechas' + (pending ? ' · faltan ' + money(pending) : ' · todo hecho') + '.</p>' +
    m.alloc.map(a => '<div class="row tx' + (a.done ? ' tx-done' : '') + '"><span class="box" data-act="finTick" data-key="' + key + '" data-id="' + a.id + '">✓</span>' +
      '<span class="label" data-act="finEditAlloc" data-key="' + key + '" data-id="' + a.id + '">' + esc(a.name) +
      '<small class="sub">' + (a.done ? '<em>Hecho el ' + fmtShort(a.done.date) + (a.done.added ? ' · sumado al ahorro' : '') + '</em> · ' : '') + esc([a.where, a.note, a.formula].filter(Boolean).join(' · ')) + '</small></span><span class="meta">' + money(a.amount) + '</span>' +
      '<button class="icon-btn del" data-act="finDel" data-key="' + key + '" data-list="alloc" data-id="' + a.id + '">×</button></div>').join('') +
    '<div style="margin-top:10px"><button class="btn small ghost" data-act="finAddAlloc" data-key="' + key + '">+ Apartado</button></div>' +
    '<div class="sum-line"><span>Sobrante del mes</span><b class="' + (t.rest < 0 ? 'neg' : '') + '">' + money(t.rest) + '</b></div>' +
    (Math.abs(m.restAdj || 0) >= 0.01 ? '<p class="note">Incluye ' + money(m.restAdj) + ' de arrastres y ajustes de la hoja.</p>' : '') +
    '</section>';
}
function expenseCard(key, m) {
  const block = (kind, title) => {
    const list = m.expenses.filter(e => e.kind === kind);
    return groupHead(title, money(sum(list, e => e.amount))) +
      (list.length ? list.map(e => '<div class="row"><span class="label" data-act="finEditExp" data-key="' + key + '" data-id="' + e.id + '">' + esc(e.name) + sumSub(e) + '</span>' +
        '<span class="meta">' + money(e.amount) + '</span><button class="icon-btn del" data-act="finDel" data-key="' + key + '" data-list="expenses" data-id="' + e.id + '">×</button></div>').join('') : '<div class="empty">Nada.</div>');
  };
  return '<section class="card c-exp"><h3>Gastos fijos y libres <span class="count">' + money(totals(m).list) + '</span></h3>' +
    '<button class="btn small" data-act="finAddExp" data-key="' + key + '">+ Gasto</button>' + block('fijo', 'Fijos') + block('libre', 'Variables y libres') + '</section>';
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
      '<span class="balance' + (p ? '' : ' empty-b') + '" data-act="finPot" data-name="' + esc(n) + '">' + (p ? money(p.balance) : 'Poner saldo') + '</span></div>'; }).join('') +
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
    '<div class="sub-h">¿Y si adelanta dinero?</div>' +
    '<form class="spend-form" data-form="loanSim">' + moneyInput('amount', finSim, 'placeholder="Desde 10 €" required') + '<button class="btn">Calcular</button></form>';
  const x = evalAmt(finSim);
  if (x >= 10) {
    const r = simulate(loan, x);
    h += '<div class="compare"><div class="opt a"><small>Acabar antes</small><b>' + monthsText(r.short.months) + ' menos</b><span>Misma cuota. Ahorra ' + money(r.short.saved) + '</span></div>' +
      '<div class="opt b"><small>Pagar menos cada mes</small><b>' + money(r.lower.payment) + ' al mes</b><span>' + money(r.lower.less) + ' menos. Ahorra ' + money(r.lower.saved) + '</span></div></div>' +
      (r.fee > 0 ? '<p class="note">El ahorro ya descuenta ' + money(r.fee) + ' de comisión' + (loan.fee == null ? ' (el máximo que permite la ley; confirme la suya)' : '') + '.</p>' : '');
  }
  const sug = suggestions(key, loan);
  if (sug.length) h += '<div class="sub-h">Ideas de este mes</div>' + sug.map(o => '<div class="row"><span class="label" data-act="finTry" data-x="' + o.x + '">' + o.label + ': ' + money(o.x) +
    '<small class="sub">Si lo adelanta: ' + monthsText(o.r.short.months) + ' menos y ' + money(o.r.short.saved) + ' de ahorro</small></span><button class="btn small ghost" data-act="finTry" data-x="' + o.x + '">Ver</button></div>').join('');
  return h + '<p class="note" style="margin-top:10px">Son cuentas orientativas, no asesoramiento financiero. El banco da la cifra exacta. Al adelantar de verdad, actualice lo pendiente con ✎.</p></section>';
}
function extraCard(key, m) {
  if (!m.extra) return '';
  const used = sum(m.extra.items, i => i.amount);
  return '<section class="card c-extra"><h3>Paga extra <span class="count">' + money(m.extra.income) + '</span></h3>' +
    m.extra.items.map(i => '<div class="row"><span class="label" data-act="finEditExtra" data-key="' + key + '" data-id="' + i.id + '">' + esc(i.name) + sumSub(i) + '</span><span class="meta">' + money(i.amount) + '</span>' +
      '<button class="icon-btn del" data-act="finDel" data-key="' + key + '" data-list="extra" data-id="' + i.id + '">×</button></div>').join('') +
    '<div style="margin-top:10px"><button class="btn small ghost" data-act="finAddExtra" data-key="' + key + '">+ Destino</button></div>' +
    '<div class="sum-line"><span>Queda</span><b>' + money(m.extra.income - used) + '</b></div></section>';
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
  if (cushion && base > 0 && cushion.balance < base * 3) add('🛟', 'Su colchón de coche y emergencias (' + money(cushion.balance) + ') cubre ' + (Math.round(cushion.balance / base * 10) / 10).toString().replace('.', ',') + ' meses de lo básico (' + money(base) + '). La guía general es de 3 a 6 meses, y suele ir antes que adelantar deuda.');
  if (t.rest >= 10) add('🪙', 'Quedan ' + money(t.rest) + ' de sobrante. Decida su destino: gastos fijos, colchón o préstamo.');
  if (t.rest < 0) add('⚠️', 'El reparto y la lista superan el sueldo en ' + money(-t.rest) + '. Baje algún apartado o un gasto libre.');
  const open = m.alloc.filter(a => a.amount > 0 && !a.done);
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
      byCat(m.spends.filter(s => s.week === w.i)).map(([c, v]) => '<i style="flex:' + v + ';background:' + catColor(c) + '" title="' + esc(c + ': ' + money(v)) + '"></i>').join('') + '</span></span><span class="cv">' + money(w.spent) + '</span></div>').join('') +
    groupHead('En qué se ha ido el día a día', money(t.spent)) +
    (cats.length ? cats.map(([c, v]) => '<div class="wk-row"><span class="cn"><i class="dot-c" style="background:' + catColor(c) + '"></i>' + esc(c) + '</span><span class="cb"><span style="width:' + (v / cats[0][1] * 100) + '%"><i style="flex:1;background:' + catColor(c) + '"></i></span></span><span class="cv">' + money(v) + ' · ' + pct(v / (t.spent || 1) * 100) + '</span></div>').join('') : '<div class="empty">Sin gastos este mes.</div>') +
    (cats.some(c => c[0] === 'Sin tipo') ? '<p class="note">«Sin tipo» son gastos antiguos o sin clasificar. Toque uno en su semana para ponerle tipo.</p>' : '') +
    (unused.length ? '<p class="note">Tipos suyos sin usar: ' + unused.map(c => '<button class="link" data-act="finCatDel" data-name="' + esc(c) + '">' + esc(c) + ' ×</button>').join(' ') + '</p>' : '') +
    groupHead('Observaciones de Alfred', null) +
    insights(key).map(o => '<div class="alert"><span class="ic">' + o.ic + '</span><span>' + esc(o.txt) + '</span></div>').join('') +
    '<p class="note" style="margin:10px 0 0">Son pautas generales de presupuesto, no asesoramiento financiero. Usted decide.</p></section>';
}
function yearCard(key) {
  const year = key.slice(0, 4);
  const data = finKeys().filter(k => k.startsWith(year)).map(k => { const t = totals(fin().months[k]); return { k, list: t.list, day: t.spent, v: r2(t.list + t.spent) }; });
  const max = Math.max(1, ...data.map(d => d.v));
  const sel = data.find(d => d.k === key);
  const past = data.filter(d => d.k < today().slice(0, 7));
  const avg = past.length ? sum(past, d => d.v) / past.length : null;
  const month = k => parseYmd(k + '-01').toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  return '<section class="card wide c-year"><h3>Lo que gasté cada mes · ' + year + '</h3>' +
    '<div class="key"><span><i class="k-list"></i>Gastos de la lista (fijos y libres)</span><span><i class="k-day"></i>Día a día (gasto semanal)</span></div>' +
    '<div class="stack">' + data.map(d => '<div class="b' + (d.k === key ? ' hi' : '') + '" data-act="finGo" data-key="' + d.k + '"><span class="tot">' + num(Math.round(d.v)) + '€</span>' +
      '<div class="col" style="height:' + (d.v / max * 150) + 'px"><div class="k-day" style="flex:' + Math.max(0, d.day) + '"></div><div class="k-list" style="flex:' + Math.max(0, d.list) + '"></div></div>' +
      '<span class="lbl">' + month(d.k) + '</span></div>').join('') + '</div>' +
    '<div class="stats">' + (sel ? '<div class="stat"><small>' + monthLabel(key) + ' · lista</small><b class="t-list">' + money(sel.list) + '</b></div>' +
      '<div class="stat"><small>Día a día</small><b class="t-day">' + money(sel.day) + '</b></div><div class="stat"><small>Total del mes</small><b>' + money(sel.v) + '</b></div>' : '') +
    (avg != null ? '<div class="stat"><small>Media de los meses anteriores</small><b>' + money(avg) + '</b></div>' : '') + '</div>' +
    '<p class="note">No incluye ahorros, préstamo ni ayuda a casa. Toque una barra para ver ese mes.</p></section>';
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
const amountField = (value) => field('Importe (€)', moneyInput('amount', value, 'required'), 'Puede escribir una suma: 25+12,50+3');
function amountModal(title, item, withName, onSave) {
  openModal(title, (withName ? field('Nombre', inp('name', item.name, 'required')) : '') +
    amountField(amtText(item.amount, item.formula)), fd => {
    const raw = fd.get('amount'), amount = evalAmt(raw); if (isNaN(amount)) { toast('Importe no válido'); return false; }
    onSave(amount, withName ? String(fd.get('name')).trim() : '', formulaOf(raw)); save(); render();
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
  finGo(el) { finSel = el.dataset.key; finWeek = null; render(); },
  finWeek(el) { finWeek = Number(el.dataset.i); render(); },
  finSummary(el) { if (typeof finTab !== 'undefined') finTab = 'personal'; finSel = el.dataset.key; finWeek = null; if (currentView() !== 'finanzas') location.hash = '#finanzas'; else render(); setTimeout(() => { const r = document.getElementById('resumen'); if (r && r.scrollIntoView) r.scrollIntoView({ behavior: 'smooth' }); }, 80); },
  finDonut(el) { openModal('Reparto de ' + monthLabel(el.dataset.key).toLowerCase(), bigDonut(el.dataset.key), () => {}, 'Cerrar'); },
  finSeg(el) { showSeg(el); },
  finTick(el) {
    const f = fin(), key = el.dataset.key, a = byId(f.months[key].alloc, el.dataset.id);
    if (a.done) {
      const p = f.pots[a.done.pot];
      if (a.done.added && p) { p.balance = r2(p.balance - a.done.added); delete p.formula; }
      delete a.done; save(); render(); toast('Desmarcado'); return;
    }
    const isPot = !NOT_POTS.includes(a.name), counts = isPot && key >= (f.firstMonth || key), p = f.pots[a.name];
    a.done = { date: today(), added: counts && p ? a.amount : 0, pot: a.name };
    if (a.done.added) { p.balance = r2(p.balance + a.amount); p.date = today(); delete p.formula; }
    save(); render();
    toast(a.done.added ? 'Hecho. ' + a.name + ': ' + money(p.balance) : counts && !p ? 'Hecho. Sin saldo en ' + a.name + ': no sumo nada.' : 'Hecho');
  },
  finCatDel(el) { fin().cats = fin().cats.filter(c => c !== el.dataset.name); save(); render(); },
  finDel(el) {
    const m = fin().months[el.dataset.key], l = el.dataset.list;
    const list = l === 'extra' ? m.extra.items : m[l];
    const it = byId(list, el.dataset.id);
    if (!confirm('¿Borrar "' + (it.name || it.note || money(it.amount)) + '"?')) return;
    list.splice(list.indexOf(it), 1); if (l === 'alloc' && it.name === 'Gasto semanal') m.weekBudget = 0; save(); render();
  },
  finSalary(el) { const m = fin().months[el.dataset.key]; amountModal('Sueldo del mes', { amount: m.salary, formula: m.salaryFormula }, false, (a, n, fx) => { put(m, a, fx, 'salary', 'salaryFormula'); }); },
  finEditSpend(el) {
    const m = fin().months[el.dataset.key], s = byId(m.spends, el.dataset.id);
    openModal('Editar gasto', amountField(amtText(s.amount, s.formula)) + field('Tipo de gasto', catFields(s.cat)) + field('Detalle (opcional)', inp('note', s.note)), fd => {
      const raw = fd.get('amount'); if (isNaN(evalAmt(raw))) { toast('Importe no válido'); return false; }
      const c = readCat(fd); if (!c) { toast('Elija el tipo de gasto'); return false; }
      setAmount(s, raw); s.cat = c; s.note = String(fd.get('note')).trim(); save(); render();
    });
  },
  finEditAlloc(el) {
    const m = fin().months[el.dataset.key], a = byId(m.alloc, el.dataset.id);
    amountModal('Editar apartado', a, true, (v, n, fx) => {
      const p = a.done && a.done.added ? fin().pots[a.done.pot] : null;
      if (p) { p.balance = r2(p.balance + v - a.done.added); a.done.added = v; }
      put(a, v, fx); a.name = n; syncWeekly(m);
    });
  },
  finAddAlloc(el) { const m = fin().months[el.dataset.key]; amountModal('Nuevo apartado', {}, true, (v, n, fx) => { const a = { id: uid(), where: '', name: n }; put(a, v, fx); m.alloc.push(a); syncWeekly(m); }); },
  finEditExp(el) {
    const m = fin().months[el.dataset.key], e = byId(m.expenses, el.dataset.id);
    openModal('Editar gasto', expForm(e), fd => readExp(fd, e));
  },
  finAddExp(el) {
    const m = fin().months[el.dataset.key];
    openModal('Nuevo gasto', expForm({ kind: 'libre' }), fd => { const e = { id: uid() }; if (readExp(fd, e) === false) return false; m.expenses.push(e); save(); render(); });
  },
  finEditExtra(el) { const m = fin().months[el.dataset.key], i = byId(m.extra.items, el.dataset.id); amountModal('Paga extra', i, true, (v, n, fx) => { put(i, v, fx); i.name = n; }); },
  finAddExtra(el) { const m = fin().months[el.dataset.key]; amountModal('Paga extra', {}, true, (v, n, fx) => { const i = { id: uid(), name: n }; put(i, v, fx); m.extra.items.push(i); }); },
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
    const rows = weekRows(prev), leftover = rows.length ? rows[rows.length - 1].left : 0;
    openModal('Crear ' + monthLabel(next), '<p class="note">Copio el sueldo, el reparto y los gastos fijos. Podrá cambiar todo después.</p>' +
      '<label class="note" style="display:flex;gap:8px"><input type="checkbox" name="carry" checked> Arrastrar el saldo semanal: ' + money(leftover) + '</label>', fd => {
      // Semanas: lunes siguientes cuyo jueves cae en este mes o antes.
      const weeks = [];
      let d = addDays(prev.weeks[prev.weeks.length - 1], 7);
      while (addDays(d, 3).slice(0, 7) <= next) { weeks.push(d); d = addDays(d, 7); }
      const alloc = prev.alloc.map(a => {
        const c = Object.assign({}, a, { id: uid() });
        delete c.done;
        (fin().noteRules || []).forEach(r => { if (next > r.after && (c.note || '').includes(r.match)) c.note = r.text; });
        return c;
      });
      fin().months[next] = { salary: prev.salary, alloc, expenses: prev.expenses.filter(e => e.kind === 'fijo').map(e => Object.assign({}, e, { id: uid() })),
        weekBudget: prev.weekBudget, weeks, spends: [], carry: fd.get('carry') ? leftover : 0, restAdj: 0, extra: null };
      finSel = next; finWeek = null; save(); render(); toast('Mes creado');
    }, 'Crear');
  }
});
function expForm(e) {
  return field('Nombre', inp('name', e.name, 'required')) + amountField(amtText(e.amount, e.formula)) +
    field('Tipo', '<select class="input" name="kind"><option value="fijo"' + (e.kind === 'fijo' ? ' selected' : '') + '>Fijo (se copia cada mes)</option><option value="libre"' + (e.kind !== 'fijo' ? ' selected' : '') + '>Variable o libre</option></select>');
}
function readExp(fd, e) {
  const raw = fd.get('amount'); if (isNaN(evalAmt(raw))) { toast('Importe no válido'); return false; }
  setAmount(e, raw); e.name = String(fd.get('name')).trim(); e.kind = fd.get('kind');
  if (e.name) { save(); render(); }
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
render();
