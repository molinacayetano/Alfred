'use strict';
/* 27-12-2026: Inversión y jubilación (eToro, solo lectura). Un programa de Google lee la cartera cada día;
   las claves de eToro viven allí, nunca en Alfred. */
const invC = () => { const f = fin(); f.inv = f.inv || {}; return f.inv; };
let invStatus = '', invBusy = false, invScript = '';
function invKey() { const c = invC(); if (!c.key) { c.key = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join(''); save(); } return c.key; }
const invEur = v => { const r = fin().cuentas && fin().cuentas.rate; return r && r.v ? r2(v * r.v) : null; };
const invMoney = v => (invEur(v) == null ? num(v) + ' $' : money(invEur(v)));

async function invSync() {
  const c = invC(); if (!c.url || invBusy) return;
  invBusy = true; invStatus = 'Leyendo eToro…'; invDraw();
  try {
    if (typeof cuRate === 'function') await cuRate();
    const res = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ clave: c.key, desde: c.informe ? c.informe.end : null, rend: c.informe ? [c.informe.user].concat(c.informe.who).filter(Boolean) : [] }) });
    if (!res.ok) throw new Error('error ' + res.status);
    const j = await res.json();
    if (j.error) throw new Error(j.error);
    const ventas = j.ventas, capital = j.capital, fallo = j.ventasError; delete j.ventas; delete j.capital; delete j.ventasError;
    const rend = j.rend, rendFallo = j.rendError; delete j.rend; delete j.rendError;
    if (rend && Object.keys(rend).length) c.rend = Object.assign({}, c.rend, rend);
    invC().data = j; invStatus = fallo ? 'No he podido traer las ventas nuevas: ' + fallo : '';
    const falta = invAdd(ventas, capital); if (falta) invStatus = falta;
    if (rendFallo) invStatus = 'eToro no me da la rentabilidad de ' + rendFallo;
    else if (c.informe && !rend) invStatus = 'Para ver cada periodo, copie el programa nuevo en Google.';
    invC().checked = today(); save();
  } catch (e) { invStatus = 'No he podido leer eToro: ' + e.message; }
  invBusy = false; invDraw();
}
/* Lo vendido después del informe se guarda aparte, por número de operación: así no se cuenta dos veces */
function invAdd(ventas, capital) {
  const c = invC(), inf = c.informe; if (!inf || !ventas) return '';
  const v = (c.vivo = c.vivo || { ventas: {}, cap: {} }), rate = fin().cuentas && fin().cuentas.rate && fin().cuentas.rate.v;
  let otros = 0;
  ventas.forEach(x => {
    if (!(x.f > inf.end) || v.ventas[x.id]) return;
    if (!inf.who.includes(x.quien)) { otros++; return; }
    if (rate) v.ventas[x.id] = { f: x.f, q: x.quien, usd: x.usd, eur: r2(x.usd * rate), n: x.activo };
  });
  Object.assign(v.cap, capital || {});
  v.end = today();
  return otros ? otros + ' ventas no son de ' + inf.who.join(' ni de ') + ' y no salen en las gráficas.' : '';
}
let invJoined = null, invSign = '';
/* El informe más lo nuevo */
function invFull() {
  const c = invC(), inf = c.informe, v = c.vivo;
  if (!inf || !v || !v.end || v.end <= inf.end) return inf;
  const list = Object.values(v.ventas).filter(x => x.f > inf.end), sign = [inf.end, v.end, list.length, Object.keys(v.cap).length].join('|');
  if (sign === invSign && invJoined) return invJoined;
  const names = inf.names.slice();
  const nuevos = list.map(x => { let i = names.indexOf(x.n); if (i < 0) i = names.push(x.n) - 1; return [diffDays(inf.start, x.f), inf.who.indexOf(x.q), 0, Math.round(x.eur * 100), Math.round(x.usd * 100), i]; })
    .filter(e => e[1] >= 0);
  invSign = sign;
  return (invJoined = Object.assign({}, inf, { end: v.end, names, ev: inf.ev.concat(nuevos), cap: Object.assign({}, v.cap, inf.cap) }));
}
function invDraw() { const el = document.getElementById('invBox'); if (el) el.outerHTML = invDetail(); }
const invNow = () => { const d = invC().data; return d ? invEur(d.total) : null; };
/* Cuánto gana o pierde cada copia hoy, según eToro */
function invCopias() {
  const d = invC().data, out = {};
  ((d && d.lista) || []).forEach(x => {
    const quien = /^Copia de (.+)$/.exec(x.nombre), puesto = x.valor - x.ganancia;
    if (quien && puesto > 0 && invEur(x.ganancia) != null) out[quien[1]] = { eur: invEur(x.ganancia), pct: x.ganancia / puesto * 100 };
  });
  return out;
}
const invFile = label => '<label class="btn small ghost" style="cursor:pointer">' + label + '<input type="file" id="invInforme" accept=".pdf,.json,application/pdf,application/json" hidden></label>';
/* La pantalla con el informe; debajo, la conexión diaria */
function invDetail() {
  const inf = invC().informe;
  if (!inf) return '<div id="invBox"><section class="card"><h3>Su informe de eToro</h3><p class="note">Cargue una vez el extracto de eToro en <b>PDF</b> (en español) y verá sus gráficas. Se lee en este aparato.</p><div class="btn-row">' + invFile('Cargar mi informe') + '</div></section>' + invLive() + '</div>';
  return '<div id="invBox">' + ET.html(invFull(), invNow(), invCopias(), invC().rend, fin().cuentas && fin().cuentas.rate && fin().cuentas.rate.v) + '<details class="card"' + (invStatus ? ' open' : '') + '><summary>Cartera de hoy y conexión</summary>' + invLive() + '<div class="btn-row">' + invFile('Cargar otro informe') + '</div></details></div>';
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'invInforme' || !e.target.files[0]) return;
  const file = e.target.files[0], isPdf = /\.pdf$/i.test(file.name);
  if (isPdf) toast('Leyendo el extracto…');
  try {
    const j = isPdf ? etoroPdf(await pdfPages(await file.arrayBuffer())) : JSON.parse(await file.text());
    if (j.tipo !== 'alfred-etoro' || !Array.isArray(j.ev)) throw new Error('otro archivo');
    invC().informe = j; delete invC().vivo; invC().checked = ''; invSign = ''; save(); render(); toast('Informe cargado'); invSync();
  } catch (err) { toast(isPdf ? 'No he podido leer el PDF: ' + err.message : 'Ese archivo no es el informe de Alfred'); }
});

function invCurve(hist) {
  if (!hist || hist.length < 2) return '<p class="note">La gráfica aparecerá cuando haya dos días guardados.</p>';
  const v = hist.map(h => h[1]), mx = Math.max(...v), mn = Math.min(...v), sp = mx - mn || 1;
  const d = v.map((x, i) => (i ? 'L' : 'M') + (4 + i * 332 / (v.length - 1)).toFixed(1) + ' ' + (92 - (x - mn) / sp * 80).toFixed(1)).join(' ');
  return '<div class="gcurve inv"><svg viewBox="0 0 340 100"><path d="' + d + ' L336 98 L4 98Z" fill="var(--teal)" opacity=".18"/><path class="ln" pathLength="1" d="' + d + '"/></svg></div>' +
    '<p class="note">Desde ' + fmtShortY(hist[0][0]) + '. Toque «Actualizar» para traer el último valor.</p>';
}
function invLive() {
  const c = invC(), d = c.data;
  const status = invStatus ? '<p class="note' + (invBusy ? '' : ' warn-note') + '">' + esc(invStatus) + '</p>' : '';
  if (!c.url) return '<section class="card"><h3>Conectar eToro</h3><p class="note">Una vez, en el ordenador. Alfred solo podrá mirar, nunca comprar ni retirar.</p>' +
    '<button class="btn small" data-act="invCopy">1. Copiar el programa</button>' +
    '<p class="note">2. Péguelo en un proyecto nuevo de script.google.com, ponga sus claves allí y publíquelo como aplicación web. 3. Pegue aquí la dirección.</p>' +
    '<form class="spend-form" data-form="invUrl"><input class="input" name="url" placeholder="https://script.google.com/…/exec" autocomplete="off" required><button class="btn">Conectar</button></form></section>';
  const btns = '<div class="btn-row"><button class="btn small" data-act="invSync">Actualizar</button><button class="btn small ghost" data-act="invCopy">Copiar programa</button><button class="btn small ghost" data-act="invOff">Desconectar</button></div>';
  if (!d) return '<section class="card"><h3>eToro</h3>' + (status || '<p class="note">Sin datos todavía.</p>') + btns + '</section>';
  const tot = d.lista.reduce((a, x) => a + Math.max(0, x.valor), 0) || 1;
  const signed2 = v => (v >= 0 ? '+' : '−') + invMoney(Math.abs(v));
  return '<section class="card"><h3>Inversión y jubilación <span class="count">' + fmtShortY(d.fecha) + '</span></h3>' +
    '<div class="ct-big">' + invMoney(d.total) + '</div><p class="note">Gana o pierde <b class="' + (d.ganancia < 0 ? 'neg' : 'pos') + '">' + signed2(d.ganancia) + '</b> · sin invertir ' + invMoney(d.libre) + '</p>' +
    status + invCurve(d.hist) +
    d.lista.map(x => '<div class="row inv-row" style="--w:' + Math.max(0, x.valor / tot * 100).toFixed(1) + '%"><span class="label">' + esc(x.nombre) + '<small class="sub ' + (x.ganancia < 0 ? 'neg' : 'pos') + '">' + signed2(x.ganancia) + (x.valor - x.ganancia > 0 ? ' · ' + (x.ganancia < 0 ? '−' : '+') + num(r2(Math.abs(x.ganancia) / (x.valor - x.ganancia) * 100)) + ' %' : '') + '</small></span><span class="meta">' + invMoney(x.valor) + '</span></div>').join('') +
    (invEur(1) != null ? '<p class="note">eToro da dólares (' + num(d.total) + ' $). Convertido con el cambio del Banco Central Europeo.</p>' : '') + btns + '</section>';
}
FORMS.invUrl = fd => {
  const url = String(fd.get('url')).trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) { toast('Esa dirección no es: debe acabar en /exec'); return; }
  invKey(); invC().url = url; save(); invSync();
};
Object.assign(ACTIONS, {
  invSync() { invSync(); },
  invCopy() {
    if (!invScript) { toast('Aún estoy cargando el programa, pulse otra vez'); return; }
    navigator.clipboard.writeText(invScript.replace('__CLAVE__', invKey())).then(() => toast('Programa copiado'), () => toast('No he podido copiarlo'));
  },
  async invOff() { if (await pregunta('¿Desconectar eToro de Alfred?', { si: 'Desconectar' })) { const c = invC(); delete c.url; delete c.data; delete c.checked; save(); render(); } }
});
fetch('etoro.txt').then(r => r.text()).then(t => { invScript = t; }).catch(() => {});
if (invC().url && invC().checked !== today()) setTimeout(invSync, 4000);
