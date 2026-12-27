/* Paletas de color: azul noche, océano, esmeralda y grafito. Se guarda solo en este aparato. */
(function () {
  const KEY = 'alfred_tema', T = ['azul', 'oceano', 'esmeralda', 'grafito'], BAR = ['#0F1523', '#06181F', '#06150F', '#0F1012'];
  const NAMES = ['Azul noche', 'Océano', 'Esmeralda', 'Grafito'];
  const GRAD = BAR.map((c, i) => 'linear-gradient(90deg,' + c + ' 50%,' + ['#7AA2FF', '#3DDBD9', '#5EE6A0', '#F2F3F5'][i] + ' 50%)');
  const get = () => { let i = 0; try { i = T.indexOf(localStorage.getItem(KEY)); } catch (e) {} return i < 0 ? 0 : i; };
  // Icono de la pestaña: del color de la paleta en uso
  const ICO = [['#182033', '#2C3752', '#7AA2FF'], ['#0D2631', '#1F4A5A', '#3DDBD9'], ['#0E261B', '#224C37', '#5EE6A0'], ['#191B1F', '#353A42', '#F2F3F5']];
  function favicon(i) {
    const c = ICO[i], svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" fill="' + c[0] + '" stroke="' + c[1] + '" stroke-width="4"/><text x="32" y="44" font-family="Arial,Helvetica,sans-serif" font-size="36" font-weight="700" text-anchor="middle" fill="' + c[2] + '">A</text></svg>';
    const href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    document.querySelectorAll('link[rel="icon"],link[rel="shortcut icon"]').forEach(l => l.remove());
    const l = document.createElement('link'); l.rel = 'icon'; l.type = 'image/svg+xml'; l.href = href; document.head.appendChild(l);
  }
  function apply(i) {
    favicon(i);
    if (i) document.documentElement.setAttribute('data-tema', T[i]); else document.documentElement.removeAttribute('data-tema');
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', BAR[i]);
    const sw = document.getElementById('tema-sw'); if (sw) { sw.dataset.i = i; sw.lastElementChild.textContent = NAMES[i]; }
    document.querySelectorAll('.tema-opts button').forEach(b => b.classList.toggle('on', +b.dataset.tema === i));
  }
  function set(i, e) {
    try { localStorage.setItem(KEY, T[i]); } catch (err) {}
    if (!e || i === +(document.getElementById('tema-sw') || {}).dataset.i || !document.body.animate) return apply(i);
    const v = document.createElement('div'), at = ' at ' + e.clientX + 'px ' + e.clientY + 'px)';
    v.className = 'veil'; v.style.background = BAR[i]; document.body.appendChild(v);
    v.animate([{ clipPath: 'circle(0px' + at }, { clipPath: 'circle(160vmax' + at }], { duration: 480, easing: 'ease-in', fill: 'forwards' });
    // Con temporizador: si el aparato frena la animación, el color cambia igual
    setTimeout(() => { apply(i); v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }); setTimeout(() => v.remove(), 320); }, 500);
  }
  window.temaCard = () => '<section class="card"><h3>Apariencia</h3><p class="note">Elija el color de Alfred. También puede usar el desplegable de arriba a la derecha.</p><div class="tema-opts">' +
    NAMES.map((n, i) => '<button type="button" data-tema="' + i + '"' + (get() === i ? ' class="on"' : '') + '><span style="background:' + GRAD[i] + '"></span>' + n + '</button>').join('') + '</div></section>';
  const sw = document.createElement('button');
  sw.id = 'tema-sw'; sw.className = 'tema-sw'; sw.type = 'button'; sw.title = 'Cambiar color'; sw.setAttribute('aria-label', 'Cambiar color'); sw.setAttribute('aria-expanded', 'false'); sw.innerHTML = '<i></i><span></span>';
  document.body.appendChild(sw);
  // Desplegable con las cuatro paletas
  const menu = document.createElement('div');
  menu.className = 'tema-menu'; menu.hidden = true;
  menu.innerHTML = NAMES.map((n, i) => '<button type="button" data-tema="' + i + '"><i style="background:' + GRAD[i] + '"></i>' + n + '</button>').join('');
  document.body.appendChild(menu);
  const open = v => { menu.hidden = !v; sw.setAttribute('aria-expanded', v ? 'true' : 'false'); if (v) menu.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.tema === get())); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
  document.addEventListener('click', e => {
    if (e.target.closest('#tema-sw')) return open(menu.hidden);
    const b = e.target.closest('.tema-opts button, .tema-menu button'); if (b) set(+b.dataset.tema, e);
    open(false);
  });
  apply(get());
})();
