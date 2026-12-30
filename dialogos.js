'use strict';
/* Ventanas propias de Alfred: sustituyen a los avisos del navegador. Van por encima de todo lo demás.
   pregunta() → true/false · escribe() → texto o null · dice() → solo informa. */
function abreDialogo(texto, o) {
  return new Promise(listo => {
    const antes = document.activeElement, d = document.createElement('div');
    d.className = 'v-dlg'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', texto);
    const [tit, ...mas] = String(texto).split('\n').filter(x => x.trim());
    d.innerHTML = '<form class="v-dlg-c' + (o.malo ? ' malo' : '') + '"><h2>' + esc(tit) + '</h2>' + mas.map(x => '<p>' + esc(x) + '</p>').join('') +
      (o.campo ? '<input class="input" value="' + esc(o.valor == null ? '' : o.valor) + '" autocomplete="off"' + (o.numero ? ' inputmode="decimal"' : '') + '>' : '') +
      (o.ops ? '<div class="v-dlg-o">' + o.ops.map(x => '<button type="button" class="btn' + (x[2] ? ' danger' : '') + '" data-op="' + esc(x[0]) + '">' + esc(x[1]) + '</button>').join('') + '</div>' : '') +
      '<div class="v-dlg-b">' + (o.no === '' ? '' : '<button type="button" class="btn ghost">' + esc(o.no || 'Cancelar') + '</button>') + (o.ops ? '' : '<button type="submit" class="btn' + (o.malo ? ' danger' : '') + '">' + esc(o.si || 'Aceptar') + '</button>') + '</div></form>';
    const nada = o.campo ? null : false;
    const cierra = v => { document.removeEventListener('keydown', tecla, true); d.classList.add('fuera'); setTimeout(() => d.remove(), 180); if (antes && antes.isConnected && antes.focus) antes.focus({ preventScroll: true }); listo(v); };
    const tecla = e => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); return cierra(nada); }
      if (e.key !== 'Tab') return;
      const f = [...d.querySelectorAll('input,button')], i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    };
    d.addEventListener('submit', e => { e.preventDefault(); e.stopPropagation(); cierra(o.campo ? d.querySelector('input').value : true); });
    d.addEventListener('click', e => { e.stopPropagation(); const op = e.target.closest('[data-op]'); if (op) return cierra(op.dataset.op); if (e.target === d || e.target.closest('.btn.ghost')) cierra(nada); });
    document.addEventListener('keydown', tecla, true);
    document.body.appendChild(d);
    const f = d.querySelector('input') || d.querySelector('[type=submit]') || d.querySelector('.btn.ghost'); f.focus(); if (f.select) f.select();
  });
}
const pregunta = (t, o) => abreDialogo(t, o || {});
const escribe = (t, valor, o) => abreDialogo(t, Object.assign({ campo: true, valor, si: 'Guardar' }, o));
// elige() → la clave del botón pulsado, o false. ops: [[clave, texto, esPeligroso]]
const elige = (t, ops) => abreDialogo(t, { ops });
const dice = t => abreDialogo(t, { no: '', si: 'Entendido' });
