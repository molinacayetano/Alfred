'use strict';
/* =========================================================
   Alfred — fase 1
   Datos guardados en este navegador (localStorage).
   ========================================================= */

const KEY = 'alfred_v1';
const DOW = ['L', 'M', 'X', 'J', 'V', 'S', 'D']; // lunes = 0
const WAKE_HOUR = 8;
const SLEEP_HOUR = 24;

/* ---------- Utilidades ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function parseYmd(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
const today = () => ymd(new Date());
function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
// Si el mes de destino es más corto, se queda en su último día (31 de enero + 1 mes = 28 o 29 de febrero).
function addMonths(s, n) {
  const d = parseYmd(s), dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return ymd(d);
}
const diffDays = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000); // b - a
const monIdx = s => (parseYmd(s).getDay() + 6) % 7;
const fmtLong = s => parseYmd(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShort = s => parseYmd(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
const fmtShortY = s => parseYmd(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const num = n => Number(n).toLocaleString('de-DE'); // como es-ES, pero con punto también en 4 cifras (1.000)
const eur = n => Number(n).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const plural = (n, a, b) => (n === 1 ? a : b);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/* ---------- Datos ---------- */
// Los datos de partida personales están en privado/semilla.js (no se publica).
function defaults() {
  if (window.ALFRED_SEED) return window.ALFRED_SEED.defaults();
  return { version: 1, seedV: 10, settings: { trato: 'señor' }, habits: [], habitLog: {}, tasks: [], fechas: [],
    car: { name: 'Mi coche', year: '', km: null, kmLog: [], weeklyKm: null, items: [], expenses: [] } };
}
function migrate(s) { return window.ALFRED_SEED ? window.ALFRED_SEED.migrate(s) : s; }
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    return migrate(Object.assign(defaults(), JSON.parse(raw), { seedV: JSON.parse(raw).seedV || 1 }));
  } catch (e) { return defaults(); }
}
let S = load();
// Guarda en el aparato. Si no cabe, suelta primero copias antiguas y lo vuelve a intentar.
let sinSitio = false;
function guarda(k, v) {
  const pon = () => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  if (pon()) return true;
  localStorage.removeItem('alfred_backup_hoja');
  if (pon()) return true;
  while (typeof copiaSuelta === 'function' && copiaSuelta()) if (pon()) return true;
  localStorage.removeItem('alfred_base');
  return pon();
}
function save() {
  const bien = guarda(KEY, JSON.stringify(S));
  if (!bien && !sinSitio) setTimeout(() => typeof dice === 'function' && dice('No me cabe más en este aparato\nLo último no se ha guardado aquí. Descargue una copia en Ajustes y no cierre Alfred hasta tenerla.'), 0);
  sinSitio = !bien;
  return bien;
}
save();

/* ---------- Hábitos ---------- */
const habitById = id => S.habits.find(h => h.id === id);
const habitActive = (h, date) => h.days.includes(monIdx(date));
const hVal = (h, date) => (S.habitLog[date] || {})[h.id];
function hDone(h, date) {
  const v = hVal(h, date);
  return h.type === 'number' ? (Number(v) || 0) >= h.goal : !!v;
}
function setHVal(h, date, v) {
  S.habitLog[date] = S.habitLog[date] || {};
  if (v === undefined || v === false || v === 0 || v === null) delete S.habitLog[date][h.id];
  else S.habitLog[date][h.id] = v;
  if (!Object.keys(S.habitLog[date]).length) delete S.habitLog[date];
  save();
}
function streak(h) {
  let d = today(), n = 0;
  if (!hDone(h, d)) d = addDays(d, -1); // hoy todavía no cuenta en contra
  for (let i = 0; i < 1500; i++) {
    if (!habitActive(h, d)) { d = addDays(d, -1); continue; }
    if (hDone(h, d)) { n++; d = addDays(d, -1); } else break;
  }
  return n;
}
function pctLast(h, days) {
  let act = 0, ok = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(today(), -i);
    if (d < h.createdAt && !hVal(h, d)) continue;
    if (!habitActive(h, d)) continue;
    act++; if (hDone(h, d)) ok++;
  }
  return act ? Math.round(ok / act * 100) : 0;
}
function dayHabitPct(date) {
  const hs = S.habits.filter(h => habitActive(h, date));
  if (!hs.length) return null;
  return Math.round(hs.filter(h => hDone(h, date)).length / hs.length * 100);
}

/* ---------- Agenda ---------- */
const kindIcon = k => ({ cumple: '🎂', aniversario: '💛', otra: '⭐' }[k] || '⭐');
function nextOcc(f) {
  const t = today();
  const y = parseYmd(t).getFullYear();
  let occ = y + '-' + f.md;
  if (occ < t) occ = (y + 1) + '-' + f.md;
  return { date: occ, days: diffDays(t, occ), years: f.year ? parseYmd(occ).getFullYear() - f.year : null };
}
function fechaLabel(f, o) {
  if (f.kind === 'cumple') return 'Cumpleaños de ' + f.name + (o.years ? ' (' + o.years + ')' : '');
  if (f.kind === 'aniversario') return f.name + (o.years ? ' · ' + o.years + ' ' + plural(o.years, 'año', 'años') : '');
  return f.name;
}
function inDays(n) { return n === 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días'; }
function taskSort(a, b) {
  return (a.date || '9999').localeCompare(b.date || '9999') || (a.time || '99').localeCompare(b.time || '99');
}

/* ---------- Coche ---------- */
// Km de hoy estimados: última lectura + uso semanal. Una lectura real manda.
function estKm() {
  const c = S.car;
  if (c.km == null) return null;
  const last = [...c.kmLog].reverse().find(e => e.km === c.km);
  const days = last ? Math.max(0, diffDays(last.date, today())) : 0;
  return c.km + Math.round(days * (c.weeklyKm || 0) / 7);
}
function carStatus(it) {
  const km = estKm();
  let pK = -1, pT = -1, kmLeft = null, daysLeft = null;
  if (it.everyKm && it.lastKm != null && km != null) {
    const used = km - it.lastKm;
    pK = used / it.everyKm; kmLeft = it.everyKm - used;
  }
  if (it.everyMonths && it.lastDate) {
    const due = addMonths(it.lastDate, it.everyMonths);
    daysLeft = diffDays(today(), due);
    const total = diffDays(it.lastDate, due) || 1;
    pT = 1 - daysLeft / total;
  }
  if (it.dueDate) {
    daysLeft = diffDays(today(), it.dueDate);
    pT = daysLeft <= 0 ? 1 : Math.max(0, 1 - daysLeft / 1825);
  }
  const p = Math.max(pK, pT);
  let state = 'unknown';
  if (p >= 0) {
    state = 'ok';
    if (p >= 0.85 || (kmLeft != null && kmLeft <= 1000) || (daysLeft != null && daysLeft <= 30)) state = 'soon';
    if (p >= 1) state = 'over';
  }
  return { p: Math.max(0, Math.min(1, p)), state, kmLeft, daysLeft };
}
function carLeftText(st) {
  const parts = [];
  if (st.kmLeft != null) {
    const w = S.car.weeklyKm ? Math.round(st.kmLeft / S.car.weeklyKm) : 0;
    parts.push(st.kmLeft >= 0 ? 'Quedan ' + num(st.kmLeft) + ' km' + (w ? ' (≈ ' + w + ' ' + plural(w, 'semana', 'semanas') + ')' : '') : 'Pasado ' + num(-st.kmLeft) + ' km');
  }
  if (st.daysLeft != null) {
    const d = st.daysLeft;
    if (d < 0) parts.push('vencido hace ' + (-d) + ' ' + plural(-d, 'día', 'días'));
    else if (d > 60) parts.push('o en ' + Math.round(d / 30.4) + ' meses');
    else parts.push('o en ' + d + ' ' + plural(d, 'día', 'días'));
  }
  return parts.join(' · ').replace(/^o en/, 'En');
}

// Cuándo toca cada cosa. Por km se estima la fecha con el uso semanal.
function carNext(it) {
  const km = estKm(), weekly = S.car.weeklyKm;
  const out = { dueKm: null, kmDate: null, timeDate: null, date: null, missing: [] };
  if (it.everyKm) {
    if (it.lastKm == null) out.missing.push('km del último cambio');
    else {
      out.dueKm = it.lastKm + it.everyKm;
      if (km != null && weekly) out.kmDate = addDays(today(), Math.max(0, Math.round((out.dueKm - km) * 7 / weekly)));
    }
  }
  if (it.dueDate) out.timeDate = it.dueDate;
  else if (it.everyMonths) {
    if (it.lastDate) out.timeDate = addMonths(it.lastDate, it.everyMonths);
    else out.missing.push('fecha de la última vez');
  }
  out.date = [out.kmDate, out.timeDate].filter(Boolean).sort()[0] || null;
  return out;
}
const everyText = it => [it.everyKm ? num(it.everyKm) + ' km' : '', it.everyMonths ? (it.everyMonths % 12 === 0 ? it.everyMonths / 12 + ' ' + plural(it.everyMonths / 12, 'año', 'años') : it.everyMonths + ' meses') : ''].filter(Boolean).join(' o ');
function carFondo(delta, raw) {
  if (typeof fin !== 'function') return 0;
  const p = fin().pots['Emergencias / coche'];
  if (!p || !delta) return 0;
  p.balance = Math.round((p.balance + delta) * 100) / 100; p.date = today(); delete p.formula;
  if (typeof cuQueue === 'function') cuQueue('Emergencias / coche', delta);
  return delta;
}
function cocheFondoCard() {
  if (typeof fin !== 'function') return '';
  const f = fin(), p = f.pots['Emergencias / coche'];
  if (!p) return '';
  const done = [];
  Object.entries(f.months || {}).forEach(([k, m]) => (m.alloc || []).forEach(a => { if (a.done && a.done.pot === 'Emergencias / coche' && a.done.added) done.push({ k, d: a.done.date, v: a.done.added }); }));
  done.sort((a, b) => b.d.localeCompare(a.d));
  const gastado = S.car.expenses.filter(e => e.date.startsWith(String(expYear))).reduce((s, e) => s + Number(e.amount), 0);
  return '<section class="card"><h3>Ahorro del coche</h3><div class="total-big">' + eur(p.balance) + '</div>' +
    '<p class="note">Suma al marcar la transferencia del coche y resta con cada gasto nuevo del coche (también en Trade Republic y en su hoja de Google).</p>' +
    (done.length ? '<div class="sub-h">Últimas transferencias</div>' + done.map(x => '<div class="row"><span class="label">Transferido</span><span class="meta">' + fmtShort(x.d) + '</span><span class="meta">' + eur(x.v) + '</span></div>').join('') : '') +
    '<p class="note">Gastado en ' + expYear + ': ' + eur(gastado) + '</p></section>';
}
function planCard() {
  const rows = S.car.items.map(it => ({ it, n: carNext(it), st: carStatus(it) }));
  const dated = rows.filter(r => r.n.date || r.n.dueKm != null).sort((a, b) => (a.n.date || '9999').localeCompare(b.n.date || '9999'));
  const pending = rows.filter(r => !dated.includes(r) && r.n.missing.length);
  const tag = it => it.orient ? ' <span class="pill">orientativo</span>' : '';
  return '<section class="card wide"><h3>Próximos cambios y revisiones</h3>' +
    '<p class="note">En orden de llegada. Si hay km y tiempo, manda lo primero. Las fechas por km son estimadas con ' + num(S.car.weeklyKm || 0) + ' km por semana.</p>' +
    dated.map(({ it, n, st }) => {
      const byKm = n.dueKm != null ? 'A los ' + num(n.dueKm) + ' km' + (n.kmDate ? ' (≈ ' + fmtShortY(n.kmDate) + ')' : '') : '';
      const byTime = n.timeDate ? (byKm ? 'o el ' : 'El ') + fmtShortY(n.timeDate) : '';
      const miss = n.missing.length ? 'falta: ' + n.missing.join(' y ') : '';
      return '<div class="plan-row ' + st.state + '"><span class="nm">' + esc(it.name) + tag(it) + '<small>Cada ' + (everyText(it) || '—') + (miss ? ' · ' + miss : '') + '</small></span>' +
        '<span class="due">' + [byKm, byTime].filter(Boolean).join('<br>') + '</span></div>';
    }).join('') +
    (pending.length ? '<div class="sub-h">Faltan datos para calcularlo</div>' + pending.map(({ it, n }) =>
      '<div class="plan-row"><span class="nm">' + esc(it.name) + tag(it) + '<small>Cada ' + everyText(it) + ' · falta: ' + n.missing.join(' y ') + '</small></span>' +
      '<button class="btn small ghost" data-act="carEdit" data-id="' + it.id + '">Completar</button></div>').join('') : '') +
    '</section>';
}

/* ---------- Avisos ---------- */
function buildAlerts() {
  const out = [];
  const t = today();
  if (S.car.km == null) out.push({ ic: '🚗', title: 'Faltan los km del coche', sub: 'Apúntalos en Coche para activar los avisos.', lvl: 'soon', go: 'coche' });
  S.car.items.forEach(it => {
    const st = carStatus(it);
    if (st.state === 'over' || st.state === 'soon') out.push({ ic: '🔧', title: it.name, sub: carLeftText(st), lvl: st.state, go: 'coche' });
  });
  const missing = S.car.items.filter(it => it.everyMonths && !it.lastDate && !it.dueDate);
  if (missing.length) out.push({ ic: '🚗', title: 'Faltan fechas del coche', sub: missing.map(i => i.name.replace(' (revisar)', '')).join(', '), lvl: 'soon', go: 'coche' });
  S.fechas.map(f => ({ f, o: nextOcc(f) })).filter(x => x.o.days <= 30).sort((a, b) => a.o.days - b.o.days)
    .forEach(({ f, o }) => out.push({
      ic: kindIcon(f.kind), title: fechaLabel(f, o),
      sub: inDays(o.days) + (f.kind === 'cumple' ? ' · ' + (f.ideas.length ? f.ideas.length + ' ' + plural(f.ideas.length, 'idea', 'ideas') + ' de regalo' : 'sin ideas de regalo aún') : ''),
      lvl: o.days <= 7 ? 'soon' : '', go: 'agenda'
    }));
  const late = S.tasks.filter(x => !x.done && x.date && x.date < t).length;
  if (late) out.push({ ic: '⏰', title: late + ' ' + plural(late, 'tarea atrasada', 'tareas atrasadas'), sub: 'Están en la lista de tareas de hoy.', lvl: 'over', go: 'hoy' });
  return out;
}

/* ---------- Alfred habla ---------- */
function greeting() {
  const h = new Date().getHours();
  const s = h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
  return s + ', ' + esc(S.settings.trato || 'señor');
}
function alfredMessage() {
  const t = today();
  const h = new Date().getHours();
  const lines = [];
  const pend = S.tasks.filter(x => !x.done && x.date === t).length;
  const late = S.tasks.filter(x => !x.done && x.date && x.date < t).length;

  if (h >= 21 || h < 4) {
    const hs = S.habits.filter(x => habitActive(x, t));
    const left = hs.filter(x => !hDone(x, t)).length;
    if (hs.length && left) lines.push('Le ' + plural(left, 'queda', 'quedan') + ' <b>' + left + ' ' + plural(left, 'hábito', 'hábitos') + '</b> por marcar. Aún está a tiempo; yo le espero.');
    else if (hs.length) lines.push(pick(['Todos los hábitos de hoy, hechos. Batman estaría orgulloso.', 'Día completo. Me permito servirle una ovación silenciosa.']));
  }
  if (pend) lines.push('Tiene <b>' + pend + ' ' + plural(pend, 'tarea', 'tareas') + '</b> para hoy.');
  else if (h < 21) lines.push(pick(['No hay tareas para hoy. Disfrútelo, que no suele durar.', 'Agenda despejada. Sospechosamente despejada.']));
  if (late) lines.push('Y ' + late + ' ' + plural(late, 'atrasada', 'atrasadas') + '. No se lo diré a nadie.');

  if (S.car.km == null) lines.push('Por cierto, aún no sé cuántos km tiene el coche. Cuando guste, en Coche.');
  else {
    const car = S.car.items.map(it => ({ it, st: carStatus(it) })).filter(x => x.st.state === 'over' || x.st.state === 'soon');
    const over = car.find(x => x.st.state === 'over');
    if (over) lines.push('El coche reclama atención: <b>' + esc(over.it.name.toLowerCase()) + '</b> está vencido.');
    else if (car.length) lines.push('<b>' + esc(car[0].it.name) + '</b>: ' + carLeftText(car[0].st).toLowerCase() + '. Yo no le insistiría… pero el coche sí.');
  }

  const next = S.fechas.map(f => ({ f, o: nextOcc(f) })).filter(x => x.o.days <= 14).sort((a, b) => a.o.days - b.o.days)[0];
  if (next) {
    const { f, o } = next;
    let s = o.days === 0 ? 'Hoy es el ' + (f.kind === 'cumple' ? 'cumpleaños de <b>' + esc(f.name) + '</b>' : '<b>' + esc(f.name) + '</b>') + '.'
      : 'Quedan <b>' + o.days + ' ' + plural(o.days, 'día', 'días') + '</b> para ' + (f.kind === 'cumple' ? 'el cumpleaños de ' + esc(f.name) : esc(f.name)) + '.';
    if (f.kind === 'cumple' && !f.ideas.length) s += ' Aún no hay ideas de regalo, por si acaso.';
    lines.push(s);
  }
  return lines.slice(0, 4).join(' ');
}

/* ---------- Anillo del día ---------- */
function fmtHM(h) { const m = Math.max(0, Math.round(h * 60)); return Math.floor(m / 60) + ' h ' + pad(m % 60) + ' min'; }
function ringHtml() {
  const now = new Date();
  const hrs = now.getHours() + now.getMinutes() / 60;
  const C = 2 * Math.PI * 52;
  let pct, phase, left;
  if (hrs < WAKE_HOUR) { pct = 0; phase = '😴 Hora de dormir'; left = fmtHM(WAKE_HOUR - hrs) + ' para despertar'; }
  else {
    pct = Math.min(100, (hrs - WAKE_HOUR) / (SLEEP_HOUR - WAKE_HOUR) * 100);
    phase = pct < 25 ? '☀️ Mañana' : pct < 50 ? '⚡ Mediodía' : pct < 75 ? '🔥 Tarde' : pct < 90 ? '⏳ Noche' : '🌙 Casi a dormir';
    left = fmtHM(SLEEP_HOUR - hrs) + ' de día por delante';
  }
  const clock = pad(now.getHours()) + ':' + pad(now.getMinutes());
  return '<div class="ring"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/>' +
    '<circle class="fill" cx="60" cy="60" r="52" transform="rotate(-90 60 60)" stroke-dasharray="' + C + '" stroke-dashoffset="' + (C * (1 - pct / 100)) + '"/></svg>' +
    '<div><div class="big">' + Math.round(pct) + '%</div><div class="phase">' + phase + ' · ' + clock + '</div><div class="left">' + left + '</div></div></div>';
}

/* ---------- Piezas reutilizables ---------- */
function habitRow(h, date) {
  const done = hDone(h, date);
  if (h.type === 'number') {
    const v = Number(hVal(h, date)) || 0;
    return '<div class="row ' + (done ? 'is-done' : '') + '">' +
      '<span class="box" data-act="toggleHabit" data-id="' + h.id + '" data-date="' + date + '">✓</span>' +
      '<span class="label" data-act="toggleHabit" data-id="' + h.id + '" data-date="' + date + '">' + esc(h.icon) + ' ' + esc(h.name) + '</span>' +
      '<div class="stepper"><button data-act="habitStep" data-d="-1" data-id="' + h.id + '" data-date="' + date + '">−</button>' +
      '<span class="val" data-act="habitSet" data-id="' + h.id + '" data-date="' + date + '" title="Escribir cantidad">' + num(v) + ' / ' + num(h.goal) + ' ' + esc(h.unit) + '</span>' +
      '<button data-act="habitStep" data-d="1" data-id="' + h.id + '" data-date="' + date + '">+</button></div></div>';
  }
  return '<div class="row ' + (done ? 'is-done' : '') + '">' +
    '<span class="box" data-act="toggleHabit" data-id="' + h.id + '" data-date="' + date + '">✓</span>' +
    '<span class="label" data-act="toggleHabit" data-id="' + h.id + '" data-date="' + date + '">' + esc(h.icon) + ' ' + esc(h.name) + '</span></div>';
}
function taskRow(x) {
  const t = today();
  let meta = '', late = false;
  if (x.date && x.date < t && !x.done) { meta = fmtShort(x.date); late = true; }
  else if (x.date && x.date !== t) meta = fmtShort(x.date);
  if (x.time) meta = (meta ? meta + ' · ' : '') + x.time;
  return '<div class="row ' + (x.done ? 'is-done' : '') + '">' +
    '<span class="box" data-act="toggleTask" data-id="' + x.id + '">✓</span>' +
    '<span class="label" data-act="editTask" data-id="' + x.id + '">' + esc(x.text) + '</span>' +
    (meta ? '<span class="meta ' + (late ? 'late' : '') + '">' + meta + '</span>' : '') +
    '<button class="icon-btn edit" data-act="editTask" data-id="' + x.id + '" title="Cambiar" aria-label="Cambiar tarea">✎</button>' +
    '<button class="icon-btn del" data-act="delTask" data-id="' + x.id + '" title="Borrar">×</button></div>';
}
function alertsHtml(list) {
  if (!list.length) return '<div class="empty">Nada pendiente. Todo en orden, ' + esc(S.settings.trato) + '.</div>';
  return list.map(a => '<a class="alert ' + a.lvl + '" href="#' + a.go + '"><span class="ic">' + a.ic + '</span><div>' +
    esc(a.title) + '<small>' + esc(a.sub) + '</small></div></a>').join('');
}
function weekBars() {
  let html = '<div class="bars">';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today(), -i);
    const p = dayHabitPct(d);
    const hgt = p == null ? 4 : Math.max(4, p);
    html += '<div class="b"><span class="pct">' + (p == null ? '–' : p + '%') + '</span>' +
      '<div class="fillbar ' + (p === 100 ? 'hi' : '') + '" style="height:' + hgt + '%"></div>' +
      '<span class="lbl">' + DOW[monIdx(d)] + '</span></div>';
  }
  return html + '</div>';
}

/* =========================================================
   Vistas
   ========================================================= */
let hoyMore = false;
// Lo siguiente: la próxima tarea con hora; si no hay, la primera pendiente.
function nextTask(open) {
  const t = today(), now = new Date().toTimeString().slice(0, 5);
  return open.find(x => x.date === t && x.time && x.time >= now) || open[0] || null;
}
function homeTop(tasks, habDone, habAll) {
  const open = tasks.filter(x => !x.done), n = nextTask(open);
  const w = typeof findWeek === 'function' ? findWeek(today()) : null;
  let ring = '';
  if (w) {
    const row = weekRows(fin().months[w.key])[w.i];
    const p = row.available > 0 ? Math.max(0, Math.min(100, row.left / row.available * 100)) : 0;
    ring = '<a class="ring-money" href="#finanzas" style="background:conic-gradient(var(--accent) 0 ' + p + '%, var(--card) ' + p + '%)"><span><b class="' + (row.left < 0 ? 'neg' : '') + '">' + money(row.left) + '</b><small>' + (row.left < 0 ? 'pasado esta semana' : 'quedan esta semana') + '</small></span></a>';
  }
  const amazon = typeof fin === 'function' && fin().pots.Amazon;
  const line = (go, name, value) => '<a class="line" href="#' + go + '"><span>' + name + '</span><b>' + value + '</b></a>';
  return (n ? '<a class="next" href="#agenda"><small>Lo siguiente' + (n.date < today() ? ' · atrasada' : n.time ? ' · ' + n.time : '') + '</small><b>' + esc(n.text) + '</b></a>'
    : '<div class="next"><small>Lo siguiente</small><b>Nada pendiente</b></div>') + ring +
    line('habitos', 'Hábitos', habDone + ' de ' + habAll) + line('agenda', 'Tareas', open.length) +
    (typeof fin === 'function' ? line('finanzas', 'Ahorro Amazon', amazon ? money(amazon.balance) : 'Sin saldo') : '');
}
function renderHoy() {
  const t = today();
  const hs = S.habits.filter(h => habitActive(h, t));
  const done = hs.filter(h => hDone(h, t)).length;
  const tasks = S.tasks.filter(x => x.date && x.date <= t && (!x.done || x.doneAt === t)).sort((a, b) => (a.done - b.done) || taskSort(a, b));
  const open = tasks.filter(x => !x.done).length;
  const top = '<div class="home"><header class="page-head"><div class="date">' + fmtLong(t) + '</div><h1>' + greeting() + '.</h1></header>' +
    homeTop(tasks, done, hs.length) +
    '<div class="home-btns">' + (typeof showBrief === 'function' ? '<button class="btn small ghost" data-act="briefShow">🔊 Que me ponga al día</button>' : '') +
    '<button class="btn small ghost" data-act="hoyMore">' + (hoyMore ? 'Ver menos' : 'Apuntar y ver más') + '</button></div></div>';
  if (!hoyMore) return top;
  return top + '<div class="alfred-msg">' + alfredMessage() + '</div>' +
    '<div class="grid">' +
    (typeof commandCard === 'function' ? commandCard() : '') +
    dayHabitsCard() +
    '<section class="card"><h3>Tareas de hoy <span class="count">' + open + '</span></h3>' +
    (tasks.length ? tasks.map(taskRow).join('') : '<div class="empty">Sin tareas para hoy.</div>') +
    '<form class="quick" data-form="quickTask"><input name="text" placeholder="Añadir tarea para hoy…" autocomplete="off"><button class="btn">+</button></form></section>' +
    '<section class="card"><h3>Avisos</h3>' + alertsHtml(buildAlerts()) + '</section>' +
    '<section class="card"><h3>Tu día</h3><div id="ringBox">' + ringHtml() + '</div></section>' +
    (typeof finHoyCard === 'function' ? finHoyCard() : '') +
    '<section class="card"><h3>Coche</h3><div class="km-big">' + (estKm() == null ? '—' : num(estKm())) + '<small>km estimados</small></div>' +
    '<div class="btn-row"><button class="btn small" data-act="carKm">Actualizar km</button><a class="btn small ghost" href="#coche">Ver revisiones</a></div></section>' +
    '<section class="card wide"><h3>Hábitos · últimos 7 días</h3>' + weekBars() + '</section>' +
    '</div>';
}

// Día de hábitos que se está viendo o corrigiendo (null = hoy).
let habDay = null, habMonth = null;
const selDay = () => (habDay && habDay < today() ? habDay : today());
const dayName = d => (d === today() ? 'hoy' : d === addDays(today(), -1) ? 'ayer' : fmtShort(d));
function dayHabitsCard(extra) {
  const d = selDay(), past = d !== today();
  const hs = S.habits.filter(h => habitActive(h, d));
  const done = hs.filter(h => hDone(h, d)).length;
  return '<section class="card' + (past ? ' c-past' : '') + (extra || '') + '"><h3>Hábitos de ' + dayName(d) + ' <span class="count">' + done + ' / ' + hs.length + '</span></h3>' +
    '<div class="day-nav"><button class="btn small ghost" data-act="habShift" data-d="-1">‹ Día anterior</button>' +
    '<b>' + fmtLong(d) + '</b><button class="btn small ghost" data-act="habShift" data-d="1"' + (past ? '' : ' disabled') + '>Siguiente ›</button></div>' +
    (past ? '<p class="note warn-note">Está corrigiendo un día pasado. <button class="link" data-act="habToday">Volver a hoy</button></p>' : '') +
    (hs.length ? hs.map(h => habitRow(h, d)).join('') : '<div class="empty">Ese día no toca ningún hábito.</div>') + '</section>';
}
function habitMonthCard() {
  const t = today(), d = selDay(), month = habMonth || d.slice(0, 8) + '01';
  const title = parseYmd(month).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  let html = '<section class="card"><h3>Elija un día <span class="count">' + title + '</span></h3>' +
    '<div class="day-nav"><button class="btn small ghost" data-act="habMonth" data-d="-1">‹ Mes anterior</button>' +
    '<button class="btn small ghost" data-act="habMonth" data-d="1"' + (month.slice(0, 7) < t.slice(0, 7) ? '' : ' disabled') + '>Siguiente ›</button></div>' +
    '<div class="cal">' + DOW.map(x => '<div class="dow">' + x + '</div>').join('') + '<div></div>'.repeat(monIdx(month));
  for (let day = month; day.slice(0, 7) === month.slice(0, 7); day = addDays(day, 1)) {
    const hs = S.habits.filter(h => habitActive(h, day)), n = hs.filter(h => hDone(h, day)).length;
    const future = day > t;
    const lvl = future || !n ? '' : n === hs.length ? ' full' : ' part';
    html += '<div class="d hd' + lvl + (future ? ' other' : '') + (day === d ? ' pick' : '') + (day === t ? ' today' : '') + '"' +
      (future ? '' : ' data-act="habPick" data-date="' + day + '"') + '>' + Number(day.slice(8)) + '<small>' + (future || !hs.length ? '' : n + '/' + hs.length) + '</small></div>';
  }
  return html + '</div><p class="note" style="margin:10px 0 0">Verde: día completo. Ámbar: a medias.</p></section>';
}

function heatmap(h) {
  const t = today();
  const weeks = 18;
  const start = addDays(t, -monIdx(t) - (weeks - 1) * 7);
  let html = '<div class="heat">';
  for (let w = 0; w < weeks; w++) {
    html += '<div class="col">';
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      let cls = 'cell';
      if (date > t) cls += ' future';
      else if (!habitActive(h, date)) cls += ' off';
      else if (h.type === 'number') {
        const r = (Number(hVal(h, date)) || 0) / h.goal;
        if (r >= 1) cls += ' l3'; else if (r >= 0.5) cls += ' l2'; else if (r > 0) cls += ' l1';
      } else if (hDone(h, date)) cls += ' l3';
      if (date === t) cls += ' today';
      const tip = fmtShort(date) + (h.type === 'number' ? ': ' + (Number(hVal(h, date)) || 0) + ' ' + h.unit : '');
      html += '<div class="' + cls + '" title="' + esc(tip) + '"' + (date > t ? '' : ' data-act="cellHabit" data-id="' + h.id + '" data-date="' + date + '"') + '></div>';
    }
    html += '</div>';
  }
  return html + '</div><div class="heat-legend"><span>Hace 4 meses</span><span>Hoy</span></div>';
}
function renderHabitos() {
  const daysTxt = h => h.days.length === 7 ? 'Todos los días' : h.days.map(i => DOW[i]).join(' · ');
  let html = '<header class="page-head head-row"><div><div class="date">Hábitos</div><h1>Sus costumbres</h1></div>' +
    '<button class="btn" data-act="newHabit">+ Nuevo hábito</button></header>' +
    '<p class="note">Si se le olvidó apuntar algo, toque el día en el calendario y márquelo. También vale tocar un cuadrito de cada hábito.</p>' +
    '<div class="grid">';
  if (S.habits.length) html += habitMonthCard() + dayHabitsCard();
  if (!S.habits.length) html += '<section class="card wide"><div class="empty">Aún no hay hábitos. Cree el primero.</div></section>';
  S.habits.forEach(h => {
    html += '<section class="card habit-card"><div class="hc-head"><span style="font-size:20px">' + esc(h.icon) + '</span>' +
      '<span class="hc-name">' + esc(h.name) + '</span>' +
      '<button class="icon-btn" data-act="editHabit" data-id="' + h.id + '" title="Editar">✎</button>' +
      '<button class="icon-btn del" data-act="delHabit" data-id="' + h.id + '" title="Borrar">×</button></div>' +
      '<div class="hc-stats"><span><b>' + streak(h) + '</b>días de racha</span><span><b>' + pctLast(h, 30) + '%</b>últimos 30 días</span>' +
      '<span>' + daysTxt(h) + (h.type === 'number' ? ' · meta ' + h.goal + ' ' + esc(h.unit) : '') + '</span></div>' +
      heatmap(h) + '</section>';
  });
  return html + '</div>';
}

let calMonth = today().slice(0, 8) + '01';
let calSel = today();
function renderAgenda() {
  const t = today();
  const first = parseYmd(calMonth);
  const mn = first.toLocaleDateString('es-ES', { month: 'long' });
  const monthName = mn.charAt(0).toUpperCase() + mn.slice(1) + ' ' + first.getFullYear();
  const start = addDays(calMonth, -monIdx(calMonth));
  let cal = '<div class="cal">' + DOW.map(d => '<div class="dow">' + d + '</div>').join('');
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    const other = d.slice(0, 7) !== calMonth.slice(0, 7);
    if (i >= 35 && other) break;
    const hasT = S.tasks.some(x => x.date === d);
    const hasF = S.fechas.some(f => f.md === d.slice(5));
    cal += '<div class="d' + (other ? ' other' : '') + (d === t ? ' today' : '') + (d === calSel ? ' sel' : '') + '" data-act="calPick" data-date="' + d + '">' +
      parseYmd(d).getDate() + '<span class="dots">' + (hasT ? '<i class="dot"></i>' : '') + (hasF ? '<i class="dot f"></i>' : '') + '</span></div>';
  }
  cal += '</div>';

  const dayTasks = S.tasks.filter(x => x.date === calSel).sort(taskSort);
  const dayF = S.fechas.filter(f => f.md === calSel.slice(5));
  const late = S.tasks.filter(x => !x.done && x.date && x.date < t).sort(taskSort);
  const future = S.tasks.filter(x => !x.done && x.date && x.date > t).sort(taskSort);
  const nodate = S.tasks.filter(x => !x.done && !x.date);
  const fechas = S.fechas.map(f => ({ f, o: nextOcc(f) })).sort((a, b) => a.o.days - b.o.days);

  return '<header class="page-head head-row"><div><div class="date">Agenda</div><h1>Tareas y fechas</h1></div>' +
    '<div class="btn-row"><button class="btn" data-act="newTask">+ Tarea</button><button class="btn ghost" data-act="newFecha">+ Fecha importante</button></div></header>' +
    '<div class="grid">' +
    (typeof commandCard === 'function' ? commandCard('agenda') : '') +
    '<section class="card"><div class="cal-head"><button class="icon-btn" data-act="calNav" data-d="-1">‹</button><span class="m">' + monthName + '</span>' +
    '<button class="icon-btn" data-act="calNav" data-d="1">›</button>' +
    (calSel !== t || calMonth.slice(0, 7) !== t.slice(0, 7) ? '<button class="btn ghost" data-act="calToday">Hoy</button>' : '') + '</div>' + cal + '</section>' +
    '<section class="card"><h3>' + fmtLong(calSel) + '</h3>' +
    dayF.map(f => { const o = nextOcc(f); return '<div class="alert"><span class="ic">' + kindIcon(f.kind) + '</span><div>' + esc(fechaLabel(f, o)) + '</div></div>'; }).join('') +
    (dayTasks.length ? dayTasks.map(taskRow).join('') : (dayF.length ? '' : '<div class="empty">Nada este día.</div>')) +
    '<form class="quick" data-form="dayTask"><input name="text" placeholder="Añadir tarea a este día…" autocomplete="off"><button class="btn">+</button></form>' +
    '<form class="quick" data-form="dayCumple"><input name="name" placeholder="🎂 Cumple de…" autocomplete="off"><button class="btn">+</button></form></section>' +
    '<section class="card"><h3>Pendientes</h3>' +
    (late.length ? '<div class="sub-h">Atrasadas</div>' + late.map(taskRow).join('') : '') +
    (future.length ? '<div class="sub-h">Próximas</div>' + future.map(taskRow).join('') : '') +
    (nodate.length ? '<div class="sub-h">Sin fecha</div>' + nodate.map(taskRow).join('') : '') +
    (!late.length && !future.length && !nodate.length ? '<div class="empty">No hay tareas pendientes.</div>' : '') +
    '<form class="quick" data-form="noDateTask"><input name="text" placeholder="Tarea sin fecha…" autocomplete="off"><button class="btn">+</button></form></section>' +
    '<section class="card"><h3>Fechas importantes</h3>' +
    (fechas.length ? fechas.map(({ f, o }) => {
      const cls = o.days <= 7 ? 'soon' : '';
      return '<div class="fecha"><div class="fecha-top"><span class="ic">' + kindIcon(f.kind) + '</span>' +
        '<span class="nm">' + esc(fechaLabel(f, o)) + '<small>' + fmtShort(o.date) + '</small></span>' +
        '<span class="pill ' + cls + '">' + inDays(o.days) + '</span>' +
        '<button class="icon-btn" data-act="editFecha" data-id="' + f.id + '" title="Editar">✎</button>' +
        '<button class="icon-btn del" data-act="delFecha" data-id="' + f.id + '" title="Borrar">×</button></div>' +
        (f.kind === 'cumple' || f.kind === 'aniversario' ? '<div class="ideas">' +
          f.ideas.map((idea, i) => '<span class="idea">🎁 ' + esc(idea) + '<button data-act="delIdea" data-id="' + f.id + '" data-i="' + i + '">×</button></span>').join('') +
          '<span class="idea add" data-act="addIdea" data-id="' + f.id + '">+ idea de regalo</span></div>' : '') +
        '</div>';
    }).join('') : '<div class="empty">Añada cumpleaños, aniversarios y otras fechas.</div>') +
    '</section></div>';
}

let expYear = new Date().getFullYear();
const EXP_CATS = ['Taller', 'Combustible', 'Seguro', 'Impuesto', 'ITV', 'Peajes y parking', 'Lavado', 'Otros'];
function renderCoche() {
  const car = S.car;
  const items = car.items.map(it => ({ it, st: carStatus(it) }));
  const order = { over: 0, soon: 1, ok: 2, unknown: 3 };
  items.sort((a, b) => order[a.st.state] - order[b.st.state]);
  const pillTxt = { over: 'Vencido', soon: 'Pronto', ok: 'Bien', unknown: 'Sin datos' };

  const exps = car.expenses.filter(e => e.date.startsWith(String(expYear))).sort((a, b) => b.date.localeCompare(a.date));
  const total = exps.reduce((s, e) => s + Number(e.amount), 0);
  const byCat = {};
  exps.forEach(e => { byCat[e.cat] = (byCat[e.cat] || 0) + Number(e.amount); });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const maxCat = cats.length ? cats[0][1] : 1;

  return '<header class="page-head head-row"><div><div class="date">Coche</div><h1>' + esc(car.name) + ' · ' + car.year + '</h1></div><button class="btn" data-act="carKm">Actualizar km</button></header>' +
    '<div class="grid">' +
    '<section class="card"><h3>Kilómetros</h3><div class="km-big">' + (car.km == null ? '—' : num(car.km)) + '<small>km</small></div>' +
    (car.km != null && estKm() !== car.km ? '<p class="note">Hoy, estimados: ≈ ' + num(estKm()) + ' km</p>' : '') +
    (car.kmLog.length ? '<p class="note">Última actualización: ' + fmtShortY(car.kmLog[car.kmLog.length - 1].date) + '</p>' : '<p class="note">Apunte los km actuales para que Alfred calcule los avisos.</p>') +
    '<form class="quick" data-form="km"><input name="km" type="number" inputmode="numeric" min="0" placeholder="Km actuales del cuentakilómetros" required><button class="btn">Guardar</button></form>' +
    '<p class="note" style="margin:14px 0 0">Uso semanal aproximado (km)</p>' +
    '<form class="quick" style="margin-top:6px" data-form="weekly"><input name="weekly" type="number" min="0" value="' + (car.weeklyKm || '') + '"><button class="btn ghost">Guardar</button></form></section>' +
    '<section class="card"><h3>Gastos ' + expYear + ' <span class="btn-row"><button class="icon-btn" data-act="expYear" data-d="-1">‹</button><button class="icon-btn" data-act="expYear" data-d="1">›</button></span></h3>' +
    '<div class="total-big">' + eur(total) + '</div>' +
    (cats.length ? cats.map(([c, v]) => '<div class="cat-row"><span class="cn">' + esc(c) + '</span><span class="cb"><div style="width:' + (v / maxCat * 100) + '%"></div></span><span class="cv">' + eur(v) + '</span></div>').join('') : '<div class="empty">Sin gastos este año.</div>') +
    '<div style="margin-top:12px"><button class="btn small" data-act="newExpense">+ Gasto</button></div>' +
    (exps.length ? '<div class="sub-h">Últimos gastos</div>' + exps.slice(0, 8).map(e =>
      '<div class="row"><span class="label">' + esc(e.cat) + (e.note ? ' · ' + esc(e.note) : '') + '</span><span class="meta">' + fmtShort(e.date) + '</span>' +
      '<span class="meta">' + eur(e.amount) + '</span><button class="icon-btn del" data-act="delExpense" data-id="' + e.id + '">×</button></div>').join('') : '') +
    '</section>' +
    cocheFondoCard() +
    planCard() +
    maintCard(items, pillTxt) + '</div>';
}
function maintCard(items, pillTxt) {
  if (!items) { const o = { over: 0, soon: 1, ok: 2, unknown: 3 }; items = S.car.items.map(it => ({ it, st: carStatus(it) })).sort((a, b) => o[a.st.state] - o[b.st.state]); }
  pillTxt = pillTxt || { over: 'Vencido', soon: 'Pronto', ok: 'Bien', unknown: 'Sin datos' };
  return '<section class="card wide"><h3>Mantenimiento <button class="btn small ghost" data-act="newItem">+ Añadir</button></h3>' +
    '<p class="note">Los plazos salen de su manual, de usted o de la ley. Los marcados «orientativo» salen de internet. Lo que llegue antes, km o tiempo, manda. Pulse ✎ para apuntar cada cuánto toca y cuándo se hizo por última vez.</p>' +
    items.map(({ it, st }) => {
      const every = [it.everyKm ? 'cada ' + num(it.everyKm) + ' km' : '', it.everyMonths ? (it.everyKm ? 'o ' : 'cada ') + (it.everyMonths % 12 === 0 ? it.everyMonths / 12 + ' ' + plural(it.everyMonths / 12, 'año', 'años') : it.everyMonths + ' meses') : ''].filter(Boolean).join(' ');
      const last = it.lastDate || it.lastKm != null ? 'Último: ' + [it.lastDate ? fmtShortY(it.lastDate) : '', it.lastKm != null ? num(it.lastKm) + ' km' : ''].filter(Boolean).join(' · ') : 'Sin datos del último cambio';
      return '<div class="maint"><div class="maint-top"><span class="nm">' + esc(it.name) + '<small>' + (every || (it.dueDate ? 'Toca en ' + it.dueDate.slice(0, 4) : 'Intervalo pendiente')) + ' · ' + last +
        (!it.everyKm && it.lastKm != null && estKm() != null ? ' · desde entonces ≈ ' + num(estKm() - it.lastKm) + ' km' : '') + '</small>' +
        (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</span>' +
        '<span class="pill ' + st.state + '">' + pillTxt[st.state] + '</span>' +
        '<button class="btn small" data-act="carDone" data-id="' + it.id + '">Hecho</button>' +
        '<button class="icon-btn" data-act="carEdit" data-id="' + it.id + '" title="Editar">✎</button>' +
        '<button class="icon-btn del" data-act="carDel" data-id="' + it.id + '" title="Borrar">×</button></div>' +
        (st.state !== 'unknown' ? '<div class="progress ' + st.state + '"><div style="width:' + Math.max(3, st.p * 100) + '%"></div></div><div class="left">' + carLeftText(st) + '</div>' : '') +
        '</div>';
    }).join('') + '</section>';
}

function renderAjustes() {
  return '<header class="page-head"><div class="date">Ajustes</div><h1>Preferencias</h1></header>' +
    '<div class="grid">' +
    (typeof salvoCard === 'function' ? salvoCard() : '') + (typeof cloudCard === 'function' ? cloudCard() : '') +
    (typeof voiceCard === 'function' ? voiceCard() : '') +
    (typeof temaCard === 'function' ? temaCard() : '') +
    '<section class="card"><h3>Cómo le llamo</h3><p class="note">Alfred le saluda así: "Buenos días, ' + esc(S.settings.trato) + '".</p>' +
    '<form class="quick" data-form="trato"><input name="trato" value="' + esc(S.settings.trato) + '" placeholder="señor, tu nombre…"><button class="btn">Guardar</button></form></section>' +
    (typeof avisosCard === 'function' ? avisosCard() : '') +
    '</div>';
}

/* =========================================================
   Router
   ========================================================= */
const VIEWS = { hoy: renderHoy, habitos: renderHabitos, agenda: renderAgenda, coche: renderCoche, ajustes: renderAjustes };
function currentView() { const v = location.hash.slice(1); return VIEWS[v] ? v : 'hoy'; }
function render() {
  const v = currentView();
  document.getElementById('view').innerHTML = VIEWS[v]();
  document.querySelectorAll('[data-view]').forEach(a => a.classList.toggle('active', a.dataset.view === v));
}
window.addEventListener('hashchange', () => { habDay = habMonth = null; render(); window.scrollTo(0, 0); });

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------- Modal ---------- */
let modalSubmit = null;
function openModal(title, body, onSubmit, submitLabel) {
  const m = document.getElementById('modal');
  m.innerHTML = '<form class="modal-box" id="modalForm"><h2>' + esc(title) + '</h2>' + body +
    '<div class="modal-actions"><button type="button" class="btn ghost" data-act="closeModal">Cancelar</button>' +
    '<button class="btn">' + (submitLabel || 'Guardar') + '</button></div></form>';
  m.classList.remove('hidden');
  modalSubmit = onSubmit;
  const firstInput = m.querySelector('input:not([type=checkbox]):not([type=hidden]), select');
  if (firstInput) setTimeout(() => firstInput.focus(), 30);
}
function closeModal() { document.getElementById('modal').classList.add('hidden'); modalSubmit = null; }
const field = (label, input, hint) => '<div class="field"><label>' + label + '</label>' + input + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
const inp = (name, val, attrs) => '<input class="input" name="' + name + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '>';

/* ---------- Casillas de dinero con sumas ---------- */
function amtNumber(s) {
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
}
const cleanAmt = v => String(v == null ? '' : v).replace(/[\s€]/g, '').replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/^=/, '');
// Calcula "25+12,50+3" sin usar eval. Devuelve NaN si no se entiende.
function evalAmt(v) {
  const s = cleanAmt(v);
  const tk = s.match(/[\d.,]+|[-+*/()]/g);
  if (!tk || tk.join('') !== s) return NaN;
  let i = 0;
  const factor = () => {
    const t = tk[i++];
    if (t === '-') return -factor();
    if (t === '+') return factor();
    if (t === '(') { const x = expr(); return tk[i++] === ')' ? x : NaN; }
    return t === undefined ? NaN : amtNumber(t);
  };
  const term = () => { let x = factor(); while (tk[i] === '*' || tk[i] === '/') { const op = tk[i++], y = factor(); x = op === '*' ? x * y : x / y; } return x; };
  const expr = () => { let x = term(); while (tk[i] === '+' || tk[i] === '-') { const op = tk[i++], y = term(); x = op === '+' ? x + y : x - y; } return x; };
  const r = expr();
  return i === tk.length && isFinite(r) ? Math.round(r * 100) / 100 : NaN;
}
const formulaOf = v => { const s = cleanAmt(v); return /[-+*/(]/.test(s.slice(1)) || s[0] === '(' ? s : null; };
function setAmount(obj, raw, key, fkey) {
  obj[key || 'amount'] = evalAmt(raw);
  const f = formulaOf(raw);
  if (f) obj[fkey || 'formula'] = f; else delete obj[fkey || 'formula'];
}
const amtText = (amount, formula) => formula || (amount == null ? '' : String(amount).replace('.', ','));
function calcText(v) {
  if (!formulaOf(v)) return '';
  const r = evalAmt(v);
  return isNaN(r) ? 'Suma sin terminar' : '= ' + eur(r);
}
function moneyInput(name, value, attrs) {
  return '<div class="money-box"><div class="money-row"><input class="input money" name="' + name + '" value="' + esc(value == null ? '' : value) + '" inputmode="decimal" autocomplete="off" ' + (attrs || '') + '>' +
    '<button type="button" class="plus" data-act="amtPlus" title="Sumar otra cifra">+</button></div><div class="calc">' + calcText(value) + '</div></div>';
}

/* ---------- Formularios de modal ---------- */
function habitForm(h) {
  h = h || { name: '', icon: '✨', type: 'check', goal: 1, unit: '', days: [0, 1, 2, 3, 4, 5, 6] };
  const days = '<div class="days-pick">' + DOW.map((d, i) => '<label><input type="checkbox" name="days" value="' + i + '"' + (h.days.includes(i) ? ' checked' : '') + '><span>' + d + '</span></label>').join('') + '</div>';
  return '<div class="field-row"><div class="field" style="flex:0 0 70px"><label>Icono</label>' + inp('icon', h.icon, 'maxlength="4"') + '</div>' +
    '<div class="field"><label>Nombre</label>' + inp('name', h.name, 'required placeholder="Ej.: Meditar 10 min"') + '</div></div>' +
    field('Tipo', '<select class="input" name="type"><option value="check"' + (h.type === 'check' ? ' selected' : '') + '>Sí / no</option><option value="number"' + (h.type === 'number' ? ' selected' : '') + '>Con número (vasos, páginas, minutos…)</option></select>') +
    '<div class="field-row"><div class="field"><label>Meta diaria</label>' + inp('goal', h.goal, 'type="number" min="1" step="any"') + '</div>' +
    '<div class="field"><label>Unidad</label>' + inp('unit', h.unit, 'placeholder="vasos"') + '</div>' +
    '<div class="field"><label>Botón +</label>' + inp('step', h.step || 1, 'type="number" min="1" step="any"') + '</div></div>' +
    '<p class="note" style="margin-top:-4px">Meta, unidad y botón + solo cuentan en hábitos "con número". El botón + suma esa cantidad (por ejemplo, 1.000 pasos). También puede tocar la cifra para escribirla.</p>' +
    field('Qué días toca', days);
}
function readHabit(fd) {
  const days = fd.getAll('days').map(Number);
  return {
    name: String(fd.get('name')).trim(), icon: String(fd.get('icon')).trim() || '✨',
    type: fd.get('type'), goal: Math.max(1, Number(fd.get('goal')) || 1), unit: String(fd.get('unit')).trim(),
    step: Math.max(1, Number(fd.get('step')) || 1),
    days: days.length ? days : [0, 1, 2, 3, 4, 5, 6]
  };
}
function taskForm(x) {
  x = x || { text: '', date: '', time: '' };
  return field('Tarea o recordatorio', inp('text', x.text, 'required')) +
    '<div class="field-row">' + field('Fecha (opcional)', inp('date', x.date, 'type="date"')) + field('Hora (opcional)', inp('time', x.time, 'type="time"')) + '</div>' +
    '<p class="note">Con fecha y hora, Alfred le avisa en ese momento.</p>';
}
function fechaForm(f) {
  f = f || { name: '', kind: 'cumple', md: '', year: null };
  const dateVal = f.md ? (f.year || 2000) + '-' + f.md : '';
  return field('Tipo', '<select class="input" name="kind"><option value="cumple"' + (f.kind === 'cumple' ? ' selected' : '') + '>🎂 Cumpleaños</option>' +
    '<option value="aniversario"' + (f.kind === 'aniversario' ? ' selected' : '') + '>💛 Aniversario (pareja…)</option>' +
    '<option value="otra"' + (f.kind === 'otra' ? ' selected' : '') + '>⭐ Otra fecha</option></select>') +
    field('Nombre', inp('name', f.name, 'required placeholder="Ej.: Laura / Aniversario con…"')) +
    field('Fecha', inp('date', dateVal, 'type="date" required')) +
    '<label class="note" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="knowYear"' + (f.md && !f.year ? '' : ' checked') + '> Sé el año (para calcular la edad o los años juntos)</label>';
}
function readFecha(fd) {
  const d = String(fd.get('date'));
  return { name: String(fd.get('name')).trim(), kind: fd.get('kind'), md: d.slice(5), year: fd.get('knowYear') ? Number(d.slice(0, 4)) : null };
}
function itemForm(it) {
  it = it || { name: '', everyKm: '', everyMonths: '', lastKm: '', lastDate: '' };
  return field('Nombre', inp('name', it.name, 'required')) +
    '<div class="field-row">' + field('Cada (km)', inp('everyKm', it.everyKm, 'type="number" min="0" placeholder="vacío = no aplica"')) +
    field('Cada (meses)', inp('everyMonths', it.everyMonths, 'type="number" min="0" placeholder="vacío = no aplica"')) + '</div>' +
    '<div class="field-row">' + field('Última vez (fecha)', inp('lastDate', it.lastDate, 'type="date"')) +
    field('Última vez (km)', inp('lastKm', it.lastKm, 'type="number" min="0"')) + '</div>' +
    field('Fecha límite fija (opcional)', inp('dueDate', it.dueDate, 'type="date"'), 'Por ejemplo, la fecha de la pegatina de la ITV.');
}
const numOrNull = v => (v === '' || v == null ? null : Number(v));

/* =========================================================
   Acciones (clics)
   ========================================================= */
// Guarda los km. Si son menos, o muchos más de golpe, pregunta antes.
async function guardaKm(km) {
  const antes = S.car.km;
  if (antes != null && km < antes && !await pregunta('Es menos que lo apuntado (' + num(antes) + ' km).\n¿Guardar igualmente?', { si: 'Guardar' })) return false;
  if (antes != null && km - antes > 20000 && !await pregunta('Son ' + num(km - antes) + ' km más de golpe.\n¿Está bien?', { si: 'Está bien' })) return false;
  S.car.km = km; S.car.kmLog.push({ date: today(), km }); save(); render();
  toast(antes != null && km > antes ? 'Ha hecho ' + num(km - antes) + ' km más.' : 'Km guardados');
  return true;
}
const ACTIONS = {
  closeModal,
  hoyMore() { hoyMore = !hoyMore; render(); },
  toggleHabit(el) {
    const h = habitById(el.dataset.id); const d = el.dataset.date;
    if (h.type === 'number') setHVal(h, d, hDone(h, d) ? 0 : h.goal);
    else setHVal(h, d, !hDone(h, d));
    render();
  },
  habitStep(el) {
    const h = habitById(el.dataset.id); const d = el.dataset.date;
    const v = Math.max(0, (Number(hVal(h, d)) || 0) + Number(el.dataset.d) * (h.step || 1));
    setHVal(h, d, v); render();
  },
  habitSet(el) { ACTIONS.cellHabit(el); },
  async cellHabit(el) {
    const h = habitById(el.dataset.id); const d = el.dataset.date;
    if (h.type === 'number') {
      const v = await escribe(h.name + ', ' + fmtShort(d) + '\n¿Cuántos ' + h.unit + '?', num(Number(hVal(h, d)) || 0), { numero: true });
      if (v === null) return;
      setHVal(h, d, Math.max(0, Number(v.replace(/[.\s]/g, '').replace(',', '.')) || 0));
    } else setHVal(h, d, !hDone(h, d));
    render();
  },
  newHabit() {
    openModal('Nuevo hábito', habitForm(), fd => {
      const h = readHabit(fd); if (!h.name) return false;
      S.habits.push(Object.assign({ id: uid(), createdAt: today() }, h)); save(); render(); toast('Hábito creado');
    });
  },
  editHabit(el) {
    const h = habitById(el.dataset.id);
    openModal('Editar hábito', habitForm(h), fd => { Object.assign(h, readHabit(fd)); save(); render(); });
  },
  async delHabit(el) {
    const h = habitById(el.dataset.id);
    if (!await pregunta('¿Borrar el hábito «' + h.name + '» y todo su historial?', { si: 'Borrar', malo: true })) return;
    S.habits = S.habits.filter(x => x !== h);
    Object.values(S.habitLog).forEach(day => delete day[h.id]);
    save(); render();
  },
  toggleTask(el) {
    const x = S.tasks.find(t => t.id === el.dataset.id);
    x.done = !x.done; x.doneAt = x.done ? today() : null; save(); render();
  },
  delTask(el) { S.tasks = S.tasks.filter(t => t.id !== el.dataset.id); save(); render(); },
  editTask(el) {
    const x = S.tasks.find(t => t.id === el.dataset.id);
    openModal('Editar tarea', taskForm(x), fd => {
      x.text = String(fd.get('text')).trim() || x.text; x.date = fd.get('date') || null; x.time = fd.get('time') || null; save(); render();
    });
  },
  newTask() {
    openModal('Nueva tarea', taskForm({ text: '', date: calSel, time: '' }), fd => {
      const text = String(fd.get('text')).trim(); if (!text) return false;
      S.tasks.push({ id: uid(), text, date: fd.get('date') || null, time: fd.get('time') || null, done: false, doneAt: null }); save(); render(); toast('Tarea guardada');
    });
  },
  calNav(el) { calMonth = addMonths(calMonth, Number(el.dataset.d)); render(); },
  calToday() { calSel = today(); calMonth = calSel.slice(0, 8) + '01'; render(); },
  calPick(el) { calSel = el.dataset.date; if (calSel.slice(0, 7) !== calMonth.slice(0, 7)) calMonth = calSel.slice(0, 8) + '01'; render(); },
  newFecha() {
    openModal('Nueva fecha importante', fechaForm(), fd => {
      const f = readFecha(fd); if (!f.name || f.md.length !== 5) return false;
      S.fechas.push(Object.assign({ id: uid(), ideas: [] }, f)); save(); render(); toast('Fecha guardada');
    });
  },
  editFecha(el) {
    const f = S.fechas.find(x => x.id === el.dataset.id);
    openModal('Editar fecha', fechaForm(f), fd => { const n = readFecha(fd); if (!n.name || n.md.length !== 5) return false; Object.assign(f, n); save(); render(); });
  },
  delFecha(el) {
    const f = S.fechas.find(x => x.id === el.dataset.id);
    S.fechas = S.fechas.filter(x => x !== f); save(); render();
    conVuelta('Borrado: ' + f.name, () => S.fechas.push(f));
  },
  async addIdea(el) {
    const f = S.fechas.find(x => x.id === el.dataset.id);
    const v = await escribe('Idea de regalo para ' + f.name);
    if (v && v.trim()) { f.ideas.push(v.trim()); save(); render(); }
  },
  delIdea(el) {
    const f = S.fechas.find(x => x.id === el.dataset.id);
    const i = Number(el.dataset.i), [v] = f.ideas.splice(i, 1); save(); render();
    conVuelta('Idea borrada: ' + v, () => { const g = S.fechas.find(x => x.id === f.id); if (g) g.ideas.splice(i, 0, v); });
  },
  amtPlus(el) {
    const box = el.closest('.money-box'), i = box.querySelector('input');
    if (i.value && !/[-+*/(]$/.test(i.value.trim())) i.value = i.value.trim() + '+';
    box.querySelector('.calc').textContent = calcText(i.value); i.focus();
  },
  habShift(el) { const d = addDays(selDay(), Number(el.dataset.d)); habDay = d < today() ? d : null; habMonth = null; render(); },
  habToday() { habDay = null; habMonth = null; render(); },
  habPick(el) { habDay = el.dataset.date; render(); },
  habMonth(el) { habMonth = addMonths(habMonth || selDay().slice(0, 8) + '01', Number(el.dataset.d)); render(); },
  carKm() {
    openModal('Actualizar km del coche',
      field('Km que marca el cuentakilómetros', inp('km', '', 'type="number" inputmode="numeric" min="0" required placeholder="' + (S.car.km == null ? '' : 'Último apuntado: ' + S.car.km) + '"')),
      fd => {
        const km = Math.round(Number(fd.get('km')));
        if (!(km > 0)) return false;
        guardaKm(km);
      });
  },
  carDone(el) {
    const it = S.car.items.find(x => x.id === el.dataset.id);
    openModal(it.name + ' — hecho',
      '<div class="field-row">' + field('Fecha', inp('date', today(), 'type="date" required')) + field('Km', inp('km', '', 'type="number" min="0" placeholder="≈ ' + (estKm() == null ? '' : estKm()) + '"'), 'Mírelos en el cuentakilómetros.') + '</div>' +
      field('Coste (opcional)', moneyInput('cost', '', 'placeholder="€ o una suma: 40+25"'), 'Si lo pone, se apunta en Gastos como "Taller".') + carSourceField(),
      fd => {
        const rawCost = String(fd.get('cost')).trim(), cost = evalAmt(rawCost);
        if (rawCost && !(cost >= 0)) { toast('El coste no se entiende'); return false; }
        if (cost > 0 && !carSourceOk(fd.get('source'), fd.get('date'))) return false;
        it.lastDate = fd.get('date'); it.lastKm = numOrNull(fd.get('km')); delete it.dueDate;
        if (it.lastKm != null && (S.car.km == null || it.lastKm > S.car.km)) { S.car.km = it.lastKm; S.car.kmLog.push({ date: it.lastDate, km: it.lastKm }); }
        if (cost > 0) addCarCost(fd.get('source'), { date: it.lastDate, cat: 'Taller', amount: cost, formula: formulaOf(rawCost) || undefined, note: it.name });
        save(); render(); toast('Apuntado. El coche se lo agradece.');
      }, 'Apuntar');
  },
  carEdit(el) {
    const it = S.car.items.find(x => x.id === el.dataset.id);
    openModal('Editar mantenimiento', itemForm(it), fd => {
      it.name = String(fd.get('name')).trim() || it.name;
      const km = numOrNull(fd.get('everyKm')) || null, months = numOrNull(fd.get('everyMonths')) || null;
      if (km !== it.everyKm || months !== it.everyMonths) delete it.orient;
      it.everyKm = km; it.everyMonths = months;
      if (fd.get('dueDate')) it.dueDate = fd.get('dueDate'); else delete it.dueDate;
      it.lastDate = fd.get('lastDate') || null; it.lastKm = numOrNull(fd.get('lastKm'));
      save(); render();
    });
  },
  newItem() {
    openModal('Nuevo mantenimiento', itemForm(), fd => {
      const name = String(fd.get('name')).trim(); if (!name) return false;
      S.car.items.push({ id: uid(), name, everyKm: numOrNull(fd.get('everyKm')) || null, everyMonths: numOrNull(fd.get('everyMonths')) || null, lastDate: fd.get('lastDate') || null, lastKm: numOrNull(fd.get('lastKm')), dueDate: fd.get('dueDate') || undefined, note: '' });
      save(); render();
    });
  },
  carDel(el) {
    const it = S.car.items.find(x => x.id === el.dataset.id);
    const i = S.car.items.indexOf(it);
    S.car.items = S.car.items.filter(x => x !== it); save(); render();
    conVuelta('Borrado: ' + it.name, () => S.car.items.splice(i, 0, it));
  },
  newExpense() {
    openModal('Nuevo gasto del coche',
      '<div class="field-row">' + field('Fecha', inp('date', today(), 'type="date" required')) + field('Importe (€)', moneyInput('amount', '', 'required')) + '</div>' +
      field('Categoría', '<select class="input" name="cat">' + EXP_CATS.map(c => '<option>' + c + '</option>').join('') + '</select>') +
      field('Nota (opcional)', inp('note', '', 'placeholder="Ej.: gasoil Repsol"')) + carSourceField(),
      fd => {
        const raw = fd.get('amount'), amount = evalAmt(raw); if (!(amount > 0)) { toast('Importe no válido'); return false; }
        if (!carSourceOk(fd.get('source'), fd.get('date'))) return false;
        addCarCost(fd.get('source'), { date: fd.get('date'), cat: fd.get('cat'), amount, formula: formulaOf(raw) || undefined, note: String(fd.get('note')).trim() });
        expYear = Number(String(fd.get('date')).slice(0, 4)); save(); render(); toast('Gasto apuntado');
      });
  },
  delExpense(el) {
    const e = S.car.expenses.find(x => x.id === el.dataset.id); if (!e) return;
    const hoja = () => ((typeof cuC === 'function' && cuC().base) || {}).coche || {}, estaba = e.id in hoja();
    if (e.fondo) carFondo(e.fondo * -1, true);
    S.car.expenses = S.car.expenses.filter(x => x.id !== e.id); save(); render();
    conVuelta('Borrado: ' + (e.note || e.cat || 'gasto') + ', ' + eur(e.amount), () => {
      if (e.fondo) carFondo(e.fondo, true);
      if (estaba && !(e.id in hoja())) e.sh = null; // la hoja ya quitó su fila: se escribe otra
      S.car.expenses.push(e);
    });
  },
  expYear(el) { expYear += Number(el.dataset.d); render(); },
  exportData() {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'alfred-copia-' + today() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    S.settings.archivo = today(); save(); render(); toast('Copia descargada');
  },
};
// Borrar con vuelta atrás: seis segundos para deshacer. El recuadro lo pone vivo.js.
const conVuelta = (texto, fn) => { if (typeof V !== 'undefined') V.deshacer(texto, fn); };

/* =========================================================
   Formularios en página
   ========================================================= */
const FORMS = {
  quickTask(fd) {
    const text = String(fd.get('text')).trim(); if (!text) return;
    S.tasks.push({ id: uid(), text, date: today(), time: null, done: false, doneAt: null }); save(); render();
    const i = document.querySelector('[data-form="quickTask"] input'); if (i) i.focus();
  },
  dayTask(fd) {
    const text = String(fd.get('text')).trim(); if (!text) return;
    S.tasks.push({ id: uid(), text, date: calSel, time: null, done: false, doneAt: null }); save(); render();
  },
  dayCumple(fd) {
    const name = String(fd.get('name')).trim(); if (!name) return;
    S.fechas.push({ id: uid(), name, kind: 'cumple', md: calSel.slice(5), year: null, ideas: [] }); save(); render(); toast('Cumpleaños apuntado.');
  },
  noDateTask(fd) {
    const text = String(fd.get('text')).trim(); if (!text) return;
    S.tasks.push({ id: uid(), text, date: null, time: null, done: false, doneAt: null }); save(); render();
  },
  km(fd) {
    const km = Math.round(Number(fd.get('km')));
    if (!(km >= 0)) return;
    guardaKm(km);
  },
  weekly(fd) {
    const w = Math.max(0, Math.round(Number(fd.get('weekly')) || 0));
    S.car.weeklyKm = w; save(); render(); toast('Uso semanal guardado');
  },
  trato(fd) {
    S.settings.trato = String(fd.get('trato')).trim() || 'señor'; save(); render(); toast('A sus órdenes, ' + S.settings.trato);
  }
};

/* ---------- Eventos ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && ACTIONS[el.dataset.act]) { e.preventDefault(); ACTIONS[el.dataset.act](el, e); return; }
  if (e.target.id === 'modal') closeModal();
});
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.id === 'modalForm') {
    e.preventDefault();
    if (modalSubmit && modalSubmit(new FormData(f)) !== false) closeModal();
    return;
  }
  if (f.dataset.form && FORMS[f.dataset.form]) { e.preventDefault(); FORMS[f.dataset.form](new FormData(f), f); }
});
document.addEventListener('input', e => {
  if (!e.target.classList || !e.target.classList.contains('money')) return;
  e.target.closest('.money-box').querySelector('.calc').textContent = calcText(e.target.value);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('change', e => {
  if (e.target.id !== 'importFile' || !e.target.files[0]) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || !Array.isArray(data.habits) || !data.car) throw new Error('formato');
      if (!await pregunta('¿Sustituir los datos actuales por los de la copia?', { si: 'Sustituir', malo: true })) return;
      S = migrate(Object.assign(defaults(), data, { seedV: data.seedV || 1 })); save(); render(); toast('Copia restaurada');
    } catch (err) { dice('Ese archivo no parece una copia de Alfred.'); }
  };
  reader.readAsText(e.target.files[0]);
});

/* ---------- Arranque ---------- */
render();
setInterval(() => {
  const box = document.getElementById('ringBox');
  if (box) box.innerHTML = ringHtml();
}, 60 * 1000);
