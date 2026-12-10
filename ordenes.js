'use strict';
/* =========================================================
   Alfred — Órdenes habladas o escritas
   Entiende frases normales sin IA y sin coste. Siempre pide confirmar.
   Sirve para crear y cambiar tareas, apuntar fechas y apuntar gastos.
   ========================================================= */
const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const WEEKDAYS = ['lunes', 'martes', 'mi[eé]rcoles', 'jueves', 'viernes', 's[aá]bado', 'domingo']; // lunes = 0

const tidy = s => s.replace(/\s+/g, ' ').replace(/^[\s,.:;¡!¿?-]+|[\s,.:;¡!¿?-]+$/g, '');
const capital = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- Limpiar la forma de hablar ---------- */
const FILLER = /^(?:oye|hola|vale|mira|a ver|bueno|pues|venga|ok|alfred|por favor|porfa|entonces|y)(?=[\s,.:;]|$)[\s,.:;]*/i;
const POLITE = /^(?:(?:quiero|necesito|quisiera|me gustar[ií]a)(?: que)? |(?:me )?(?:puedes|podr[ií]as) |(?:h[aá]zme|haz) el favor(?: de)? )/i;
function cleanSpeech(text) {
  let s = ' ' + String(text || '') + ' ';
  s = s.replace(/([\s,.])(?:o sea|eh+|em+|mmm+)(?=[\s,.])/gi, '$1').replace(/([\s,.])(?:o sea)(?=[\s,.])/gi, '$1');
  s = s.replace(/[\s,]+(?:por favor|porfa|gracias)(?=[\s,.]*$)/i, '');
  s = tidy(s);
  for (let i = 0; i < 8; i++) {
    const n = tidy(s.replace(FILLER, '').replace(POLITE, ''));
    if (n === s) break;
    s = n;
  }
  return s;
}
// Verbos con los que se pide apuntar algo. «hacer» no está: forma parte de la tarea.
const ASK = /^(?:me )?(?:ap[uú]nta(?:melo|me|r|rme|s)?|ap[uú]nte(?:me|s)?|an[oó]ta(?:me|r|rme)?|anotes|a[ñn][aá]de(?:me)?|a[ñn]adir(?:me)?|a[ñn]adas|agr[eé]ga(?:me|r|rme)?|agregues|cr[eé]a(?:me|r|rme)?|crees|p[oó]n(?:me|er|erme|ga|game)?|pongas|h[aá]zme|haz|m[eé]te(?:me)?|meter(?:me)?|metas|gu[aá]rda(?:me|r|rme)?|guardes|recu[eé]rda(?:me|r|rme)?|recuerdes)(?=[\s,:.]|$)[\s,:.]*/i;
function stripAsk(s) {
  let asked = false;
  for (let i = 0; i < 6; i++) {
    const n = tidy(s.replace(FILLER, '').replace(POLITE, ''));
    const m = n.match(ASK);
    if (m) { s = tidy(n.slice(m[0].length)); asked = true; continue; }
    if (n === s) break;
    s = n;
  }
  return { s, asked };
}
const LINK = /^(?:(?:de que|que es|que sea|que diga|que|de|para|es|sea|y|pues|a ver)(?=[\s,:.]|$)[\s,:.]*)+/i;
const unlink = s => tidy(tidy(s).replace(LINK, '').replace(/\s+(?:para|el|de|a)$/i, ''));

/* ---------- Fechas y horas ---------- */
function validDate(y, m, d) {
  const s = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const x = parseYmd(s);
  return x.getMonth() === m - 1 && x.getDate() === d ? s : null;
}
function takeTime(s) {
  const re = /(^|\s)(?:para |sobre )?a las? (\d{1,2})(?:[:.h](\d{2})| y (media|cuarto))?(?: ?h(?:oras)?(?=\s|$))?( de la mañana| de la tarde| de la noche)?/i;
  const m = s.match(re);
  if (!m) return { time: null, rest: s };
  let h = Number(m[2]);
  const min = m[3] ? Number(m[3]) : m[4] ? (m[4].toLowerCase() === 'media' ? 30 : 15) : 0;
  if (m[5] && /tarde|noche/i.test(m[5]) && h < 12) h += 12;
  // «A las 5» sin más es por la tarde.
  else if (!m[5] && h >= 1 && h <= 7 && !/(?:por|de) la mañana/i.test(s)) h += 12;
  if (h > 23 || min > 59) return { time: null, rest: s };
  return { time: String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0'), rest: s.replace(re, ' ') };
}
function takeDate(s, base) {
  const y = Number(base.slice(0, 4)), mo = Number(base.slice(5, 7));
  const cut = (re, date) => {
    const m = s.match(re);
    return { date, rest: s.slice(0, m.index).replace(/(^|\s)para(?: el)?\s*$/i, '$1') + ' ' + s.slice(m.index + m[0].length) };
  };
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
  re = /(^|\s)(?:en|dentro de) (\d{1,3}) d[ií]as?(?=\s|[,.]|$)/i;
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
// Quita fecha y hora de un trozo de frase.
function takeWhen(s, base) {
  const t = takeTime(s), d = takeDate(t.rest, base);
  return { date: d.date, time: t.time, rest: tidy(d.rest) };
}

/* ---------- Gastos ---------- */
const SPEND_WORD = /(^|\s)(?:gasto|gastos|gast[eé]|gastado|gastamos|pagu[eé]|pagado|pagamos|me he dejado|me dej[eé]|cost[oó]|costado|compr[eé]|comprado)(?=[\s,:]|$)/i;
const SPEND_STRIP = /(^|\s)(?:(?:me |nos )?(?:(?:he|hemos|ha|han) )?(?:un |otro |el )?(?:gastos?(?: nuevo)?|gast[eé]|gastado|gastamos|pagu[eé]|pagado|pagamos|me he dejado|me dej[eé]|dejado|cost[oó]|costado|compr[eé]|comprado))(?=[\s,:]|$)/gi;
const EDGE = '(?:en|de|del|para|por|con|el|la|los|las|un|una|unos|unas|y|que|me|he|ha|hemos|nos|otros?|importe)';
const trimWords = s => {
  let a = tidy(s), b = '';
  while (a !== b) { b = a; a = tidy(a.replace(new RegExp('^' + EDGE + '(?=\\s|$)', 'i'), '').replace(new RegExp('(^|\\s)' + EDGE + '$', 'i'), '')); }
  return a;
};
const AMOUNT = /(\d+(?:[.,]\d{1,2})?)(?: ?(?:€|euros?))?(?: con (\d{1,2})(?!\d)(?: c[eé]ntimos)?)?(?: ?(?:€|euros?))?/i;
// Un número con «euros» detrás manda sobre otros números de la frase.
const PRICED = /(\d+(?:[.,]\d{1,2})?) ?(?:€|euros?)(?: con (\d{1,2})(?!\d)(?: c[eé]ntimos)?)?/i;
function pastDate(s, base) {
  const cut = (re, date) => ({ date, rest: tidy(s.replace(re, ' ')) });
  let re = /(^|\s)(?:anteayer|antes de ayer)(?=\s|[,.]|$)/i;
  if (re.test(s)) return cut(re, addDays(base, -2));
  re = /(^|\s)ayer(?=\s|[,.]|$)/i;
  if (re.test(s)) return cut(re, addDays(base, -1));
  re = /(^|\s)hoy(?=\s|[,.]|$)/i;
  if (re.test(s)) return cut(re, base);
  for (let i = 0; i < 7; i++) {
    re = new RegExp('(^|\\s)(?:el |este |el pasado )(?:' + WEEKDAYS[i] + ')(?: pasado)?(?=\\s|[,.:]|$)', 'i');
    if (re.test(s)) return cut(re, addDays(base, -((monIdx(base) - i + 7) % 7)));
  }
  re = new RegExp('(^|\\s)(?:el )?(?:d[ií]a )?(\\d{1,2}) de (' + MONTH_NAMES.join('|') + ')(?=\\s|[,.]|$)', 'i');
  const m = s.match(re);
  if (m) {
    const month = MONTH_NAMES.indexOf(m[3].toLowerCase()) + 1, y = Number(base.slice(0, 4));
    let date = validDate(y, month, Number(m[2]));
    if (date && date > base) date = validDate(y - 1, month, Number(m[2]));
    if (date) return cut(re, date);
  }
  return { date: base, rest: s };
}
// Dinero de la cuenta de Trade Republic: se reconoce si lo nombra.
function takeTrade(s) {
  const named = /(^|\s)(?:(?:de|en|a|desde|con) )?(?:(?:la|el|mi) )?(?:(?:cuenta|hucha|fondo|apartado|bote|dinero) (?:de |del )?(?:(?:la|el) )?(amazon|coche|viajes)|(?:cuenta de )?trade ?republic)(?=\s|[,.]|$)/i;
  let m = s.match(named), pot = null;
  if (m) { pot = m[2] ? m[2].toLowerCase() : ''; s = s.replace(named, ' '); }
  const direct = s.match(/(gasto) (?:de|en|para) amazon(?=\s|[,.]|$)/i);
  if (direct) { pot = 'amazon'; s = s.replace(direct[0], direct[1]); }
  if (pot === '') { const k = s.match(/(^|\s)(?:(?:de|en|para) )?(amazon|coche|viajes)(?=\s|[,.]|$)/i); if (k) { pot = k[2].toLowerCase(); s = s.replace(k[0], ' '); } }
  return { pot, rest: tidy(s) };
}
function parseSpend(s, base) {
  const startsAmount = /^\d+(?:[.,]\d{1,2})? ?(?:€|euros?)(?=\s|$)/i.test(s);
  if (!/\d/.test(s) || !(SPEND_WORD.test(s) || startsAmount)) return null;
  if (/^(?:que )?(?:tengo|tenemos|hay) que /i.test(s)) return null;
  // «que compre 2 cosas» o «pague 20 mañana» son encargos, no gastos hechos.
  if (/(^|\s)(?:compre|pague|gaste|cueste)(?=\s|$)/i.test(s) && (/^que /i.test(s) || /(^|\s)(?<!(?:por|de) la )mañana(?=\s|$)/i.test(s))) return null;
  const d = pastDate(s, base);
  const tr = takeTrade(d.rest);
  let body = tidy((' ' + tr.rest).replace(SPEND_STRIP, '$1'));
  // «3 euros y 50 céntimos» o «3 euros con 50»
  body = body.replace(/(\d+) ?(?:€|euros?) (?:con|y) (\d{1,2})(?!\d)(?: c[eé]ntimos|(?! c[eé]ntimos)(?! ?(?:€|euros?|en |de )))/gi, (x, a, b) => a + '.' + b.padStart(2, '0') + ' euros');
  const parts = body.split(/(?:\s*[;]\s*|,\s+| y | luego | tambi[eé]n | adem[aá]s )(?=(?:otros? |unos )?\d)/i);
  const items = [];
  parts.forEach(p => {
    const m = p.match(PRICED) || p.match(AMOUNT);
    if (!m) return;
    let amount = Number(m[1].replace(',', '.'));
    if (m[2]) amount += Number(m[2].padStart(2, '0')) / 100;
    if (amount > 0) items.push({ amount: Math.round(amount * 100) / 100, what: trimWords(p.slice(0, m.index) + ' ' + p.slice(m.index + m[0].length)) });
  });
  return items.length ? { type: 'spend', items, amount: items[0].amount, what: items[0].what, date: d.date, pot: tr.pot } : null;
}

/* ---------- Cambiar tareas ---------- */
const EDIT_VERBS = [
  ['delete', /^(?:me )?(?:b[oó]rra(?:me|r)?|borres|elim[ií]na(?:me|r)?|elimines|qu[ií]ta(?:me|r)?|quites|canc[eé]la(?:me|r)?|canceles|an[uú]la(?:me|r)?)(?=\s)/i],
  ['done', /^(?:me )?(?:m[aá]rca(?:me|r)?|marques|t[aá]cha(?:me|r)?|taches|compl[eé]ta(?:me|r)?|completes|da(?:me|r)? por (?:hech|terminad)[oa]|(?:ya )?(?:he |)(?:hecho|terminado|acabado) |ya (?:hice|termin[eé]|acab[eé]) )(?=\s|)/i],
  ['rename', /^(?:me )?(?:ren[oó]mbra(?:me|r)?|renombres)(?=\s)/i],
  ['move', /^(?:me )?(?:c[aá]mbia(?:me|r|rme)?|cambies|modif[ií]ca(?:me|r|rme)?|modifiques|ed[ií]ta(?:me|r)?|edites|mu[eé]ve(?:me)?|mover|muevas|p[aá]sa(?:me|r|rme)?|pases|apl[aá]za(?:me|r|rme)?|aplaces|posp[oó]n(?:me|er|erme)?|pospongas|retr[aá]sa(?:me|r|rme)?|retrases|adel[aá]nta(?:me|r|rme)?|adelantes|reprogr[aá]ma(?:me|r)?|ponle)(?=\s)/i]
];
const STOP = ['de', 'la', 'el', 'que', 'a', 'al', 'para', 'y', 'un', 'una', 'lo', 'del', 'los', 'las', 'en', 'con', 'mi', 'tarea', 'tareas', 'hacer', 'tengo', 'esa', 'esta', 'ya', 'como', 'hecha', 'hecho'];
const words = s => plain(s).split(/[^a-z0-9]+/).filter(w => w && !STOP.includes(w));
const sameWord = (a, b) => a === b || (a.length > 3 && b.length > 3 && a.slice(0, 4) === b.slice(0, 4));
function findTasks(query) {
  const q = words(query);
  if (!q.length) return [];
  return S.tasks.filter(t => !t.done).map(t => {
    const w = words(t.text), hit = q.filter(x => w.some(y => sameWord(x, y))).length;
    return { t, score: hit / q.length, extra: w.length };
  }).filter(x => x.score >= 0.5).sort((a, b) => b.score - a.score || a.extra - b.extra);
}
// Busca al final de la frase el nuevo día u hora: «… al viernes», «… a las cinco».
function splitTarget(body, base) {
  const w = body.split(' ');
  for (let i = 0; i < w.length; i++) {
    const tail = w.slice(i).join(' ');
    const bare = tail.replace(/^(?:para el|para|hasta el|hasta|al|a el|a(?! las?\s)|el d[ií]a)\s+/i, '');
    for (const t of [tail, bare, /^\d{1,2}$/.test(bare) ? 'el ' + bare : bare]) {
      const x = takeWhen(t, base);
      if ((x.date || x.time) && /^(?:(?:y|a|al|para|el|por la tarde|por la mañana|por la noche)\s*)*$/i.test(x.rest)) return { name: w.slice(0, i).join(' '), date: x.date, time: x.time };
    }
  }
  return { name: body, date: null, time: null };
}
const taskName = s => {
  let a = tidy(s), b = '';
  while (a !== b) {
    b = a;
    a = tidy(a.replace(/^(?:como (?:hech[oa]|terminad[oa])|(?:la |el )?(?:fecha|hora|d[ií]a|nombre|texto) (?:de |del )?|(?:la |el |mi |esa |esta |una )?(?:tarea|recordatorio|cita)(?=\s|$)(?: (?:del|de|que (?:es|dice|pone)|llamad[ao])(?=\s|$))?|lo (?:del|de)(?=\s)|que (?:es|dice|pone)|ya(?=\s)|de la lista|(?:de|que|la de|el de)(?=\s))/i, ''));
    a = tidy(a.replace(/(^|\s)(?:como (?:hech[oa]|terminad[oa])|de la lista|de (?:las )?tareas|a la|al|para|a|de)$/i, ''));
  }
  return a;
};
function parseEdit(s, base) {
  let op = null, body = '', m = null;
  for (const [name, re] of EDIT_VERBS) {
    if ((m = s.match(re))) { op = name; body = tidy(s.slice(m[0].length)); break; }
  }
  if (!op || !body) return null;
  const mentions = /(^|\s)(?:tarea|recordatorio)(?=[\s,.:]|$)/i.test(body);
  if (/(^|\s)gastos?(?=\s|$)/i.test(body) && !mentions) return /^(?:delete|move)$/.test(op) ? { type: 'help', text: 'Los gastos se cambian tocándolos en Finanzas.' } : null;
  let date = null, time = null, name = body, newName = '';
  const ren = body.match(/^(.+?) (?:y (?:ponle|pon)(?: de nombre| que (?:ponga|diga))?|para que (?:ponga|diga|sea)|que (?:ahora )?(?:ponga|diga)|por(?! la (?:tarde|mañana|noche))) (.+)$/i) ||
    (op === 'rename' || /(?:nombre|texto) /i.test(body) ? body.match(/^(.+?) a (.+)$/i) : null);
  if (ren && (op === 'move' || op === 'rename')) { op = 'rename'; name = ren[1]; newName = capital(tidy(ren[2])); }
  else if (op === 'move' || op === 'rename') {
    let x = splitTarget(body, base);
    if (!x.date && !x.time && mentions) { const w = takeWhen(body, base); x = { name: w.rest, date: w.date, time: w.time }; }
    name = x.name; date = x.date; time = x.time;
  }
  name = taskName(name);
  const found = findTasks(name);
  const sure = found.length && found[0].score >= 0.66 && (op === 'delete' || op === 'done' || op === 'rename' || date || time);
  const said = /^(?:ya )?(?:he |)(?:hecho|terminado|acabado)|^ya (?:hice|termin|acab)/i.test(m[0]);
  if (!mentions && !sure && !said) return null; // no habla de una tarea apuntada: es algo nuevo
  if (op === 'move' && !date && !time) op = 'open';
  return { type: 'edit', op, name, newName, date, time, ids: found.map(x => x.t.id) };
}

/* ---------- Varias tareas a la vez, como a una secretaria ---------- */
const BULK = /^(?:me )?(c[aá]mbia(?:me|r)?|mu[eé]ve(?:me)?|mover|p[aá]sa(?:me|r)?|apl[aá]za(?:me|r)?|posp[oó]n(?:me|er)?|retr[aá]sa(?:me|r)?|adel[aá]nta(?:me|r)?)\s+(?:todas\s+)?(?:las|mis)\s+(?:tareas|cosas)(?:\s+pendientes)?(?=\s|$)(.*)$/i;
const ASKLIST = /^(?:(?:d[ií]me |ens[eé][ñn]ame )?(?:qu[eé]|cu[aá]les)\s+(?:(?:tareas|cosas)\s+)?(?:tengo|hay)|(?:d[ií]me|ens[eé][ñn]ame|l[eé]eme) (?:las |mis )?tareas)(?=\s|$)(.*)$/i;
// «hoy», «del lunes», «atrasadas»…
function dayWord(s, base) {
  if (/atrasad|pendientes de antes/i.test(s)) return 'late';
  if (/(^|\s)ayer(\s|$)/i.test(s)) return addDays(base, -1);
  return takeDate(' ' + s + ' ', base).date;
}
function parseBulk(s, base) {
  let m = s.match(ASKLIST);
  if (m) return { type: 'list', date: dayWord(m[1], base) || base };
  if (!(m = s.match(BULK))) return null;
  let rest = m[2];
  const keep = /(?:a la )?(?:misma hora|mismas horas)/i.test(rest);
  rest = rest.replace(/,?\s*(?:a la |a las )?(?:misma hora|mismas horas)/i, '');
  const t = takeTime(rest); rest = tidy(t.rest);
  const cut = rest.match(/^(.*?)(?:^|\s)(?:a|al|para|hasta)(?:\s+el)?\s+(.+)$/i);
  const from = tidy((cut ? cut[1] : rest).replace(/^(?:que )?(?:tengo |hay )?(?:de |del |para )?(?:el )?(?:d[ií]a )?/i, ''));
  const src = (from && dayWord(from, base)) || base;
  let to = cut ? dayWord(cut[2], base) : null;
  // «del lunes al viernes»: el viernes de después de ese lunes.
  if (to && src !== 'late' && to < src && new RegExp(WEEKDAYS.join('|'), 'i').test(cut[2])) to = dayWord(cut[2], src);
  return { type: 'bulk', from: src, to, time: t.time, keep };
}
const bulkDay = d => d === today() ? 'hoy' : d === addDays(today(), 1) ? 'mañana' : 'el ' + fmtLong(d);
const tasksOf = d => S.tasks.filter(x => !x.done && (d === 'late' ? x.date && x.date < today() : x.date === d)).sort(taskSort);
const sir = () => S.settings.trato || 'señor';
function showList(c) {
  const list = tasksOf(c.date), cuando = c.date === 'late' ? 'atrasadas' : 'para ' + bulkDay(c.date);
  openModal(list.length ? capital(sir()) + ', esto tiene ' + cuando : 'Nada ' + cuando + ', ' + sir(),
    list.length ? list.map(x => '<div class="row"><span class="label">' + esc(x.text) + '</span><span class="meta">' + (x.time || 'sin hora') + '</span></div>').join('') +
      '<p class="note">Puede decirme: «pasa las tareas de hoy a mañana a la misma hora».</p>' : '<p class="note">Tiene el hueco libre.</p>', () => {}, 'Entendido');
}
function confirmBulk(c) {
  const list = tasksOf(c.from), de = c.from === 'late' ? 'atrasadas' : 'de ' + bulkDay(c.from);
  if (!list.length) return toast('No tiene tareas pendientes ' + de);
  const opt = (v, text, sel) => '<option value="' + v + '"' + (sel ? ' selected' : '') + '>' + text + '</option>';
  const mode = c.time ? 'new' : c.keep ? 'keep' : '';
  const ask = !c.to ? '¿A qué día las paso, ' + sir() + '?' : !mode ? '¿A qué hora las pongo, ' + sir() + '?' : 'Voy a pasarlas ' + (c.to === 'late' ? '' : 'a ' + bulkDay(c.to)) + '. ¿Confirma?';
  openModal(list.length === 1 ? 'Mover 1 tarea ' + de : 'Mover ' + list.length + ' tareas ' + de,
    '<p class="note"><b>' + esc(ask) + '</b></p>' +
    list.map(x => '<label class="row"><input type="checkbox" name="t_' + x.id + '" checked><span class="label">' + esc(x.text) + '</span><span class="meta">' + (x.time || 'sin hora') + '</span></label>').join('') +
    '<div class="field-row">' + field('Nuevo día', inp('date', c.to === 'late' ? '' : c.to, 'type="date" required')) +
    field('Hora', '<select class="input" name="mode" required>' + opt('', '¿Cuál?', !mode) + opt('keep', 'La misma de cada una', mode === 'keep') + opt('new', 'Otra hora', mode === 'new') + '</select>') + '</div>' +
    field('Otra hora', inp('time', c.time, 'type="time"'), 'Solo si elige «Otra hora».'), fd => {
    const mv = list.filter(x => fd.get('t_' + x.id)), date = String(fd.get('date')), how = String(fd.get('mode')), time = String(fd.get('time') || '');
    if (!mv.length) { toast('No ha marcado ninguna'); return false; }
    if (!date || !how) { toast(!date ? 'Elija el día' : 'Dígame la hora'); return false; }
    if (how === 'new' && !time) { toast('Escriba la hora'); return false; }
    mv.forEach(x => { x.date = date; if (how === 'new') x.time = time; });
    afterSaved(mv.length === 1 ? 'Tarea movida.' : mv.length + ' tareas movidas.');
  }, 'Mover');
}

/* ---------- Entender la frase ---------- */
const TASK_MARK = /(^|\s)(?:(?:una|la|esta|otra|el|este|un) )?(?:nuev[ao] )?(?:tarea|recordatorio)(?: nuev[ao])?(?: (?:que (?:es|sea|diga|se llame)|llamad[ao]|con el nombre(?: de)?))?(?=[\s,.:]|$)/i;
function parseCommand(text, base) {
  base = base || today();
  const clean = cleanSpeech(text);
  const asked = stripAsk(clean);
  if (!asked.s) return null;

  const bulk = parseBulk(clean, base);
  if (bulk) return bulk;
  const edit = parseEdit(clean, base);
  if (edit) return edit;
  const spend = parseSpend(asked.s, base);
  if (spend) return spend;

  // «pon para mañana esta tarea de hacer…»: lo que va delante es el cuándo; lo de detrás, la tarea.
  let rest = asked.s, date = null, time = null, marked = false;
  const mk = rest.match(TASK_MARK);
  if (mk) {
    const head = takeWhen(rest.slice(0, mk.index), base);
    if (!unlink(stripAsk(head.rest).s)) {
      let tail = tidy(rest.slice(mk.index + mk[0].length));
      date = head.date; time = head.time; marked = true;
      if (!time) { const t = takeTime(tail); time = t.time; tail = tidy(t.rest); }
      if (!date) { const d = takeDate(tail, base); date = d.date; tail = tidy(d.rest); }
      rest = tail;
    }
  }
  if (!marked) { const w = takeWhen(rest, base); date = w.date; time = w.time; rest = w.rest; }
  rest = stripAsk(unlink(rest)).s;
  rest = unlink(rest);

  const party = rest.match(/^(?:que )?(?:es |son )?(?:el )?(cumple(?:años)?|aniversario)(?: (?:de|con))? (.+)$/i);
  if (party) {
    const name = capital(tidy(party[2].replace(/ es$/i, '')));
    return { type: 'fecha', kind: /^cumple/i.test(party[1]) ? 'cumple' : 'aniversario', name, date };
  }
  rest = unlink(tidy(rest.replace(/^(?:que )?(?:(?:tengo|tenemos|hay) que |debo |toca )/i, '')));
  if (!rest && !marked) return null;
  const list = rest.match(/^(?:hacer )?(?:estas |las siguientes )?(?:cosas|tareas)(?: de)?[ :,]+(.+)$/i);
  const items = (list ? list[1].split(/[,;]| y (?:también )?| luego /i) : [rest]).map(x => capital(tidy(x))).filter(Boolean);
  return { type: 'tasks', items, date: date || base, time };
}

/* ---------- Tipo de gasto ---------- */
function guessCat(what) {
  const w = plain(what);
  if (!w) return '';
  const own = fin().cats.find(c => w.includes(plain(c)));
  if (own) return own;
  // Lo aprendido: mismo detalle que un gasto anterior.
  const q = words(what);
  if (q.length) {
    const past = [];
    finKeys().forEach(k => fin().months[k].spends.forEach(s => { if (s.cat && s.note && words(s.note).some(x => q.some(y => sameWord(x, y)))) past.push(s.cat); }));
    if (past.length) return past[past.length - 1];
  }
  const keys = [['Desayunos y cafés', /desayun|cafe|merienda|tostada/], ['Comidas y cenas', /comida|comer|cena|almuerzo|menu|restaurante|pizza|kebab|burger|hamburguesa|sushi/],
    ['Salir y copas', /copa|cerveza|cana|\bbar\b|fiesta|mojito|cubata|discoteca/], ['Ocio', /cine|concierto|juego|entrada|teatro/], ['Regalos', /regalo/],
    ['Coche', /gasolina|gasoil|diesel|parking|aparcam|peaje|taller|lavado|coche|\bitv\b/], ['Viajes', /viaje|hotel|vuelo|\btren\b|billete|hostal/],
    ['Compra y casa', /merca|super|compra|lidl|carrefour|aldi|fruta|panaderia|farmacia|casa/]];
  const hit = keys.find(k => k[1].test(w) && fin().cats.includes(k[0]));
  return hit ? hit[0] : '';
}

/* ---------- Confirmar ---------- */
function afterSaved(msg) { save(); render(); toast(msg || 'Apuntado.'); if (typeof playClips === 'function') playClips(['apuntado']); }
function confirmTasks(c) {
  openModal(c.items.length > 1 ? '¿Apunto estas tareas?' : '¿Apunto esta tarea?',
    field(c.items.length > 1 ? 'Una por línea' : 'Tarea', '<textarea class="input" name="items" rows="' + Math.max(2, c.items.length) + '">' + esc(c.items.join('\n')) + '</textarea>') +
    '<div class="field-row">' + field('Fecha', inp('date', c.date, 'type="date"')) + field('Hora (opcional)', inp('time', c.time, 'type="time"')) + '</div>', fd => {
    const items = String(fd.get('items')).split('\n').map(x => x.trim()).filter(Boolean);
    if (!items.length) { toast('Escriba la tarea'); return false; }
    items.forEach(text => S.tasks.push({ id: uid(), text, date: fd.get('date') || null, time: fd.get('time') || null, done: false, doneAt: null }));
    afterSaved();
  }, 'Apuntar');
}
function confirmEdit(c) {
  const open = S.tasks.filter(t => !t.done).sort(taskSort);
  if (!open.length) return toast('No hay tareas pendientes que cambiar');
  const first = c.ids.map(id => open.find(t => t.id === id)).filter(Boolean);
  const list = first.concat(open.filter(t => !first.includes(t)));
  const label = t => t.text + (t.date ? ' · ' + fmtShort(t.date) : '') + (t.time ? ' ' + t.time : '');
  const opt = (v, text, sel) => '<option value="' + v + '"' + (sel ? ' selected' : '') + '>' + esc(text) + '</option>';
  const act = c.op === 'done' || c.op === 'delete' ? c.op : 'change';
  openModal({ delete: '¿Borro esta tarea?', done: '¿La marco como hecha?' }[c.op] || '¿Cambio esta tarea?',
    field('Tarea', '<select class="input" name="id" required>' + (first.length ? '' : opt('', '¿Cuál?', true)) + list.map((t, i) => opt(t.id, label(t), first.length && !i)).join('') + '</select>',
      first.length ? (first.length > 1 ? 'Hay varias parecidas: revise que sea esta.' : '') : 'No la reconozco. Elíjala usted.') +
    field('Qué hago', '<select class="input" name="act">' + opt('change', 'Cambiarla', act === 'change') + opt('done', 'Marcarla como hecha', act === 'done') + opt('delete', 'Borrarla', act === 'delete') + '</select>') +
    field('Texto nuevo', inp('text', c.newName, 'placeholder="Vacío = igual que ahora"')) +
    '<div class="field-row">' + field('Fecha nueva', inp('date', c.date, 'type="date"'), 'Vacío = igual') + field('Hora nueva', inp('time', c.time, 'type="time"'), 'Vacío = igual') + '</div>', fd => {
    const t = S.tasks.find(x => x.id === fd.get('id'));
    if (!t) { toast('Elija la tarea'); return false; }
    if (fd.get('act') === 'delete') { S.tasks = S.tasks.filter(x => x !== t); return afterSaved('Borrada.'); }
    if (fd.get('act') === 'done') { t.done = true; t.doneAt = today(); return afterSaved('Hecha.'); }
    const text = String(fd.get('text') || '').trim();
    if (text) t.text = text;
    if (fd.get('date')) t.date = fd.get('date');
    if (fd.get('time')) t.time = fd.get('time');
    afterSaved('Cambiada.');
  }, 'Confirmar');
}
function confirmSpend(c) {
  if (c.pot !== null && typeof tradeSpend === 'function') return tradeSpend(c);
  if (!findWeek(c.date)) { toast('Primero cree el mes en Finanzas'); return; }
  const many = c.items.length > 1;
  openModal(many ? '¿Apunto estos gastos?' : '¿Apunto este gasto?',
    c.items.map((it, i) => (many ? '<div class="sub-h">Gasto ' + (i + 1) + '</div>' : '') +
      field('Importe (€)', moneyInput('amount' + i, amtText(it.amount)), many ? 'Vacío = no lo apunto' : '') +
      field('Tipo de gasto', catFields(guessCat(it.what), i), guessCat(it.what) ? '' : 'Si lo deja vacío, queda por clasificar.') + field('Detalle (opcional)', inp('note' + i, it.what))).join('') +
    field('Fecha', inp('date', c.date, 'type="date" required')), fd => {
    const date = String(fd.get('date')), w = findWeek(date);
    if (!w) { toast('Esa fecha no está en ningún mes de Finanzas'); return false; }
    const out = [];
    for (let i = 0; i < c.items.length; i++) {
      const raw = String(fd.get('amount' + i) || '').trim();
      if (!raw) continue;
      if (!(evalAmt(raw) > 0)) { toast('Importe no válido'); return false; }
      const cat = readCat(fd, i); // sin tipo: queda «por clasificar»
      const sp = { id: uid(), week: w.i, cat, note: String(fd.get('note' + i) || '').trim(), date };
      setAmount(sp, raw); out.push(sp);
    }
    if (!out.length) { toast('No hay ningún importe'); return false; }
    fin().months[w.key].spends.push(...out);
    const pend = out.filter(x => !x.cat).length;
    afterSaved(pend ? 'Apuntado. Queda por clasificar.' : out.length > 1 ? out.length + ' gastos apuntados.' : 'Apuntado en ' + out[0].cat + '.');
  }, 'Apuntar');
}
function confirmCommand(c) {
  if (c.type === 'tasks') return confirmTasks(c);
  if (c.type === 'edit') return confirmEdit(c);
  if (c.type === 'bulk') return confirmBulk(c);
  if (c.type === 'list') return showList(c);
  if (c.type === 'spend') return confirmSpend(c);
  if (c.type === 'help') return toast(c.text);
  openModal(c.kind === 'cumple' ? '¿Apunto este cumpleaños?' : '¿Apunto este aniversario?',
    field('Nombre', inp('name', c.name, 'required')) + field('Fecha', inp('date', c.date, 'type="date" required'), 'Se repetirá cada año.'), fd => {
    const name = String(fd.get('name')).trim(), date = String(fd.get('date'));
    if (!name || date.length !== 10) return false;
    S.fechas.push({ id: uid(), name, kind: c.kind, md: date.slice(5), year: null, ideas: [] });
    afterSaved();
  }, 'Apuntar');
}
const CMD_EXAMPLES = {
  hoy: '«para mañana apunta la tarea de llamar al taller», «pasa lo del taller al viernes», «ya he hecho lo del taller», «he gastado 3 en café y 12 en comida».',
  agenda: '«pasa las tareas de hoy a mañana a la misma hora», «qué tengo mañana», «apúntame el jueves a las 5 ir al dentista», «cambia la tarea del dentista al lunes», «borra la tarea del dentista», «el 12 de mayo es el cumple de Ana».',
  trade: '«gasto de Amazon de 35 en publicidad», «40 euros de la cuenta del coche en la ITV, gasté», «he gastado 12 de Trade Republic en un vuelo».',
  finanzas: '«he gastado 3,80 en café», «ayer pagué 20 de gasolina», «gasto de Amazon de 35 en publicidad», «40 euros de la cuenta del coche en la ITV».'
};
function commandCard(where) {
  return '<section class="card wide c-cmd"><h3>Dígale a Alfred</h3>' +
    '<form class="quick cmd" data-form="command"><button type="button" class="btn mic" data-act="mic" title="Hablar">🎤</button>' +
    '<input name="text" id="cmdText" placeholder="' + (where === 'finanzas' || where === 'trade' ? 'He gastado…' : 'Apunta que mañana tengo que…') + '" autocomplete="off"><button class="btn">Enviar</button></form>' +
    '<p class="note" style="margin:10px 0 0">Ejemplos: ' + CMD_EXAMPLES[where || 'hoy'] + '</p></section>';
}
function runCommand(text) {
  const c = parseCommand(text);
  if (!c) { toast('No le he entendido bien'); return; }
  confirmCommand(c);
}
FORMS.command = fd => runCommand(fd.get('text'));

/* ---------- Micrófono ---------- */
// Escucha hasta que calla unos segundos: así puede pensar a mitad de frase.
let listening = null;
ACTIONS.mic = el => {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const fallback = () => { const i = document.getElementById('cmdText'); if (i) i.focus(); toast('Use el micrófono del teclado y pulse Enviar'); };
  if (!Rec) return fallback();
  if (listening) { listening.stop(); return; }
  if (typeof stopVoice === 'function') stopVoice();
  const r = new Rec();
  let heard = '', quiet = null, failed = false;
  r.lang = 'es-ES'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
  r.onresult = e => {
    heard = tidy(Array.from(e.results).map(x => x[0].transcript).join(' '));
    const i = document.getElementById('cmdText'); if (i) i.value = heard;
    clearTimeout(quiet); quiet = setTimeout(() => r.stop(), 2500);
  };
  r.onerror = e => { if (!heard && !(e && e.error === 'aborted')) { failed = true; fallback(); } };
  r.onend = () => {
    clearTimeout(quiet); listening = null; el.classList.remove('rec');
    if (heard) runCommand(heard); else if (!failed) toast('No le he oído');
  };
  listening = r; el.classList.add('rec');
  try { r.start(); toast('Le escucho… Pulse 🎤 al terminar o calle un momento.'); } catch (e) { listening = null; el.classList.remove('rec'); fallback(); }
};
