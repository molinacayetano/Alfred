'use strict';
/* 27-12-2026: lee el extracto de eToro en PDF (en el aparato; no se envía a ningún sitio) y saca los datos
   de las gráficas. Usa el lector de pdf.js y la posición de cada casilla en la tabla. */
function etoroPdf(pages) {
  const lines = [];
  pages.forEach((p, n) => p.forEach(l => lines.push({ n, y: l.y, cells: l.cells, t: l.cells.map(c => c.s).join(' ') })));
  const at = (re, from) => lines.findIndex((l, i) => i >= (from || 0) && re.test(l.t));
  const a = at(/^Posiciones cerradas /), b = at(/^Actividad de la cuenta /, a), d = at(/^Dividendos .*\d{4}/, b);
  if (a < 0 || b < 0 || d < 0) throw new Error('no parece el extracto de eToro en español');
  const num = s => (s[0] === '(' ? -1 : 1) * Number(s.replace(/[(),]/g, ''));
  const iso = s => s.slice(6, 10) + '-' + s.slice(3, 5) + '-' + s.slice(0, 2);
  const mid = c => (c.x + c.x2) / 2;
  const NUM = /^\(?[\d,]+\.\d+\)?$/, DT = /^\d\d-\d\d-\d{4} \d\d:\d\d:\d\d$/, ID = /^\d{9,11}$/;
  const numAt = (l, x, tol) => { const c = l.cells.find(c => NUM.test(c.s) && Math.abs(mid(c) - x) < tol); return c ? num(c.s) : null; };
  const eur2 = v => Math.round(v * 100) / 100;

  /* Posiciones cerradas: cada operación ocupa varias líneas y acaba en «Long» o «Short» */
  const head = lines.slice(a, a + 20).flatMap(l => l.cells);
  const colX = re => { const c = head.find(c => re.test(c.s)); if (!c) throw new Error('no reconozco las columnas del extracto'); return mid(c); };
  const xUsd = colX(/^Ganancias \(USD\)/), xEur = colX(/^Ganancias \(EUR\)/);
  const closed = [];
  let cur = null, name = [];
  for (let i = a + 1; i < b; i++) {
    const l = lines[i], last = l.cells[l.cells.length - 1].s, first = l.cells[0];
    const open = l.cells.find(c => DT.test(c.s));
    if (open && /^(Acciones|ETF|CFD|Cripto|Criptodivisas|Crypto)$/.test(last)) {
      cur = { who: l.cells[l.cells.length - 2].s, open: iso(open.s), usd: null };
      closed.push(cur);
    } else if (cur) {
      if (cur.usd === null) { const u = numAt(l, xUsd, 30), e = numAt(l, xEur, 30); if (u !== null && e !== null) { cur.usd = u; cur.eur = e; } }
      if (open && !cur.d) cur.d = iso(open.s);
    }
    if (/Tipo de cambio|Diferencial|Apalancamiento|Copiado desde|^Acción|mercado \(USD\)|^Posiciones|^ID de|^Unidades|^Importe|^Loss/.test(l.t)) { name = []; continue; }
    if (first.x < 60 && ID.test(first.s)) { if (cur && !cur.id) cur.id = first.s; }
    else if (first.x < 60 && !/^(Long|Short)$/.test(first.s)) name.push(first.s);
    if (first.x < 60 && /^(Long|Short)$/.test(first.s)) { if (cur) cur.name = name.join(' '); cur = null; name = []; }
  }
  const good = closed.filter(x => x.id && x.d && x.usd !== null);
  const total = lines.slice(0, a).find(l => /solo posiciones cerradas/.test(l.t));
  const said = total && total.t.match(/solo posiciones cerradas\)\s+(\(?[\d,]+\.\d\d\)?)/);
  const sumUsd = eur2(good.reduce((s, x) => s + x.usd, 0));
  if (!good.length || (said && Math.abs(num(said[1]) - sumUsd) > 0.5)) throw new Error('las sumas no cuadran con el resumen del extracto');

  /* Actividad: ingresos y capital realizado al empezar cada mes */
  const who = [], dep = [], depUsd = [], equity = [], puesto = {};
  let libre = 0; // dinero ingresado que aún no está en ninguna copia
  const meter = (quien, day) => { (puesto[quien] = puesto[quien] || []).push([day, eur2(libre)]); libre = 0; };
  for (let i = b + 1; i < d; i++) {
    const l = lines[i], first = l.cells[0];
    if (!DT.test(first.s) || first.x > 60) continue;
    const day = iso(first.s), eq = numAt(l, 532, 22);
    if (eq !== null) equity.push([day, eq]);
    const copy = l.t.match(/Comenzar a copiar (\S+)/);
    if (copy && !who.includes(copy[1])) who.push(copy[1]);
    if (copy) meter(copy[1], day);
    else if (who.includes(l.cells[1] && l.cells[1].s) && /Account balance to/.test((lines[i - 1] || {}).t || '')) meter(l.cells[1].s, day);
    if (/conversión/.test(((lines[i - 1] || {}).t || '') + l.t + ((lines[i + 1] || {}).t || '')) && first.x < 60) {
      const fee = l.cells.find(c => /^\([\d,]+\.\d\d\)$/.test(c.s) && Math.abs(mid(c) - 310) < 18);
      if (fee) libre += num(fee.s);
    }
    const kind = l.cells[1] && /^(Depósito|Transfer)/.exec(l.cells[1].s);
    if (!kind) continue;
    const usd = numAt(l, 310, 18);
    if (usd === null) continue;
    depUsd.push([day, usd]);
    libre += usd;
    if (kind[1] === 'Depósito') {
      const near = [l, lines[i - 1], lines[i + 1]].filter(x => x && x.n === l.n && Math.abs(x.y - l.y) < 9).flatMap(x => x.cells);
      const e = near.map(c => c.s.match(/([\d,]+\.\d\d) EUR/)).find(Boolean);
      if (e) dep.push([day, num(e[1])]);
    }
  }

  /* Dividendos: cada uno lleva el número de la operación que lo cobró */
  const byId = {};
  good.forEach(x => { byId[x.id] = x; });
  const divs = [];
  for (let i = d + 1; i < lines.length; i++) {
    const l = lines[i], first = l.cells[0];
    const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(first.s);
    if (!m) continue;
    const usd = numAt(l, 232, 28), eur = numAt(l, 306, 28), id = l.cells.find(c => ID.test(c.s));
    if (usd === null || eur === null || !id || !byId[id.s]) continue;
    divs.push({ d: m[3] + '-' + m[2] + '-' + m[1], usd, eur, who: byId[id.s].who, name: byId[id.s].name });
  }

  if (who.length < 1 || !dep.length) throw new Error('no encuentro las copias o los ingresos en el extracto');
  const investors = who.slice(0, 2);
  const period = (lines.slice(0, 20).map(l => l.t.match(/ A (\S+) (\d\d?), (\d{4})/)).find(Boolean)) || null;
  const months = { ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SEPT: 9, SEP: 9, OCT: 10, NOV: 11, DIC: 12 };
  const end = period && months[period[1]] ? period[3] + '-' + String(months[period[1]]).padStart(2, '0') + '-' + String(period[2]).padStart(2, '0') : equity[equity.length - 1][0];
  const start = dep[0][0];
  const summary = lines.slice(0, a).map(l => l.t.match(/Capital no realizado final\s+[\d,]+\.\d\d\s+([\d,]+\.\d\d)/)).find(Boolean);
  const moved = lines.slice(0, a).map(l => l.t.match(/Transfer to Trading \(from eToro Money\)\s+([\d,]+\.\d\d)/)).find(Boolean);

  const list = good.map(x => ({ d: x.d, who: x.who, k: 0, usd: x.usd, eur: x.eur, name: x.name }))
    .concat(divs.map(x => ({ d: x.d, who: x.who, k: 1, usd: x.usd, eur: x.eur, name: x.name })))
    .filter(x => investors.includes(x.who))
    .sort((p, q) => p.d < q.d ? -1 : p.d > q.d ? 1 : 0);
  const names = [], ev = list.map(x => {
    let n = names.indexOf(x.name); if (n < 0) n = names.push(x.name) - 1;
    return [Math.round((Date.parse(x.d) - Date.parse(start)) / 864e5), investors.indexOf(x.who), x.k, Math.round(x.eur * 100), Math.round(x.usd * 100), n];
  });
  const cap = {};
  for (let m = start.slice(0, 7); m <= end.slice(0, 7); m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 7)) {
    const before = equity.filter(x => x[0].slice(0, 7) < m);
    cap[m] = eur2((before.length ? before[before.length - 1][1] : 0) + depUsd.filter(x => x[0].slice(0, 7) === m).reduce((s, x) => s + x[1], 0));
  }
  const user = lines.slice(0, 12).map(l => l.t.match(/Nombre de usuario:\s*(\S+)/)).find(Boolean);
  return { tipo: 'alfred-etoro', v: 1, user: user ? user[1] : '', puesto, start, end, value: summary ? num(summary[1]) : 0, dep, transfer: moved ? num(moved[1]) : 0, who: investors, names, cap, ev };
}
