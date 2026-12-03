'use strict';
/* =========================================================
   Alfred — Saludo al abrir la app cada día
   Voz grabada con frases fijas (carpeta voz/). Los nombres y las
   cifras no se leen: salen en pantalla junto a cada frase.
   ========================================================= */
const BRIEF_KEY = 'alfred_brief_day';

const euros = n => Math.round(Math.abs(n)) + ' €';

// Media gastada en las últimas semanas ya terminadas y con gastos.
function pastWeekAvg(t) {
  const done = [];
  finKeys().forEach(k => {
    const m = fin().months[k];
    weekRows(m).forEach(w => { if (addDays(w.start, 6) < t && w.spent > 0) done.push({ start: w.start, spent: w.spent }); });
  });
  const last = done.sort((a, b) => a.start.localeCompare(b.start)).slice(-4);
  return last.length ? sum(last, w => w.spent) / last.length : null;
}
function moneyScene(t) {
  if (typeof findWeek !== 'function') return null;
  const at = findWeek(t);
  if (!at) return null;
  const w = weekRows(fin().months[at.key])[at.i];
  const day = diffDays(w.start, t) + 1;
  const fast = w.left >= 0 && w.available > 0 && w.spent > w.available * (day / 7) + 8;
  const avg = pastWeekAvg(t);
  const items = ['Gastado: ' + euros(w.spent)];
  if (avg != null) items.push('Media de sus últimas semanas: ' + euros(avg));
  if (fast) items.push('Vamos algo deprisa');
  return {
    clip: w.left < 0 ? 'dinero-neg' : fast ? null : 'dinero-ok', // no decir «en orden» si va deprisa
    icon: w.left < 0 ? '📉' : '💶', big: (w.left < 0 ? '−' : '') + euros(w.left), small: w.left < 0 ? 'pasado esta semana' : 'le quedan esta semana',
    items, fill: w.available > 0 ? Math.min(1, w.spent / w.available) : 1, tone: w.left < 0 ? 'over' : 'ok'
  };
}
function briefScript() {
  const t = today(), h = new Date().getHours(), out = [];
  const add = (clip, icon, big, small, more) => out.push(Object.assign({ clip, icon, big: big || '', small: small || '', items: [] }, more));
  const part = h >= 6 && h < 14 ? ['manana', 'Buenos días'] : h >= 14 && h < 21 ? ['tarde', 'Buenas tardes'] : ['noche', 'Buenas noches'];
  const sun = h >= 6 && h < 21 ? '☀️' : '🌙';
  add(part[0], sun, part[1], fmtLong(t));
  add('intro', sun, part[1], fmtLong(t));

  const open = S.tasks.filter(x => !x.done && x.date && x.date <= t).sort(taskSort);
  const n = open.length;
  const names = open.slice(0, 5).map(x => (x.time ? x.time + ' · ' : '') + x.text + (x.date < t ? ' (atrasada)' : ''));
  if (n > 5) names.push('y ' + (n - 5) + ' más');
  add(n > 10 ? 'tareas-mas' : 'tareas-' + n, n ? '📝' : '🌿', String(n), n === 1 ? 'tarea' : 'tareas', { items: names });

  const dates = S.fechas.map(f => ({ f, o: nextOcc(f) })).filter(x => x.o.days <= 7).sort((a, b) => a.o.days - b.o.days);
  if (dates.length) {
    const first = dates[0];
    add(first.o.days === 0 ? 'fecha-hoy' : 'fecha-pronto', first.f.kind === 'cumple' ? '🎂' : '💛', first.f.name, inDays(first.o.days),
      { items: dates.slice(0, 3).map(x => (x.f.kind === 'cumple' ? 'Cumpleaños de ' : x.f.kind === 'aniversario' ? 'Aniversario: ' : '') + x.f.name + ' · ' + inDays(x.o.days)) });
  }

  const y = addDays(t, -1);
  const missed = S.habits.filter(x => x.createdAt <= y && habitActive(x, y) && !hDone(x, y)).length;
  // Los nombres de los hábitos no salen aquí: puede haber gente delante.
  if (missed) add('ayer', '✅', String(missed), missed === 1 ? 'hábito de ayer sin marcar' : 'hábitos de ayer sin marcar');

  // El coche: solo lo que está al caer; lo ya vencido se recuerda los lunes.
  const car = S.car.items.map(it => ({ it, st: carStatus(it) })).filter(x => x.st.state === 'soon' || (x.st.state === 'over' && monIdx(t) === 0));
  if (car.length) add('coche', '🚗', 'Coche', 'revisión', { items: car.slice(0, 3).map(x => x.it.name.replace(/ \(revisar\)/, '')) });

  const money = moneyScene(t);
  if (money) out.push(money);

  // Al final queda en pantalla un resumen para leerlo con calma.
  const tiles = out.slice(2);
  add('cierre', '🤝', 'A su servicio', '', { tiles });
  return out;
}

/* ---------- Voz grabada ---------- */
let voiceRun = 0, speaking = false, player = null, waitTimer = null;
const audioEl = () => player || (player = new Audio()); // uno solo: así el iPhone lo deja seguir
function setSpeaking(on) {
  speaking = on;
  const el = document.getElementById('brief');
  if (el && el.classList) el.classList.toggle('speaking', on);
}
const chips = a => (a.length ? '<ul class="sc-list">' + a.map((x, i) => '<li style="--n:' + i + '">' + esc(x) + '</li>').join('') + '</ul>' : '');
function sceneHtml(s) {
  const tiles = s.tiles && s.tiles.length
    ? '<div class="sc-grid">' + s.tiles.map(x => '<div class="sc-tile' + (x.tone ? ' ' + x.tone : '') + '"><span>' + x.icon + '</span><b>' + esc(x.big) + '</b><small>' + esc(x.small) + '</small>' + chips(x.items) + '</div>').join('') + '</div>'
    : '';
  return '<div class="sc' + (s.tone ? ' ' + s.tone : '') + '"><span class="sc-ic">' + s.icon + '</span><b>' + esc(s.big) + '</b><small>' + esc(s.small) + '</small>' +
    (s.fill != null ? '<span class="sc-bar"><i style="--w:' + Math.round(s.fill * 100) + '%"></i></span>' : '') + chips(s.items || []) + tiles + '</div>';
}
function showScene(s) {
  const el = document.getElementById('scene');
  if (el) el.innerHTML = sceneHtml(s);
}
const hint = text => { const el = document.getElementById('briefHint'); if (el) el.textContent = text; };
function stopVoice() {
  voiceRun++;
  clearTimeout(waitTimer);
  if (player) { player.onended = player.onerror = null; player.pause(); }
  setSpeaking(false);
}
// Debe llamarse directamente desde un toque para que el iPhone deje sonar.
function speak(scenes) {
  stopVoice();
  const run = voiceRun, a = audioEl();
  hint('');
  const next = i => {
    if (run !== voiceRun) return;
    if (i >= scenes.length) return setSpeaking(false);
    const s = scenes[i];
    showScene(s);
    // Pausa natural; algo más larga si hay una lista que mirar.
    const done = () => {
      if (run !== voiceRun) return;
      a.onended = a.onerror = null;
      if (i === scenes.length - 1) return setSpeaking(false);
      waitTimer = setTimeout(() => next(i + 1), s.items && s.items.length ? 1500 : 220);
    };
    if (!s.clip) { waitTimer = setTimeout(() => next(i + 1), 2800); return; }
    a.onended = a.onerror = done;
    a.src = 'voz/' + s.clip + '.mp3';
    setSpeaking(true);
    const p = a.play();
    if (p && p.catch) p.catch(e => {
      if (run !== voiceRun || !e || e.name !== 'NotAllowedError') return;
      stopVoice();
      showScene(scenes[scenes.length - 1]);
      hint('Toque en cualquier parte para escucharme.');
    });
  };
  next(0);
}
// Frase corta suelta (confirmaciones).
function playClips(names) {
  stopVoice();
  const a = audioEl();
  a.src = 'voz/' + names[0] + '.mp3';
  const p = a.play();
  if (p && p.catch) p.catch(() => {});
}

function closeBrief() { stopVoice(); const el = document.getElementById('brief'); if (el) el.remove(); }
function showBrief() {
  closeBrief();
  const scenes = briefScript();
  const el = document.createElement('div');
  el.id = 'brief'; el.className = 'modal';
  el.innerHTML = '<div class="modal-box brief-box" data-act="briefPlay"><div class="orb"><i></i><i></i><i></i><span>A</span></div>' +
    '<div class="eq">' + Array.from({ length: 21 }, (_, i) => '<i style="--d:' + (i * 7 % 11) / 12 + 's;--h:' + (10 + i * 13 % 23) + 'px"></i>').join('') + '</div>' +
    '<div id="scene" class="scene"></div><p class="note" id="briefHint"></p>' +
    '<div class="modal-actions"><button class="btn ghost" data-act="briefClose">Cerrar</button><button class="btn" data-act="briefRepeat">↻ Repetir</button></div></div>';
  document.body.appendChild(el);
  localStorage.setItem(BRIEF_KEY, today());
  speak(scenes); // si el navegador no deja sonar solo, basta un toque
}
function briefIfNewDay() { if (localStorage.getItem(BRIEF_KEY) !== today()) showBrief(); }
function voiceCard() {
  const trato = S.settings.trato || 'señor';
  return '<section class="card"><h3>Voz de Alfred</h3><p class="note">Voz grabada en español de España. Dice frases fijas; sus tareas y cifras salen en pantalla.' +
    (trato.toLowerCase() === 'señor' ? '' : '<br>La voz grabada dice siempre «señor».') + '</p><button class="btn small" data-act="voiceTest">▶ Probar</button></section>';
}
Object.assign(ACTIONS, {
  voiceTest() { playClips(['manana']); },
  briefShow() { showBrief(); },
  briefPlay() { if (!speaking) speak(briefScript()); },
  briefRepeat() { speak(briefScript()); },
  briefClose() { closeBrief(); }
});
