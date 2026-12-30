'use strict';
/* =========================================================
   Alfred — Gráficos: una gráfica grande en vez de una pila (30-12-2026)
   Arriba se elige qué ver y la gráfica cambia en el sitio. No falta ninguna de las de antes.
   ========================================================= */
(function () {
  const { $, $$, W, rueda } = V;
  const VER = [['alloc', 'Sueldo'], ['cats', 'Día a día'], ['lista', 'Lista'], ['ritmo', 'Ritmo'], ['cmp', 'Comparar'], ['save', 'Ahorro'], ['sum', 'Resumen']];
  let ver = 'alloc', parte = null;

  /* En «Lista», lo que se repite con el mismo nombre va junto */
  const partes = finParts;
  finParts = function (kind, key) {
    if (kind !== 'lista') return partes(kind, key);
    const g = new Map();
    fin().months[key].expenses.filter(e => e.amount > 0).forEach(e => { const n = String(e.name || 'Sin nombre').trim(), k = n.toLowerCase(), x = g.get(k) || { n, v: 0, c: 0 }; x.v = r2(x.v + e.amount); x.c++; g.set(k, x); });
    const l = [...g.values()].sort((a, b) => b.v - a.v), top = l.slice(0, 8).map((x, i) => ({ n: x.n, v: x.v, veces: x.c, c: 'var(--p' + i + ')' })), resto = l.slice(8);
    if (resto.length) top.push({ n: 'Los demás', v: r2(sum(resto, x => x.v)), veces: sum(resto, x => x.c), otros: resto.map(x => x.n.toLowerCase()), c: 'var(--p9)' });
    const total = sum(top, x => x.v) || 1; top.forEach(x => { x.p = x.v / total * 100; });
    return { parts: top, small: 'Lista', big: money(total), of: 'de la lista', total, title: 'Gastos de la lista de ' + monthLabel(key).toLowerCase(), detail: 'lista' };
  };

  /* Qué hay dentro de un trozo */
  function dentro(kind, key, p) {
    const m = fin().months[key], fila = (n, s, v) => '<div class="row"><span class="label">' + esc(n) + (s ? '<small class="sub">' + esc(s) + '</small>' : '') + '</span><span class="meta">' + money(v) + '</span></div>';
    if (kind === 'alloc') return segDetail(key, p.n);
    if (kind === 'cats') return m.spends.filter(s => (s.cat || 'Sin tipo') === p.n).sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(s => fila(s.note || p.n, s.date ? fmtShort(s.date) : 'Semana ' + (s.week + 1), s.amount)).join('');
    const n = p.otros || [p.n.toLowerCase()];
    return groupRows('gra' + key, m.expenses.filter(e => e.amount > 0 && n.includes(String(e.name || 'Sin nombre').trim().toLowerCase())).sort((a, b) => b.amount - a.amount), e => e.name, e => e.amount, e => fila(e.name, [e.date ? fmtShort(e.date) : '', e.group || (e.kind === 'fijo' ? 'Fijo' : ''), e.formula].filter(Boolean).join(' · '), e.amount));
  }

  PZ.rosco = e => {
    const key = e.dataset.key, kind = e.dataset.k, d = finParts(kind, key), nuevo = !V.tranquilo() || e.dataset.entra;
    if (!d || !d.parts.length) { e.innerHTML = '<div class="empty">Aún no hay datos para esta gráfica.</div>'; return; }
    const L = d.parts, clave = 'rosco' + kind;
    e.innerHTML = '<div class="g-cu"><div class="g-ro"><svg viewBox="0 0 200 200" role="img" aria-label="' + esc(d.title) + '">' + L.map((x, i) => '<circle data-i="' + i + '" cx="100" cy="100" r="82" pathLength="100" transform="rotate(-90 100 100)"/>').join('') + '</svg><div class="cx"><small class="t"></small><b class="n"></b><small class="p"></small></div></div><div class="g-le">' +
      L.map((x, i) => '<button type="button" data-i="' + i + '"' + (nuevo ? ' class="entra" style="animation-delay:' + i * 35 + 'ms"' : '') + '><i style="background:' + x.c + '"></i><span>' + esc(x.n) + (x.veces > 1 ? ' <small>' + x.veces + ' gastos</small>' : '') + '</span><b>' + money(x.v) + '</b></button>').join('') + '</div></div><div class="v-mas"><div class="g-de"></div></div><div class="btn-row v-cbt"><button class="btn small ghost" data-act="finPie" data-kind="' + kind + '" data-key="' + key + '">Ampliar</button></div>';
    const C = $$('circle', e);
    const dib = cero => {
      const s = L.findIndex(x => x.n === parte), x = L[s]; let ac = 0;
      C.forEach((c, i) => { const q = L[i], hueco = L.length > 1 ? .7 : 0; c.style.stroke = q.c; c.style.strokeDasharray = (cero ? 0 : Math.max(.4, q.p - hueco)) + ' 100'; c.style.strokeDashoffset = -ac; c.style.opacity = s < 0 || s === i ? 1 : .22; c.style.strokeWidth = s === i ? 30 : 24; ac += q.p; });
      $('.t', e).textContent = x ? x.n : d.small; $('.p', e).textContent = x ? pct(x.p) + ' ' + d.of : 'Toque una parte'; rueda($('.n', e), x ? money(x.v) : d.big, clave);
      $$('.g-le button', e).forEach((b, i) => { b.classList.toggle('ap', s >= 0 && s !== i); b.setAttribute('aria-expanded', s === i); });
      if (x) $('.g-de', e).innerHTML = dentro(kind, key, x);
      $('.v-mas', e).classList.toggle('ab', !!x);
    };
    if (nuevo && !V.quieto) { dib(1); $('svg', e).getBoundingClientRect(); requestAnimationFrame(() => dib()); setTimeout(dib, 60); } else dib();
    $('.g-cu', e).onclick = ev => { const b = ev.target.closest('[data-i]'); if (!b) return; const n = L[b.dataset.i].n; parte = parte === n ? null : n; dib(); };
  };

  const cuerpoDe = (k, key) => k === 'ritmo' ? CT.curva(key) || '<div class="empty">Este mes no tiene semanas.</div>' : k === 'cmp' ? finCmpCard(key) : k === 'save' ? finMonthBars('Lo que aparto cada mes', 'save', 'k-save', 'ahorro', key) : k === 'sum' ? summaryCard(key)
    : '<section class="card"><h3>' + finParts(k, key).title + '</h3><div data-pz="rosco" data-k="' + k + '" data-key="' + key + '"' + (k === entra ? ' data-entra="1"' : '') + '></div></section>';
  let entra = null;
  window.graficosSueldo = key => '<div class="g-ops" role="tablist" aria-label="Qué gráfica ver">' + VER.map(x => '<button type="button" role="tab" data-act="graVer" data-v="' + x[0] + '" aria-selected="' + (x[0] === ver) + '">' + x[1] + '</button>').join('') + '</div><div class="g-una">' + cuerpoDe(ver, key) + '</div>';
  ACTIONS.graVer = el => {
    if (el.dataset.v === ver) return; ver = entra = el.dataset.v; parte = null;
    const caja = $('.g-una'), key = selKey();
    $$('.g-ops button').forEach(b => b.setAttribute('aria-selected', b.dataset.v === ver));
    caja.innerHTML = cuerpoDe(ver, key); entra = null;
    if (V.pule) V.pule(caja); V.montar(caja);
    if (!V.quieto) caja.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
  };
  // «Ver el resumen del mes» lleva derecho a su gráfica
  const res = ACTIONS.finSummary;
  ACTIONS.finSummary = el => { ver = 'sum'; res(el); };
  window.addEventListener('hashchange', () => { parte = null; });
})();
