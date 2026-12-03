'use strict';
/* =========================================================
   Alfred — Órdenes habladas o escritas
   Entiende frases sencillas sin IA y sin coste. Siempre pide confirmar.
   ========================================================= */
const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['lunes', 'martes', 'mi[eé]rcoles', 'jueves', 'viernes', 's[aá]bado', 'domingo']; // lunes = 0

const tidy = s => s.replace(/\s+/g, ' ').replace(/^[\s,.:;]+|[\s,.:;]+$/g, '');
const capital = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function validDate(y, m, d) {
  const s = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const x = parseYmd(s);
  return x.getMonth() === m - 1 && x.getDate() === d ? s : null;
}
function takeTime(s) {
  const re = /(^|\s)a las? (\d{1,2})(?:[:.h](\d{2})| y (media|cuarto))?(?: ?h(?:oras)?(?=\s|$))?( de la mañana| de la tarde| de la noche)?/i;
  const m = s.match(re);
  if (!m) return { time: null, rest: s };
  let h = Number(m[2]);
  const min = m[3] ? Number(m[3]) : m[4] ? (m[4].toLowerCase() === 'media' ? 30 : 15) : 0;
  if (m[5] && /tarde|noche/i.test(m[5]) && h < 12) h += 12;
  if (h > 23 || min > 59) return { time: null, rest: s };
  return { time: String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0'), rest: s.replace(re, ' ') };
}
function takeDate(s, base) {
  const y = Number(base.slice(0, 4)), mo = Number(base.slice(5, 7));
  const cut = (re, date) => ({ date, rest: s.replace(re, ' ') });
  let re, m;
  re = /(^|\s)pasado mañana(?=\s|[,.]|$)/i;
  if (re.test(s)) return cut(re, addDays(base, 2));
  re = new RegExp('(^|\\s)(?:el )?(?:d[ií]a )?(\\d{1,2}) de (' + MONTH_NAMES.join('|') + ')(?: de (\\d{4}))?', 'i');
  if ((m = s.match(re))) {
    const month = MONTH_NAMES.indexOf(m[3].toLowerCase()) + 1;
    let date = validDate(m[4] ? Number(m[4]) : y, month, Number(m[2]));
    if (date && !m[4] && date < base) date = validDate(y + 1, month, Number(m[2]));
    if (date) return cut(re, date);
  }
  re = /(^|\s)(?:el )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/i;
  if ((m = s.match(re))) {
    let date = validDate(m[4] ? Number(m[4]) : y, Number(m[3]), Number(m[2]));
    if (date && !m[4] && date < base) date = validDate(y + 1, Number(m[3]), Number(m[2]));
    if (date) return cut(re, date);
  }
  re = /(^|\s)en (\d{1,3}) d[ií]as?(?=\s|[,.]|$)/i;
  if ((m = s.match(re))) return cut(re, addDays(base, Number(m[2])));
  for (let i = 0; i < 7; i++) {
    re = new RegExp('(^|\\s)(?:el |este |el pr[oó]ximo )?(?:' + WEEKDAYS[i] + ')(?: que viene)?(?=\\s|[,.:]|$)', 'i');
    if (re.test(s)) return cut(re, addDays(base, ((i - monIdx(base) + 7) % 7) || 7));
  }
  re = /(^|\s)(?:el )?d[ií]a (\d{1,2})(?=\s|[,.]|$)|(^|\s)el (\d{1,2})(?=\s|[,.]|$)/i;
  if ((m = s.match(re))) {
    const d = Number(m[2] || m[4]);
    let date = validDate(y, mo, d);
    if (!date || date < base) { const n = addMonths(base.slice(0, 8) + '01', 1); date = validDate(Number(n.slice(0, 4)), Number(n.slice(5, 7)), d); }
    if (date) return cut(re, date);
  }
  re = /(^|\s)hoy(?=\s|[,.]|$)/i;
  if (re.test(s)) return cut(re, base);
  re = /(^|\s)(?<!(?:por|de) la |esta )mañana(?=\s|[,.:]|$)/i;
  if (re.test(s)) return cut(re, addDays(base, 1));
  return { date: null, rest: s };
}
function parseCommand(text, base) {
  base = base || today();
  let s = tidy(String(text || ''));
  s = s.replace(/^(?:(?:oye|hola|vale)[ ,]+)?(?:alfred[ ,.:]+)?(?:por favor[ ,]+)?/i, '');
  s = tidy(s.replace(/^(?:apunta(?:me|r)?|anota(?:me|r)?|recu[eé]rdame|añade|pon(?:me)?)(?=[ ,:]|$)(?:[ ,:]+que(?= ))?/i, ''));
  if (!s) return null;

  const spend = s.match(/^(?:(?:hoy |ayer )?(?:he|hemos|me he) )?(?:gastad[oa]|gasto de) (\d+(?:[.,]\d{1,2})?)(?: ?(?:€|euros?)(?: (?:con|y) (\d{1,2})(?: c[eé]ntimos)?)?)?(?: (?:en|de) (.+))?$/i);
  if (spend) {
    let amount = Number(spend[1].replace(',', '.'));
    if (spend[2]) amount += Number(spend[2]) / 100;
    return { type: 'spend', amount: Math.round(amount * 100) / 100, what: tidy(spend[3] || '') };
  }
  const t = takeTime(s), d = takeDate(t.rest, base);
  let rest = tidy(d.rest);
  const party = rest.match(/^(?:que )?(?:es |son )?(?:el )?(cumple(?:años)?|aniversario)(?: (?:de|con))? (.+)$/i);
  if (party) {
    const name = capital(tidy(party[2].replace(/ es$/i, '')));
    return { type: 'fecha', kind: /^cumple/i.test(party[1]) ? 'cumple' : 'aniversario', name, date: d.date };
  }
  rest = tidy(rest.replace(/^(?:que )?(?:(?:tengo|tenemos|hay) que |debo |toca )/i, ''));
  if (!rest) return null;
  const list = rest.match(/^(?:hacer )?(?:estas |las siguientes )?(?:cosas|tareas)[ :,]+(.+)$/i);
  const items = (list ? list[1].split(/[,;]| y (?:también )?| luego /i) : [rest]).map(x => capital(tidy(x))).filter(Boolean);
  return { type: 'tasks', items, date: d.date || base, time: t.time };
}

function guessCat(what) {
  const w = what.toLowerCase();
  const own = fin().cats.find(c => w.includes(c.toLowerCase()));
  if (own) return own;
  const keys = [['Desayunos y cafés', /desayun|caf[eé]|merienda/], ['Comidas y cenas', /comida|cena|restaurante|pizza|kebab/], ['Salir y copas', /copa|cerveza|bar\b|fiesta|mojito/],
    ['Ocio', /cine|concierto|juego/], ['Regalos', /regalo/], ['Compra y casa', /merca|super|compra/], ['Coche', /gasolina|parking|peaje|taller|coche/], ['Viajes', /viaje|hotel|vuelo/]];
  const hit = keys.find(k => k[1].test(w) && fin().cats.includes(k[0]));
  return hit ? hit[0] : '';
}
function afterSaved() { save(); render(); toast('Apuntado.'); if (typeof playClips === 'function') playClips(['apuntado']); }
function confirmCommand(c) {
  if (c.type === 'tasks') {
    openModal(c.items.length > 1 ? '¿Apunto estas tareas?' : '¿Apunto esta tarea?',
      field(c.items.length > 1 ? 'Una por línea' : 'Tarea', '<textarea class="input" name="items" rows="' + Math.max(2, c.items.length) + '">' + esc(c.items.join('\n')) + '</textarea>') +
      '<div class="field-row">' + field('Fecha', inp('date', c.date, 'type="date"')) + field('Hora (opcional)', inp('time', c.time, 'type="time"')) + '</div>', fd => {
      const items = String(fd.get('items')).split('\n').map(x => x.trim()).filter(Boolean);
      if (!items.length) return false;
      items.forEach(text => S.tasks.push({ id: uid(), text, date: fd.get('date') || null, time: fd.get('time') || null, done: false, doneAt: null }));
      afterSaved();
    }, 'Apuntar');
  } else if (c.type === 'fecha') {
    openModal(c.kind === 'cumple' ? '¿Apunto este cumpleaños?' : '¿Apunto este aniversario?',
      field('Nombre', inp('name', c.name, 'required')) + field('Fecha', inp('date', c.date, 'type="date" required'), 'Se repetirá cada año.'), fd => {
      const name = String(fd.get('name')).trim(), date = String(fd.get('date'));
      if (!name || date.length !== 10) return false;
      S.fechas.push({ id: uid(), name, kind: c.kind, md: date.slice(5), year: null, ideas: [] });
      afterSaved();
    }, 'Apuntar');
  } else {
    const w = typeof findWeek === 'function' ? findWeek(today()) : null;
    if (!w) { toast('Primero cree el mes en Finanzas'); return; }
    openModal('¿Apunto este gasto?',
      field('Importe (€)', moneyInput('amount', amtText(c.amount), 'required')) + field('Tipo de gasto', catFields(guessCat(c.what))) + field('Detalle (opcional)', inp('note', c.what)), fd => {
      const raw = fd.get('amount'); if (isNaN(evalAmt(raw))) { toast('Importe no válido'); return false; }
      const cat = readCat(fd); if (!cat) { toast('Elija el tipo de gasto'); return false; }
      const sp = { id: uid(), week: w.i, cat, note: String(fd.get('note')).trim(), date: today() };
      setAmount(sp, raw); fin().months[w.key].spends.push(sp);
      afterSaved();
    }, 'Apuntar');
  }
}
function commandCard() {
  return '<section class="card wide c-cmd"><h3>Dígale a Alfred</h3>' +
    '<form class="quick cmd" data-form="command"><button type="button" class="btn mic" data-act="mic" title="Hablar">🎤</button>' +
    '<input name="text" id="cmdText" placeholder="Apunta que mañana tengo que…" autocomplete="off"><button class="btn">Enviar</button></form>' +
    '<p class="note" style="margin:10px 0 0">Ejemplos: «mañana tengo que llamar al taller», «el 12 de mayo es el cumple de Ana», «el domingo tengo que ir al pueblo», «he gastado 3,80 en café».</p></section>';
}
function runCommand(text) {
  const c = parseCommand(text);
  if (!c) { toast('No le he entendido bien'); return; }
  confirmCommand(c);
}
FORMS.command = fd => runCommand(fd.get('text'));
let listening = null;
ACTIONS.mic = el => {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const fallback = () => { const i = document.getElementById('cmdText'); if (i) i.focus(); toast('Use el micrófono del teclado y pulse Enviar'); };
  if (!Rec) return fallback();
  if (listening) { listening.stop(); return; }
  if (typeof stopVoice === 'function') stopVoice();
  const r = new Rec();
  r.lang = 'es-ES'; r.interimResults = false; r.maxAlternatives = 1;
  r.onresult = e => { const text = e.results[0][0].transcript; const i = document.getElementById('cmdText'); if (i) i.value = text; runCommand(text); };
  r.onerror = fallback;
  r.onend = () => { listening = null; el.classList.remove('rec'); };
  listening = r; el.classList.add('rec');
  try { r.start(); toast('Le escucho…'); } catch (e) { listening = null; el.classList.remove('rec'); fallback(); }
};
