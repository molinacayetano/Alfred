'use strict';
/* 27-12-2026: hábitos en anillo con historial de puntos, y finanzas como cartera 3D (elegidos por el señor). */
(function () {
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const color = h => HAB_COLORS[S.habits.indexOf(h) % HAB_COLORS.length];
  const face = h => { const hit = HAB_ICONS.find(x => x[0].test(h.name)); return hit ? ico(hit[1], 20) : '<span class="emo">' + esc(h.icon) + '</span>'; };
  const ids = (h, d) => ' data-id="' + h.id + '" data-date="' + d + '"';

  /* ---------- Hábitos: anillo ---------- */
  const R = 33, L = 2 * Math.PI * R;
  function ringRow(hs, date) {
    const off = date > today() ? ' disabled' : '', n = hs.length, q = L / n, gap = n === 1 ? 0 : Math.min(11, q / 3);
    const done = hs.filter(h => hDone(h, date)).length;
    return '<div class="an' + (done === n ? ' win' : '') + '"><div class="an-ring"><svg viewBox="0 0 82 82">' + hs.map((h, k) => {
      const dash = ' cx="41" cy="41" r="' + R + '" stroke-dashoffset="' + -(k * q) + '"';
      return '<circle class="bg"' + dash + ' stroke-dasharray="' + (q - gap) + ' ' + L + '"/><circle class="v" data-k="' + h.id + date + '" data-on="' + (hDone(h, date) ? q - gap : 0) + '"' + dash + ' style="stroke:' + color(h) + ';color:' + color(h) + '"/>';
    }).join('') + '</svg><b>' + (done === n ? '✨' : done + '/' + n) + '</b></div><div class="an-icons">' +
      hs.map(h => '<button class="an-ic' + (hDone(h, date) ? ' on' : '') + '" style="--c:' + color(h) + '" data-act="toggleHabit"' + ids(h, date) + off + ' aria-label="Marcar ' + esc(h.name) + '">' + face(h) + '</button>').join('') + '</div></div>';
  }

  /* ---------- Hábitos: historial de puntos (los 6 días anteriores y el día elegido) ---------- */
  function dots(h, date) {
    let out = '';
    for (let i = 6; i >= 0; i--) {
      const d = addDays(date, -i), on = hDone(h, d), part = !on && h.type === 'number' && Number(hVal(h, d)) > 0;
      const cls = 'pt' + (!on && typeof V !== 'undefined' && V.libre && V.libre(h, d) ? ' libre' : '') + (i ? '' : ' hoy') + (on ? ' on' : part ? ' half' : '') + (habitActive(h, d) ? '' : ' no');
      out += habitActive(h, d) && d <= today()
        ? '<button class="' + cls + '" data-act="toggleHabit"' + ids(h, d) + ' aria-label="' + esc(h.name) + ', ' + fmtShort(d) + '"><i></i></button>'
        : '<span class="' + cls + '"><i></i></span>';
    }
    return out;
  }
  function qty(h, date) {
    if (h.type !== 'number' || date > today()) return '';
    return '<div class="an-qty"><button data-act="habitStep" data-d="-1"' + ids(h, date) + '>−</button><button class="val" data-act="habitSet"' + ids(h, date) + '>' + num(Number(hVal(h, date)) || 0) + ' / ' + num(h.goal) + ' ' + esc(h.unit) + '</button><button data-act="habitStep" data-d="1"' + ids(h, date) + '>+</button></div>';
  }
  const dotRow = (h, date) => '<div class="an-row" style="--c:' + color(h) + '"><span class="an-name">' + esc(h.name) + '</span><span class="an-dots">' + dots(h, date) + '</span></div>' + qty(h, date);

  habitsBlock = function (date, title) {
    const hs = S.habits.filter(h => habitActive(h, date)), n = hs.filter(h => hDone(h, date)).length;
    return '<section class="card"><h3>' + title + ' <span class="count">' + n + ' / ' + hs.length + '</span></h3>' +
      (date > today() ? '<p class="note">Ese día aún no ha llegado.</p>' : '') +
      (hs.length ? ringRow(hs, date) + '<div class="an-hist">' + hs.map(h => dotRow(h, date)).join('') + '</div>' : '<div class="empty">Ese día no toca ningún hábito.</div>') + '</section>';
  };

  let openHeat = null;
  const daysTxt = h => h.days.length === 7 ? 'Todos los días' : h.days.map(i => DOW[i]).join(' · ');
  VIEWS.habitos = function () {
    const d = selDay(), past = d !== today(), hs = S.habits.filter(h => habitActive(h, d));
    let html = '<header class="page-head head-row"><div><div class="date">Hábitos</div><h1>Sus costumbres</h1></div><button class="btn" data-act="newHabit">+ Nuevo hábito</button></header><div class="grid">';
    if (!S.habits.length) return html + '<section class="card wide"><div class="empty">Aún no hay hábitos. Cree el primero.</div></section></div>';
    html += '<section class="card"><h3>Historial</h3>' + S.habits.map(h =>
      '<div class="an-item" style="--c:' + color(h) + '"><div class="an-row"><button class="an-name" data-act="histOpen" data-id="' + h.id + '">' + esc(h.name) + '<small>🔥 ' + streak(h) + ' · ' + pctLast(h, 30) + ' %</small></button><span class="an-dots">' + dots(h, d) + '</span></div>' +
      (openHeat === h.id ? '<div class="an-more"><small>' + daysTxt(h) + (h.type === 'number' ? ' · meta ' + num(h.goal) + ' ' + esc(h.unit) : '') + '</small>' + heatmap(h) + '<div class="btn-row"><button class="btn small ghost" data-act="editHabit" data-id="' + h.id + '">✎ Editar</button><button class="btn small ghost" data-act="delHabit" data-id="' + h.id + '">× Borrar</button></div></div>' : '') + '</div>').join('') +
      '<p class="note">Toque un punto para corregir ese día. Toque el nombre para ver más. Un día libre cada siete no rompe la racha: sale con borde.</p></section>';
    return html + habitMonthCard() + '</div>';
  };

  /* ---------- Finanzas: cartera 3D ---------- */
  let front = 0, curveDay = null;
  function trInfo() {
    if (typeof TR_POTS === 'undefined') return null;
    const pots = Object.entries(TR_POTS).map(([k, p]) => ({ k, p, b: trBal(k) }));
    const pend = r2(sum(trade().movs.filter(x => x.pot === 'pendiente' && x.apply), x => x.amount));
    const outside = typeof cuOutside === 'function' ? cuOutside() : 0;
    return { pots, pend, outside, total: r2(sum(pots, x => x.b ? x.b.balance : 0) + pend - outside) };
  }
  const line = (a, b, attrs) => '<div class="row"' + (attrs || '') + '><span class="label">' + a + '</span><span class="meta">' + b + '</span></div>';
  const fold = (id, c, name, total, inner) => '<details class="grupo ct-fold" data-g="' + id + '"' + (openGroups.has(id) ? ' open' : '') + '><summary><span><i style="--c:' + c + '"></i>' + name + '</span><span class="meta">' + money(total) + '</span></summary>' + (inner || '<div class="empty">Nada.</div>') + '</details>';

  function casaRows(m) {
    if (!(m.casa || []).length) return '';
    const budget = sum(m.alloc.filter(a => /ayuda a casa/i.test(a.name)), a => a.amount), spent = sum(m.casa, c => c.amount);
    return line('Ayuda a casa puesta en compras', money(spent)) + line('<b>Bizum que falta a casa</b>', '<b class="pos">' + money(Math.max(0, r2(budget - spent))) + '</b>');
  }
  function salDetail(key) {
    const m = fin().months[key], t = totals(m);
    const expRow = e => '<div class="row" data-act="finEditExp" data-key="' + key + '" data-id="' + e.id + '"><span class="label">' + esc(e.name) + '</span><span class="meta">' + money(e.amount) + '</span></div>';
    const block = (id, c, name, list) => ({ c, v: sum(list, e => e.amount), html: fold(id, c, name, sum(list, e => e.amount), groupRows(id, list, e => e.name, e => e.amount, expRow)) });
    const blocks = [
      block('ct-fij' + key, 'var(--age)', 'Fijos', m.expenses.filter(e => !e.group && e.kind === 'fijo')),
      block('ct-var' + key, 'var(--inv)', 'Variables y libres', m.expenses.filter(e => !e.group && e.kind !== 'fijo'))
    ].concat(expGroups().filter(g => m.expenses.some(e => e.group === g)).map((g, i) => block('ct-g' + i + key, g === 'Coche' ? 'var(--coc)' : 'var(--sue)', esc(g), m.expenses.filter(e => e.group === g))));
    const weekly = m.alloc.filter(isWeekly), other = m.alloc.filter(a => !isWeekly(a) && a.amount);
    const now = findWeek(today()), week = now && now.key === key ? weekRows(m)[now.i] : null;
    const wv = sum(weekly, a => a.amount), ov = sum(other, a => a.amount);
    blocks.push({ c: 'var(--hab)', v: wv, html: fold('ct-sem' + key, 'var(--hab)', 'Gasto semanal', wv, weekRows(m).map((w, i) => line('Semana ' + (i + 1) + (now && now.key === key && now.i === i ? ' · esta' : ''), 'quedan ' + money(w.left))).join('')) });
    blocks.push({ c: 'var(--aho)', v: ov, html: fold('ct-huc' + key, 'var(--aho)', 'Huchas y préstamo', ov, groupRows('ct-huc' + key, other, a => a.name, a => a.amount, a => line(esc(a.name), money(a.amount)))) });
    const adj = r2(t.rest - (m.salary - t.alloc - t.list));
    return '<section class="card"><h3>' + monthLabel(key) + ' <span class="count">sueldo ' + money(m.salary) + '</span></h3>' +
      '<div class="ct-flow">' + blocks.concat({ c: 'var(--din)', v: t.rest }).filter(b => b.v > 0).map(b => '<i style="flex:' + b.v + ';--c:' + b.c + '"></i>').join('') + '</div>' +
      blocks.map(b => b.html).join('') + (Math.abs(adj) >= 0.01 ? line('Ajustes y lo que arrastra', money(adj)) : '') +
      '<div class="row ct-rest"><span class="label"><b><i style="--c:var(--din)"></i>Queda disponible</b></span><span class="meta ' + (t.rest < 0 ? 'neg' : '') + '"><b>' + money(t.rest) + '</b></span></div>' +
      (week ? '<p class="note">Esta semana quedan <b class="' + (week.left < 0 ? 'neg' : 'pos') + '">' + money(week.left) + '</b></p>' : '') +
      casaRows(m) +
      repCuando(key) +
      finKeys().filter(k => fin().months[k].sinCobrar && today() <= addDays(k + '-01', 6)).map(k => '<div class="btn-row"><button type="button" class="btn" data-act="finCobrado" data-key="' + addMonths(k + '-01', -1).slice(0, 7) + '">💶 Ya he cobrado</button></div>').join('') +
      (puedeCobrar(key) ? '<div class="btn-row"><button type="button" class="btn' + (m.cobrado ? ' ghost' : '') + '" data-act="finCobrado" data-key="' + key + '">' + (m.cobrado ? 'Sueldo contado ✓ · Quitar' : '💶 Ya he cobrado') + '</button></div>' : '') +
      '<div class="btn-row"><label class="btn ghost" style="cursor:pointer">🧾 Revisar con el banco<input type="file" class="aud-file" accept=".json,application/json,.pdf,.csv,.xlsx,text/csv,application/pdf" hidden></label><button type="button" class="btn ghost" data-act="bkFind">🔎 Buscar en el banco</button><button class="btn" data-act="finSec" data-s="sal">Abrir salario y gastos ›</button><button class="btn ghost" data-act="santInfo" data-key="' + key + '">Ver desglose Santander</button></div></section>';
  }
  function loanDetail() {
    const l = fin().loan, paid = l.initial > 0 && l.left != null ? (l.initial - l.left) / l.initial * 100 : null;
    return '<section class="card"><h3>Su camino hasta acabar</h3>' + (paid == null ? '<p class="note">Falta el importe inicial del préstamo.</p>' : '<div class="ct-road" style="--w:' + paid.toFixed(1) + '%"><u></u><b><span>' + ico('car', 22) + '</span></b><s>🏁</s></div>' + line('Pagado', pct(paid))) +
      (l.payment ? line('Cuota', money(l.payment)) : '') + (l.end ? line('Acaba', fmtShortY(l.end)) : '') + '<div class="btn-row"><button class="btn" data-act="finSec" data-s="pre">Abrir préstamo ›</button></div></section>';
  }
  function trDetail(key) {
    const t = trInfo(); if (!t) return '';
    const max = Math.max(1, ...t.pots.map(x => x.b ? x.b.balance : 0)), F = TRG_COL;
    const m = fin().months[key];
    return '<section class="card"><h3>Sus huchas</h3><div class="ct-jars">' + t.pots.map(x => '<button class="ct-jar" data-act="finPot" data-name="' + esc(x.p.pot) + '" style="--c:' + F[x.k] + '">' + (x.b ? '<i style="height:' + Math.max(12, Math.min(82, x.b.balance / max * 82)) + '%"></i>' : '') + '<span>' + x.p.icon + '</span><b>' + (x.b ? money(x.b.balance) : 'Poner saldo') + '</b><small>' + x.p.label + '</small></button>').join('') + '</div>' +
      t.pots.map(x => { const list = m.alloc.filter(a => a.name === x.p.pot && a.amount); return list.length ? line('Este mes a ' + x.p.label, money(sum(list, a => a.amount))) : ''; }).join('') +
      (t.pend ? line('Sin organizar', money(t.pend)) : '') + (t.outside ? line('Fuera de Trade Republic', '−' + money(t.outside)) : '') +
      '<div class="btn-row"><button class="btn" data-act="finSec" data-s="tr">Abrir Trade Republic ›</button><button class="btn ghost" data-act="trSan">Pasar desde Santander</button></div></section>';
  }
  const detail = key => front === 0 ? salDetail(key) : front === 1 ? loanDetail() : front === 2 ? trDetail(key) : invDetail();

  /* Gráfica de abajo: gasto del día a día acumulado, se recorre con el dedo */
  function curveData(key) {
    const m = fin().months[key]; if (!m.weeks || !m.weeks.length) return null;
    const N = m.weeks.length * 7, start = m.weeks[0];
    const T = Math.max(1, Math.min(N, diffDays(start, today()) + 1));
    const per = Array(N).fill(0);
    m.spends.forEach(s => { const i = s.date ? diffDays(start, s.date) : s.week * 7; per[Math.max(0, Math.min(N - 1, i))] += s.amount; });
    let acc = 0;
    const vals = per.slice(0, T).map(v => (acc = r2(acc + v)));
    return { N, T, start, vals, budget: m.weekBudget || 0 };
  }
  function curveCard(key) {
    const c = curveData(key); if (!c) return '';
    const max = Math.max(1, c.budget, ...c.vals) * 1.08, X = i => 6 + i * 328 / (c.N - 1), Y = v => 130 - v / max * 118;
    const d = c.vals.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' '), last = c.vals[c.T - 1];
    curveDay = c;
    return '<section class="card ct-curve"><h3>Gasto del día a día</h3><div class="ct-big" id="ctN">' + money(last) + '</div><p class="note" id="ctT">Pase el dedo por la curva</p><div class="gcurve"><svg viewBox="0 0 340 136"><defs><linearGradient id="ctg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".5"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>' +
      (c.budget ? '<line class="bud" x1="0" x2="340" y1="' + Y(c.budget) + '" y2="' + Y(c.budget) + '"/><text x="4" y="' + (Y(c.budget) - 4) + '">Presupuesto ' + money(c.budget) + '</text>' : '') +
      '<path class="ar" d="' + d + ' L' + X(c.T - 1) + ' 130 L6 130Z" fill="url(#ctg)"/><path class="ln" pathLength="1" d="' + d + '"/><circle id="ctP" class="pulse" cx="' + X(c.T - 1) + '" cy="' + Y(last) + '" r="5"/><circle id="ctD" cx="' + X(c.T - 1) + '" cy="' + Y(last) + '" r="5"/></svg></div></section>';
  }
  function scrub(e) {
    const g = e.target.closest && e.target.closest('.gcurve'); if (!g || !curveDay) return;
    const c = curveDay, r = g.firstChild.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 340;
    const i = Math.max(0, Math.min(c.T - 1, Math.round((x - 6) * (c.N - 1) / 328))), max = Math.max(1, c.budget, ...c.vals) * 1.08;
    for (const id of ['ctP', 'ctD']) { const p = document.getElementById(id); p.setAttribute('cx', 6 + i * 328 / (c.N - 1)); p.setAttribute('cy', 130 - c.vals[i] / max * 118); }
    $('#ctN').textContent = money(c.vals[i]); $('#ctT').textContent = 'Gastado hasta el ' + fmtShort(addDays(c.start, i));
  }
  document.addEventListener('pointerdown', scrub); document.addEventListener('pointermove', scrub);

  finHub = function (key) {
    const l = fin().loan, t = trInfo(), now = findWeek(today()), week = now && now.key === key ? weekRows(fin().months[key])[now.i] : null;
    const cards = [
      ['💶 Santander · debería haber', money(santanderHoy(key)), week ? 'Esta semana quedan ' + money(week.left) : monthLabel(key), 'linear-gradient(135deg,#2c4db5,#6d93f5)'],
      ['🚗 Préstamo pendiente', l.left == null ? '—' : money(l.left), l.payment ? 'Cuota ' + money(l.payment) : '', 'linear-gradient(135deg,#6a2a9e,#c15fbd)'],
      ['🏦 Trade Republic', t ? money(t.total) : '—', 'En sus huchas', 'linear-gradient(135deg,#0a5e50,#27b392)'],
      ['📈 Inversión y jubilación', invC().data ? invMoney(invC().data.total) : invC().informe ? money(invC().informe.value) : '—', invC().data || invC().informe ? 'eToro' : 'Conectar eToro', 'linear-gradient(135deg,#8a4b12,#e3a13b)']
    ];
    return '<div class="ct-wallet">' + cards.map((c, i) => '<button class="wc" data-act="cartera" data-i="' + i + '" style="background:' + c[3] + '"><small>' + c[0] + '</small><b>' + c[1] + '</b><small>' + c[2] + '</small><em></em></button>').join('') + '</div>' +
      '<div id="ctDet">' + detail(key) + '</div>' + curveCard(key);
  };
  // Lo que usan las pantallas nuevas (vivo.js y dinero2.js)
  window.CT = { detalle: (i, key) => { front = i; return detail(key); }, trInfo, curva: curveCard, cara: face, color, puntos: dots, cantidad: qty };
  function layWallet() {
    const els = $$('.ct-wallet .wc'); if (!els.length) return;
    [0, 1, 2, 3].filter(i => i !== front).concat(front).forEach((i, k) => { els[i].style.top = k * 50 + 'px'; els[i].style.zIndex = k + 1; els[i].style.transform = 'scale(' + (1 - (3 - k) * .04) + ')'; els[i].classList.toggle('front', k === 3); });
  }
  Object.assign(ACTIONS, {
    cartera(el) { front = Number(el.dataset.i); layWallet(); $('#ctDet').innerHTML = detail(selKey()); },
    histOpen(el) { openHeat = openHeat === el.dataset.id ? null : el.dataset.id; render(); }
  });

  /* Los arcos del anillo crecen desde como estaban */
  const arcs = {};
  function growRings() {
    $$('.an-ring .v').forEach(c => {
      const k = c.dataset.k, to = c.dataset.on, from = arcs[k] == null ? 0 : arcs[k];
      c.style.transition = 'none'; c.style.strokeDasharray = from + ' ' + L; c.style.opacity = Number(from) ? 1 : 0;
      c.getBoundingClientRect(); c.style.transition = ''; c.style.strokeDasharray = to + ' ' + L; c.style.opacity = Number(to) ? 1 : 0;
      arcs[k] = to;
    });
  }
  function countUp(el) {
    const text = el.textContent, m = text.match(/-?\d[\d.]*,\d\d/); if (!m) return;
    const end = Number(m[0].replace(/\./g, '').replace(',', '.')); let t0;
    requestAnimationFrame(function f(t) {
      t0 = t0 || t; const p = Math.min(1, (t - t0) / 900);
      el.textContent = p < 1 ? text.replace(m[0], (end * (1 - Math.pow(1 - p, 3))).toFixed(2).replace('.', ',')) : text;
      if (p < 1 && el.isConnected) requestAnimationFrame(f);
    });
  }
  let inHub = false;
  /* Marcar pone la meta sola. Solo se pregunta al tocar la cantidad escrita. */
  ACTIONS.habitSet = ACTIONS.cellHabit;
  ACTIONS.cellHabit = el => ACTIONS.toggleHabit(el);
  /* Solo hay animación cuando un hábito se completa */
  let just = null, lastKey = '';
  for (const act of ['toggleHabit', 'habitStep', 'habitSet']) {
    const orig = ACTIONS[act];
    ACTIONS[act] = (el, e) => {
      const h = habitById(el.dataset.id), d = el.dataset.date, was = hDone(h, d);
      just = { id: h.id, date: d, on: () => !was && hDone(h, d) };
      const p = orig(el, e);
      if (p && p.then) p.finally(() => { just = null; }); else just = null;
    };
  }
  function calm() {
    const view = document.getElementById('view');
    const key = location.hash + '|' + (typeof finSec !== 'undefined' ? finSec + finMode + finTab : '');
    const same = key === lastKey; lastKey = key;
    view.classList.toggle('quiet', same);
    if (!same) return;
    view.classList.remove('play');
    if (!just || !just.on()) return;
    $$('[data-act="toggleHabit"][data-id="' + just.id + '"][data-date="' + just.date + '"]', view).forEach(b => {
      b.classList.add('just');
      const box = b.closest('.an'); if (box && box.classList.contains('win')) box.classList.add('just');
    });
  }

  const base = render;
  render = function () {
    base(); calm(); layWallet(); growRings();
    const hub = !!$('.ct-wallet');
    if (hub && !inHub) $$('.wc b').forEach(countUp);
    inHub = hub;
  };
  render();
})();
