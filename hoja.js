'use strict';
/* =========================================================
   Alfred — Conexión en los dos sentidos con la hoja de Google
   Un programa dentro de la hoja lee y escribe celdas. Aquí se
   decide qué cambió en cada lado desde la última vez ("base").
   Si algo cambió en los dos, manda la hoja.
   ========================================================= */
const HOJA_MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const hojaTab = key => HOJA_MESES[Number(key.slice(5)) - 1] + key.slice(2, 4);
const hojaAlias = n => n === 'Lujos/caprichos/viajes' ? 'Viajes' : n;
const hojaNorm = n => hojaAlias(String(n).trim()).toLowerCase();
const HOJA_COL = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5, G: 6, H: 7, I: 8, J: 9, K: 10, L: 11, M: 12, N: 13 };

// "=0,92+2.42-1" -> [0.92, 2.42, -1]. Otras fórmulas -> null.
function hojaTerms(text) {
  const s = String(text).replace(/\s/g, '').replace(/^=/, '').replace(/,/g, '.');
  if (!/^[+-]?\d+(\.\d+)?([+-]\d+(\.\d+)?)*$/.test(s)) return null;
  return s.match(/[+-]?\d+(\.\d+)?/g).map(Number);
}
const hojaSum = terms => terms.length ? '=' + terms.map((t, i) => (i && t >= 0 ? '+' : '') + t).join('') : '';
// Cómo se escribe un importe en una celda: como número, nunca como «=0.92».
// La hoja está en español y no entiende el punto; un número lo muestra con coma.
const hojaValue = item => r2(item.amount);
// La casilla de la semana guarda el total; Alfred recuerda los sumandos.
function hojaSameSum(slot, v) {
  if (v === undefined || slot.terms.length > 1) return false;
  const [terms, note] = JSON.parse(v);
  return note === slot.note && r2(sum(terms)) === r2(sum(slot.terms));
}

/* ---------- Leer la pestaña ---------- */
function hojaRead(grid) {
  const at = (rows, a) => { const r = rows[Number(a.slice(1)) - 1]; const v = r ? r[HOJA_COL[a[0]]] : ''; return v == null ? '' : v; };
  const raw = a => String(at(grid.raw, a)), val = a => at(grid.val, a);
  const text = a => String(val(a)).trim();
  const number = a => typeof val(a) === 'number' ? r2(val(a)) : null;
  const slots = {}, out = { slots, raw, number, weeks: 0, list: { last: 0, free: [] }, extra: { last: 0, free: [] } };
  const amountSlot = (id, cell, extra) => {
    let n = number(cell);
    const broken = String(val(cell)).startsWith('#') && !!hojaTerms(raw(cell));
    if (broken) n = r2(sum(hojaTerms(raw(cell))));
    if (n == null) return;
    const terms = raw(cell).startsWith('=') ? hojaTerms(raw(cell)) : null;
    slots[id] = Object.assign({ v: String(n), amount: n, cell, broken, formula: terms && terms.length > 1 ? raw(cell).slice(1).replace(/\./g, ',') : null }, extra);
  };
  amountSlot('s', 'D5');
  for (let r = 6; r <= 12; r++) if (text('C' + r)) amountSlot('a|' + hojaNorm(text('C' + r)), 'D' + r, { name: hojaAlias(text('C' + r)) });

  let paga = 0;
  for (let r = 14; r <= 60; r++) if (/^paga extra/i.test(text('B' + r))) { paga = r; break; }
  const table = (prefix, from, to, nameCol, valCol, info) => {
    const seen = {};
    for (let r = from; r <= to; r++) {
      const name = text(nameCol + r);
      if (!name && raw(valCol + r) === '') { if (info.last) info.free.push(r); continue; }
      if (!name || /^(gasto|total)$/i.test(name)) continue;
      const k = hojaNorm(name); seen[k] = (seen[k] || 0) + 1;
      amountSlot(prefix + '|' + k + '|' + seen[k], valCol + r, { name, nameCell: nameCol + r });
      info.last = r;
    }
  };
  table('e', 17, (paga || 61) - 1, 'C', 'D', out.list);
  if (paga) {
    let end = paga + 1;
    while (end <= 60 && !/^total$/i.test(text('B' + end))) end++;
    amountSlot('xi', 'C' + paga);
    table('x', paga + 1, end - 1, 'B', 'C', out.extra);
  }
  const marks = [];
  for (let r = 6; r <= 40; r++) if (/^w\s*\d/i.test(text('F' + r))) marks.push(r);
  out.weeks = marks.length;
  out.first = marks[0] || 0;
  marks.forEach((row, i) => [0, 1].forEach(k => {
    const r = row + k, f = raw('G' + r), n = number('G' + r);
    const terms = f === '' ? [] : hojaTerms(f) || (n == null ? [] : [n]);
    const note = text('H' + r);
    slots['w|' + i + '|' + k] = { v: JSON.stringify([terms.map(r2), note]), terms: terms.map(r2), note, broken: String(val('G' + r)).startsWith('#'), week: i, row: k, cell: 'G' + r, noteCell: 'H' + r };
  }));
  return out;
}

/* ---------- Lo que tiene Alfred, con la misma forma ---------- */
const spendRow = (m, s) => s.row != null ? s.row : (spendDay(s, m.weeks[s.week]) >= 4 ? 1 : 0);
const spendTerms = s => (s.formula && hojaTerms(s.formula)) || [s.amount];
const uniq = a => a.filter((x, i) => x && a.indexOf(x) === i);
const motive = list => {
  const label = s => { const n = (s.note || '').trim(); return (/^[\d\s.,+*\/()\-]*$/.test(n) ? '' : n) || s.cat || ''; };
  if (list.length < 2) return list.length ? label(list[0]) : '';
  return list.map(s => (label(s) + ' ' + String(r2(s.amount)).replace('.', ',')).trim()).join(', ');
};
function hojaLocal(m, weeks) {
  const slots = { s: { v: String(r2(m.salary)), item: { amount: m.salary, formula: m.salaryFormula } } };
  m.alloc.forEach(a => { slots['a|' + hojaNorm(a.name)] = { v: String(r2(a.amount)), item: a }; });
  const list = (prefix, items) => {
    const seen = {};
    items.forEach(it => { const k = hojaNorm(it.name); seen[k] = (seen[k] || 0) + 1; slots[prefix + '|' + k + '|' + seen[k]] = { v: String(r2(it.amount)), item: it }; });
  };
  list('e', m.expenses);
  if (m.extra) { slots.xi = { v: String(r2(m.extra.income)), item: { amount: m.extra.income } }; list('x', m.extra.items); }
  for (let i = 0; i < weeks; i++) [0, 1].forEach(k => {
    const spends = m.spends.filter(s => s.week === i && spendRow(m, s) === k);
    const terms = [].concat(...spends.map(spendTerms)).map(r2);
    slots['w|' + i + '|' + k] = { v: JSON.stringify([terms, motive(spends)]), terms, note: motive(spends), spends };
  });
  return slots;
}

/* 30-12-2026: «Cena viernes 23,2, Cerveza 3,5» en una casilla son dos gastos, no uno de 26,70.
   Solo se separa si el motivo se puede volver a escribir igual: así la hoja no cambia. */
function hojaPartes(note, amount, terms) {
  const l = String(note || '').split(/,\s+/).map(x => x.match(/^(.*\S)\s+(\d+(?:,\d+)?)$/));
  if (l.length < 2 || l.some(x => !x)) return null;
  const out = l.map(x => ({ label: x[1], amount: r2(Number(x[2].replace(',', '.'))) }));
  if (Math.abs(sum(out, x => x.amount) - amount) > 0.011) return null;
  if (terms && terms.length > 1 && terms.map(r2).join() !== out.map(x => x.amount).join()) return null;
  if (out.map(x => x.label + ' ' + String(x.amount).replace('.', ',')).join(', ') !== note) return null;
  return out;
}
const ponMotivo = (x, label) => { if (fin().cats.includes(label)) { x.cat = label; x.note = ''; } else { x.note = label; if (!x.cat) x.cat = guessCat(label); } };
function desglosa(m) {
  let n = 0;
  m.spends = [].concat(...m.spends.map(s => {
    const p = !(s.back || []).length && hojaPartes(s.note, s.amount, s.formula && hojaTerms(s.formula)); if (!p) return [s];
    n++;
    const marks = ['audIds'].filter(k => (m[k] || []).includes(s.id)), cat = s.cat;
    return p.map((x, i) => {
      const o = i ? Object.assign({}, s, { id: uid() }) : s; if (i) marks.forEach(k => m[k].push(o.id));
      delete o.formula; o.amount = x.amount; o.cat = ''; ponMotivo(o, x.label); if (!o.cat) o.cat = cat || '';
      return o;
    });
  }));
  return n;
}

/* ---------- Traer un cambio de la hoja ---------- */
function hojaPull(m, id, s, l) {
  const kind = id.split('|')[0];
  if (kind === 'w') {
    const i = Number(id.split('|')[1]), k = Number(id.split('|')[2]);
    const old = l.spends.slice();
    const next = s.terms.map(amount => {
      const j = old.findIndex(x => r2(x.amount) === amount);
      const o = j >= 0 ? old.splice(j, 1)[0] : { id: uid(), cat: '', note: '' };
      o.week = i; o.row = k; o.amount = amount; delete o.formula;
      return o;
    });
    const p = motive(next) !== s.note && hojaPartes(s.note, r2(sum(s.terms)), s.terms);
    if (p && p.length === next.length) next.forEach((x, n) => { x.cat = ''; ponMotivo(x, p[n].label); });
    if (motive(next) !== s.note) next.forEach((x, n) => { x.note = n ? '' : s.note; });
    next.forEach(x => { if (!x.cat && x.note) x.cat = guessCat(x.note); });
    m.spends = m.spends.filter(x => !l.spends.includes(x)).concat(next);
    desglosa(m);
    return;
  }
  const apply = it => put(it, s.amount, s.formula);
  if (kind === 's') { put(m, s.amount, s.formula, 'salary', 'salaryFormula'); return; }
  if (kind === 'xi') { if (!m.extra) m.extra = { income: s.amount, items: [] }; else m.extra.income = s.amount; return; }
  if (kind === 'x' && !m.extra) m.extra = { income: 0, items: [] };
  const items = kind === 'a' ? m.alloc : kind === 'e' ? m.expenses : m.extra.items;
  if (!s) {
    if (!l || kind === 'a') return;
    if (l.item.done && l.item.done.added) potAdd(l.item.done.pot, -l.item.done.added); // el ahorro que sumó, vuelve atrás
    items.splice(items.indexOf(l.item), 1); return;
  }
  if (l) {
    apply(l.item);
    if (kind === 'a' || kind === 'x') cuadraHecho(finKeys().find(k => fin().months[k] === m), l.item, kind === 'a' ? 'alloc' : 'extra');
    return;
  }
  const it = { id: uid(), name: s.name };
  if (kind === 'a') it.where = '';
  if (kind === 'e') it.kind = 'libre';
  apply(it); items.push(it);
}

/* ---------- Comparar los dos lados ---------- */
// Aplica en el mes lo que viene de la hoja y devuelve lo que hay que escribir.
function hojaMerge(m, sheet, base) {
  const first = !base;
  const weeks = Math.min(sheet.weeks, m.weeks.length);
  const local = hojaLocal(m, weeks);
  const ids = uniq(Object.keys(sheet.slots).concat(Object.keys(local), Object.keys(base || {})));
  const next = {}, cells = [], rows = [], pushed = {};
  const res = { next, cells, rows, pushed, pulled: 0, conflicts: 0, skipped: [] };
  const free = { e: sheet.list.free.slice(), x: sheet.extra.free.slice() };
  const set = (celda, valor) => { const antes = sheet.raw(celda); if (String(valor) !== antes) cells.push({ celda, antes, valor }); };
  ids.forEach(id => {
    const s = sheet.slots[id], l = local[id], b = base ? base[id] : undefined;
    let sv = s ? s.v : undefined;
    const lv = l ? l.v : undefined;
    const kind = id.split('|')[0];
    if (kind === 'w' && (!s || !l)) return;
    if (kind === 'w') { if (hojaSameSum(s, lv)) sv = lv; else if (hojaSameSum(s, b)) sv = b; }
    const broken = !!(s && s.broken && l); // casilla con #ERROR!: se reescribe
    // La hoja tiene la suma y aquí solo el total: se guarda la suma
    if (sv === lv && s && l && s.formula && l.item && !l.item.formula && kind !== 's' && kind !== 'xi') l.item.formula = s.formula;
    if (sv === lv && !broken) { if (sv !== undefined) next[id] = sv; return; }
    const mine = broken || (!first && sv === b); // la hoja no ha cambiado: manda Alfred
    if (!mine) {
      if (!first && lv !== b) res.conflicts++;
      if (!s && (kind === 'a' || kind === 's' || kind === 'xi')) return;
      hojaPull(m, id, s, l); res.pulled++;
      if (sv !== undefined) next[id] = sv;
      return;
    }
    pushed[id] = lv;
    if (b !== undefined) next[id] = b;
    if (kind === 'w') { set(s.cell, l.terms.length ? r2(sum(l.terms)) : ''); set(s.noteCell, l.note); }
    else if (s && l) set(s.cell, hojaValue(l.item));
    else if (s) { set(s.cell, ''); set(s.nameCell, ''); } // quitado en Alfred
    else if (kind === 'e' || kind === 'x') { // nuevo en Alfred
      const info = kind === 'e' ? sheet.list : sheet.extra;
      const cols = kind === 'e' ? ['C', 'D'] : ['B', 'C'];
      const r = free[kind].shift();
      if (r) { set(cols[0] + r, l.item.name); set(cols[1] + r, hojaValue(l.item)); }
      else if (info.last) rows.push({ fila: info.last, celdas: { [cols[0]]: l.item.name, [cols[1]]: hojaValue(l.item) } });
      else { delete pushed[id]; res.skipped.push(l.item.name); }
    } else { delete pushed[id]; if (l) res.skipped.push(l.item.name || id); }
  });
  return res;
}
// Cifras que calcula la hoja: arrastre de la semana y ajuste del sobrante.
function hojaDerived(m, sheet) {
  const L = sheet.number('L' + sheet.first), M = sheet.number('M' + sheet.first), N = sheet.number('N' + sheet.first);
  if (sheet.first && L != null && M != null && N != null) m.carry = r2(M - L + N);
  const rest = sheet.number('D13');
  syncWeekly(m);
  if (rest != null && /gastos fijos/i.test(sheet.raw('C13'))) m.restAdj = r2(rest - (m.salary - sum(m.alloc, a => a.amount) - sum(m.expenses, e => e.amount)));
}

/* ---------- Hablar con la hoja ---------- */
let hojaStatus = '', hojaBusy = null, hojaTimer = null, hojaQuiet = false;
const hojaConf = () => (S.finance && S.finance.sheet) || {};
async function hojaCall(body) {
  const c = hojaConf();
  const res = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ clave: c.key }, body)) });
  if (!res.ok) throw new Error('error ' + res.status);
  const j = await res.json();
  if (j.error) throw new Error(j.error);
  return j;
}
async function hojaMonth(key) {
  const tab = hojaTab(key);
  let grid = await hojaCall({ pestana: tab });
  const f = fin(), m = f.months[key], base = (f.sheet.base = f.sheet.base || {});
  if (!base[tab]) localStorage.setItem('alfred_backup_hoja', JSON.stringify(S.finance));
  const before = JSON.stringify([m, f.pots]);
  const sheet = hojaRead(grid);
  if (!sheet.weeks || !Object.keys(sheet.slots).length) throw new Error('no entiendo la pestaña ' + tab);
  const r = hojaMerge(m, sheet, base[tab]);
  base[tab] = r.next;
  let latest = sheet;
  if (r.cells.length || r.rows.length) {
    grid = await hojaCall({ pestana: tab, cambios: r.cells, filas: r.rows });
    latest = hojaRead(grid);
    if (fin() !== f) return true; // la nube trajo otros datos mientras tanto
    // Lo que la hoja aceptó queda como acordado.
    Object.entries(r.pushed).forEach(([id, v]) => {
      const now = latest.slots[id];
      if (v === undefined) { if (!now) delete r.next[id]; }
      else if (now && (now.v === v || (now.terms && hojaSameSum(now, v)))) r.next[id] = v;
    });
  }
  hojaDerived(m, latest);
  const changed = JSON.stringify([m, f.pots]) !== before;
  return changed || r.cells.length > 0 || r.rows.length > 0;
}
function hojaSync() {
  if (!hojaConf().url) return Promise.resolve();
  if (hojaBusy) return hojaBusy;
  const now = findWeek(today()), from = now ? now.key : today().slice(0, 7);
  const keys = finKeys().filter(k => k >= from);
  const before = JSON.stringify(S.finance);
  hojaBusy = (async () => {
    for (const k of keys) {
      try { await hojaMonth(k); }
      catch (e) { if (k === from || !/No existe/.test(e.message)) throw e; }
    }
    hojaStatus = 'Al día con la hoja · ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  })().catch(e => { hojaStatus = 'No he podido conectar con la hoja (' + e.message + ').'; })
    .then(() => {
      hojaBusy = null;
      if (JSON.stringify(S.finance) !== before) { hojaQuiet = true; save(); hojaQuiet = false; }
      // No redibujar mientras se está escribiendo.
      const a = document.activeElement;
      if (currentView() === 'finanzas' && !(a && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) render();
    });
  return hojaBusy;
}
const hojaSoon = ms => { clearTimeout(hojaTimer); hojaTimer = setTimeout(hojaSync, ms); };
const hojaSaveBefore = save;
save = function () { hojaSaveBefore(); if (!hojaQuiet && hojaConf().url) hojaSoon(4000); };

/* ---------- El programa que va dentro de la hoja ---------- */
function hojaScript(key) {
  return `// Alfred: lee y escribe las pestañas de cada mes. No toca nada más.
const CLAVE = '${key}';

function doPost(e) {
  const q = JSON.parse(e.postData.contents);
  if (q.clave !== CLAVE) return salida({ error: 'clave incorrecta' });
  if (!/^(Ene|Feb|Mar|Abr|May|Jun|Jul|Ago|Sep|Oct|Nov|Dic)\\d\\d$/.test(q.pestana)) return salida({ error: 'pestaña no permitida' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(q.pestana);
    if (!hoja) return salida({ error: 'No existe la pestaña ' + q.pestana });
    (q.cambios || []).forEach(function (c) {
      if (!/^[B-H]\\d{1,2}$/.test(c.celda)) return;
      const r = hoja.getRange(c.celda);
      if (texto(r.getFormula(), r.getValue()) !== c.antes) return; // cambió en la hoja: no la piso
      poner(r, c.celda.charAt(0), c.valor);
    });
    (q.filas || []).sort(function (a, b) { return b.fila - a.fila; }).forEach(function (f) {
      hoja.insertRowBefore(f.fila);
      Object.keys(f.celdas).forEach(function (col) {
        if (/^[B-D]$/.test(col)) poner(hoja.getRange(col + f.fila), col, f.celdas[col]);
      });
    });
    SpreadsheetApp.flush();
    const rango = hoja.getRange('A1:N60');
    const val = rango.getValues(), formulas = rango.getFormulas();
    return salida({ val: val, raw: val.map(function (fila, i) { return fila.map(function (v, j) { return texto(formulas[i][j], v); }); }) });
  } finally {
    lock.releaseLock();
  }
}
// Las sumas se escriben con setFormula: así la hoja las entiende con coma o con punto.
function poner(r, col, v) {
  v = seguro(col, v);
  if (typeof v === 'string' && v.charAt(0) === '=') r.setFormula(v); else r.setValue(v);
}
function texto(formula, valor) { return formula || String(valor); }
// Solo se admiten sumas como fórmula. Cualquier otro texto se guarda como texto.
function seguro(col, v) {
  if (typeof v !== 'string' || !/^[=+\\-@]/.test(v)) return v;
  return /^=-?[\\d.]+([+-][\\d.]+)*$/.test(v) ? v : "'" + v;
}
function salida(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
`;
}

/* ---------- Tarjeta en Finanzas ---------- */
function hojaKey() {
  const f = fin();
  f.sheet = f.sheet || {};
  if (!f.sheet.key) { f.sheet.key = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); save(); }
  return f.sheet.key;
}
function hojaCard() {
  const c = hojaConf();
  if (c.url) return '<section class="card wide"><h3>Hoja de Google</h3><p class="note">' + esc(hojaStatus || 'Conectada.') + '</p>' +
    '<div class="btn-row"><button class="btn small" data-act="hojaNow">Sincronizar ahora</button><button class="btn small ghost" data-act="hojaOff">Desconectar</button></div></section>';
  return '<section class="card wide"><h3>Conectar su hoja de Google</h3><p class="note">Se hace una vez, en el ordenador. Después, lo que apunte aquí o en la hoja se verá en los dos.</p>' +
    '<button class="btn small" data-act="hojaCopy">1. Copiar el programa</button>' +
    '<p class="note">2. Péguelo en su hoja (Extensiones › Apps Script) y publíquelo. 3. Pegue aquí la dirección que le dé Google.</p>' +
    '<form class="spend-form" data-form="hojaUrl"><input class="input" name="url" placeholder="https://script.google.com/…/exec" autocomplete="off" required><button class="btn">Conectar</button></form></section>';
}
Object.assign(ACTIONS, {
  hojaCopy() {
    const code = hojaScript(hojaKey());
    const manual = () => openModal('Copie este texto', '<textarea class="input" rows="10" readonly>' + esc(code) + '</textarea>', () => {}, 'Cerrar');
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(code).then(() => toast('Programa copiado'), manual);
  },
  hojaNow() { hojaStatus = 'Sincronizando…'; render(); hojaSync(); },
  async hojaOff() { if (!await pregunta('¿Desconectar la hoja?\nSus datos se quedan como están.', { si: 'Desconectar' })) return; delete fin().sheet.url; delete fin().sheet.base; save(); render(); }
});
FORMS.hojaUrl = fd => {
  const url = String(fd.get('url')).trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) { toast('Esa dirección no es: debe acabar en /exec'); return; }
  hojaKey(); fin().sheet.url = url; save(); hojaStatus = 'Sincronizando…'; render(); hojaSync();
};
const finanzasSinHoja = VIEWS.finanzas;
VIEWS.finanzas = () => finanzasSinHoja() + (typeof finTab === 'undefined' || finTab === 'personal' ? hojaCard() : '');
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && hojaConf().url) hojaSoon(2500); });
if (hojaConf().url) hojaSoon(4000);
