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
  if (added && added.b.who !== undefined) return 'Bizum' + (added.b.who ? ' de ' + added.b.who : '') + ': ' + money(sum(ops.filter(o => o.a === undefined && jObj(o.b) && o.b.who !== undefined), o => o.b.amount));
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

/* ---------- Norma: los gastos repetidos se agrupan, se despliegan y salen todos ---------- */
const openGroups = new Set();
function groupRows(id, items, nameOf, amountOf, rowFn) {
  const g = new Map();
  items.forEach(x => { const n = String(nameOf(x) || 'Sin nombre').trim(), k = n.toLowerCase(); if (!g.has(k)) g.set(k, { n, list: [] }); g.get(k).list.push(x); });
  return Array.from(g).map(([k, v]) => {
    if (v.list.length === 1) return rowFn(v.list[0]);
    const gid = id + '|' + k;
    return '<details class="grupo" data-g="' + esc(gid) + '"' + (openGroups.has(gid) ? ' open' : '') + '><summary><span>' + esc(v.n) + ' <small>' + v.list.length + ' ›</small></span><span class="meta">' + money(sum(v.list, amountOf)) + '</span></summary>' + v.list.map(rowFn).join('') + '</details>';
  }).join('');
}
document.addEventListener('toggle', e => {
  const g = e.target.dataset && e.target.dataset.g; if (!g) return;
  if (e.target.open) openGroups.add(g); else openGroups.delete(g);
}, true);

/* ---------- Bizums: se reparten entre varios gastos, enteros o en parte ---------- */
const backText = x => (x.back || []).map(b => 'Bizum' + (b.who ? ' de ' + b.who : '') + ' −' + money(b.amount)).join(' · ');
// Resta una parte y deja la cuenta a la vista («45-20»), como en la hoja.
function lessAmount(x, amount) {
  const text = amtText(x.amount, x.formula) + '-' + amtText(amount);
  setAmount(x, text);
}
function bizumItems() {
  const months = fin().months, from = addDays(today(), -62), out = [];
  Object.keys(months).sort().forEach(k => months[k].spends.forEach(s => {
    const date = s.date || months[k].weeks[s.week] || k + '-01';
    if (s.amount > 0 && date >= from) out.push({ id: s.id, key: k, type: 'spends', date, name: s.note || s.cat || 'Gasto', it: s });
  }));
  out.sort((a, b) => b.date.localeCompare(a.date));
  const cur = today().slice(0, 7), prev = addMonths(cur + '-01', -1).slice(0, 7);
  [cur, prev].forEach(k => { if (months[k]) months[k].expenses.forEach(e => { if (e.amount > 0) out.push({ id: e.id, key: k, type: 'expenses', date: e.date || k + '-01', name: e.name, it: e }); }); });
  return out;
}
// shares: [{ id, amount }]. Devuelve el aviso de error, o '' si queda repartido.
function bizumApply(total, who, shares) {
  if (!(total > 0)) return 'Escriba cuánto le han enviado.';
  const all = bizumItems(), list = shares.filter(x => x.amount > 0);
  if (!list.length) return 'Ponga cuánto va a cada cosa.';
  if (sum(list, x => x.amount) > total + 0.001) return 'Ha repartido más de lo que le han enviado.';
  for (const x of list) {
    const t = all.find(a => a.id === x.id);
    if (!t) return 'Ese gasto ya no está.';
    if (x.amount > t.it.amount + 0.001) return 'En «' + t.name + '» solo hay ' + money(t.it.amount) + '.';
  }
  const bid = uid();
  list.forEach(x => {
    const t = all.find(a => a.id === x.id);
    lessAmount(t.it, x.amount);
    (t.it.back = t.it.back || []).push({ id: bid + '-' + x.id, who, amount: r2(x.amount), date: today() });
  });
  return '';
}
function bizumModal(only) {
  const all = bizumItems(), list = only ? all.filter(x => x.id === only) : all;
  if (!list.length) return toast('No hay gastos recientes a los que asociarlo');
  const row = x => '<div class="row bz"><span class="label" data-act="bzFill">' + esc(x.name) + '<small class="sub">' + fmtShort(x.date) + ' · ' + money(x.it.amount) + (x.it.back && x.it.back.length ? ' · ' + esc(backText(x.it)) : '') + '</small></span><input class="input" data-bz="' + x.id + '" name="bz_' + x.id + '" inputmode="decimal" autocomplete="off" placeholder="0"></div>';
  const block = (title, type) => { const l = list.filter(x => x.type === type); return l.length ? '<div class="sub-h">' + title + '</div>' + l.map(row).join('') : ''; };
  openModal('Me han hecho un Bizum', field('¿Cuánto?', moneyInput('total', '', 'data-bz-total required')) + field('¿Quién?', inp('who', '', 'placeholder="Ej.: Mamá"')) +
    '<p class="note">Ponga cuánto va a cada cosa. Puede ser solo una parte. Tocar el nombre rellena la cifra.</p><p class="bz-left" id="bzLeft"></p>' +
    block('Gasto semanal', 'spends') + block('Fijos y variables', 'expenses'), fd => {
    const shares = list.map(x => ({ id: x.id, amount: evalAmt(fd.get('bz_' + x.id)) || 0 }));
    const err = bizumApply(evalAmt(fd.get('total')), String(fd.get('who') || '').trim(), shares);
    if (err) { toast(err); return false; }
    save(); render(); toast('Bizum repartido');
  }, 'Guardar');
}
const bzAssigned = () => sum(Array.from(document.querySelectorAll('[data-bz]')), i => evalAmt(i.value) || 0);
function bzShow() {
  const el = document.getElementById('bzLeft'), t = document.querySelector('[data-bz-total]');
  if (el && t) { const left = r2((evalAmt(t.value) || 0) - bzAssigned()); el.textContent = 'Queda por repartir: ' + money(left); el.classList.toggle('neg', left < 0); }
}
document.addEventListener('input', e => { if (e.target.dataset && (e.target.dataset.bz !== undefined || e.target.dataset.bzTotal !== undefined)) bzShow(); });

/* ---------- Separar una parte de un gasto (un ticket con varias cosas) ---------- */
function splitSpend(key, id, amount, cat, note) {
  const m = fin().months[key], s = m.spends.find(x => x.id === id);
  if (!s || !(amount > 0) || amount >= s.amount) return 'La parte debe ser menor que el gasto.';
  if (!cat) return 'Elija la categoría.';
  lessAmount(s, amount);
  const part = { id: uid(), week: s.week, cat, note, amount: r2(amount) };
  if (s.date) part.date = s.date;
  m.spends.push(part);
  return '';
}
Object.assign(ACTIONS, {
  bizum(el) { if (typeof plusClose === 'function') plusClose(); bizumModal(el.dataset.id); },
  bzFill(el) {
    const input = el.parentNode.querySelector('[data-bz]'), t = document.querySelector('[data-bz-total]');
    const item = bizumItems().find(x => x.id === input.dataset.bz);
    const free = r2((evalAmt(t.value) || 0) - bzAssigned() + (evalAmt(input.value) || 0));
    input.value = item && free > 0 ? amtText(Math.min(free, item.it.amount)) : item && !t.value ? amtText(item.it.amount) : '';
    bzShow();
  },
  splitSpend(el) {
    const key = el.dataset.key, id = el.dataset.id, s = fin().months[key].spends.find(x => x.id === id);
    openModal('Separar una parte', '<p class="note">De «' + esc(s.note || s.cat) + '» (' + money(s.amount) + '). La parte sale de aquí y queda como gasto propio.</p>' +
      field('¿Cuánto?', moneyInput('amount', '', 'required')) + field('Categoría', catFields('')) + field('Qué es', inp('note', '', 'placeholder="Ej.: regalo del tío"')), fd => {
      const err = splitSpend(key, id, evalAmt(fd.get('amount')), readCat(fd), String(fd.get('note') || '').trim());
      if (err) { toast(err); return false; }
      save(); render(); toast('Separado');
    }, 'Separar');
  }
});
