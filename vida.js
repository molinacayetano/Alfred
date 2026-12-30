'use strict';
/* =========================================================
   Alfred — Hábitos, descanso, año y objetivos (27-12-2026)
   S.sueno[día] = { min, de, a, f:[[fase, inicio, minutos]], o:'reloj' } · el día es el de levantarse
   S.animo[día] = { e, a, n } · energía y ánimo de 0 a 100, y una frase
   S.objetivos = [{ id, ano, n, t:'mano'|'ahorro'|'habito'|'hucha', ref, meta, hecho, u }]
   ========================================================= */
(function () {
  const { $, $$, W, rueda, llena, lim, eu0 } = V;
  const hm = m => Math.floor(m / 60) + ' h ' + String(Math.round(m) % 60).padStart(2, '0'), aMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }, aHora = m => { m = (Math.round(m) + 1440) % 1440; return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
  const sueno = d => (S.sueno || {})[d], animo = d => (S.animo || {})[d];

  /* ---------- Racha que perdona un día cada siete ---------- */
  function recorre(h) {
    let d = today(), n = 0, ultimo = null; const libres = [], pend = [];
    if (!hDone(h, d)) d = addDays(d, -1);
    for (let i = 0; i < 1500; i++, d = addDays(d, -1)) {
      if (!habitActive(h, d)) continue;
      if (hDone(h, d)) { n++; libres.push(...pend.splice(0)); continue; }
      if (!n && pend.length || ultimo && diffDays(d, ultimo) < 7) break;
      if (d < h.createdAt) break;
      ultimo = d; pend.push(d);
    }
    return { n, libres };
  }
  streak = h => recorre(h).n;
  V.libre = (h, d) => recorre(h).libres.includes(d);

  /* ---------- Barra de «Hábitos y agenda» ---------- */
  const SUB = [['dia', 'Día'], ['semana', 'Semana'], ['habitos', 'Hábitos'], ['descanso', 'Sueño'], ['anio', 'Año']];
  const sub = v => '<nav class="v-seg v-pes v-sub" aria-label="Hábitos y agenda">' + SUB.map(([k, n]) => '<a href="#' + k + '" class="' + (k === v ? 'on' : '') + '"' + (k === v ? ' aria-current="page"' : '') + '>' + n + '</a>').join('') + '</nav>';
  const cab = (d, t) => '<header class="page-head"><div class="date">' + d + '</div><h1>' + t + '</h1></header>';
  const dia = VIEWS.dia;
  VIEWS.dia = () => {
    const d = diaSel || today(), l = S.tasks.filter(x => x.date === d).sort((a, b) => (a.done - b.done) || taskSort(a, b));
    let h = dia().replace('</header>', '</header>' + sub('dia')).replace(/<a class="btn ghost wide-btn"[^>]*>[^<]*<\/a>/g, '');
    if (l.length) h = h.replace(l.slice().sort(taskSort).map(taskRow).join(''), tareasCard(l, d, d === today() ? 'para hoy' : 'ese día'));
    else if (!S.fechas.some(f => f.md === d.slice(5))) h = h.replace(/<section class="card"><h3>Agenda [\s\S]*?<\/section>/, '<p class="v-cen v-nada">Agenda libre. <button class="link" data-act="plusOpen">Apuntar algo</button></p>');
    return h;
  };
  const hab = VIEWS.habitos; VIEWS.habitos = () => hab().replace('</header>', '</header>' + sub('habitos')).replace(/(<div class="grid">)([\s\S]*)<\/div>$/, '$1$2' + notadoCard() + '</div>');
  const age = VIEWS.agenda; VIEWS.agenda = () => age().replace('</header>', '</header>' + sub('semana'));
  ACTIONS.habPick = el => { const d = el.dataset.date; irDia(d); };
  function irDia(d) { location.hash = 'dia'; setTimeout(() => { diaSel = d; render(); }, 30); }
  const base = render; render = function () { base(); if (/^(semana|descanso|anio)$/.test(currentView())) $$('[data-view="dia"]').forEach(a => a.classList.add('active')); V.pastillas(); };

  /* ---------- Descanso ---------- */
  let noche = null; // día que se mira
  VIEWS.descanso = () => '<div class="hoy v-des2">' + cab('Descanso', 'Sueño y ánimo') + sub('descanso') + '<div data-pz="noche"></div><div data-pz="cierre"></div>' + notadoCard() + '</div>';
  const FA = { d: ['Despierto', 'var(--coc-l)'], r: ['REM', 'var(--din-l)'], l: ['Ligero', 'var(--sue-l)'], p: ['Profundo', 'var(--age-l)'] };
  PZ.noche = e => {
    const t = today(), ds = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6)), hay = ds.filter(sueno);
    if (!noche || !ds.includes(noche)) noche = sueno(t) ? t : hay[hay.length - 1] || t;
    const s = sueno(noche), med = hay.length ? sum(hay, d => sueno(d).min) / hay.length : 0;
    e.className = 'vk v-noc'; e.setAttribute('style', W('sue'));
    e.innerHTML = '<div class="v-fe"><span>' + (noche === t ? 'Anoche' : 'Noche del ' + fmtShort(noche)) + '</span>' + (s && s.o === 'reloj' ? '<small>Traído del reloj</small>' : '') + '</div>' + (s ? '<div class="v-gr n"></div><small>De ' + s.de + ' a ' + s.a + (hay.length > 1 ? '. Su media, ' + hm(med) : '') + '</small>' : '<p>Sin apuntar todavía. Dígame cuándo durmió, o tráigalo de su reloj.</p>') + (s && s.f && s.f.length ? '<svg class="nit" viewBox="0 0 400 128"></svg><p class="ho"></p>' : '') +
      (hay.length ? '<div class="v-bn">' + ds.map((d, i) => '<button type="button" data-d="' + d + '" class="' + (d === noche ? 'on' : '') + '" aria-label="' + fmtLong(d) + (sueno(d) ? ', ' + hm(sueno(d).min) : ', sin apuntar') + '"><i class="v-pul" style="height:' + (sueno(d) ? lim(sueno(d).min / 600 * 100, 8, 100) : 3) + '%;--d:' + i * .18 + 's"></i><small>' + DOW[monIdx(d)] + '</small></button>').join('') + '</div>' : '') +
      '<div class="btn-row v-cbt"><button type="button" class="btn small" data-act="relojPegar">Traer del reloj</button><button type="button" class="btn small ghost" data-act="relojAyuda">Cómo se hace</button></div>';
    if (s) rueda($('.n', e), hm(s.min), 'sueno');
    if (s && s.f && s.f.length) {
      const T = Math.max(...s.f.map(x => x[1] + x[2])) || 1, fila = ['d', 'r', 'l', 'p'];
      $('.nit', e).innerHTML = s.f.map((x, i) => '<rect data-f="' + x[0] + '" x="' + (x[1] / T * 400).toFixed(1) + '" y="' + (4 + fila.indexOf(x[0]) * 31) + '" width="' + Math.max(3, x[2] / T * 400 - 1.5).toFixed(1) + '" height="24" rx="7" style="fill:' + FA[x[0]][1] + ';animation-delay:' + i * .05 + 's"/>').join('');
      const di = f => { const m = sum(s.f.filter(x => x[0] === f), x => x[2]); $('.ho', e).textContent = f ? FA[f][0] + ': ' + (m < 60 ? Math.round(m) + ' min' : hm(m)) : 'Toque una fase para ver cuánto duró.'; $$('rect', e).forEach(r => r.setAttribute('opacity', !f || r.dataset.f === f ? 1 : .3)); }; di('');
      $('.nit', e).onclick = ev => { const r = ev.target.closest('rect'); di(r ? r.dataset.f : ''); };
    }
    e.addEventListener('click', ev => { const b = ev.target.closest('[data-d]'); if (b) { noche = b.dataset.d; render(); } });
  };
  let cerrado = '', anima = false;
  window.addEventListener('hashchange', () => { cerrado = ''; });
  PZ.cierre = e => {
    let tocado = false;
    const d = noche || today(), s = sueno(d), an = animo(d) || {}, ult = Object.keys(S.sueno || {}).sort().pop(), ref = s || (ult && sueno(ult)) || { de: '23:30', a: '7:30' };
    let a = aMin(ref.de) / 60, w = aMin(ref.a) / 60; const v = { e: an.e, a: an.a };
    e.className = 'card v-cie'; e.innerHTML = '<h3>' + (d === today() ? 'Cierre del día' : 'Corregir el ' + fmtShort(d)) + '</h3><p class="note v-cen">Arrastre la luna y el sol hasta sus horas.</p><svg viewBox="0 0 240 240" class="v-rel"></svg>' +
      '<div class="v-got">' + [['e', 'Energía'], ['a', 'Ánimo']].map(g => '<div data-g="' + g[0] + '"><button type="button" class="v-gota" aria-label="' + g[1] + ': toque a la altura que quiera"><i class="v-liq"></i><i class="v-liq"></i><b></b></button><p class="g-n">' + g[1] + '</p><p class="note g-p"></p><div class="g-pm"><button type="button" data-p="-10" aria-label="Menos ' + g[1].toLowerCase() + '">−</button><button type="button" data-p="10" aria-label="Más ' + g[1].toLowerCase() + '">+</button></div></div>').join('') + '</div><p class="note v-cen">Toque dentro de la esfera, o use − y +.</p><input class="input fr" maxlength="200" placeholder="Una frase para recordar hoy (opcional)" aria-label="Una frase para recordar hoy" value="' + esc(an.n || '') + '"><div class="v-cbt btn-row"><button type="button" class="btn s2">Guardar el día</button></div>';
    const rel = $('.v-rel', e), pt = (h, R) => { const g = h / 24 * 6.2832 - 1.5708; return [120 + Math.cos(g) * R, 120 + Math.sin(g) * R]; }, dur = () => ((w - a + 24) % 24) * 60;
    const bola = (k, h, c, i, n) => { const p = pt(h, 92); return '<g data-h="' + k + '" tabindex="0" role="slider" aria-label="' + n + '" aria-valuemin="0" aria-valuemax="24" aria-valuenow="' + h + '" aria-valuetext="' + aHora(h * 60) + '"><circle cx="' + p[0] + '" cy="' + p[1] + '" r="26" fill="transparent"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="19" style="fill:' + c + '" stroke="#fff" stroke-width="2"/><g transform="translate(' + (p[0] - 11) + ' ' + (p[1] - 11) + ') scale(.92)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + ICONS[i] + '"/></g></g>'; };
    const dib = () => { const p = pt(a, 92), q = pt(w, 92); rel.innerHTML = '<circle cx="120" cy="120" r="92" fill="none" stroke="var(--card2)" stroke-width="26"/><path d="M' + p + 'A92 92 0 ' + (dur() > 720 ? 1 : 0) + ' 1 ' + q + '" fill="none" stroke="var(--sue)" stroke-width="26" stroke-linecap="round"/>' + bola('d', a, 'var(--age-a)', 'moon', 'Hora de dormir') + bola('w', w, 'var(--coc)', 'sol', 'Hora de levantarse') + '<text x="120" y="118" text-anchor="middle" style="font-size:30px;font-weight:600;fill:var(--text)">' + hm(dur()) + '</text><text x="120" y="143" text-anchor="middle">' + aHora(a * 60) + ' a ' + aHora(w * 60) + '</text>'; };
    let ag = null; rel.onpointerdown = ev => { const g = ev.target.closest('[data-h]'); if (g) { ag = g.dataset.h; rel.setPointerCapture(ev.pointerId); } };
    const mueve = (k, h) => { tocado = true; h = (h + 24) % 24; if (k === 'd') a = h; else w = h; dib(); };
    rel.onpointermove = ev => { if (!ag) return; const q = rel.getBoundingClientRect(); mueve(ag, Math.round(((Math.atan2(ev.clientY - q.top - q.height / 2, ev.clientX - q.left - q.width / 2) + 7.854) % 6.2832) / 6.2832 * 288) / 12); }; rel.onpointerup = rel.onpointercancel = () => { ag = null; };
    rel.onkeydown = ev => { const g = ev.target.closest('[data-h]'), k = /Up|Right/.test(ev.key) ? 1 : /Down|Left/.test(ev.key) ? -1 : 0; if (g && k) { ev.preventDefault(); const x = g.dataset.h; mueve(x, (x === 'd' ? a : w) + k / 12); $('[data-h="' + x + '"]', rel).focus(); } }; dib();
    const pal = x => x < 20 ? 'Por los suelos' : x < 40 ? 'Flojo' : x < 60 ? 'Normal' : x < 80 ? 'Bien' : 'A tope';
    $$('[data-g]', e).forEach(g => {
      const k = g.dataset.g, bola = $('.v-gota', g);
      const p = () => { const x = v[k]; g.style.setProperty('--c', x == null ? 'var(--card2)' : x < 35 ? 'var(--danger)' : x < 65 ? 'var(--warn)' : 'var(--ok)'); $$('.v-liq', g).forEach(l => { l.style.top = 100 - (x == null ? 40 : x) + '%'; }); $('b', g).textContent = x == null ? '—' : x + ' %'; $('.g-p', g).textContent = x == null ? 'Sin poner' : pal(x); };
      bola.onclick = ev => { const q = bola.getBoundingClientRect(); v[k] = ev.detail ? lim(Math.round((1 - (ev.clientY - q.top) / q.height) * 10) * 10, 0, 100) : lim((v[k] == null ? 40 : v[k]) + 10, 0, 100); p(); };
      $$('[data-p]', g).forEach(b => { b.onclick = () => { v[k] = lim((v[k] == null ? 50 : v[k]) + Number(b.dataset.p), 0, 100); p(); }; }); p();
    });
    const noche_ = () => { e.classList.add('ya'); $('h3', e).textContent = d === today() ? 'Descanse, señor.' : 'Día guardado'; $('.s2', e).textContent = 'Corregir'; $('.fr', e).disabled = true; };
    if (cerrado === d) { if (!anima) e.classList.add('quieta'); noche_(); if (anima) { e.classList.remove('ya'); e.getBoundingClientRect(); e.classList.add('ya'); anima = false; } }
    $('.s2', e).onclick = ev => {
      if (cerrado === d) { cerrado = ''; return render(); }
      const n = $('.fr', e).value.trim(), m = Math.round(dur()), sueña = tocado && m >= 30;
      if (v.e == null && v.a == null && !n && !sueña) return toast('Mueva la luna, el sol o las esferas primero.');
      noche = d; cerrado = d; anima = true;
      if (sueña) S.sueno = Object.assign({}, S.sueno, { [d]: { min: m, de: aHora(a * 60), a: aHora(w * 60) } });
      if (v.e != null || v.a != null || n) { const x = {}; if (v.e != null) x.e = v.e; if (v.a != null) x.a = v.a; if (n) x.n = n; S.animo = Object.assign({}, S.animo, { [d]: x }); }
      save(); V.chispasEn(ev.target); render(); toast(sueña ? 'Día guardado, con ' + hm(m) + ' de sueño' : 'Día guardado');
    };
  };

  /* ---------- Traer el sueño del reloj: texto con una línea por tramo «inicio;fin;fase» ---------- */
  const MESES = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
  function leeFecha(s) {
    let m = s.match(/(\d{4})-(\d\d)-(\d\d)/); if (m) return m[0];
    m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (m) return (m[3].length === 2 ? '20' : '') + m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    m = plain(s).match(/(\d{1,2}) (?:de )?([a-z]{3})[a-z]*\.? (?:de )?(\d{4})/); const i = m ? MESES.indexOf(m[2]) : -1; return i < 0 ? null : m[3] + '-' + String(i + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0');
  }
  function leeHora(s) { const m = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(a|p)?/i); if (!m) return null; let h = +m[1]; const ap = (s.match(/\d\s*([ap])\.?\s?m/i) || [])[1]; if (ap && /p/i.test(ap) && h < 12) h += 12; if (ap && /a/i.test(ap) && h === 12) h = 0; return h > 23 || +m[2] > 59 ? null : h * 60 + +m[2]; }
  function leeSueno(txt) {
    const L = [], porDia = {};
    String(txt || '').split(/[\n|]+/).forEach(l => {
      const p = l.split(';').map(x => x.trim()); if (p.length < 2) return; const a = leeHora(p[0]), b = leeHora(p[1]); if (a == null || b == null) return;
      const q = plain(p[2] || ''), f = /despiert|awake/.test(q) ? 'd' : /rem/.test(q) ? 'r' : /profund|deep/.test(q) ? 'p' : /cama|bed/.test(q) ? 'c' : /liger|core|light|basic|principal|esencial/.test(q) ? 'l' : 's';
      L.push({ ini: a, min: (b - a + 1440) % 1440, f, dia: leeFecha(p[1]) || (a > 1080 || b < 1080 ? today() : today()), d0: leeFecha(p[0]) });
    });
    // Un tramo que acaba después de las 18:00 pertenece a la noche del día siguiente
    L.forEach(x => { const fin = (x.ini + x.min) % 1440, d = fin >= 1080 ? addDays(x.dia, 1) : x.dia; (porDia[d] = porDia[d] || []).push(Object.assign(x, { k: (x.ini - 1080 + 1440) % 1440 })); });
    const out = {};
    Object.keys(porDia).forEach(d => {
      let l = porDia[d].sort((a, b) => a.k - b.k); const dorm = l.filter(x => x.f !== 'c' && x.f !== 'd'); if (dorm.length) l = l.filter(x => x.f !== 'c'); else l.forEach(x => { if (x.f === 'c') x.f = 's'; });
      const v = new Set(); l = l.filter(x => { const c = x.k + '-' + x.min + x.f; return v.has(c) ? false : v.add(c); });
      const min = sum(l.filter(x => x.f !== 'd'), x => x.min); if (min < 30 || min > 1080) return;
      const k0 = l[0].k, fin = Math.max(...l.map(x => x.k + x.min)), fas = l.some(x => 'rpl'.includes(x.f));
      out[d] = Object.assign({ min, de: aHora(k0 + 1080), a: aHora(fin + 1080), o: 'reloj' }, fas ? { f: l.filter(x => x.f !== 's').map(x => [x.f, x.k - k0, x.min]) } : {});
    });
    return out;
  }
  V.leeSueno = leeSueno;
  function traeSueno(txt) {
    const o = leeSueno(txt), ds = Object.keys(o).filter(d => d <= today()).sort(); if (!ds.length) return false;
    const S0 = Object.assign({}, S.sueno); ds.forEach(d => { S0[d] = o[d]; }); S.sueno = S0; noche = ds[ds.length - 1]; save(); render(); toast(ds.length > 1 ? ds.length + ' noches traídas del reloj' : 'Sueño traído: ' + hm(o[ds[0]].min)); return true;
  }
  ACTIONS.relojPegar = async () => {
    let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { /* sin permiso: se pega a mano */ }
    if (traeSueno(t)) return; t = await escribe('Pegue aquí el sueño\nUse antes el atajo «Sueño para Alfred» del iPhone. Luego mantenga pulsado este hueco y elija Pegar.', '', { si: 'Traer' });
    if (t && !traeSueno(t)) dice('No encuentro horas de sueño en ese texto\nEjecute primero el atajo del iPhone y vuelva a probar.');
  };
  ACTIONS.relojAyuda = () => openPop('Traer el sueño del reloj', '<p class="note">Zepp lo pasa a la app Salud del iPhone. Un atajo lo copia y Alfred lo lee. Se prepara una vez.</p><ol class="v-ol"><li>En Zepp: Perfil, Añadir cuentas, Salud de Apple. Active el sueño.</li><li>Abra la app Atajos y pulse + para crear uno. Póngale el nombre «Sueño para Alfred».</li><li>Añada «Buscar muestras de salud». Elija Sueño, y que la fecha de inicio esté en el último día.</li><li>Añada «Repetir con cada». Dentro, añada «Texto» y escriba: fecha de inicio; fecha de fin; valor. Los tres se eligen de la lista, separados por punto y coma.</li><li>Fuera de la repetición, añada «Combinar texto» por líneas nuevas, y luego «Copiar en el portapapeles».</li><li>Cada mañana: ejecute el atajo, vuelva aquí y pulse «Traer del reloj».</li></ol>');

  /* ---------- Lo que Alfred ha notado ---------- */
  let parSel = 0;
  function pares() {
    const t = today(), ds = Array.from({ length: 120 }, (_, i) => addDays(t, i - 120)), gas = {}; Object.values(fin().months).forEach(m => (m.spends || []).forEach(s => { if (s.date) gas[s.date] = r2((gas[s.date] || 0) + s.amount); }));
    const g0 = Object.keys(gas).sort()[0], hDesde = Object.keys(S.habitLog || {}).sort()[0];
    const X = { sue: ['Horas de sueño', d => sueno(d) ? sueno(d).min / 60 : null, 'más sueño', v => num(Math.round(v * 10) / 10) + ' h'], hab: ['Hábitos cumplidos', d => hDesde && d >= hDesde && S.habits.some(h => habitActive(h, d)) ? dayHabitPct(d) : null, 'más hábitos cumplidos', v => Math.round(v) + ' %'], ene: ['Energía', d => animo(d) && animo(d).e != null ? animo(d).e : null, 'más energía', v => Math.round(v) + ' %'], ani: ['Ánimo', d => animo(d) && animo(d).a != null ? animo(d).a : null, 'mejor ánimo', v => Math.round(v) + ' %'], gas: ['Gasto del día', d => g0 && d >= g0 ? gas[d] || 0 : null, 'más gasto', v => money(v)] };
    return [['sue', 'ene'], ['sue', 'ani'], ['hab', 'ani'], ['hab', 'ene'], ['sue', 'hab'], ['hab', 'gas'], ['sue', 'gas'], ['ani', 'gas']].map(([a, b]) => {
      const p = ds.map(d => [X[a][1](d), X[b][1](d)]).filter(q => q[0] != null && q[1] != null), n = p.length; if (n < 21) return { a: X[a], b: X[b], n };
      const mx = sum(p, q => q[0]) / n, my = sum(p, q => q[1]) / n; let sx = 0, sy = 0, c = 0; p.forEach(q => { sx += (q[0] - mx) ** 2; sy += (q[1] - my) ** 2; c += (q[0] - mx) * (q[1] - my); }); if (!sx || !sy) return { a: X[a], b: X[b], n: 0 };
      const o = p.slice().sort((u, w) => u[0] - w[0]), k = Math.floor(n / 2), baja = sum(o.slice(0, k), q => q[1]) / k, alta = sum(o.slice(n - k), q => q[1]) / k; return { a: X[a], b: X[b], n, p, r: c / Math.sqrt(sx * sy), m: c / sx, mx, my, alta, baja };
    });
  }
  function notadoCard() { return '<section class="card v-sec wide" style="--c:var(--hab-l)"><h3>Lo que Alfred ha notado</h3><div data-pz="notado"></div></section>'; }
  PZ.notado = e => {
    const P = pares(), l = P.filter(x => x.p).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, 3);
    if (!l.length) { const m = Math.max(0, ...P.map(x => x.n)); e.innerHTML = '<p class="v-cen">Aún no tengo bastantes días para comparar. Necesito 21 y llevo ' + m + '.</p><div class="v-pro x"><i style="width:' + m / 21 * 100 + '%"></i></div>'; return; }
    e.innerHTML = '<div class="s"></div><svg class="v-nu" viewBox="0 0 560 250"></svg><p class="v-cen f"></p><p class="note v-cen">Que vayan juntas no quiere decir que una cause la otra.</p>'; const s = $('.v-nu', e);
    const ve = i => {
      parSel = i; const o = l[i], x0 = Math.min(...o.p.map(q => q[0])), x1 = Math.max(...o.p.map(q => q[0])), y0 = Math.min(...o.p.map(q => q[1])), y1 = Math.max(...o.p.map(q => q[1])), X = v => 60 + (v - x0) / ((x1 - x0) || 1) * 470, Y = v => 200 - lim((v - y0) / ((y1 - y0) || 1), 0, 1) * 175;
      s.innerHTML = '<path d="M40 10V210H550" fill="none" stroke="var(--line)" stroke-width="2"/>' + o.p.map(q => '<circle cx="' + X(q[0]).toFixed(1) + '" cy="' + Y(q[1]).toFixed(1) + '" r="7" fill="var(--hab)" opacity=".75"/>').join('') + '<path d="M60 ' + Y(o.my + (x0 - o.mx) * o.m) + 'L530 ' + Y(o.my + (x1 - o.mx) * o.m) + '" stroke="var(--text)" stroke-width="3" stroke-dasharray="7 7"/><text x="550" y="236" text-anchor="end">' + o.a[0] + '</text><text x="50" y="22">' + o.b[0] + '</text>';
      $('.f', e).textContent = Math.abs(o.r) < .25 ? 'No veo relación clara entre ' + o.a[0].toLowerCase() + ' y ' + o.b[0].toLowerCase() + '.' : 'Los días con ' + o.a[2] + ', ' + o.b[0].toLowerCase() + ' de ' + o.b[3](o.alta) + '. El resto, ' + o.b[3](o.baja) + '. Son ' + o.n + ' días.';
    };
    if (l.length > 1) V.seg($('.s', e), l.map(o => o.a[0].split(' ')[0].replace('Horas', 'Sueño') + ' y ' + o.b[0].split(' ')[0].toLowerCase()), ve, Math.min(parSel, l.length - 1)); ve(Math.min(parSel, l.length - 1));
  };

  /* ---------- El año y dentro cada mes ---------- */
  let ano = Number(today().slice(0, 4)), filtro = '', mes = -1, diaA = 0;
  const ML = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  VIEWS.anio = () => '<div class="hoy v-anc">' + cab('Su año', 'El año de un vistazo') + sub('anio') + '<div data-pz="objetivos"></div><section class="card v-sec" style="--c:var(--hab-l)"><h3>Hábitos del año</h3><div data-pz="anual"></div></section></div>';
  PZ.anual = e => {
    const t = today(), f = (m, d) => ano + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'), nd = m => new Date(ano, m + 1, 0).getDate(), pr = m => (new Date(ano, m, 1).getDay() + 6) % 7;
    const de = d => S.habits.filter(h => (!filtro || h.id === filtro) && habitActive(h, d) && (d >= h.createdAt || hDone(h, d))), val = d => { if (d > t) return null; const l = de(d); return l.length ? l.filter(h => hDone(h, d)).length / l.length : null; };
    const med = m => { let s = 0, n = 0; for (let i = 1; i <= nd(m); i++) { const v = val(f(m, i)); if (v != null) { s += v; n++; } } return n ? Math.round(s / n * 100) : null; };
    if (filtro && !habitById(filtro)) filtro = '';
    e.innerHTML = '<div class="v-fil h"></div><div class="day-nav v-an0"><button type="button" class="icon-btn" data-y="-1" aria-label="Año anterior">‹</button><b></b><button type="button" class="icon-btn" data-y="1" aria-label="Año siguiente">›</button></div><div class="v"></div><p class="v-cen r"></p>'; const v = $('.v', e), r = $('.r', e);
    const dib = an => {
      $('.v-an0 b', e).textContent = ano; $('[data-y="1"]', e).disabled = ano >= +t.slice(0, 4);
      $('.h', e).innerHTML = [['', 'Todos']].concat(S.habits.map(h => [h.id, h.name])).map(x => '<button type="button" data-h="' + x[0] + '" class="chip' + (x[0] === filtro ? ' on' : '') + '">' + esc(x[1]) + '</button>').join('');
      if (mes < 0) { v.innerHTML = '<div class="v-anio">' + ML.map((n, i) => { const m = med(i); return '<button type="button" data-m="' + i + '" aria-label="' + n + (m == null ? ', sin datos' : ', ' + m + ' %') + '"><small><span>' + n.slice(0, 3) + '</span><b>' + (m == null ? '—' : m + ' %') + '</b></small><span class="v-mini">' + '<s></s>'.repeat(pr(i)) + Array.from({ length: nd(i) }, (_, k) => { const x = val(f(i, k + 1)); return '<i style="opacity:' + (x == null ? .07 : .16 + x * .84) + '"></i>'; }).join('') + '</span></button>'; }).join('') + '</div>'; r.textContent = 'Toque un mes para entrar.'; return; }
      const m = med(mes); v.innerHTML = '<div class="v-mesd"><div class="v-fe"><button type="button" class="icon-btn" data-p="-1" aria-label="Mes anterior">‹</button><button type="button" class="btn small ghost" data-p="0">' + ML[mes] + (m == null ? '' : ', ' + m + ' %') + '</button><button type="button" class="icon-btn" data-p="1" aria-label="Mes siguiente">›</button></div><div class="v-mesg">' + DOW.map(x => '<small>' + x + '</small>').join('') + '<span></span>'.repeat(pr(mes)) + Array.from({ length: nd(mes) }, (_, k) => { const x = val(f(mes, k + 1)); return '<button type="button" data-d="' + (k + 1) + '" class="' + (diaA === k + 1 ? 'on' : '') + '" style="' + (an && !V.quieto ? 'animation-delay:' + k * 12 + 'ms' : 'animation:none') + '"><i style="height:' + (x || 0) * 100 + '%"></i><span>' + (k + 1) + '</span></button>'; }).join('') + '</div></div>';
      if (!diaA) r.textContent = 'Toque un día. El nombre del mes vuelve al año.'; else { const d = f(mes, diaA), l = de(d).filter(h => hDone(h, d)); r.innerHTML = d > t ? 'Ese día aún no ha llegado.' : esc(fmtLong(d)) + ': ' + (l.length ? esc(l.map(h => h.name.toLowerCase()).join(', ')) : 'ningún hábito') + '. <button type="button" class="link" data-ir="' + d + '">Abrir ese día</button>'; }
    };
    e.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return; const q = b.dataset;
      if (q.ir) return irDia(q.ir); if (q.h != null) { filtro = q.h; return dib(); } if (q.y) { ano = Math.min(+t.slice(0, 4), ano + +q.y); mes = -1; diaA = 0; return dib(); }
      if (q.m) { const o = b.getBoundingClientRect(), w = v.getBoundingClientRect(); mes = +q.m; diaA = 0; dib(1); if (!V.quieto) v.firstChild.animate([{ transformOrigin: (o.left - w.left + o.width / 2) + 'px ' + (o.top - w.top + o.height / 2) + 'px', transform: 'scale(.25)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.3,1.1,.4,1)' }); }
      else if (q.p) { mes = q.p === '0' ? -1 : lim(mes + +q.p, 0, 11); diaA = 0; dib(1); } else if (q.d) { diaA = +q.d; dib(); }
    }; dib();
  };

  /* ---------- Objetivos del año: gotas alrededor del centro ---------- */
  const anoObj = () => { const y = +today().slice(0, 4); return today().slice(5, 7) === '12' ? y + 1 : y; }, CO = ['din', 'hab', 'age', 'coc', 'aho', 'inv'];
  let verAno = null, gotaSel = null, giro = -1.57;
  function avance(o) {
    const y = String(o.ano);
    if (o.t === 'ahorro') return r2(sum(finKeys().filter(k => k.startsWith(y) && k <= today().slice(0, 7)), k => monthParts(k).save));
    if (o.t === 'hucha') { const p = fin().pots[o.ref]; return p ? p.balance : 0; }
    if (o.t === 'habito') { const h = habitById(o.ref); return h ? Object.keys(S.habitLog || {}).filter(d => d.startsWith(y) && hDone(h, d)).length : 0; }
    return Number(o.hecho) || 0;
  }
  const dinero = o => o.t === 'ahorro' || o.t === 'hucha', cant = (o, v) => dinero(o) ? eu0(v) : num(v) + (o.u ? ' ' + o.u : o.t === 'habito' ? ' ' + plural(v, 'día', 'días') : '');
  PZ.objetivos = e => {
    if (!verAno) verAno = anoObj(); const y = +today().slice(0, 4), L = (S.objetivos || []).filter(o => o.ano === verAno).slice(0, 6), n = L.length, P = L.map(o => lim(avance(o) / (o.meta || 1), 0, 1)), med = n ? P.reduce((a, b) => a + b, 0) / n : 0;
    e.className = 'v-obj'; e.innerHTML = '<div class="day-nav"><button type="button" class="icon-btn" data-y="-1"' + (verAno <= y ? ' disabled' : '') + ' aria-label="Año anterior">‹</button><h2>Objetivos de ' + verAno + '</h2><button type="button" class="icon-btn" data-y="1"' + (verAno > y ? ' disabled' : '') + ' aria-label="Año siguiente">›</button></div>' +
      (n ? '<div class="v-met"><svg viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="146" fill="none" stroke="color-mix(in srgb,var(--text) 18%,transparent)" stroke-width="2"/><circle class="v-aro pr" cx="200" cy="200" r="92" fill="none" stroke="var(--text)" stroke-width="7" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 200 200)"/></svg><div class="ce"><span class="a"></span><b class="b"></b><small class="c"></small></div>' + L.map((o, i) => '<button type="button" class="v-gota" data-i="' + i + '" style="--c:var(--' + CO[i] + ')" aria-label="' + esc(o.n) + ', ' + Math.round(P[i] * 100) + ' %"><i class="v-liq" style="top:' + (100 - P[i] * 100) + '%"></i><i class="v-liq" style="top:' + (100 - P[i] * 100) + '%"></i><b>' + esc(o.n) + '<small>' + Math.round(P[i] * 100) + ' %</small></b></button>').join('') + '</div><div class="v-cbt btn-row ac"></div>' : '<p class="v-cen">¿Qué quiere conseguir en ' + verAno + '? Yo llevo la cuenta de lo que ya apunta.</p>') +
      (n < 6 ? '<div class="v-cbt btn-row"><button type="button" class="btn small" data-act="objNuevo">+ Objetivo</button></div>' : '');
    $('.day-nav', e).onclick = ev => { const b = ev.target.closest('[data-y]'); if (b) { verAno += +b.dataset.y; gotaSel = null; render(); } }; if (!n) return;
    const c = $('.v-met', e), pos = () => $$('.v-gota', c).forEach((x, i) => { const a = giro + i * 6.2832 / n, w = c.clientWidth, z = x.offsetWidth / 2; x.style.transform = 'translate(' + (w * (.5 + Math.cos(a) * .378) - z) + 'px,' + (w * (.5 + Math.sin(a) * .378) - z) + 'px) scale(' + (L[i].id === gotaSel ? 1.12 : 1) + ')'; });
    const ce = () => { const i = L.findIndex(o => o.id === gotaSel), o = L[i]; $('.a', c).textContent = o ? o.n : 'De media'; $('.b', c).textContent = o ? cant(o, avance(o)) : Math.round(med * 100) + ' %'; $('.c', c).textContent = o ? 'de ' + cant(o, o.meta) : 'de sus objetivos'; llena($('.pr', c), o ? P[i] : med, 'obj'); $('.pr', c).style.stroke = o ? 'var(--' + CO[i] + ')' : ''; $$('.v-gota', c).forEach((x, k) => { x.style.opacity = !o || k === i ? 1 : .5; }); $('.ac', e).innerHTML = o ? (o.t === 'mano' ? '<button type="button" class="btn small" data-act="objSuma" data-id="' + o.id + '">Sumar</button>' : '') + '<button type="button" class="btn small ghost" data-act="objEdita" data-id="' + o.id + '">Editar</button><button type="button" class="btn small ghost" data-act="objBorra" data-id="' + o.id + '">Borrar</button>' : ''; };
    c.onclick = ev => { const x = ev.target.closest('.v-gota'); gotaSel = x && L[x.dataset.i].id !== gotaSel ? L[x.dataset.i].id : null; ce(); pos(); }; ce(); pos(); if (window.ResizeObserver) new ResizeObserver(pos).observe(c);
    if (!V.quieto) { let ve = true; new IntersectionObserver(x => { ve = x[0].isIntersecting; }).observe(c); (function gira() { if (!c.isConnected) return; if (ve && !gotaSel) { giro += .0018; pos(); } requestAnimationFrame(gira); })(); }
  };
  function formObj(o) {
    const ops = [['mano|', 'Lo sumo yo a mano'], ['ahorro|', 'Dinero que aparto en el año']].concat(Object.keys(fin().pots).map(p => ['hucha|' + p, 'Saldo de la hucha ' + p]), S.habits.map(h => ['habito|' + h.id, 'Días cumplidos de ' + h.name])), cur = o ? o.t + '|' + (o.ref || '') : 'mano|';
    openModal(o ? 'Editar objetivo' : 'Nuevo objetivo de ' + verAno, field('Nombre corto', inp('n', o ? o.n : '', 'required maxlength="14" placeholder="Ej.: Leer" autocomplete="off"')) + field('Cómo se cuenta', '<select class="input" name="t">' + ops.map(x => '<option value="' + esc(x[0]) + '"' + (x[0] === cur ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>') + '<div class="field-row">' + field('Meta', inp('meta', o ? num(o.meta) : '', 'required inputmode="decimal" placeholder="Ej.: 12"')) + field('De qué (opcional)', inp('u', o ? o.u || '' : '', 'placeholder="Ej.: libros" autocomplete="off"')) + '</div>', fd => {
      const meta = evalAmt(String(fd.get('meta'))), n = String(fd.get('n')).trim(); if (!n || !(meta > 0)) { toast('Ponga un nombre y una meta mayor que cero'); return false; } const [t, ref] = String(fd.get('t')).split('|');
      const x = o || { id: uid(), ano: verAno, hecho: 0 }; Object.assign(x, { n, meta, t, u: String(fd.get('u')).trim() }); if (ref) x.ref = ref; else delete x.ref; S.objetivos = (S.objetivos || []); if (!o) S.objetivos.push(x); save(); render(); toast('Objetivo guardado');
    }, 'Guardar');
  }
  const obj = el => (S.objetivos || []).find(o => o.id === el.dataset.id);
  Object.assign(ACTIONS, {
    objNuevo() { formObj(null); }, objEdita(el) { formObj(obj(el)); },
    objBorra(el) { const o = obj(el); if (!o) return; S.objetivos = S.objetivos.filter(x => x !== o); gotaSel = null; save(); render(); V.deshacer('Borrado: ' + o.n, () => S.objetivos.push(o)); },
    async objSuma(el) { const o = obj(el), v = await escribe('¿Cuánto suma a «' + o.n + '»?\nLleva ' + cant(o, avance(o)) + '. Para corregir, use un número con menos delante.', '', { numero: true, si: 'Sumar' }); if (v == null) return; const k = evalAmt(v.replace(/^\s*-/, '0-')); if (!Number.isFinite(k) || !k) return toast('Ponga un número'); o.hecho = Math.max(0, r2((Number(o.hecho) || 0) + k)); save(); render(); if (avance(o) >= o.meta) V.chispasEn($('.v-met') || document.body); toast('Lleva ' + cant(o, avance(o))); }
  });
})();
