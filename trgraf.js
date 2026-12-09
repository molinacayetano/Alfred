'use strict';
/* =========================================================
   Alfred — Trade Republic: Resumen y Gráficos
   Quesitos (cómo se reparte el dinero, en qué se fue el gasto) y
   evolución del saldo. Los datos salen de los saldos y de los movimientos.
   ========================================================= */
const TRG_COL = { amazon: '#FFB86B', viajes: '#7AA2FF', coche: '#4FD1B5' };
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
  const color = k => k === 'total' ? '#7AA2FF' : TRG_COL[k];
  return '<svg class="linechart" viewBox="0 0 ' + w + ' ' + h + '"><line x1="30" y1="' + (h - 24) + '" x2="' + (w - 20) + '" y2="' + (h - 24) + '" stroke="var(--line)"/>' +
    keys.map(k => '<path d="M' + s.map((p, i) => X(i) + ' ' + Y(val(p, k))).join('L') + '" fill="none" stroke="' + color(k) + '" stroke-width="3"/>' +
      s.map((p, i) => '<circle cx="' + X(i) + '" cy="' + Y(val(p, k)) + '" r="6" fill="' + color(k) + '" data-tip="' + esc(fmtShortY(p.d) + ': ' + money(val(p, k))) + '"/>').join('')).join('') + '</svg>';
}
function trgChips(act, cur, extra) {
  return '<div class="lab-chips" style="margin:0 0 10px">' + [['todo', 'Todo']].concat(Object.keys(TR_POTS).map(k => [k, TR_POTS[k].label])).map(([k, l]) => '<button class="chip-pick' + (cur === k ? ' on' : '') + '" data-act="' + act + '" data-k="' + k + '">' + l + '</button>').join('') + '</div>';
}
let trgEvo = 'todo';

function trgView() {
  const key = selKey(), s = trSeries();
  const evo = trgLine(640, 220, trgEvo);
  return '<div class="grid">' + finPieCard('Cómo se reparte el dinero', 'trpots', key) +
    ((cuC().amazon || []).length ? finPieCard('Dónde está el dinero de Amazon', 'tramz', key) : '') +
    '<section class="card wide"><h3>En qué se fue el gasto</h3>' + trgChips('trgPot', trgPot) + (finParts('trspent', key).parts.length ? '<div id="trgSpent">' + trgSpentPie(key) + '</div>' :
      '<div class="empty">Aún no hay gastos apuntados. Cuando anote o suba movimientos, saldrá aquí el quesito.</div>') + '</section>' +
    '<section class="card wide"><h3>Evolución del dinero' + (evo ? ' <button class="link" data-act="trgBig">Ampliar ›</button>' : '') + '</h3>' + trgChips('trgEvo', trgEvo) +
    (evo ? evo + '<p class="note">Cada punto es un día con saldo. Toque uno para verlo. Desde ' + fmtShortY(s[0].d) + '.</p>' :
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
Object.assign(ACTIONS, {
  trgPot(el) { trgPot = el.dataset.k; render(); },
  trgEvo(el) { trgEvo = el.dataset.k; const b = document.getElementById('trgBigBox'); if (b) b.innerHTML = trgLine(760, 300, trgEvo); render(); },
  trgBig() { openModal('Evolución del dinero', trgChips('trgEvo', trgEvo) + '<div id="trgBigBox">' + trgLine(760, 300, trgEvo) + '</div>', () => {}, 'Cerrar'); }
});
