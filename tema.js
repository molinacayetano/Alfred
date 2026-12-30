'use strict';
/* Color de Alfred: cuatro paletas (se eligen en este aparato) y el color de cada pieza (viaja con sus datos).
   Los siete primeros colores de cada paleta se comprobaron con un validador: se distinguen, también con daltonismo. */
const PIEZAS = [['din', 'Dinero'], ['hab', 'Hábitos'], ['age', 'Agenda'], ['coc', 'Coche'], ['aho', 'Ahorro'], ['inv', 'Inversión'], ['sue', 'Sueño']];
const PALETAS = {
  azul: ['Azul noche', '#0F1523', '#7AA2FF', ['#549DFF', '#008C9E', '#9853D0', '#DB8601', '#00BA71', '#CE3663', '#D45FD0', '#B8A200', '#E8734A', '#7C8DB5']],
  oceano: ['Océano', '#06181F', '#3DDBD9', ['#0DB1C3', '#008254', '#9B87FE', '#BD6100', '#86AE10', '#EC69A0', '#C7A63A', '#4F7DF0', '#E0604F', '#7D97A3']],
  esmeralda: ['Esmeralda', '#06150F', '#5EE6A0', ['#07845B', '#7CB006', '#7878F3', '#B47200', '#03B0C6', '#B3203A', '#D070C0', '#E07B39', '#4FA3F7', '#86A394']],
  grafito: ['Grafito', '#0F1012', '#F2F3F5', ['#6392DB', '#33B595', '#6953A0', '#C8913C', '#6B7C19', '#B95E76', '#C46FB0', '#D0694F', '#4FA6C7', '#9AA1AD']]
};
const COLOR = (function () {
  const KEY = 'alfred_tema', T = Object.keys(PALETAS), CL = PIEZAS.map(p => p[0]), raiz = document.documentElement;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actual = 'azul'; try { const g = localStorage.getItem(KEY); if (PALETAS[g]) actual = g; } catch (e) { /* sin guardado */ }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hexa = c => '#' + c.map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
  const mez = (h, k, o) => hexa(rgb(h).map((x, i) => x * k + (o || [0, 0, 0])[i] * (1 - k)));
  const lum = h => { const [r, g, b] = rgb(h).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
  const propios = () => ((S.colores || {})[actual]) || {};
  const de = k => { const c = propios()[k]; return PALETAS[actual][3].includes(c) ? c : PALETAS[actual][3][CL.indexOf(k)]; };
  // Todas las gráficas de reparto usan los colores de la paleta en uso.
  FIN_COLORS.splice(0, FIN_COLORS.length, ...Array.from({ length: 10 }, (_, i) => 'var(--p' + i + ')'));
  HAB_COLORS.splice(0, HAB_COLORS.length, ...[1, 0, 3, 2, 4, 5, 6, 8].map(i => 'var(--p' + i + ')'));
  function icono() {
    const c = PALETAS[actual], svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="' + c[1] + '" stroke="' + c[2] + '" stroke-width="3"/><text x="32" y="44" font-family="Arial,Helvetica,sans-serif" font-size="36" font-weight="700" text-anchor="middle" fill="' + c[2] + '">A</text></svg>';
    document.querySelectorAll('link[rel="icon"],link[rel="shortcut icon"]').forEach(l => l.remove());
    const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = 'data:image/svg+xml,' + encodeURIComponent(svg); document.head.appendChild(l);
  }
  function aplica() {
    const p = PALETAS[actual];
    if (actual === 'azul') raiz.removeAttribute('data-tema'); else raiz.setAttribute('data-tema', actual);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = p[1];
    p[3].forEach((c, i) => raiz.style.setProperty('--p' + i, c));
    // Los tres colores que no usa ninguna pieza quedan para el préstamo y las huchas nuevas.
    p[3].filter(c => !CL.some(k => de(k) === c)).forEach((c, i) => raiz.style.setProperty('--h' + i, c));
    CL.forEach(k => {
      const c = de(k); let q = 1; while (1.05 / (lum(mez(c, q)) + .05) < 3.7 && q > .5) q -= .02; // letra blanca siempre legible
      const v = { '': c, '-m': mez(c, q), '-a': mez(c, q * .5, rgb(p[1])), '-l': mez(c, .55, [255, 255, 255]), '-t': lum(c) > .2 ? '#0b1020' : '#ffffff' };
      for (const s in v) raiz.style.setProperty('--' + k + s, v[s]);
    });
    icono(); firma = actual + JSON.stringify(propios());
    const sw = document.getElementById('tema-sw'); if (sw) sw.lastElementChild.textContent = p[0];
    document.dispatchEvent(new Event('color'));
  }
  let firma = '';
  // El color nuevo se extiende en círculo desde donde se toca.
  function tema(t, x, y) {
    if (t === actual) return;
    const f = () => { actual = t; try { localStorage.setItem(KEY, t); } catch (e) { /* sin guardado */ } aplica(); };
    if (!document.startViewTransition || quieto || document.hidden) return f();
    const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(f).ready.then(() => raiz.animate({ clipPath: ['circle(0 at ' + x + 'px ' + y + 'px)', 'circle(' + rad + 'px at ' + x + 'px ' + y + 'px)'] }, { duration: 700, easing: 'cubic-bezier(.3,.7,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  }
  // Si el color ya lo usa otra pieza, se intercambian: nunca hay dos iguales.
  function pinta(k, c) {
    const w = Object.assign({}, propios()), otra = CL.find(q => q !== k && de(q) === c);
    if (otra) w[otra] = de(k); w[k] = c;
    S.colores = Object.assign({}, S.colores, { [actual]: w }); save(); aplica(); return otra;
  }
  const deFabrica = () => { S.colores = Object.assign({}, S.colores, { [actual]: {} }); save(); aplica(); };

  const sw = document.createElement('button');
  sw.id = 'tema-sw'; sw.className = 'tema-sw'; sw.type = 'button'; sw.setAttribute('aria-label', 'Cambiar el color de la página'); sw.setAttribute('aria-expanded', 'false'); sw.innerHTML = '<i></i><span></span>';
  const menu = document.createElement('div'); menu.className = 'tema-menu'; menu.hidden = true;
  menu.innerHTML = T.map(t => '<button type="button" data-tema="' + t + '"><i style="background:linear-gradient(135deg,' + PALETAS[t][1] + ' 50%,' + PALETAS[t][2] + ' 50%)"></i>' + PALETAS[t][0] + '</button>').join('');
  document.body.append(sw, menu);
  const abre = v => { menu.hidden = !v; sw.setAttribute('aria-expanded', !!v); if (v) menu.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tema === actual)); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') abre(false); });
  document.addEventListener('click', e => {
    if (e.target.closest('#tema-sw')) return abre(menu.hidden);
    const b = e.target.closest('.tema-menu button'); abre(false);
    if (b) { const r = b.getBoundingClientRect(); tema(b.dataset.tema, e.clientX || r.left + 20, e.clientY || r.top + 20); }
  });
  aplica();
  return {
    de, pinta, deFabrica, quieto, paleta: () => PALETAS[actual],
    revisa() { if (firma !== actual + JSON.stringify(propios())) aplica(); }, // por si los colores llegan de su otro equipo
    W: k => '--a:var(--' + k + '-a);--b:var(--' + k + '-m);--c:var(--' + k + ');--l:var(--' + k + '-l);--t:var(--' + k + '-t)'
  };
})();
// Muestras para elegir el color de una pieza. La usan el mosaico y Ajustes.
function muestras(k) {
  const l = COLOR.paleta()[3], n = PIEZAS.find(p => p[0] === k)[1];
  return '<p class="note v-cen">Color de «' + n + '» en ' + COLOR.paleta()[0] + '</p><div class="v-mue">' + l.map((c, i) => '<button type="button" data-act="pintaPieza" data-k="' + k + '" data-c="' + c + '" class="' + (COLOR.de(k) === c ? 'on' : '') + '" aria-label="Color ' + (i + 1) + '" style="background:' + c + '"></button>').join('') + '</div>';
}
let piezaSel = null;
ACTIONS.pintaPieza = el => { const o = COLOR.pinta(el.dataset.k, el.dataset.c); render(); toast(o ? 'Ese color lo usaba otra pieza. Se han cambiado entre ellas.' : 'Color cambiado'); };
ACTIONS.eligePieza = el => { piezaSel = piezaSel === el.dataset.k ? null : el.dataset.k; render(); };
ACTIONS.coloresFabrica = () => { COLOR.deFabrica(); render(); toast('Colores de fábrica'); };
window.temaCard = () => '<section class="card"><h3>Colores de cada pieza</h3><p class="note">Toque una pieza y elija su color. Se guarda aparte en cada paleta. La paleta se cambia arriba a la derecha.</p><div class="v-pzs">' +
  PIEZAS.map(([k, n]) => '<button type="button" data-act="eligePieza" data-k="' + k + '" class="vk' + (piezaSel === k ? ' sel' : '') + '" style="' + COLOR.W(k) + '">' + n + '</button>').join('') + '</div>' +
  (piezaSel ? muestras(piezaSel) : '') + '<div class="btn-row"><button class="btn small ghost" data-act="coloresFabrica">Volver a los de fábrica</button></div></section>';
