'use strict';
/* =========================================================
   Alfred — Revisar con el extracto del banco
   - Cuentas personales (Santander): SOLO AUDITA. Compara el extracto con lo
     anotado en Alfred y dice qué cuadra, qué falta y qué sobra. No apunta nada.
     El mes de Alfred son sus semanas (pueden incluir días del mes anterior o
     siguiente): solo se comparan los movimientos de esas fechas.
   - Trade Republic: antes de guardar el extracto, comprueba si el saldo cuadra.
   ========================================================= */
let aud = null;
const audTok = s => plain(s).split(/[^a-z0-9]+/).filter(w => w.length >= 4);
const audOverlap = (a, b) => { const t = audTok(b); return audTok(a).some(w => t.includes(w)); };
const audSpanDays = (a, b) => Math.abs(diffDays(a, b));
const audName = i => i.src === 'gasto' ? 'Gasto del día a día' : i.src === 'lista' ? 'Lista de gastos' : i.src === 'extra' ? 'Paga extra' : 'Reparto del sueldo';
// Lo que salió del banco: lo apuntado más los Bizum que le devolvieron.
const audGross = x => r2(x.amount + sum(x.back || [], b => b.amount));

// Las fechas del mes en Alfred: de la primera semana al final de la última.
function audPeriod(key) { const w = fin().months[key].weeks; return { from: w[0], to: addDays(w[w.length - 1], 6) }; }
// El mes del que habla el extracto: el que tiene más líneas dentro de sus semanas.
function audMonthOf(rows) {
  const n = {};
  rows.forEach(r => { const w = findWeek(r.date); if (w) n[w.key] = (n[w.key] || 0) + 1; });
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null;
}
function audBuild(rows, key, fileName) {
  const m = fin().months[key], per = audPeriod(key);
  const dates = rows.map(r => r.date).sort(), lo = dates[0], hi = dates[dates.length - 1];
  const inside = rows.filter(r => r.date >= per.from && r.date <= per.to), outside = rows.filter(r => r.date < per.from || r.date > per.to);
  // Lo anotado en Alfred que debería salir en este extracto.
  const covers = (a, b) => lo <= a && hi >= b;
  const monthFull = covers(key + '-03', addDays(addMonths(key + '-01', 1), -4));
  const items = [], skipped = [], other = [];
  const add = (it, ok) => (it.ref.otra ? other : ok ? items : skipped).push(it);
  m.spends.forEach(s => {
    const week = m.weeks[s.week], day = s.date || null;
    add({ src: 'gasto', ref: s, amount: audGross(s), date: day, name: s.note || s.cat || 'Gasto' }, day ? day >= lo && day <= hi : covers(week, addDays(week, 6)));
  });
  m.expenses.filter(e => audGross(e) > 0).forEach(e => add({ src: 'lista', ref: e, amount: audGross(e), date: null, paid: e.paid, name: e.name }, monthFull));
  // La paga extra sirve para emparejar; no cuenta como «sobra» si no sale en este extracto.
  (m.extra ? m.extra.items : []).filter(i => audGross(i) > 0).forEach(i => add({ src: 'extra', ref: i, amount: audGross(i), date: null, name: i.name }, false));
  m.alloc.filter(a => a.amount > 0 && !isWeekly(a)).forEach(a => add({ src: 'reparto', ref: a, amount: a.amount, date: null, name: a.name }, monthFull));
  const outs = inside.filter(r => r.amount < 0).map(r => Object.assign({}, r, { abs: -r.amount })).sort((a, b) => b.abs - a.abs);
  const matched = [], doubts = [];
  const fixedTol = v => Math.max(2.5, v * 0.10); // lo que se divide entre amigos o varía un poco
  const cand = items.concat(skipped); // lo que no se puede comprobar también sirve para emparejar, pero no cuenta como «sobra»
  const find = (o, strict) => cand.filter(i => !i.used).map(i => {
    const d = Math.abs(o.abs - i.amount), ov = audOverlap(o.desc, i.name), fixed = i.src !== 'gasto';
    if (i.date && audSpanDays(i.date, o.date) > 5) return null;
    // Con fecha marcada, el apunte se queda para el pago del mismo importe más cercano a ese día
    if (i.paid && outs.some(x => x !== o && !x.link && Math.abs(x.abs - o.abs) < 0.005 && audSpanDays(i.paid, x.date) < audSpanDays(i.paid, o.date))) return null;
    let ok;
    if (fixed) ok = strict ? d <= 0.11 || (ov && d <= fixedTol(i.amount)) : i.src !== 'reparto' && d <= Math.max(0.5, i.amount * 0.025); // sin nombre parecido, solo si el importe es casi igual
    else if (!i.date) ok = d <= 0.02 || (ov && d <= (strict ? 0.5 : Math.max(1.5, o.abs * 0.03)));
    else ok = strict ? d <= 0.11 || (ov && d <= 0.5) : d <= Math.max(1.5, o.abs * 0.03);
    return ok ? { i, d, score: d - (ov ? 0.3 : 0) - (i.paid && audSpanDays(i.paid, o.date) <= 3 ? 0.2 : 0) } : null;
  }).filter(Boolean).sort((a, b) => a.score - b.score)[0];
  outs.forEach(o => { const h = find(o, true); if (h) { h.i.used = true; o.link = h.i; matched.push({ o, i: h.i, d: r2(o.abs - h.i.amount) }); } });
  outs.filter(o => !o.link).forEach(o => { const h = find(o, false); if (h) { h.i.used = true; o.link = h.i; doubts.push({ o, i: h.i, d: r2(o.abs - h.i.amount), ok: true }); } });
  const missing = outs.filter(o => !o.link);
  // Ingresos
  const ins = inside.filter(r => r.amount > 0), incomes = [{ name: 'Sueldo', v: m.salary }].concat(m.extra ? [{ name: 'Paga extra', v: m.extra.income }] : []);
  const inOk = [], inNew = [];
  ins.forEach(r => { const h = incomes.find(x => !x.used && x.v > 0 && Math.abs(x.v - r.amount) <= Math.max(1, x.v * 0.01)); if (h) { h.used = true; inOk.push({ r, name: h.name }); } else inNew.push(r); });
  return { key, file: fileName, rows, lo, hi, per, outside, matched, doubts, missing, inOk, inNew, only: items.filter(i => !i.used), skipped: skipped.filter(i => !i.used && i.src !== 'extra'), other,
    bankOut: r2(sum(outs, o => o.abs)), bankIn: r2(sum(ins, r => r.amount)), alfredOut: r2(sum(cand.filter(i => i.used || items.includes(i)), i => i.amount)) };
}
function audVerdict(a) {
  const dec = a.doubts.filter(x => !x.ok).map(x => x.o), missing = a.missing.concat(dec).filter(o => !o.ign);
  const back = a.doubts.filter(x => !x.ok).map(x => x.i), only = a.only.concat(back).filter(i => !i.ref.otra);
  const ok = a.matched.concat(a.doubts.filter(x => x.ok));
  return { missing, only, rounding: r2(sum(ok, x => x.d)), missSum: r2(sum(missing, o => o.abs)), onlySum: r2(sum(only, i => i.amount)), good: !missing.length && !only.length };
}

/* ---------- Pantalla ---------- */
// Se anota que el mes está revisado: el aviso del día 1 ya no hace falta.
function audDone(key) { const f = fin(); f.revisado = f.revisado || {}; f.revisado[key] = today(); }
function audPending() {
  const d = today(), prev = addMonths(d.slice(0, 7) + '-01', -1).slice(0, 7), f = fin();
  return d.slice(8) <= '10' && f.months[prev] && !(f.revisado || {})[prev] ? prev : null;
}
function audCard() {
  if (aud && aud.kind === 'personal' && !(typeof repGuardado === 'function' && repGuardado())) return audPreview(aud);
  const p = audPending();
  return '<section class="card wide"><h3>🧾 Revisar con el extracto del banco</h3>' + (p ? '<p class="note warn-note">Falta subir el extracto de ' + monthLabel(p).toLowerCase() + ' y verificar las cuentas.</p>' : '') +
    '<p class="note">Suba el Excel, CSV o PDF del banco. Alfred solo audita: le dice qué cuadra, qué falta y qué sobra. No apunta ni cambia nada.</p>' +
    '<label class="btn" style="cursor:pointer">📎 Subir extracto<input type="file" class="aud-file" accept=".json,application/json,.pdf,.csv,.xlsx,text/csv,application/pdf" hidden></label></section>';
}
function audPreview(a) {
  const v = audVerdict(a), diff = r2(a.bankOut - a.alfredOut);
  const row = (label, sub, amt, extra) => '<div class="row aud-row"><span class="label">' + label + '<small class="sub">' + sub + '</small></span><span class="meta">' + amt + '</span>' + (extra || '') + '</div>';
  const exact = a.matched.concat(a.doubts.filter(x => x.ok)).filter(x => Math.abs(x.d) > 0.004);
  return '<section class="card wide c-imp"><h3>🧾 Revisión de ' + monthLabel(a.key).toLowerCase() + '</h3>' +
    '<p class="note">' + esc(a.file) + ' · movimientos del ' + fmtShortY(a.lo) + ' al ' + fmtShortY(a.hi) + '.<br>En Alfred, ' + monthLabel(a.key).toLowerCase() + ' va del ' + fmtShortY(a.per.from) + ' al ' + fmtShortY(a.per.to) + ' (sus semanas). ' +
    '<select class="input" data-aud="month" aria-label="Mes de Alfred">' + finKeys().map(k => '<option value="' + k + '"' + (k === a.key ? ' selected' : '') + '>' + monthLabel(k) + '</option>').join('') + '</select></p>' +
    '<div class="verdict ' + (v.good ? 'good' : 'warn') + '"><b>' + (v.good ? '✅ Cuadra' : '⚠️ Hay diferencias') + '</b><span>' +
    (v.good ? 'Todo lo que sale en el banco está en Alfred, y al revés.' : [v.missing.length ? v.missing.length + ' del banco sin anotar en Alfred (' + money(v.missSum) + ')' : '', v.only.length ? v.only.length + ' anotado' + (v.only.length > 1 ? 's' : '') + ' en Alfred que no sale' + (v.only.length > 1 ? 'n' : '') + ' en el banco (' + money(v.onlySum) + ')' : ''].filter(Boolean).join(' · ') + '.') + '</span></div>' +
    '<div class="stats"><div class="stat"><small>Salió del banco</small><b>' + money(a.bankOut) + '</b></div><div class="stat"><small>Anotado en Alfred</small><b>' + money(a.alfredOut) + '</b></div>' +
    '<div class="stat"><small>Diferencia</small><b>' + signed(diff) + '</b></div><div class="stat"><small>Por redondeo</small><b>' + signed(v.rounding) + '</b></div></div>' +
    (a.doubts.length ? '<div class="sub-h">¿Es el mismo? Se parecen, pero no igual</div>' + a.doubts.map((x, i) => '<div class="row aud-row"><span class="label">' + esc(x.o.desc || 'Sin concepto') + '<small class="sub">Banco ' + money(x.o.abs) + ' · Alfred «' + esc(x.i.name) + '» ' + money(x.i.amount) + '</small></span>' +
      '<button class="btn small' + (x.ok ? '' : ' ghost') + '" data-act="audDoubt" data-i="' + i + '" data-v="1">Sí</button><button class="btn small' + (x.ok ? ' ghost' : '') + '" data-act="audDoubt" data-i="' + i + '" data-v="0">No</button></div>').join('') : '') +
    (v.missing.length ? '<div class="sub-h">En el banco y NO en Alfred</div>' + v.missing.map(o => row(esc(o.desc || 'Sin concepto'), fmtShortY(o.date), money(o.abs))).join('') : '') +
    (v.only.length ? '<div class="sub-h">En Alfred y NO en el banco</div>' + v.only.map((i, n) => row(esc(i.name), audName(i), money(i.amount), '<button class="btn small ghost" data-act="audOtra" data-n="' + n + '">Es efectivo u otra cuenta</button>')).join('') : '') +
    (exact.length ? '<details class="av-tipos"><summary>Cuadran con diferencia (' + exact.length + ')</summary>' + exact.map(x => row(esc(x.o.desc || 'Sin concepto'), 'Alfred «' + esc(x.i.name) + '» ' + money(x.i.amount), signed(x.d))).join('') + '</details>' : '') +
    (a.inNew.length ? '<details class="av-tipos"><summary>Ingresos que Alfred no conoce (' + a.inNew.length + ')</summary>' + a.inNew.map(r => row(esc(r.desc || 'Ingreso'), fmtShortY(r.date), '+' + money(r.amount))).join('') + '</details>' : '') +
    (a.outside.length ? '<p class="note">' + a.outside.length + ' movimiento' + (a.outside.length > 1 ? 's' : '') + ' del extracto caen fuera de las semanas de ' + monthLabel(a.key).toLowerCase() + ' (otro mes de Alfred). No los comparo aquí.</p>' : '') +
    (a.skipped.length ? '<p class="note">' + a.skipped.length + ' anotado' + (a.skipped.length > 1 ? 's' : '') + ' en Alfred no se pueden comprobar: el extracto no cubre sus fechas.</p>' : '') +
    (a.other.length ? '<p class="note">' + a.other.length + ' marcado' + (a.other.length > 1 ? 's' : '') + ' como efectivo u otra cuenta: no se miran.</p>' : '') +
    '<div class="btn-row" style="margin-top:12px"><button class="btn" data-act="audWiz">▶ Hacer el recorrido</button><button class="btn ghost" data-act="audOk">Dar el mes por revisado</button><button class="btn ghost" data-act="audCancel">Cerrar</button></div></section>';
}

/* ---------- Acciones ---------- */
async function audFile(file) {
  try {
    const sheets = await readSheets(file);
    const sizes = sheets.map(s => buildRows(s.rows, guessMap(s.rows)).length), si = sizes.indexOf(Math.max(...sizes));
    const map = guessMap(sheets[si].rows), sample = buildRows(sheets[si].rows, map);
    map.unsigned = sample.length > 0 && sample.every(r => r.amount > 0);
    const rows = buildRows(sheets[si].rows, map);
    if (!rows.length) throw new Error('no reconozco movimientos');
    const key = audMonthOf(rows);
    if (!key) throw new Error('las fechas no caen en ningún mes de Alfred');
    aud = Object.assign(audBuild(rows, key, file.name), { kind: 'personal', unsigned: map.unsigned, check: sheets[si].check || { bal: audBalanceGuess(sheets[si], map), date: rows.map(r => r.date).sort().pop() } });
    finTab = 'personal'; render(); audWizStart();
  } catch (e) { aud = null; dice('No he podido leer el extracto: ' + e.message + '.'); }
}
Object.assign(ACTIONS, {
  audCancel() { aud = null; if (typeof repBorra === 'function') repBorra(); render(); },
  audOk() { audDone(aud.key); aud = null; save(); render(); toast('Mes dado por revisado'); },
  audDoubt(el) { aud.doubts[Number(el.dataset.i)].ok = el.dataset.v === '1'; render(); },
  audOtra(el) { const i = audVerdict(aud).only[Number(el.dataset.n)]; if (!i) return; i.ref.otra = true; save(); aud = Object.assign(audBuild(aud.rows, aud.key, aud.file), { kind: 'personal' }); render(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.classList && el.classList.contains('aud-file')) { if (el.files[0]) audFile(el.files[0]); el.value = ''; return; }
  if (aud && el.dataset && el.dataset.aud === 'month') { aud = Object.assign(audBuild(aud.rows, el.value, aud.file), { kind: 'personal' }); render(); }
});

/* ---------- Recorrido paso a paso ---------- */
// Cada cosa dudosa se pregunta una vez, con botones grandes. Al final, un resumen.
function audQueue() {
  const v = audVerdict(aud);
  return aud.doubts.filter(x => !x.seen).map(x => ({ t: 'doubt', x }))
    .concat(v.missing.filter(o => !o.seen).map(o => ({ t: 'missing', o })), v.only.filter(i => !i.seen).map(i => ({ t: 'only', i })));
}
function audWizStart() { aud.done = 0; aud.total = audQueue().length; aud.intro = true; audWizShow(); }
function audWizShow() {
  const m = document.getElementById('modal'), q = audQueue(), cur = q[0], v = audVerdict(aud);
  const ok = aud.matched.length + aud.doubts.filter(x => x.ok).length;
  const btn = (act, v2, label, cls) => '<button type="button" class="btn ' + (cls || '') + '" data-act="' + act + '" data-v="' + v2 + '">' + label + '</button>';
  let body;
  if (aud.intro) {
    body = '<h2>Revisión de ' + esc(monthLabel(aud.key).toLowerCase()) + '</h2><p class="wiz-big">He mirado ' + (aud.rows.length) + ' movimientos del banco.</p>' +
      '<p>Cuadran solos: <b>' + ok + '</b>.</p>' + (aud.total ? '<p>Tengo <b>' + aud.total + '</b> cosa' + (aud.total > 1 ? 's' : '') + ' que preguntarle. Son botones, sin escribir.</p>' : '<p>No tengo nada que preguntarle.</p>') +
      '<div class="wiz-btns">' + btn('audWizGo', 1, aud.total ? 'Empezar' : 'Ver el resultado') + btn('closeModal', 0, 'Ahora no', 'ghost') + '</div>';
  } else if (cur) {
    const head = '<small class="wiz-step">Paso ' + (aud.done + 1) + ' de ' + (aud.done + q.length) + '</small>';
    if (cur.t === 'doubt') body = head + '<h2>¿Es el mismo gasto?</h2><div class="wiz-pair"><div><small>Banco</small><b>' + money(cur.x.o.abs) + '</b><span>' + esc(cur.x.o.desc || 'Sin concepto') + '</span></div><div><small>Alfred</small><b>' + money(cur.x.i.amount) + '</b><span>' + esc(cur.x.i.name) + '</span></div></div>' +
      '<div class="wiz-btns">' + btn('audWizDo', 'si', 'Sí, es el mismo') + btn('audWizDo', 'no', 'No, son distintos', 'ghost') + '</div>';
    else if (cur.t === 'missing') body = head + '<h2>Sale en el banco y Alfred no lo tiene</h2><div class="wiz-pair one"><div><b>' + money(cur.o.abs) + '</b><span>' + esc(cur.o.desc || 'Sin concepto') + '</span><small>' + fmtShortY(cur.o.date) + '</small></div></div>' +
      '<div class="wiz-btns">' + btn('audWizDo', 'apuntar', 'Lo apuntaré yo') + btn('audWizDo', 'ignorar', 'No hace falta', 'ghost') + '</div>';
    else body = head + '<h2>Está en Alfred y no sale en el banco</h2><div class="wiz-pair one"><div><b>' + money(cur.i.amount) + '</b><span>' + esc(cur.i.name) + '</span><small>' + audName(cur.i) + '</small></div></div>' +
      '<div class="wiz-btns">' + btn('audWizDo', 'otra', 'Fue en efectivo u otra cuenta') + btn('audWizDo', 'mirar', 'Lo miraré yo', 'ghost') + '</div>';
  } else {
    const todo = v.missing.filter(o => o.todo), look = v.only.filter(i => i.todo);
    body = '<h2>' + (v.good ? '✅ Todo cuadra' : 'Listo, este es el resultado') + '</h2><p>Cuadran: <b>' + ok + '</b> movimientos.</p>' +
      (todo.length ? '<div class="sub-h">Para apuntar en Alfred</div>' + todo.map(o => '<div class="row"><span class="label">' + esc(o.desc || 'Sin concepto') + '</span><span class="meta">' + money(o.abs) + '</span></div>').join('') : '') +
      (look.length ? '<div class="sub-h">Para mirar</div>' + look.map(i => '<div class="row"><span class="label">' + esc(i.name) + '</span><span class="meta">' + money(i.amount) + '</span></div>').join('') : '') +
      (!todo.length && !look.length ? '<p>No queda nada pendiente.</p>' : '') +
      '<div class="wiz-btns">' + btn('audWizEnd', 'ok', 'Dar el mes por revisado') + (todo.length || look.length ? btn('audWizEnd', 'tarea', 'Dejarme una tarea con esto', 'ghost') : '') + btn('closeModal', 0, 'Cerrar', 'ghost') + '</div>';
  }
  m.innerHTML = '<div class="modal-box aud-wiz">' + body + '</div>'; m.classList.remove('hidden');
}
Object.assign(ACTIONS, {
  audWiz() { audWizStart(); },
  audWizGo() { aud.intro = false; audWizShow(); },
  audWizDo(el) {
    const cur = audQueue()[0]; if (!cur) return; const c = el.dataset.v; aud.done++;
    if (cur.t === 'doubt') { cur.x.seen = true; cur.x.ok = c === 'si'; }
    else if (cur.t === 'missing') { cur.o.seen = true; if (c === 'apuntar') cur.o.todo = true; else cur.o.ign = true; }
    else { cur.i.seen = true; if (c === 'otra') { cur.i.ref.otra = true; save(); } else cur.i.todo = true; }
    audWizShow(); render();
  },
  audWizEnd(el) {
    const v = audVerdict(aud), todo = v.missing.filter(o => o.todo), look = v.only.filter(i => i.todo);
    if (el.dataset.v === 'tarea') {
      const txt = 'Revisión de ' + monthLabel(aud.key).toLowerCase() + ': ' + todo.map(o => 'apuntar ' + (o.desc || 'gasto') + ' ' + money(o.abs)).concat(look.map(i => 'mirar ' + i.name + ' ' + money(i.amount))).join('; ');
      S.tasks.push({ id: uid(), text: txt, date: today(), time: null, done: false, doneAt: null }); save(); toast('Tarea creada para hoy');
    } else { audDone(aud.key); aud = null; save(); toast('Mes dado por revisado'); }
    closeModal(); render();
  }
});
const audHoja = hojaCard;
hojaCard = function () { return audCard() + audHoja(); };

/* ---------- Trade Republic: ¿cuadra el saldo? ---------- */
function audBalanceGuess(sheet, map) {
  if (map.head < 0) return null;
  const names = sheet.rows[map.head].map(x => (typeof x === 'string' ? plain(x).trim() : ''));
  const col = names.findIndex(n => n && /saldo|balance/.test(n) && n.length < 30);
  if (col < 0) return null;
  let best = null;
  const body = sheet.rows.slice(map.head + 1).map(r => ({ d: parseDate(r[map.date]), v: parseNum(r[col]) })).filter(x => x.d && !isNaN(x.v));
  if (!body.length) return null;
  const asc = body[0].d <= body[body.length - 1].d; // mismo día: manda la línea más reciente según el orden del archivo
  body.forEach(x => { if (!best || x.d > best.d || (x.d === best.d && asc)) best = x; });
  return best ? best.v : null;
}
const audOpen = trOpenSheet;
trOpenSheet = function (si) { audOpen(si); trImp.bank = trImp.bank == null ? audBalanceGuess(trImp.sheets[si], trImp.map) : trImp.bank; trImp.bankRead = trImp.bank != null; };
function audTrade() {
  const t = trade(), pend = r2(sum(t.movs.filter(m => m.pot === 'pendiente' && m.apply), m => m.amount));
  // Otras cuentas están fuera de Trade Republic: no cuentan para comparar con su extracto.
  const outside = typeof cuOutside === 'function' ? cuOutside() : 0;
  const now = r2(sum(Object.keys(TR_POTS), k => (trBal(k) ? trBal(k).balance : 0)) + pend - outside);
  const adds = trImp.items.filter(x => (TR_POTS[x.pot] || x.pot === 'pendiente') && trSince(x.date)), net = r2(sum(adds, x => x.amount));
  const all = buildRows(trImp.sheets[trImp.si].rows, trImp.map), allNet = r2(sum(all, x => x.amount));
  const expected = r2(now + net), bank = trImp.bank;
  let ver = '';
  if (bank != null && !isNaN(bank)) {
    const d = r2(bank - expected);
    ver = '<div class="verdict ' + (Math.abs(d) < 0.5 ? 'good' : 'warn') + '"><b>' + (Math.abs(d) < 0.5 ? '✅ Cuadra' : '⚠️ No cuadra') + '</b><span>' +
      (Math.abs(d) < 0.5 ? 'Con estos movimientos, Alfred y el banco tienen lo mismo.' : 'El banco tiene ' + money(Math.abs(d)) + (d > 0 ? ' más' : ' menos') + ' de lo que saldría en Alfred. Falta algún movimiento o hay uno repetido.') + '</span></div>' +
      '<p class="note">Según el banco, al empezar este extracto había ' + money(r2(bank - allNet)) + '.</p>';
  }
  return '<div class="aud-trade"><div class="sub-h">¿Cuadra con el banco?</div><div class="stats"><div class="stat"><small>Alfred hoy</small><b>' + money(now) + '</b></div><div class="stat"><small>Movimientos nuevos</small><b>' + signed(net) + '</b></div><div class="stat"><small>Saldría</small><b>' + money(expected) + '</b></div></div>' +
    '<div class="field"><label>Saldo final que dice el banco' + (trImp.bankRead ? ' (lo he leído del extracto)' : '') + '</label><input class="input" data-audbank value="' + (bank == null ? '' : String(bank).replace('.', ',')) + '" inputmode="decimal" placeholder="Opcional: escríbalo para comprobar" autocomplete="off"></div>' +
    '<div id="audVer">' + ver + '</div></div>';
}
const audImport = trImportCard;
trImportCard = function () {
  const html = audImport(), mark = '<div class="btn-row" style="margin-top:12px">', i = html.lastIndexOf(mark);
  return i < 0 ? html : html.slice(0, i) + audTrade() + html.slice(i);
};
document.addEventListener('input', e => {
  if (!e.target.dataset || e.target.dataset.audbank === undefined || !trImp) return;
  const v = parseNum(e.target.value); trImp.bank = e.target.value.trim() === '' || isNaN(v) ? null : v; trImp.bankRead = false;
  const box = document.getElementById('audVer'); if (!box) return;
  const tmp = document.createElement('div'); tmp.innerHTML = audTrade(); box.innerHTML = tmp.querySelector('#audVer').innerHTML;
});
