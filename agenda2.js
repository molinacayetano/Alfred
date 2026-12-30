'use strict';
/* Alfred — Semana con horas, reparto de lo dictado y «Su mes» en historias (27-12-2026) */
(function () {
  const { $, $$, W, lim, eu0, temaDe } = V;

  /* ---------- La semana y dentro las horas ---------- */
  let lun = null, dSem = null, cogida = null, todas = false;
  VIEWS.semana = () => '<div class="hoy v-anc"><header class="page-head"><div class="date">Agenda</div><h1>Su semana</h1></header><nav></nav><div data-pz="semana"></div><div class="btn-row v-cbt"><button class="btn small" data-act="dictarAbre">Soltarlo todo de golpe</button><a class="btn small ghost" href="#agenda">Mes completo y fechas</a></div></div>';
  const sem = VIEWS.semana; VIEWS.semana = () => sem().replace('<nav></nav>', (VIEWS.anio().match(/<nav[\s\S]*?<\/nav>/) || [''])[0].replace('class="on" aria-current="page"', 'class=""').replace('href="#semana" class=""', 'href="#semana" class="on" aria-current="page"'));
  PZ.semana = e => {
    const t = today(); if (!lun) { lun = addDays(t, -monIdx(t)); dSem = t; } const DI = Array.from({ length: 7 }, (_, i) => addDays(lun, i)); if (!DI.includes(dSem)) dSem = DI[0];
    const de = d => S.tasks.filter(x => x.date === d && !x.done).sort(taskSort), sueltas = S.tasks.filter(x => !x.done && (!x.date || x.date < t)), hh = x => { const [h, m] = x.time.split(':').map(Number); return h + m / 60; }, hm = h => Math.floor(h) + ':' + String(Math.round(h % 1 * 60)).padStart(2, '0'), pon = (x, h) => { x.time = hm(h).padStart(5, '0'); };
    const cH = de(dSem).filter(x => x.time), sH = de(dSem).filter(x => !x.time), A = Math.min(8, ...cH.map(x => Math.floor(hh(x)))), Z = Math.max(23, ...cH.map(x => Math.ceil(hh(x)))), ALTO = 420, Y = h => 26 + (h - A) / (Z - A) * (ALTO - 52);
    const ficha = (x, cls) => { const q = temaDe(x); return '<button type="button" class="vk ' + cls + (cogida === x.id ? ' sel' : '') + '" data-id="' + x.id + '" style="' + W(q.c) + '">' + esc(x.text) + (x.date && x.date < t ? '<small>del ' + fmtShort(x.date) + '</small>' : '') + '</button>'; };
    let ho = ''; for (let h = A; h <= Z; h += 3) ho += '<small style="top:' + Y(h) + 'px">' + hm(h) + '</small><hr style="top:' + Y(h) + 'px">';
    e.className = 'v-semd'; const vis = todas ? sueltas : sueltas.slice(0, 8);
    e.innerHTML = '<div class="day-nav"><button type="button" class="icon-btn" data-w="-7" aria-label="Semana anterior">‹</button><b>' + fmtShort(DI[0]) + ' a ' + fmtShort(DI[6]) + '</b><button type="button" class="icon-btn" data-w="7" aria-label="Semana siguiente">›</button></div>' +
      (sueltas.length ? '<p class="note v-cen">Lleve cada nota a su día, o tóquela y toque el día.</p><div class="v-not">' + vis.map(x => ficha(x, 'nt')).join('') + (sueltas.length > 8 ? '<button type="button" class="btn small ghost" data-t="1">' + (todas ? 'Ver menos' : 'Ver las ' + sueltas.length) + '</button>' : '') + '</div>' : '') +
      '<div class="v-sm">' + DI.map((d, i) => { const l = de(d); return '<button type="button" data-d="' + d + '" class="' + (d === dSem ? 'on' : '') + (d === t ? ' hoyd' : '') + '" aria-label="' + fmtLong(d) + ', ' + l.length + ' cosas"><small>' + DOW[i] + '</small><b>' + Number(d.slice(8)) + '</b>' + l.slice(0, 4).map(x => '<i style="background:var(--' + temaDe(x).c + '-l)"></i>').join('') + '</button>'; }).join('') + '</div>' +
      '<p class="v-cen r" aria-live="polite">' + capital(fmtLong(dSem)) + (cH.length ? ': arrastre cada cosa a su hora.' : sH.length ? '.' : ': nada todavía.') + '</p>' + (sH.length ? '<p class="note v-cen">Sin hora. Toque una para ponerla en el horario.</p><div class="v-not">' + sH.map(x => ficha(x, 'sh')).join('') + '</div>' : '') +
      (cH.length ? '<div class="v-hor" style="height:' + ALTO + 'px">' + ho + cH.map((x, i) => { const n = cH.filter((o, k) => k < i && Math.abs(hh(o) - hh(x)) < 1.6).length % 2, par = cH.some((o, k) => k !== i && Math.abs(hh(o) - hh(x)) < 1.6); return '<div class="bl vk" tabindex="0" role="slider" aria-label="' + esc(x.text) + '" aria-valuemin="' + A + '" aria-valuemax="' + Z + '" aria-valuenow="' + hh(x) + '" aria-valuetext="' + x.time + '" data-id="' + x.id + '" style="' + W(temaDe(x).c) + ';top:' + (Y(hh(x)) - 22) + 'px' + (par ? n ? ';left:calc(50% + 30px)' : ';right:calc(50% - 26px)' : '') + '"><span>' + esc(x.text) + '</span><b>' + x.time + '</b></div>'; }).join('') + '</div>' : '');
    const T = id => S.tasks.find(x => x.id === id), rep = $('.v-sm', e), en = (x, y) => $$('button', rep).find(b => { const r = b.getBoundingClientRect(); return x > r.left && x < r.right && y > r.top - 16 && y < r.bottom + 16; });
    const lleva = (id, d) => { const x = T(id), a = { date: x.date }; x.date = d; cogida = null; dSem = d; save(); render(); V.deshacer(x.text + ', al ' + fmtShort(d), () => { x.date = a.date; }); };
    e.onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return; const q = b.dataset;
      if (q.w) { lun = addDays(lun, +q.w); dSem = addDays(dSem, +q.w); return render(); } if (q.t) { todas = !todas; return render(); }
      if (q.d) { if (cogida && T(cogida)) return lleva(cogida, q.d); dSem = q.d; return render(); }
      if (b.matches('.sh')) { let h = 9; while (cH.some(x => Math.abs(hh(x) - h) < 1) && h < 22) h += 1; const x = T(q.id); pon(x, h); save(); render(); return V.deshacer(x.text + ' a las ' + x.time + '. Arrástrela a su hora', () => { x.time = null; }); }
      if (b.matches('.nt') && ev.detail === 0) { cogida = cogida === q.id ? null : q.id; render(); }
    };
    let ar = null, x0, y0, mov; const nt = $('.v-not', e);
    if (nt && nt.querySelector('.nt')) {
      nt.onpointerdown = ev => { const b = ev.target.closest('.nt'); if (!b) return; ar = b; x0 = ev.clientX; y0 = ev.clientY; mov = 0; b.setPointerCapture(ev.pointerId); };
      nt.onpointermove = ev => { if (!ar) return; const dx = ev.clientX - x0, dy = ev.clientY - y0; if (Math.hypot(dx, dy) > 8) mov = 1; if (!mov) return; ar.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + lim(dx / 16, -7, 7) + 'deg)'; ar.style.zIndex = 5; const d = en(ev.clientX, ev.clientY); $$('button', rep).forEach(b => b.classList.toggle('enc', b === d)); };
      nt.onpointerup = ev => { if (!ar) return; const id = ar.dataset.id, d = mov && en(ev.clientX, ev.clientY); ar = null; if (d) lleva(id, d.dataset.d); else { if (!mov) cogida = cogida === id ? null : id; render(); } }; nt.onpointercancel = () => { ar = null; render(); };
    }
    const H = $('.v-hor', e); if (!H) return; let bl = null, dy0, h1;
    H.onpointerdown = ev => { bl = ev.target.closest('.bl'); if (!bl) return; bl.setPointerCapture(ev.pointerId); bl.classList.add('ag'); dy0 = ev.clientY - bl.offsetTop; h1 = hh(T(bl.dataset.id)); };
    H.onpointermove = ev => { if (!bl) return; const p = lim(ev.clientY - dy0, Y(A) - 22, Y(Z) - 22); h1 = Math.min(23.75, Math.round(((p + 22 - 26) / (ALTO - 52) * (Z - A) + A) * 4) / 4); bl.style.top = p + 'px'; $('b', bl).textContent = hm(h1); };
    H.onpointerup = () => { if (!bl) return; const x = T(bl.dataset.id), a = x.time; bl = null; if (Math.abs(hh(x) - h1) < .01) return render(); pon(x, h1); save(); render(); V.deshacer(x.text + ' a las ' + x.time, () => { x.time = a; }); }; H.onpointercancel = () => { bl = null; render(); };
    H.onkeydown = ev => { const b = ev.target.closest('.bl'); if (!b || !/Up|Down/.test(ev.key)) return; ev.preventDefault(); const x = T(b.dataset.id); pon(x, lim(hh(x) + (ev.key === 'ArrowUp' ? -.25 : .25), 0, 23.75)); save(); render(); const n = $('.bl[data-id="' + x.id + '"]'); if (n) n.focus(); };
  };
  window.addEventListener('hashchange', () => { lun = null; cogida = null; });

  /* ---------- Soltarlo todo y que Alfred lo reparta ---------- */
  function trocea(txt) {
    return String(txt).replace(/(\d),(\d{1,2})(?!\d)/g, '$1·$2').split(/[,\n;]+|\.\s+|\s+y luego\s+/).map(x => tidy(x.replace(/·/g, ','))).filter(Boolean).map(x => {
      const g = parseSpend(x, today()); if (g) return g.items.map(i => gasto(i.amount, i.what, g.date));
      const w = takeWhen(x, today()), m = !w.time && w.rest.match(/^(.*?)\s*(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?)?$/i);
      if (m && m[1] && !/^(?:hacer|comprar|llamar|leer|ir|tengo)\b/i.test(m[1])) return [gasto(Number(m[2].replace(',', '.')), m[1], w.date)];
      return [{ k: w.time ? 'cita' : 'tarea', text: capital(tidy(w.rest) || x), date: w.date || (w.time ? today() : null), time: w.time }];
    }).flat();
  }
  const gasto = (amount, what, date) => ({ k: 'gasto', amount: r2(amount), text: capital(tidy(what || '')) || 'Gasto', cat: guessCat(what || '') || '', date: date && date <= today() ? date : today() });
  V.trocea = trocea; let L = [];
  const TIPO = { gasto: ['Gasto', 'din', 'money'], cita: ['Cita', 'age', 'cal'], tarea: ['Tarea', 'hab', 'check'], km: ['Coche', 'coc', 'car'] };
  const NUM = /(\d+(?:[.,]\d{1,2})?)\s*(?:€|euros?)?/i;
  // Cada trozo entre comas es una ficha. «cambios» guarda lo que usted corrige a mano.
  function lee(txt, cambios, fuera) {
    const out = [], veces = {};
    String(txt).replace(/(\d),(\d{1,2})(?!\d)/g, '$1·$2').split(/[,\n;]+|\.\s+|\s+y luego\s+/).map(s => s.replace(/·/g, ',').trim()).filter(Boolean).forEach(s => {
      const n = veces[s] = (veces[s] || 0) + 1, m = s.match(/(\d{1,3}(?:[. ]\d{3})+|\d{3,6})\s*(?:km|kil[oó]metros)\b/i);
      const items = m ? [{ k: 'km', km: Number(m[1].replace(/\D/g, '')), text: 'Cuentakilómetros' }] : trocea(s);
      items.forEach((x, j) => {
        const id = n + '|' + j + '|' + s; if (fuera.has(id)) return;
        const k = cambios[id]; if (k && k !== x.k) {
          const w = takeWhen(s, today()), q = w.rest.match(NUM);
          if (k === 'gasto' && q) x = gasto(Number(q[1].replace(',', '.')), w.rest.replace(q[0], ''), w.date);
          else if (k !== 'gasto') x = { k, text: capital(tidy(w.rest) || s), date: w.date || (k === 'cita' ? today() : null), time: w.time };
        }
        x.id = id; x.puede = x.k === 'km' ? [] : ['gasto', 'cita', 'tarea'].filter(t => t !== 'gasto' || NUM.test(takeWhen(s, today()).rest)); out.push(x);
      });
    });
    return out;
  }
  PZ.dictar = e => {
    e.innerHTML = '<textarea class="input" rows="3" id="dictaT" aria-label="Lo que tiene en la cabeza" placeholder="cena 24,50, dentista martes a las 17, comprar pan"></textarea><p class="note v-cen">Separe con comas. También vale el micrófono del teclado.</p><div class="d-fic" aria-live="polite"></div><div class="btn-row v-cbt"><button type="button" class="btn gu" disabled>Guardar</button></div>';
    const ta = $('textarea', e), b = $('.d-fic', e), go = $('.gu', e), cambios = {}, cats = {}, fuera = new Set(); let vistas = new Set();
    const det = x => x.k === 'km' ? num(x.km) + ' km' : x.k === 'gasto' ? money(x.amount) + (x.date === today() ? '' : ', ' + fmtShort(x.date)) : [x.date ? (x.date === today() ? 'hoy' : fmtShort(x.date)) : 'sin fecha', x.time].filter(Boolean).join(', ');
    const pinta = giro => {
      L = lee(ta.value, cambios, fuera); L.forEach(x => { if (x.k === 'gasto' && cats[x.id] != null) x.cat = cats[x.id]; });
      b.innerHTML = L.map((x, i) => '<div class="vk d-f' + (vistas.has(x.id) ? '' : ' nueva') + (x.id === giro ? ' giro' : '') + '" style="' + W(TIPO[x.k][1]) + '"><button type="button" class="d-t" data-t="' + i + '">' + ico(TIPO[x.k][2], 22) + '<span><b>' + esc(x.text) + '</b><small>' + TIPO[x.k][0] + ', ' + det(x) + (x.puede.length > 1 ? '. Toque para cambiar' : '') + '</small></span></button><button type="button" class="cua" data-x="' + i + '" aria-label="Quitar ' + esc(x.text) + '">×</button>' + (x.k === 'gasto' ? '<select class="input" data-c="' + i + '" aria-label="Categoría de ' + esc(x.text) + '"><option value="">¿Qué tipo?</option>' + fin().cats.map(c => '<option' + (c === x.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' : '') + '</div>').join('');
      vistas = new Set(L.map(x => x.id)); go.disabled = !L.length; go.textContent = L.length ? 'Guardar ' + L.length + ' ' + plural(L.length, 'cosa', 'cosas') : 'Guardar'; V.montar(e.parentNode);
    };
    ta.addEventListener('input', () => pinta());
    b.onclick = ev => {
      const q = ev.target.closest('[data-x]'), t = ev.target.closest('[data-t]');
      if (q) { ev.stopPropagation(); fuera.add(L[q.dataset.x].id); return pinta(); }
      if (t) { const x = L[t.dataset.t]; if (x.puede.length < 2) return; cambios[x.id] = x.puede[(x.puede.indexOf(x.k) + 1) % x.puede.length]; pinta(x.id); }
    };
    b.onchange = ev => { if (ev.target.dataset.c) { const x = L[ev.target.dataset.c]; x.cat = cats[x.id] = ev.target.value; } };
    go.onclick = async ev => {
      const f = L.find(x => x.k === 'gasto' && !findWeek(x.date)); if (f) return toast('Ese gasto no cae en ningún mes creado: ' + f.text);
      const ids = new Set(), n = L.length, kms = L.filter(x => x.k === 'km'), todo = L;
      V.chispasEn(ev.target); L = []; closePop();
      todo.forEach(x => { if (x.k === 'km') return; const id = uid(); ids.add(id); if (x.k === 'gasto') { const w = findWeek(x.date), s = { id, week: w.i, cat: x.cat || 'Sin tipo', note: x.text, date: x.date }; setAmount(s, String(x.amount)); fin().months[w.key].spends.push(s); } else S.tasks.push({ id, text: x.text, date: x.date, time: x.time || null, done: false, doneAt: null }); });
      save(); render();
      const antes = S.car.km, largo = S.car.kmLog.length; let puestos = 0; for (const x of kms) if (await guardaKm(x.km)) puestos++;
      const hechas = n - kms.length + puestos; if (!hechas) return;
      V.deshacer(hechas + ' ' + plural(hechas, 'cosa guardada', 'cosas guardadas'), () => { S.tasks = S.tasks.filter(t => !ids.has(t.id)); Object.values(fin().months).forEach(m => { m.spends = (m.spends || []).filter(s => !ids.has(s.id)); }); if (puestos) { S.car.km = antes; S.car.kmLog.splice(largo); } });
    };
  };
  ACTIONS.dictarAbre = () => { if (typeof plusClose === 'function') plusClose(); L = []; openPop('Suéltelo todo', '<div data-pz="dictar"></div>'); $('#pop .pop-box').classList.add('v-popa'); V.montar(document.getElementById('pop')); $('#dictaT').focus(); };

  /* Borrar desde la ventana de editar */
  const ed = ACTIONS.editTask; ACTIONS.editTask = el => { ed(el); const m = document.querySelector('#modal .modal-actions'); if (m) m.insertAdjacentHTML('afterbegin', '<button type="button" class="btn ghost v-bor" data-act="tareaBorra" data-id="' + el.dataset.id + '">Borrar</button>'); };
  ACTIONS.tareaBorra = el => { closeModal(); ACTIONS.delTask(el); };

  /* ---------- Su mes, en historias ---------- */
  function escenas(key) {
    const m = fin().months[key], N = new Date(+key.slice(0, 4), +key.slice(5), 0).getDate(), t = today(), dd = i => key + '-' + String(i).padStart(2, '0'), n = monthLabel(key), im = s => '<span class="im">' + s + '</span>', F = [], acaba = key < t.slice(0, 7), ks = finKeys().filter(k => k < key);
    const dias = Array.from({ length: N }, (_, i) => dd(i + 1)).filter(d => d <= t), pr = monIdx(dd(1));
    F.push(['din', n.split(' ')[0], (S.settings.trato ? capital(S.settings.trato) + ', ' : '') + (acaba ? 'este fue su mes.' : 'así va su mes.'), '<svg viewBox="0 0 260 226">' + Array.from({ length: N }, (_, i) => { const k = i + pr, d = dd(i + 1), v = d <= t && S.habits.length ? dayHabitPct(d) / 100 : 0; return '<rect class="cae" x="' + (16 + k % 7 * 34) + '" y="' + (6 + Math.floor(k / 7) * 36) + '" width="26" height="28" rx="8" fill="#fff" opacity="' + (.16 + v * .84) + '" style="animation-delay:' + i * 30 + 'ms"/>'; }).join('') + '</svg>']);
    if (m) {
      const p = monthParts(key), an = ks.length ? monthParts(ks[ks.length - 1]) : null, H = ks.slice(-5).concat(key).map(k => monthParts(k).save), mx = Math.max(1, ...H), df = an && an.save > 0 ? Math.round((p.save - an.save) / an.save * 100) : null;
      if (p.save > 0) F.push(['aho', im(money(p.save)), 'apartados.' + (df == null ? '' : df === 0 ? ' Lo mismo que el mes anterior.' : ' Un ' + Math.abs(df) + ' % ' + (df > 0 ? 'más' : 'menos') + ' que el mes anterior.'), '<svg viewBox="0 0 260 190">' + H.map((v, i) => { const h = Math.max(4, v / mx * 176), a = 240 / H.length; return '<rect class="b" x="' + (10 + i * a) + '" y="' + (186 - h) + '" width="' + (a - 10) + '" height="' + h + '" rx="9" fill="#fff" opacity="' + (i === H.length - 1 ? 1 : .32) + '" style="animation-delay:' + i * 110 + 'ms"/>'; }).join('') + '</svg>']);
      const c = byCat(m.spends).filter(x => x[1] > 0 && x[0] !== 'Sin tipo')[0]; if (c) { const l = m.spends.filter(s => s.cat === c[0]), q = Math.min(30, l.length); F.push(['coc', c[0], l.length + ' ' + plural(l.length, 'vez', 'veces') + ', ' + im(money(c[1])) + '. Es en lo que más se fue el día a día.', '<svg viewBox="0 0 260 190">' + Array.from({ length: q }, (_, i) => '<circle class="cae" cx="' + (25 + i % 6 * 42) + '" cy="' + (166 - Math.floor(i / 6) * 36) + '" r="15" fill="#fff" opacity="' + (.45 + i % 3 * .25) + '" style="animation-delay:' + i * 50 + 'ms"/>').join('') + '</svg>']); }
    }
    let mj = null; S.habits.forEach(h => { let r = 0, b = 0; dias.forEach(d => { if (!habitActive(h, d)) return; if (hDone(h, d)) b = Math.max(b, ++r); else r = 0; }); if (b > 1 && (!mj || b > mj.b)) mj = { h, b }; });
    if (mj) F.push(['age', mj.b + ' días', 'seguidos: ' + esc(mj.h.name.toLowerCase()) + '. Su mejor racha del mes.', '<svg viewBox="0 0 260 190"><path class="lla" d="M130 10C140 50 190 70 190 122A60 60 0 0170 122C70 96 88 84 94 62C104 74 108 82 110 92C124 72 130 44 130 10Z" fill="#FFD27A"/><path d="M130 96C136 116 158 124 158 146A28 28 0 01102 146C102 128 124 120 130 96Z" fill="#fff"/></svg>']);
    const sn = dias.map(d => (S.sueno || {})[d]).filter(Boolean); if (sn.length >= 5) { const a = sum(sn, x => x.min) / sn.length; F.push(['sue', Math.floor(a / 60) + ' h ' + String(Math.round(a % 60)).padStart(2, '0'), 'de sueño de media, en ' + sn.length + ' noches.', '<svg viewBox="0 0 260 190"><path class="lla" d="M170 126A74 74 0 11110 26a60 60 0 0060 100z" fill="#fff"/></svg>']); }
    const hechas = S.tasks.filter(x => x.done && x.doneAt && x.doneAt.startsWith(key)).length, med = dias.length && S.habits.length ? Math.round(sum(dias, dayHabitPct) / dias.length) : null;
    F.push(['hab', med == null ? hechas + ' tareas' : med + ' %', (med == null ? 'resueltas.' : 'de sus hábitos cumplidos' + (hechas ? ', y ' + hechas + ' ' + plural(hechas, 'tarea resuelta', 'tareas resueltas') : '') + '.') + (acaba ? '' : ' Aún queda mes.'), '<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="78" fill="none" stroke="#ffffff2b" stroke-width="16"/><circle class="ani" cx="100" cy="100" r="78" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" pathLength="100" stroke-dasharray="' + (med == null ? 100 : med) + ' 100" transform="rotate(-90 100 100)"/><path d="M68 102l22 22 42-46" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>']);
    return F;
  }
  let tapado = false;
  ACTIONS.suMes = el => {
    const t = today(), prev = addMonths(t.slice(0, 8) + '01', -1).slice(0, 7); let key = (el && el.dataset.key) || (Number(t.slice(8)) <= 7 && fin().months[prev] ? prev : t.slice(0, 7));
    const o = document.createElement('div'); o.className = 'v-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Su mes');
    o.innerHTML = '<div class="v-his"></div><div class="v-hc"><button type="button" class="cua" data-q="an" aria-label="Historia anterior">' + ico('izq', 22) + '</button><button type="button" class="cua" data-q="pa"></button><button type="button" class="cua" data-q="si" aria-label="Historia siguiente">' + ico('der', 22) + '</button><button type="button" class="btn small ghost" data-q="ta"></button><button type="button" class="btn small ghost" data-q="ce">Cerrar</button></div><div class="v-hc"><button type="button" class="btn small ghost" data-q="ma">Mes anterior</button><button type="button" class="btn small ghost" data-q="ms">Mes siguiente</button></div>'; document.body.appendChild(o); document.body.style.overflow = 'hidden';
    let F, i = 0, c = 0, pau = V.quieto, man = 0, u = performance.now(); const h = $('.v-his', o), DUR = 6000;
    const ve = () => { const f = F[i], k = f[0]; h.style.background = 'linear-gradient(165deg,var(--' + k + '-m),var(--' + k + '-a) 55%,var(--bg))'; h.innerHTML = '<i class="orbe" style="background:var(--' + k + ')"></i><div class="ba">' + F.map((_, n) => '<button type="button" data-n="' + n + '" aria-label="Historia ' + (n + 1) + ' de ' + F.length + '"><b style="transform:scaleX(' + (n < i ? 1 : 0) + ')"></b></button>').join('') + '</div><div class="co"><div class="dib">' + f[3] + '</div><strong class="' + (f[1].length > 34 || f[1].replace(/<[^>]+>/g, '').length > 8 ? 'lar' : '') + '">' + (f[1].startsWith('<') ? f[1] : esc(f[1])) + '</strong><p>' + f[2] + '</p></div>'; c = 0; tap(); };
    const tap = () => { $$('.im', h).forEach(x => x.classList.toggle('tapa', tapado)); $('[data-q="ta"]', o).textContent = tapado ? 'Ver importes' : 'Tapar importes'; }, btn = () => { const p = $('[data-q="pa"]', o); p.innerHTML = ico(pau ? 'play' : 'pausa', 22); p.setAttribute('aria-label', pau ? 'Seguir' : 'Pausar'); }, va = n => { i = lim(n, 0, F.length - 1); ve(); };
    const carga = k => { key = k; F = escenas(k); i = 0; ve(); $('[data-q="ms"]', o).disabled = k >= t.slice(0, 7); $('[data-q="ma"]', o).disabled = !fin().months[addMonths(k + '-01', -1).slice(0, 7)]; };
    const fuera = () => { clearInterval(rel); document.removeEventListener('keydown', tecla); document.body.style.overflow = ''; o.remove(); }, tecla = ev => { if (ev.key === 'Escape') fuera(); if (ev.key === 'ArrowRight') va(i + 1); if (ev.key === 'ArrowLeft') va(i - 1); }; document.addEventListener('keydown', tecla);
    let x0 = 0, t0 = 0, ab = 0; h.onpointerdown = ev => { x0 = ev.clientX; t0 = performance.now(); ab = man = 1; };
    h.onpointerup = ev => { if (!ab) return; ab = man = 0; const n = ev.target.closest('[data-n]'), dx = ev.clientX - x0; if (Math.abs(dx) > 50) return va(i - Math.sign(dx)); if (performance.now() - t0 > 350) return; if (n) return va(+n.dataset.n); const r = h.getBoundingClientRect(); va(i + (ev.clientX < r.left + r.width / 2 ? -1 : 1)); }; h.onpointerleave = h.onpointercancel = () => { ab = man = 0; };
    o.addEventListener('click', ev => { if (ev.target === o) return fuera(); const n = ev.detail === 0 && ev.target.closest('[data-n]'); if (n) return va(+n.dataset.n); const b = ev.target.closest('[data-q]'); if (!b) return; ({ an: () => va(i - 1), si: () => va(i + 1), pa: () => { pau = !pau; btn(); }, ta: () => { tapado = !tapado; tap(); }, ce: fuera, ma: () => carga(addMonths(key + '-01', -1).slice(0, 7)), ms: () => carga(addMonths(key + '-01', 1).slice(0, 7)) })[b.dataset.q](); });
    const rel = setInterval(() => { const n = performance.now(), d = Math.min(200, n - u); u = n; if (pau || man || document.hidden) return; c += d; const b = $$('.ba b', h)[i]; if (b) b.style.transform = 'scaleX(' + Math.min(1, c / DUR) + ')'; if (c >= DUR && i < F.length - 1) va(i + 1); }, 60);
    btn(); carga(key); $('[data-q="ce"]', o).focus();
  };
})();
