'use strict';
/* =========================================================
   Alfred — Piezas vivas: ayudas comunes, portada, tareas y deshacer (27-12-2026)
   Una pieza es un hueco <div data-pz="nombre">. Tras pintar la pantalla, se llama a PZ[nombre](hueco).
   ========================================================= */
const PZ = {};
const V = (function () {
  const $ = (s, e) => (e || document).querySelector(s), $$ = (s, e) => [...(e || document).querySelectorAll(s)];
  const quieto = COLOR.quieto, W = COLOR.W, lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const eu0 = n => num(Math.round(n)) + '\u00a0€';
  const vista = () => document.getElementById('view');
  // En un repintado de la misma pantalla nada vuelve a entrar con animación.
  const tranquilo = () => quieto || vista().classList.contains('quiet');

  /* Cifras que ruedan: al repintar parten de la cifra anterior */
  const ultima = {};
  function rueda(el, txt, clave) {
    if (!el) return; txt = String(txt); el.setAttribute('aria-label', txt); el.setAttribute('role', 'text');
    const forma = txt.replace(/\d/g, '0'), pos = (t, sin) => { const cols = $$('.dg>i', el); let k = 0; for (const c of t) if (/\d/.test(c)) { cols[k].style.transition = sin ? 'none' : ''; cols[k].style.transform = 'translateY(' + -c * 1.2 + 'em)'; k++; } };
    if (el.dataset.f !== forma) {
      el.dataset.f = forma; el.classList.add('v-roll');
      el.innerHTML = [...txt].map(c => /\d/.test(c) ? '<span class="dg" aria-hidden="true"><i>' + '0123456789'.split('').map(x => '<u>' + x + '</u>').join('') + '</i></span>' : '<span aria-hidden="true">' + (/\s/.test(c) ? '&nbsp;' : c) + '</span>').join('');
      const a = clave && ultima[clave]; if (a && a.replace(/\d/g, '0') === forma) pos(a, 1);
      el.getBoundingClientRect();
    }
    if (clave) ultima[clave] = txt; pos(txt, quieto);
  }
  /* Selector con pastilla que se desliza */
  function seg(box, ops, fn, ini) {
    box.classList.add('v-seg'); box.setAttribute('role', 'tablist');
    box.innerHTML = ops.map((o, i) => '<button type="button" role="tab" data-i="' + i + '">' + o + '</button>').join('');
    const pon = i => { const b = $$('button', box); b.forEach((x, j) => { x.classList.toggle('on', j === i); x.setAttribute('aria-selected', j === i); }); box.style.setProperty('--x', b[i].offsetLeft + 'px'); box.style.setProperty('--w', b[i].offsetWidth + 'px'); };
    box.onclick = e => { const b = e.target.closest('button'); if (b) { pon(+b.dataset.i); fn(+b.dataset.i); } };
    pon(ini || 0); if (window.ResizeObserver) new ResizeObserver(() => box.isConnected && pon($$('button', box).findIndex(b => b.classList.contains('on')))).observe(box);
    return pon;
  }
  const rango = i => { const p = () => i.style.setProperty('--p', (i.value - i.min) / ((i.max - i.min) || 1) * 100 + '%'); i.addEventListener('input', p); p(); };
  const aro = (r, g, col, cls) => '<circle cx="100" cy="100" r="' + r + '" fill="none" stroke="color-mix(in srgb,var(--text) 11%,transparent)" stroke-width="' + g + '"/><circle class="v-aro ' + cls + '" cx="100" cy="100" r="' + r + '" fill="none" style="stroke:' + col + '" stroke-width="' + g + '" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 100 100)"/>';
  const lleno = {};
  function llena(c, p, clave) {
    if (!c) return; p = lim(p || 0, 0, 1) * 100; const de = clave && lleno[clave] != null ? lleno[clave] : 0, f = (x) => { c.style.strokeDasharray = x + ' 100'; c.style.opacity = x ? 1 : 0; };
    c.style.transition = 'none'; f(de); c.getBoundingClientRect(); c.style.transition = ''; f(p); if (clave) lleno[clave] = p;
  }
  const linea = (v, w, h) => { const p = v.map((y, k) => [k * w / Math.max(1, v.length - 1), y]); let s = 'M0 ' + p[0][1]; for (let k = 1; k < p.length; k++) { const m = (p[k][0] + p[k - 1][0]) / 2; s += 'C' + m + ' ' + p[k - 1][1] + ' ' + m + ' ' + p[k][1] + ' ' + p[k][0] + ' ' + p[k][1]; } return [s, s + 'V' + h + 'H0Z']; };
  function chispas(x, y, cols) {
    if (quieto) return;
    for (let i = 0; i < 16; i++) {
      const s = document.createElement('i'), a = Math.random() * 6.28, d = 50 + Math.random() * 90; s.className = 'v-chi'; s.style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:' + cols[i % cols.length]; document.body.appendChild(s);
      s.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * d + 'px,' + (Math.sin(a) * d + 30) + 'px) scale(.2)', opacity: 0 }], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' }); setTimeout(() => s.remove(), 1400);
    }
  }
  const chispasEn = (el, cols) => { const r = el.getBoundingClientRect(); chispas(r.left + r.width / 2, r.top + r.height / 2, cols || PIEZAS.map(p => 'var(--' + p[0] + ')')); };

  /* Deshacer: 6 segundos */
  let tD;
  function deshacer(texto, fn) {
    const v = $('#deshacer'); if (v) v.remove(); clearTimeout(tD);
    const d = document.createElement('div'); d.id = 'deshacer'; d.className = 'v-des'; d.setAttribute('role', 'status');
    d.innerHTML = '<span>' + esc(texto) + '</span><button type="button" class="btn small">Deshacer</button><i></i>';
    const fuera = () => { clearTimeout(tD); d.classList.add('no'); setTimeout(() => d.remove(), 250); };
    d.querySelector('button').onclick = () => { fuera(); fn(); save(); render(); toast('Deshecho'); };
    document.body.appendChild(d); tD = setTimeout(fuera, 6000);
  }

  /* De qué trata una tarea: da su color y su icono */
  const TEMAS = [['coc', 'car', /coche|taller|itv|gasoil|gasolina|rueda|neumatic|aceite|parking|mecanic/], ['din', 'money', /factura|pagar|banco|santander|seguro|impuesto|hacienda|dinero|transfer|recibo|cobrar|amazon/], ['aho', 'home', /casa|compra|comprar|super|pan\b|pilas|lavadora|limpi|plancha|cocina|mudanza|mueble/],
    ['hab', 'gym', /gym|gimnasio|entren|hevy|correr|leer|estudi|curso|libro/], ['sue', 'moon', /dormir|descans|medic|dentista|analitica|farmacia|doctor|cita medica|fisio/], ['inv', 'gift', /regalo|cumple|cena|comida|viaje|reserv|hotel|vuelo|concierto|fiesta|quedar|boda/]];
  const temaDe = x => { const p = plain(x.text || x), t = TEMAS.find(q => q[2].test(p)); return t ? { c: t[0], i: t[1] } : { c: 'age', i: x.time ? 'cal' : 'check' }; };

  /* Emojis de botones y títulos → iconos de la misma familia */
  Object.assign(ICONS, {
    mic: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6', voz: 'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 010 6M18.500 6.500a8 8 0 010 11', prueba: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M8 15h8',
    banco: 'M4 9l8-5 8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 20h16', graf: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3', sube: 'M4 17l6-6 4 4 6-8M15 7h5v5', lista: 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01', lapiz: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', play: 'M8 5l11 7-11 7z',
    fuego: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-8z', reloj: 'M12 4a8 8 0 100 16 8 8 0 000-16M12 8v4l3 2', caja: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', avion: 'M3 13l18-9-6 17-3-7zM12 14l9-10', meta: 'M6 21V4M6 5h11l-2 4 2 4H6', estrella: 'M12 4l2.500 5 5.500.800-4 4 1 5.500-5-2.700-5 2.700 1-5.500-4-4 5.500-.800z', corazon: 'M12 20C5 15 3 11 4 8a4 4 0 018-1 4 4 0 018 1c1 3-1 7-8 12z',
    baja: 'M4 7l6 6 4-4 6 8M15 17h5v-5', idea: 'M9 18h6M10 21h4M8 14a6 6 0 118 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z', sol: 'M12 8a4 4 0 100 8 4 4 0 000-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2', carta: 'M4 6h16v12H4zM4 7l8 6 8-6', mas: 'M12 5v14M5 12h14', izq: 'M15 5l-7 7 7 7', der: 'M9 5l7 7-7 7', pausa: 'M9 5v14M15 5v14', candado: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', suelto: 'M6 11h12v9H6zM8 11V8a4 4 0 017-2', ojo: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 100 6 3 3 0 000-6', pegar: 'M8 5h8v3H8zM8 6H5v15h14V6h-3', campana: 'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4'
  });
  const EMO = { '🎤': 'mic', '🔊': 'voz', '🧾': 'doc', '🧪': 'prueba', '💶': 'money', '🏦': 'banco', '🚗': 'car', '📈': 'sube', '📉': 'baja', '📋': 'lista', '📊': 'graf', '✎': 'lapiz', '▶': 'play', '🔧': 'tool', '⏰': 'reloj', '📦': 'caja', '✈️': 'avion', '✈': 'avion', '🏁': 'meta', '🔥': 'fuego', '🎂': 'gift', '💛': 'corazon', '⭐': 'estrella', '💡': 'idea', '📝': 'lista', '☀️': 'sol', '🌙': 'moon', '🌿': 'leaf', '📬': 'carta', '🔔': 'campana', '💪': 'gym' };
  const RE = new RegExp('(' + Object.keys(EMO).join('|') + ')\\uFE0F?', 'u');
  const DONDE = 'button,.btn,h1,h2,h3,.ic,.ft-h,.hc-head,.day-nav,.ct-jar span,.ct-road s,small,summary,.scene span,.scene div,.note';
  function pule(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    const it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT), nodos = [];
    while (it.nextNode()) if (RE.test(it.currentNode.nodeValue)) nodos.push(it.currentNode);
    nodos.forEach(n => {
      if (!n.parentElement || !n.parentElement.closest(DONDE) || n.parentElement.closest('select,option,textarea,svg')) return;
      const t = document.createElement('span'); t.className = 'v-ti'; let r = n.nodeValue, m; const f = document.createDocumentFragment();
      while ((m = r.match(RE))) { if (m.index) f.append(r.slice(0, m.index)); t.innerHTML = '<span class="v-ie">' + ico(EMO[m[1]], 19) + '</span>'; f.append(t.firstChild); r = r.slice(m.index + m[0].length); }
      if (r) f.append(r); n.replaceWith(f);
    });
    // Lo que se toca, también con el teclado
    raiz.querySelectorAll('[data-act]:not(button):not(a):not(input):not(label):not([tabindex])').forEach(x => { if (!x.closest('button')) { x.tabIndex = 0; x.setAttribute('role', 'button'); if (x.classList.contains('box') && !x.getAttribute('aria-label')) x.setAttribute('aria-label', 'Marcar'); } });
  }
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-act][role=button]:not(button)')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); } });
  new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && !n.closest('svg')) pule(n); else if (n.nodeType === 3 && n.parentElement && RE.test(n.nodeValue)) pule(n.parentElement); }))).observe(document.body, { childList: true, subtree: true });

  /* Lo que no se ve, no se anima */
  const io = window.IntersectionObserver && new IntersectionObserver(l => l.forEach(x => x.target.classList.toggle('vis', x.isIntersecting)), { rootMargin: '60px' });
  function montar(raiz) {
    $$('[data-pz]', raiz).forEach(e => { if (e.dataset.ok) return; e.dataset.ok = 1; try { PZ[e.dataset.pz](e); } catch (err) { console.error('Pieza ' + e.dataset.pz, err); e.innerHTML = '<p class="note">No he podido dibujar esta parte.</p>'; } });
    $$('.vk,.v-anima', raiz).forEach(e => io ? io.observe(e) : e.classList.add('vis'));
  }
  const alVer = []; // piezas con dibujo continuo: se paran solas al salir de la pantalla
  const base = render;
  render = function () {
    COLOR.revisa(); base();
    const v = vista(); v.style.setProperty('--fase', -(performance.now() / 1000).toFixed(2) + 's'); v.dataset.v = currentView();
    montar(v);
  };
  return { $, $$, W, quieto, tranquilo, lim, eu0, rueda, seg, rango, aro, llena, linea, chispas, chispasEn, deshacer, temaDe, pule, montar, vista, alVer };
})();

/* ---------- Tareas con vida: deslizar, tick o luna ---------- */
(function () {
  const { $, $$, W, rueda, chispas, temaDe } = V;
  window.tareasVivas = (l, dia) => '<div class="v-tar" data-pz="tareas" data-dia="' + dia + '">' + l.map((x, i) => {
    const t = temaDe(x), tarde = !x.done && x.date && x.date < today(), sub = [tarde ? 'del ' + fmtShort(x.date) : '', x.time || '', x.rep ? 'cada ' + x.rep : ''].filter(Boolean).join(', ');
    return '<div class="v-sw' + (x.done ? ' hecha' : '') + '" data-id="' + x.id + '"><div class="fo"><span>' + ico('check') + 'Hecha</span><span>Mañana' + ico('moon') + '</span></div><div class="ca vk" style="' + W(t.c) + ';--d:' + i * .9 + 's"><i class="bu">' + ico(t.i, 21) + '</i><button type="button" class="tx" data-act="editTask" data-id="' + x.id + '">' + esc(x.text) + (sub ? '<small>' + sub + '</small>' : '') + '</button>' +
      (x.done ? '' : '<button type="button" class="cua" data-d="-1" aria-label="Pasar a mañana: ' + esc(x.text) + '">' + ico('moon') + '</button>') + '<button type="button" class="cua ti" data-d="1" aria-label="' + (x.done ? 'Volver a pendiente: ' : 'Hecha: ') + esc(x.text) + '">' + ico('check') + '</button></div></div>';
  }).join('') + '</div>';
  PZ.tareas = e => {
    let s = null, x0 = 0, y0 = 0, dx = 0, va = false;
    const fin = (sw, d) => {
      const x = S.tasks.find(t => t.id === sw.dataset.id); if (!x) return;
      if (x.done) { ACTIONS.toggleTask(sw); return; }
      const c = $('.ca', sw), r = sw.getBoundingClientRect(), antes = { date: x.date, repDone: x.repDone };
      sw.classList.remove('der', 'izq'); sw.classList.add(d > 0 ? 'der' : 'izq', 'fuera'); c.style.transition = 'transform .45s cubic-bezier(.4,0,.2,1)'; c.style.transform = 'translateX(' + d * 110 + '%)';
      if (d > 0) chispas(d > 0 ? r.left + 44 : r.right - 44, r.top + 30, ['var(--aho)', '#fff', 'var(--coc)', 'var(--inv)']);
      setTimeout(() => {
        const n = S.tasks.length;
        if (d > 0) { ACTIONS.toggleTask(sw); const nueva = S.tasks.length > n ? S.tasks[S.tasks.length - 1] : null; V.deshacer('Hecha: ' + x.text, () => { x.done = false; x.doneAt = null; x.repDone = antes.repDone; if (nueva) S.tasks = S.tasks.filter(t => t !== nueva); }); }
        else { x.date = addDays(today(), 1); save(); render(); V.deshacer('Pasada a mañana: ' + x.text, () => { x.date = antes.date; }); }
      }, V.quieto ? 0 : 420);
    };
    e.addEventListener('click', ev => { const b = ev.target.closest('[data-d]'); if (b) { ev.stopPropagation(); fin(b.closest('.v-sw'), +b.dataset.d); } else if (va) { ev.stopPropagation(); ev.preventDefault(); } va = false; }, true);
    e.onpointerdown = ev => { const c = ev.target.closest('.ca'); if (!c || ev.target.closest('.cua') || c.parentNode.matches('.hecha,.fuera')) return; s = c; x0 = ev.clientX; y0 = ev.clientY; dx = 0; va = false; };
    e.onpointermove = ev => {
      if (!s) return; const d = ev.clientX - x0;
      if (!va) { if (Math.abs(d) < 10) return; if (Math.abs(ev.clientY - y0) > Math.abs(d)) { s = null; return; } va = true; s.setPointerCapture(ev.pointerId); s.style.transition = 'none'; }
      dx = d; s.style.transform = 'translateX(' + dx + 'px)'; s.parentNode.classList.toggle('der', dx > 0); s.parentNode.classList.toggle('izq', dx < 0);
    };
    const suelta = ev => { if (!s) return; const c = s; s = null; if (!va) return; if (ev.type === 'pointerup' && Math.abs(dx) > 90) fin(c.parentNode, Math.sign(dx)); else { c.style.transition = 'transform .35s cubic-bezier(.3,1.5,.5,1)'; c.style.transform = ''; } setTimeout(() => { va = false; }, 60); };
    e.onpointerup = e.onpointercancel = suelta;
  };
  // Cabecera con la barra de lo hecho
  window.tareasCard = (l, dia, titulo) => {
    const h = l.filter(x => x.done).length, q = l.length - h;
    return '<section class="v-tarc"><div class="vk v-cab" style="' + W('age') + '"><div class="v-fe"><span>' + (q ? 'Quedan ' + q + ' ' + titulo : 'Todo resuelto, ' + esc(S.settings.trato || 'señor')) + '</span><b>' + h + '/' + l.length + '</b></div><div class="v-pro"><i style="width:' + h / l.length * 100 + '%"></i></div></div>' + tareasVivas(l, dia) + '</section>';
  };
})();

/* ---------- Portada ---------- */
(function () {
  const { $, $$, W, rueda, llena, aro, eu0 } = V;
  const semana = () => { const w = findWeek(today()); return w ? Object.assign({ key: w.key }, weekRows(fin().months[w.key])[w.i]) : null; };
  const habHoy = () => S.habits.filter(h => habitActive(h, today()));
  function proximo() {
    const t = today(), out = [], up = carUpcoming();
    S.tasks.filter(x => !x.done && x.date > t && x.date <= addDays(t, 7)).sort(taskSort).slice(0, 2).forEach(x => out.push([V.temaDe(x).c, x.text, inDays(diffDays(t, x.date)) + (x.time ? ', ' + x.time : ''), 'dia']));
    if (S.car.km == null) out.push(['coc', 'Kilómetros del coche', 'faltan', 'coche']);
    up.filter(u => u.lv > 0).slice(0, 2).forEach(u => out.push(['coc', u.name, u.txt, 'coche']));
    S.fechas.map(f => ({ f, o: nextOcc(f) })).filter(x => x.o.days <= 14).sort((a, b) => a.o.days - b.o.days).slice(0, 2).forEach(x => out.push(['inv', fechaLabel(x.f, x.o), inDays(x.o.days), 'agenda']));
    const pend = carPending().length; if (pend) out.unshift(['coc', pend + ' ' + plural(pend, 'gasto', 'gastos') + ' del coche por decidir', 'decidir', 'coche']);
    return out;
  }
  // La cantidad y los siete días de un hábito: al mantener pulsado
  function fichaHabito(id) {
    const h = habitById(id); if (!h) return; const t = today();
    openPop(h.name, '<div id="fichaHab" style="--c:' + CT.color(h) + '"><p class="note">Racha: ' + streak(h) + ' ' + plural(streak(h), 'día', 'días') + '. Cumplido el ' + pctLast(h, 30) + ' % en 30 días.</p>' + CT.cantidad(h, t) + '<div class="an-dots v-cen">' + CT.puntos(h, t) + '</div><p class="note v-cen">Los seis días de antes, y hoy.</p></div>');
  }
  function masHoy() {
    const al = buildAlerts();
    return '<div class="hoy"><div class="alfred-msg">' + alfredMessage() + '</div>' + (al.length ? '<section class="card"><h3>Avisos</h3>' + alertsHtml(al) + '</section>' : '') + '<section class="card"><h3>Su día</h3><div id="ringBox">' + ringHtml() + '</div></section></div>';
  }
  VIEWS.hoy = function () {
    const t = today(), hs = habHoy(), tareas = S.tasks.filter(x => x.date && x.date <= t && (!x.done || x.doneAt === t)).sort((a, b) => (a.done - b.done) || taskSort(a, b)), px = proximo();
    return '<div class="v-hoy"><header class="page-head head-row"><div><div class="date">' + fmtLong(t) + '</div><h1>' + greeting() + '.</h1></div><a class="gear" href="#ajustes" aria-label="Ajustes">' + ico('gear', 22) + '</a></header>' +
      '<div class="v-hoyg"><div class="v-uno"><div data-pz="anillo"></div>' +
      (hs.length ? '<div class="v-hs">' + hs.map(h => '<button type="button" class="v-hb' + (hDone(h, t) ? ' on' : '') + '" style="--c:' + CT.color(h) + '" data-act="toggleHabit" data-id="' + h.id + '" data-date="' + t + '" aria-pressed="' + hDone(h, t) + '" aria-label="' + esc(h.name) + '"><span>' + CT.cara(h) + '</span><small>' + esc(h.name) + '</small></button>').join('') + '</div>' : '') + '</div>' +
      '<div class="v-dos">' + (tareas.length ? tareasCard(tareas, t, 'para hoy') : '') +
      (px.length ? '<div class="v-px">' + px.map(p => '<a href="#' + p[3] + '"><i style="background:var(--' + p[0] + '-l)"></i><span>' + esc(p[1]) + '</span><em>' + p[2] + '</em></a>').join('') + '</div>' : '') +
      '<div class="home-btns v-cbt"><button class="btn small ghost" data-act="briefShow">🔊 Póngame al día</button><button class="btn small ghost" data-act="suMes">▶ Su mes</button><button class="btn small ghost" data-act="hoyMore">' + (hoyMore ? 'Ver menos' : 'Ver más') + '</button></div></div></div>' +
      '<div class="v-mosc' + (hoyMore ? ' ab' : '') + '" data-pz="mosaico"></div>' + (hoyMore ? masHoy() : '') + '</div>';
  };
  PZ.anillo = e => {
    const w = semana(), hs = habHoy(), t = today(), n = hs.filter(h => hDone(h, t)).length, dias = w ? 7 - diffDays(w.start, t) : 0;
    e.className = 'v-ani';
    e.innerHTML = '<a href="#finanzas" aria-label="Dinero de la semana y hábitos de hoy"><svg viewBox="0 0 200 200">' + aro(90, 13, 'var(--din)', 'x1') + aro(71, 11, 'var(--hab)', 'x2') + '</svg><span class="cx">' + (w ? '<b class="n' + (w.left < 0 ? ' neg' : '') + '"></b><small>' + (w.left < 0 ? 'pasado' : 'quedan, ' + dias + ' ' + plural(dias, 'día', 'días')) + '</small>' : '<small>Falta crear el mes</small>') + (hs.length ? '<small class="v-hn">' + n + ' de ' + hs.length + ' hábitos</small>' : '') + '</span></a>';
    if (w) rueda($('.n', e), money(w.left), 'semana');
    llena($('.x1', e), w && w.available > 0 ? w.left / w.available : 0, 'semana'); llena($('.x2', e), hs.length ? n / hs.length : 0, 'habitos' + t);
  };
  let tL = null, largo = false;
  document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('.v-hb'); largo = false; clearTimeout(tL); if (b) tL = setTimeout(() => { largo = true; fichaHabito(b.dataset.id); }, 480); });
  ['pointerup', 'pointercancel', 'scroll'].forEach(x => document.addEventListener(x, () => clearTimeout(tL), true));
  document.addEventListener('pointermove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 8) clearTimeout(tL); });
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.v-hb')) { e.preventDefault(); } });
  document.addEventListener('click', e => { if (largo && e.target.closest('.v-hb,#pop')) { largo = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', e => { const b = e.target.closest && e.target.closest('.v-hb'); if (b && e.key === 'ArrowDown') { e.preventDefault(); fichaHabito(b.dataset.id); } });
  // Si se cambia algo desde la ficha, la ficha se pone al día
  const base = render; render = function () { base(); const f = document.getElementById('fichaHab'); if (f) { const id = f.querySelector('[data-id]'); if (id) fichaHabito(id.dataset.id); } };

  /* Mosaico: ordenar y pintar */
  let modo = 0, sel = null;
  PZ.mosaico = e => {
    const w = semana(), hs = habHoy(), t = today(), n = hs.filter(h => hDone(h, t)).length, k = selKey(), mp = k ? monthParts(k) : null, up = carUpcoming()[0];
    const ag = S.tasks.filter(x => !x.done && x.date && x.date >= t).sort(taskSort).slice(0, 3), iv = invC(), ivT = iv.data ? invMoney(iv.data.total) : iv.informe ? money(iv.informe.value) : null;
    const falta = hs.filter(h => !hDone(h, t)).map(h => h.name.toLowerCase());
    const onda = '<svg class="onda" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24Q50 2 100 24T200 24T300 24T400 24V60H0Z" fill="#ffffff2e"/></svg>';
    const noches = Array.from({ length: 7 }, (_, i) => (S.sueno || {})[addDays(t, i - 6)]), hayS = noches.some(Boolean);
    const D = {
      din: ['g', 'finanzas', '<div class="v-ani mini"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="86" fill="none" stroke="#ffffff2e" stroke-width="15"/><circle class="v-aro q" cx="100" cy="100" r="86" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 100 100)"/></svg><span class="cx"><b class="n"></b><small>' + (w ? 'quedan de ' + money(w.available) : 'sin mes') + '</small></span></div>'],
      hab: ['', 'dia', '<b class="v-gr">' + n + '/' + hs.length + '</b><small>' + (falta.length ? 'Falta ' + esc(falta.join(', ')) : 'Todos hechos') + '</small>' + onda],
      age: ['', 'semana', ag.length ? '<div class="v-li">' + ag.map(x => '<span>' + (x.date === t ? '' : fmtShort(x.date) + ' ') + (x.time ? x.time + ' ' : '') + esc(x.text) + '</span>').join('') + '</div>' : '<small>Agenda libre</small>'],
      coc: ['', 'coche', up ? '<b class="v-gr">' + esc(up.txt.replace(/^en /, '')) + '</b><small>' + esc(up.name) + '</small>' : '<small>Sin datos todavía</small>'],
      aho: ['', 'finanzas', mp ? '<b class="v-gr">' + eu0(mp.save) + '</b><small>apartados este mes</small>' + onda : '<small>Sin mes</small>'],
      inv: ['an', 'finanzas', ivT ? '<b class="v-gr">' + ivT + '</b><small>Inversión y jubilación</small>' : '<small>Conecte eToro en Finanzas</small>'],
      sue: ['an', 'descanso', hayS ? '<div class="v-bar">' + noches.map((x, i) => '<i class="v-pul" style="height:' + (x ? V.lim(x.min / 600 * 100, 8, 100) : 4) + '%;opacity:' + (i === 6 ? 1 : .55) + ';--d:' + i * .18 + 's"></i>').join('') + '</div>' : '<small>Apunte cómo durmió, o tráigalo de su reloj</small>']
    };
    const nombres = Object.fromEntries(PIEZAS), guardado = String(S.orden || '').split(',').filter(x => D[x]), orden = guardado.concat(PIEZAS.map(p => p[0]).filter(x => !guardado.includes(x)));
    e.innerHTML = '<div class="s"></div><div class="v-mos">' + orden.map((x, i) => '<button type="button" class="vk ' + D[x][0] + '" data-k="' + x + '" style="' + W(x) + ';--d:' + i * .7 + 's"><span class="tit">' + nombres[x] + '</span>' + D[x][2] + '</button>').join('') + '</div><div class="q" aria-live="polite"></div>';
    const m = $('.v-mos', e), q = $('.q', e);
    if (w) { rueda($('.n', m), money(w.left), 'mos'); llena($('.q', m), w.available > 0 ? w.left / w.available : 0, 'mos'); }
    const pinta = () => { q.innerHTML = modo === 0 ? '' : modo === 1 ? '<p class="note v-cen">Toque dos piezas para cambiarlas de sitio.</p>' : sel ? muestras(sel) + '<div class="btn-row v-cbt"><button class="btn small ghost" data-act="coloresFabrica">Colores de fábrica</button></div>' : '<p class="note v-cen">Toque la pieza que quiera pintar.</p>'; $$('.vk', m).forEach(b => b.classList.toggle('sel', b.dataset.k === sel)); };
    V.seg($('.s', e), ['Abrir', 'Ordenar', 'Pintar'], i => { modo = i; sel = null; pinta(); }, modo); pinta();
    m.onclick = ev => {
      const b = ev.target.closest('.vk'); if (!b) return; const x = b.dataset.k;
      if (modo === 0) { location.hash = D[x][1]; return; }
      if (modo === 2) { sel = sel === x ? null : x; return pinta(); }
      if (!sel || sel === x) { sel = sel ? null : x; return pinta(); }
      const ms = $$('.vk', m), r0 = new Map(ms.map(c => [c, c.getBoundingClientRect()])), a = $('[data-k="' + sel + '"]', m), h = document.createElement('i');
      m.insertBefore(h, a); m.insertBefore(a, b); m.insertBefore(b, h); h.remove(); sel = null; pinta();
      S.orden = $$('.vk', m).map(c => c.dataset.k).join(','); save();
      if (!V.quieto) ms.forEach(c => { const o = r0.get(c), z = c.getBoundingClientRect(); c.animate([{ transform: 'translate(' + (o.left - z.left) + 'px,' + (o.top - z.top) + 'px)' }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.3,1.2,.4,1)' }); });
    };
  };
  window.addEventListener('hashchange', () => { sel = null; modo = 0; });

  /* El gasto vuela a su anillo y se puede deshacer */
  const gasto = ACTIONS.plusSpend;
  ACTIONS.plusSpend = el => {
    const d = plus && plusFecha(), w = d && findWeek(d), l = w && fin().months[w.key].spends, antes = l && l.length, r = el.getBoundingClientRect();
    gasto(el); if (!l || l.length === antes) return;
    const s = l[l.length - 1], fin_ = () => { const m = fin().months[w.key]; m.spends = m.spends.filter(x => x.id !== s.id); };
    V.vuela(money(s.amount), r); V.deshacer(s.cat + ', ' + money(s.amount), fin_); document.getElementById('toast').classList.remove('show');
  };
  V.vuela = (txt, r) => {
    const a = $('.v-ani') || $('.v-meta'); if (!a || V.quieto) return; const q = a.getBoundingClientRect(); if (q.bottom < 0 || q.top > innerHeight) return;
    const v = document.createElement('div'); v.className = 'v-vue'; v.textContent = txt; v.style.left = r.left + 'px'; v.style.top = r.top + 'px'; document.body.appendChild(v);
    const dx = q.left + q.width / 2 - r.left - 34, dy = q.top + q.height / 2 - r.top - 18;
    v.animate([{ transform: 'none' }, { transform: 'translate(' + dx * .4 + 'px,' + (dy - 40) + 'px) scale(1.15)', offset: .55 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.3)', opacity: .3 }], { duration: 640, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); setTimeout(() => v.remove(), 660);
  };
  // Borrar una tarea también se puede deshacer
  const borra = ACTIONS.delTask;
  ACTIONS.delTask = el => { const x = S.tasks.find(t => t.id === el.dataset.id); borra(el); if (x) V.deshacer('Borrada: ' + x.text, () => S.tasks.push(x)); };
})();
