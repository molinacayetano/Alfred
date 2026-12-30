'use strict';
/* =========================================================
   Alfred — Gastos del coche, traspasos, repetidos, grupos y Bizums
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
    (c.on ? '<p class="note">' + carryText(m, c) + '</p>' :
      c.sheet ? '<p class="note">Este mes ya tiene un arrastre puesto en su hoja. Alfred no lo suma otra vez.</p>' : '') + carryOut(key) + '</section>';
}
FORMS.move = (fd, form) => {
  const err = moveMoney(form.dataset.key, fd.get('from'), fd.get('to'), evalAmt(fd.get('amount')));
  if (err) return toast(err);
  save(); render(); toast('Pasado');
};

/* ---------- Gastos que se repiten cada mes o cada varios meses ---------- */
const REC_EVERY = [[1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']];
const recList = () => (S.finance && S.finance.rec) || [];
const recOf = e => e && e.rec ? recList().find(r => r.id === e.rec) : null;
const repText = n => n === 1 ? 'cada mes' : n === 12 ? 'cada año' : 'cada ' + n + ' meses';
const monthsBetween = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5));
const recDue = (r, key) => { const d = monthsBetween(r.start, key); return d >= 0 && d % r.every === 0; };
const nowKey = () => today().slice(0, 7);
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const recNote = e => { const r = recOf(e); return r ? '<small class="sub">↻ ' + repText(r.every) + '</small>' : ''; };
function recNext(r) {
  let k = r.start > nowKey() ? r.start : nowKey();
  for (let n = 0; n < 1200; n++) { if (recDue(r, k) && !(r.made || {})[k]) return k; k = addMonths(k + '-01', 1).slice(0, 7); }
  return k;
}
// Pone en cada mes ya creado lo que le toca. Cada mes se hace una sola vez: si lo borra, no vuelve.
function recApply() {
  let changed = false;
  recList().forEach(r => Object.keys(fin().months).sort().forEach(k => {
    if (!recDue(r, k) || (r.made || {})[k]) return;
    const list = fin().months[k].expenses, id = 'rec-' + r.id + '-' + k;
    if (!list.some(e => e.id === id || e.rec === r.id)) {
      const same = list.find(e => !e.rec && sameName(e.name, r.name)); // ya estaba (copiado o traído de la hoja)
      if (same) { same.rec = r.id; same.kind = r.kind; }
      else {
        const e = { id, rec: r.id, name: r.name, amount: r.amount, kind: r.kind };
        if (r.formula) e.formula = r.formula;
        if (r.group) e.group = r.group;
        list.push(e);
      }
    }
    (r.made = r.made || {})[k] = true; changed = true;
  }));
  return changed;
}
const recCopy = (to, from) => { to.name = from.name; to.amount = from.amount; to.kind = from.kind; ['formula', 'group'].forEach(f => { if (from[f]) to[f] = from[f]; else delete to[f]; }); };
// Quita lo ya puesto en los meses posteriores a «after».
function recClear(r, after) {
  Object.entries(fin().months).forEach(([k, m]) => { if (k <= after) return; m.expenses = m.expenses.filter(e => e.rec !== r.id); if (r.made) delete r.made[k]; });
}
function recStop(id, after) {
  const r = recList().find(x => x.id === id); if (!r) return;
  recClear(r, after);
  fin().rec = recList().filter(x => x !== r);
}
function recNew(data, every, start) {
  const r = { id: uid(), name: data.name, amount: data.amount, kind: data.kind, every, start, made: {} };
  ['formula', 'group'].forEach(f => { if (data[f]) r[f] = data[f]; });
  (fin().rec = fin().rec || []).push(r);
  return r;
}
// Lo que se marca al apuntar o editar un gasto de la lista. «was» es lo que venía marcado.
function recSave(e, every, was, key) {
  const after = key > nowKey() ? key : nowKey();
  let r = recOf(e);
  if (!every) {
    if (r) { recStop(r.id, key); delete e.rec; }
    if (e.kind === 'fijo') e.norep = true;
    return;
  }
  delete e.norep;
  if (!r) {
    if (every === was) return; // sigue como estaba: un fijo de siempre
    r = recNew(e, every, key); e.rec = r.id;
    Object.entries(fin().months).forEach(([k, m]) => {
      if (k <= after) r.made[k] = true; // lo ya pasado no se toca
      else m.expenses = m.expenses.filter(x => x.rec || x.kind !== 'fijo' || !sameName(x.name, e.name));
    });
    r.made[key] = true;
  } else if (every !== r.every) {
    recClear(r, after); r.every = every; r.start = key; r.made = r.made || {}; r.made[key] = true;
  }
  if (key < nowKey()) return; // corregir un mes pasado no cambia los siguientes
  recCopy(r, e);
  Object.entries(fin().months).forEach(([k, m]) => { if (k > key) m.expenses.filter(x => x.rec === r.id).forEach(x => recCopy(x, e)); });
}
const recDefault = e => { const r = recOf(e); return r ? r.every : e.id && e.kind === 'fijo' && !e.norep ? 1 : 0; };
function recField(cur) {
  const other = cur && !REC_EVERY.some(x => x[0] === cur);
  return field('¿Se repite?', '<select class="input" name="every" data-rec-every><option value="0">No</option>' +
    REC_EVERY.map(([v, l]) => '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + l + '</option>').join('') +
    '<option value="otro"' + (other ? ' selected' : '') + '>Cada otra cifra de meses…</option></select>' +
    '<input class="input' + (other ? '' : ' hidden') + '" name="everyn" type="number" min="1" max="60" inputmode="numeric" placeholder="¿Cada cuántos meses?" value="' + (other ? cur : '') + '">');
}
const recRead = fd => { const v = String(fd.get('every') || '0'); return Math.max(0, Math.min(60, Math.round(Number(v === 'otro' ? fd.get('everyn') : v) || 0))); };
const recWas = fd => Number(fd.get('was') || 0);
document.addEventListener('change', e => {
  const el = e.target;
  if (el.matches && el.matches('[data-rec-every]')) el.parentNode.querySelector('[name="everyn"]').classList.toggle('hidden', el.value !== 'otro');
  // Al elegir «Fijo» se propone cada mes.
  if (el.name === 'kind' && el.value === 'fijo') { const s = el.closest('form').querySelector('[data-rec-every]'); if (s && s.value === '0') s.value = '1'; }
});

function recCard(key) {
  const list = recList().slice().sort((a, b) => recNext(a).localeCompare(recNext(b)) || a.name.localeCompare(b.name));
  return '<section class="card" id="recCard"><h3>Gastos que se repiten</h3>' +
    (list.length ? list.map(r => '<div class="row"><span class="label" data-act="recEdit" data-id="' + r.id + '">' + esc(r.name) + '<small class="sub">' + repText(r.every) + ' · próximo: ' + monthLabel(recNext(r)).toLowerCase() + '</small></span>' +
      '<span class="meta editable" data-act="recEdit" data-id="' + r.id + '">' + money(r.amount) + '</span><button class="icon-btn del" data-act="recDel" data-id="' + r.id + '" aria-label="Dejar de repetir">×</button></div>').join('')
      : '<p class="note">Aquí salen los gastos que marque como repetidos. Se apuntan solos el mes que toca.</p>') +
    '<button class="btn small" data-act="recAdd" data-key="' + key + '">+ Añadir</button></section>';
}
function recModal(r, key) {
  const cur = r || { name: '', every: 1, kind: 'libre' };
  openModal(r ? 'Gasto que se repite' : 'Nuevo gasto que se repite',
    field('Nombre', inp('name', cur.name, 'required')) + amountField(amtText(cur.amount, cur.formula)) + recField(cur.every) +
    field(r ? 'Próxima vez' : 'Primera vez', inp('start', r ? recNext(r) : key, 'type="month" required')) +
    field('Día del cobro (opcional)', inp('dia', cur.dia || '', 'type="number" min="1" max="31" inputmode="numeric" placeholder="Ej.: 5"'), 'Así verá qué se cobra cada semana.') +
    field('Tipo', '<select class="input" name="kind"><option value="libre"' + (cur.kind !== 'fijo' ? ' selected' : '') + '>Variable o libre</option><option value="fijo"' + (cur.kind === 'fijo' ? ' selected' : '') + '>Fijo</option></select>') +
    field('Categoría', '<select class="input" name="group"><option value="">Normal</option>' + expGroups().concat(expGroups().includes('Coche') ? [] : ['Coche']).map(g => '<option value="' + esc(g) + '"' + (cur.group === g ? ' selected' : '') + '>' + esc(g) + '</option>').join('') + '</select>'), fd => {
    const raw = fd.get('amount'), name = String(fd.get('name')).trim(), every = recRead(fd), start = String(fd.get('start'));
    if (!name || !(evalAmt(raw) > 0)) { toast('Falta el nombre o el importe'); return false; }
    if (!every || !/^\d{4}-\d\d$/.test(start)) { toast('Elija cada cuánto y desde cuándo'); return false; }
    const data = { name, kind: fd.get('kind'), group: fd.get('group') || undefined };
    setAmount(data, raw);
    let x = r;
    if (!x) x = recNew(data, every, start);
    else {
      if (every !== x.every || start !== recNext(x)) { recClear(x, nowKey()); x.every = every; x.start = start; }
      recCopy(x, data);
      Object.entries(fin().months).forEach(([k, m]) => { if (k >= nowKey()) m.expenses.filter(e => e.rec === x.id).forEach(e => recCopy(e, data)); });
    }
    const dia = Math.round(Number(fd.get('dia'))); if (dia >= 1 && dia <= 31) x.dia = dia; else delete x.dia;
    recApply(); save(); render(); toast('Guardado');
  }, 'Guardar');
}
Object.assign(ACTIONS, {
  recAdd(el) { recModal(null, el.dataset.key); },
  recEdit(el) { recModal(recList().find(r => r.id === el.dataset.id)); },
  async recDel(el) {
    const r = recList().find(x => x.id === el.dataset.id);
    if (!await pregunta('¿Dejar de repetir «' + r.name + '»?\nLo ya apuntado hasta este mes se queda.', { si: 'Dejar de repetir' })) return;
    recStop(r.id, nowKey()); save(); render(); toast('Ya no se repite');
  }
});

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
  // Los regalos de la paga extra también admiten Bizum (lo que va a un ahorro, no)
  [cur, prev].forEach(k => { if (months[k] && months[k].extra) months[k].extra.items.forEach(i => { if (i.amount > 0 && !extraPot(i)) out.push({ id: i.id, key: k, type: 'extra', date: k + '-01', name: i.name, it: i }); }); });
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
    block('Gasto semanal', 'spends') + block('Fijos y variables', 'expenses') + block('Paga extra', 'extra'), fd => {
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
// Las partes que ya están escritas en el motivo. Solo valen si suman justo el gasto.
function notePieces(s) {
  const out = [], rest = String(s.note || '').replace(/\s*([^,]*?[^\s,\d][^,]*?)\s+(\d+(?:[.,]\d{1,2})?)\s*€?\s*(?:,\s+|$)/g, (_, name, n) => { out.push({ name: name.trim(), amount: r2(Number(n.replace(',', '.'))) }); return ''; });
  return out.length > 1 && !rest.trim() && Math.abs(sum(out, p => p.amount) - s.amount) < 0.005 ? out : [];
}
function splitSpend(key, id, amount, cat, note) {
  const m = fin().months[key], s = m.spends.find(x => x.id === id);
  if (!s || !(amount > 0) || amount >= s.amount) return 'La parte debe ser menor que el gasto.';
  if (!cat) return 'Elija la categoría.';
  // Si el motivo ya decía «Cena 23,2, Cerveza 3,5», la parte también sale del motivo.
  const pz = notePieces(s), hit = pz.findIndex(p => p.amount === r2(amount) && (!note || plain(p.name) === plain(note)));
  if (hit >= 0) {
    const [p] = pz.splice(hit, 1);
    note = note || p.name;
    s.note = pz.length === 1 ? pz[0].name : pz.map(x => x.name + ' ' + amtText(x.amount)).join(', ');
    setAmount(s, amtText(r2(s.amount - amount)));
  } else lessAmount(s, amount);
  const part = { id: uid(), week: s.week, cat, note, amount: r2(amount) };
  if (s.date) part.date = s.date;
  if (s.row != null) part.row = s.row;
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
    const key = el.dataset.key, id = el.dataset.id, s = fin().months[key].spends.find(x => x.id === id), pz = notePieces(s);
    openModal('Separar una parte', '<p class="note">De «' + esc(s.note || s.cat) + '» (' + money(s.amount) + '). La parte queda como gasto propio, en la misma semana' + (s.date ? ' y el mismo día' : '') + '.</p>' +
      (pz.length ? '<div class="sp-pz">' + pz.map(p => '<button type="button" class="btn small ghost" data-act="splitPiece" data-c="' + esc(s.cat) + '" data-n="' + esc(p.name) + '" data-v="' + amtText(p.amount) + '">' + esc(p.name) + ' · ' + money(p.amount) + '</button>').join('') + '</div>' : '') +
      field('¿Cuánto?', moneyInput('amount', '', 'required')) + field('Categoría', catFields('')) + field('Qué es', inp('note', '', 'placeholder="Ej.: regalo del tío"')), fd => {
      const err = splitSpend(key, id, evalAmt(fd.get('amount')), readCat(fd), String(fd.get('note') || '').trim());
      if (err) { toast(err); return false; }
      save(); render(); toast('Separado');
    }, 'Separar');
  },
  // Un toque en la parte rellena las tres casillas
  splitPiece(el) {
    const f = document.getElementById('modalForm'), put = (n, v) => { const i = f.querySelector('[name="' + n + '"]'); i.value = v; i.dispatchEvent(new Event(i.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
    put('amount', el.dataset.v); put('note', el.dataset.n);
    const cat = guessCat(el.dataset.n); if (cat && cat !== el.dataset.c && fin().cats.includes(cat)) put('cat', cat);
  }
});
