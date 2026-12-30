'use strict';
/* =========================================================
   Alfred — alfred-84 (30-12-2026): las barras dentro de «Gasto semanal» y el mes en cajitas.
   No sustituye nada de la semana: añade las barras y deja ver un solo día.
   ========================================================= */
(function () {
  const { $, $$, W, rueda, eu0 } = V;
  const DN = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

  /* ---------- La semana, día a día ---------- */
  let dia = null, visto = '';
  const semana = weeklyCard;
  weeklyCard = function (key, m) {
    let h = semana(key, m); if (!h || finView === 'graficas') return h;
    const rows = weekRows(m), now = findWeek(today()), nowI = now && now.key === key ? now.i : null;
    const i = finWeek != null && finWeek < rows.length ? finWeek : nowI != null ? nowI : rows.length - 1, w = rows[i];
    const l = m.spends.filter(s => s.week === i), t = today(), D = DN.map((n, k) => addDays(w.start, k));
    if (!D.includes(dia)) dia = null;
    const de = d => l.filter(s => s.date === d), v = D.map(d => sum(de(d), s => s.amount)), quedan = D.filter(d => d > t).length, puede = quedan && w.left > 0 ? r2(w.left / quedan) : 0;
    const fut = d => d > t && puede > 0, mx = Math.max(10, ...v, puede), sig = key + i, nace = sig !== visto; visto = sig;
    const barras = '<div class="d2' + (nace ? ' nace' : '') + '">' + D.map((d, k) => { const x = fut(d) && !v[k] ? puede : v[k]; return '<button type="button" data-act="finDia" data-d="' + d + '" class="' + (d === dia ? 'on ' : '') + (fut(d) && !v[k] ? 'fut ' : '') + (d === t ? 'es-hoy' : '') + '" aria-pressed="' + (d === dia) + '" aria-label="' + DN[k] + ', ' + (fut(d) && !v[k] ? 'puede gastar ' : '') + money(x) + '"><span class="pi"><i style="--h:' + x / mx * 100 + '%"></i></span><small>' + (x ? Math.round(x) : '·') + '</small><small>' + (k === 2 ? 'X' : DN[k][0]) + '</small></button>'; }).join('') + '</div>';
    const sin = l.filter(s => !s.date).length;
    const lista = l.length ? spendRows(key, l) : '<div class="empty">Sin gastos esta semana.</div>';
    const k = dia ? D.indexOf(dia) : -1, uno = dia ? de(dia) : null;
    const nueva = !dia ? lista : '<div class="sub-h">' + DN[k] + ' · ' + money(v[k]) + '</div>' + (uno.length ? spendRows(key, uno) : '<div class="empty">' + (fut(dia) ? 'Aún no ha llegado. Puede gastar ' + money(puede) + '.' : 'Sin gastos ese día.') + '</div>');
    return h.replace(lista, () => barras + (puede ? '<p class="note">Las rayas son lo que puede gastar: ' + money(puede) + ' al día.</p>' : '') + (sin ? '<p class="note">' + sin + ' ' + plural(sin, 'gasto sin fecha no sale', 'gastos sin fecha no salen') + ' en las barras.</p>' : '') + nueva);
  };
  ACTIONS.finDia = el => { dia = dia === el.dataset.d ? null : el.dataset.d; render(); };

  /* ---------- El mes: una línea, el total y cuatro cajitas ---------- */
  const PT = [['list', 'Lista de gastos', 'age'], ['day', 'Día a día', 'hab'], ['save', 'Ahorro', 'aho'], ['pay', 'Pagos', 'coc']];
  let caja = -1, abierto = false, lado = 0, antes = '';
  const mesN = k => parseYmd(k + '-01').toLocaleDateString('es-ES', { month: 'long' });
  const cambio = (a, b) => { if (!b) return ' '; const p = Math.round((a / b - 1) * 1000) / 10; return p ? (p > 0 ? '+' : '−') + String(Math.abs(p)).replace('.', ',') + ' %' : 'Igual'; };
  const agrupa = l => { const o = {}; l.forEach(x => { const n = String(x[0] || 'Sin nombre').trim(); o[n] = r2((o[n] || 0) + x[1]); }); return Object.entries(o).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); };
  function dentro(key, i) {
    const m = fin().months[key], p = monthParts(key);
    return i === 0 ? agrupa(m.expenses.map(e => [e.name, e.amount])) : i === 1 ? byCat(m.spends).filter(x => x[1] > 0) : agrupa((i === 2 ? p.savings : p.paid).map(a => [a.name, a.amount]));
  }
  function mesCard(key) {
    const K = finKeys(), i = K.indexOf(key), p = monthParts(key), a = i > 0 ? monthParts(K[i - 1]) : null;
    const val = (q, k) => Math.max(0, q[PT[k][0]]), tot = q => r2(PT.reduce((s, _, k) => s + val(q, k), 0)), T = tot(p), ent = antes !== key; antes = key;
    const nom = k => capital(mesN(k)) + ' ' + k.slice(0, 4);
    return '<section class="card wide v-sec m5" data-key="' + key + '" style="--c:var(--age-l)"><div class="m5-cab">' +
      '<button type="button" data-act="m5Ir" data-key="' + (K[i - 1] || key) + '"' + (i > 0 ? '' : ' disabled') + ' aria-label="Mes anterior">‹</button>' +
      '<button type="button" class="nm" data-act="m5Ab" aria-expanded="' + abierto + '">' + nom(key) + ' <span>▾</span></button>' +
      (i < K.length - 1 ? '<button type="button" data-act="m5Ir" data-key="' + K[i + 1] + '" aria-label="Mes siguiente">›</button>' : '<button type="button" data-act="finNewMonth" aria-label="Crear el mes siguiente">+</button>') + '</div>' +
      (abierto ? '<div class="m5-col">' + K.map(k => '<button type="button" class="chip' + (k === key ? ' on' : '') + '" data-act="m5Ir" data-key="' + k + '">' + nom(k) + '</button>').join('') + '<button type="button" class="chip dashed" data-act="finNewMonth">+ Mes siguiente</button></div>' : '') +
      '<p class="note">Dónde fue el dinero</p><div class="v-gr" data-pz="cifra" data-t="' + money(T) + '" data-c="m5"></div>' +
      '<p class="note">' + (a && tot(a) ? cambio(T, tot(a)) + ' que en ' + mesN(K[i - 1]) : 'Sin mes anterior') + '</p>' +
      '<div class="m5-caj' + (ent ? ' entra" style="--dx:' + lado * 30 + 'px' : '') + '">' + PT.map((q, k) => '<button type="button" class="vk' + (caja >= 0 && caja !== k ? ' ap' : '') + '" data-act="m5Caja" data-i="' + k + '" aria-expanded="' + (caja === k) + '" style="' + W(q[2]) + ';--d:' + k + 's"><span class="et">' + q[1] + '</span><b>' + eu0(val(p, k)) + '</b><small>' + (a ? cambio(val(p, k), val(a, k)) : ' ') + '</small></button>').join('') + '</div>' +
      (caja < 0 ? '<p class="note">Toque una cajita para ver qué hay dentro.</p>' : (() => { const l = dentro(key, caja); return '<div class="m5-det entra">' + (l.length ? l.map(x => '<p><span>' + esc(x[0]) + '</span><b>' + money(x[1]) + '</b></p>').join('') : '<div class="empty">Nada este mes.</div>') + '</div><div class="btn-row v-cbt"><button class="btn small ghost" data-act="finMonthOpen" data-key="' + key + '" data-v="' + ['lista', 'dia', 'ahorro', 'pagos'][caja] + '">Ver todo el detalle</button></div>'; })()) + '</section>';
  }
  const va = key => { const K = finKeys(); if (!key || key === selKey()) { abierto = false; return render(); } lado = K.indexOf(key) > K.indexOf(selKey()) ? 1 : -1; abierto = false; finSel = key; finWeek = null; render(); };
  ACTIONS.m5Ir = el => va(el.dataset.key);
  ACTIONS.m5Ab = () => { abierto = !abierto; render(); };
  ACTIONS.m5Caja = el => { caja = caja === Number(el.dataset.i) ? -1 : Number(el.dataset.i); render(); };
  const cuerpo = finSecBody;
  finSecBody = function (sec, key, m) {
    const h = cuerpo(sec, key, m);
    return sec === 'sal' && finMode === 'mes' ? h.replace(/<section class="card wide v-sec"[^>]*><h3>Dónde fue el dinero[\s\S]*?<\/section>/, () => mesCard(key)) : h;
  };
  // En «Mes» la cabecera grande sobra: el mes va en la cajita de arriba.
  const ver = VIEWS.finanzas;
  VIEWS.finanzas = () => { const h = ver(); return finTab !== 'trade' && finSec === 'sal' && finMode === 'mes' ? h.replace(/<header class="page-head head-row">[\s\S]*?<\/header>/, '') : h; };
  // Deslizar el dedo sobre las cajitas cambia de mes
  let x0 = null, y0 = 0;
  document.addEventListener('pointerdown', e => { x0 = e.target.closest && e.target.closest('.m5') ? e.clientX : null; y0 = e.clientY; });
  document.addEventListener('pointerup', e => { if (x0 == null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) < 50 || Math.abs(e.clientY - y0) > 50) return; const K = finKeys(), k = K[K.indexOf(selKey()) - Math.sign(d)]; if (k) va(k); });
  window.addEventListener('hashchange', () => { dia = null; caja = -1; abierto = false; });
})();

/* 30-12-2026 (alfred-92): el selector de archivos no se pierde y el repaso se puede seguir */
(() => {
  // Al volver del selector, la sincronización redibuja la pantalla y borraba el botón que esperaba el archivo.
  // Por eso se elige siempre con una copia que vive fuera de la pantalla.
  const caja = document.createElement('div'); caja.hidden = true; document.body.appendChild(caja);
  document.addEventListener('click', e => {
    const f = e.target; if (!f || f.tagName !== 'INPUT' || f.type !== 'file' || caja.contains(f)) return;
    e.preventDefault(); e.stopPropagation();
    const c = f.cloneNode(); caja.textContent = ''; caja.appendChild(c); c.click();
  }, true);

  // Se cierre como se cierre, la tarjeta para seguir aparece al momento
  const cierra = closeModal;
  closeModal = function () { const era = document.querySelector('#modal:not(.hidden) .bk'); cierra(); if (era && currentView() === 'finanzas') render(); };
  const vista = VIEWS.finanzas;
  VIEWS.finanzas = () => {
    const g = repGuardado(); if (!g) return vista();
    const c = '<section class="card wide bk-sigue"><h3>Repaso de ' + monthLabel(g.key).toLowerCase() + ' a medias</h3><p class="note">' + esc(g.falta || 'Todo resuelto. Falta darlo por bueno.') + '</p><div class="btn-row"><button class="btn" data-act="repSeguir">Seguir</button><button class="btn ghost" data-act="repDejar">Descartar</button></div></section>';
    const h = vista(), i = h.indexOf('</header>');
    return i < 0 ? c + h : h.slice(0, i + 9) + c + h.slice(i + 9);
  };
  render();
})();

// Casillas de la hoja con varios gastos: cada uno por separado
if (Object.values(fin().months).reduce((n, m) => n + desglosa(m), 0)) { save(); render(); }
