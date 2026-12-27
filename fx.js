'use strict';
/* Los 10 efectos elegidos, puestos encima de la app. */
(function () {
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  // 1. Luz de fondo detrás del cristal
  const glow = document.createElement('div'); glow.className = 'glow'; glow.innerHTML = '<i></i><i></i><i></i>'; document.body.prepend(glow);

  // 5. Los hábitos de agua son un vaso que se llena
  const tileBase = habitTile;
  habitTile = function (h, date) {
    const html = tileBase(h, date);
    if (!(h.type === 'number' && /vaso|litro|agua/i.test((h.unit || '') + ' ' + h.name))) return html;
    const p = Math.min(100, (Number(hVal(h, date)) || 0) / h.goal * 100);
    return html.replace(/<button class="badge"([^>]*)>[\s\S]*?<\/button>/, '<button class="badge glass-b"$1><span class="glass"><span class="liq" data-id="' + h.id + date + '" data-h="' + p + '" style="height:' + p + '%"></span></span></button>');
  };
  const levels = {};
  function water() {
    $$('.liq').forEach(l => {
      const k = l.dataset.id, to = Number(l.dataset.h), from = levels[k] == null ? 0 : levels[k];
      levels[k] = to;
      if (from !== to) { l.style.height = from + '%'; l.getBoundingClientRect(); l.style.height = to + '%'; }
    });
  }

  // 8 y 9. Mosaico de constancia y rueda de equilibrio
  function ratio(date) { const hs = S.habits.filter(h => habitActive(h, date)); return hs.length ? hs.filter(h => hDone(h, date)).length / hs.length : 0; }
  function heatCard() {
    const t = today(), start = addDays(t, -monIdx(t) - 7 * 17);
    let cells = '';
    for (let i = 0; i < 126; i++) { const d = addDays(start, i); cells += '<i data-d="' + d + '" style="opacity:' + (d > t ? .06 : .1 + ratio(d) * .9).toFixed(2) + ';animation-delay:' + i * 5 + 'ms"></i>'; }
    return '<section class="card" id="heatCard"><h3>Mis últimas 18 semanas</h3><div class="hm">' + cells + '</div><p class="note" id="heatTip">Toque un cuadro para ver el día.</p></section>';
  }
  function axes() {
    const t = today(), last = Array.from({ length: 30 }, (_, i) => addDays(t, -i - 1));
    const out = [['Hábitos', sum(last, ratio) / 30], ['Constancia', last.filter(d => ratio(d) > 0).length / 30]];
    const w = findWeek(t); if (w) { const r = weekRows(fin().months[w.key])[w.i]; out.push(['Semana', r.available > 0 ? Math.max(0, r.left / r.available) : 0]); }
    const its = S.car.items.map(carStatus).filter(s => s.state !== 'unknown'); out.push(['Coche', its.length ? its.filter(s => s.state !== 'over').length / its.length : 0]);
    const today_ = S.tasks.filter(x => x.date && x.date <= t && x.date > addDays(t, -30)); out.push(['Tareas', today_.length ? today_.filter(x => x.done).length / today_.length : 1]);
    const m = fin().months[selKey()]; out.push(['Ahorro', m && m.salary > 0 ? Math.min(1, sum(potAllocs(m), a => a.amount) / (m.salary * .3)) : 0]);
    return out;
  }
  function radarCard() {
    const a = axes(), n = a.length, P = (i, r) => { const g = -Math.PI / 2 + i * 2 * Math.PI / n; return [150 + Math.cos(g) * r, 115 + Math.sin(g) * r]; };
    const poly = (f, cls) => '<polygon class="' + cls + '" points="' + a.map((x, i) => P(i, f(x)).join(',')).join(' ') + '"/>';
    return '<section class="card"><h3>Equilibrio del mes</h3><svg class="radar" viewBox="0 0 300 232">' + poly(() => 85, 'rweb') + poly(() => 56, 'rweb') + poly(() => 28, 'rweb') + poly(x => 8 + 77 * x[1], 'val') +
      a.map((x, i) => { const p = P(i, 104); return '<text x="' + p[0] + '" y="' + (p[1] + 4) + '" text-anchor="middle">' + x[0] + ' ' + Math.round(x[1] * 100) + '</text>'; }).join('') + '</svg></section>';
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('.hm i'); if (!c) return;
    const d = c.dataset.d; document.getElementById('heatTip').textContent = fmtLong(d) + ': ' + (d > today() ? 'aún no ha llegado' : Math.round(ratio(d) * 100) + ' % de sus hábitos');
  });

  // 10. Huchas como tarjetas apiladas
  const GRAD = ['linear-gradient(135deg,#3057b8,#6f8ff0)', 'linear-gradient(135deg,#0d6b5c,#3fb89e)', 'linear-gradient(135deg,#8a4b12,#d98a35)', 'linear-gradient(135deg,#5b2a86,#9d63cf)'];
  let front = null;
  function stack() {
    const names = Object.keys(fin().pots).filter(n => fin().pots[n] && fin().pots[n].balance != null); if (!names.length) return '';
    if (front == null || !names.includes(front)) front = names[names.length - 1];
    return '<section class="card" id="stackCard"><h3>Sus huchas</h3><div class="pcs" style="height:' + (112 + 42 * (names.length - 1) + 6) + 'px">' + names.map((n, i) => '<button type="button" class="pc" data-pot="' + esc(n) + '" style="background:' + GRAD[i % 4] + '">' + esc(n) + '<b>' + money(fin().pots[n].balance) + '</b></button>').join('') + '</div></section>';
  }
  function lay() {
    const cards = $$('.pc'), order = cards.filter(c => c.dataset.pot !== front).concat(cards.filter(c => c.dataset.pot === front));
    order.forEach((c, k) => { c.style.top = k * 42 + 'px'; c.style.zIndex = k + 1; c.style.transform = 'scale(' + (1 - (order.length - 1 - k) * .035) + ')'; });
  }
  document.addEventListener('click', e => { const c = e.target.closest('.pc'); if (c) { front = c.dataset.pot; lay(); } });

  // 4. Celebración al cumplir un hábito o una tarea
  function burst(x, y, n) {
    const cs = ['var(--accent)', 'var(--teal)', 'var(--warn)', 'var(--violet)', 'var(--ok)'];
    for (let i = 0; i < n; i++) {
      const b = document.createElement('div'), a = Math.random() * 6.28, r = 30 + Math.random() * 90;
      b.className = 'bit'; b.style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:' + cs[i % 5] + ';--x:' + Math.cos(a) * r + 'px;--y:' + Math.sin(a) * r + 'px';
      document.body.appendChild(b); setTimeout(() => b.remove(), 950);
    }
  }
  const doneNow = () => S.habits.filter(h => hDone(h, today())).length + ':' + S.tasks.filter(t => t.done).length;
  let before = null, at = null;
  document.addEventListener('click', e => { if (e.target.closest('[data-act="toggleHabit"],[data-act="habitStep"],[data-act="toggleTask"]')) { before = doneNow(); at = [e.clientX, e.clientY]; } }, true);
  document.addEventListener('click', () => {
    if (before == null) return;
    const a = before.split(':').map(Number), b = doneNow().split(':').map(Number); before = null;
    if (b[0] > a[0] || b[1] > a[1]) {
      burst(at[0], at[1], 24);
      const hs = S.habits.filter(h => habitActive(h, today()));
      if (b[0] > a[0] && hs.every(h => hDone(h, today()))) for (let i = 0; i < 6; i++) setTimeout(() => burst(innerWidth * (.2 + Math.random() * .6), innerHeight * (.15 + Math.random() * .45), 30), 150 + i * 130);
    }
  });

  // 6. Burbuja que se desliza en el menú
  const pills = $$('.nav, .tabbar').map(bar => { const p = document.createElement('span'); p.className = 'navpill'; bar.appendChild(p); return [bar, p]; });
  function pill() {
    pills.forEach(([bar, p]) => {
      const a = $('a.active', bar);
      p.style.opacity = a ? 1 : 0;
      if (a) { p.style.width = a.offsetWidth + 'px'; p.style.height = a.offsetHeight + 'px'; p.style.transform = 'translate(' + a.offsetLeft + 'px,' + a.offsetTop + 'px)'; }
    });
  }

  // 2 y 3. Al entrar en una pantalla: cascada, cifras que suben y gráficas que se dibujan
  function countUp(el) {
    const node = [...el.childNodes].find(n => n.nodeType === 3 && /\d,\d\d/.test(n.textContent)); if (!node) return;
    const text = node.textContent, m = text.match(/-?\d[\d.]*,\d\d/); if (!m) return;
    const end = Number(m[0].replace(/\./g, '').replace(',', '.')), t0 = performance.now();
    (function f(t) {
      const p = Math.min(1, (t - t0) / 900), v = end * (1 - Math.pow(1 - p, 3));
      node.textContent = p < 1 ? text.replace(m[0], v.toFixed(2).replace('.', ',')) : text;
      if (p < 1 && node.isConnected) requestAnimationFrame(f);
    })(t0);
  }
  let last = '';
  function enter() {
    const view = document.getElementById('view');
    view.classList.remove('play'); void view.offsetWidth; view.classList.add('play');
    $$('.hoy > *, .grid > *, .fin-tiles > *, .main > .card', view).forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
    $$('.ring-money b, .total-big, .ft-big, .sem-big, .two .card b', view).forEach(countUp);
    $$('svg.linechart path[fill="none"], svg.linechart polyline', view).forEach(l => l.setAttribute('pathLength', '1'));
  }

  const base = render;
  render = function () {
    base();
    const view = document.getElementById('view'), v = currentView();
    if (v === 'anio') { const h = $('.hoy', view); if (h) h.insertAdjacentHTML('beforeend', heatCard() + radarCard()); }
    if (v === 'finanzas') { const tiles = $('.fin-tiles', view); if (tiles) tiles.insertAdjacentHTML('beforebegin', stack()); }
    lay(); water(); pill();
    const key = location.hash + '|' + (typeof finSec !== 'undefined' ? finSec + finMode + finTab : '');
    if (key !== last) { last = key; enter(); }
  };
  window.addEventListener('resize', pill);
  render();
})();
