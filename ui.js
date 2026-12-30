'use strict';
/* =========================================================
   Alfred — Portada, «Hábitos y agenda», Coche y botón +
   ========================================================= */
const ICONS = {
  home: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6', check: 'M4 12l5 5L20 6', car: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2', money: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5',
  gear: 'M19.2 10.3L22.1 10.6L22.1 13.4L19.2 13.7L18.3 15.9L20.1 18.1L18.1 20.1L15.9 18.3L13.7 19.2L13.4 22.1L10.6 22.1L10.3 19.2L8.1 18.3L5.9 20.1L3.9 18.1L5.7 15.9L4.8 13.7L1.9 13.4L1.9 10.6L4.8 10.3L5.7 8.1L3.9 5.9L5.9 3.9L8.1 5.7L10.3 4.8L10.6 1.9L13.4 1.9L13.7 4.8L15.9 5.7L18.1 3.9L20.1 5.9L18.3 8.1zM12 8.8a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4',
  book: 'M4 5c3-1 5-1 8 1 3-2 5-2 8-1v14c-3-1-5-1-8 1-3-2-5-2-8-1zM12 6v14', walk: 'M13 4a1.5 1.5 0 100 .1M11 8l-3 3 1 3M11 8l3 3 3 1M11 8v6l3 3v4M11 14l-3 7', leaf: 'M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l8-8',
  lotus: 'M12 5c3 3 3 8 0 12-3-4-3-9 0-12M4 10c4 0 7 3 8 7-5 1-8-2-8-7M20 10c-4 0-7 3-8 7 5 1 8-2 8-7', gym: 'M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12', water: 'M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z', moon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-5 0-5-5-1-4 2 1 1 4 1 4s-1-3 1-4c4-1 4 4-1 4', cal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5', tool: 'M14 7a4 4 0 015-4l-3 3 2 2 3-3a4 4 0 01-5 5L8 18a2 2 0 01-3-3z',
  shield: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', doc: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', fuel: 'M5 21V4h9v17M4 21h11M7 7h5M14 10h3v8a2 2 0 004 0V9l-3-3'
};
const ico = (n, sz) => '<svg class="ico" viewBox="0 0 24 24" width="' + (sz || 20) + '" height="' + (sz || 20) + '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (ICONS[n] || ICONS.cal) + '"/></svg>';

/* ---------- Hábitos ---------- */
// 27-12-2026: el entreno sale de Hábitos (irá por Hevy). Se hace una sola vez; el historial se conserva.
if (!S.sinEntreno) { S.habits = S.habits.filter(h => !/entren|gimnas|\bgym\b/i.test(h.name)); S.sinEntreno = true; save(); }
const HAB_ICONS = [[/leer|libro|p[aá]gina|estudi/i, 'book'], [/paso|andar|camin|correr/i, 'walk'], [/alcohol|fumar|sin |verdura|fruta|comer/i, 'leaf'], [/medit|respir|yoga|estir/i, 'lotus'], [/gym|gimnas|entren|pesas|deporte|flexion/i, 'gym'], [/agua|vaso|beber/i, 'water'], [/dorm|sue[ñn]o|cama|acost/i, 'moon']];
const HAB_COLORS = ['var(--accent)', 'var(--teal)', 'var(--ok)', 'var(--violet)', 'var(--warn)', 'var(--pink)', 'var(--blue)'];
function habitTile(h, date) {
  const done = hDone(h, date), future = date > today(), off = future ? ' disabled' : '';
  const ids = ' data-id="' + h.id + '" data-date="' + date + '"';
  const color = HAB_COLORS[S.habits.indexOf(h) % HAB_COLORS.length];
  const hit = HAB_ICONS.find(x => x[0].test(h.name));
  const face = done ? ico('check', 24) : hit ? ico(hit[1], 24) : '<span class="emo">' + esc(h.icon) + '</span>';
  const v = Number(hVal(h, date)) || 0;
  return '<div class="hab' + (done ? ' done' : '') + '" style="--c:' + color + '"><button class="badge" data-act="toggleHabit"' + ids + off + ' aria-label="Marcar ' + esc(h.name) + '">' + face + '</button>' +
    '<div class="t"><div>' + esc(h.name) + '</div>' + (h.type === 'number'
      ? '<button class="qty" data-act="habitSet"' + ids + off + '>' + num(v) + ' / ' + num(h.goal) + ' ' + esc(h.unit) + '</button><span class="bar"><b style="width:' + Math.min(100, v / h.goal * 100) + '%"></b></span>'
      : '<small>' + (done ? 'Hecho' : 'Pendiente') + '</small>') + '</div>' +
    (h.type === 'number' ? '<button class="step" data-act="habitStep" data-d="-1"' + ids + off + '>−</button><button class="step" data-act="habitStep" data-d="1"' + ids + off + '>+</button>' : '') + '</div>';
}
function habitsBlock(date, title) {
  const hs = S.habits.filter(h => habitActive(h, date)), n = hs.filter(h => hDone(h, date)).length;
  return '<section class="card"><h3>' + title + ' <span class="count">' + n + ' / ' + hs.length + '</span></h3>' +
    (date > today() ? '<p class="note">Ese día aún no ha llegado.</p>' : '') +
    (hs.length ? hs.map(h => habitTile(h, date)).join('') + '<span class="bar total"><b style="width:' + (n / hs.length * 100) + '%"></b></span>' : '<div class="empty">Ese día no toca ningún hábito.</div>') + '</section>';
}

/* ---------- Portada ---------- */
function weekRing() {
  const w = findWeek(today());
  if (!w) return '<a class="card empty" href="#finanzas">Falta crear el mes en Finanzas.</a>';
  const row = weekRows(fin().months[w.key])[w.i];
  const p = row.available > 0 ? Math.max(0, Math.min(100, row.left / row.available * 100)) : 0;
  const days = 7 - diffDays(row.start, today());
  return '<a class="ring-money" href="#finanzas" style="background:conic-gradient(var(--accent) 0 ' + p + '%, var(--card) ' + p + '%)"><span><b class="' + (row.left < 0 ? 'neg' : '') + '">' + money(row.left) + '</b><small>' + (row.left < 0 ? 'pasado esta semana' : 'quedan esta semana') + '</small><small>de ' + money(row.available) + ' · ' + days + ' ' + plural(days, 'día', 'días') + '</small></span></a>';
}
function renderHoyNew() {
  const t = today();
  const tasks = S.tasks.filter(x => x.date && x.date <= t && (!x.done || x.doneAt === t)).sort((a, b) => (a.done - b.done) || taskSort(a, b));
  const n = nextTask(tasks.filter(x => !x.done));
  const alerts = buildAlerts(), pend = carPending();
  return '<div class="hoy"><header class="page-head head-row"><div><div class="date">' + fmtLong(t) + '</div><h1>' + greeting() + '.</h1></div>' +
    '<a class="gear" href="#ajustes" aria-label="Ajustes">' + ico('gear', 22) + '</a></header>' +
    '<a class="next" href="#dia"><small>Lo siguiente' + (n ? (n.date < t ? ' · atrasada' : n.time ? ' · ' + n.time : '') : '') + '</small><b>' + (n ? esc(n.text) : 'Nada pendiente') + '</b></a>' +
    weekRing() +
    (pend.length ? '<a class="card pend-note" href="#coche">' + pend.length + ' ' + plural(pend.length, 'gasto', 'gastos') + ' del coche por decidir ›</a>' : '') +
    habitsBlock(t, 'Hábitos') +
    '<section class="card"><h3>Tareas</h3>' + (tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">Sin tareas para hoy.</div>') + '</section>' +
    (alerts.length ? '<section class="card"><h3>Avisos</h3>' + alertsHtml(alerts) + '</section>' : '') +
    '<div class="home-btns">' + (typeof showBrief === 'function' ? '<button class="btn small ghost" data-act="briefShow">🔊 Que me ponga al día</button>' : '') +
    '<button class="btn small ghost" data-act="hoyMore">' + (hoyMore ? 'Ver menos' : 'Ver más') + '</button></div>' +
    (hoyMore ? '<div class="alfred-msg">' + alfredMessage() + '</div><section class="card"><h3>Tu día</h3><div id="ringBox">' + ringHtml() + '</div></section><section class="card"><h3>Hábitos · últimos 7 días</h3>' + weekBars() + '</section>' : '') +
    '</div>';
}

/* ---------- Hábitos y agenda ---------- */
let diaSel = null;
function renderDia() {
  const t = today(), d = diaSel || t, mon = addDays(d, -monIdx(d));
  const week = '<div class="week-nav"><button class="icon-btn" data-act="diaWeek" data-d="-7" aria-label="Semana anterior">‹</button><div class="week">' +
    DOW.map((l, i) => { const x = addDays(mon, i); return '<button data-act="diaPick" data-date="' + x + '" class="' + (x === d ? 'on' : '') + (x === t ? ' hoy-d' : '') + '">' + l + '<b>' + Number(x.slice(8)) + '</b></button>'; }).join('') +
    '</div><button class="icon-btn" data-act="diaWeek" data-d="7" aria-label="Semana siguiente">›</button></div>';
  const of = d === t ? 'de hoy' : 'del ' + fmtShort(d);
  const tasks = S.tasks.filter(x => x.date === d).sort(taskSort), dates = S.fechas.filter(f => f.md === d.slice(5));
  const soon = S.fechas.map(f => ({ f, o: nextOcc(f) })).filter(x => x.o.days <= 30).sort((a, b) => a.o.days - b.o.days);
  return '<div class="hoy"><header class="page-head"><div class="date">' + fmtLong(d) + '</div><h1>Hábitos y agenda</h1></header>' + week +
    habitsBlock(d, 'Hábitos ' + of) +
    '<a class="btn ghost wide-btn" href="#habitos">Rachas, calendario y editar hábitos ›</a>' +
    '<section class="card"><h3>Agenda ' + of + '</h3>' +
    dates.map(f => '<div class="alert"><span class="ic">' + kindIcon(f.kind) + '</span><div>' + esc(fechaLabel(f, nextOcc(f))) + '</div></div>').join('') +
    (tasks.length ? tasks.map(taskRow).join('') : dates.length ? '' : '<div class="empty">Nada este día.</div>') + '</section>' +
    (soon.length ? '<section class="card"><h3>Fechas próximas</h3>' + soon.map(({ f, o }) => '<div class="row"><span class="label">' + kindIcon(f.kind) + ' ' + esc(fechaLabel(f, o)) + '</span><span class="meta">' + inDays(o.days) + '</span></div>').join('') + '</section>' : '') +
    '<a class="btn ghost wide-btn" href="#agenda">Mes completo, fechas y tareas sin fecha ›</a></div>';
}

/* ---------- Coche ---------- */
let carAll = false;
// km: rojo < 500, naranja < 2.000 · días: rojo < 15, naranja < 60
function carUpcoming() {
  return S.car.items.map(it => {
    const st = carStatus(it);
    if (st.kmLeft == null && st.daysLeft == null) return null;
    const kmLv = st.kmLeft == null ? 0 : st.kmLeft < 500 ? 2 : st.kmLeft < 2000 ? 1 : 0;
    const dLv = st.daysLeft == null ? 0 : st.daysLeft < 15 ? 2 : st.daysLeft < 60 ? 1 : 0;
    const weekly = S.car.weeklyKm || 200;
    const kmDays = st.kmLeft == null ? Infinity : st.kmLeft * 7 / weekly, days = st.daysLeft == null ? Infinity : st.daysLeft;
    const byKm = kmDays < days;
    const txt = byKm ? (st.kmLeft > 0 ? 'en ' + num(st.kmLeft) + ' km' : 'toca ya') : days < 0 ? 'vencido' : days < 60 ? 'en ' + days + ' ' + plural(days, 'día', 'días') : 'en ' + Math.round(days / 30.4) + ' meses';
    const icon = /itv/i.test(it.name) ? 'doc' : /seguro/i.test(it.name) ? 'shield' : 'tool';
    return { name: it.name, lv: Math.max(kmLv, dLv), sort: Math.min(kmDays, days), pct: st.p * 100, txt, icon };
  }).filter(Boolean).sort((a, b) => a.sort - b.sort);
}
function renderCocheNew() {
  const car = S.car, p = fin().pots['Emergencias / coche'];
  const up = carUpcoming(), costs = carCosts(expYear), total = sum(costs, c => c.amount), pend = carPending();
  return '<header class="page-head"><div class="date">Coche</div><h1>' + esc(car.name) + '</h1></header><div class="hoy">' +
    '<div data-pz="coche"></div><div class="vk v-hue" style="' + (typeof COLOR === 'undefined' ? '' : COLOR.W('aho')) + '"><span>Ahorro del coche</span><b>' + (p ? money(p.balance) : '—') + '</b></div>' +
    pend.map(e => '<section class="card pend-card"><h3>Por decidir · escrito en su hoja</h3><div class="row"><span class="label">' + esc(e.note || e.cat) + '</span><span class="meta">' + money(e.amount) + '</span></div><p class="note">¿De dónde sale?</p><div class="btn-row"><button class="btn small" data-act="carSrc" data-id="' + e.id + '" data-s="fijos">Fijos y variables</button><button class="btn small" data-act="carSrc" data-id="' + e.id + '" data-s="tr">Trade Republic</button></div></section>').join('') +
    '<section class="card"><h3>Lo próximo</h3>' + (up.length ? up.slice(0, carAll ? 99 : 3).map(x => '<div class="nx lv' + x.lv + '"><span class="ic">' + ico(x.icon, 22) + '</span><div class="t"><div><span>' + esc(x.name) + '</span><em>' + x.txt + '</em></div><span class="bar"><b style="width:' + Math.max(3, x.pct) + '%"></b></span></div></div>').join('') +
      '<p class="lv-key"><i class="lv0"></i>Bien <i class="lv1"></i>Se acerca <i class="lv2"></i>Ya toca</p>' + (up.length > 3 ? '<button class="btn ghost wide-btn" data-act="carAll">' + (carAll ? 'Ver menos' : 'Ver todo') + '</button>' : '')
      : '<div class="empty">Faltan datos. Complételos abajo, en Mantenimiento.</div>') + '</section>' +
    '<section class="card"><h3>Gastos ' + expYear + ' <span class="btn-row"><button class="icon-btn" data-act="expYear" data-d="-1">‹</button><button class="icon-btn" data-act="expYear" data-d="1">›</button></span></h3>' +
    '<div class="total-big">' + eur(total) + '</div>' +
    groupRows('car' + expYear, costs, c => c.name, c => c.amount, c => '<div class="row"><span class="label">' + esc(c.name) + '<small class="sub">' + (c.noDay ? monthLabel(c.key).toLowerCase() : fmtShort(c.date)) + ' · ' + CAR_FROM[c.from] + '</small></span><span class="meta">' + money(c.amount) + '</span>' +
      (c.from === 'tr' ? '<button class="icon-btn del" data-act="delExpense" data-id="' + c.id + '" aria-label="Borrar">×</button>' : '<span class="nodel"></span>') + '</div>') +
    (costs.length ? '' : '<div class="empty">Sin gastos este año.</div>') +
    '<button class="btn wide-btn" data-act="newExpense">+ Gasto del coche</button></section></div>' +
    '<details class="car-more"><summary>Mantenimiento, revisiones y uso semanal</summary><div class="grid">' + maintCard() + planCard() +
    '<section class="card"><h3>Uso semanal (km)</h3><form class="quick" data-form="weekly"><input name="weekly" type="number" min="0" value="' + (car.weeklyKm || '') + '"><button class="btn ghost">Guardar</button></form></section></div></details>';
}
let carMoreOpen = false;
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('car-more')) carMoreOpen = e.target.open; }, true);

/* ---------- Botón + ---------- */
let plus = null;
const plusEl = () => {
  let el = document.getElementById('plus');
  if (!el) { el = document.createElement('div'); el.id = 'plus'; el.className = 'plus-shade hidden'; document.body.appendChild(el); }
  return el;
};
const freshPlus = kind => ({ kind, step: 1, title: '', amount: '', day: kind === 'Cita' || kind === 'Gasto' ? 'Hoy' : 'Sin fecha', date: '', time: '', note: '', rep: '', ans: '' });
const plusChips = (field2, list, cur) => '<div class="chips">' + list.map(([v, l]) => '<button type="button" class="chip' + (cur === v ? ' on' : '') + '" data-act="plusSet" data-f="' + field2 + '" data-v="' + esc(v) + '">' + esc(l) + '</button>').join('') + '</div>';
const QUESTIONS = [
  ['¿Cuánto me queda esta semana?', /queda|semana|finde/i, () => { const w = findWeek(today()); if (!w) return 'Falta crear el mes en Finanzas.'; const r = weekRows(fin().months[w.key])[w.i]; return 'Le quedan ' + money(r.left) + ' de ' + money(r.available) + '.'; }],
  ['¿En qué he gastado?', /gastad|en qu[eé]/i, () => { const w = findWeek(today()); const l = w ? byCat(fin().months[w.key].spends.filter(s => s.week === w.i)) : []; return l.length ? 'Esta semana: ' + l.map(x => x[0] + ' ' + money(x[1])).join(', ') + '.' : 'Nada apuntado esta semana.'; }],
  ['¿Cuánto debería haber en Santander?', /santander|banco/i, () => { const k = selKey(); return k ? 'Debería haber ' + money(santanderNow(mesBanco(k))) + '.' : 'Falta crear el mes.'; }],
  ['¿Cuánto tengo en Amazon?', /amazon/i, () => { const p = fin().pots.Amazon; return p ? 'En Amazon hay ' + money(p.balance) + '.' : 'No tengo ese saldo.'; }],
  ['¿Qué tengo pendiente?', /pendiente/i, () => { const l = S.tasks.filter(x => !x.done).sort(taskSort).slice(0, 8); return l.length ? 'Pendiente: ' + l.map(x => x.text).join(', ') + '.' : 'Nada pendiente.'; }]
];
const SUELTA = '<button type="button" class="btn ghost wide-btn" data-act="dictarAbre">Soltar varias cosas a la vez</button>';
const plusFecha = () => plus.day === 'Ayer' ? addDays(today(), -1) : plus.day === 'Otro' ? plus.date : today();
function plusBody() {
  const p = plus;
  const input = (f, ph, extra) => '<input class="input" data-plus-f="' + f + '" value="' + esc(p[f]) + '" placeholder="' + ph + '" autocomplete="off" ' + (extra || '') + '>';
  if (p.step === 2) {
    return '<div class="head-row"><div><small>' + p.kind + '</small><h2>' + esc(p.title) + '</h2></div><button type="button" class="chip" data-act="plusBack">‹ Atrás</button></div>' +
      '<p class="lbl">¿Qué día?</p>' + plusChips('day', (p.kind === 'Cita' ? [] : [['Sin fecha', 'Sin fecha']]).concat([['Hoy', 'Hoy'], ['Mañana', 'Mañana'], ['Otro', 'Otro día']]), p.day) +
      (p.day === 'Otro' ? input('date', '', 'type="date"') : '') +
      '<p class="lbl">¿A qué hora? (le aviso a esa hora)</p>' + input('time', '', 'type="time"') +
      '<p class="lbl">Repetir</p>' + plusChips('rep', [['', 'No'], ['semana', 'Cada semana'], ['mes', 'Cada mes'], ['año', 'Cada año']], p.rep) +
      input('note', p.kind === 'Cita' ? 'Lugar o nota (opcional)' : 'Nota (opcional)') +
      '<button type="button" class="btn wide-btn" data-act="plusSave">Guardar</button>';
  }
  let h = '<div class="tabs">' + ['Gasto', 'Tarea', 'Cita', 'Preguntar'].map(k => '<button type="button" class="' + (p.kind === k ? 'on' : '') + '" data-act="plusKind" data-k="' + k + '">' + k + '</button>').join('') + '</div>';
  if (p.kind === 'Gasto') {
    h += '<div class="plus-amt">' + moneyInput('amount', p.amount, 'data-plus-f="amount" placeholder="¿Cuánto?"') + '</div>' +
      plusChips('day', [['Ayer', 'Ayer'], ['Hoy', 'Hoy'], ['Otro', 'Otro día']], p.day) + (p.day === 'Otro' ? input('date', '', 'type="date" max="' + today() + '" aria-label="Fecha del gasto"') : '') + '<p class="lbl">Toque su categoría y queda guardado</p>' +
      '<div class="chips">' + fin().cats.map(c => '<button type="button" class="chip" data-act="plusSpend" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') +
      '<button type="button" class="chip dashed" data-act="plusNewCat">+ Nueva categoría</button></div>' +
      '<button type="button" class="btn ghost wide-btn" data-act="bizum">Me han hecho un Bizum</button>' + SUELTA;
  } else if (p.kind === 'Preguntar') {
    h += (p.ans ? '<div class="ans">' + esc(p.ans) + '</div>' : '') +
      '<div class="chips">' + QUESTIONS.map((q, i) => '<button type="button" class="chip" data-act="plusAsk" data-i="' + i + '">' + q[0] + '</button>').join('') + '</div>' +
      '<p class="lbl">O dígame qué hago</p><form class="quick cmd" data-form="plusCmd"><button type="button" class="btn mic" data-act="mic" title="Hablar">🎤</button><input name="text" id="cmdText" placeholder="Escriba o hable" autocomplete="off"><button class="btn">Enviar</button></form>';
  } else {
    h += '<form data-form="plusTitle">' + input('title', p.kind === 'Tarea' ? '¿Qué tiene que hacer?' : '¿Qué cita es?') + plusChips('day', [['Hoy', 'Hoy'], ['Mañana', 'Mañana'], ['Otro', 'Otro día'], ['Sin fecha', 'Sin fecha']], p.day) + (p.day === 'Otro' ? input('date', '', 'type="date" aria-label="Fecha"') : '') + '<div class="btn-row end">' +
      (p.kind === 'Tarea' ? '<button type="button" class="btn ghost" data-act="plusSave">Guardar ya</button>' : '') + '<button class="btn">Siguiente ›</button></div></form>' + SUELTA;
  }
  return h;
}
function plusDraw(focus) {
  const el = plusEl();
  el.classList.toggle('hidden', !plus);
  el.innerHTML = plus ? '<div class="plus-sheet" role="dialog" aria-label="Apuntar">' + plusBody() + '</div>' : '';
  if (plus && focus) { const i = el.querySelector('input'); if (i) i.focus(); }
}
const plusClose = () => { plus = null; plusDraw(); };
function plusSaveTask() {
  const p = plus, title = p.title.trim();
  if (!title) return toast('Escriba primero el título');
  const date = p.day === 'Hoy' ? today() : p.day === 'Mañana' ? addDays(today(), 1) : p.day === 'Otro' ? p.date || null : null;
  const x = { id: uid(), text: title + (p.note.trim() ? ' · ' + p.note.trim() : ''), date: date || (p.rep ? today() : null), time: p.time || null, done: false, doneAt: null };
  if (p.rep) x.rep = p.rep;
  S.tasks.push(x); save(); plusClose(); render(); toast(p.kind + ' guardada');
}
// Una tarea que se repite deja apuntada la siguiente al marcarla como hecha.
// Mensual o anual: mismo día del mes; si ese mes es más corto, el último día.
function repNext(x) {
  if (x.rep === 'semana') return addDays(x.date, 7);
  const d = parseYmd(x.date), y = d.getFullYear(), m = d.getMonth() + (x.rep === 'mes' ? 1 : 12);
  return ymd(new Date(y, m, Math.min(x.day || d.getDate(), new Date(y, m + 1, 0).getDate())));
}
// El último día de cada mes: pedir el informe de Hevy. Se apunta al empezar el mes para que llegue el aviso.
function monthEndTask() {
  const key = today().slice(0, 7), y = Number(key.slice(0, 4)), m = Number(key.slice(5));
  S.hevy = S.hevy || {};
  if (S.hevy[key]) return false;
  S.hevy[key] = true;
  if (!S.tasks.some(t => t.id === 'hevy-' + key)) S.tasks.push({ id: 'hevy-' + key, text: 'Sacar el informe mensual de Hevy', date: ymd(new Date(y, m, 0)), time: '20:00', done: false, doneAt: null });
  return true;
}
const toggleTaskOnce = ACTIONS.toggleTask;
ACTIONS.toggleTask = el => {
  const x = S.tasks.find(t => t.id === el.dataset.id);
  if (x && x.rep && x.date && !x.done && !x.repDone) {
    S.tasks.push({ id: uid(), text: x.text, date: repNext(x), day: x.day || parseYmd(x.date).getDate(), time: x.time, done: false, doneAt: null, rep: x.rep });
    x.repDone = true;
  }
  toggleTaskOnce(el);
};
Object.assign(ACTIONS, {
  plusOpen() { plus = freshPlus('Gasto'); plusDraw(true); },
  plusKind(el) { const title = plus.title; plus = freshPlus(el.dataset.k); plus.title = title; plusDraw(plus.kind !== 'Preguntar'); },
  plusSet(el) { plus[el.dataset.f] = el.dataset.v; plusDraw(); },
  plusBack() { plus.step = 1; plusDraw(); },
  plusSave() { plusSaveTask(); },
  plusAsk(el) { plus.ans = QUESTIONS[el.dataset.i][2](); plusDraw(); },
  async plusNewCat() {
    plus.amount = document.querySelector('#plus [data-plus-f="amount"]').value;
    let c = (await escribe('Nombre de la nueva categoría') || '').trim();
    if (!c || !plus) return;
    c = c.charAt(0).toUpperCase() + c.slice(1);
    if (!fin().cats.some(x => x.toLowerCase() === c.toLowerCase())) { fin().cats.push(c); save(); }
    plusDraw();
  },
  plusSpend(el) {
    const raw = document.querySelector('#plus [data-plus-f="amount"]').value, amount = evalAmt(raw), dia = plusFecha(), w = dia && findWeek(dia);
    if (!(amount > 0)) return toast('Escriba primero el importe');
    if (!dia) return toast('Elija el día');
    if (dia > today()) return toast('Ese día aún no ha llegado');
    if (!w) return toast(dia === today() ? 'Primero cree el mes en Finanzas' : 'Ese día no cae en ningún mes creado');
    const s = { id: uid(), week: w.i, cat: el.dataset.c, note: '', date: dia };
    setAmount(s, raw); fin().months[w.key].spends.push(s);
    save(); plusClose(); render();
    toast(money(amount) + ' en ' + s.cat + '. Puede deshacerlo en Finanzas.');
  },
  diaPick(el) { diaSel = el.dataset.date; render(); },
  diaWeek(el) { diaSel = addDays(diaSel || today(), Number(el.dataset.d)); render(); },
  carAll() { carAll = !carAll; render(); },
  carSrc(el) { if (carDecide(el.dataset.id, el.dataset.s)) { save(); render(); toast('Guardado'); } }
});
FORMS.plusTitle = () => { if (!plus.title.trim()) return toast('Escriba primero el título'); plus.step = 2; plusDraw(); };
FORMS.plusCmd = fd => {
  const text = String(fd.get('text')).trim(); if (!text) return;
  const q = /[?¿]|^(cu[aá]nto|qu[eé] |en qu)/i.test(text) && QUESTIONS.find(x => x[1].test(text));
  if (q) { plus.ans = q[2](); plusDraw(); return; }
  plusClose(); runCommand(text);
};
document.addEventListener('input', e => { const f = e.target.dataset && e.target.dataset.plusF; if (plus && f) plus[f] = e.target.value; });
document.addEventListener('click', e => { if (e.target.id === 'plus') plusClose(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') plusClose(); });
window.addEventListener('hashchange', () => { plusClose(); diaSel = null; });

/* ---------- Menú y arranque ---------- */
VIEWS.hoy = renderHoyNew;
VIEWS.dia = renderDia;
VIEWS.coche = () => { const h = renderCocheNew(); return carMoreOpen ? h.replace('<details class="car-more">', '<details class="car-more" open>') : h; };
const NAV_ICONS = { hoy: 'home', dia: 'check', coche: 'car', finanzas: 'money', ajustes: 'gear' };
document.querySelectorAll('[data-view]').forEach(a => { const s = a.querySelector('span'); if (s && NAV_ICONS[a.dataset.view]) s.innerHTML = ico(NAV_ICONS[a.dataset.view], 22); });
// Rachas y mes completo pertenecen a «Hábitos y agenda».
const renderBase = render;
render = function () {
  if (S.hist) { delete S.hist; save(); }
  if (S.finance && recApply()) save(); if (monthEndTask()) save();
  renderBase();
  const v = currentView();
  if (v === 'habitos' || v === 'agenda') document.querySelectorAll('[data-view="dia"]').forEach(a => a.classList.add('active'));
};
render();
