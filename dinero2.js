'use strict';
/* =========================================================
   Alfred — Dinero con vida (27-12-2026)
   Tarjetas de cristal, río del dinero, cuánto al día, barras por mes,
   mesa de mezclas, recibos, y «Salario y gastos» por pestañas.
   Cada cosa lleva siempre el mismo color: lista = agenda, día a día = hábitos, ahorro = ahorro, pagos = coche, sobrante = dinero.
   ========================================================= */
(function () {
  const { $, $$, W, rueda, llena, eu0, lim, linea } = V;
  const COL = { lista: 'age', dia: 'hab', ahorro: 'aho', pagos: 'coc', resto: 'din' };
  const pc = p => (Math.abs(p) < 10 ? Math.round(p * 10) / 10 : Math.round(p)).toString().replace('.', ',') + ' %';
  const agrupa = l => { const o = {}; l.forEach(x => { const n = String(x[0] || 'Sin nombre').trim(); o[n] = r2((o[n] || 0) + x[1]); }); return Object.entries(o).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); };

  /* ---------- Tarjetas ---------- */
  let abierta = null;
  finHub = function (key) {
    const l = fin().loan, t = CT.trInfo(), now = findWeek(today()), sem = now && now.key === key ? weekRows(fin().months[key])[now.i] : null;
    const pag = l.initial > 0 && l.left != null ? (l.initial - l.left) / l.initial : null, iv = invC(), ks = finKeys().filter(k => k <= key).slice(-7);
    const op = [1, .66, .38], hu = t ? t.pots.filter(x => x.b && x.b.balance > 0) : [], th = sum(hu, x => x.b.balance) || 1;
    const lin = v => { const mx = Math.max(...v, 1), mn = Math.min(...v, 0), s = linea(v.map(x => 50 - (x - mn) / ((mx - mn) || 1) * 42), 300, 56); return '<svg class="lin" viewBox="0 0 300 56" preserveAspectRatio="none" aria-hidden="true"><path d="' + s[1] + '" fill="#fff" opacity=".16"/><path class="pun" d="' + s[0] + '" fill="none" stroke="#fff" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>'; };
    const T = [
      ['din', 'Santander, debería haber', money(santanderNow(key)), sem ? 'Esta semana quedan ' + money(sem.left) : monthLabel(key), ks.length > 1 ? lin(ks.map(k => monthParts(k).v)) : ''],
      ['aho', 'Trade Republic', t ? money(t.total) : '—', '', hu.length ? '<span class="hu"><span class="hb2">' + hu.map((h, i) => '<i style="flex:' + h.b.balance + ';opacity:' + op[i % 3] + '"></i>').join('') + '</span><span class="hl">' + hu.map((h, i) => '<span><i style="opacity:' + op[i % 3] + '"></i>' + esc(h.p.label.split(' y ')[0]) + '</span>').join('') + '</span></span><span class="hg">' + hu.map((h, i) => '<span class="hf"><i style="height:' + Math.max(6, h.b.balance / Math.max(...hu.map(x => x.b.balance)) * 92) + '%;opacity:' + op[i % 3] * .5 + '"></i><b>' + eu0(h.b.balance) + '</b><small>' + esc(h.p.label.split(' y ')[0]) + '</small><small>' + Math.round(h.b.balance / th * 100) + ' %</small></span>').join('') + '</span>' : ''],
      ['inv', 'Inversión y jubilación', iv.data ? invMoney(iv.data.total) : iv.informe ? money(iv.informe.value) : '—', iv.data || iv.informe ? 'eToro' : 'Conectar eToro', ''],
      ['coc', 'Préstamo pendiente', l.left == null ? '—' : money(l.left), l.payment ? 'Cuota ' + money(l.payment) : '', pag == null ? '' : '<span class="hu"><span class="v-pro"><i style="width:' + pag * 100 + '%"></i></span><span class="hl"><span>Pagado el ' + pc(pag * 100) + '</span></span></span>']
    ];
    const DET = [0, 2, 3, 1];
    return '<div class="v-car' + (abierta != null ? ' hay' : '') + '">' + T.map((c, i) => '<button type="button" class="t vk' + (abierta === i ? ' ab' : '') + (i === 1 && hu.length ? ' tr' : '') + '" data-act="cartera" data-i="' + i + '" data-det="' + DET[i] + '" aria-expanded="' + (abierta === i) + '" style="' + W(c[0]) + ';--n:' + i + ';--d:' + i * 1.3 + 's"><span class="et">' + c[1] + '</span><b>' + c[2] + '</b>' + (c[3] ? '<small>' + c[3] + '</small>' : '') + c[4] + '</button>').join('') + '</div>' +
      '<div id="ctDet">' + (abierta != null ? CT.detalle(DET[abierta], key) : '') + '</div>' +
      (abierta == null ? '<div class="v-pila"><section class="card v-sec" style="--c:var(--din-l)"><h3>El río del dinero <span class="count">' + monthLabel(key) + '</span></h3><div data-pz="rio" data-key="' + key + '"></div></section><section class="card v-sec" style="--c:var(--din-l)"><h3>Cuánto puede gastar al día</h3><div data-pz="ritmo" data-key="' + key + '"></div></section></div>' : '');
  };
  ACTIONS.cartera = el => { const i = Number(el.dataset.i); abierta = abierta === i ? null : i; const c = el.closest('.v-car'); $$('.t', c).forEach((b, j) => { b.classList.toggle('ab', abierta === j); b.setAttribute('aria-expanded', abierta === j); }); c.classList.toggle('hay', abierta != null); setTimeout(render, V.quieto ? 0 : 420); };
  window.addEventListener('hashchange', () => { abierta = null; });

  /* ---------- Río ---------- */
  function cauces(key) {
    const m = fin().months[key], t = totals(m), p = monthParts(key), sinG = kind => m.expenses.filter(e => !e.group && (kind === 'fijo') === (e.kind === 'fijo'));
    const G = [];
    const pon = (n, v, c, hijos, tipo) => { if (v > 0.004) G.push({ n, v: r2(v), c, h: hijos, tipo }); };
    const fij = sinG('fijo'), varr = sinG('x');
    pon('Fijos', sum(fij, e => e.amount), 'age', agrupa(fij.map(e => [e.name, e.amount])));
    pon('Variables', sum(varr, e => e.amount), 'inv', agrupa(varr.map(e => [e.name, e.amount])));
    expGroups().forEach(g => { const l = m.expenses.filter(e => e.group === g); pon(g, sum(l, e => e.amount), g === 'Coche' ? 'coc' : 'sue', agrupa(l.map(e => [e.name, e.amount]))); });
    const wk = sum(m.alloc.filter(isWeekly), a => a.amount), cs = byCat(m.spends), gast = sum(cs, c => c[1]);
    pon('Día a día', wk, 'hab', cs.map(c => [c[0], c[1]]).concat(wk > gast ? [['Sin gastar', r2(wk - gast)]] : []));
    pon('Ahorro', p.save, 'aho', p.savings.map(a => [a.name, a.amount]).filter(a => a[1] > 0)); pon('Pagos', p.pay, 'coc', p.paid.map(a => [a.name, a.amount]).filter(a => a[1] > 0)); pon('Sin repartir', t.rest, 'din', []);
    const T = sum(G, g => g.v); return { G, T, sueldo: Math.abs(T - m.salary) < 0.02 };
  }
  let rama = null;
  PZ.rio = e => {
    const key = e.dataset.key, { G, T, sueldo } = cauces(key);
    if (!G.length) { e.innerHTML = '<div class="empty">Ponga el sueldo del mes y verá adónde va.</div>'; return; }
    e.classList.add('v-flu', 'v-anima');
    const dib = () => {
      const g = G.find(x => x.n === rama && x.h.length), L = g ? g.h.map(x => ({ n: x[0], v: x[1], c: g.c })) : G, tt = g ? sum(L, x => x.v) : T, n = L.length, fila = g ? 54 : 68, H = Math.max(g ? 220 : 340, n * fila + (n - 1) * 8), gap = 8, alto = (H - gap * (n - 1)) / n, tot = Math.min(190, H * .55), or = g ? g.c : 'din';
      let o = (H - tot) / 2, s = '<defs>' + L.map((l, i) => '<linearGradient id="rio' + i + '"><stop style="stop-color:var(--' + or + '-m)"/><stop offset=".55" style="stop-color:var(--' + l.c + ')"/><stop offset="1" style="stop-color:var(--' + l.c + '-m)"/></linearGradient>').join('') + '</defs>';
      L.forEach((l, i) => { const w = Math.max(2, l.v / tt * tot), cy = i * (alto + gap) + alto / 2, h = Math.min(w, alto * .8), y = cy - h / 2; s += '<path d="M0 ' + o + 'C50 ' + o + ' 50 ' + y + ' 100 ' + y + 'V' + (y + h) + 'C50 ' + (y + h) + ' 50 ' + (o + w) + ' 0 ' + (o + w) + 'Z" fill="url(#rio' + i + ')" opacity="' + (g ? Math.max(.4, .92 - i * .1) : .92) + '"/><path class="corre" style="animation-delay:-' + i * .4 + 's" d="M0 ' + (o + w / 2) + 'C50 ' + (o + w / 2) + ' 50 ' + cy + ' 100 ' + cy + '" fill="none" stroke="#fff" stroke-width="' + Math.min(4, w) + '" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".9"/>'; o += w; });
      e.style.height = H + 'px';
      e.innerHTML = '<div class="org vk" style="' + W(or) + '"><span class="et">' + (g ? esc(g.n) : sueldo ? 'Sueldo' : 'Dinero del mes') + '</span><b>' + eu0(tt) + '</b>' + (g ? '<button type="button" class="btn small" data-vuelve="1">Volver</button>' : '') + '</div><svg preserveAspectRatio="none" viewBox="0 0 100 ' + H + '" style="height:' + H + 'px" aria-hidden="true">' + s + '</svg><div class="des2' + (g ? ' fino' : '') + '">' +
        L.map((l, i) => '<button type="button" class="vk" data-n="' + esc(l.n) + '"' + (g || !l.h.length ? ' data-fin="1"' : '') + ' style="' + W(l.c) + ';--d:' + i * .8 + 's"><span class="et">' + esc(l.n) + '</span><b>' + (g ? money(l.v) : eu0(l.v)) + '</b><span class="et">' + pc(l.v / T * 100) + (g ? '' : sueldo ? ' del sueldo' : ' del mes') + '</span></button>').join('') + '</div>';
      V.montar(e);
    };
    e.onclick = ev => { if (ev.target.closest('[data-vuelve]')) { rama = null; return dib(); } const b = ev.target.closest('.des2 button'); if (b && !b.dataset.fin) { rama = b.dataset.n; dib(); } };
    dib();
  };

  /* ---------- Cuánto puede gastar al día ---------- */
  let porDia = null, porDiaKey = '';
  PZ.ritmo = e => {
    const key = e.dataset.key, m = fin().months[key], rows = weekRows(m); if (!rows.length) { e.innerHTML = '<div class="empty">Este mes no tiene semanas.</div>'; return; }
    const N = rows.length * 7, ini = m.weeks[0], h = diffDays(ini, today()) + 1, hoy = lim(h, 1, N), por = Array(N).fill(0);
    m.spends.forEach(s => { por[lim(s.date ? diffDays(ini, s.date) : s.week * 7, 0, N - 1)] += s.amount; });
    const gastado = sum(por), queda = rows[rows.length - 1].left, total = r2(queda + gastado); let a = 0; const Q = por.slice(0, hoy).map(v => r2(total - (a = r2(a + v)))), q0 = Q[hoy - 1], dias = h > N ? 0 : h < 1 ? N : N - hoy;
    if (h > N) { e.innerHTML = '<p class="v-cen">El mes se cerró con <b class="' + (queda < 0 ? 'neg' : 'pos') + '">' + money(queda) + '</b>.</p>'; return; }
    const medio = hoy > 0 ? gastado / hoy : 0, justo = dias ? q0 / dias : q0, mx = Math.max(10, Math.ceil(Math.max(justo * 2, medio * 1.6, 10) / 5) * 5), mxQ = Math.max(1, ...Q, total);
    if (porDia == null || porDiaKey !== key) { porDia = Math.min(mx, Math.round(medio)); porDiaKey = key; }
    const X = d => 34 + (d - 1) / Math.max(1, N - 1) * 590, Y = v => 180 - Math.max(0, v) / mxQ * 150, fe = i => fmtShort(addDays(ini, i - 1));
    e.innerHTML = '<div class="v-rit"><div><small>' + (dias ? 'A este ritmo acaba el mes con' : 'Acaba el mes con') + '</small><b class="v-gr n"></b></div><p class="tx"></p></div><svg class="v-cu" viewBox="0 0 640 215" role="img" aria-label="Dinero del día a día que queda, y hacia dónde va"></svg>' + (dias ? '<label class="v-cen lb"></label><input type="range" class="v-ran" min="0" max="' + mx + '" step="1" value="' + porDia + '" aria-label="Gasto al día">' : '');
    const dib = () => {
      const g = porDia, fi = r2(q0 - g * dias), cero = fi < 0 && g ? hoy + Math.max(0, q0) / g : N, col = fi < 0 ? 'var(--danger)' : fi < total * .08 ? 'var(--warn)' : 'var(--ok)', pts = Q.map((v, i) => X(i + 1) + ' ' + Y(v)).join('L');
      rueda($('.n', e), money(fi), 'ritmo'); $('.n', e).style.color = col; if ($('.lb', e)) $('.lb', e).textContent = 'Si gasta ' + eu0(g) + ' al día';
      $('.tx', e).textContent = q0 <= 0 ? 'Ya ha gastado lo previsto para el mes.' : fi < 0 ? 'Se queda sin dinero hacia el ' + fe(Math.floor(cero)) + '.' : dias ? 'Para llegar justo: ' + money(Math.floor(justo * 100) / 100) + ' al día.' : 'Es el último día del mes.';
      $('.v-cu', e).innerHTML = '<path d="M34 180H624" stroke="var(--line)" stroke-width="2"/><path d="M' + X(1) + ' ' + Y(total) + 'L' + X(N) + ' ' + Y(0) + '" stroke="var(--muted)" stroke-width="2" stroke-dasharray="3 7"/><path d="M' + pts + 'L' + X(hoy) + ' 180L34 180Z" fill="var(--din)" opacity=".18"/><path d="M' + pts + '" fill="none" stroke="var(--din)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>' + (dias ? '<path d="M' + X(hoy) + ' ' + Y(q0) + 'L' + X(cero) + ' ' + Y(Math.max(0, fi)) + '" stroke="' + col + '" stroke-width="4" stroke-dasharray="1 9" stroke-linecap="round"/><circle cx="' + X(cero) + '" cy="' + Y(Math.max(0, fi)) + '" r="7" fill="' + col + '"/>' : '') + '<circle cx="' + X(hoy) + '" cy="' + Y(q0) + '" r="8" fill="#fff"/><text x="' + lim(X(hoy), 90, 540) + '" y="' + Math.max(20, Y(q0) - 16) + '" text-anchor="middle" class="f">Hoy, ' + eu0(q0) + '</text><text x="34" y="207">' + fe(1) + '</text><text x="624" y="207" text-anchor="end">' + fe(N) + '</text>';
    };
    const r = $('.v-ran', e); if (r) { V.rango(r); r.addEventListener('input', () => { porDia = +r.value; dib(); }); } dib();
  };

  /* ---------- Barras por mes ---------- */
  let mesSel = null, parte = -1;
  const PT = [['lista', 'list', 'Lista de gastos'], ['dia', 'day', 'Día a día'], ['ahorro', 'save', 'Ahorro'], ['pagos', 'pay', 'Pagos']];
  function trozos(key, i) {
    const m = fin().months[key], p = monthParts(key);
    return i === 0 ? agrupa(m.expenses.map(e => [e.name, e.amount])) : i === 1 ? byCat(m.spends).filter(x => x[1] > 0) : (i === 2 ? p.savings : p.paid).map(a => [a.name, a.amount]).sort((a, b) => b[1] - a[1]);
  }
  PZ.meses = e => {
    const key = e.dataset.key, y = key.slice(0, 4), D = finKeys().filter(k => k.startsWith(y)).map(monthParts), MS = k => parseYmd(k + '-01').toLocaleDateString('es-ES', { month: 'long' });
    if (!mesSel || !D.some(d => d.k === mesSel)) mesSel = key; let pri = !V.tranquilo();
    const vv = (d, k) => Math.max(0, d[PT[k][1]]), tot = d => sum(PT, (_, k) => 0) + PT.reduce((a, _, k) => a + vv(d, k), 0), mx = Math.max(1, ...D.map(tot));
    e.innerHTML = '<div class="v-cen"><small class="m"></small><div class="v-gr n"></div><small class="cp"></small></div><svg class="v-anima" viewBox="0 0 400 220" role="img" aria-label="Dónde fue el dinero cada mes"></svg><div class="v-pil"></div><div class="v-mas"><div></div></div>';
    const s = $('svg', e), nn = D.length, paso = Math.min(46, 372 / (nn + .8)), ancho = paso * .78, sob = 400 - paso * nn - paso * .8, x0 = sob / 2;
    const dib = () => {
      const el = D.findIndex(d => d.k === mesSel), d = D[el], ant = el ? D[el - 1] : null, v = q => parte < 0 ? tot(q) : vv(q, parte), t = v(d), a = ant ? v(ant) : 0;
      s.innerHTML = D.map((q, i) => {
        const on = i === el, w = on ? ancho + paso * .7 : ancho, x = x0 + i * paso + (i > el ? paso * .7 : 0); let yy = 190, r = on ? '<rect x="' + (x - 4) + '" y="0" width="' + (w + 8) + '" height="216" rx="14" fill="var(--text)" opacity=".13"/>' : '';
        PT.forEach((p, k) => { const h = vv(q, k) / mx * 178; if (h < .6) return; yy -= h; const dim = parte >= 0 && parte !== k; r += '<rect class="' + (pri ? 'b' : '') + '" style="animation-delay:' + i * 40 + 'ms;transition:opacity .3s;fill:var(--' + COL[p[0]] + ')" x="' + x.toFixed(1) + '" y="' + (yy + 1).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1, h - 2).toFixed(1) + '" rx="' + Math.min(6, h / 2).toFixed(1) + '" opacity="' + (dim ? .12 : on ? 1 : .6) + '"/>'; if (on && !dim && h > 19) r += '<text x="' + (x + w / 2) + '" y="' + (yy + h / 2 + 5).toFixed(1) + '" text-anchor="middle" style="fill:var(--' + COL[p[0]] + '-t);font-weight:600;font-size:14px">' + Math.round(vv(q, k) / tot(q) * 100) + '%</text>'; });
        return '<g data-k="' + q.k + '">' + r + '<text x="' + (x + w / 2) + '" y="209" text-anchor="middle"' + (on ? ' class="f"' : '') + '>' + (nn > 8 ? MS(q.k)[0].toUpperCase() : MS(q.k).slice(0, 3)) + '</text><rect x="' + (x - 2) + '" y="0" width="' + (w + 4) + '" height="216" fill="transparent"/></g>';
      }).join(''); pri = false;
      $('.m', e).textContent = monthLabel(d.k) + (parte < 0 ? '' : ', ' + PT[parte][2].toLowerCase()); rueda($('.n', e), money(t), 'meses');
      const p = a ? (t - a) / a * 100 : 0; $('.cp', e).textContent = a ? pc(Math.abs(p)) + (p < 0 ? ' menos' : ' más') + ' que en ' + MS(ant.k) : 'Sin mes anterior este año';
      const pil = $('.v-pil', e); if (!pil.children.length) { pil.innerHTML = PT.map((q, k) => '<button type="button" class="vk" data-k="' + k + '" style="' + W(COL[q[0]]) + ';--d:' + k + 's"><span class="et">' + q[2] + '</span><b></b><span class="et q"></span></button>').join(''); V.montar(pil); }
      $$('button', pil).forEach((b, k) => { const av = ant ? vv(ant, k) : 0, q = av ? (vv(d, k) - av) / av * 100 : 0; $('b', b).textContent = eu0(vv(d, k)); $('.q', b).textContent = av ? (q > 0 ? '+' : q < 0 ? '−' : '') + pc(Math.abs(Math.round(q))) : '·'; b.classList.toggle('sel', k === parte); b.style.opacity = parte < 0 || parte === k ? 1 : .55; b.setAttribute('aria-expanded', k === parte); });
      $('.v-mas', e).classList.toggle('ab', parte >= 0);
      if (parte >= 0) { const l = trozos(d.k, parte), tl = sum(l, x => x[1]) || 1; $('.v-mas>div', e).innerHTML = (l.length ? l.slice(0, 3).map(x => '<p><span>' + esc(x[0]) + '</span><i><u style="width:' + x[1] / tl * 100 + '%;background:var(--' + COL[PT[parte][0]] + ')"></u></i><b>' + money(x[1]) + '</b></p>').join('') : '<div class="empty">Nada este mes.</div>') + '<div class="btn-row v-cbt"><button class="btn small ghost" data-act="finMonthOpen" data-key="' + d.k + '" data-v="' + PT[parte][0] + '">Ver todo el detalle</button></div>'; }
    };
    s.onclick = ev => { const g = ev.target.closest('g'); if (g) { mesSel = g.dataset.k; dib(); } };
    $('.v-pil', e).onclick = ev => { const b = ev.target.closest('button'); if (b) { parte = +b.dataset.k === parte ? -1 : +b.dataset.k; dib(); } }; dib();
  };

  /* ---------- Mesa de mezclas: el total no cambia ---------- */
  let mesa = null;
  PZ.mesa = e => {
    const key = e.dataset.key, m = fin().months[key], t = totals(m), firma = key + '|' + m.salary + '|' + t.rest + '|' + m.alloc.map(a => a.id + a.amount + (a.done ? 1 : 0)).join();
    if (!mesa || mesa.firma !== firma) { const P = [...'024635178']; mesa = { firma, toc: false, C: m.alloc.map((a, i) => ({ id: a.id, n: a.name, v: a.amount, fijo: !!a.done || /^pr[ée]stamo/i.test(a.name.trim()), hecho: !!a.done, c: 'var(--p' + P[i % 9] + ')' })).concat(t.rest > 0 ? [{ id: '', n: 'Sin repartir', v: t.rest, c: 'var(--p9)' }] : []) }; }
    const C = mesa.C, T = sum(C, c => c.v), libres = C.filter(c => !c.fijo); if (C.length < 2) { e.innerHTML = '<div class="empty">Añada apartados al reparto y podrá moverlos aquí.</div>'; return; }
    const MX = Math.max(50, Math.ceil(Math.max(...C.map(c => c.v), sum(libres, c => c.v) * .7) / 50) * 50);
    e.innerHTML = '<div class="v-rep">' + C.map(c => '<i style="background:' + c.c + '"></i>').join('') + '</div><div class="v-mesa">' + C.map((c, i) => '<div class="can" style="--c:' + c.c + '"><b></b><div class="via" data-i="' + i + '" tabindex="0" role="slider" aria-label="' + esc(c.n) + '" aria-valuemin="0" aria-valuemax="' + MX + '"><div class="rel"></div><div class="pom"></div></div><small>' + esc(c.n) + (c.hecho ? '<br>ya enviado' : '') + '</small><button type="button" class="cua" data-c="' + i + '"></button></div>').join('') + '</div><p class="note v-cen">Siempre suma ' + money(T) + '. Al subir uno, bajan los demás.</p><div class="btn-row v-cbt g"><button class="btn" data-g="1">Guardar reparto</button><button class="btn ghost" data-g="0">Dejarlo como estaba</button></div>';
    const ms = $('.v-mesa', e), via = $$('.via', ms);
    const pinta = () => { $$('.can', ms).forEach((x, i) => { const p = C[i].v / MX * 100 + '%'; $('b', x).textContent = eu0(C[i].v); $('.rel', x).style.height = p; $('.pom', x).style.bottom = p; via[i].setAttribute('aria-valuenow', C[i].v); via[i].setAttribute('aria-valuetext', money(C[i].v)); x.classList.toggle('fijo', !!C[i].fijo); const k = $('.cua', x); k.setAttribute('aria-label', (C[i].fijo ? 'Soltar ' : 'Fijar ') + C[i].n); k.innerHTML = ico(C[i].fijo ? 'candado' : 'suelto', 21); k.style.color = C[i].fijo ? 'var(--text)' : ''; $$('.v-rep i', e)[i].style.flex = Math.max(.001, C[i].v) + ' 1 0'; }); $('.g', e).classList.toggle('hidden', !mesa.toc); };
    const pon = (i, v) => {
      if (C[i].fijo) return toast(C[i].hecho ? 'Esa transferencia ya está hecha.' : 'Está fijo. Quite el candado.');
      const o = C.filter((c, k) => k !== i && !c.fijo); if (!o.length) return toast('Suelte otro candado para poder moverlo.');
      const so = sum(o, c => c.v), li = r2(C[i].v + so); v = r2(lim(Math.round(v / 5) * 5, 0, Math.min(MX, li))); let q = r2(li - v); const res = q;
      o.forEach((c, k) => { const n = k === o.length - 1 ? q : Math.min(q, Math.round((so ? c.v / so : 1 / o.length) * res)); c.v = r2(n); q = r2(q - n); }); C[i].v = v; mesa.toc = true; pinta();
    };
    let a = -1; const mv = ev => { const r = via[a].getBoundingClientRect(); pon(a, (1 - (ev.clientY - r.top) / r.height) * MX); };
    ms.onpointerdown = ev => { const v = ev.target.closest('.via'); if (v) { a = +v.dataset.i; if (C[a].fijo) { pon(a, 0); a = -1; return; } ms.setPointerCapture(ev.pointerId); mv(ev); } }; ms.onpointermove = ev => { if (a >= 0) mv(ev); }; ms.onpointerup = ms.onpointercancel = () => { a = -1; };
    ms.onclick = ev => { const k = ev.target.closest('[data-c]'); if (!k) return; const c = C[k.dataset.c]; if (c.hecho) return toast('Esa transferencia ya está hecha. Para cambiarla, use la lista de abajo.'); c.fijo = !c.fijo; pinta(); };
    ms.onkeydown = ev => { const v = ev.target.closest('.via'); if (v && /Up|Down/.test(ev.key)) { ev.preventDefault(); pon(+v.dataset.i, C[v.dataset.i].v + (ev.key === 'ArrowUp' ? 5 : -5)); } };
    $('.g', e).onclick = ev => {
      const b = ev.target.closest('[data-g]'); if (!b) return; if (b.dataset.g === '0') { mesa = null; return render(); }
      const antes = m.alloc.map(x => [x, x.amount, x.formula]);
      C.forEach(c => { const x = c.id && m.alloc.find(y => y.id === c.id); if (x && Math.abs(x.amount - c.v) > .004) { x.amount = c.v; delete x.formula; } });
      const wb = m.weekBudget; syncWeekly(m); mesa = null; save(); render();
      V.deshacer('Reparto guardado', () => { antes.forEach(([x, v, f]) => { x.amount = v; if (f) x.formula = f; }); m.weekBudget = wb; });
    };
    pinta();
  };

  /* ---------- Recibos y suscripciones ---------- */
  let recDia = null; const quitados = new Set();
  const fechaRec = (r, d) => r.dia && recDue(r, d.slice(0, 7)) && Number(d.slice(8)) === Math.min(r.dia, new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate());
  PZ.recibos = e => {
    const R = recList().slice().sort((a, b) => recNext(a).localeCompare(recNext(b)) || a.name.localeCompare(b.name)), t = today(), lun = addDays(t, -monIdx(t));
    if (!R.length) { e.innerHTML = '<p class="note">Aquí salen los gastos que se repiten. Se apuntan solos el mes que toca.</p><button class="btn small" data-act="recAdd" data-key="' + e.dataset.key + '">+ Añadir</button>'; return; }
    const conDia = R.some(r => r.dia); if (!recDia || diffDays(lun, recDia) < 0 || diffDays(lun, recDia) > 6) recDia = t;
    const dib = () => {
      const h = R.filter(r => !quitados.has(r.id) && fechaRec(r, recDia)), an = sum(R, r => quitados.has(r.id) ? r.amount * 12 / r.every : 0), todo = sum(R, r => r.amount * 12 / r.every);
      e.innerHTML = (conDia ? '<div class="v-sem2">' + DOW.map((l, i) => { const d = addDays(lun, i), hay = R.some(r => !quitados.has(r.id) && fechaRec(r, d)); return '<button type="button" data-d="' + d + '" class="' + (d === recDia ? 'on' : '') + '" aria-label="' + fmtLong(d) + (hay ? ', hay cobros' : '') + '"><small>' + l + '</small>' + Number(d.slice(8)) + '<i style="opacity:' + +hay + '"></i></button>'; }).join('') + '</div><p class="v-cen">' + (h.length ? 'Ese día se cobran ' + money(sum(h, r => r.amount)) + ': ' + h.map(r => esc(r.name)).join(' y ') + '.' : 'Ese día no se cobra nada.') + '</p>' : '<p class="note">Toque un recibo y ponga su día de cobro. Verá la semana con sus cargos.</p>') +
        R.map(r => '<div class="v-sus' + (quitados.has(r.id) ? ' no' : '') + '"><button type="button" class="no" data-act="recEdit" data-id="' + r.id + '"><span>' + esc(r.name) + '</span><small>' + (r.dia ? 'Día ' + r.dia + ', ' : '') + repText(r.every) + '. Próximo: ' + monthLabel(recNext(r)).toLowerCase() + '</small></button><b>' + money(r.amount) + '</b><button type="button" class="btn small ghost" data-q="' + r.id + '">' + (quitados.has(r.id) ? 'Volver' : '¿Y si lo quito?') + '</button><button class="icon-btn del" data-act="recDel" data-id="' + r.id + '" aria-label="Dejar de repetir ' + esc(r.name) + '">×</button></div>').join('') +
        '<div class="v-aho"><small>' + (an ? 'Ahorraría al año' : 'Todos juntos, al año') + '</small><b class="v-gr n"' + (an ? ' style="color:var(--ok)"' : '') + '></b></div><button class="btn small" data-act="recAdd" data-key="' + e.dataset.key + '">+ Añadir</button>';
      rueda($('.n', e), money(an || todo), 'recibos');
    };
    e.onclick = ev => { const d = ev.target.closest('[data-d]'), q = ev.target.closest('[data-q]'); if (d) { recDia = d.dataset.d; dib(); } else if (q) { quitados.has(q.dataset.q) ? quitados.delete(q.dataset.q) : quitados.add(q.dataset.q); dib(); } }; dib();
  };
  recCard = key => '<section class="card v-sec" id="recCard" style="--c:var(--inv-l)"><h3>Recibos y suscripciones</h3><div data-pz="recibos" data-key="' + key + '"></div></section>';

  /* ---------- Salario y gastos, por pestañas ---------- */
  const TAB = [['res', 'Semana'], ['mes', 'Mes'], ['rep', 'Reparto'], ['gra', 'Gráficos']];
  const cuerpo = finSecBody;
  finSecBody = function (sec, key, m) {
    if (sec !== 'sal') return cuerpo(sec, key, m);
    const now = findWeek(today()), w = now && now.key === key ? weekRows(m)[now.i] : null, t = totals(m);
    const cmd = commandCard('finanzas');
    if (finMode === 'res') return (w ? '<div class="vk v-meta" style="' + W('din') + '"><span class="et">' + (w.left < 0 ? 'Se ha pasado esta semana' : 'Quedan esta semana') + '</span><div class="v-gr" data-pz="cifra" data-t="' + money(w.left) + '" data-c="sem"></div><div class="v-pro"><i style="width:' + lim(w.available > 0 ? w.left / w.available * 100 : 0, 0, 100) + '%"></i></div><small>de ' + money(w.available) + '</small></div>' : '') +
      '<div class="grid">' + pendCard(key, m) + weeklyCard(key, m) + cmd + '<section class="card wide v-sec" style="--c:var(--din-l)"><h3>Cuánto puede gastar al día</h3><div data-pz="ritmo" data-key="' + key + '"></div></section></div>';
    const hay = t.rest > 0 || extraLeft(m) > 0 || (w && w.left > 0);
    if (finMode === 'mes') return '<div class="grid"><section class="card wide v-sec" style="--c:var(--age-l)"><h3>Dónde fue el dinero · ' + key.slice(0, 4) + '</h3><div data-pz="meses" data-key="' + key + '"></div></section>' + expenseCard(key, m) + recCard(key) + (hay ? moveCard(key) : '') + '</div>';
    if (finMode === 'rep') return '<div class="grid"><section class="card wide v-sec" style="--c:var(--aho-l)"><h3>Mesa de mezclas</h3><div data-pz="mesa" data-key="' + key + '"></div></section>' + jarras(key, m) + splitCard(key, m) + extraCard(key, m) + hojaCard() + '</div>';
    return '<div class="grid">' + finPieCard('Reparto del sueldo', 'alloc', key) + finPieCard('En qué va el día a día', 'cats', key) + finPieCard('Gastos de la lista', 'lista', key) + CT.curva(key) + finCmpCard(key) + finMonthBars('Lo que aparto cada mes', 'save', 'k-save', 'ahorro', key) + summaryCard(key) + '</div>';
  };
  PZ.cifra = e => rueda(e, e.dataset.t, e.dataset.c);
  function jarras(key, m) {
    const p = monthParts(key), wk = sum(m.alloc.filter(isWeekly), a => a.amount), t = totals(m), T = Math.max(1, m.salary);
    const J = [['Lista de gastos', p.list, 'age'], ['Día a día', wk, 'hab'], ['Ahorro', p.save, 'aho'], ['Pagos', p.pay, 'coc'], ['Sin repartir', Math.max(0, t.rest), 'din']].filter(j => j[1] > 0), mx = Math.max(1, ...J.map(j => j[1]));
    return '<section class="card v-sec" style="--c:var(--din-l)"><h3>Sueldo repartido <button class="link" data-act="finSalary" data-key="' + key + '">' + money(m.salary) + ' ✎</button></h3><div class="v-jar">' + J.map((j, i) => '<div class="v-anima" style="' + W(j[2]) + ';--h:' + lim(j[1] / mx * 78, 10, 78) + '%"><i class="agua"></i><span>' + j[0] + '</span><b>' + eu0(j[1]) + '</b><span>' + pc(j[1] / T * 100) + '</span></div>').join('') + '</div><button type="button" class="v-fila" data-act="santInfo" data-key="' + key + '"><span>Debería haber en Santander</span><b>' + money(santanderNow(key)) + '</b></button><label class="btn ghost small" style="cursor:pointer">🧾 Revisar con el banco<input type="file" class="aud-file" accept=".pdf,.csv,.xlsx,text/csv,application/pdf" hidden></label></section>';
  }
  const ver = VIEWS.finanzas;
  VIEWS.finanzas = () => {
    const h = ver(); if (finTab === 'trade' || finSec !== 'sal') return h;
    return h.replace(/<div class="fseg">[\s\S]*?<\/div>/, '<div class="v-seg v-pes" role="tablist">' + TAB.map(([k, n]) => '<button type="button" role="tab" aria-selected="' + (finMode === k) + '" class="' + (finMode === k ? 'on' : '') + '" data-act="finMode" data-m="' + k + '">' + n + '</button>').join('') + '</div>');
  };
  // Pasar de pestaña con el dedo (salvo en lo que ya se arrastra)
  let sx = null, sy = 0;
  document.addEventListener('pointerdown', e => { sx = e.pointerType !== 'mouse' && finSec === 'sal' && currentView() === 'finanzas' && finTab !== 'trade' && e.target.closest('#view') && !e.target.closest('input,select,textarea,svg,.sem-tabs,.v-mesa,.v-ran,.gcurve,.v-sem2') ? e.clientX : null; sy = e.clientY; });
  document.addEventListener('pointerup', e => { if (sx == null) return; const d = e.clientX - sx; sx = null; if (Math.abs(d) < 80 || Math.abs(e.clientY - sy) > 50) return; const i = TAB.findIndex(t => t[0] === finMode) - Math.sign(d); if (TAB[i]) { finMode = TAB[i][0]; render(); } });
  document.addEventListener('pointercancel', () => { sx = null; });
  // La pastilla se coloca sola en las pestañas pintadas por la pantalla
  V.pastillas = () => $$('.v-pes').forEach(b => { const o = $('.on', b); if (!o) return; const c = V.xPes || {}, p = (x, w) => { b.style.setProperty('--x', x + 'px'); b.style.setProperty('--w', w + 'px'); }; if (c.k === b.children.length && !V.quieto) { b.classList.add('ya'); p(c.x, c.w); b.getBoundingClientRect(); b.classList.remove('ya'); } p(o.offsetLeft, o.offsetWidth); V.xPes = { k: b.children.length, x: o.offsetLeft, w: o.offsetWidth }; });
  const base = render; render = function () { base(); V.pastillas(); }; window.addEventListener('resize', () => { V.xPes = null; V.pastillas(); });
})();
