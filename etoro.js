'use strict';
/* 27-12-2026: pantalla de eToro (diseño elegido por el usuario). Aquí NO hay cifras:
   se cargan desde un informe que el usuario añade y viven en fin().inv.informe. */
const ET = (function () {
  const $ = (s, e) => (e || document).querySelector(s);
  const eu = n => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €';
  const zero = n => Math.abs(n) < 0.005;
  const sg = n => zero(n) ? eu(0) : (n > 0 ? '+' : '') + eu(n);
  const sp = n => (zero(n) ? '' : n > 0 ? '+' : '−') + Math.abs(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
  const cls = n => zero(n) ? '' : n > 0 ? 'pos' : 'neg';
  const COL = ['var(--teal)', 'var(--violet)'];
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const monday = d => { const x = new Date(d); x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7); return x; };
  const yy = d => d.getUTCFullYear(), iso = d => d.toISOString().slice(0, 10);
  // nombre del filtro, clave, título, etiqueta bajo la barra, barras a la vista
  const GR = {
    d: ['Día', iso, d => d.getUTCDate() + ' ' + MES[d.getUTCMonth()] + ' ' + yy(d), d => '' + d.getUTCDate(), 30],
    s: ['Semana', d => iso(monday(d)), d => { const m = monday(d); return 'Semana del ' + m.getUTCDate() + ' ' + MES[m.getUTCMonth()] + ' ' + yy(m); }, d => { const m = monday(d); return m.getUTCDate() + '/' + (m.getUTCMonth() + 1); }, 12],
    m: ['Mes', d => iso(d).slice(0, 7), d => MES[d.getUTCMonth()] + ' ' + yy(d), d => MES[d.getUTCMonth()], 12],
    t: ['Trimestre', d => yy(d) + '-' + Math.ceil((d.getUTCMonth() + 1) / 3), d => 'Trimestre ' + Math.ceil((d.getUTCMonth() + 1) / 3) + ' · ' + yy(d), d => 'T' + Math.ceil((d.getUTCMonth() + 1) / 3) + ' ' + String(yy(d)).slice(2), 6],
    a: ['Año', d => '' + yy(d), d => 'Año ' + yy(d), d => '' + yy(d), 3]
  };
  const f = { gr: 'm', who: new Set([0, 1]), div: true, cmp: false };
  const NC = 6; // meses a la vez en la comparativa
  let I = null, B = [], sel = 0, end = 0, detail = false, compare = false, asset = null, cend = 0, cl = 0, cb = 0, today_ = null, live = {}, R = null, rate = 0, est = false, sign = '';

  // ev: [día desde el principio, inversor, 0 venta | 1 dividendo, céntimos €, céntimos $, activo]
  function build() {
    const m = new Map(), start = new Date(I.start + 'T00:00Z');
    for (let d = new Date(start); d <= new Date(I.end + 'T00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
      const k = GR[f.gr][1](d);
      if (!m.has(k)) m.set(k, { k, l: GR[f.gr][2](d), s: GR[f.gr][3](d), g: [0, 0], p: [null, null], mine: null, a: iso(d), ev: [] });
      m.get(k).z = iso(d);
    }
    I.ev.forEach(e => {
      if (e[2] === 1 && !f.div) return;
      const d = new Date(start); d.setUTCDate(d.getUTCDate() + e[0]);
      const b = m.get(GR[f.gr][1](d)); if (!b) return;
      b.g[e[1]] += e[3] / 100; b.ev.push({ m: iso(d).slice(0, 7), w: e[1], eur: e[3] / 100, usd: e[4] / 100, n: I.names[e[5]] });
    });
    B = [...m.values()];
    estimate();
  }
  // % de eToro entre dos fechas, encadenando los días
  function gain(name, a, z) {
    const list = R && R[name]; if (!list) return null;
    let r = 1, n = 0;
    list.forEach(x => { if (x[0] >= a && x[0] <= z) { r *= 1 + x[1]; n++; } });
    return n ? (r - 1) * 100 : null;
  }
  // Ganado o perdido en cada periodo: el % del inversor por el dinero que usted tenía en su copia
  function estimate() {
    est = !!(rate && I.puesto && R && I.who.every(x => R[x] && R[x].length && I.puesto[x]));
    if (!est) return;
    B.forEach(b => {
      let money = 0;
      [0, 1].forEach(w => {
        const adds = I.puesto[I.who[w]], start = adds[0][0], usd = adds.reduce((s, x) => s + (x[0] <= b.z ? x[1] : 0), 0);
        const p = start <= b.z ? gain(I.who[w], b.a > start ? b.a : start, b.z) : null;
        b.p[w] = p; b.g[w] = p == null ? 0 : p / 100 * usd * rate;
        money += usd;
      });
      const own = gain(I.user, b.a > I.start ? b.a : I.start, b.z);
      b.mine = own == null ? null : { p: own, eur: own / 100 * money * rate };
    });
  }
  const who = () => [0, 1].filter(i => f.who.has(i));
  const tot = (b, w) => w == null && est && b.mine && f.who.size === 2 ? b.mine.eur : (w == null ? who() : [w]).reduce((a, i) => a + b.g[i], 0);
  const before = (i, w) => B.slice(0, i).reduce((a, b) => a + tot(b, w), 0);
  const N = () => GR[f.gr][4];
  const b0 = b => b.mine && f.who.size === 2;
  const win = () => { const from = Math.max(0, end - N() + 1); return { from, list: B.slice(from, end + 1) }; };
  function select(i) { sel = Math.max(0, Math.min(B.length - 1, i)); asset = null; if (sel > end) end = sel; else if (sel < end - N() + 1) end = Math.min(B.length - 1, sel + N() - 1); }
  function reset() {
    build(); end = B.length - 1;
    let i = B.length - 1; while (i > 0 && !B[i].ev.length) i--;
    select(i); cend = B.length - 1; cb = cl = i;
  }

  const line = (vals, W, H) => { const lo = Math.min(0, ...vals), hi = Math.max(...vals), s = hi - lo || 1; return vals.map((x, k) => (k ? 'L' : 'M') + (3 + k * (W - 6) / (vals.length - 1 || 1)).toFixed(1) + ' ' + (H - 5 - (x - lo) / s * (H - 10)).toFixed(1)).join(' '); };
  const spark = (vals, c) => '<svg viewBox="0 0 130 30" width="130" height="30"><path class="ln" pathLength="1" d="' + line(vals, 130, 30) + '" style="stroke:' + c + ';filter:drop-shadow(0 0 4px ' + c + ')"/></svg>';
  const FUNNEL = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>';

  function hero() {
    let a = 0; const by = new Map();
    I.ev.forEach(e => { const d = new Date(I.start + 'T00:00Z'); d.setUTCDate(d.getUTCDate() + e[0]); const k = iso(d).slice(0, 7); by.set(k, (by.get(k) || 0) + e[3] / 100); });
    const vals = [...by.keys()].sort().map(k => a += by.get(k));
    const put = eu(I.dep.reduce((s, x) => s + x[1], 0)) + (I.transfer ? ' + ' + I.transfer.toLocaleString('es-ES') + ' $' : '');
    return '<div class="et-tilt"><div class="et-hero"><svg viewBox="0 0 340 90" preserveAspectRatio="none"><path class="area" d="' + line(vals, 340, 90) + ' L337 90 L3 90Z"/><path class="ln" pathLength="1" d="' + line(vals, 340, 90) + '"/></svg>' +
      '<small>Vale hoy' + (today_ == null ? ' · informe del ' + fmtShortY(I.end) : '') + '</small><b>' + eu(today_ == null ? I.value : today_) + '</b><small>Ha metido ' + put + '</small><i class="shine"></i></div></div>';
  }
  function head() {
    const c = B[sel], t = tot(c), p = B[sel - 1], on = f.who.size < 2 || f.cmp || !f.div || f.gr !== 'm';
    return '<div class="et-head"><button class="chip" data-et="prev" ' + (sel ? '' : 'disabled') + '>‹</button><b>' + c.l + '</b><span><button class="chip" data-et="next" ' + (sel < B.length - 1 ? '' : 'disabled') + '>›</button> <button class="chip' + (on ? ' on' : '') + '" data-et="filters" aria-label="Filtros">' + FUNNEL + '</button></span></div>' +
      '<div class="center"><div class="et-big ' + cls(t) + '">' + sg(t) + '</div><p class="note">' + (f.cmp && p ? sg(t - tot(p)) + ' frente a ' + p.l.toLowerCase() : (est ? 'ganado o perdido (aprox.)' + (b0(c) ? ' · ' + sp(c.mine.p) + ' según eToro' : '') : 'cobrado en ventas y dividendos')) + '</p></div>';
  }
  function chart() {
    const { from, list } = win(), T = 40, H = 200, n = list.length, bw = 340 / n, k0 = sel - from, every = n > 15 ? 5 : 1, shown = k0 >= 0 && k0 < n;
    const mx = Math.max(1, ...list.map(b => Math.abs(tot(b)))), neg = list.some(b => tot(b) < -0.004), Z = neg ? T + (H - T) * .66 : H - 6, sc = (neg ? Math.min(Z - T, H - Z - 3) : Z - T) / mx;
    let a = before(from); const vals = list.map(b => a += tot(b)), lo = Math.min(0, ...vals), hi = Math.max(...vals), q = hi - lo || 1;
    const y = v => H - 8 - (v - lo) / q * (H - 8 - T), x = k => k * bw + bw / 2, hOf = b => Math.max(2, Math.abs(tot(b)) * sc);
    const stop = (o, c, op) => '<stop offset="' + o + '" style="stop-color:' + c + ';stop-opacity:' + (op == null ? 1 : op) + '"/>';
    const grad = (id, c) => '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + stop(0, 'color-mix(in srgb,' + c + ',white 18%)') + stop(1, 'color-mix(in srgb,' + c + ',black 18%)') + '</linearGradient>';
    let out = '<defs>' + grad('etgp', 'var(--ok)') + grad('etgn', 'var(--danger)') + '<linearGradient id="etcol" x1="0" y1="0" x2="0" y2="1">' + stop(0, 'var(--muted)', 0) + stop((Z / (H + 4)).toFixed(2), 'var(--muted)', .42) + stop(1, 'var(--muted)', 0) + '</linearGradient></defs>';
    if (shown) out += '<rect class="selcol" x="' + (k0 * bw + 1) + '" y="8" width="' + (bw - 2) + '" height="' + (H - 4) + '" rx="4" fill="url(#etcol)"/>';
    out += '<line class="zero" x1="0" x2="340" y1="' + Z + '" y2="' + Z + '"/>';
    out += list.map((b, k) => { const t = tot(b), m = t < -0.004, on = from + k === sel, h = on ? Math.max(5, hOf(b)) : hOf(b); return '<rect class="b' + (m ? ' down' : '') + '" x="' + (k * bw + bw * .14) + '" y="' + (m ? Z : Z - h) + '" width="' + bw * .72 + '" height="' + h + '" rx="' + Math.min(4, bw * .15) + '" fill="url(#' + (m ? 'etgn' : 'etgp') + ')" style="opacity:' + (on ? 1 : .28) + ';' + (on ? 'filter:drop-shadow(0 0 9px ' + (m ? 'var(--danger)' : 'var(--ok)') + ') saturate(1.25);' : '') + 'animation-delay:' + k * 30 + 'ms"/>'; }).join('');
    out += '<path class="ln sum" pathLength="1" d="' + vals.map((v, k) => (k ? 'L' : 'M') + x(k) + ' ' + y(v)).join(' ') + '"/>';
    out += list.map((b, k) => { const on = from + k === sel; if (!on && (k % every || (every > 1 && Math.abs(k - k0) < 3))) return ''; return '<text x="' + x(k) + '" y="' + (H + 15) + '" text-anchor="middle"' + (on ? ' class="on"' : '') + '>' + b.s + '</text>'; }).join('');
    if (shown) {
      const b = list[k0], t = tot(b), w = 80, bx = Math.max(0, Math.min(340 - w, x(k0) - w / 2)), by = Math.max(0, (t < -0.004 ? Z : Z - Math.max(5, hOf(b))) - 38);
      out += '<g class="vtip"><rect x="' + bx + '" y="' + by + '" width="' + w + '" height="34" rx="7"/><text class="v ' + cls(t) + '" x="' + (bx + w / 2) + '" y="' + (by + 16) + '" text-anchor="middle">' + (b0(b) && est ? sp(b.mine.p) : est && f.who.size === 1 && b.p[who()[0]] != null ? sp(b.p[who()[0]]) : sg(t)) + '</text><text x="' + (bx + w / 2) + '" y="' + (by + 28) + '" text-anchor="middle">' + (f.gr === 's' ? 'sem. ' + b.s : f.gr === 't' ? b.s : b.l) + '</text></g>';
    }
    out += list.map((b, k) => '<rect class="hit" data-et="sel" data-i="' + (from + k) + '" x="' + k * bw + '" y="0" width="' + bw + '" height="' + (H + 22) + '"/>').join('');
    return '<div class="et-chart"><svg viewBox="0 0 340 ' + (H + 22) + '">' + out + '</svg></div>';
  }
  const moved = n => zero(n) ? 'Sin cambios' : (n > 0 ? '▲ Subió ' : '▼ Bajó ') + eu(Math.abs(n));
  function assets(w) {
    const g = new Map();
    B[sel].ev.filter(e => e.w === w).forEach(e => { const x = g.get(e.n) || { n: e.n, v: 0, c: 0 }; x.v += e.eur; x.c++; g.set(e.n, x); });
    const all = [...g.values()].sort((a, b) => b.v - a.v);
    return all.length ? all.map(x => '<div class="row"><span class="label">' + esc(x.n) + (x.c > 1 ? ' <small class="note">· ' + x.c + '</small>' : '') + '</span><span class="meta ' + cls(x.v) + '">' + sg(x.v) + '</span></div>').join('') : '<p class="note">Sin movimientos.</p>';
  }
  function detailCard(fresh) {
    const c = B[sel], t = tot(c), a = before(sel), mx = Math.max(0.01, ...who().map(w => Math.abs(c.g[w])));
    return '<section class="card et-in' + (fresh ? ' fresh' : '') + '" id="et-det"><h3>' + c.l + '</h3><p class="note">El total</p><div class="et-big small ' + cls(t) + '">' + moved(t) + '</div><p class="note">De ' + eu(a) + ' a <b>' + eu(a + t) + '</b> ' + (est ? 'acumulados' : 'cobrados') + '</p>' +
      who().map(w => { const x = c.g[w], p = before(sel, w); return '<div class="et-inv" data-et="asset" data-w="' + w + '"><div class="et-line"><span><i class="et-dot" style="background:' + COL[w] + '"></i>' + esc(I.who[w]) + ' <small class="note">' + (asset === w ? '▾' : '›') + '</small></span><b class="' + cls(x) + '">' + moved(x) + '</b></div><div class="et-bar"><i style="width:' + (Math.abs(x) / mx * 100) + '%;background:' + (x < 0 ? 'var(--danger)' : COL[w]) + '"></i></div><small class="note">De ' + eu(p) + ' a ' + eu(p + x) + '</small></div>' + (asset === w ? assets(w) : ''); }).join('') + '</section>';
  }
  function compareCard(fresh) {
    const from = Math.max(0, cend - NC + 1), list = B.slice(from, cend + 1), n = list.length, bw = 340 / n, x = k => k * bw + bw / 2;
    const acc = [0, 1].map(w => { let a = before(from, w); return list.map(b => a += b.g[w]); }), all = acc[0].concat(acc[1]), lo = Math.min(...all), hi = Math.max(...all), q = hi - lo || 1;
    const mx = Math.max(0.01, ...list.map(b => Math.max(Math.abs(b.g[0]), Math.abs(b.g[1])))), neg = list.some(b => Math.min(...b.g) < -0.004);
    const T = 58, H = 236, Z = neg ? T + (H - T) * .68 : H - 4, sc = (neg ? Math.min(Z - T, H - Z - 2) : Z - T) / mx;
    const col = (k, h) => k >= 0 && k < n ? '<rect class="selcol flat" x="' + (k * bw + 2) + '" y="0" width="' + (bw - 4) + '" height="' + h + '" rx="6"/>' : '';
    const hits = (act, h) => list.map((b, k) => '<rect class="hit" data-et="' + act + '" data-i="' + (from + k) + '" x="' + k * bw + '" y="0" width="' + bw + '" height="' + h + '"/>').join('');
    const labels = (yPos, s) => list.map((b, k) => '<text x="' + x(k) + '" y="' + yPos + '" text-anchor="middle"' + (from + k === s ? ' class="on"' : '') + '>' + b.s + '</text>').join('');
    const bars = () => {
      const k0 = cb - from, shown = k0 >= 0 && k0 < n;
      let out = col(k0, H) + '<line class="zero" x1="0" x2="340" y1="' + Z + '" y2="' + Z + '"/>';
      out += list.map((b, k) => [0, 1].map(w => { const v = b.g[w], h = Math.max(3, Math.abs(v) * sc), on = from + k === cb; return '<rect class="b' + (v < 0 ? ' down' : '') + '" x="' + (k * bw + bw * .08 + w * bw * .43) + '" y="' + (v < 0 ? Z : Z - h) + '" width="' + bw * .41 + '" height="' + h + '" rx="4" style="fill:' + COL[w] + ';opacity:' + (on ? 1 : .45) + ';' + (on ? 'filter:drop-shadow(0 0 8px ' + COL[w] + ');' : '') + 'animation-delay:' + k * 40 + 'ms"/>'; }).join('')).join('');
      out += labels(H + 16, cb);
      if (shown) {
        const b = list[k0], wd = 92, bx = Math.max(0, Math.min(340 - wd, x(k0) - wd / 2));
        out += '<g class="vtip"><rect x="' + bx + '" y="2" width="' + wd + '" height="50" rx="8"/>' + [0, 1].map(w => '<circle cx="' + (bx + 13) + '" cy="' + (13 + w * 15) + '" r="4" style="fill:' + COL[w] + '"/><text class="v ' + cls(b.g[w]) + '" x="' + (bx + wd - 9) + '" y="' + (17.5 + w * 15) + '" text-anchor="end">' + (est && b.p[w] != null ? sp(b.p[w]) : sg(b.g[w])) + '</text>').join('') + '<text x="' + (bx + wd / 2) + '" y="46" text-anchor="middle">' + b.s + (f.gr === 'm' ? ' ' + b.k.slice(0, 4) : '') + '</text></g>';
      }
      return '<div class="et-chart"><svg viewBox="0 0 340 ' + (H + 22) + '">' + out + hits('cbar', H + 22) + '</svg></div>';
    };
    const lines = () => {
      const h = 130, k0 = cl - from, y = v => h - 8 - (v - lo) / q * (h - 16);
      return '<div class="et-chart"><svg viewBox="0 0 340 ' + (h + 22) + '">' + col(k0, h) + [0, 1].map(w => '<path class="ln" pathLength="1" style="stroke:' + COL[w] + ';stroke-width:3;filter:drop-shadow(0 0 5px ' + COL[w] + ')" d="' + acc[w].map((v, k) => (k ? 'L' : 'M') + x(k) + ' ' + y(v)).join(' ') + '"/>').join('') + labels(h + 16, cl) + hits('cline', h + 22) + '</svg></div>' +
        (k0 >= 0 && k0 < n ? '<p class="note center">' + list[k0].l + (est ? ' · llevaban ' : ' · cobrado hasta ahí ') + [0, 1].map(w => '<b style="color:' + COL[w] + '">' + eu(acc[w][k0]) + '</b>').join(' y ') + '</p>' : '');
    };
    const total = w => B.reduce((a, b) => a + b.g[w], 0), ups = w => B.filter(b => b.g[w] > 0.004).length, downs = w => B.filter(b => b.g[w] < -0.004).length;
    const row = (t, fn, fmt) => '<div class="et-cmp"><span>' + t + '</span>' + [0, 1].map(w => '<b class="' + (fmt ? cls(fn(w)) : '') + '">' + (fmt ? fmt(fn(w)) : fn(w)) + '</b>').join('') + '</div>';
    const first = total(0) >= total(1) ? 0 : 1;
    return '<section class="card et-in' + (fresh ? ' fresh' : '') + '" id="et-cmp"><h3>Comparativa</h3><div class="et-cmp head"><span></span>' + [0, 1].map(w => '<b><i class="et-dot" style="background:' + COL[w] + '"></i>' + esc(I.who[w]) + '</b>').join('') + '</div>' +
      row(est ? 'Desde el principio' : 'Cobrado desde el principio', total, sg) + (live[I.who[0]] && live[I.who[1]] ? row('Gana o pierde hoy', w => live[I.who[w]].eur, sg) + row('En %', w => live[I.who[w]].pct, sp) : '') + row('Veces que sube', ups) + row('Veces que baja', downs) + '<p class="note center">' + (est ? 'Va ganando' : 'Ha cobrado más') + ' <b>' + esc(I.who[first]) + '</b> por ' + eu(Math.abs(total(0) - total(1))) + '</p>' +
      '<div class="et-head"><button class="chip" data-et="cprev" ' + (cend > NC - 1 ? '' : 'disabled') + '>‹</button><b>' + list[0].s + ' – ' + list[n - 1].l + '</b><button class="chip" data-et="cnext" ' + (cend < B.length - 1 ? '' : 'disabled') + '>›</button></div>' +
      '<p class="note">Cada periodo, uno al lado del otro</p>' + bars() + '<p class="note">Cómo van sumando</p>' + lines() + '</section>';
  }
  function tile(w) {
    if (est) {
      const b = B[sel], p = b.p[w];
      if (p == null) return '<b>—</b><small class="note">aún no le copiaba</small>';
      return '<b class="' + cls(b.g[w]) + '">' + sg(b.g[w]) + '</b><em class="et-pct ' + cls(p) + '">' + sp(p) + '</em><small class="note">' + b.l.toLowerCase() + '</small>';
    }
    const x = live[I.who[w]];
    if (!x) return '<b class="' + cls(B[sel].g[w]) + '">' + sg(B[sel].g[w]) + '</b><small class="note">cobrado</small>';
    return '<b class="' + cls(x.eur) + '">' + sg(x.eur) + '</b><em class="et-pct ' + cls(x.pct) + '">' + sp(x.pct) + '</em><small class="note">en total, hoy</small>';
  }
  function body(open) {
    const { from, list } = win();
    return '<div id="et"' + (document.getElementById('et') ? ' class="quiet"' : '') + '>' + hero() +
      '<div class="et-two">' + [0, 1].map(w => { let a = before(from, w); const vals = list.map(b => a += b.g[w]); return '<button class="card et-in" data-et="who" data-w="' + w + '" style="border-color:' + (f.who.has(w) ? COL[w] : 'var(--line)') + ';opacity:' + (f.who.has(w) ? 1 : .4) + '"><small class="note">' + esc(I.who[w]) + '</small>' + tile(w) + spark(vals, COL[w]) + '</button>'; }).join('') + '</div>' +
      '<section class="card et-in">' + head() + chart() + '<button class="et-btn' + (detail ? ' open' : '') + '" data-et="detail">' + (detail ? 'Ocultar detalle' : 'Ver detalle de ' + B[sel].l.toLowerCase()) + ' <span>›</span></button>' +
      (f.who.size === 2 ? '<button class="et-btn' + (compare ? ' open' : '') + '" data-et="compare">' + (compare ? 'Ocultar comparativa' : 'Ver comparativa') + ' <span>›</span></button>' : '') + '</section>' +
      (detail ? detailCard(open === 'det') : '') + (compare && f.who.size === 2 ? compareCard(open === 'cmp') : '') + '</div>';
  }
  function draw(open) {
    const el = document.getElementById('et'); if (!el) return;
    el.outerHTML = body(open);
    if (open) setTimeout(() => { const t = document.getElementById('et-' + open); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 120);
  }
  function filters() {
    const m = document.createElement('div'); m.id = 'et-sheet';
    const gr = f.gr, dv = f.div;
    const close = () => { m.remove(); if (f.gr !== gr || f.div !== dv) reset(); draw(); };
    const paint = () => {
      m.innerHTML = '<div class="sbox"><h3>Filtros</h3><p class="note">Ver por</p><div class="chips">' + Object.entries(GR).map(([k, x]) => '<button class="chip' + (f.gr === k ? ' on' : '') + '" data-g="' + k + '">' + x[0] + '</button>').join('') + '</div><p class="note">Inversores</p><div class="chips">' + [0, 1].map(w => '<button class="chip' + (f.who.has(w) ? ' on' : '') + '" data-wf="' + w + '">' + esc(I.who[w]) + '</button>').join('') + '</div><p class="note">Otros</p><div class="chips"><button class="chip' + (f.div ? ' on' : '') + '" data-d>Con dividendos</button><button class="chip' + (f.cmp ? ' on' : '') + '" data-c>Comparar con el anterior</button></div><button class="btn" data-ok>Ver</button></div>';
    };
    m.onclick = e => {
      if (e.target === m) return close();
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.g) f.gr = b.dataset.g;
      else if (b.dataset.wf) { const w = +b.dataset.wf; if (f.who.has(w) && f.who.size > 1) f.who.delete(w); else f.who.add(w); }
      else if ('d' in b.dataset) f.div = !f.div;
      else if ('c' in b.dataset) f.cmp = !f.cmp;
      else return close();
      paint();
    };
    paint(); document.body.append(m);
  }
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('#et [data-et]'); if (!el || !I) return;
    const i = +el.dataset.i, w = +el.dataset.w;
    switch (el.dataset.et) {
      case 'prev': select(sel - 1); break;
      case 'next': select(sel + 1); break;
      case 'sel': select(i); break;
      case 'filters': return filters();
      case 'detail': detail = !detail; asset = null; return draw(detail ? 'det' : null);
      case 'compare': compare = !compare; return draw(compare ? 'cmp' : null);
      case 'asset': asset = asset === w ? null : w; break;
      case 'who': if (f.who.has(w) && f.who.size > 1) f.who.delete(w); else f.who.add(w); break;
      case 'cbar': cb = i; break;
      case 'cline': cl = i; break;
      case 'cprev': cend = Math.max(Math.min(NC - 1, B.length - 1), cend - 1); break;
      case 'cnext': cend = Math.min(B.length - 1, cend + 1); break;
    }
    draw();
  });
  return {
    html(informe, valueNow, copias, rend, eurPerUsd) {
      today_ = valueNow == null ? null : valueNow;
      live = copias || {};
      R = rend || null; rate = eurPerUsd || 0;
      const s = R ? Object.keys(R).map(k => k + R[k].length + (R[k][R[k].length - 1] || [])[0]).join() + rate : '';
      if (s !== sign) { sign = s; if (I === informe) { build(); select(sel); } }
      if (I !== informe) { I = informe; detail = compare = false; reset(); }
      return body();
    }
  };
})();
