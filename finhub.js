'use strict';
/* =========================================================
   Alfred — Finanzas ordenado
   Portada con tarjetas. Cada apartado tiene Resumen y Gráficos.
   Todas las ruedas y barras se abren en grande al tocarlas.
   ========================================================= */
let finSec = null, finMode = 'res';
const FIN_SECS = [['sal', '💶', 'Salario y gastos'], ['pre', '🚗', 'Préstamo'], ['tr', '🏦', 'Trade Republic']];

/* ---------- Dibujos pequeños ---------- */
function finSpark(vals, color, w, h) {
  if (vals.length < 2) return '';
  const mx = Math.max(...vals), mn = Math.min(...vals), span = mx - mn || 1;
  const pts = vals.map((v, i) => [4 + i * (w - 8) / (vals.length - 1), h - 6 - (v - mn) / span * (h - 14)].map(n => Math.round(n * 10) / 10).join(' '));
  return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none"><path d="M' + pts.join('L') + 'L' + (w - 4) + ' ' + h + 'L4 ' + h + 'Z" fill="' + color + '" opacity=".15"/><path d="M' + pts.join('L') + '" fill="none" stroke="' + color + '" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>';
}
function finLine(vals, w, h, color, tipFn) {
  const mx = Math.max(...vals, 1), pts = vals.map((v, i) => [30 + i * (w - 50) / Math.max(1, vals.length - 1), h - 24 - v / mx * (h - 44)]);
  return '<svg class="linechart" viewBox="0 0 ' + w + ' ' + h + '"><path d="M' + pts.map(p => p.join(' ')).join('L') + 'L' + pts[pts.length - 1][0] + ' ' + (h - 24) + 'L30 ' + (h - 24) + 'Z" fill="' + color + '" opacity=".15"/>' +
    '<path d="M' + pts.map(p => p.join(' ')).join('L') + '" fill="none" stroke="' + color + '" stroke-width="3"/>' +
    pts.map((p, i) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="6" fill="' + color + '" data-tip="' + esc(tipFn(i, vals[i])) + '"/>').join('') + '</svg>';
}

/* ---------- Ruedas que se abren en grande ---------- */
function finParts(kind, key) {
  const f = fin(), m = f.months[key];
  const fix = (list, small, big, of) => {
    const total = sum(list, x => x.v) || 1;
    list.forEach((x, i) => { x.p = x.v / total * 100; x.c = x.c || FIN_COLORS[i % FIN_COLORS.length]; });
    return { parts: list.filter(x => x.v > 0), small, big: money(big == null ? total : big), of, total };
  };
  if (kind === 'alloc') return Object.assign(fix(splitSegs(m).map(s => ({ n: s.n, v: s.v, c: s.c })), 'Sueldo', m.salary, 'del sueldo'), { title: 'Reparto de ' + monthLabel(key).toLowerCase() });
  if (kind === 'cats') return Object.assign(fix(byCat(m.spends).map(([n, v]) => ({ n, v, c: catColor(n) })), 'Día a día', null, 'del día a día'), { title: 'Día a día de ' + monthLabel(key).toLowerCase(), detail: 'dia' });
  if (kind === 'lista') {
    const items = m.expenses.filter(e => e.amount > 0).sort((a, b) => b.amount - a.amount);
    const top = items.slice(0, 8).map(e => ({ n: e.name, v: e.amount })), rest = sum(items.slice(8), e => e.amount);
    if (rest > 0) top.push({ n: 'Otros', v: rest });
    return Object.assign(fix(top, 'Lista', null, 'de la lista'), { title: 'Gastos de la lista de ' + monthLabel(key).toLowerCase(), detail: 'lista' });
  }
  if (kind === 'pots') return Object.assign(fix(Object.entries(f.pots).map(([n, p]) => ({ n, v: p.balance })).filter(x => x.v > 0), 'Ahorrado', null, 'del ahorro'), { title: 'Dinero en cada cuenta de ahorro' });
  if (kind === 'loan') {
    const l = f.loan, left = Math.max(0, l.left - (labX || 0)), paid = Math.max(0, l.initial - left);
    return Object.assign(fix([{ n: 'Ya pagado', v: paid, c: '#4FD1B5' }, { n: 'Pendiente', v: left, c: '#FF7C8E' }], labX > 0 ? 'Con el adelanto' : 'Préstamo', l.initial, 'del préstamo'), { title: labX > 0 ? 'Préstamo pagado con su adelanto de prueba' : 'Cuánto del préstamo está pagado' });
  }
  return null;
}
function finBigPie(d, key) {
  const C = 2 * Math.PI * 80;
  let acc = 0;
  const circles = d.parts.map((s, i) => {
    const len = s.p / 100 * C, c = '<circle data-seg data-act="finSeg" data-i="' + i + '" data-n="' + esc(s.n) + '" data-v="' + esc(money(s.v)) + '" data-p="' + pct(s.p) + '" data-of="' + d.of + '" cx="110" cy="110" r="80" stroke="' + s.c +
      '" stroke-dasharray="' + Math.max(0.5, len - 1.5) + ' ' + C + '" stroke-dashoffset="' + (-acc) + '"/>';
    acc += len; return c;
  }).join('');
  return '<div class="big-donut"><div class="wheel"><svg viewBox="0 0 220 220"><g transform="rotate(-90 110 110)">' + circles + '</g></svg>' +
    '<div class="info"><small>' + d.small + '</small><b>' + d.big + '</b><small>Pase por una parte</small></div></div>' +
    '<div class="legend">' + d.parts.map((s, i) => '<div data-seg data-act="finSeg" data-i="' + i + '" data-n="' + esc(s.n) + '" data-v="' + esc(money(s.v)) + '" data-p="' + pct(s.p) + '" data-of="' + d.of + '"><i style="background:' + s.c + '"></i><span>' + esc(s.n) + '</span><b>' + money(s.v) + ' · ' + pct(s.p) + '</b></div>').join('') + '</div></div>' +
    (d.detail ? monthDetail(key, d.detail) : '');
}
// Tarjeta con una rueda pequeña. Al tocarla se abre en grande.
function finPieCard(title, kind, key) {
  const d = finParts(kind, key);
  if (!d || !d.parts.length) return '<section class="card"><h3>' + title + '</h3><div class="empty">Aún no hay datos para esta gráfica.</div></section>';
  let acc = 0;
  const stops = d.parts.map(s => { const a = acc; acc += s.p; return s.c + ' ' + a + '% ' + acc + '%'; });
  return '<section class="card"><h3>' + title + ' <button class="link" data-act="finPie" data-kind="' + kind + '" data-key="' + key + '">Ampliar ›</button></h3>' +
    '<div class="donut-wrap zoom" data-act="finPie" data-kind="' + kind + '" data-key="' + key + '" title="Ampliar"><div class="donut" style="background:conic-gradient(' + stops.join(',') + ')"><div><b>' + d.big + '</b><small>' + d.small.toLowerCase() + '</small></div></div>' +
    '<div class="legend">' + d.parts.slice(0, 6).map(s => '<div><i style="background:' + s.c + '"></i><span>' + esc(s.n) + '</span><b>' + Math.round(s.p) + '%</b></div>').join('') + '</div></div></section>';
}

/* ---------- Barras por mes que se abren en grande ---------- */
function finMonthBars(title, field, cls, what, key) {
  const year = key.slice(0, 4), data = finKeys().filter(k => k.startsWith(year)).map(monthParts);
  const max = Math.max(1, ...data.map(d => d[field]));
  const month = k => parseYmd(k + '-01').toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  return '<section class="card wide"><h3>' + title + ' · ' + year + '</h3><div class="stack">' + data.map(d => '<div class="b' + (d.k === key ? ' hi' : '') + '" data-act="finMonthOpen" data-key="' + d.k + '" data-v="' + what + '" data-tip="' + esc(monthLabel(d.k) + ': ' + money(d[field])) + '"><span class="tot">' + num(Math.round(d[field])) + '€</span>' +
    '<div class="col" style="height:' + Math.max(3, d[field] / max * 150) + 'px"><div class="' + cls + '" style="flex:1"></div></div><span class="lbl">' + month(d.k) + '</span></div>').join('') + '</div>' +
    '<p class="note">Toque una barra para ver en qué se fue ese mes.</p></section>';
}

/* ---------- Comparar meses (lo eliges tú) ---------- */
const CMP_BASE = [['sueldo', 'Sueldo', 1], ['lista', 'Gastos de la lista', 0], ['dia', 'Día a día', 0], ['ahorro', 'Ahorro', 1], ['pagos', 'Préstamo, ayuda y mentoría', 0], ['total', 'Total del mes', 0], ['sobrante', 'Sobrante', 1]];
const cmpOptions = () => CMP_BASE.concat(fin().cats.map(c => ['cat:' + c, 'Día a día · ' + c, 0]));
function cmpVal(id, k) {
  const m = fin().months[k]; if (!m) return 0;
  const p = monthParts(k);
  if (id === 'sueldo') return m.salary;
  if (id === 'lista') return p.list; if (id === 'dia') return p.day; if (id === 'ahorro') return p.save; if (id === 'pagos') return p.pay; if (id === 'total') return p.v;
  if (id === 'sobrante') return totals(m).rest;
  return sum(m.spends.filter(s => s.cat === id.slice(4)), s => s.amount);
}
function cmpCfg(key) {
  const f = fin(), c = f.cmp || {}, keys = finKeys();
  const a = c.a && keys.includes(c.a) ? c.a : key;
  const b = c.b && keys.includes(c.b) ? c.b : (keys[keys.indexOf(a) - 1] || null);
  return { a, b, pick: (c.pick || ['lista', 'dia', 'ahorro', 'pagos']).filter(id => cmpOptions().some(o => o[0] === id)) };
}
function cmpRows(cfg) {
  if (!cfg.b) return '<div class="empty">Hace falta otro mes para comparar.</div>';
  if (!cfg.pick.length) return '<div class="empty">No hay nada elegido. Pulse «Elegir y comparar».</div>';
  const opts = cmpOptions();
  return cfg.pick.map(id => {
    const o = opts.find(x => x[0] === id), va = cmpVal(id, cfg.a), vb = cmpVal(id, cfg.b), mx = Math.max(Math.abs(va), Math.abs(vb), 1), d = r2(va - vb);
    const good = o[2] ? d >= 0 : d <= 0;
    return '<div class="cmp-row"><div class="cmp-top"><span>' + esc(o[1]) + '</span><span class="' + (d === 0 ? '' : good ? 'pos' : 'neg') + '">' + (d > 0 ? '+' : '') + money(d) + (vb ? ' · ' + (d > 0 ? '+' : '') + pct(d / Math.abs(vb) * 100).replace(/^-/, '−') : '') + '</span></div>' +
      '<div class="cmp-bar"><i style="width:' + Math.abs(va) / mx * 100 + '%;background:var(--accent)"></i></div><small>' + monthLabel(cfg.a) + ': ' + money(va) + '</small>' +
      '<div class="cmp-bar"><i style="width:' + Math.abs(vb) / mx * 100 + '%;background:#6F7C9C"></i></div><small>' + monthLabel(cfg.b) + ': ' + money(vb) + '</small></div>';
  }).join('');
}
function finCmpCard(key) {
  const cfg = cmpCfg(key);
  return '<section class="card wide c-cmp"><h3>' + (cfg.b ? monthLabel(cfg.a) + ' frente a ' + monthLabel(cfg.b) : 'Comparar meses') + ' <button class="link" data-act="finCmp">Elegir y comparar ›</button></h3>' + cmpRows(cfg) + '</section>';
}
function cmpModalBody(key) {
  const cfg = cmpCfg(key), keys = finKeys();
  const sel = (n, cur) => '<select class="input" data-cmp="' + n + '">' + keys.map(k => '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + monthLabel(k) + '</option>').join('') + '</select>';
  return '<div class="field-row"><label class="note">Mes<br>' + sel('a', cfg.a) + '</label><label class="note">Frente a<br>' + sel('b', cfg.b || keys[0]) + '</label></div>' +
    '<div class="cmp-pick">' + cmpOptions().map(o => '<label class="chip-pick' + (cfg.pick.includes(o[0]) ? ' on' : '') + '"><input type="checkbox" data-cmp="pick" value="' + esc(o[0]) + '"' + (cfg.pick.includes(o[0]) ? ' checked' : '') + '>' + esc(o[1]) + '</label>').join('') + '</div>' +
    '<p class="note">Lo que marque se queda en la tarjeta de Gráficos.</p>' + cmpRows(cfg);
}
document.addEventListener('change', e => {
  const el = e.target;
  if (!el.dataset || !el.dataset.cmp) return;
  const f = fin(), key = selKey(), c = f.cmp = f.cmp || {};
  if (el.dataset.cmp === 'pick') { const cur = cmpCfg(key).pick, id = el.value; c.pick = el.checked ? cur.concat(id).filter((x, i, a) => a.indexOf(x) === i) : cur.filter(x => x !== id); }
  else c[el.dataset.cmp] = el.value;
  if (!c.pick) c.pick = cmpCfg(key).pick;
  save(); render();
  const box = document.getElementById('cmpBig'); if (box) box.innerHTML = cmpModalBody(key);
});

/* ---------- Préstamo: cómo baja lo pendiente ---------- */
function loanCurve() {
  const l = fin().loan;
  if (!(l.left > 0 && l.payment > 0 && l.tin != null)) return null;
  const i = l.tin / 1200, out = [l.left];
  let left = l.left;
  for (let n = 0; n < 600 && left > 0.005; n++) { left = left * (1 + i) - l.payment; out.push(Math.max(0, r2(left))); }
  return out.length > 600 ? null : out;
}
function loanChart(w, h) {
  const c = loanCurve(); if (!c) return '';
  const step = Math.max(1, Math.ceil(c.length / 36)), vals = c.filter((_, i) => i % step === 0 || i === c.length - 1);
  const l = fin().loan;
  return finLine(vals, w, h, '#7AA2FF', (i, v) => (i * step >= c.length ? c.length - 1 : i * step) + ' meses: quedarían ' + money(v));
}

/* ---------- Pantallas ---------- */
const finTitle = k => FIN_SECS.find(s => s[0] === k);
function finTile(s, body) { return '<button class="fin-tile' + (s[0] === 'tr' ? ' tr' : '') + '" data-act="finSec" data-s="' + s[0] + '"><div class="ft-h">' + s[1] + ' ' + s[2] + '</div>' + body + '<small class="ft-go">Abrir ›</small></button>'; }
function finHub(key) {
  const f = fin(), m = f.months[key], year = key.slice(0, 4);
  const monthly = finKeys().filter(k => k.startsWith(year)).map(k => monthParts(k).v);
  const loan = f.loan, paid = loan.initial > 0 && loan.left != null ? (loan.initial - loan.left) / loan.initial * 100 : null;
  const now = findWeek(today()), week = now && now.key === key ? weekRows(m)[now.i] : null;
  const amz = typeof trBal === 'function' ? trBal('amazon') : null;
  let trTotal = null;
  if (typeof TR_POTS !== 'undefined') { const t = trade(); trTotal = r2(sum(Object.keys(TR_POTS), k => (trBal(k) ? trBal(k).balance : 0)) + sum(t.movs.filter(x => x.pot === 'pendiente' && x.apply), x => x.amount) - (typeof cuOutside === 'function' ? cuOutside() : 0)); }
  return '<div class="fin-tiles">' +
    finTile(FIN_SECS[0], '<div class="ft-big' + (santanderNow(key) < 0 ? ' neg' : '') + '">' + money(santanderNow(key)) + '</div><small>debería haber en Santander · ' + monthLabel(key).toLowerCase() + ' <span class="link" data-act="santInfo" data-key="' + key + '">ver desglose</span></small>' +
      (week ? '<small>Esta semana quedan <b class="' + (week.left < 0 ? 'neg' : 'pos') + '">' + money(week.left) + '</b></small>' : '') + finSpark(monthly, '#4FD1B5', 240, 60) + '<small class="cap">Lo que fue cada mes de ' + year + '</small>') +
    finTile(FIN_SECS[1], '<div class="ft-big">' + (loan.left == null ? '—' : money(loan.left)) + '</div><small>pendiente' + (loan.payment ? ' · cuota ' + money(loan.payment) : '') + '</small>' + (paid != null ? '<div class="progress"><div style="width:' + Math.max(2, paid) + '%"></div></div><small class="cap">Pagado: ' + pct(paid) + '</small>' : '')) +
    finTile(FIN_SECS[2], '<div class="ft-big">' + (amz ? money(amz.balance) : 'Sin saldo') + '</div><small>Amazon' + (amz ? ' · a ' + fmtShortY(amz.date) : ' · falta ponerlo') + '</small>' + (trTotal == null ? '' : '<small class="cap">Total en Trade Republic: ' + money(trTotal) + '</small>')) + '</div>';
}
function finSecBody(sec, key, m) {
  const cmd = typeof commandCard === 'function' ? commandCard('finanzas') : '';
  if (sec === 'sal') return finMode === 'res'
    ? '<div class="grid">' + cmd + pendCard(key, m) + weeklyCard(key, m) + splitCard(key, m) + expenseCard(key, m) + extraCard(key, m) + hojaCard() + '</div>'
    : '<div class="grid">' + finPieCard('Reparto del sueldo', 'alloc', key) + finPieCard('En qué va el día a día', 'cats', key) + finPieCard('Gastos de la lista', 'lista', key) + finCmpCard(key) + yearCard(key) + finMonthBars('Lo que aparto cada mes', 'save', 'k-save', 'ahorro', key) + summaryCard(key) + '</div>';
  return finMode === 'res' ? '<div class="grid">' + loanCard(key) + '</div>' : labView(key);
}
function finView2() {
  const key = selKey();
  if (!key) return renderFinanzas();
  const m = fin().months[key], keys = finKeys(), i = keys.indexOf(key);
  if (!finSec) return '<header class="page-head"><div class="date">Finanzas</div><h1>Sus cuentas</h1></header>' + finHub(key);
  const t = finTitle(finSec);
  const nav = finSec === 'sal' ? '<div class="btn-row"><button class="btn ghost" data-act="finGo" data-key="' + (keys[i - 1] || key) + '">‹</button>' +
    (i < keys.length - 1 ? '<button class="btn ghost" data-act="finGo" data-key="' + keys[i + 1] + '">›</button>' : '<button class="btn" data-act="finNewMonth">+ Mes siguiente</button>') + '</div>' : '';
  return '<header class="page-head head-row"><div><button class="link" data-act="finSec" data-s="">‹ Finanzas</button><h1>' + t[1] + ' ' + t[2] + (finSec === 'sal' ? ' · ' + monthLabel(key) : '') + '</h1></div>' + nav + '</header>' +
    '<div class="fseg"><button class="' + (finMode === 'res' ? 'on' : '') + '" data-act="finMode" data-m="res">📋 Resumen</button><button class="' + (finMode === 'gra' ? 'on' : '') + '" data-act="finMode" data-m="gra">📊 Gráficos</button></div>' +
    finSecBody(finSec, key, m);
}
VIEWS.finanzas = () => {
  if (typeof finTab !== 'undefined' && finTab === 'trade') return '<button class="link" data-act="finBack">‹ Finanzas</button>' + renderTrade();
  return finView2();
};
Object.assign(ACTIONS, {
  finSec(el) { const s = el.dataset.s || null; if (s === 'tr') { finTab = 'trade'; } else { finSec = s; finTab = 'personal'; } finMode = 'res'; render(); window.scrollTo(0, 0); },
  finBack() { finTab = 'personal'; finSec = null; render(); window.scrollTo(0, 0); },
  finMode(el) { finMode = el.dataset.m; render(); },
  santInfo(el) { openModal('Dinero que debería haber en Santander', santanderInfo(el.dataset.key), () => {}, 'Cerrar'); },
  finPie(el) { const d = finParts(el.dataset.kind, el.dataset.key); if (d) openModal(d.title, finBigPie(d, el.dataset.key), () => {}, 'Cerrar'); },
  finMonthOpen(el) { hideTip(); openMonth(el.dataset.key, el.dataset.v); },
  finCmp() { const key = selKey(); openModal('Comparar meses', '<div id="cmpBig">' + cmpModalBody(key) + '</div>', () => {}, 'Cerrar'); },
  finLab() { finMode = 'gra'; render(); window.scrollTo(0, 0); },
  labMode(el) { labMode = el.dataset.m; labUpdate(); },
  labSet(el) { finSim = el.dataset.x; labUpdate(true); },
  finLoanBig() { openModal('Cómo baja lo pendiente', labChart(760, 300) + '<p class="note">Estimación con su cuota y su interés. Cada punto es un mes.</p>', () => {}, 'Cerrar'); }
});

/* ---------- Préstamo: laboratorio de adelantos (en Gráficos) ---------- */
let labX = 0, labMode = 'short';
const labReady = () => { const l = fin().loan; return l.left > 0 && l.payment > 0 && l.tin != null && simulate(l, 0); };
function labCurve(left, pay) {
  const i = fin().loan.tin / 1200, out = [left];
  let v = left;
  for (let n = 0; n < 600 && v > 0.005; n++) { v = v * (1 + i) - pay; out.push(Math.max(0, r2(v))); }
  return out.length > 600 ? null : out;
}
function labState() {
  const l = fin().loan, raw = evalAmt(finSim), x = raw >= 10 ? Math.min(raw, Math.floor(l.left)) : 0;
  const r = x ? simulate(l, x) : null, pay = r && labMode === 'lower' ? r.lower.payment : l.payment;
  labX = x;
  return { l, x, r, pay, c0: labCurve(l.left, l.payment), c1: r ? labCurve(l.left - x, pay) : null };
}
// Dos líneas: la actual (gris) y la de prueba (verde). Cada punto es un mes y se puede tocar.
function labChart(w, h) {
  const st = labState(); if (!st.c0) return '';
  const len = Math.max(st.c0.length, st.c1 ? st.c1.length : 0), step = Math.max(1, Math.ceil(len / 36)), mx = Math.max(st.l.left, 1);
  const base = st.l.date || today(), at = n => fmtShortY(addMonths(base, n));
  const X = i => 30 + i * (w - 50) / Math.max(1, len - 1), Y = v => h - 24 - v / mx * (h - 44);
  const draw = (c, color, label) => {
    const idx = []; for (let i = 0; i < c.length; i += step) idx.push(i); if (idx[idx.length - 1] !== c.length - 1) idx.push(c.length - 1);
    const d = idx.map(i => X(i) + ' ' + Y(c[i])).join('L');
    return '<path d="M' + d + '" fill="none" stroke="' + color + '" stroke-width="3"/>' + idx.map(i => '<circle cx="' + X(i) + '" cy="' + Y(c[i]) + '" r="6" fill="' + color + '" data-tip="' + esc(label + ' · ' + at(i) + ' (cuota ' + i + '): quedan ' + money(c[i])) + '"/>').join('');
  };
  return '<svg class="linechart" viewBox="0 0 ' + w + ' ' + h + '"><line x1="30" y1="' + (h - 24) + '" x2="' + (w - 20) + '" y2="' + (h - 24) + '" stroke="var(--line)"/>' +
    draw(st.c0, '#8C95A8', 'Como ahora') + (st.c1 ? draw(st.c1, '#4FD1B5', labMode === 'short' ? 'Acabando antes' : 'Pagando menos') : '') + '</svg>' +
    '<div class="legend lab-leg"><div><i style="background:#8C95A8"></i><span>Como ahora</span><b>' + at(st.c0.length - 1) + '</b></div>' +
    (st.c1 ? '<div><i style="background:#4FD1B5"></i><span>' + (labMode === 'short' ? 'Acabando antes' : 'Pagando menos') + '</span><b>' + at(st.c1.length - 1) + '</b></div>' : '') + '</div>';
}
function labOut(key) {
  const st = labState(), l = st.l, r = st.r, base = l.date || today();
  let h = '';
  if (r) {
    const n1 = Math.ceil(r.n0 - r.short.months), end0 = addMonths(base, Math.ceil(r.n0));
    h += '<div class="compare"><button class="opt a' + (labMode === 'short' ? ' sel' : '') + '" data-act="labMode" data-m="short"><small>Acabar antes</small><b>' + fmtShortY(addMonths(base, n1)) + '</b><span>' + monthsText(r.short.months) + ' antes que el ' + fmtShortY(end0) + '. Misma cuota de ' + money(l.payment) + '. Ahorra ' + money(r.short.saved) + '.</span></button>' +
      '<button class="opt b' + (labMode === 'lower' ? ' sel' : '') + '" data-act="labMode" data-m="lower"><small>Pagar menos cada mes</small><b>' + money(r.lower.payment) + ' al mes</b><span>' + money(r.lower.less) + ' menos y acaba igual, el ' + fmtShortY(end0) + '. Ahorra ' + money(r.lower.saved) + '.</span></button></div>' +
      (r.fee > 0 ? '<p class="note">El ahorro ya descuenta ' + money(r.fee) + ' de comisión' + (l.fee == null ? ' (el máximo que permite la ley; confirme la suya)' : '') + '.</p>' : '');
  } else h += '<p class="note">Escriba una cantidad (desde 10 €) o mueva la barra. Las dos gráficas cambiarán a la vez.</p>';
  const chart = labChart(640, 220);
  return h + '<div class="grid">' + (l.initial > 0 ? finPieCard('Cuánto está pagado', 'loan', key) : '') +
    '<section class="card"><h3>Cómo baja lo pendiente <button class="link" data-act="finLoanBig">Ampliar ›</button></h3>' + chart + '<p class="note">Toque un punto para ver el mes.</p></section></div>';
}
function labView(key) {
  const l = fin().loan;
  if (!labReady()) return '<div class="grid"><section class="card wide"><h3>Probar un adelanto</h3><div class="empty">Faltan la cuota, lo pendiente o el interés (TIN) para calcularlo. Complételos en Resumen con ✎.</div></section></div>';
  const max = Math.max(10, Math.floor(l.left)), sug = suggestions(key, l);
  return '<section class="card wide c-loan"><h3>🧪 Probar un adelanto</h3>' +
    '<p class="note" style="margin-top:0">Escriba cuánto adelantaría (admite sumas como 500+200). Se ven al momento el final del préstamo y las dos gráficas.</p>' +
    moneyInput('amount', finSim, 'data-lab="amt" placeholder="Desde 10 €"') +
    '<input type="range" class="lab-range" data-lab="rng" min="0" max="' + max + '" step="10" value="' + Math.min(max, Math.max(0, Math.round(evalAmt(finSim) || 0))) + '" aria-label="Cantidad a adelantar">' +
    '<div class="lab-chips">' + sug.map(o => '<button class="chip-pick" data-act="labSet" data-x="' + o.x + '">' + o.label + ': ' + money(o.x) + '</button>').join('') + [500, 1000, 2000].filter(v => v < l.left).map(v => '<button class="chip-pick" data-act="labSet" data-x="' + v + '">' + money(v) + '</button>').join('') + '<button class="chip-pick" data-act="labSet" data-x="">Quitar</button></div></section>' +
    '<div id="labOut">' + labOut(key) + '</div>' +
    '<p class="note" style="margin-top:10px">Son cuentas orientativas, no asesoramiento financiero. El banco da la cifra exacta. Al adelantar de verdad, actualice lo pendiente en Resumen con ✎.</p>';
}
function labUpdate(sync) {
  const box = document.getElementById('labOut'); if (!box) return;
  if (sync) { // ha cambiado desde un botón: pongo al día la casilla y la barra
    const i = document.querySelector('[data-lab="amt"]'), r = document.querySelector('[data-lab="rng"]');
    if (i) { i.value = finSim; i.closest('.money-box').querySelector('.calc').textContent = calcText(finSim); }
    if (r) r.value = Math.round(evalAmt(finSim) || 0);
  }
  box.innerHTML = labOut(selKey());
}
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.lab; if (!k) return;
  if (k === 'rng') { finSim = Number(e.target.value) >= 10 ? String(e.target.value) : ''; const i = document.querySelector('[data-lab="amt"]'); if (i) { i.value = finSim; i.closest('.money-box').querySelector('.calc').textContent = ''; } }
  else { finSim = e.target.value; const r = document.querySelector('[data-lab="rng"]'); if (r) r.value = Math.min(Number(r.max), Math.round(evalAmt(finSim) || 0)); }
  labUpdate();
});
