'use strict';
/* =========================================================
   Alfred — Trade Republic: Resumen y Gráficos
   Quesitos (cómo se reparte el dinero, en qué se fue el gasto) y
   evolución del saldo. Los datos salen de los saldos y de los movimientos.
   ========================================================= */
const TRG_COL = { amazon: 'var(--coc)', viajes: 'var(--inv)', coche: 'var(--aho)' }; // los mismos que en colorDe()
const TRG_TXT = { amazon: 'var(--coc-l)', viajes: 'var(--inv-l)', coche: 'var(--aho-l)' };
let trgPot = 'todo';

// Una foto del saldo cada día que se abre la pantalla: así la evolución se va llenando sola.
function trSnap() {
  const t = trade(); t.hist = t.hist || {};
  const snap = {}; Object.keys(TR_POTS).forEach(k => { const b = trBal(k); if (b) snap[k] = b.balance; });
  if (!Object.keys(snap).length) return;
  if (JSON.stringify(t.hist[today()]) !== JSON.stringify(snap)) { t.hist[today()] = snap; if (typeof cuSave === 'function') cuSave(); }
}
// Saldo de cada día: la foto, o lo que sale al deshacer los movimientos posteriores.
function trSeries() {
  const t = trade(), hist = t.hist || {}, movs = t.movs.filter(m => m.apply && m.date && TR_POTS[m.pot]);
  const dates = [...new Set(Object.keys(hist).concat(movs.map(m => m.date), today()))].sort();
  return dates.map(d => {
    const v = {}; let any = false;
    Object.keys(TR_POTS).forEach(k => {
      const b = trBal(k);
      if (hist[d] && hist[d][k] != null) { v[k] = hist[d][k]; any = true; }
      else if (b) { v[k] = r2(b.balance - sum(movs.filter(m => m.pot === k && m.date > d), m => m.amount)); any = true; }
      else v[k] = 0;
    });
    return any ? { d, v, total: r2(sum(Object.keys(v), k => v[k])) } : null;
  }).filter(Boolean);
}

/* ---------- Quesitos ---------- */
const trgFinParts = finParts;
finParts = function (kind, key) {
  if (kind === 'trpots') {
    const list = Object.keys(TR_POTS).map(k => ({ n: TR_POTS[k].label, v: trBal(k) ? trBal(k).balance : 0, c: TRG_COL[k] })).filter(x => x.v > 0);
    const total = sum(list, x => x.v) || 1; list.forEach(x => { x.p = x.v / total * 100; });
    return { parts: list, small: 'En total', big: money(total), of: 'del dinero', total, title: 'Cómo se reparte el dinero' };
  }
  if (kind === 'tramz') {
    const a = (cuC().amazon || []), rate = cuC().rate && cuC().rate.v;
    const list = []; a.forEach((x, i) => { const v = r2((x.eur || 0) + (x.usd || 0) * (rate || 0)); if (v > 0) list.push({ n: x.name, v, c: FIN_COLORS[i % FIN_COLORS.length] }); });
    const total = sum(list, x => x.v) || 1; list.forEach(x => { x.p = x.v / total * 100; });
    return { parts: list, small: 'Amazon', big: money(total), of: 'de Amazon', total, title: 'Dónde está el dinero de Amazon' };
  }
  if (kind === 'trspent') {
    const mv = trade().movs.filter(m => m.amount < 0 && TR_POTS[m.pot] && (trgPot === 'todo' || m.pot === trgPot));
    const by = {}; mv.forEach(m => { const n = m.cat || 'Sin tipo'; by[n] = r2((by[n] || 0) - m.amount); });
    const list = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([n, v], i) => ({ n, v, c: FIN_COLORS[i % FIN_COLORS.length] }));
    const total = sum(list, x => x.v) || 1; list.forEach(x => { x.p = x.v / total * 100; });
    return { parts: list, small: 'Gastado', big: money(total), of: 'del gasto', total, title: 'En qué se fue el gasto' };
  }
  return trgFinParts(kind, key);
};

/* ---------- Evolución ---------- */
function trgLine(w, h, only) {
  const s = trSeries(); if (s.length < 2) return '';
  const keys = only === 'todo' ? ['total'] : [only];
  const val = (p, k) => k === 'total' ? p.total : p.v[k];
  const all = s.flatMap(p => keys.map(k => val(p, k))), mx = Math.max(...all, 1), mn = Math.min(...all, 0), span = mx - mn || 1;
  const X = i => 30 + i * (w - 50) / Math.max(1, s.length - 1), Y = v => h - 24 - (v - mn) / span * (h - 44);
  const color = k => k === 'total' ? 'var(--accent)' : TRG_COL[k];
  return '<svg class="linechart" viewBox="0 0 ' + w + ' ' + h + '"><line x1="30" y1="' + (h - 24) + '" x2="' + (w - 20) + '" y2="' + (h - 24) + '" stroke="var(--line)"/>' +
    keys.map(k => '<path d="M' + s.map((p, i) => X(i) + ' ' + Y(val(p, k))).join('L') + '" fill="none" stroke="' + color(k) + '" stroke-width="3"/>' +
      s.map((p, i) => '<circle cx="' + X(i) + '" cy="' + Y(val(p, k)) + '" r="6" fill="' + color(k) + '" data-tip="' + esc(fmtShortY(p.d) + ': ' + money(val(p, k))) + '"/>').join('')).join('') + '</svg>';
}
function trgChips(act, cur, extra) {
  return '<div class="lab-chips" style="margin:0 0 10px">' + [['todo', 'Todo']].concat(Object.keys(TR_POTS).map(k => [k, TR_POTS[k].label])).map(([k, l]) => '<button class="chip-pick' + (cur === k ? ' on' : '') + '" data-act="' + act + '" data-k="' + k + '">' + l + '</button>').join('') + '</div>';
}
/* Evolución: con ejes y cifras, varios ahorros a la vez y el desglose de cada fecha. */
let trgEvo = Object.keys(TR_POTS), trgSel = null;
const trgChipsEvo = () => '<div class="lab-chips" style="margin:0 0 10px">' + Object.keys(TR_POTS).map(k => '<button type="button" class="chip-pick evo' + (trgEvo.includes(k) ? ' on' : '') + '" style="--c:' + TRG_COL[k] + '" data-act="trgEvo" data-k="' + k + '"><i></i>' + TR_POTS[k].label + '</button>').join('') + '</div>';
function trgChart() {
  const all = trSeries(); if (all.length < 2) return '';
  const s = all.slice(-8), ancho = window.innerWidth >= 700, W = ancho ? 720 : 360, H = ancho ? 300 : 260, L = 60, R = 16, T = 20, B = 26;
  const vals = s.flatMap(p => trgEvo.map(k => p.v[k]));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const raw = Math.max(1, (hi - lo) / 4), mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= raw);
  lo = Math.floor(lo / step) * step; hi = Math.ceil((hi + step * 0.3) / step) * step;
  const x = i => L + 14 + i * (W - L - R - 28) / (s.length - 1), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const sel = s.findIndex(p => p.d === trgSel), at = sel < 0 ? s.length - 1 : sel;
  let g = '';
  for (let v = lo; v <= hi + 0.001; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)" stroke-opacity=".55"/><text x="' + (L - 5) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + num(Math.round(v)) + ' €</text>';
  const every = Math.ceil(s.length / 5);
  s.forEach((p, i) => { if ((s.length - 1 - i) % every === 0) g += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + fmtShort(p.d) + '</text>'; });
  g += '<line x1="' + x(at) + '" x2="' + x(at) + '" y1="' + T + '" y2="' + (H - B) + '" stroke="var(--text)" stroke-opacity=".35" stroke-dasharray="3 3"/>';
  trgEvo.forEach(k => {
    g += '<polyline fill="none" stroke="' + TRG_COL[k] + '" stroke-width="2.5" points="' + s.map((p, i) => x(i) + ',' + y(p.v[k])).join(' ') + '"/>' +
      s.map((p, i) => '<circle cx="' + x(i) + '" cy="' + y(p.v[k]) + '" r="' + (i === at ? 6 : 4) + '" fill="' + TRG_COL[k] + '"/>').join('');
  });
  // Cifras: en el punto elegido siempre; en los demás, si no se amontonan.
  s.forEach((p, i) => {
    if (i !== at && (trgEvo.length > 2 || s.length > 6)) return;
    const l = trgEvo.map(k => ({ k, v: p.v[k], y: y(p.v[k]) - 9 })).sort((a, b) => a.y - b.y);
    for (let n = l.length - 2; n >= 0; n--) if (l[n + 1].y - l[n].y < 14) l[n].y = l[n + 1].y - 14;
    l.forEach(o => { g += '<text class="val" x="' + Math.min(W - 22, x(i)) + '" y="' + o.y + '" text-anchor="middle" style="fill:' + TRG_TXT[o.k] + '">' + num(Math.round(o.v)) + '</text>'; });
  });
  const wdt = (W - L - R - 28) / (s.length - 1);
  s.forEach((p, i) => { g += '<rect x="' + (x(i) - wdt / 2) + '" y="0" width="' + wdt + '" height="' + H + '" fill="transparent" data-act="trgPt" data-d="' + p.d + '" role="button" aria-label="' + fmtShort(p.d) + '"/>'; });
  const prev = at ? s[at - 1] : null, cur = s[at];
  const movs = k => trade().movs.filter(m => m.pot === k && m.apply && m.date && m.date <= cur.d && (prev ? m.date > prev.d : m.date === cur.d));
  return '<svg class="linechart evo" viewBox="0 0 ' + W + ' ' + H + '">' + g + '</svg>' +
    '<div class="evo-det"><div class="sub-h">' + fmtShortY(cur.d) + '</div>' + trgEvo.map(k => {
      const d = prev ? r2(cur.v[k] - prev.v[k]) : 0, list = movs(k);
      return '<div class="row"><span class="label"><b style="color:' + TRG_TXT[k] + '">' + TR_POTS[k].label + '</b></span><span class="meta">' + (d ? (d > 0 ? '+' : '') + money(d) + ' · ' : '') + money(cur.v[k]) + '</span></div>' +
        list.map(m => '<div class="row evo-mov"><span class="label">' + esc(m.note || m.cat || (m.amount > 0 ? 'Ingreso' : 'Gasto')) + '</span><span class="meta">' + (m.amount > 0 ? '+' : '') + money(m.amount) + '</span></div>').join('');
    }).join('') + '</div>';
}

function trgView() {
  const key = selKey(), s = trSeries();
  const evo = trgChart();
  return '<div class="grid">' + finPieCard('Cómo se reparte el dinero', 'trpots', key) +
    ((cuC().amazon || []).length ? finPieCard('Dónde está el dinero de Amazon', 'tramz', key) : '') +
    '<section class="card wide"><h3>En qué se fue el gasto</h3>' + trgChips('trgPot', trgPot) + (finParts('trspent', key).parts.length ? '<div id="trgSpent">' + trgSpentPie(key) + '</div>' :
      '<div class="empty">Aún no hay gastos apuntados. Cuando anote o suba movimientos, saldrá aquí el quesito.</div>') + '</section>' +
    '<section class="card wide"><h3>Evolución del dinero' + (evo ? ' <button class="link" data-act="trgBig">Ampliar ›</button>' : '') + '</h3>' + trgChipsEvo() +
    (evo ? evo + '<p class="note">Toque una fecha para ver sus cifras. Desde ' + fmtShortY(s[0].d) + '.</p>' :
      '<div class="empty">La gráfica empieza hoy: Alfred guarda el saldo cada día que abre esta pantalla. Mañana tendrá el segundo punto.</div>') + '</section></div>';
}
function trgSpentPie(key) { const d = finParts('trspent', key); return finBigPie(d, key); }

/* ---------- Pestañas Resumen / Gráficos dentro de Trade Republic ---------- */
const trgRender = renderTrade;
renderTrade = function () {
  trSnap();
  if (typeof trImp !== 'undefined' && trImp) return trgRender();
  const seg = '<div class="fseg"><button class="' + (finMode === 'res' ? 'on' : '') + '" data-act="finMode" data-m="res">📋 Resumen</button><button class="' + (finMode === 'gra' ? 'on' : '') + '" data-act="finMode" data-m="gra">📊 Gráficos</button></div>';
  if (finMode === 'gra') return '<header class="page-head"><div class="date">Finanzas</div><h1>Trade Republic</h1></header>' + seg + trgView();
  const html = trgRender(), i = html.indexOf('</header>') + 9;
  return html.slice(0, i) + seg + html.slice(i);
};
const trgRefresh = () => { const b = document.getElementById('trgBigBox'); if (b) b.innerHTML = trgChipsEvo() + trgChart(); render(); };
Object.assign(ACTIONS, {
  trgPot(el) { trgPot = el.dataset.k; render(); },
  trgEvo(el) { const k = el.dataset.k; if (!trgEvo.includes(k)) trgEvo = Object.keys(TR_POTS).filter(x => x === k || trgEvo.includes(x)); else if (trgEvo.length > 1) trgEvo = trgEvo.filter(x => x !== k); trgRefresh(); },
  trgPt(el) { trgSel = el.dataset.d; trgRefresh(); },
  trgBig() { openModal('Evolución del dinero', '<div id="trgBigBox">' + trgChipsEvo() + trgChart() + '</div>', () => {}, 'Cerrar'); }
});
