'use strict';
/* =========================================================
   Alfred — Cuentas y preguntas de dinero
   Calcula, resume gastos y apunta dinero en los apartados. Sin IA y sin coste.
   ========================================================= */
const cbNum = t => evalAmt(String(t).replace(/[€$]/g, ''));
const cbSay = (title, body) => openModal(title, body, () => {}, 'Entendido');
const cbRow = (a, b) => '<div class="row"><span class="label">' + esc(a) + '</span><span class="meta">' + esc(b) + '</span></div>';
const cbPotKey = name => Object.keys(fin().pots).find(k => plain(k) === plain(name));
const cbAccounts = () => (typeof cuC === 'function' && cuC().url ? cuC().amazon || [] : []);
const cbAccount = name => cbAccounts().find(a => plain(a.name).replace(/\s/g, '').includes(plain(name).replace(/\s/g, '')));
const cbCap = s => s.charAt(0).toUpperCase() + s.slice(1);
// Los nombres de las cuentas salen de la hoja: aquí no se escribe ninguno.
const cbPots = () => '(' + ['amazon', 'viajes', 'coche', 'trade ?republic']
  .concat([].concat(...cbAccounts().map(a => plain(a.name).split(/[^a-z]+/))).filter(w => w.length > 2)).join('|') + ')';

/* ---------- Entender ---------- */
function cbMath(q) {
  let s = q.replace(/^(?:cuanto (?:es|son|da|suman?)|calcula(?:me)?|suma(?:me)?)\s+/, '');
  s = s.replace(/^el (?=\d+(?:[.,]\d+)? ?(?:%|por ciento))/, '');
  if (s === q && !/^[\d(]/.test(q) && !/^el \d+(?:[.,]\d+)? ?(?:%|por ciento)/.test(q)) return null;
  s = s.replace(/(\d+(?:[.,]\d+)?) ?(?:%|por ciento) de (\d+(?:[.,]\d+)?)/g, '($2*$1/100)')
    .replace(/\bmas\b| y (?=\d)/g, '+').replace(/\bmenos\b/g, '-').replace(/\bpor\b|(?<=\d) ?x ?(?=\d)/g, '*')
    .replace(/\b(?:dividido )?entre\b/g, '/').replace(/euros?|€/g, '').replace(/\s/g, '');
  if (!/\d[-+*/]\(?\d|^\(/.test(s)) return null;
  const r = cbNum(s);
  return isNaN(r) ? null : { type: 'math', expr: s, result: r };
}
function cbParse(text) {
  const q = plain(cleanSpeech(text)).replace(/[¿?¡!]/g, '').trim();
  let m;
  // «he metido 500 en amazon», «saca 20 dólares de mercury»
  m = q.match(new RegExp('^(?:he |ya )?(metido|mete|meter|anadido|anade|sumado|suma|ingresado|ingresa|pasado|pasa|sacado|saca|quitado|quita|restado|resta)(?: unos)? (\\d[\\d.,+*]*) ?(euros?|€|dolares?|\\$)? (?:mas )?(?:en|a|al|de|del) (?:(?:la|el|mi) )?(?:(?:cuenta|apartado|hucha|bote) (?:de )?)?' + cbPots() + '$'));
  if (m) return { type: 'move', sign: /sac|quit|rest/.test(m[1]) ? -1 : 1, amount: cbNum(m[2]), usd: /dolar|\$/.test(m[3] || ''), pot: m[4] };
  // «si meto 165 al mes, cuánto tendré en 6 meses en amazon»
  m = q.match(/(?:meto|ahorro|guardo|pongo) (\d[\d.,]*).*?(?:en|dentro de) (\d{1,3}) meses/);
  if (m) return { type: 'future', monthly: cbNum(m[1]), months: Number(m[2]), pot: (q.match(new RegExp(cbPots())) || [])[1] || null };
  // «cuánto tardo en llegar a 5000 en amazon metiendo 165 al mes»
  m = q.match(/(?:llegar|llego|tener|juntar) (?:a |hasta )?(\d[\d.,]*)/);
  if (m && /cuanto|cuando/.test(q)) {
    const per = q.match(/(\d[\d.,]*) ?(?:euros? |€ )?(?:al|cada) mes/);
    return { type: 'goal', target: cbNum(m[1]), monthly: per ? cbNum(per[1]) : null, pot: (q.match(new RegExp(cbPots())) || [])[1] || null };
  }
  if ((m = q.match(new RegExp('^(?:cuanto (?:dinero )?(?:tengo|hay|queda)|como va|saldo)(?: en| de| para)? (?:(?:la|el|mi) )?' + cbPots() + '$')))) return { type: 'balance', pot: m[1] };
  if (/^(?:cuanto (?:dinero )?tengo|como (?:voy|van mis cuentas)|mis (?:cuentas|saldos|ahorros))(?: de dinero| ahorrado| en total)?$/.test(q)) return { type: 'balance', pot: null };
  if (/cuanto (?:me queda|puedo gastar)/.test(q)) return { type: 'left' };
  if (/(?:en que (?:he )?(?:gasto|gastado|se me va))|(?:cuanto (?:llevo |he )?(?:gasto|gastado))|resumen (?:de |del )?(?:mis )?(?:gastos?|mes)|(?:organiza|ordena)(?:me)? (?:los |mis )?(?:gastos|costes)/.test(q)) {
    const cat = (fin().cats || []).find(c => plain(c).split(/\s+y\s+|\s+/).some(w => w.length > 3 && q.includes(w.replace(/s$/, ''))));
    return { type: 'spent', prev: /mes pasado|anterior/.test(q), cat: cat || null };
  }
  return cbMath(q);
}

/* ---------- Responder ---------- */
function cbBalance(c) {
  if (c.pot) {
    const acc = cbAccount(c.pot);
    if (acc && plain(c.pot) !== 'amazon') return cbSay(acc.name, (acc.eur != null ? cbRow('Euros', money(acc.eur)) : '') + (acc.usd != null ? cbRow('Dólares', usd(acc.usd)) : ''));
    const k = cbPotKey(c.pot);
    if (!k) return cbSay(cbCap(c.pot), '<p class="note">No tengo apuntado ese saldo.</p>');
    return cbSay(k + ': ' + money(fin().pots[k].balance), (k === 'Amazon' ? cbAccounts().map(a => cbRow(a.name, a.usd ? usd(a.usd) : money(a.eur || 0))).join('') : '') + '<p class="note">Dato del ' + fmtShortY(fin().pots[k].date) + '.</p>');
  }
  const list = Object.entries(fin().pots);
  cbSay('Sus apartados', list.length ? list.map(([k, p]) => cbRow(k, money(p.balance))).join('') + cbRow('Total', money(sum(list, x => x[1].balance))) : '<p class="note">Aún no tengo saldos apuntados.</p>');
}
function cbSpent(c) {
  const now = today(), month = (c.prev ? addMonths(now.slice(0, 8) + '01', -1) : now).slice(0, 7);
  let list = [];
  finKeys().forEach(k => { list = list.concat(fin().months[k].spends.filter(s => (s.date || '').slice(0, 7) === month)); });
  const when = c.prev ? 'el mes pasado' : 'este mes';
  if (c.cat) list = list.filter(s => s.cat === c.cat);
  if (!list.length) return cbSay('Nada apuntado ' + when, '<p class="note">' + esc(c.cat || 'No hay gastos del día a día.') + '</p>');
  const by = {};
  list.forEach(s => { const k = c.cat ? (s.note || fmtShort(s.date)) : (s.cat || 'Por clasificar'); by[k] = r2((by[k] || 0) + s.amount); });
  const total = sum(list, s => s.amount);
  cbSay((c.cat ? c.cat + ' ' : 'Gastado ') + when + ': ' + money(total),
    Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => cbRow(k, money(v) + ' · ' + Math.round(v / total * 100) + ' %')).join('') +
    '<p class="note">Cuenta el gasto del día a día, no los gastos fijos.</p>');
}
function cbLeft() {
  const w = findWeek(today());
  if (!w) return cbSay('No lo sé todavía', '<p class="note">Primero cree este mes en Finanzas.</p>');
  const m = fin().months[w.key], row = weekRows(m)[w.i];
  const days = Math.round((parseYmd(addDays(m.weeks[w.i], 6)) - parseYmd(today())) / 864e5) + 1;
  cbSay('Esta semana le quedan ' + money(row.left), cbRow('Disponible', money(row.available)) + cbRow('Gastado', money(row.spent)) +
    cbRow('Por día (quedan ' + days + ')', money(Math.max(0, row.left) / Math.max(1, days))));
}
const cbStart = pot => { const k = pot && cbPotKey(pot); return k ? fin().pots[k].balance : 0; };
function cbFuture(c) {
  const start = cbStart(c.pot);
  cbSay('En ' + c.months + ' meses: ' + money(r2(start + c.monthly * c.months)), (c.pot ? cbRow('Hoy en ' + c.pot, money(start)) : '') + cbRow('Añade', money(r2(c.monthly * c.months))));
}
function cbGoal(c) {
  const start = cbStart(c.pot), miss = r2(c.target - start);
  if (miss <= 0) return cbSay('Ya lo tiene', cbRow('Saldo', money(start)));
  if (!c.monthly) return cbSay('Le faltan ' + money(miss), '<p class="note">Dígame cuánto mete al mes, por ejemplo: «cuánto tardo en llegar a ' + c.target + ' metiendo 165 al mes».</p>');
  const n = Math.ceil(miss / c.monthly);
  cbSay('Llega en ' + n + (n === 1 ? ' mes' : ' meses'), cbRow('Le faltan', money(miss)) + cbRow('Sería hacia', monthLabel(addMonths(today().slice(0, 8) + '01', n).slice(0, 7))));
}
// Mete o saca dinero. Con la hoja conectada manda la hoja, y sus fórmulas no se pisan.
function cbMove(c) {
  const name = /trade|amazon/.test(c.pot) ? 'trade' : c.pot;
  const acc = /viajes|coche/.test(c.pot) ? null : cbAccount(name);
  const field_ = acc && (c.usd || (acc.eur == null && acc.usd != null)) ? 'usd' : 'eur';
  const sheet = typeof cuC === 'function' && cuC().url;
  const locked = acc ? (field_ === 'usd' ? acc.lockU : acc.lockE) : sheet;
  const delta = r2(c.sign * c.amount), sign = delta < 0 ? '−' : '+';
  if (locked) {
    return cbSay('Esto se apunta en la hoja', '<p class="note">Esa cifra la calcula una fórmula de su hoja y no la toco. Abra la casilla de ' + esc(cbCap(c.pot)) +
      ' y añada al final <b>' + sign + String(Math.abs(delta)).replace('.', ',') + '</b>. Después la leeré solo.</p>');
  }
  const k = acc ? null : cbPotKey(c.pot);
  if (!acc && !k) return cbSay('No tengo ese apartado', '<p class="note">' + esc(cbCap(c.pot)) + '</p>');
  const before = acc ? acc[field_] || 0 : fin().pots[k].balance, after = r2(before + delta);
  const show = v => (field_ === 'usd' ? usd(v) : money(v));
  openModal('¿Lo apunto?', cbRow(acc ? acc.name : k, show(before) + ' → ' + show(after)), () => {
    if (acc) { acc[field_] = after; cuApplyPot(); } else fin().pots[k] = { balance: after, date: today() };
    afterSaved('Apuntado.');
  }, 'Apuntar');
}

/* ---------- Enganchar con las órdenes ---------- */
const cbParseBefore = parseCommand, cbConfirmBefore = confirmCommand;
parseCommand = (text, base) => cbParse(text) || cbParseBefore(text, base);
const CB_DO = {
  math: c => cbSay(String(c.result).replace('.', ','), '<p class="note">' + esc(c.expr.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ')) + '</p>'),
  balance: cbBalance, spent: cbSpent, left: cbLeft, future: cbFuture, goal: cbGoal, move: cbMove
};
confirmCommand = c => (CB_DO[c.type] ? CB_DO[c.type](c) : cbConfirmBefore(c));
CMD_EXAMPLES.finanzas = '«cuánto me queda esta semana», «en qué he gastado este mes», «cuánto tengo en Amazon», «cuánto tardo en llegar a 5000 en Amazon metiendo 165 al mes», «he gastado 3,80 en café».';
CMD_EXAMPLES.trade = '«cuánto tengo en Amazon», «he metido 500 en Amazon», «si meto 165 al mes, cuánto tendré en 6 meses en Amazon», «gasto de Amazon de 35 en publicidad».';
CMD_EXAMPLES.hoy += ' También: «cuánto me queda esta semana», «cuánto es 1500 entre 3».';
