'use strict';
/* =========================================================
   Alfred — Trade Republic y negocio de Amazon
   Los saldos son los mismos que en «Ahorro». Los datos del usuario
   no van en este archivo: se cargan desde un archivo privado.
   ========================================================= */
const TR_POTS = {
  amazon: { label: 'Amazon', pot: 'Amazon', icon: '📦' },
  viajes: { label: 'Viajes y eventos', pot: 'Viajes', icon: '✈️' },
  coche: { label: 'Coche y emergencias', pot: 'Emergencias / coche', icon: '🚗' }
};
const TR_OTHER = { pendiente: 'Sin organizar', ignorar: 'No contar' };
const TR_CATS = {
  amazon: ['Muestras', 'Marca', 'Pedido de producto', 'Envío y aduanas', 'Reseñas', 'Publicidad (PPC)', 'Empresa (LLC)', 'Creadores de contenido', 'Herramientas', 'Ventas e ingresos', 'Otros'],
  viajes: ['Alojamiento', 'Transporte', 'Comida', 'Visados y trámites', 'Recuerdos y caprichos', 'Aportación', 'Otros'],
  coche: ['Combustible', 'Taller y piezas', 'Neumáticos', 'Parking y peajes', 'Seguro e impuestos', 'ITV', 'Aportación', 'Otros']
};
const trLabel = k => (TR_POTS[k] ? TR_POTS[k].label : TR_OTHER[k]);

function trade() {
  const t = S.trade = S.trade || {};
  t.movs = t.movs || []; t.rules = t.rules || {}; t.accounts = t.accounts || []; t.plan = t.plan || [];
  return t;
}
const trBal = k => fin().pots[TR_POTS[k].pot];
// Un movimiento cambia el saldo solo si es posterior al saldo de partida.
function trApply(m, sign) {
  if (!m.apply || !TR_POTS[m.pot]) return;
  const f = fin(), name = TR_POTS[m.pot].pot;
  const p = f.pots[name] || (f.pots[name] = { balance: 0, date: today() });
  p.balance = r2(p.balance + sign * m.amount); p.date = today(); delete p.formula;
}
function trAdd(m) { trade().movs.push(m); trApply(m, 1); }
// La hoja de cuentas recibe lo mismo
const sanCola = (m, sign) => { if ((m.san || (m.hoja && m.apply)) && TR_POTS[m.pot] && typeof cuQueue === 'function') cuQueue(TR_POTS[m.pot].pot, r2(sign * m.amount)); };
function trRemove(m) { trApply(m, -1); const t = trade(); t.movs.splice(t.movs.indexOf(m), 1); }
function trChange(m, patch) { trApply(m, -1); Object.assign(m, patch); trApply(m, 1); }
const trSince = date => { const s = trade().since; return !s || !date || date > s; };
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n));

/* ---------- Reconocer movimientos ---------- */
const merchantKey = desc => plain(desc).replace(/\d+/g, ' ').replace(/[^a-z]+/g, ' ').split(' ').filter(w => w.length > 2).slice(0, 4).join(' ');
const RULES = [
  ['amazon', 'Publicidad (PPC)', /amazon ?(ads|advertising)|\bppc\b/],
  ['amazon', 'Pedido de producto', /alibaba|aliexpress business/],
  ['amazon', 'Envío y aduanas', /freight|forwarder|aduana|customs/],
  ['amazon', 'Marca', /uspto|trademark/],
  ['amazon', 'Empresa (LLC)', /\bllc\b|registered agent|northwest regist/],
  ['amazon', 'Creadores de contenido', /\buds\b|content creator|influencer|fiverr|upwork/],
  ['amazon', 'Herramientas', /seller ?central|helium ?10|jungle ?scout|\bgs1\b|canva|sellerboard/],
  ['amazon', 'Reseñas', /\bvine\b|review/],
  ['viajes', 'Transporte', /ryanair|vueling|easyjet|iberia|wizz|renfe|iryo|ouigo|flight|vuelo|airline|airport|aeropuerto/],
  ['viajes', 'Alojamiento', /booking\.com|\bbooking\b|airbnb|hostel|hotel|agoda|hostal/],
  ['viajes', 'Visados y trámites', /\bvisa (on arrival|fee)|evisa|e-visa|visado/],
  ['coche', 'Combustible', /gasolin|repsol|cepsa|moeve|\bgalp\b|\bshell\b|petroprix|plenoil|ballenoil/],
  ['coche', 'Parking y peajes', /peaje|autopista|parking|aparcam|saba\b|telpark|easypark/],
  ['coche', 'Neumáticos', /neumatic|confortauto|euromaster/],
  ['coche', 'Taller y piezas', /taller|norauto|midas|aurgi|feu ?vert|recambio|oscaro|autodoc/],
  ['coche', 'ITV', /\bitv\b/],
  // Sus reglas (30-12-2026): Mutua y Taller Lara son coche, y todo lo que hable de coches
  ['coche', 'Seguro e impuestos', /\bmutua\b|seguro (de |del )?(coche|auto)/],
  ['coche', 'Taller y piezas', /taller|\bcoches?\b|\bautos?\b|automovil|automocion|vehiculo|mecanic|carglass|lavadero|lavado|car ?wash|\bgaraje\b|\bseat\b/],
  ['viajes', 'Transporte', /air ?europa|volotea|transavia|lufthansa|\bklm\b|air ?france|norwegian|tap (air|portugal)|emirates|qatar|air ?asia|jetstar|lion air|skyscanner|kiwi\.com|\bavion|billete|\bgrab\b/],
  ['viajes', 'Alojamiento', /expedia|hostelworld|alojamiento|resort/],
  ['viajes', 'Otros', /viaje|\btrip\b|civitatis|getyourguide|klook|equipaje|aduana de pasajeros/],
  ['amazon', 'Otros', /amazon|amzn|\bamz\b/]
];
function trClassify(desc, amount) {
  const d = plain(desc), learned = trade().rules[merchantKey(desc)];
  if (learned) return { pot: learned.pot, cat: learned.cat, why: '' };
  if (amount > 0 && /transfer|ingreso|sepa|deposit|bizum|top ?up|inbound|nomina|recarga/.test(d)) return { pot: 'pendiente', cat: '', why: 'Dinero que entra. Si ya marcó ✓ esa transferencia en el reparto, elija «No contar».' };
  if (/inter[e]s|interest|dividend|saveback/.test(d)) return { pot: 'pendiente', cat: '', why: 'Intereses o premios: usted decide a qué apartado van.' };
  const r = RULES.find(x => x[2].test(d));
  if (r) return { pot: r[0], cat: r[1], why: '' };
  return { pot: 'pendiente', cat: '', why: 'No sé de qué apartado es.' };
}

/* ---------- Leer archivos (CSV y Excel; el PDF está en pdf.js) ---------- */
function parseCsv(text) {
  const lines = text.split('\n').slice(0, 30).filter(l => l.trim());
  const delim = [';', '\t'].find(d => lines.filter(l => l.includes(d)).length * 2 >= lines.length) || ',';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === delim) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(r => r.some(x => x !== ''));
}
// Un .xlsx es un zip con hojas en XML.
async function unzip(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('no es un Excel');
  const files = {};
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + n));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    files[name] = { method, data: b.subarray(start, start + size) };
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async name => {
    const f = files[name];
    if (!f) return null;
    const bytes = f.method === 0 ? f.data : new Uint8Array(await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    return new TextDecoder().decode(bytes).replace(/<(\/?)[A-Za-z]\w*:(?=[A-Za-z])/g, '<$1');
  };
}
const unxml = s => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(e[1] === 'x' ? 2 : 1), e[1] === 'x' ? 16 : 10)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]);
const xmlText = s => unxml((s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''));
async function parseXlsx(buf) {
  const read = await unzip(buf);
  const shared = ((await read('xl/sharedStrings.xml')) || '').match(/<si\s*\/>|<si[\s>][\s\S]*?<\/si>/g) || [];
  const strings = shared.map(xmlText);
  const names = (((await read('xl/workbook.xml')) || '').match(/<sheet\s[^>]*>/g) || []).map(s => unxml((s.match(/name="([^"]*)"/) || [])[1] || ''));
  const sheets = [];
  for (let n = 1; n <= 40; n++) {
    const xml = await read('xl/worksheets/sheet' + n + '.xml');
    if (xml == null) continue;
    const rows = (xml.match(/<row[\s>][\s\S]*?<\/row>/g) || []).map(r => {
      const row = [], re = /<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g;
      let m;
      while ((m = re.exec(r))) {
        const attr = m[1] || '', inner = m[2] || '', ref = attr.match(/\sr="([A-Z]+)/), type = (attr.match(/\st="(\w+)"/) || [])[1];
        const col = ref ? [...ref[1]].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1 : row.length;
        const val = (inner.match(/<v[^>]*>([\s\S]*?)<\/v>/) || [])[1];
        row[col] = type === 'inlineStr' ? xmlText(inner) : val == null ? '' : type === 's' ? strings[Number(val)] || '' : type === 'str' ? unxml(val) : Number(val);
      }
      return Array.from(row, x => (x == null ? '' : x));
    }).filter(r => r.some(x => x !== ''));
    if (rows.length) sheets.push({ name: names[sheets.length] || 'Hoja ' + n, rows });
  }
  if (!sheets.length) throw new Error('el Excel está vacío');
  return sheets;
}
async function readSheets(file) {
  const buf = await file.arrayBuffer(), b = new Uint8Array(buf);
  if (b[0] === 0x50 && b[1] === 0x4b) return parseXlsx(buf);
  if (b[0] === 0x25 && b[1] === 0x50) return parsePdf(buf);
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('es un Excel antiguo (.xls): guárdelo como .xlsx');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('windows-1252').decode(buf); }
  return [{ name: 'CSV', rows: parseCsv(text.replace(/^﻿/, '')) }];
}

/* ---------- Entender las columnas ---------- */
function parseNum(v) {
  if (typeof v === 'number') return v;
  let s = String(v || '').replace(/[\s €$]|EUR|USD/gi, '').replace(/[−–]/g, '-');
  if (!s) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
  if (/^[+-]/.test(s)) { if (s[0] === '-') neg = true; s = s.slice(1); }
  if (!/^[\d.,']+$/.test(s)) return NaN;
  s = s.replace(/'/g, '');
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = s.replace(/,(?=.*,)/g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return isNaN(n) ? NaN : neg ? -n : n;
}
const MONTH_KEYS = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, mai: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dic: 12, dec: 12, dez: 12 };
function parseDate(v) {
  if (typeof v === 'number') return v > 36000 && v < 80000 ? new Date(Math.round((Math.floor(v) - 25569) * 86400000)).toISOString().slice(0, 10) : null;
  const s = plain(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})(?!\d)/);
  if (m) return validDate(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1]));
  m = s.match(/^(\d{1,2}) (?:de )?([a-z]{3})[a-z.]* (?:de )?(\d{4})/);
  return m && MONTH_KEYS[m[2]] ? validDate(Number(m[3]), MONTH_KEYS[m[2]], Number(m[1])) : null;
}
const COL = {
  date: /fecha|\bdate|datum/, amount: /importe|amount|cantidad|betrag|monto|^valor$|^eur$/, in: /entrada|ingreso|abono|money in|credit|zahlungseingang/,
  out: /salida|cargo|money out|debit|zahlungsausgang/, desc: /concepto|descrip|nombre|^name|comercio|merchant|detalle|beschreibung|^tipo|^type|titel|movimiento|razon|motivo|counterparty_name|payment_reference/
};
function guessMap(rows) {
  const width = Math.max(0, ...rows.slice(0, 200).map(r => r.length));
  for (let h = 0; h < Math.min(30, rows.length); h++) {
    const names = rows[h].map(x => (typeof x === 'string' ? plain(x).trim() : ''));
    const find = re => names.findIndex(n => n && n.length < 40 && re.test(n) && !/saldo|balance/.test(n));
    const date = find(COL.date), amount = find(COL.amount), inn = find(COL.in), out = find(COL.out);
    if (date >= 0 && (amount >= 0 || inn >= 0 || out >= 0)) {
      const used = [date, amount, inn, out];
      const desc = names.map((n, i) => (COL.desc.test(n) && !used.includes(i) ? i : -1)).filter(i => i >= 0);
      const two = inn >= 0 && out >= 0 && inn !== out;
      const extra = ['fee', 'tax'].map(n => names.indexOf(n)).filter(i => i >= 0);
      return { head: h, date, amount: two ? -1 : amount >= 0 ? amount : Math.max(inn, out), in: two ? inn : -1, out: two ? out : -1, desc: desc.length ? desc : [longest(rows, h + 1, width, used)], extra, width };
    }
  }
  // Sin cabecera reconocible: se mira lo que hay en cada columna.
  const score = fn => Array.from({ length: width }, (_, c) => rows.slice(0, 200).filter(r => fn(r[c])).length);
  const best = a => { const m = Math.max(0, ...a); return m ? a.indexOf(m) : -1; };
  const date = best(score(parseDate));
  const nums = score(x => x !== '' && x != null && !parseDate(x) && !isNaN(parseNum(x))); if (date >= 0) nums[date] = 0;
  const amount = best(nums);
  return { head: -1, date, amount, in: -1, out: -1, desc: [longest(rows, 0, width, [date, amount])], width };
}
function longest(rows, from, width, skip) {
  const len = Array.from({ length: width }, (_, c) => skip.includes(c) ? -1 : rows.slice(from, from + 100).reduce((a, r) => a + (typeof r[c] === 'string' && isNaN(parseNum(r[c])) ? r[c].length : 0), 0));
  return len.length ? len.indexOf(Math.max(...len)) : 0;
}
function buildRows(rows, map) {
  const out = [];
  rows.slice(map.head + 1).forEach(r => {
    const date = parseDate(r[map.date]);
    let amount;
    if (map.out >= 0 || map.in >= 0) {
      const o = Math.abs(parseNum(r[map.out]) || 0), i = Math.abs(parseNum(r[map.in]) || 0);
      amount = i - o;
    } else amount = parseNum(r[map.amount]) + sum(map.extra || [], i => parseNum(r[i]) || 0);
    if (!date || !amount || isNaN(amount)) return;
    if (map.unsigned) amount = -Math.abs(amount);
    const desc = map.desc.map(c => String(r[c] == null ? '' : r[c]).trim()).filter(Boolean).join(' · ').slice(0, 120);
    out.push({ date, amount: r2(amount), desc });
  });
  return out;
}

/* ---------- Importar un extracto ---------- */
let trImp = null;
const dupKey = m => m.date + '|' + Number(m.amount).toFixed(2) + '|' + plain(m.desc || '').trim();
function trPrepare() {
  const rows = buildRows(trImp.sheets[trImp.si].rows, trImp.map);
  const have = {};
  trade().movs.forEach(m => { if (m.date) { const k = dupKey(m); have[k] = (have[k] || 0) + 1; } });
  trImp.dups = 0;
  trImp.items = [];
  const rest = rows.filter(r => { const k = dupKey(r); if (!have[k]) return true; have[k]--; trImp.dups++; return false; });
  // El mismo importe con otro texto y a tres días como mucho: es el mismo movimiento (salvo que haya dos)
  const same = trade().movs.filter(m => m.date && have[dupKey(m)] > 0 && !rows.some(r => dupKey(r) === dupKey(m)));
  rest.forEach(r => {
    const i = same.findIndex(m => Math.abs(m.amount - r.amount) < 0.006 && Math.abs(diffDays(m.date, r.date)) <= 3);
    if (i >= 0) { same.splice(i, 1); trImp.dups++; return; }
    trImp.items.push(Object.assign(r, trClassify(r.desc, r.amount)));
  });
  trCorte(rows);
  trImp.items.sort((a, b) => (b.pot === 'pendiente') - (a.pot === 'pendiente') || a.date.localeCompare(b.date));
}
// El total de Trade Republic según Alfred
function trTotal() {
  const pend = sum(trade().movs.filter(m => m.pot === 'pendiente' && m.apply), m => m.amount);
  return r2(sum(Object.keys(TR_POTS), k => (trBal(k) ? trBal(k).balance : 0)) + pend - (typeof cuOutside === 'function' ? cuOutside() : 0));
}
// El saldo final del extracto y su último día (solo PDF, y solo si todas las líneas cuadran)
function trCierre() {
  const c = trImp.sheets[0] && trImp.sheets[0].check;
  return c && c.bal != null ? { bal: c.bal, hasta: buildRows(trImp.sheets[trImp.si].rows, trImp.map).map(r => r.date).sort().pop() } : null;
}
// Lo que Alfred ya sumó con una fecha posterior al extracto
const trDespues = hasta => r2(sum(trade().movs.filter(m => m.apply && m.date > hasta), m => m.amount));
/* Qué movimientos ya están contados en sus saldos. Los extractos se solapan:
   con uno anterior, manda su último día. La primera vez, se busca en qué punto del extracto coincide el saldo. */
function trCorte(rows) {
  const t = trade();
  let desde = t.hasta || null;
  const c = trCierre();
  if (!desde && c) {
    const l = rows.slice().sort((a, b) => a.date.localeCompare(b.date)), target = r2(trTotal() - trDespues(c.hasta));
    let v = c.bal;
    for (let i = l.length - 1; i >= -1; i--) {
      if (Math.abs(v - target) < 0.02) { desde = i < 0 ? addDays(l[0].date, -1) : l[i].date; break; }
      if (i >= 0) v = r2(v - l[i].amount);
    }
    // Sin punto claro: sus saldos ya mandan. Todo es historial y solo se cuadra la diferencia
    if (!desde) desde = c.hasta;
  }
  trImp.desde = desde;
  trImp.items.forEach(x => { if (desde && x.date && x.date <= desde) x.viejo = true; });
  // Un gasto del coche que ya restó del fondo al apuntarlo no se resta otra vez
  const puestos = ((S.car && S.car.expenses) || []).filter(e => e.fondo < 0);
  trImp.items.forEach(x => {
    if (x.viejo || x.amount >= 0) return;
    const i = puestos.findIndex(e => Math.abs(e.fondo - x.amount) < 0.006 && Math.abs(diffDays(e.date, x.date)) <= 6);
    if (i >= 0) { puestos.splice(i, 1); x.viejo = true; }
  });
}
// Traspasos que ya sumó al marcar ✓ en el reparto o en la paga extra: no se cuentan otra vez
function trSkipTicked() {
  const ticked = []; Object.values(fin().months).forEach(m => m.alloc.concat(m.extra ? m.extra.items : []).forEach(a => { if (a.done && a.done.added > 0) ticked.push({ amt: a.done.added, date: a.done.date, used: false }); }));
  // Lo que pasó desde Santander con el botón ya está sumado
  trade().movs.filter(m => m.san).forEach(m => ticked.push({ amt: m.amount, date: m.date, used: false }));
  trImp.items.filter(x => x.amount > 0 && x.pot === 'pendiente' && /transfer/i.test(x.desc)).forEach(x => {
    const h = typeof repSubset === 'function' && repSubset(ticked.filter(a => !a.used && Math.abs(diffDays(a.date, x.date)) <= 12), x.amount, 0.5, 6, true);
    if (h) { h.forEach(a => { a.used = true; }); Object.assign(x, { pot: 'ignorar', cat: '', why: '' }); }
  });
}
function trOpenSheet(si) {
  trImp.si = si;
  trImp.map = guessMap(trImp.sheets[si].rows);
  const sample = buildRows(trImp.sheets[si].rows, trImp.map);
  trImp.map.unsigned = sample.length > 0 && sample.every(r => r.amount > 0);
  trPrepare();
}
function trStartImport(sheets, fileName) {
  trImp = { sheets, file: fileName };
  const sizes = sheets.map(s => buildRows(s.rows, guessMap(s.rows)).length);
  trOpenSheet(sizes.indexOf(Math.max(...sizes)));
  finTab = 'trade'; render();
}
function trSaveImport() {
  const t = trade(); let doubts = 0;
  trImp.items.forEach(x => {
    if (x.pot === 'pendiente') doubts++;
    else if (x.touched && x.amount < 0) t.rules[merchantKey(x.desc)] = { pot: x.pot, cat: x.cat };
    const apply = !x.viejo && trSince(x.date), m = { id: uid(), date: x.date, amount: x.amount, desc: x.desc, pot: x.pot, cat: x.cat || '', apply, src: 'extracto', hoja: apply };
    trAdd(m); sanCola(m, 1);
  });
  const n = trImp.items.length, c = trCierre(); let extra = '';
  if (c && (!t.hasta || c.hasta >= t.hasta)) {
    // Extracto reciente: el total debe ser el del banco. Lo que falte o sobre va a Amazon y queda a la vista
    const dif = r2(c.bal + trDespues(c.hasta) - trTotal());
    if (Math.abs(dif) >= 0.01 && diffDays(c.hasta, today()) <= 5) {
      const m = { id: uid(), date: c.hasta, amount: dif, desc: 'Cuadre con el extracto de Trade Republic', pot: 'amazon', cat: 'Otros', apply: true, src: 'extracto', hoja: true };
      trAdd(m); sanCola(m, 1); extra = ' · cuadrado con el banco: ' + signed(dif) + ' en Amazon';
    }
    t.hasta = c.hasta;
  }
  trImp = null;
  save(); render();
  toast(n + ' movimientos guardados' + (doubts ? ' · ' + doubts + ' sin organizar' : '') + extra);
}
// Archivo privado con los saldos y gastos de partida.
async function trLoadSeed(data) {
  const f = fin(), t = trade();
  const diff = Object.entries(data.pots || {}).filter(([k, v]) => TR_POTS[k] && trBal(k) && Math.abs(trBal(k).balance - v) > 0.001);
  const useFile = !diff.length || await pregunta('Algunos saldos no coinciden\n' + diff.map(([k, v]) => TR_POTS[k].label + ': Alfred ' + money(trBal(k).balance) + ' · archivo ' + money(v)).join('\n'), { si: 'Los del archivo', no: 'Los de Alfred' });
  Object.entries(data.pots || {}).forEach(([k, v]) => { if (TR_POTS[k] && (!trBal(k) || useFile)) f.pots[TR_POTS[k].pot] = { balance: v, date: data.since }; });
  t.movs = t.movs.filter(m => m.src !== 'excel')
    .concat((data.movs || []).map((m, i) => ({ id: 'xl' + i, date: null, amount: m.amount, desc: m.desc, pot: m.pot, cat: m.cat, apply: false, src: 'excel' })));
  t.since = t.since || data.since; t.accounts = data.accounts || []; t.plan = data.plan || []; t.planNote = data.planNote || '';
  finTab = 'trade'; save(); render(); toast('Cuentas de Trade Republic cargadas');
}
async function trFile(file) {
  try {
    if (/\.json$/i.test(file.name)) {
      const data = JSON.parse(await file.text());
      if (!data || !data.alfredTrade) throw new Error('no es un archivo de Trade Republic');
      return await trLoadSeed(data);
    }
    const sheets = await readSheets(file);
    trStartImport(sheets, file.name);
  } catch (e) { trImp = null; dice('No he podido leer el archivo: ' + e.message + '.'); }
}

/* ---------- Pantalla ---------- */
let finTab = 'personal', trPot = 'amazon', trMonth = null;
const opts = (list, sel) => list.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
const potOpts = sel => opts(Object.keys(TR_POTS).concat(Object.keys(TR_OTHER)).map(k => [k, trLabel(k)]), sel);
const catOpts = (pot, sel) => opts([['', '¿En qué?']].concat((TR_CATS[pot] || []).map(c => [c, c])), sel);
const picks = (m, attr) => '<select class="input" ' + attr + ' data-k="pot" aria-label="Apartado">' + potOpts(m.pot) + '</select>' +
  (TR_CATS[m.pot] ? '<select class="input" ' + attr + ' data-k="cat" aria-label="Tipo">' + catOpts(m.pot, m.cat) + '</select>' : '');
const movHead = m => '<div class="tr-top"><span>' + esc(m.desc || 'Sin concepto') + '<small class="sub">' + (m.date ? fmtShortY(m.date) : 'Del Excel, sin fecha') + (m.why ? ' · <em>' + esc(m.why) + '</em>' : '') + '</small></span>' +
  '<b class="' + (m.amount < 0 ? 'neg' : 'pos') + '">' + signed(m.amount) + '</b></div>';
const fileButton = (label, cls) => '<label class="btn ' + cls + '" style="cursor:pointer">' + label + '<input type="file" class="tr-file" accept=".pdf,.csv,.xlsx,.json,text/csv,application/pdf" hidden></label>';

function trImportCard() {
  const map = trImp.map, rows = trImp.sheets[trImp.si].rows, head = map.head >= 0 ? rows[map.head] : [];
  const cols = Array.from({ length: map.width }, (_, i) => [String(i), String(head[i] || 'Columna ' + (i + 1)).slice(0, 30)]);
  const pick = (label, key, none) => '<label class="note">' + label + '<select class="input" data-trmap="' + key + '">' + opts((none ? [['-1', '—']] : []).concat(cols), String(key === 'desc' ? map.desc[0] : map[key])) + '</select></label>';
  const doubts = trImp.items.filter(x => x.pot === 'pendiente').length, old = trImp.items.filter(x => !trSince(x.date)).length;
  return '<section class="card wide c-imp"><h3>Revise el extracto <span class="count">' + esc(trImp.file) + '</span></h3>' +
    '<p class="note"><b>' + trImp.items.length + ' movimientos</b>: ' + (trImp.items.length - doubts) + ' colocados y ' + doubts + ' con dudas (salen primero).' + (trImp.dups ? ' ' + trImp.dups + ' ya estaban y no se repiten.' : '') + '</p>' +
    (trImp.sheets[0].name === 'PDF' ? '<p class="note warn-note">Leído de un PDF: compruebe que lo que entra y lo que sale están bien.</p>' : '') +
    (old ? '<p class="note warn-note">' + old + ' son anteriores al saldo del ' + fmtShortY(trade().since) + ': no cambian el saldo. Si alguno ya venía de su Excel, ponga «No contar».</p>' : '') +
    '<details' + (trImp.items.length ? '' : ' open') + '><summary>Columnas leídas (cambie si algo sale mal)</summary><div class="tr-cols">' +
    (trImp.sheets.length > 1 ? '<label class="note">Hoja<select class="input" data-trmap="sheet">' + opts(trImp.sheets.map((s, i) => [String(i), s.name]), String(trImp.si)) + '</select></label>' : '') +
    pick('Fecha', 'date') + pick('Concepto', 'desc') + pick('Importe', 'amount', true) + pick('Salidas (si van aparte)', 'out', true) + pick('Entradas (si van aparte)', 'in', true) +
    '<label class="note"><input type="checkbox" data-trmap="unsigned"' + (map.unsigned ? ' checked' : '') + '> Los importes sin signo son gastos</label></div></details>' +
    (trImp.items.length ? trImp.items.map((m, i) => '<div class="tr-mov' + (m.pot === 'pendiente' ? ' doubt' : '') + '">' + movHead(m) + '<div class="tr-picks">' + picks(m, 'data-tri="' + i + '"') + '</div></div>').join('') : '<div class="empty">No reconozco movimientos. Revise las columnas.</div>') +
    '<div class="btn-row" style="margin-top:12px">' + (trImp.items.length ? '<button class="btn" data-act="trSave">Guardar ' + trImp.items.length + ' movimientos</button>' : '') + '<button class="btn ghost" data-act="trCancel">Descartar</button></div></section>';
}
function trBalanceCard() {
  const t = trade(), pend = r2(sum(t.movs.filter(m => m.pot === 'pendiente' && m.apply), m => m.amount));
  const total = trTotal();
  return '<section class="card wide c-save"><h3>Trade Republic <span class="count">' + money(total) + '</span></h3><div class="tr-pots">' +
    Object.entries(TR_POTS).map(([k, p]) => { const b = trBal(k); return '<button class="tr-pot" data-act="finPot" data-name="' + esc(p.pot) + '"><small>' + p.icon + ' ' + p.label + '</small><b>' + (b ? money(b.balance) : 'Poner saldo') + '</b><small>' + (b ? 'a ' + fmtShortY(b.date) : '') + '</small></button>'; }).join('') +
    (pend ? '<div class="tr-pot"><small>❓ Sin organizar</small><b>' + signed(pend) + '</b><small>ya cuenta en el total</small></div>' : '') + '</div>' +
    (t.accounts.length ? '<p class="note">Aparte, en otras cuentas: ' + t.accounts.map(a => esc(a.name) + ' ' + num(a.amount) + ' ' + esc(a.cur)).join(' · ') + '. No suman en el total.</p>' : '') +
    '<p class="note" style="margin:10px 0 0">Son los mismos saldos que en «Ahorro». Toque uno para corregirlo.</p></section>';
}
function trFileCard() {
  const empty = !trade().movs.length;
  return '<section class="card"><h3>Extractos y archivos</h3><p class="note">' + (empty ? 'La primera vez, cargue su archivo «trade-republic.json». Después, los extractos del mes en PDF, Excel o CSV.' : 'Suba el extracto del mes en PDF, Excel o CSV. Yo coloco lo que reconozco y le pregunto el resto.') + '</p>' +
    '<div class="btn-row">' + fileButton('📎 Cargar archivo', '') + '<button class="btn ghost" data-act="trNew">+ Movimiento a mano</button><button class="btn ghost" data-act="trSan">Pasar desde Santander</button></div></section>';
}
function trPendingCard() {
  const list = trade().movs.filter(m => m.pot === 'pendiente');
  if (!list.length) return '';
  return '<section class="card wide c-imp"><h3>Sin organizar <span class="count">' + list.length + '</span></h3><p class="note">Elija el apartado de cada uno. Lo recordaré para la próxima vez.</p>' +
    list.map(m => '<div class="tr-mov doubt"><div data-act="trEdit" data-id="' + m.id + '">' + movHead(m) + '</div><div class="tr-picks">' + picks(m, 'data-trm="' + m.id + '"') + '</div></div>').join('') + '</section>';
}
function trAmazonCard() {
  const all = trade().movs.filter(m => m.pot === 'amazon');
  if (!all.length) return '';
  const months = [...new Set(all.filter(m => m.date).map(m => m.date.slice(0, 7)))].sort().reverse();
  if (trMonth !== 'all' && !months.includes(trMonth)) trMonth = months[0] || 'all';
  const list = trMonth === 'all' ? all : all.filter(m => m.date && m.date.startsWith(trMonth));
  const costs = list.filter(m => m.amount < 0 && m.cat !== 'Traspaso a otra cuenta'), spent = r2(-sum(costs, m => m.amount)), got = sum(list.filter(m => m.amount > 0), m => m.amount);
  const by = {};
  costs.forEach(m => { const c = m.cat || 'Sin tipo'; by[c] = r2((by[c] || 0) - m.amount); });
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const perMonth = months.map(k => [k, r2(-sum(all.filter(m => m.date && m.date.startsWith(k) && m.amount < 0), m => m.amount))]);
  const max = Math.max(1, ...perMonth.map(x => x[1]));
  const bar = (label, v, top, c) => '<div class="wk-row"><span class="cn">' + esc(label) + '</span><span class="cb"><span style="width:' + (v / top * 100) + '%"><i style="flex:1;background:' + c + '"></i></span></span><span class="cv">' + money(v) + '</span></div>';
  return '<section class="card wide c-sum"><h3>Costes de Amazon <span class="count">' + money(spent) + '</span></h3>' +
    '<div class="btn-row">' + months.concat('all').map(k => '<button class="btn small' + (trMonth === k ? '' : ' ghost') + '" data-act="trMonth" data-k="' + k + '">' + (k === 'all' ? 'Todo' : monthLabel(k)) + '</button>').join('') + '</div>' +
    (cats.length ? cats.map(([c, v], i) => bar(c, v, cats[0][1], FIN_COLORS[i % FIN_COLORS.length])).join('') : '<div class="empty">Sin costes en este periodo.</div>') +
    (got ? '<div class="sum-line"><span>Ingresos del periodo</span><b>' + money(got) + '</b></div>' : '') +
    (perMonth.length > 1 ? groupHead('Coste por mes', null) + perMonth.map(([k, v]) => bar(monthLabel(k), v, max, FIN_COLORS[0])).join('') : '') +
    (all.some(m => !m.date) ? '<p class="note">Los gastos de su Excel no tienen fecha: solo salen en «Todo».</p>' : '') + '</section>';
}
function trMovsCard() {
  const list = trade().movs.filter(m => m.pot === trPot).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return '<section class="card wide c-exp"><h3>Movimientos <span class="count">' + list.length + '</span></h3><div class="btn-row">' +
    Object.keys(TR_POTS).concat('ignorar').map(k => '<button class="btn small' + (trPot === k ? '' : ' ghost') + '" data-act="trPot" data-k="' + k + '">' + trLabel(k) + '</button>').join('') + '</div>' +
    (list.length ? groupRows('tr' + trPot, list, m => m.desc || m.cat || 'Sin concepto', m => m.amount, m => '<div class="row"><span class="label" data-act="trEdit" data-id="' + m.id + '">' + esc(m.desc || m.cat || 'Sin concepto') + '<small class="sub">' + (m.date ? fmtShortY(m.date) : 'Del Excel') + (m.cat ? ' · ' + esc(m.cat) : '') + '</small></span>' +
      '<span class="meta ' + (m.amount < 0 ? '' : 'pos') + '">' + signed(m.amount) + '</span><button class="icon-btn del" data-act="trDel" data-id="' + m.id + '">×</button></div>') : '<div class="empty">Nada en este apartado.</div>') + '</section>';
}
function trPlanCard() {
  const t = trade();
  if (!t.plan.length) return '';
  return '<section class="card"><h3>Posible 2.º pedido <span class="count">' + money(sum(t.plan, p => p.cost)) + '</span></h3>' +
    t.plan.map(p => '<div class="row"><span class="label">' + esc(p.q) + '<small class="sub">' + esc(p.info || '') + '</small></span><span class="meta">' + money(p.cost) + '</span></div>').join('') +
    (t.planNote ? '<p class="note">' + esc(t.planNote) + '</p>' : '') +
    (trBal('amazon') ? '<div class="sum-line"><span>Saldo Amazon menos el pedido</span><b class="' + (trBal('amazon').balance < sum(t.plan, p => p.cost) ? 'neg' : '') + '">' + money(trBal('amazon').balance - sum(t.plan, p => p.cost)) + '</b></div>' : '') + '</section>';
}
function renderTrade() {
  return '<header class="page-head"><div class="date">Finanzas</div><h1>Trade Republic</h1></header><div class="grid">' +
    (trImp ? trImportCard() : (typeof commandCard === 'function' ? commandCard('trade') : '') + trBalanceCard() + trPendingCard() + trAmazonCard() + trMovsCard() + trFileCard() + trPlanCard()) + '</div>';
}
VIEWS.finanzas = () => '<div class="seg">' + [['personal', '💶 Personal'], ['trade', '🏦 Trade Republic']].map(([k, l]) => '<button class="btn small' + (finTab === k ? '' : ' ghost') + '" data-act="finTab" data-k="' + k + '">' + l + '</button>').join('') + '</div>' +
  (finTab === 'trade' ? renderTrade() : renderFinanzas());

/* ---------- Movimientos a mano y por voz ---------- */
function movForm(m) {
  return '<div class="field-row">' + field('Entra o sale', '<select class="input" name="dir"><option value="-1">Gasto (sale)</option><option value="1"' + (m.amount > 0 ? ' selected' : '') + '>Ingreso (entra)</option></select>') +
    field('Importe (€)', moneyInput('amount', amtText(m.amount == null ? null : Math.abs(m.amount)), 'required')) + '</div>' +
    field('Apartado', '<select class="input" name="pot">' + potOpts(m.pot) + '</select>') +
    field('Tipo', '<select class="input" name="cat">' + opts([['', '¿En qué?']].concat([...new Set([].concat(...Object.values(TR_CATS)))].map(c => [c, c])), m.cat) + '</select>') +
    field('Concepto', inp('desc', m.desc)) + field('Fecha', inp('date', m.date, 'type="date"'), m.src === 'excel' ? 'Opcional' : '');
}
function readMov(fd) {
  const v = evalAmt(fd.get('amount'));
  if (!(v > 0)) { toast('Importe no válido'); return null; }
  return { amount: r2(v * Number(fd.get('dir'))), pot: fd.get('pot'), cat: fd.get('cat'), desc: String(fd.get('desc')).trim(), date: fd.get('date') || null };
}
function trGuess(what, pot) {
  const c = trClassify(what, -1);
  const key = pot || (TR_POTS[c.pot] ? c.pot : /amazon|publicidad|ppc|muestra|envio|resena|marca|llc/.test(plain(what)) ? 'amazon' : /viaje|vuelo|hotel|alojamiento|visado/.test(plain(what)) ? 'viajes' : /coche|gasolina|itv|rueda|bateria|taller|aceite|filtro|luces/.test(plain(what)) ? 'coche' : 'pendiente');
  const w = plain(what);
  const words2 = [['Publicidad (PPC)', /publicidad|ppc/], ['Muestras', /muestra/], ['Envío y aduanas', /envio|aduana/], ['Reseñas', /resena|review|vine/], ['Marca', /marca/], ['Empresa (LLC)', /llc|empresa/],
    ['Pedido de producto', /pedido|unidades|producto/], ['Alojamiento', /alojamiento|hotel|hostal/], ['Transporte', /vuelo|tren|taxi|billete/], ['Visados y trámites', /visado/], ['Comida', /comida|cena/],
    ['ITV', /itv/], ['Neumáticos', /rueda|neumatic/], ['Combustible', /gasolina|gasoil/], ['Taller y piezas', /taller|bateria|aceite|filtro|luces/], ['Parking y peajes', /parking|peaje/]];
  const hit = words2.find(x => x[1].test(w) && (TR_CATS[key] || []).includes(x[0]));
  return { pot: key, cat: hit ? hit[0] : c.pot === key ? c.cat : '' };
}
function tradeSpend(c) {
  const it = c.items[0], g = trGuess(it.what, c.pot);
  const m = { amount: -it.amount, pot: g.pot, cat: g.cat, desc: capital(it.what), date: c.date };
  openModal('¿Apunto este gasto de Trade Republic?', movForm(m) + (c.items.length > 1 ? '<p class="note">He oído ' + c.items.length + ' gastos. Apunto este y después le pregunto el siguiente.</p>' : ''), fd => {
    const v = readMov(fd); if (!v) return false;
    trAdd(Object.assign({ id: uid(), apply: trSince(v.date), src: 'voz' }, v));
    finTab = 'trade'; afterSaved('Apuntado en ' + trLabel(v.pot) + '.');
    const left = c.items.slice(1);
    if (left.length) setTimeout(() => tradeSpend(Object.assign({}, c, { items: left })), 50);
  }, 'Apuntar');
}

Object.assign(ACTIONS, {
  finTab(el) { finTab = el.dataset.k; render(); },
  trPot(el) { trPot = el.dataset.k; render(); },
  trMonth(el) { trMonth = el.dataset.k; render(); },
  trSave() { trSaveImport(); },
  trCancel() { trImp = null; render(); },
  // De Santander a una hucha: suma aquí y resta allí, de una vez
  trSan() {
    openModal('Pasar desde Santander', '<p class="note">Suma en Trade Republic y resta en Santander.</p>' + field('Importe (€)', moneyInput('amount', '', 'required')) +
      field('Apartado', '<select class="input" name="pot">' + opts(Object.keys(TR_POTS).map(k => [k, TR_POTS[k].label]), 'amazon') + '</select>') + field('Fecha', inp('date', today(), 'type="date" required')), fd => {
      const v = evalAmt(fd.get('amount')); if (!(v > 0)) { toast('Importe no válido'); return false; }
      const m = { id: uid(), san: true, apply: true, src: 'manual', amount: r2(v), pot: fd.get('pot'), cat: 'Aportación', desc: 'Desde Santander', date: fd.get('date') };
      trAdd(m); sanCola(m, 1); save(); render(); toast('Hecho. ' + trLabel(m.pot) + ': ' + money(trBal(m.pot).balance));
    }, 'Pasar');
  },
  trNew() {
    openModal('Nuevo movimiento', movForm({ pot: trPot === 'ignorar' ? 'amazon' : trPot, date: today() }), fd => {
      const v = readMov(fd); if (!v) return false;
      trAdd(Object.assign({ id: uid(), apply: trSince(v.date), src: 'manual' }, v)); save(); render(); toast('Apuntado');
    }, 'Apuntar');
  },
  trEdit(el) {
    const m = trade().movs.find(x => x.id === el.dataset.id);
    openModal('Editar movimiento', movForm(m), fd => { const v = readMov(fd); if (!v) return false; sanCola(m, -1); trChange(m, v); if (m.san && !(m.amount > 0 && TR_POTS[m.pot] && m.date)) delete m.san; sanCola(m, 1); save(); render(); });
  },
  trDel(el) {
    const m = trade().movs.find(x => x.id === el.dataset.id); if (!m) return;
    trRemove(m); sanCola(m, -1); save(); render();
    conVuelta('Borrado: ' + (m.desc || 'movimiento') + ', ' + signed(m.amount), () => { if (!trade().movs.some(x => x.id === m.id)) { trAdd(m); sanCola(m, 1); } });
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (!el || !el.dataset) return;
  if (el.classList && el.classList.contains('tr-file')) { if (el.files[0]) trFile(el.files[0]); el.value = ''; return; }
  const d = el.dataset;
  if (d.tri !== undefined) { // corrigiendo el extracto antes de guardar
    const x = trImp.items[Number(d.tri)];
    x[d.k] = el.value; x.touched = true;
    if (d.k === 'pot') { x.cat = ''; x.why = ''; render(); }
  } else if (d.trm !== undefined) { // organizando uno pendiente
    const m = trade().movs.find(x => x.id === d.trm);
    sanCola(m, -1); trChange(m, d.k === 'pot' ? { pot: el.value, cat: '' } : { cat: el.value }); sanCola(m, 1);
    if (m.pot !== 'pendiente' && m.desc && m.amount < 0) trade().rules[merchantKey(m.desc)] = { pot: m.pot, cat: m.cat };
    save(); render();
  } else if (d.trmap !== undefined) {
    if (d.trmap === 'sheet') trOpenSheet(Number(el.value));
    else {
      if (d.trmap === 'unsigned') trImp.map.unsigned = el.checked;
      else if (d.trmap === 'desc') trImp.map.desc = [Number(el.value)];
      else trImp.map[d.trmap] = Number(el.value);
      trPrepare();
    }
    render();
  }
});
render();
