'use strict';
/* =========================================================
   Alfred — Segunda hoja de Google: «CONTROL CUENTAS TRADEREPUBLIC»
   - Amazon: dónde está el dinero (euros y dólares por separado) y el total.
   - Coche: la lista de gastos, en los dos sentidos.
   - Viajes: la cifra del saldo, en los dos sentidos.
   Una fórmula de la hoja nunca se pisa. Los datos del usuario no van aquí.
   ========================================================= */
const cuC = () => { const f = fin(); f.cuentas = f.cuentas || {}; return f.cuentas; };
let cuNeedsUpdate = false, cuStatus = '', cuBusy = null, cuTimer = null, cuQuiet = false;
const cuSave = () => { cuQuiet = true; try { save(); } finally { cuQuiet = false; } };
const usd = n => (n == null ? '—' : num(n) + ' $');
const cuLeft = v => (v == null || v === '' ? null : Number(v));

/* ---------- Cambio dólar → euro (Banco Central Europeo, gratis, sin datos personales) ---------- */
async function cuRate(force) {
  const c = cuC();
  if (!force && c.rate && c.rate.checked === today()) return c.rate;
  try {
    const res = await fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR');
    const j = await res.json();
    if (j && j.rates && j.rates.EUR > 0) { c.rate = { v: j.rates.EUR, date: j.date, checked: today() }; cuSave(); }
  } catch (e) { /* sin internet: queda el último cambio guardado */ }
  return c.rate;
}
function cuTotals() {
  const c = cuC(), a = c.amazon || [], rate = c.rate && c.rate.v;
  const eur = r2(sum(a, x => x.eur || 0)), dol = r2(sum(a, x => x.usd || 0));
  return { eur, usd: dol, rate, all: rate || !dol ? r2(eur + dol * (rate || 0)) : null };
}
// Mientras la hoja esté conectada, el saldo de Amazon es la suma de sus cuentas.
function cuApplyPot() {
  const c = cuC(), t = cuTotals(), f = fin();
  if (!c.url || !(c.amazon || []).length || t.all == null) return;
  const p = f.pots.Amazon;
  if (!p || p.balance !== t.all) { f.pots.Amazon = { balance: t.all, date: today() }; }
}

/* ---------- Ingresos que se marcan en Alfred y hay que sumar en la hoja ---------- */
const CU_KIND = { 'Amazon': 'amazon', 'Viajes': 'viajes', 'Emergencias / coche': 'coche' };
function cuQueue(potName, amount) {
  const kind = CU_KIND[potName], c = cuC();
  if (!kind || !c.url || !amount) return;
  (c.cola = c.cola || []).push({ id: uid(), pot: kind, cantidad: r2(amount) });
}

/* ---------- Hablar con la hoja ---------- */
async function cuCall(body) {
  const c = cuC();
  const res = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ clave: c.key }, body)) });
  if (!res.ok) throw new Error('error ' + res.status);
  const j = await res.json();
  if (j.error) throw new Error(j.error);
  return j;
}
async function cuSyncOnce() {
  const c = cuC(), f = fin();
  let d = await cuCall({ op: 'leer' });
  const base = (c.base = c.base || {});
  base.amazon = base.amazon || {}; base.coche = base.coche || {};
  const ch = { amazon: [], viajes: null, poner: [], borrar: [], nuevas: [], sumar: (c.cola || []).slice() };
  const cola = ch.sumar.length > 0;

  // Amazon: cuentas con euros y dólares
  const old = c.amazon || [];
  c.amazon = d.amazon.map(row => {
    const lo = old.find(o => o.fila === row.fila), b = base.amazon[row.fila] || {};
    const a = { fila: row.fila, name: row.nombre, eur: cuLeft(row.eur), usd: cuLeft(row.usd), lockE: !!row.fEur, lockU: !!row.fUsd };
    [['eur', 'A', 'fEur'], ['usd', 'C', 'fUsd']].forEach(([k, col, fk]) => {
      const s = cuLeft(row[k]);
      if (!row[fk] && lo && k in b && lo[k] !== b[k] && s === b[k]) { ch.amazon.push({ fila: row.fila, col, antes: s, valor: lo[k] }); a[k] = lo[k]; }
    });
    return a;
  });

  // Viajes: una cifra
  const vp = f.pots.Viajes, vs = d.viajes ? cuLeft(d.viajes.valor) : null;
  if (ch.sumar.some(x => x.pot === 'viajes')) { /* la hoja suma el ingreso; luego se lee su cifra */ }
  else if (d.viajes && !d.viajes.formula && vp && 'viajes' in base && base.viajes != null && vp.balance !== base.viajes && vs === base.viajes) ch.viajes = { antes: vs, valor: vp.balance };
  else if (d.viajes && vs != null && (!vp || vp.balance !== vs)) f.pots.Viajes = { balance: vs, date: today() };

  // Coche: lista de gastos
  const ex = S.car.expenses, cb = base.coche, rows = d.coche;
  ex.slice().filter(e => e.sh).forEach(e => {
    const r = rows.find(x => x.fila === e.sh), b = cb[e.id], nm = e.note || e.cat || 'Gasto';
    if (!r) { if (b) { S.car.expenses = S.car.expenses.filter(x => x !== e); delete cb[e.id]; } else e.sh = null; return; }
    if (b && (r.nombre !== b.name || cuLeft(r.cantidad) !== b.amount)) { e.note = r.nombre; if (cuLeft(r.cantidad) != null) { e.amount = cuLeft(r.cantidad); delete e.formula; } }
    else if (b && !r.formula && (nm !== b.name || e.amount !== b.amount)) ch.poner.push({ fila: r.fila, antesN: r.nombre, antesC: cuLeft(r.cantidad), nombre: nm, cantidad: e.amount });
  });
  Object.keys(cb).forEach(id => { if (!S.car.expenses.some(e => e.id === id)) { const b = cb[id]; ch.borrar.push({ fila: b.fila, nombre: b.name, cantidad: b.amount, id }); } });
  const primera = !('viajes' in base); // al conectar por primera vez, lo que ya había no se pregunta
  rows.forEach(r => {
    if (S.car.expenses.some(e => e.sh === r.fila) || ch.borrar.some(x => x.fila === r.fila) || cuLeft(r.cantidad) == null) return;
    // Escrito en la hoja: queda «por decidir» (fijos y variables, o Trade Republic).
    S.car.expenses.push({ id: uid(), date: today(), cat: 'Taller', amount: cuLeft(r.cantidad), note: r.nombre, sh: r.fila, pend: primera ? undefined : true });
  });
  S.car.expenses.filter(e => !e.sh && e.amount > 0).forEach(e => ch.nuevas.push({ id: e.id, nombre: e.note || e.cat || 'Gasto', cantidad: e.amount }));

  if (ch.amazon.length || ch.viajes || cola || ch.poner.length || ch.borrar.length || ch.nuevas.length) {
    d = await cuCall(Object.assign({ op: 'cambios' }, ch));
    ch.borrar.forEach(x => delete cb[x.id]);
    if (cola) {
      if (Array.isArray(d.aplicadas)) {
        const ok = {}; d.aplicadas.forEach(id => { ok[id] = 1; });
        const hechos = ch.sumar.filter(x => ok[x.id]);
        c.cola = (c.cola || []).filter(x => !ok[x.id]);
        const sd = d.saldos || {};
        hechos.forEach(x => { if (x.pot === 'coche' && sd.coche != null && f.pots['Emergencias / coche']) f.pots['Emergencias / coche'].balance = cuLeft(sd.coche); });
        cuNeedsUpdate = false;
      } else cuNeedsUpdate = true;
    }
    (d.asignadas ? Object.entries(d.asignadas) : []).forEach(([id, fila]) => { const e = S.car.expenses.find(x => x.id === id); if (e) e.sh = fila; });
    // Si la hoja rechazó algo porque cambió a la vez, manda la hoja.
    c.amazon.forEach(a => { const r = d.amazon.find(x => x.fila === a.fila); if (r) { a.eur = cuLeft(r.eur); a.usd = cuLeft(r.usd); } });
    if (d.viajes && cuLeft(d.viajes.valor) != null && f.pots.Viajes) f.pots.Viajes.balance = cuLeft(d.viajes.valor);
  }
  c.amazon.forEach(a => { base.amazon[a.fila] = { eur: a.eur, usd: a.usd }; });
  base.viajes = f.pots.Viajes ? f.pots.Viajes.balance : null;
  S.car.expenses.filter(e => e.sh).forEach(e => { cb[e.id] = { fila: e.sh, name: e.note || e.cat || 'Gasto', amount: e.amount }; });
  cuApplyPot();
  if (typeof carLinkSync === 'function') carLinkSync();
}
function cuSync() {
  if (!cuC().url) return Promise.resolve();
  if (cuBusy) return cuBusy;
  const before = JSON.stringify([fin().cuentas, fin().pots, S.car.expenses]);
  cuBusy = (async () => { await cuRate(); await cuSyncOnce(); cuStatus = cuNeedsUpdate ? 'Hay ingresos por sumar en la hoja, pero su programa es antiguo: hay que actualizarlo.' : 'Al día con la hoja · ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); })()
    .catch(e => { cuStatus = 'No he podido conectar con la hoja (' + e.message + ').'; })
    .then(() => {
      cuBusy = null;
      if (JSON.stringify([fin().cuentas, fin().pots, S.car.expenses]) !== before) cuSave();
      const a = document.activeElement;
      if (/^(finanzas|coche)$/.test(currentView()) && !(a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) && !document.querySelector('#modal:not(.hidden)')) render();
    });
  return cuBusy;
}
const cuSoon = ms => { clearTimeout(cuTimer); cuTimer = setTimeout(cuSync, ms); };
const cuSaveBefore = save;
save = function () { cuSaveBefore(); if (!cuQuiet && cuC().url) cuSoon(4000); };

/* ---------- El programa que va dentro de la hoja ---------- */
function cuentasScript(key) {
  return `// Alfred: lee y escribe Amazon, Coche y Viajes, y suma los ingresos que se marcan en Alfred. No pisa fórmulas: a una fórmula le añade el ingreso al final.
const CLAVE = '${key}';

function doPost(e) {
  const q = JSON.parse(e.postData.contents);
  if (q.clave !== CLAVE) return salida({ error: 'clave incorrecta' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const libro = SpreadsheetApp.getActiveSpreadsheet();
    const amz = libro.getSheetByName('DINEROS AMAZON');
    const cocheH = libro.getSheetByName('COCHE');
    const base = libro.getSheetByName('DINEROS TRADEREPUBLIC');
    if (!amz || !cocheH || !base) return salida({ error: 'faltan pestañas (DINEROS AMAZON, COCHE o DINEROS TRADEREPUBLIC)' });
    let asignadas = {};
    let aplicadas = [];
    if (q.op === 'cambios') {
      (q.amazon || []).forEach(function (c) {
        if (c.fila < 2 || c.fila > 20 || (c.col !== 'A' && c.col !== 'C')) return;
        const r = amz.getRange(c.col + c.fila);
        if (r.getFormula()) return;
        if (num(r.getValue()) !== num(c.antes)) return;
        if (c.valor == null) r.clearContent(); else r.setValue(Number(c.valor));
      });
      if (q.viajes) {
        const f = filaViajes(base);
        if (f) { const r = base.getRange('A' + f); if (!r.getFormula() && num(r.getValue()) === num(q.viajes.antes)) r.setValue(Number(q.viajes.valor)); }
      }
      (q.sumar || []).forEach(function (c) {
        const prop = PropertiesService.getScriptProperties();
        const hechos = JSON.parse(prop.getProperty('hechos') || '[]');
        if (hechos.indexOf(c.id) >= 0) { aplicadas.push(c.id); return; }
        const f = filaPote(base, c.pot);
        if (!f || !isFinite(Number(c.cantidad))) return;
        const r = base.getRange('A' + f), x = Number(c.cantidad), fo = r.getFormula();
        if (fo) r.setFormula(fo + (x < 0 ? '-' : '+') + String(Math.abs(x)));
        else r.setValue(Math.round(((Number(r.getValue()) || 0) + x) * 100) / 100);
        aplicadas.push(c.id);
        hechos.push(c.id);
        prop.setProperty('hechos', JSON.stringify(hechos.slice(-300)));
      });
      (q.poner || []).forEach(function (c) {
        if (c.fila < 3 || c.fila > 300) return;
        const n = cocheH.getRange('B' + c.fila), m = cocheH.getRange('C' + c.fila);
        if (m.getFormula() || String(n.getValue()) !== String(c.antesN) || num(m.getValue()) !== num(c.antesC)) return;
        n.setValue(String(c.nombre)); m.setValue(Number(c.cantidad));
      });
      (q.borrar || []).forEach(function (c) {
        if (c.fila < 3 || c.fila > 300) return;
        const n = cocheH.getRange('B' + c.fila), m = cocheH.getRange('C' + c.fila);
        if (m.getFormula() || String(n.getValue()) !== String(c.nombre) || num(m.getValue()) !== num(c.cantidad)) return;
        n.clearContent(); m.clearContent();
      });
      (q.nuevas || []).forEach(function (c) {
        let ultima = 2;
        const col = cocheH.getRange('B1:B300').getValues();
        for (let i = 0; i < col.length; i++) if (String(col[i][0]).trim() !== '') ultima = i + 1;
        const fila = ultima + 1;
        cocheH.getRange('B' + fila).setValue(String(c.nombre));
        cocheH.getRange('C' + fila).setValue(Number(c.cantidad));
        asignadas[c.id] = fila;
      });
    }
    SpreadsheetApp.flush();
    const res = leer(amz, cocheH, base, asignadas);
    res.aplicadas = aplicadas;
    res.saldos = { amazon: valorPote(base, 'amazon'), viajes: valorPote(base, 'viajes'), coche: valorPote(base, 'coche') };
    return salida(res);
  } finally {
    lock.releaseLock();
  }
}
function leer(amz, cocheH, base, asignadas) {
  const out = { amazon: [], coche: [], viajes: null, asignadas: asignadas };
  const rango = amz.getRange('A2:C20');
  const v = rango.getValues(), fo = rango.getFormulas();
  for (let i = 0; i < v.length; i++) {
    const nombre = String(v[i][1]).trim();
    if (nombre.toLowerCase() === 'total') break;
    if (!nombre) continue;
    out.amazon.push({ fila: i + 2, nombre: nombre, eur: v[i][0], usd: v[i][2], fEur: !!fo[i][0], fUsd: !!fo[i][2] });
  }
  const f = filaViajes(base);
  if (f) { const r = base.getRange('A' + f); out.viajes = { fila: f, valor: r.getValue(), formula: !!r.getFormula() }; }
  const cr = cocheH.getRange('B3:C300');
  const cv = cr.getValues(), cf = cr.getFormulas();
  for (let i = 0; i < cv.length; i++) {
    if (String(cv[i][0]).trim() === '' && cv[i][1] === '') continue;
    out.coche.push({ fila: i + 3, nombre: String(cv[i][0]).trim(), cantidad: cv[i][1], formula: !!cf[i][1] });
  }
  return out;
}
function filaPote(base, pot) {
  const b = base.getRange('B1:B12').getValues();
  for (let i = 0; i < b.length; i++) if (String(b[i][0]).trim().toLowerCase().indexOf(pot) === 0) return i + 1;
  return 0;
}
function valorPote(base, pot) { const f = filaPote(base, pot); return f ? base.getRange('A' + f).getValue() : null; }
function filaViajes(base) {
  const b = base.getRange('B1:B12').getValues();
  for (let i = 0; i < b.length; i++) if (String(b[i][0]).trim().toLowerCase().indexOf('viajes') === 0) return i + 1;
  return 0;
}
function num(x) { return x === '' || x === null || x === undefined ? null : Number(x); }
function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
`;
}

/* ---------- Tarjetas ---------- */
function cuentasCard() {
  const c = cuC();
  if (!c.url) return '<section class="card wide"><h3>Conectar la hoja «CONTROL CUENTAS»</h3><p class="note">Una vez, en el ordenador. Después, el dinero de Amazon, los gastos del coche y la cifra de Viajes se ven igual en la hoja y en Alfred.</p>' +
    '<button class="btn small" data-act="cuCopy">1. Copiar el programa</button>' +
    '<p class="note">2. Péguelo en esa hoja (Extensiones › Apps Script), publíquelo como aplicación web y copie la dirección. 3. Pégela aquí.</p>' +
    '<form class="spend-form" data-form="cuUrl"><input class="input" name="url" placeholder="https://script.google.com/…/exec" autocomplete="off" required><button class="btn">Conectar</button></form></section>';
  const t = cuTotals(), a = c.amazon || [];
  return '<section class="card wide c-save"><h3>📦 Dónde está el dinero de Amazon' + (t.all != null ? ' <span class="count">' + money(t.all) + '</span>' : '') + '</h3>' +
    (a.length ? '<div class="cu-head"><span></span><span>Euros</span><span>Dólares</span></div>' + a.map(x => '<div class="row cu-row" data-act="cuEdit" data-f="' + x.fila + '"><span class="label">' + esc(x.name) + (x.lockE || x.lockU ? '<small class="sub">La hoja lo calcula con una fórmula</small>' : '') + '</span><span class="meta">' + (x.eur == null ? '—' : money(x.eur)) + '</span><span class="meta">' + usd(x.usd) + '</span></div>').join('') +
      '<div class="sum-line cu-sum"><span>Suma</span><b>' + money(t.eur) + '</b><b>' + usd(t.usd) + '</b></div>' : '<div class="empty">Aún no he leído la hoja.</div>') +
    (t.rate ? '<div class="sum-line"><span>Total con el cambio de hoy</span><b>' + money(t.all) + '</b></div><p class="note" style="margin-top:4px">1 $ = ' + String(Math.round(t.rate * 10000) / 10000).replace('.', ',') + ' € · Banco Central Europeo, ' + fmtShortY(c.rate.date) + '</p>' : '<p class="note">Falta el cambio del dólar (sin internet). El total solo suma los euros.</p>') +
    '<p class="note">' + esc(cuStatus || 'Conectada.') + ' Este total es el saldo de Amazon en toda la app. Toque una cuenta para cambiar su cifra.</p>' +
    '<div class="btn-row"><button class="btn small" data-act="cuNow">Sincronizar ahora</button><button class="btn small ghost" data-act="cuRate">Actualizar cambio</button><button class="btn small ghost" data-act="cuOff">Desconectar</button></div></section>';
}
const trSinCuentas = renderTrade;
renderTrade = function () {
  const html = trSinCuentas();
  if (typeof trImp !== 'undefined' && trImp) return html;
  const i = html.indexOf('<section class="card wide c-save">');
  return i < 0 ? html : html.slice(0, i) + cuentasCard() + html.slice(i);
};

Object.assign(ACTIONS, {
  cuCopy() {
    const code = cuentasScript(cuKey());
    const manual = () => openModal('Copie este texto', '<textarea class="input" rows="10" readonly>' + esc(code) + '</textarea>', () => {}, 'Cerrar');
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(code).then(() => toast('Programa copiado'), manual);
  },
  cuNow() { cuStatus = 'Sincronizando…'; render(); cuSync(); },
  cuRate() { cuRate(true).then(() => { cuApplyPot(); cuSave(); render(); }); },
  async cuOff() { if (!await pregunta('¿Desconectar la hoja?\nSus datos se quedan como están.', { si: 'Desconectar' })) return; const c = cuC(); delete c.url; delete c.base; cuSave(); render(); },
  cuEdit(el) {
    const x = (cuC().amazon || []).find(a => a.fila === Number(el.dataset.f)); if (!x) return;
    openModal(x.name, '<div class="field-row">' + field('Euros', moneyInput('eur', x.eur == null ? '' : String(x.eur).replace('.', ','), x.lockE ? 'disabled' : '')) + field('Dólares', moneyInput('usd', x.usd == null ? '' : String(x.usd).replace('.', ','), x.lockU ? 'disabled' : '')) + '</div>' +
      (x.lockE || x.lockU ? '<p class="note">Lo que tiene fórmula en la hoja no se cambia desde aquí.</p>' : '<p class="note">Deje vacío lo que no tenga.</p>'), fd => {
      const e = fd.get('eur'), u = fd.get('usd');
      if (!x.lockE) x.eur = String(e).trim() === '' ? null : evalAmt(e);
      if (!x.lockU) x.usd = String(u).trim() === '' ? null : evalAmt(u);
      if ((x.eur != null && isNaN(x.eur)) || (x.usd != null && isNaN(x.usd))) { toast('Revise la cifra'); return false; }
      cuApplyPot(); save(); render();
    }, 'Guardar');
  }
});
function cuKey() { const c = cuC(); if (!c.key) { c.key = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); cuSave(); } return c.key; }
FORMS.cuUrl = fd => {
  const url = String(fd.get('url')).trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) { toast('Esa dirección no es: debe acabar en /exec'); return; }
  cuKey(); cuC().url = url; cuSave(); cuStatus = 'Sincronizando…'; render(); cuSync();
};
if (cuC().url) setTimeout(cuSync, 3000);

// Dinero de Amazon que está fuera de Trade Republic (otras cuentas). No cuenta en el total de Trade Republic.
function cuOutside() {
  const c = cuC(), a = c.amazon || [];
  if (!c.url || !a.length) return 0;
  const o = r2(cuTotals().all - sum(a.filter(x => /trade/i.test(x.name)), x => x.eur || 0));
  return o > 0 ? o : 0;
}
