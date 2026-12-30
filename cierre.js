'use strict';
/* =========================================================
   Alfred — El mes se cierra en cuatro pasos (30-12-2026)
   1 transferencias sin marcar · 2 lo que queda de la paga extra · 3 comparar con el banco · 4 crear el mes.
   Así no se pierde dinero al pasar de un mes a otro.
   ========================================================= */
(function () {
  let p = 0, viejo = null, nuevo = null, banco = '', atras = [], crear = null;
  const corto = k => monthLabel(k).split(' ')[0].toLowerCase();
  const mal = k => mesesSinHacer(nuevo).concat(sinHacer(viejo).length && !mesesSinHacer(nuevo).includes(viejo) ? [viejo] : []);
  const huchas = () => extraCats().filter(c => c.type === 'ahorro').map(c => c.name);
  const hay = [() => mal().length > 0, () => extraLeft(fin().months[viejo]) > 0.004, () => true, () => true];

  const PASO = [
    () => '<h3>¿Hizo estas transferencias?</h3><p class="note v-cen">Marque solo las que ya hizo. Las demás siguen apuntadas como pendientes.</p>' +
      mal().map(k => sinHacer(k).map(x => '<div class="row"><button type="button" class="box" data-act="cierreHecha" aria-pressed="false" data-key="' + k + '" data-list="' + x.list + '" data-id="' + x.id + '" aria-label="Marcar ' + esc(x.name) + ' como hecha">✓</button><span class="label">' + esc(x.name) + '<small class="sub">' + monthLabel(k) + (x.list === 'extra' ? ', paga extra' : '') + '</small></span><span class="meta">' + money(x.amount) + '</span></div>').join('')).join(''),
    () => { const q = extraLeft(fin().months[viejo]); return '<h3>De la paga extra quedan ' + money(q) + '</h3><p class="note v-cen">Si no hace nada, el día 1 pasan a fijos y variables de ' + corto(nuevo) + '.</p>' +
      field('¿Ya los envió a una hucha?', '<select class="input" name="hucha"><option value="">No, pasan a ' + corto(nuevo) + '</option>' + huchas().map(n => '<option value="' + esc(n) + '">Sí, a ' + esc(n) + '</option>').join('') + '</select>'); },
    () => { const v = santanderNow(viejo); return '<h3>¿Cuánto pone su banco ahora?</h3><p class="note v-cen">Mírelo en la app del Santander. Según Alfred, debería haber</p><div class="v-gr v-cen">' + money(v) + '</div>' +
      field('Saldo del banco (opcional)', '<input class="input" name="banco" id="ciBanco" inputmode="decimal" autocomplete="off" value="' + esc(banco) + '" placeholder="Ej.: 1.234,56">') + '<p class="note v-cen" id="ciDif" aria-live="polite">' + diferencia(banco) + '</p>' +
      (today() >= nuevo + '-01' ? '<p class="note v-cen">Si ya ha cobrado la nómina de ' + corto(nuevo) + ', réstela del saldo.</p>' : '') + '<div class="btn-row v-cbt"><button type="button" class="btn small ghost" data-act="santInfo2">Ver de dónde sale</button></div>'; },
    () => { const m = fin().months[viejo], pend = sum(mal(), k => sum(sinHacer(k), x => x.amount)); return '<h3>' + monthLabel(nuevo) + ', listo</h3><p class="note v-cen">Al entrar el sueldo de ' + money(m.salary) + ' habrá en Santander</p><div class="v-gr v-cen">' + money(r2(santanderNow(viejo) + (cobradoHoy(viejo) ? 0 : m.salary))) + '</div>' +
      (pend ? '<p class="note v-cen">' + money(pend) + ' siguen pendientes de transferir. No se pierden: salen en su reparto.</p>' : '') + '<p class="note v-cen">Copio el sueldo, el reparto y los gastos fijos. Podrá cambiar todo después.</p>' + crear.campos; }
  ];
  function diferencia(t) {
    if (!String(t).trim()) return '';
    const v = evalAmt(t); if (isNaN(v)) return 'Escriba solo la cifra.';
    const d = r2(v - santanderNow(viejo));
    return d ? '<b class="ci-mal">' + (d > 0 ? 'Hay ' : 'Faltan ') + money(Math.abs(d)) + (d > 0 ? ' de más.</b> ¿Algún ingreso sin apuntar?' : '.</b> ¿Algún gasto sin apuntar?') : '<b class="pos">Cuadra al céntimo, señor.</b>';
  }
  function pinta() {
    openModal('Cerrar ' + corto(viejo), '<div class="ci-pa" aria-label="Paso ' + (p + 1) + ' de 4">' + [0, 1, 2, 3].map(i => '<i class="' + (i <= p ? 'h' : '') + '"></i>').join('') + '</div><div class="ci">' + PASO[p]() + '</div>' +
      (atras.length ? '<div class="btn-row v-cbt"><button type="button" class="btn small ghost" data-act="cierreAtras">‹ Paso anterior</button></div>' : ''), sigue, p === 3 ? 'Crear ' + corto(nuevo) : 'Seguir');
  }
  function ve(n) { while (n < 3 && !hay[n]()) n++; p = n; pinta(); }
  function sigue(fd) {
    if (p === 1 && fd.get('hucha')) {
      const m = fin().months[viejo], n = String(fd.get('hucha')), i = { id: uid(), name: n, dest: n, amount: extraLeft(m) };
      m.extra.items.push(i); ACTIONS.finTickX({ dataset: { key: viejo, id: i.id } });
    }
    if (p === 2) { banco = String(fd.get('banco') || ''); if (banco.trim() && isNaN(evalAmt(banco))) { toast('El saldo no se entiende'); return false; } }
    if (p === 3) { if (crear.hacer(fd) === false) return false; if (V.chispasEn) V.chispasEn(document.querySelector('.modal-box')); return; }
    atras.push(p); ve(p + 1); return false;
  }
  const abre = ACTIONS.finNewMonth;
  ACTIONS.finNewMonth = el => {
    // Se aprovecha la ventana de siempre: sus casillas y su forma de crear el mes no cambian.
    const om = openModal; crear = null;
    openModal = (t, campos, hacer) => { crear = { campos: campos.replace(/^<p class="note">Copio[^<]*<\/p>/, ''), hacer }; };
    try { abre(el); } finally { openModal = om; }
    const k = finKeys(); viejo = k[k.length - 1]; nuevo = addMonths(viejo + '-01', 1).slice(0, 7); banco = ''; atras = []; ve(0);
  };
  Object.assign(ACTIONS, {
    cierreAtras() { do p = atras.pop(); while (atras.length && !hay[p]()); pinta(); },
    cierreHecha(el) {
      const d = el.dataset, f = d.list === 'extra' ? 'finTickX' : 'finTick'; ACTIONS[f]({ dataset: { key: d.key, id: d.id } });
      const si = el.closest('.row').classList.toggle('is-done'); el.setAttribute('aria-pressed', si); // un segundo toque lo corrige
    },
    santInfo2() { openPop('Debería haber en Santander', santanderInfo(viejo)); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'ciBanco') document.getElementById('ciDif').innerHTML = diferencia(e.target.value); });

  /* Lo que quedó sin hacer de otros meses, a la vista en el reparto del mes nuevo */
  window.antesCard = key => {
    const l = mesesSinHacer(key); if (!l.length) return '';
    return '<section class="card wide"><h3>Pendiente de meses anteriores</h3><p class="note">Este dinero sigue en Santander. Marque ✓ al enviarlo.</p>' + l.map(k => sinHacer(k).map(x => '<div class="row"><span class="box" data-act="' + (x.list === 'extra' ? 'finTickX' : 'finTick') + '" data-key="' + k + '" data-id="' + x.id + '">✓</span><span class="label">' + esc(x.name) + '<small class="sub">' + monthLabel(k) + '</small></span><span class="meta">' + money(x.amount) + '</span></div>').join('')).join('') + '</section>';
  };
})();
