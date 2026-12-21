/* Paletas de color: azul noche, crema y dorado, negro y burdeos. Se guarda solo en este aparato. */
(function () {
  const KEY = 'alfred_tema', T = ['azul', 'crema', 'negro'], BAR = ['#0F1523', '#EFE3C2', '#0E0B0C'];
  const NAMES = ['Azul noche', 'Crema y dorado', 'Negro y burdeos'];
  const GRAD = ['linear-gradient(90deg,#0F1523 50%,#7AA2FF 50%)', 'linear-gradient(90deg,#EFE3C2 50%,#7A1F2E 50%);border:1px solid #C9A227', 'linear-gradient(90deg,#0E0B0C 50%,#7A1F2E 50%)'];
  const get = () => { let i = 0; try { i = T.indexOf(localStorage.getItem(KEY)); } catch (e) {} return i < 0 ? 0 : i; };
  // Icono de la pestaña: del color de la paleta en uso
  const ICO = [['#182033', '#2C3752', '#7AA2FF'], ['#EFE3C2', '#C9A227', '#7A1F2E'], ['#1A1214', '#7A1F2E', '#D9606F']];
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
    const sw = document.getElementById('tema-sw'); if (sw) sw.dataset.i = i;
    document.querySelectorAll('.tema-opts button').forEach(b => b.classList.toggle('on', +b.dataset.tema === i));
  }
  function set(i) { try { localStorage.setItem(KEY, T[i]); } catch (e) {} apply(i); }
  window.temaCard = () => '<section class="card"><h3>Apariencia</h3><p class="note">Elija el color de Alfred. También puede usar el interruptor pequeño de arriba a la derecha.</p><div class="tema-opts">' +
    NAMES.map((n, i) => '<button type="button" data-tema="' + i + '"' + (get() === i ? ' class="on"' : '') + '><span style="background:' + GRAD[i] + '"></span>' + n + '</button>').join('') + '</div></section>';
  const sw = document.createElement('button');
  sw.id = 'tema-sw'; sw.className = 'tema-sw'; sw.type = 'button'; sw.title = 'Cambiar color'; sw.setAttribute('aria-label', 'Cambiar color'); sw.innerHTML = '<i></i>';
  document.body.appendChild(sw);
  document.addEventListener('click', e => {
    if (e.target.closest('#tema-sw')) set((get() + 1) % 3);
    const b = e.target.closest('.tema-opts button'); if (b) set(+b.dataset.tema);
  });
  apply(get());
})();
