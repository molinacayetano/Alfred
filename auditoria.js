'use strict';
/* =========================================================
   Alfred — Revisar con el extracto del banco
   - Cuentas personales: compara el extracto del mes con lo anotado en Alfred.
     Redondeos (5,19 → 5,20) cuentan como lo mismo. Lo que falta se propone,
     y el usuario acepta o rechaza cada línea antes de guardar.
   - Trade Republic: antes de guardar el extracto, comprueba si el saldo cuadra.
   Nada se guarda sin que el usuario lo confirme.
   ========================================================= */
let aud = null;
const audTok = s => plain(s).split(/[^a-z0-9]+/).filter(w => w.length >= 4);
const audOverlap = (a, b) => { const t = audTok(b); return audTok(a).some(w => t.includes(w)); };
const audSpanDays = (a, b) => Math.abs(diffDays(a, b));

// El mes del que habla el extracto: el que tiene más líneas dentro de sus semanas.
function audMonthOf(rows) {
  const n = {};
  rows.forEach(r => { const w = findWeek(r.date); if (w) n[w.key] = (n[w.key] || 0) + 1; });
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null;
}
function audGuessCat(desc) {
  for (const k of finKeys()) { const s = fin().months[k].spends.find(x => x.note && x.cat && audOverlap(desc, x.note)); if (s) return s.cat; }
  return '';
}
function audBuild(rows, key, fileName) {
  const m = fin().months[key];
  const dates = rows.map(r => r.date).sort(), lo = dates[0], hi = dates[dates.length - 1];
  const items = []; // lo anotado en Alfred que sale del banco
  m.spends.forEach(s => items.push({ src: 'gasto', ref: s, amount: s.amount, date: s.date || null, name: s.note || s.cat || 'Gasto' }));
  m.expenses.filter(e => e.amount > 0).forEach(e => items.push({ src: 'lista', ref: e, amount: e.amount, date: null, name: e.name }));
  m.alloc.filter(a => a.amount > 0).forEach(a => items.push({ src: 'reparto', ref: a, amount: a.amount, date: null, name: a.name }));
  const outs = rows.filter(r => r.amount < 0).map(r => Object.assign({}, r, { abs: -r.amount })).sort((a, b) => b.abs - a.abs);
  const matched = [], doubts = [];
  const free = () => items.filter(i => !i.used);
  const best = (o, tol) => free().map(i => {
    const d = Math.abs(o.abs - i.amount);
    if (d > tol || (i.date && audSpanDays(i.date, o.date) > 5)) return null;
    // Sin fecha en Alfred, solo cuenta si el importe es idéntico o el nombre se parece.
    if (!i.date && d > 0.02 && !audOverlap(o.desc, i.name)) return null;
    return { i, d, score: d - (audOverlap(o.desc, i.name) ? 0.3 : 0) };
  }).filter(Boolean).sort((a, b) => a.score - b.score)[0];
  outs.forEach(o => { const h = best(o, 0.5); if (h && (h.d <= 0.11 || audOverlap(o.desc, h.i.name))) { h.i.used = true; o.link = h.i; matched.push({ o, i: h.i, d: r2(o.abs - h.i.amount) }); } });
  outs.filter(o => !o.link).forEach(o => { const h = best(o, Math.max(1.5, o.abs * 0.03)); if (h) { h.i.used = true; o.link = h.i; doubts.push({ o, i: h.i, d: r2(o.abs - h.i.amount), ok: true }); } });
  const fresh = outs.filter(o => !o.link).map(o => audProposal(o));
  // Ingresos
  const ins = rows.filter(r => r.amount > 0), incomes = [{ name: 'Sueldo', v: m.salary }].concat(m.extra ? [{ name: 'Paga extra', v: m.extra.income }] : []);
  const inOk = [], inNew = [];
  ins.forEach(r => { const h = incomes.find(x => !x.used && x.v > 0 && Math.abs(x.v - r.amount) <= Math.max(1, x.v * 0.01)); if (h) { h.used = true; inOk.push({ r, name: h.name }); } else inNew.push(r); });
  const only = free().filter(i => i.src === 'gasto' ? (!i.date || (i.date >= lo && i.date <= hi)) : i.src === 'lista' || i.src === 'reparto');
  return { key, file: fileName, rows, lo, hi, matched, doubts, fresh, inOk, inNew, only, bankOut: r2(sum(outs, o => o.abs)), bankIn: r2(sum(ins, r => r.amount)) };
}
function audProposal(o) {
  const w = findWeek(o.date);
  return { o, on: !!w, cat: audGuessCat(o.desc), target: w, note: o.desc.slice(0, 60) };
}
function audVerdict(a) {
  const extra = a.fresh.concat(a.doubts.filter(x => !x.ok).map(x => x.prop || (x.prop = audProposal(x.o))));
  const missing = r2(sum(extra, p => p.o.abs)), rounding = r2(sum(a.matched.concat(a.doubts.filter(x => x.ok)), x => x.d));
  return { extra, missing, rounding };
}

/* ---------- Pantalla ---------- */
// Se anota que el mes está revisado: el aviso del día 1 ya no hace falta.
function audDone(key) { const f = fin(); f.revisado = f.revisado || {}; f.revisado[key] = today(); }
const audVerdictOpen = () => { const v = audVerdict(aud); return v.extra.length || aud.only.some(i => i.src === 'gasto'); };
function audPending() {
  const d = today(), prev = addMonths(d.slice(0, 7) + '-01', -1).slice(0, 7), f = fin();
  return d.slice(8) <= '10' && f.months[prev] && !(f.revisado || {})[prev] ? prev : null;
}
function audCard() {
  if (aud && aud.kind === 'personal') return audPreview(aud);
  const p = audPending();
  return '<section class="card wide"><h3>🧾 Revisar con el extracto del banco</h3>' + (p ? '<p class="note warn-note">Falta subir el extracto de ' + monthLabel(p).toLowerCase() + ' y verificar las cuentas.</p>' : '') + '<p class="note">Suba el Excel, CSV o PDF del mes. Alfred lo compara con lo que tiene anotado, le dice qué falta y usted acepta o rechaza cada línea. Los redondeos (5,19 → 5,20) no cuentan como error.</p>' +
    '<label class="btn" style="cursor:pointer">📎 Subir extracto<input type="file" class="aud-file" accept=".pdf,.csv,.xlsx,text/csv,application/pdf" hidden></label></section>';
}
function audPreview(a) {
  const v = audVerdict(a), onlyG = a.only.filter(i => i.src === 'gasto'), ok = !v.extra.length && !onlyG.length;
  const catSel = (p, i) => '<select class="input" data-aud="cat" data-i="' + i + '" aria-label="Categoría">' + opts([['', '¿En qué?']].concat(fin().cats.map(c => [c, c])), p.cat) + '</select>';
  return '<section class="card wide c-imp"><h3>🧾 Revisión de ' + monthLabel(a.key).toLowerCase() + '</h3>' +
    '<p class="note">' + esc(a.file) + ' · del ' + fmtShortY(a.lo) + ' al ' + fmtShortY(a.hi) + ' · ' + a.rows.length + ' movimientos.</p>' +
    '<div class="verdict ' + (ok ? 'good' : 'warn') + '"><b>' + (ok ? '✅ Cuadra' : '⚠️ Falta por revisar') + '</b><span>' +
    (ok ? 'Todo lo del banco está en Alfred.' : (v.extra.length ? 'En el banco hay ' + v.extra.length + ' gasto' + (v.extra.length > 1 ? 's' : '') + ' que Alfred no tiene (' + money(v.missing) + ').' : '') + (onlyG.length ? ' Hay ' + onlyG.length + ' gasto' + (onlyG.length > 1 ? 's' : '') + ' anotado' + (onlyG.length > 1 ? 's' : '') + ' en Alfred que no sale' + (onlyG.length > 1 ? 'n' : '') + ' en el banco.' : '')) + '</span></div>' +
    '<div class="stats"><div class="stat"><small>Salió del banco</small><b>' + money(a.bankOut) + '</b></div><div class="stat"><small>Entró en el banco</small><b>' + money(a.bankIn) + '</b></div>' +
    '<div class="stat"><small>Encontrado en Alfred</small><b>' + (a.matched.length + a.doubts.filter(x => x.ok).length) + '</b></div><div class="stat"><small>Por redondeo</small><b>' + signed(v.rounding) + '</b></div></div>' +
    (a.doubts.length ? '<div class="sub-h">¿Es el mismo? Se parecen, pero no igual</div>' + a.doubts.map((x, i) => '<div class="row aud-row"><span class="label">' + esc(x.o.desc || 'Sin concepto') + '<small class="sub">Banco ' + money(x.o.abs) + ' · Alfred «' + esc(x.i.name) + '» ' + money(x.i.amount) + '</small></span>' +
      '<button class="btn small' + (x.ok ? '' : ' ghost') + '" data-act="audDoubt" data-i="' + i + '" data-v="1">Sí</button><button class="btn small' + (x.ok ? ' ghost' : '') + '" data-act="audDoubt" data-i="' + i + '" data-v="0">No</button></div>').join('') : '') +
    (v.extra.length ? '<div class="sub-h">En el banco y no en Alfred · ¿lo apunto?</div>' + v.extra.map(p => { const i = audAll(a).indexOf(p);
      return '<div class="row aud-row"><label class="aud-chk"><input type="checkbox" data-aud="on" data-i="' + i + '"' + (p.on ? ' checked' : '') + (p.target ? '' : ' disabled') + '></label><span class="label">' + esc(p.o.desc || 'Sin concepto') + '<small class="sub">' + fmtShortY(p.o.date) + (p.target ? '' : ' · fuera de los meses de Alfred') + '</small></span><span class="meta">' + money(p.o.abs) + '</span>' + (p.target ? catSel(p, i) : '') + '</div>'; }).join('') : '') +
    (a.inNew.length ? '<div class="sub-h">Ingresos que Alfred no conoce</div>' + a.inNew.map(r => '<div class="row"><span class="label">' + esc(r.desc || 'Ingreso') + '<small class="sub">' + fmtShortY(r.date) + '</small></span><span class="meta pos">+' + money(r.amount) + '</span></div>').join('') + '<p class="note">Los ingresos no los apunto yo: dígame dónde van si quiere que los cuente.</p>' : '') +
    (a.only.length ? '<div class="sub-h">En Alfred y no en el banco</div>' + a.only.map(i => '<div class="row"><span class="label">' + esc(i.name) + '<small class="sub">' + (i.src === 'gasto' ? 'Gasto del día a día' : i.src === 'lista' ? 'Lista de gastos' : 'Reparto del sueldo') + '</small></span><span class="meta">' + money(i.amount) + '</span></div>').join('') + '<p class="note">Puede ser dinero en efectivo, un pago que aún no ha pasado o un error. Estos no los cambio.</p>' : '') +
    '<div class="btn-row" style="margin-top:12px">' + (v.extra.some(p => p.on) ? '<button class="btn" data-act="audSave">Apuntar los marcados (' + v.extra.filter(p => p.on).length + ')</button>' : '') + '<button class="btn ghost" data-act="audCancel">' + (ok ? 'Cerrar' : 'Descartar') + '</button></div></section>';
}
// Todas las propuestas en un orden estable (para los botones).
const audAll = a => audVerdict(a).extra;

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
    aud = Object.assign(audBuild(rows, key, file.name), { kind: 'personal', unsigned: map.unsigned });
    finTab = 'personal'; render();
  } catch (e) { aud = null; alert('No he podido leer el extracto: ' + e.message + '.'); }
}
Object.assign(ACTIONS, {
  audCancel() { if (aud && !audVerdictOpen()) { audDone(aud.key); save(); } aud = null; render(); },
  audDoubt(el) { aud.doubts[Number(el.dataset.i)].ok = el.dataset.v === '1'; render(); },
  audSave() {
    const list = audAll(aud).filter(p => p.on);
    const bad = list.filter(p => !p.cat);
    if (bad.length) { toast('Elija la categoría de ' + bad.length + ' gasto' + (bad.length > 1 ? 's' : '')); return; }
    list.forEach(p => { fin().months[p.target.key].spends.push({ id: uid(), week: p.target.i, cat: p.cat, note: p.note, date: p.o.date, amount: p.o.abs }); });
    const n = list.length; audDone(aud.key); aud = null; save(); render(); toast(n + ' gasto' + (n > 1 ? 's' : '') + ' apuntado' + (n > 1 ? 's' : ''));
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.classList && el.classList.contains('aud-file')) { if (el.files[0]) audFile(el.files[0]); el.value = ''; return; }
  if (!aud || !el.dataset || !el.dataset.aud) return;
  const p = audAll(aud)[Number(el.dataset.i)]; if (!p) return;
  if (el.dataset.aud === 'on') p.on = el.checked; else p.cat = el.value;
  render();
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
