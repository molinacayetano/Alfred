/* Paletas de color: azul noche, crema y dorado, negro y burdeos. Se guarda solo en este aparato. */
(function () {
  const KEY = 'alfred_tema', T = ['azul', 'crema', 'negro'], BAR = ['#0F1523', '#EFE3C2', '#0E0B0C'];
  const NAMES = ['Azul noche', 'Crema y dorado', 'Negro y burdeos'];
  const GRAD = ['linear-gradient(90deg,#0F1523 50%,#7AA2FF 50%)', 'linear-gradient(90deg,#EFE3C2 50%,#7A1F2E 50%);border:1px solid #C9A227', 'linear-gradient(90deg,#0E0B0C 50%,#7A1F2E 50%)'];
  const get = () => { let i = 0; try { i = T.indexOf(localStorage.getItem(KEY)); } catch (e) {} return i < 0 ? 0 : i; };
  function apply(i) {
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
