'use strict';
/* Alfred — El coche avanza con los kilómetros exactos (27-12-2026). Dibujo lateral a escala, azul cielo, cinco puertas. */
(function () {
  const { $, $$, W } = V;
  const RUEDA = x => '<g transform="translate(' + x + ' 120)"><circle r="31" fill="#14171d"/><circle r="22.5" fill="#2a2f38"/><g class="rued"><circle r="21.5" fill="none" stroke="#dfe5ec" stroke-width="2.6"/>' + [0, 72, 144, 216, 288].map(a => '<path transform="rotate(' + a + ')" d="M-3.4 -3L-6.4 -20.5H6.4L3.4 -3Z" fill="url(#ibL)"/>').join('') + '<circle r="5.6" fill="#c3cbd6"/><circle r="2.2" fill="#5a6370"/></g></g>';
const COCHE_SVG = '<defs><linearGradient id="ibC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CBE8FA"/><stop offset=".45" stop-color="#8FC6EC"/><stop offset=".78" stop-color="#6AA9D8"/><stop offset="1" stop-color="#4681B0"/></linearGradient><linearGradient id="ibV" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#55677d"/><stop offset=".5" stop-color="#1f2937"/><stop offset="1" stop-color="#2f3d50"/></linearGradient><linearGradient id="ibL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f6fa"/><stop offset="1" stop-color="#a9b3c0"/></linearGradient></defs>' +
  '<ellipse cx="198" cy="151" rx="196" ry="6" fill="#000" opacity=".42"/>' +
  '<path d="M36 124a33 33 0 0163 0zM284 124a33 33 0 0164 0z" fill="#0b0e13"/>' +
  '<path d="M9 126C3 122 1 112 2 100C2 88 5 77 10 68C16 54 25 38 37 24C42 18 50 13 60 11C88 5 130 3 164 4C194 5 214 9 230 17C254 29 278 45 298 58C326 61 352 67 372 77C386 84 395 93 397 104C399 113 398 121 391 126L386 129L351 130C351 107 336 88 316 88C296 88 281 107 281 130H102C102 107 87 88 67 88C47 88 32 107 32 128L17 128Z" fill="url(#ibC)"/>' +
  '<path d="M46 47C52 35 60 25 72 21C104 13 158 12 196 17C222 23 249 41 270 58L266 61C194 60 116 57 50 53C46 52 45 50 46 47Z" fill="url(#ibV)"/>' +
  '<path d="M84 18L78 55L87 55.500L97 16.500ZM166 14L170 60H181L176 14.500Z" fill="#11161e"/>' +
  '<path d="M112 17L96 55H122L142 15ZM204 20L190 59H207L219 27Z" fill="#fff" opacity=".12"/>' +
  '<path d="M234 21L297 58L289 59L226 19Z" fill="#33445a"/>' +
  '<path d="M175 60C174 84 174 106 176 128M273 59C279 76 279 92 274 104M86 55C88 68 92 80 99 90" fill="none" stroke="#2f6189" stroke-width="1.500"/>' +
  '<path d="M20 72C96 66 190 68 268 76C306 80 340 78 366 80" fill="none" stroke="#E4F4FD" stroke-width="2" opacity=".65"/><path d="M106 121H278" stroke="#356a93" stroke-width="2.500"/>' +
  '<path d="M106 97L272 101L271 107L107 103Z" fill="#1c222b"/>' +
  '<path d="M96 71h17a2.600 2.600 0 010 6H96a3 3 0 010-6zM184 74h17a2.600 2.600 0 010 6h-17a3 3 0 010-6z" fill="#1c222b"/>' +
  '<path d="M254 52C260 47 274 48 277 55C278 61 270 64 258 62Z" fill="#1a2029"/>' +
  '<path d="M349 74C364 74 378 80 387 90C376 95 358 91 349 82Z" fill="#eef6fb" stroke="#33445a" stroke-width="1.500"/><circle cx="366" cy="83" r="5" fill="#9fb6c8"/><circle cx="377" cy="87" r="3.400" fill="#ffc163"/>' +
  '<path d="M10 68C15 67 21 68 24 71C23 79 19 86 13 88L3 89C4 81 6 74 10 68Z" fill="#d6332c"/><path d="M8 78L21 78" stroke="#ffd7d0" stroke-width="3"/>' +
  '<path d="M390 94L397 104L398 110H384Z" fill="#141920"/><path d="M352 108C368 110 384 110 398 108" stroke="#3e78a5" stroke-width="1.500" fill="none"/><path d="M362 117H396L392 125H360Z" fill="#1c222b"/><circle cx="371" cy="121" r="3" fill="#e8eef4"/>' +
  '<path d="M3 104C14 106 24 106 33 104" stroke="#3e78a5" stroke-width="1.500" fill="none"/><path d="M95 9L83 -5" stroke="#1c222b" stroke-width="2"/>' + RUEDA(67) + RUEDA(316);
  let ver = null; // kilómetros por los que va el dibujo
  PZ.coche = e => {
    const km = S.car.km, L = S.car.items.map(it => ({ it, n: carNext(it) })).filter(x => x.n.dueKm != null).sort((a, b) => a.n.dueKm - b.n.dueKm), mo = innerWidth < 700, WW = mo ? 460 : 900, H = 330, cx = mo ? 12 : 90, es = mo ? .66 : 1, PX = mo ? .055 : .1, up = carUpcoming()[0], it0 = up && S.car.items.find(i => i.name === up.name);
    if (ver == null || V.quieto || km == null) ver = km || 0;
    if (Math.abs((km || 0) - ver) > 3000) ver = km - 3000 * Math.sign(km - ver);
    const mon = (c, y, a, q) => { let d = 'M0 260'; for (let x = 0; x < WW * 2; x += WW / 6) d += 'Q' + (x + WW / 12) + ' ' + (y - a * (1 + Math.sin(x / WW * 12.566 + q) * .5)) + ' ' + (x + WW / 6) + ' ' + y; return '<path d="' + d + 'V260Z" style="fill:' + c + '"/>'; };
    const ult = S.car.kmLog.length ? S.car.kmLog[S.car.kmLog.length - 1].date : null;
    e.className = 'v-coc';
    e.innerHTML = '<div class="car3"><svg class="ru" viewBox="0 0 ' + WW + ' ' + H + '" role="img" aria-label="Su coche en la carretera, con los próximos cambios"><defs><linearGradient id="cie" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:var(--din-a)"/><stop offset=".6" style="stop-color:color-mix(in srgb,var(--age) 60%,var(--din-a))"/><stop offset="1" style="stop-color:color-mix(in srgb,var(--coc) 75%,#fff)"/></linearGradient></defs><rect width="' + WW + '" height="' + H + '" fill="url(#cie)"/><circle cx="' + WW * .6 + '" cy="168" r="36" fill="#ffe3b0"/><circle cx="' + WW * .6 + '" cy="168" r="58" fill="#ffe3b0" opacity=".25"/><g class="m1">' + mon('color-mix(in srgb,var(--age-a) 80%,var(--din-m))', 200, 50, 0) + '</g><g class="m2">' + mon('color-mix(in srgb,var(--din-a) 85%,#000)', 234, 36, 2) + '</g><rect y="252" width="' + WW + '" height="78" fill="#1d222d"/><rect y="252" width="' + WW + '" height="3" fill="#ffffff40"/><g class="ry"></g><g class="se"></g><g class="ibz" transform="translate(' + cx + ' ' + (148 + 150 * (1 - es)) + ') scale(' + es + ')">' + COCHE_SVG + '</g></svg></div>' +
      '<form class="v-kmf"><label for="kmHoy">Kilómetros de hoy</label><input class="input" id="kmHoy" inputmode="numeric" autocomplete="off" value="' + (km == null ? '' : num(km)) + '" placeholder="Ej.: 95.000"><button class="btn">Actualizar</button></form>' + (ult && km != null ? '<p class="note v-cen">Última vez: ' + fmtShortY(ult) + '</p>' : '') +
      (up ? '<div class="vk v-sig" style="' + W('coc') + '"><div><small>Lo siguiente</small><b>' + esc(up.name) + ', ' + up.txt + '</b></div>' + (it0 ? '<button type="button" class="btn small" data-act="carDone" data-id="' + it0.id + '">Hecho</button>' : '') + '</div>' : '');
    const s = $('.ru', e), X = v => cx + 400 * es + 46 + (v - ver) * PX, corto = t => t.length > 15 ? t.slice(0, 14).trim() + '…' : t, cu = d => d ? parseYmd(d).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }).replace('.', '') : 'sin fecha';
    const dib = () => {
      const px = ver * .45, m1 = px * .12 % WW, m2 = px * .3 % WW;
      $('.m1', s).setAttribute('transform', 'translate(' + -m1 + ')'); $('.m2', s).setAttribute('transform', 'translate(' + -m2 + ')');
      let l = ''; for (let x = -(px % 90); x < WW; x += 90) l += '<rect x="' + x.toFixed(1) + '" y="310" width="46" height="5" rx="2.5" fill="#fff" opacity=".65"/>'; $('.ry', s).innerHTML = l;
      $$('.rued', s).forEach(g => { g.style.transform = 'rotate(' + px * 1.85 / es % 360 + 'deg)'; });
      if (km == null) return; let ant = -999, alt = 0;
      $('.se', s).innerHTML = L.map(h => {
        let x = X(h.n.dueKm); const f = h.n.dueKm - ver;
        if (f < 0) x = cx + 400 * es + 46; if (x > WW - 84 && ant < 0) x = WW - 84; if (x > WW + 60) return '';
        alt = x - ant < 170 ? alt + 1 : 0; if (alt > 1) return ''; ant = x; const a = alt ? 88 : 6;
        return '<path d="M' + x.toFixed(1) + ' 256V' + (a + 60) + '" stroke="#e6ebf2" stroke-width="5"/><rect x="' + (x - 77) + '" y="' + a + '" width="154" height="78" rx="16" style="fill:' + (f < 0 ? '#FF8A73' : f < 1500 ? '#FFC163' : '#8FDB97') + '"/><g style="text-anchor:middle"><text x="' + x + '" y="' + (a + 25) + '" style="font-size:18px;font-weight:600;fill:#0b1020">' + esc(corto(h.it.name)) + '</text><text x="' + x + '" y="' + (a + 46) + '" style="font-size:16px;fill:#0b1020">' + num(h.n.dueKm) + ' km</text><text x="' + x + '" y="' + (a + 66) + '" style="font-size:16px;fill:#0b1020">' + (f < 0 ? 'ya toca' : cu(h.n.date)) + '</text></g>';
      }).reverse().join('');
    };
    $('form', e).onsubmit = async ev => { ev.preventDefault(); const v = parseInt($('#kmHoy').value.replace(/\D/g, ''), 10); if (!v) return toast('Escriba los kilómetros'); if (v === km) return toast('Sin cambios'); if (!await guardaKm(v)) render(); };
    $('#kmHoy', e).onfocus = ev => ev.target.select();
    dib();
    if (ver !== km && km != null) (function va() { if (!s.isConnected) return; ver = Math.abs(km - ver) < 1 ? km : ver + (km - ver) * .04; dib(); if (ver !== km) requestAnimationFrame(va); })();
  };
})();
