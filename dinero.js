'use strict';
/* =========================================================
   Alfred — Gastos del coche, traspasos y cambios de 7 días
   ========================================================= */

/* ---------- Gastos del coche, vengan de donde vengan ---------- */
const CAR_WORD = /coche|veh[ií]culo|gasolin|gasoil/i;
// En la lista de fijos y variables cuenta lo que tenga una categoría o un nombre de coche.
const isCarItem = e => CAR_WORD.test(e.group || '') || CAR_WORD.test(e.name || '');

// Todo lo que ha costado el coche en un año. No se copia nada: se lee de donde está.
function carCosts(year) {
  const y = String(year), now = today().slice(0, 7);
  const out = S.car.expenses.filter(e => e.src !== 'fijos' && !e.pend && e.date.startsWith(y))
    .map(e => ({ id: e.id, date: e.date, name: e.note || e.cat, cat: e.cat, amount: Number(e.amount), from: 'tr' }));
  const months = typeof fin === 'function' ? fin().months : {};
  Object.entries(months).forEach(([k, m]) => {
    if (!k.startsWith(y) || k > now) return; // los fijos copiados a meses futuros aún no cuentan
    m.expenses.forEach(e => { if (e.amount > 0 && isCarItem(e)) out.push({ id: e.id, date: e.date || k + '-01', noDay: !e.date, name: e.name, amount: e.amount, from: 'lista', key: k }); });
    m.spends.forEach(s => { if (s.amount > 0 && CAR_WORD.test(s.cat || '')) out.push({ id: s.id, date: s.date || m.weeks[s.week] || k + '-01', name: s.note || s.cat, amount: s.amount, from: 'semana', key: k }); });
  });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
const CAR_FROM = { tr: 'Trade Republic', lista: 'Fijos y variables', semana: 'Gasto semanal' };

const carSourceField = () => field('¿De dónde sale el dinero?', '<select class="input" name="source"><option value="">Elija…</option><option value="fijos">Fijos y variables (se resta del mes)</option><option value="tr">Trade Republic (se resta del ahorro del coche)</option></select>');
function carSourceOk(source, date) {
  if (!source) { toast('Elija de dónde sale el dinero'); return false; }
  if (source === 'fijos' && !(typeof fin === 'function' && fin().months[String(date).slice(0, 7)])) { toast('Primero cree ese mes en Finanzas'); return false; }
  return true;
}
// Apunta un gasto nuevo del coche en el sitio elegido.
function addCarCost(source, e) {
  if (source === 'fijos') {
    const item = { id: uid(), name: e.note || e.cat || 'Coche', amount: e.amount, kind: 'libre', group: 'Coche', date: e.date };
    if (e.formula) item.formula = e.formula;
    fin().months[e.date.slice(0, 7)].expenses.push(item);
    return item;
  }
  const x = Object.assign({ id: uid() }, e, { fondo: carFondo(-e.amount) });
  S.car.expenses.push(x);
  return x;
}
// Un gasto escrito en la hoja del coche espera a que usted diga de dónde sale.
const carPending = () => S.car.expenses.filter(e => e.pend);
function carDecide(id, source) {
  const e = S.car.expenses.find(x => x.id === id);
  if (!e || !e.pend || !carSourceOk(source, e.date)) return false;
  delete e.pend;
  if (source === 'fijos') {
    const item = addCarCost('fijos', { date: e.date, cat: e.cat, note: e.note, amount: e.amount });
    e.src = 'fijos'; e.link = { key: e.date.slice(0, 7), id: item.id }; // la fila de la hoja se queda; no cuenta dos veces
  } else e.fondo = carFondo(-e.amount);
  return true;
}
// Si cambia la cifra en la hoja, cambia también en la lista del mes.
function carLinkSync() {
  S.car.expenses.filter(e => e.link).forEach(e => {
    const m = fin().months[e.link.key], it = m && m.expenses.find(x => x.id === e.link.id);
    if (it && it.amount !== e.amount) { it.amount = e.amount; delete it.formula; }
  });
}

/* ---------- Mover sobrantes ---------- */
const moveWeek = key => { const now = findWeek(today()); return now && now.key === key ? now.i : fin().months[key].weeks.length - 1; };
function bagLeft(key, bag) {
  const m = fin().months[key];
  if (bag === 'fijos') return totals(m).rest;
  if (bag === 'extra') return extraLeft(m);
  const w = weekRows(m)[moveWeek(key)];
  return w ? w.left : 0;
}
function moveMoney(key, from, to, amount) {
  const m = fin().months[key];
  if (!(amount > 0)) return 'Escriba cuánto.';
  if (from === to) return 'Elija dos sitios distintos.';
  const left = bagLeft(key, from);
  if (amount > left + 0.001) return 'En ' + BAGS[from] + ' solo quedan ' + money(Math.max(0, left)) + '.';
  (m.moves = m.moves || []).push({ id: uid(), from, to, amount: r2(amount), date: today(), week: moveWeek(key) });
  return '';
}
function moveCard(key) {
  const m = fin().months[key], bags = Object.keys(BAGS).filter(k => k !== 'extra' || m.extra || netMove(m, 'extra'));
  const opts = sel => bags.map(k => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + BAGS[k] + '</option>').join('');
  const c = carryInfo(m);
  return '<section class="card wide"><h3>Mover sobrantes</h3><div class="bags">' +
    bags.map(k => '<div><small>' + BAGS[k] + (k === 'finde' ? ' · sem. ' + (moveWeek(key) + 1) : '') + '</small><b class="' + (bagLeft(key, k) < 0 ? 'neg' : '') + '">' + money(bagLeft(key, k)) + '</b></div>').join('') + '</div>' +
    '<form data-form="move" data-key="' + key + '"><div class="field-row">' +
    field('De', '<select class="input" name="from">' + opts(bags.includes('extra') ? 'extra' : 'fijos') + '</select>') +
    field('A', '<select class="input" name="to">' + opts('finde') + '</select>') + '</div>' +
    '<div class="quick">' + '<input name="amount" inputmode="decimal" autocomplete="off" placeholder="¿Cuánto?" aria-label="Cuánto"><button class="btn">Pasar</button></div></form>' +
    (c.on ? '<p class="note">Incluye ' + money(c.total) + ' que sobraron en ' + monthLabel(c.key).toLowerCase() + ' (fin de semana: ' + money(c.parts.finde) + ').</p>' :
      c.sheet ? '<p class="note">Este mes ya tiene un arrastre puesto en su hoja. Alfred no lo suma otra vez.</p>' : '') + '</section>';
}
FORMS.move = (fd, form) => {
  const err = moveMoney(form.dataset.key, fd.get('from'), fd.get('to'), evalAmt(fd.get('amount')));
  if (err) return toast(err);
  save(); render(); toast('Hecho. Queda apuntado en los cambios.');
};

/* ---------- Cambios de los últimos 7 días ---------- */
const HIST_DAYS = 7;
// Lo que no es un cambio suyo (lo mueve la sincronización o la propia pantalla).
const HIST_SKIP = { hist: 1, sheet: 1, cuentas: 1, cmp: 1, extraCats: 1, noteRules: 1, v: 1, feeSet: 1 };
const histState = () => JSON.parse(JSON.stringify({ finance: S.finance || null, car: S.car, tasks: S.tasks, fechas: S.fechas }, (k, v) => (HIST_SKIP[k] ? undefined : v)));
function histDiff(a, b, path, out) {
  if (jSame(a, b)) return out;
  // Una lista que aparece o desaparece entera se mira elemento a elemento.
  if (a === undefined && Array.isArray(b) && jKeys(b)) a = [];
  if (b === undefined && Array.isArray(a) && jKeys(a)) b = [];
  if (jObj(a) && jObj(b)) { new Set(Object.keys(a).concat(Object.keys(b))).forEach(k => histDiff(a[k], b[k], path.concat(k), out)); return out; }
  if (Array.isArray(a) && Array.isArray(b)) {
    const ka = jKeys(a), kb = jKeys(b);
    if (ka && kb) {
      new Set(ka.concat(kb)).forEach(k => histDiff(a[ka.indexOf(k)], b[kb.indexOf(k)], path.concat({ k }), out));
      return out;
    }
  }
  out.push({ p: path, a, b });
  return out;
}
function histText(ops, before) {
  const nameOf = x => (x && (x.name || x.note || x.text || x.cat)) || '';
  const what = x => [nameOf(x), typeof x.amount === 'number' ? money(x.amount) : ''].filter(Boolean).join(' · ');
  const added = ops.find(o => o.a === undefined && jObj(o.b)), gone = ops.find(o => o.b === undefined && jObj(o.a));
  const hecho = ops.find(o => o.p[0] === 'tasks' && o.p[o.p.length - 1] === 'done' && o.b === true);
  if (hecho) { const x = (before.tasks || []).find(t => t.id === hecho.p[1].k); if (x) return 'Hecho: ' + x.text; }
  if (added && added.b.from && added.b.to) return money(added.b.amount) + ' de ' + BAGS[added.b.from] + ' a ' + BAGS[added.b.to];
  if (added && what(added.b)) return 'Añadido: ' + what(added.b);
  if (gone && what(gone.a)) return 'Borrado: ' + what(gone.a);
  const o = ops[0];
  // Nombre de lo que se cambió: se busca en los datos de antes.
  let cur = before, label = '';
  for (const s of o.p) {
    if (cur == null) break;
    cur = typeof s === 'string' ? cur[s] : cur[(jKeys(cur) || []).indexOf(s.k)];
    if (jObj(cur) && nameOf(cur)) label = nameOf(cur);
  }
  const pot = o.p[1] === 'pots' ? o.p[2] : '';
  const fmt = v => (typeof v === 'number' ? money(v) : typeof v === 'string' ? v : '');
  const what2 = pot ? 'saldo de ' + pot : label || (o.p[0] === 'car' ? 'el coche' : 'las cuentas');
  return 'Cambiado: ' + what2 + (fmt(o.a) && fmt(o.b) ? ' (' + fmt(o.a) + ' → ' + fmt(o.b) + ')' : o.p[o.p.length - 1] === 'done' ? (o.b ? ' (hecho)' : ' (sin hacer)') : '');
}
const histRecent = () => (S.hist || []).filter(h => Date.now() - Date.parse(h.at) < HIST_DAYS * 864e5);
// Apunta lo que ha cambiado entre «antes» y ahora. Devuelve la anotación.
function histRecord(before) {
  const ops = histDiff(before, histState(), [], []).filter(o => !(o.p.length < 2 && o.a == null));
  if (!ops.length) return null;
  const h = { id: uid(), at: new Date().toISOString(), text: histText(ops, before), ops };
  S.hist = [h].concat(histRecent()).slice(0, 60);
  save();
  return h;
}
// Deshace un cambio sin tocar lo que se hizo después.
function histUndo(id) {
  const h = (S.hist || []).find(x => x.id === id);
  if (!h) return false;
  const root = { finance: S.finance, car: S.car, tasks: S.tasks, fechas: S.fechas };
  h.ops.slice().reverse().forEach(o => {
    let cur = root;
    for (let i = 0; i < o.p.length - 1; i++) {
      const s = o.p[i];
      cur = typeof s === 'string' ? cur[s] : cur[(jKeys(cur) || []).indexOf(s.k)];
      if (cur == null) return;
    }
    const s = o.p[o.p.length - 1];
    const i = typeof s === 'string' ? s : (jKeys(cur) || []).indexOf(s.k);
    if (typeof s !== 'string') {
      if (o.a === undefined) { if (i >= 0) cur.splice(i, 1); }
      else if (i < 0) cur.push(JSON.parse(JSON.stringify(o.a)));
      else if (jSame(cur[i], o.b)) cur[i] = JSON.parse(JSON.stringify(o.a));
      return;
    }
    const pot = o.p.includes('pots') && s === 'balance' && typeof o.a === 'number' && typeof o.b === 'number';
    if (pot) {
      cur[s] = Math.round((cur[s] + o.a - o.b) * 100) / 100;
      if (typeof cuQueue === 'function') cuQueue(o.p[o.p.length - 2], Math.round((o.a - o.b) * 100) / 100);
    } else if (jSame(cur[s], o.b)) {
      if (o.a === undefined) delete cur[s]; else cur[s] = JSON.parse(JSON.stringify(o.a));
    }
  });
  S.hist = S.hist.filter(x => x !== h);
  save();
  return true;
}
const histDay = at => { const d = ymd(new Date(at)); return d === today() ? 'Hoy' : d === addDays(today(), -1) ? 'Ayer' : fmtShort(d); };
function histCard() {
  const list = histRecent();
  return '<section class="card wide" id="histCard"><h3>Cambios de los últimos 7 días</h3>' + (list.length ? '<div class="hist">' + list.map(h =>
    '<div class="row"><span class="label">' + esc(h.text) + '<small class="sub">' + histDay(h.at) + ' · ' + new Date(h.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) + '</small></span>' +
    '<button class="btn small ghost" data-act="histUndo" data-id="' + h.id + '">Deshacer</button></div>').join('') + '</div>' : '<p class="note">Todavía no hay cambios.</p>') + '</section>';
}
ACTIONS.histUndo = el => { if (histUndo(el.dataset.id)) { render(); toast('Deshecho'); } };

// Cada toque o formulario se mira: si ha cambiado algo suyo, queda apuntado.
let histBefore = null;
['click', 'submit', 'change'].forEach(type => document.addEventListener(type, e => {
  if (histBefore || (e.target.closest && e.target.closest('[data-act="histUndo"],[data-act="copiaRestore"],[data-act="resetAll"]')) || e.target.id === 'importFile') return;
  histBefore = histState();
  setTimeout(() => { const b = histBefore; histBefore = null; if (histRecord(b) && (currentView() === 'finanzas')) histRefresh(); }, 0);
}, true));
// Solo se redibuja la lista, para no borrar lo que esté escribiendo.
function histRefresh() {
  const el = document.getElementById('histCard');
  if (el) el.outerHTML = histCard();
}
