'use strict';
/* 27-12-2026: revisión del banco con pregunta de Sí o No y reparto de un gasto en partes.
   Cada parte se une a algo ya apuntado (no se suma otra vez) o se apunta como nueva. */
(function () {
  const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const KINDS = { mio: ['Gasto mío', 'var(--accent)'], casa: ['Ayuda a casa', 'var(--teal)'], debia: ['Lo debía', 'var(--violet)'], deben: ['Me lo devuelven', 'var(--warn)'] };
  const rowKey = r => r.date + '|' + r2(Math.abs(r.amount)) + '|' + (r.desc || '');
  let menu = null; // reparto en curso
  // Hasta alfred-85 el concepto empezaba por «Fecha valor: …» y la fecha era la del apunte
  const oldKey = k => { const x = k.match(/^[^|]*\|([^|]*)\|Fecha valor: (\d\d)\/(\d\d)\/(\d{4})(?: · )?(.*)$/); return x ? x[4] + '-' + x[3] + '-' + x[2] + '|' + x[1] + '|' + x[5] : k; };
  const sameKey = (a, b) => a === b || (a.length > 40 && b.length > 40 && (a.startsWith(b) || b.startsWith(a)));
  // Gastos que se apuntaron por leer mal el PDF: eran ingresos, o ya estaban apuntados con otro nombre
  function misread(rows, auto) {
    const out = [], linked = new Set([].concat(...auto.filter(a => a.items.length && !a.duda).map(a => a.rows)));
    const bad = (text, date, amount) => {
      const x = String(text || '').match(/Fecha valor: (\d\d)\/(\d\d)\/(\d{4})(?: · )?(.*)$/); if (!x) return false;
      const k = x[3] + '-' + x[2] + '-' + x[1] + '|' + r2(amount) + '|' + x[4];
      const r = rows.find(y => sameKey(rowKey(y), k)); return !!r && (r.amount > 0 || linked.has(r));
    };
    Object.values(fin().months).forEach(m => [['spends', 'note'], ['casa', 'desc'], ['debia', 'desc']].forEach(([l, t]) => (m[l] || []).forEach(s => { if (bad(s[t], s.date, r2(s.amount + sum(s.back || [], b => b.amount)))) out.push({ m, l, s }); })));
    return out;
  }

  /* Lo ya repartido no se vuelve a preguntar aunque suba el mismo extracto */
  const build = audBuild;
  audBuild = function (rows, key, file) {
    guarda(rows);
    const m = fin().months[key], ant = fin().months[addMonths(key + '-01', -1).slice(0, 7)] || {}; // lo explicado en el mes anterior tampoco vuelve a salir
    const seen = (m.audRows || []).concat(ant.audRows || []).map(oldKey), usedIn = (m.audIns || []).concat(ant.audIns || []).map(oldKey);
    const keep = rows.filter(r => { const l = r.amount > 0 ? usedIn : seen, i = l.findIndex(k => sameKey(k, rowKey(r))); if (i < 0) return true; l.splice(i, 1); return false; });
    const mes = repMes(rows, key), sig = keep.filter(r => mes.sig.has(r));
    sig.forEach(r => keep.splice(keep.indexOf(r), 1));
    const solved = repasoSolve(keep, key), ids = solved.ids;
    const sp = m.spends, ex = m.expenses, xt = m.extra, al = m.alloc, free = x => !ids.includes(x.id);
    m.spends = sp.filter(free); m.expenses = ex.filter(free); m.alloc = al.filter(free);
    if (xt) m.extra = Object.assign({}, xt, { items: xt.items.filter(free) });
    let out;
    try { out = build(keep.filter(r => !solved.done.has(r)), key, file); } finally { m.spends = sp; m.expenses = ex; m.alloc = al; m.extra = xt; }
    out.mes = mes; out.sig = mes.sig; out.outside = sig.concat(out.outside);
    if (mes.pay && mes.pay.date < out.per.from) { out.outside = out.outside.filter(r => r !== mes.pay); out.inOk.push({ r: mes.pay, name: 'Sueldo' }); }
    out.rows = rows; out.handled = rows.length - keep.length - sig.length; out.auto = solved.auto; out.spent = solved.done;
    out.misread = misread(rows, out.auto);
    out.fixes = repShared(rows, key).fixes;
    ((audSol && audSol.key === key && audSol.quitar) || []).forEach(q => {
      const l = m.expenses.filter(e => plain(e.name).trim() === plain(q.name).trim() && near(e.amount, q.amount));
      l.slice(q.keep).forEach(e => out.fixes.push({ id: 'd' + e.id, ref: e, name: e.name, to: 0, del: true, why: q.why }));
    });
    // Apuntado dos veces y el banco solo lo muestra una
    out.only.filter(i => i.src === 'lista' && !out.fixes.some(x => x.ref === i.ref)).forEach(i => {
      const twin = m.expenses.find(e => e !== i.ref && plain(e.name).trim() === plain(i.name).trim() && near(e.amount, i.ref.amount) && !out.only.some(o => o.ref === e));
      if (twin) out.fixes.push({ id: 'd' + i.ref.id, ref: i.ref, name: i.name, to: 0, del: true, why: 'Está apuntado dos veces y el banco solo muestra un pago.' });
    });
    out.fixes = out.fixes.filter(x => !(m.audSame || []).includes(x.id));
    out.found = busca(out, m, ant);
    return out;
  };

  // Lo que parece «en Alfred y no en el banco»: antes de decirlo, se busca su importe exacto en todo el extracto,
  // también entre los movimientos ya vistos que no tienen apunte con nombre. Primero, los pagos con tarjeta.
  function busca(out, m, ant) {
    const pay = Object.assign({}, ant.audPay, m.audPay), used = [], dueno = {};
    // Solo cuenta lo unido a un apunte que sigue existiendo, y se guarda a cuál, para poder decirlo
    [ant, m].forEach(mm => (mm.spends || []).concat(mm.expenses || [], mm.alloc || [], mm.extra ? mm.extra.items : []).forEach(x => ((mm.audPay || {})[x.id] || []).forEach(p => { const k = p[2] + '|' + p[1], n = x.note || x.name || x.cat || 'Gasto'; used.push(k); (dueno[k] = dueno[k] || []).push(n); })));
    const card = r => /compra|pago movil|pago m[oó]vil/i.test(r.desc) ? 0 : 1, found = [];
    out.only = out.only.filter(i => {
      if (pay[i.ref.id]) return false;
      const lejos = r => i.ref.paid ? Math.abs(diffDays(i.ref.paid, r.date)) : 0; // la fecha que marcó, primero
      const r = out.rows.filter(r => r.amount < 0 && Math.abs(r.amount + i.amount) < 0.011 && r.date >= out.per.from && r.date <= out.per.to && !out.matched.some(x => x.o.date === r.date && x.o.abs === -r.amount && x.o.desc === r.desc))
        .sort((a, b) => lejos(a) - lejos(b) || card(a) - card(b) || a.date.localeCompare(b.date)).find(r => { const k = r.date + '|' + r2(-r.amount); if (used.includes(k)) return false; used.push(k); return true; });
      if (!r) {
        const o = out.rows.find(r => r.amount < 0 && Math.abs(r.amount + i.amount) < 0.011 && dueno[r.date + '|' + r2(-r.amount)]);
        i.ya = o ? 'El pago del ' + o.date.slice(8) + '/' + o.date.slice(5, 7) + ' ya está unido a «' + dueno[o.date + '|' + r2(-o.amount)].join('» y «') + '»' : '';
        return true;
      }
      found.push({ id: i.ref.id, name: i.name, amount: i.amount, desc: r.desc, date: r.date });
      return false;
    });
    return found;
  }

  const casaBudget = m => sum(m.alloc.filter(a => /ayuda a casa/i.test(a.name)), a => a.amount);
  const casaSpent = m => sum(m.casa || [], c => c.amount);

  // De los movimientos de este mes, cuántos están explicados
  const pend = () => aud.missing.concat(aud.doubts.map(x => x.o));
  function ring() {
    const total = aud.rows.length - aud.outside.length, solved = total - pend().length - aud.auto.filter(a => a.duda).length;
    const L = 2 * Math.PI * 52, p = total ? Math.max(0, Math.min(1, solved / total)) : 1, c = p === 1 ? 'var(--ok)' : 'var(--accent)';
    const html = '<div class="bk-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="bg"/><circle class="v" cx="60" cy="60" r="52" style="stroke:' + c + ';color:' + c + ';stroke-dasharray:' + (L * (shown || 0)) + ' ' + L + '" data-d="' + (L * p) + ' ' + L + '"/></svg><b>' + solved + '/' + total + '<small>resueltos</small></b></div>';
    shown = p;
    return html;
  }
  let shown = 0;
  let wasMenu = false;
  const box = body => {
    const m = document.getElementById('modal'), old = !m.classList.contains('hidden') && $('.modal-box.bk', m), y = old ? old.scrollTop : 0;
    m.innerHTML = '<div class="modal-box aud-wiz bk' + (old ? '' : ' fresh') + '">' + body + '</div>'; m.classList.remove('hidden');
    if (!!menu === wasMenu) m.firstChild.scrollTop = y;
    wasMenu = !!menu;
    setTimeout(() => $$('.bk-ring .v', m).forEach(c => { c.style.strokeDasharray = c.dataset.d; }), 60);
  };
  const bankRow = o => '<div class="row"><span class="label">' + esc(o.desc || 'Sin concepto') + '<small class="sub">' + fmtShortY(o.date) + ' · banco</small></span><span class="meta">' + money(o.abs) + '</span></div>';
  const btn = (act, v, label, cls) => '<button type="button" class="btn ' + (cls || '') + '" data-act="' + act + '" data-v="' + v + '">' + label + '</button>';

  /* ---------- Una sola pantalla ---------- */
  // Todo cambio se guarda en el mes y la revisión se vuelve a calcular. Así «Deshacer» siempre funciona.
  const past = [], folds = new Set();
  const remake = () => { const c = aud.check; aud = Object.assign(audBuild(aud.rows, aud.key, aud.file), { kind: 'personal', check: c }); };
  // «Volver al de antes» también devuelve los ahorros que se hayan movido
  const snap = () => JSON.stringify({ m: fin().months, p: Object.entries(fin().pots || {}).map(([n, p]) => [n, p.balance]) });
  const unsnap = b => { const o = JSON.parse(b); o.p.forEach(([n, v]) => { if (fin().pots[n]) potAdd(n, r2(v - fin().pots[n].balance)); }); fin().months = o.m; };

  /* 30-12-2026: el saldo de Alfred y el del banco tienen que coincidir (como mucho, 5 € de diferencia).
     «exp» es lo que Alfred cree que hay el día del extracto, con lo que el banco ya demuestra que salió. */
  function saldo() {
    const c = aud.check, key = aud.key, m = fin().months[key]; if (!c || c.bal == null || !c.date) return null;
    const next = addMonths(key + '-01', 1), end = addDays(next, -1), last = end > aud.per.to ? end : aud.per.to, cut = c.date < last ? c.date : last;
    const bank = r2(c.bal - sum(aud.rows.filter(r => r.date > cut && !aud.spent.has(r)), r => r.amount));
    const late = aud.outside.filter(r => (r.date > aud.per.to || aud.sig.has(r)) && r.date <= cut);
    const seen = new Set((m.audIds || []).concat(...aud.auto.map(a => a.items), aud.matched.map(x => x.i.ref.id)));
    const tick = sinHacer(key).filter(x => seen.has(x.id));
    // Sin el ajuste anterior ni el sueldo marcado a mano: aquí manda lo que trae el extracto
    const old = [m.bankAdj, m.bankLate], paid = m.cobrado, due = m.sinCobrar; delete m.sinCobrar; delete m.bankAdj; delete m.bankLate; delete m.cobrado;
    let exp = santanderNow(key); if (paid) m.cobrado = paid; if (due) m.sinCobrar = due; m.bankAdj = old[0]; m.bankLate = old[1]; if (!old[0]) delete m.bankAdj; if (!old[1]) delete m.bankLate;
    exp -= sum(tick, x => x.amount);
    exp -= sum(m.expenses.filter(e => sinPagar(key, e) && seen.has(e.id)), e => e.amount); // el banco ya los muestra pagados
    exp += sum(m.spends.concat(m.expenses).filter(x => x.date && x.date > cut), x => x.amount); // apuntado después del extracto
    exp += sum(m.alloc.filter(a => a.done && a.done.date > cut && !noTransfer(a) && !seen.has(a.id)), a => xferAmt(key, a)) + sum((m.extra ? m.extra.items : []).filter(i => i.done && i.done.date > cut && !noExtraTick(i) && !seen.has(i.id)), i => i.amount);
    exp += sum(sanMovs(key).filter(x => x.date > cut), x => x.amount);
    const lateSum = r2(sum(late, r => r.amount)), first = !finKeys().some(k => k < key && fin().months[k].bankAdj);
    const prev = aud.outside.filter(r => r.date < aud.per.from), open = r2(c.bal - sum(aud.rows, r => r.amount) + sum(prev, r => r.amount));
    return { bank, cut, exp: r2(exp), tick, late, lateSum, adj: r2(bank - exp - lateSum), open: first ? open : null, big: prev.filter(r => Math.abs(r.amount) >= 50) };
  }
  function saldoHtml() {
    const s = saldo(); if (!s) return '<div class="bk-h">Saldo del banco</div><p class="note">Este repaso no tiene el saldo. Suba otra vez el extracto y lo cuadro.</p>';
    const why = [];
    if (s.open) why.push('Antes de este mes ya había ' + money(s.open) + (s.big.length ? ', con ' + s.big.map(r => money(r.amount) + ' de «' + short(r.desc).slice(0, 70) + '» (' + fmtShort(r.date) + ')').join(' y ') : '') + '.');
    if (s.late.length) why.push(s.late.length + (s.late.length === 1 ? ' movimiento es' : ' movimientos son') + ' ya del mes siguiente: ' + signed(s.lateSum) + '.');
    if (s.tick.length) why.push('Marco como hechas: ' + s.tick.map(x => x.name).join(', ') + '.');
    if (s.open != null) why.push('Sin explicar: ' + signed(r2(s.adj - s.open)) + '.');
    return '<div class="bk-h">Saldo del banco</div><div class="bk-q">' + line('Pone el banco', fmtShort(s.cut), money(s.bank)) + line('Salía en Alfred', '', money(s.exp)) + line('Lo ajusto', 'Al dar el mes por bueno', signed(r2(s.bank - s.exp))) + '<p class="note">' + esc(why.join(' ')) + '</p></div>';
  }
  // Deja Alfred igual que el banco
  function cuadra() {
    let s = saldo(); if (!s) return null;
    const key = aud.key, m = fin().months[key];
    s.tick.forEach(x => ACTIONS[x.list === 'extra' ? 'finTickX' : 'finTick']({ dataset: { key, id: x.id } }));
    s = saldo();
    m.bankAdj = { v: s.adj, bal: s.bank, date: s.cut }; if (!s.adj) delete m.bankAdj;
    m.bankLate = s.late.map(r => ({ d: r.date, a: r.amount, t: r.desc })); if (!s.late.length) delete m.bankLate;
    const p = fin().months[addMonths(key + '-01', -1).slice(0, 7)]; if (p) delete p.bankLate;
    return s;
  }
  function step(fn) {
    const before = snap(), err = fn();
    if (err) { toast(err); return false; }
    past.push(before); if (past.length > 15) past.shift();
    menu = null; remake(); save(); render(); audWizShow(); return true;
  }
  // Ajusta solo lo que no admite duda: el importe exacto del banco y su parte real de lo compartido
  let tuned = [];
  function tune() {
    tuned = []; const before = snap(), m = fin().months[aud.key], kept = m.audSame || [];
    const set = (ref, name, raw, back) => {
      const was = ref.amount, f = String(ref.formula || '').replace(/\s/g, ''), d = r2(evalAmt(raw) - was), x = f.match(/^(.*\+)([\d.,]+)$/);
      if (!back && x && Math.abs(d) <= 0.5 && parseNum(x[2]) + d > 0) raw = x[1] + txt(r2(parseNum(x[2]) + d));
      setAmount(ref, raw); if (back) ref.back = back.map(b => Object.assign({ id: uid() }, b)); tuned.push([name, was, ref.amount]); };
    aud.fixes.filter(x => !x.del).forEach(x => set(x.ref, x.name, x.raw, x.back));
    // Repetido en Alfred y una sola vez en el banco: se quita el que sobra
    aud.fixes.filter(x => x.del).forEach(x => { m.expenses = m.expenses.filter(e => e !== x.ref); tuned.push([x.name, x.ref.amount, 0, true]); });
    // El sueldo y la paga extra, al céntimo
    aud.inOk.forEach(({ r, name }) => {
      const x = name === 'Sueldo', was = x ? m.salary : m.extra.income; if (Math.abs(was - r.amount) < 0.005) return;
      if (x) put(m, r.amount, null, 'salary', 'salaryFormula'); else m.extra.income = r.amount;
      tuned.push([name, was, r.amount, false, true]);
    });
    // Un traspaso a los ahorros: manda lo que salió del banco. La diferencia va al apartado más grande
    aud.auto.filter(a => /^Traspaso a sus ahorros/.test(a.txt)).forEach(a => {
      const l = a.items.filter(id => !(m.audIds || []).includes(id) && aud.auto.filter(y => y.items.includes(id)).length === 1).map(id => { const al = m.alloc.find(x => x.id === id); return al ? { ref: al, list: 'alloc', v: xferAmt(aud.key, al) } : { ref: m.extra.items.find(x => x.id === id), list: 'extra' }; }).filter(x => x.ref);
      if (!l.length || l.length !== a.items.length) return;
      l.forEach(x => { if (x.v == null) x.v = x.ref.amount; });
      const real = r2(-sum(a.rows, r => r.amount)), d = r2(real - sum(l, x => x.v)), big = l.sort((x, y) => y.v - x.v)[0];
      if (Math.abs(d) < 0.5 || Math.abs(d) > real / 2 || big.v + d <= 0) return;
      set(big.ref, big.ref.name, txt(r2(big.ref.amount + d))); cuadraHecho(aud.key, big.ref, big.list);
    });
    const one = (i, abs) => {
      const x = i.ref; if (kept.includes('t' + x.id) || i.src === 'extra' || i.src === 'reparto') return;
      const d = r2(abs - sum(x.back || [], b => b.amount)); // lo suyo, sin los Bizum
      if (d > 0 && d !== r2(x.amount) && Math.abs(d - x.amount) <= 0.5) set(x, i.name, x.back && x.back.length ? [abs].concat(x.back.map(b => b.amount)).map(txt).join('-') : txt(d));
    };
    aud.matched.forEach(x => one(x.i, x.o.abs));
    // Un gasto suelto resuelto con sus propios pagos
    const find = id => { const e = m.expenses.find(x => x.id === id), s = m.spends.find(x => x.id === id); return e ? { src: 'lista', ref: e, name: e.name } : s ? { src: 'gasto', ref: s, name: s.note || s.cat } : null; };
    const shared = (fin().comp || []).map(c => plain(c.item).trim());
    aud.auto.filter(a => a.items.length === 1 && !a.duda && !/^(Compra entre|Compartido)|suyos /.test(a.txt)).forEach(a => {
      const i = find(a.items[0]), v = r2(-sum(a.rows, r => r.amount)); if (!i || shared.includes(plain(i.name).trim())) return;
      if (!(i.ref.back || []).length && v > 0 && v !== r2(i.ref.amount) && Math.abs(v - i.ref.amount) <= 0.5) set(i.ref, i.name, txt(v));
    });
    if (tuned.length) { past.push(before); remake(); save(); render(); }
  }
  // La reparación anterior quitaba Bizum buenos a los regalos pagados en varias veces. Aquí se devuelven, una sola vez:
  // un Bizum del mes cuyo concepto es justo la persona del regalo («Concepto papa» → «Regalos papá»).
  function repara() {
    let rows = [], n = 0; try { rows = JSON.parse(localStorage.getItem('alfred_banco') || '[]'); } catch (e) {}
    if (!rows.length) return;
    Object.entries(fin().months).forEach(([k, m]) => {
      if (m.bzFix || !m.extra) return;
      m.extra.items.forEach(x => {
        const word = plain(x.name || '').trim().split(' ').pop();
        if (!/regal/i.test(x.name || '') || word.length < 4 || (x.back || []).length) return;
        const hits = rows.filter(r => r[1] > 0 && r[0].slice(0, 7) === k && /bizum de /i.test(r[2]) && plain(r[2]).trim().endsWith('concepto ' + word));
        const b = r2(sum(hits, r => r[1])); if (!(b > 0 && b < x.amount)) return;
        setAmount(x, String(x.formula || amtText(x.amount)) + hits.map(r => '-' + amtText(r[1])).join(''));
        x.back = hits.map(r => ({ id: uid(), who: r[2].replace(/^.*?bizum de /i, '').split(' ')[0], amount: r[1], date: r[0] }));
        m.bzFix = true; n++;
      });
    });
    if (n) { save(); render(); }
  }
  setTimeout(repara, 1500);
  audWizStart = function () { finding = false; repara(); Object.values(fin().months).forEach(desglosa); past.length = 0; folds.clear(); shown = 0; menu = null; remake(); tune(); audWizShow(); };
  const line = (label, sub, amt, more) => '<div class="row"><span class="label">' + esc(label) + (sub ? '<small class="sub">' + esc(sub) + '</small>' : '') + '</span><span class="meta">' + amt + '</span>' + (more || '') + '</div>';
  const mini = (act, i, label, on) => '<button type="button" class="bk-chip' + (on ? ' on' : '') + '" data-act="' + act + '" data-i="' + i + '">' + label + '</button>';
  const sect = (id, title, n, body) => '<details class="bk-g" data-bkf="' + id + '"' + (folds.has(id) ? ' open' : '') + '><summary><span>' + title + '</span><small>' + n + '</small></summary><div class="bk-in">' + body + '</div></details>';
  const net = l => { const v = r2(sum(l, r => r.amount)); return v > 0 ? '+' + money(v) : money(-v); };
  const short = d => String(d || 'Sin concepto').replace(/,? ?Tarj(eta|\.).*$/i, '').replace(/,? ?Comision.*$/i, '');
  ACTIONS.repSeguir = () => {
    const g = repGuardado(); if (!g) { render(); return; }
    if (!aud || aud.kind !== 'personal' || aud.key !== g.key) { aud = Object.assign(audBuild(g.rows, g.key, g.file), { kind: 'personal', check: g.check }); tuned = g.tuned || []; past.length = 0; shown = 0; }
    finding = false; menu = null; finTab = 'personal'; repara(); remake(); audWizShow();
  };
  ACTIONS.repDejar = async () => { if (await pregunta('¿Descartar el repaso?\nLo que ya corrigió se queda guardado.', { si: 'Descartar' })) { repBorra(); aud = null; audSol = null; render(); } };
  audWizShow = function () {
    if (document.getElementById('modal').classList.contains('hidden')) finding = false; // cerró tocando fuera
    if (menu) return drawMenu();
    if (finding) return drawFind();
    const v = audVerdict(aud), dudas = aud.auto.filter(a => a.duda), ok = aud.auto.filter(a => !a.duda), only = v.only, m = fin().months[aud.key];
    const todo = aud.doubts.length + aud.missing.length + dudas.length + aud.fixes.length, c = aud.check;
    repGuarda(todo ? (todo === 1 ? 'Queda 1 cosa.' : 'Quedan ' + todo + ' cosas.') : '', { tuned });
    let h = ring() + '<h2>' + (todo ? (todo === 1 ? 'Queda 1 cosa' : 'Quedan ' + todo + ' cosas') : 'Todo resuelto') + '</h2>';
    h += '<div class="bk-chips bk-buscar">' + btn('bkFind', '', '🔎 Buscar en el extracto', 'small ghost') + '</div>';
    if (c && c.can) h += '<p class="note">' + (c.ok === c.can ? 'He leído bien el extracto: cada línea cuadra con el saldo del banco.' : '<span class="neg">Ojo: ' + (c.can - c.ok) + ' líneas del extracto no cuadran con el saldo.</span>') + '</p>';
    if (tuned.length) { const k = tuned.filter(t => t[3]).length, c2 = tuned.length - k; h += '<p class="note">' + [c2 ? 'He corregido ' + c2 + (c2 === 1 ? ' importe' : ' importes') : '', k ? (c2 ? 'he' : 'He') + ' quitado ' + k + (k === 1 ? ' apunte repetido' : ' apuntes repetidos') : ''].filter(Boolean).join(' y ') + '. Lo tiene en «Corregido solo».</p>'; }
    const top = aud.rows.map(r => r.date).sort().pop();
    if (top < aud.per.to) h += '<div class="bk-aviso"><b>A este extracto le faltan días</b><span>La última semana de ' + monthLabel(aud.key).toLowerCase() + ' acaba el domingo ' + fmtShort(aud.per.to) + ' y el extracto llega al ' + fmtShort(top) + '. Puede seguir ahora, pero súbalo otra vez ese domingo por la noche o el lunes. Lo ya resuelto no se repite.</span></div>';
    h += saldoHtml();
    if (aud.misread.length) h += '<div class="bk-aviso"><b>Hay ' + aud.misread.length + ' apuntes que sobran</b><span>Los creó el repaso al leer mal el extracto. Suman ' + money(sum(aud.misread, x => x.s.amount)) + '.</span>' + aud.misread.map(x => '<small>' + esc(short(String(x.s.note || x.s.desc).replace(/^.*Fecha valor: \S+ · /, ''))) + ' · ' + money(x.s.amount) + '</small>').join('') + btn('bkClean', '', 'Quitarlos') + '</div>';
    if (aud.fixes.length) h += '<div class="bk-h">Le propongo corregir</div>' + aud.fixes.map((x, i) => '<div class="bk-q">' + line(x.name, x.why, x.del ? 'Quitar ' + money(x.ref.amount) : money(x.ref.amount) + ' → ' + money(x.to)) + '<div class="bk-chips">' + mini('bkFix', i, x.del ? 'Quitar' : 'Corregir', true) + mini('bkSame', i, 'Dejarlo igual') + '</div></div>').join('');
    if (aud.doubts.length) h += '<div class="bk-h">¿Es lo mismo?</div>' + aud.doubts.map((x, i) => '<div class="bk-q">' + line(short(x.o.desc), fmtShort(x.o.date) + ' · Alfred: ' + x.i.name + ', ' + money(x.i.amount), money(x.o.abs)) + '<div class="bk-chips">' + mini('bkYes', i, 'Sí', true) + mini('bkNo', i, 'No, elegir otro') + '</div></div>').join('');
    if (aud.missing.length) h += '<div class="bk-h">Sin apuntar</div>' + aud.missing.map((o, i) => '<div class="bk-q">' + line(short(o.desc), fmtShort(o.date), money(o.abs)) + '<div class="bk-chips">' + mini('bkEdit', i, 'Elegir gasto', true) + mini('bkSkip', i, 'No es gasto mío') + '</div></div>').join('');
    if (dudas.length) h += '<div class="bk-h">Para que lo sepa</div>' + dudas.map(a => '<div class="bk-q">' + line(a.txt, a.duda, net(a.rows)) + '<div class="bk-chips">' + mini('bkSeen', aud.auto.indexOf(a), 'Entendido', true) + '</div></div>').join('');
    h += '<div class="bk-res">';
    if (tuned.length) h += sect('tune', 'Corregido solo', tuned.length, tuned.map(t => line(t[0], t[3] ? 'Estaba dos veces y el banco solo muestra un pago' : '', t[3] ? '−' + money(t[1]) : money(t[1]) + ' → ' + money(t[2]))).join('') + '<p class="note">Diferencia: ' + signed(r2(sum(tuned, t => (t[4] ? t[2] - t[1] : t[1] - t[2])))) + '. Va a lo que le queda este mes y, el día 1, a fijos y variables del siguiente.</p>');
    if (ok.length || aud.matched.length) h += sect('ok', 'Resuelto solo', ok.length + aud.matched.length,
      ok.map(a => '<div class="bk-q">' + line(a.txt, a.rows.length > 5 ? a.rows.length + ' movimientos' : a.rows.map(r => short(r.desc) + ' ' + signed(r.amount)).join(' · '), net(a.rows)) + (a.rows.length > 5 ? '<details class="bk-g sub"><summary><span>Ver cuáles</span><small>' + a.rows.length + '</small></summary><div class="bk-in">' + a.rows.map(r => line(short(r.desc), fmtShort(r.date), signed(r.amount))).join('') + '</div></details>' : '') + (a.lost ? '<p class="note warn-note">No encuentro en Alfred ' + esc(a.lost.join(', ')) + '.</p>' : '') + '<div class="bk-chips">' + mini('bkWrong', aud.auto.indexOf(a), 'No es así') + '</div></div>').join('') +
      aud.matched.map((x, i) => line(x.i.name, short(x.o.desc), money(x.o.abs), mini('bkMatched', i, 'Cambiar'))).join(''));
    if ((aud.found || []).length) h += sect('found', 'Encontrados en el banco', aud.found.length, aud.found.map(f => line(f.name, f.date.slice(8) + '/' + f.date.slice(5, 7) + ' · ' + tienda(f.desc), money(f.amount), '')).join(''));
    if (only.length) h += sect('only', 'En Alfred y no en el banco', only.length, only.map((i, n) => line(i.name, i.ya || audName(i), money(i.amount), mini('bkOther', n, 'En efectivo'))).join(''));
    if (aud.inNew.length) h += sect('in', 'Ingresos sin usar', '+' + money(sum(aud.inNew, r => r.amount)), aud.inNew.map(r => line(short(r.desc), fmtShort(r.date), '+' + money(r.amount))).join(''));
    if (aud.outside.length) h += sect('out', 'De otro mes', aud.outside.length, aud.outside.map(r => line(short(r.desc), fmtShort(r.date) + (r === aud.mes.next ? ' · sueldo del mes siguiente' : aud.sig.has(r) ? ' · del sueldo nuevo' : ''), signed(r.amount))).join(''));
    h += '</div>';
    if ((m.casa || []).length) h += line('Bizum que falta a casa', 'Puesto en compras: ' + money(casaSpent(m)), money(Math.max(0, r2(casaBudget(m) - casaSpent(m)))));
    h += '<div class="wiz-btns">' + btn('bkEnd', '', 'Dar el mes por bueno') + (past.length ? btn('bkUndo', '', '↶ Volver al de antes', 'ghost') : '') + btn('finComp', '', 'Gastos compartidos', 'ghost') + btn('repLuego', '', 'Seguir luego', 'ghost') + '</div>';
    box(h);
  };
  audPreview = a => { const n = a.fixes.length + a.doubts.length + a.missing.length + a.auto.filter(x => x.duda).length; return '<section class="card wide c-imp"><h3>Revisión de ' + monthLabel(a.key).toLowerCase() + '</h3><p class="note">' + (n ? 'Quedan ' + n + ' por mirar.' : 'Todo resuelto.') + '</p><select class="input" data-aud="month" aria-label="Mes de Alfred">' + finKeys().map(k => '<option value="' + k + '"' + (k === a.key ? ' selected' : '') + '>' + monthLabel(k) + '</option>').join('') + '</select><div class="btn-row" style="margin-top:12px"><button class="btn" data-act="audWiz">Seguir</button><button class="btn ghost" data-act="audCancel">Cerrar</button></div></section>'; };
  const mark = (o, id) => { const m = fin().months[aud.key]; (m.audRows = m.audRows || []).push(rowKey({ date: o.date, amount: o.amount, desc: o.desc })); if (id) (m.audIds = m.audIds || []).push(id); };
  ACTIONS.repLuego = () => { closeModal(); render(); toast('Guardado. Lo tiene arriba, en Finanzas'); };
  Object.assign(ACTIONS, {
    bkYes(el) { const x = aud.doubts[el.dataset.i]; if (x) step(() => mark(x.o, x.i.ref.id)); },
    bkSkip(el) { const o = aud.missing[el.dataset.i]; if (o) step(() => mark(o)); },
    bkOther(el) { const i = audVerdict(aud).only[el.dataset.i]; if (i) step(() => { i.ref.otra = true; }); },
    bkSeen(el) { const a = aud.auto[el.dataset.i]; if (a) step(() => { const m = fin().months[aud.key]; a.rows.forEach(r => (r.amount < 0 ? mark(r) : (m.audIns = m.audIns || []).push(rowKey(r)))); (m.audIds = m.audIds || []).push(...a.items); if (a.pz) (m.audPz = m.audPz || []).push(...a.pz); }); },
    bkWrong(el) { const a = aud.auto[el.dataset.i]; if (a) step(() => { const m = fin().months[aud.key]; (m.audNo = m.audNo || []).push(...a.rows.map(rowKey)); }); },
    bkFix(el) {
      const x = aud.fixes[el.dataset.i]; if (!x) return;
      step(() => {
        const m = fin().months[aud.key];
        if (x.del) { m.expenses = m.expenses.filter(e => e !== x.ref); return; }
        setAmount(x.ref, x.raw); x.ref.back = x.back.map(b => Object.assign({ id: uid() }, b));
      });
    },
    bkSame(el) { const x = aud.fixes[el.dataset.i]; if (x) step(() => { const m = fin().months[aud.key]; (m.audSame = m.audSame || []).push(x.id); }); },
    bkClean() { step(() => { aud.misread.forEach(x => { x.m[x.l] = x.m[x.l].filter(s => s !== x.s); }); }); toast('Quitados'); },
    bkUndo() { const b = past.pop(); if (!b) return; unsnap(b); menu = null; if (!past.length) tuned = []; remake(); save(); render(); audWizShow(); toast('Deshecho'); },
    bkEnd() {
      const m = fin().months[aud.key];
      if (audSol && audSol.key === aud.key && m.extra) Object.entries(audSol.parts).forEach(([n, p]) => { const i = m.extra.items.find(x => plain(x.name).trim() === plain(n).trim()); if (i && !(i.parts && i.parts.length)) i.parts = p; });
      // Lo explicado queda anotado: si sube otra vez el mismo extracto, no vuelve a salir
      aud.auto.forEach(g => { if (g.items.length === 1 && !g.duda) anota(m, g.items[0], g.rows[0].desc, r2(-sum(g.rows, r => r.amount)), g.rows[0].date); g.rows.forEach(r => (r.amount < 0 ? mark(r) : (m.audIns = m.audIns || []).push(rowKey(r)))); (m.audIds = m.audIds || []).push(...g.items); if (g.pz) (m.audPz = m.audPz || []).push(...g.pz); });
      aud.matched.forEach(x => { anota(m, x.i.ref.id, x.o.desc, x.o.abs, x.o.date); mark(x.o, x.i.ref.id); if (x.i.src === 'lista') repLearn(x.o.desc, x.i.name); });
      (aud.found || []).forEach(f => { anota(m, f.id, f.desc, f.amount, f.date); (m.audIds = m.audIds || []).push(f.id); });
      m.expenses.filter(e => sinPagar(aud.key, e) && (m.audIds || []).includes(e.id)).forEach(e => { e.paid = (((m.audPay || {})[e.id] || [])[0] || [])[2] || today(); });
      const s = cuadra();
      audDone(aud.key); repBorra(); aud = null; audSol = null; past.length = 0; closeModal(); save(); render(); toast(s ? 'Mes dado por bueno. Cuadra con el banco' : 'Mes dado por bueno');
    }
  });
  document.addEventListener('toggle', e => { const id = e.target.dataset && e.target.dataset.bkf; if (id) { if (e.target.open) folds.add(id); else folds.delete(id); } }, true);

  /* ---------- Reparto ---------- */
  // 30-12-2026: cada parte se une a CUALQUIER cosa apuntada (semanas, fijos, variables, paga extra, reparto)
  // y los Bizum que le devolvieron se restan: usted paga el total menos los Bizum.
  const back = x => r2(sum(x.back || [], b => b.amount));
  const gross = x => r2(x.amount + back(x));
  const txt = n => amtText(n);
  const near = (a, b) => Math.abs(a - b) <= 0.05;
  const extraKey = () => {
    const ms = fin().months, prev = addMonths(aud.key + '-01', -1).slice(0, 7);
    return ms[aud.key].extra ? aud.key : ms[prev] && ms[prev].extra ? prev : null;
  };
  const dia = d => fmtShort(d);
  const tramo = (a, b) => a.slice(0, 7) === b.slice(0, 7) ? Number(a.slice(8)) + '–' + dia(b) : dia(a) + ' – ' + dia(b);
  /* 30-12-2026 (alfred-98): de cada gasto se guarda con qué pagos se unió, para saber cuánto le queda */
  const tienda = d => short(d).replace(/^(compra bizum|compra internet en|compra|pago movil en)\s+/i, '').replace(/\s*\d\d\/\d\d\/\d{4}/, '').slice(0, 24).trim();
  const anota = (m, id, desc, amount, date) => {
    if (!(amount > 0)) return;
    const all = (m.audPay = m.audPay || {}), l = (all[id] = all[id] || []), x = [tienda(desc), r2(amount), date];
    if (!l.some(y => y.join('|') === x.join('|'))) l.push(x);
  };
  const pagos = ref => {
    const prev = fin().months[addMonths(aud.key + '-01', -1).slice(0, 7)] || {};
    const l = [].concat((prev.audPay || {})[ref.id] || [], (fin().months[aud.key].audPay || {})[ref.id] || []);
    aud.auto.filter(a => !a.duda && a.items.length === 1 && a.items[0] === ref.id).forEach(a => { const v = r2(-sum(a.rows, r => r.amount)); if (v > 0) l.push([tienda(a.rows[0].desc), v, a.rows[0].date]); });
    return l;
  };
  /* 30-12-2026 (alfred-100): respuestas ya dadas (archivo hecho con Claude). Solo une pagos a cosas ya apuntadas:
     no cambia importes. Alfred las guarda como si las hubiera elegido a mano, y «Volver al de antes» las quita. */
  window.bkResp = list => {
    let done = 0; const lost = [];
    const is = (r, x) => r.date === x[0] && near(Math.abs(r.amount), x[1]);
    step(() => {
      const m = fin().months[aud.key];
      list.forEach(a => {
        const o = aud.rows.find(r => r.amount < 0 && is(r, a.r) && !(m.audRows || []).includes(rowKey(r))); if (!o) return;
        // Lo que quiere revisar se queda pendiente: tampoco lo resuelve solo
        if (a.pdte) { if (!(m.audNo || []).includes(rowKey(o))) (m.audNo = m.audNo || []).push(rowKey(o)); return; }
        const same = e => plain(e.name).trim() === plain(a.to).trim();
        const ref = a.week != null ? m.spends.find(s => s.week === a.week && Math.abs(repGross(s) - a.amt) < 0.11) : (m.extra ? m.extra.items.find(same) : null) || m.expenses.find(same);
        if (!ref) { lost.push(a.to); return; }
        const back = a.back ? aud.rows.find(r => r.amount > 0 && is(r, a.back)) : null;
        mark({ date: o.date, amount: Math.abs(o.amount), desc: o.desc }, (m.audIds || []).includes(ref.id) ? null : ref.id);
        anota(m, ref.id, o.desc, r2(-o.amount - (back ? back.amount : 0)), o.date);
        if (back && !(m.audIns || []).includes(rowKey(back))) (m.audIns = m.audIns || []).push(rowKey(back));
        done++;
      });
    });
    toast(lost.length ? 'No encuentro apuntado: ' + [...new Set(lost)].join(', ') : done ? 'He unido ' + done + (done === 1 ? ' pago' : ' pagos') + ' con sus respuestas' : 'Ya estaba todo unido');
  };
  // La suma tal como la escribió («23,50 + 6,99»)
  const suma = ref => { const f = String(ref.formula || '').replace(/\s/g, '').replace(/^=/, ''); return /[\d)][+\-]/.test(f) ? f.replace(/([+\-])/g, ' $1 ') : ''; };
  /* 30-12-2026 (alfred-105): la suma en pequeñito aunque no la escribiera. Si el apunte de la semana es mayor que el pago,
     se busca en el banco el otro trozo (un pago, o un pago menos el Bizum que le devolvieron). */
  function resto(ref) {
    if (!menu || ref.week == null) return null;
    const m = fin().months[aud.key], start = m.weeks[ref.week], o = menu.o, falta = r2(ref.amount - o.abs);
    if (!start || falta < 0.5 || o.date < start || o.date > addDays(start, 9)) return null;
    const semana = aud.rows.filter(r => r.date >= start && r.date <= addDays(start, 9) && !(r.amount === -o.abs && r.date === o.date && r.desc === o.desc));
    const pagosSem = semana.filter(r => r.amount < 0), bizum = semana.filter(r => r.amount > 0 && /bizum/i.test(r.desc));
    const hay = [];
    pagosSem.forEach(p => {
      if (Math.abs(-p.amount - falta) < 0.03) hay.push({ d: Math.abs(diffDays(p.date, o.date)), t: money(falta) + ' de ' + tienda(p.desc) });
      bizum.forEach(b => { if (Math.abs(-p.amount - b.amount - falta) < 0.03) hay.push({ d: Math.abs(diffDays(p.date, o.date)), t: money(falta) + ' de ' + tienda(p.desc) + ' (' + money(-p.amount) + ' − ' + money(b.amount) + ' de Bizum)' }); });
    });
    hay.sort((a, b) => a.d - b.d);
    return { d: hay.length ? hay[0].d : null, t: money(o.abs) + ' de este pago + ' + (hay.length ? hay[0].t : money(falta) + ' más') };
  }
  // Los recomendados: primero lo del mismo día o la misma semana; el importe desempata
  function sugeridos(all, amt) {
    const m = fin().months[aud.key], o = menu.o, w = findWeek(o.date), semana = w && w.key === aud.key ? w.i : null;
    // Si algo de esa semana puede contener el pago, un fijo que solo se parece en el importe no se recomienda
    const hayDia = all.some(k => k.pre === 's' && k.ref.week === semana && worth(k) >= amt - 0.5 && !/ya cuadra con|· completo/.test(k.sub || ''));
    return all.map(k => {
      const d = k.piece ? Math.min(Math.abs(k.amt - amt), Math.abs(k.full - amt)) : Math.min(Math.abs(k.ref.amount - amt), Math.abs(gross(k.ref) - amt)), name = audOverlap(o.desc, k.name);
      const usado = /ya cuadra con|· completo/.test(k.sub || '');
      let score = null;
      if (k.pre === 's') {
        if (k.ref.week !== semana || worth(k) < amt - 0.5) return null;
        const r = !k.piece && resto(k.ref);
        score = k.ref.date ? Math.abs(diffDays(k.ref.date, o.date)) : r && r.d != null ? r.d : d <= 0.11 ? 1 : 4;
        score += d / 1000;
      } else if (d <= (hayDia ? 0.11 : Math.max(1.5, amt * 0.03)) || (name && d <= amt * 0.25)) score = (d <= 0.05 ? 2 : 6) + d / 100;
      // Lo que ya está unido a otro pago no se recomienda
      if (score === null || usado) return null;
      return { k, d, score: score - (name ? 1 : 0) };
    }).filter(Boolean).sort((a, b) => a.score - b.score)
      // Si algo cuadra al céntimo, lo que solo se parece sobra
      .filter((x, n, l) => x.k.pre === 's' || x.d <= 0.05 || !l.some(y => y.d <= 0.05 && !/ya cuadra con|· completo/.test(y.k.sub || ''))).slice(0, 4).map(x => x.k);
  }
  // Todo lo apuntado, ordenado en grupos. Con «casa» o «lo debía» solo valen los gastos semanales.
  function catalog(kind) {
    const m = fin().months[aud.key], ids = m.audIds || [], out = [];
    const taken = new Map(aud.matched.filter(x => !menu || x !== menu.match).concat(aud.doubts.filter(x => x.ok && x.seen)).map(x => [x.i.ref, x.o.desc || money(x.o.abs)]));
    const cut = (pre, ref, name, group, list) => (list.length ? list : repPieces(ref)).forEach((p, n) => out.push({ v: pre + ':' + ref.id + '#' + n, pre, ref, name: p[0] || name + ' · ' + txt(p[1]), amt: p[1], full: p[2] || p[1], group, piece: true, sub: name + (p[2] && p[2] !== p[1] ? ' · su parte de ' + money(p[2]) : '') }));
    const add = (pre, ref, name, sub, group) => {
      if (!(ref.amount > 0 || back(ref) > 0)) return;
      const t = taken.get(ref), l = pagos(ref), rest = r2(ref.amount - sum(l, x => x[1])), r = !l.length && !t && !suma(ref) && pre === 's' ? resto(ref) : null;
      const lleva = l.length ? 'ya lleva ' + l.map(x => x[0] + ' ' + money(x[1])).join(' + ') + (rest > 0.5 ? ' · quedan ' + money(rest) : ' · completo') : '';
      out.push({ v: pre + ':' + ref.id, pre, ref, name, group, rest: l.length && rest > 0.5 ? rest : 0, sub: [sub, suma(ref) || (r && r.t), lleva || (t ? 'ya cuadra con «' + t + '»' : ids.includes(ref.id) ? 'ya tiene algún pago unido' : '')].filter(Boolean).join(' · ') });
      if (pre === 's' || pre === 'e') cut(pre, ref, name, group, []);
    };
    m.weeks.forEach((start, i) => m.spends.filter(s => s.week === i).sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).forEach(s =>
      add('s', s, s.note && !/^[\d\s.,+*\/()\-]*$/.test(s.note) ? s.note : s.cat || 'Gasto', s.cat || '', 'w' + i)));
    if (kind === 'casa' || kind === 'debia') return out;
    m.expenses.forEach(e => add('e', e, e.name, e.group || '', e.kind === 'fijo' ? 'fijo' : 'libre'));
    const xk = extraKey();
    if (xk) fin().months[xk].extra.items.forEach(i => {
      add('x', i, i.name, destOf(i) || '', 'extra');
      cut('x', i, i.name, 'extra', i.parts || (audSol && audSol.key === xk && Object.entries(audSol.parts).filter(x => plain(x[0]).trim() === plain(i.name).trim()).map(x => x[1])[0]) || []);
    });
    m.alloc.forEach(a => add('a', a, a.name, '', 'alloc'));
    return out;
  }
  const worth = k => (k.piece ? k.amt : k.ref.amount);
  const chosen = p => p.u ? catalog(p.kind).find(k => k.v === p.u) : null;

  // Cualquier ingreso del extracto sirve (devolución, transferencia o Bizum): aún sin usar y cerca de la fecha. Primero el del mismo importe.
  function incoming(i) {
    const m = fin().months[aud.key], seen = (m.audIns || []).slice(), pays = new Set(aud.inOk.map(x => x.r));
    const other = new Set([].concat(...menu.parts.filter((p, n) => n !== i).map(p => p.ins)));
    const free = aud.rows.map((r, n) => ({ r, n })).filter(x => {
      if (!(x.r.amount > 0) || pays.has(x.r) || other.has(x.n) || aud.spent.has(x.r)) return false;
      const j = seen.indexOf(rowKey(x.r)); if (j >= 0) { seen.splice(j, 1); return false; }
      return Math.abs(diffDays(x.r.date, menu.o.date)) <= 45;
    });
    const rank = x => (near(x.r.amount, menu.o.abs) ? -2000 : /devoluci|reembolso|refund/i.test(x.r.desc || '') ? -500 : /bizum/i.test(x.r.desc || '') ? 0 : 100) + Math.abs(diffDays(x.r.date, menu.o.date));
    return free.sort((a, b) => rank(a) - rank(b));
  }
  const whoOf = desc => { const s = String(desc || ''); const m = s.match(/bizum(?:\s+(?:recibido|a su favor))?(?:\s+de)?\s+(.+)/i); return (m ? m[1] : '').replace(/\s*(concepto|ref).*$/i, '').trim().slice(0, 30); };

  // Las cuentas de una parte: total pagado, Bizum que se restan y lo que queda apuntado.
  function sums(p) {
    const total = r2(evalAmt(p.a) || 0), found = chosen(p), old = found && !found.piece ? (found.ref.back || []) : [];
    const picked = p.ins.map(n => aud.rows[n]).map(r => ({ amount: r2(r.amount), who: whoOf(r.desc), date: r.date }));
    const hand = evalAmt(p.hand); if (hand > 0) picked.push({ amount: r2(hand), who: '', date: menu.o.date });
    // Un Bizum que ya se restó a mano no se resta otra vez
    const rest = old.map(b => b.amount);
    const fresh = picked.filter(x => { const j = rest.findIndex(v => near(v, x.amount)); if (j < 0) return true; rest.splice(j, 1); return false; });
    /* 30-12-2026: lo restado antes solo cuenta si el apunte es este mismo pago. Un regalo junta varios pagos:
       el Bizum de un pago no se resta de otro. */
    const before = r2(sum(old, b => b.amount)), one = !!found && !found.piece && near(found.ref.amount + before, total);
    const add = r2(sum(fresh, x => x.amount)), was = one ? before : r2(sum(picked, x => x.amount) - add), net = r2(total - was - add);
    let now = null, keep = false;
    if (found && picked.length && !found.piece) {
      const v = found.ref.amount;
      // Un regalo ya lleva solo su parte: unirle un pago con su Bizum no lo baja
      keep = !one && !near(v, total) && (/regal/i.test(found.name) || repPieces(found.ref).some(z => near(z[1], net)));
      now = keep ? v : one || near(v, total) || near(v, net) ? net : r2(v - add);
    }
    return { total, found, fresh, picked, add, was, net, now, one, keep };
  }
  const devuelto = p => ((p.kind === 'deben' || p.kind === 'mio') && !p.u ? r2(sum(p.ins, n => aud.rows[n].amount) + (evalAmt(p.hand) || 0)) : 0);
  // Se lo devolvieron entero y no hay gasto que tocar
  const nada = p => devuelto(p) > 0 && Math.abs(sums(p).net) <= 0.005;
  const effect = p => {
    if (nada(p)) return 'No es gasto suyo: se anula con ese dinero. No se apunta nada.';
    if (p.u === null) return p.kind === 'deben' ? 'Marque abajo el Bizum que se lo devolvió, o elija el gasto.' : 'Elija a qué gasto corresponde.';
    if (p.kind === 'casa') return 'Sale de los ' + money(casaBudget(fin().months[aud.key])) + ' de ayuda. No se suma como gasto aparte.';
    if (p.kind === 'debia') return 'No cuenta como gasto suyo' + (p.u ? ': se resta de lo que tenía apuntado.' : '.');
    const s = sums(p), pend = p.kind === 'deben' ? ' Queda pendiente hasta que le llegue el Bizum.' : '';
    const calc = s.picked.length ? 'Usted paga ' + money(s.total) + ' − ' + money(r2(s.was + s.add)) + ' de Bizum = <b>' + money(s.net) + '</b>. ' : '';
    if (s.net < 0 || (s.now !== null && s.now < 0)) return 'Los Bizum suman más que el gasto. Quite alguno.';
    if (!s.found) return calc + 'Se apunta como gasto nuevo' + (s.picked.length ? ' de ' + money(s.net) : '') + '.' + pend;
    const name = '«' + esc(s.found.name) + '»', v = worth(s.found);
    if (!s.keep && s.now !== null && !near(s.now, v)) return calc + name + ' pasa de ' + money(v) + ' a ' + money(s.now) + '.' + pend;
    return calc + 'Se une a ' + name + '. No se suma otra vez.' + (!near(v, s.total) && !near(v, s.net) ? ' En Alfred sigue en ' + money(v) + '.' : '') + pend;
  };
  const left = () => r2(menu.o.abs - sum(menu.parts, p => evalAmt(p.a) || 0));

  /* ---------- El selector ---------- */
  const fold = (id, title, count, body, cls) => '<details class="bk-g ' + (cls || '') + '" data-bkg="' + id + '"' + (menu.open.has(id) ? ' open' : '') + '><summary><span>' + title + '</span><small>' + count + '</small></summary><div class="bk-in">' + body + '</div></details>';
  /* 30-12-2026 (alfred-106): la fecha anotada a la vista. Si no la tiene, la del pago unido; si no, su semana. No se inventa. */
  const cuando = k => {
    const r = k.ref;
    if (!k.piece) {
      if (r.date) return 'Anotado el ' + dia(r.date);
      const l = [...new Set(pagos(r).map(x => x[2]).filter(Boolean))].sort();
      if (l.length) return 'Pagado el ' + l.map(dia).join(' y ');
    }
    const start = k.pre === 's' && fin().months[aud.key].weeks[r.week];
    return start ? 'Semana ' + tramo(start, addDays(start, 6)) + ' · sin día' : 'Sin fecha anotada';
  };
  function option(i, k, used) {
    const p = menu.parts[i], on = p.u === k.v;
    return '<button type="button" class="bk-opt' + (on ? ' on' : '') + '"' + (used.has(k.v) ? ' disabled' : '') + ' data-act="bkPick" data-i="' + i + '" data-v="' + k.v + '"><span' + (k.piece ? ' class="cacho"' : '') + '>' + esc(k.name) + '<small class="bk-f">' + cuando(k) + '</small>' + (k.sub ? '<small>' + esc(k.sub) + '</small>' : '') + '</span><b>' + money(worth(k)) + '</b></button>';
  }
  function picker(p, i) {
    const all = catalog(p.kind), m = fin().months[aud.key], amt = evalAmt(p.a) || 0;
    const used = new Set(menu.parts.filter((x, n) => n !== i && x.u).map(x => x.u));
    const cur = chosen(p);
    let h = '<label class="note">¿A qué gasto corresponde?</label><button type="button" class="bk-pick' + (p.u === null ? ' falta' : '') + '" data-act="bkOpen" data-i="' + i + '" aria-expanded="' + !!p.open + '"><span>' +
      (p.u === null ? 'Tocar para elegir' : cur ? esc(cur.name) + '<small>' + money(worth(cur)) + ' · ' + cuando(cur) + '</small>' + (/ \+ /.test(cur.sub || '') ? '<small>' + esc(cur.sub) + '</small>' : '') : 'Es un gasto nuevo') + '</span><i>' + (p.open ? '▴' : '▾') + '</i></button>';
    if (!p.open) return h;
    const list = l => l.map(k => option(i, k, used)).join('');
    const count = all2 => { const l = all2.filter(k => !k.piece); return l.length + ' · ' + money(sum(l, k => k.ref.amount)); };
    const entra = !menu.vista.has(p); menu.vista.add(p); // la animación solo al abrir, no en cada repintado
    h += '<div class="bk-list' + (entra ? ' entra' : '') + '"><button type="button" class="bk-opt new' + (p.u === '' ? ' on' : '') + '" data-act="bkPick" data-i="' + i + '" data-v=""><span>＋ Es un gasto nuevo<small>No lo tenía apuntado</small></span></button>';
    const close = sugeridos(all, amt);
    if (close.length) h += '<div class="bk-rec"><div class="bk-h">★ Recomendados</div>' + list(close) + '</div>';
    const weeks = m.weeks.map((start, w) => {
      const l = all.filter(k => k.group === 'w' + w);
      return fold(i + 'w' + w, 'Semana ' + (w + 1) + ' · ' + tramo(start, addDays(start, 6)), count(l), l.length ? list(l) : '<p class="note">Nada apuntado.</p>', 'sub');
    }).join('');
    h += fold(i + 'sem', 'Gastos semanales', count(all.filter(k => k.pre === 's')), weeks);
    if (p.kind === 'casa' || p.kind === 'debia') return h + '</div>';
    const sec = (g, title) => { const l = all.filter(k => k.group === g); return l.length ? '<div class="bk-h">' + title + '</div>' + list(l) : ''; };
    const fv = all.filter(k => k.pre === 'e'), ex = all.filter(k => k.pre === 'x'), al = all.filter(k => k.pre === 'a'), xk = extraKey();
    h += fold(i + 'fv', 'Gastos fijos y variables', count(fv), sec('fijo', 'Fijos') + sec('libre', 'Variables y libres') || '<p class="note">Nada apuntado.</p>');
    h += fold(i + 'ex', 'Paga extra' + (xk && xk !== aud.key ? ' de ' + monthLabel(xk).toLowerCase() : ''), count(ex), ex.length ? list(ex) : '<p class="note">Este mes no hay paga extra.</p>');
    if (al.length) h += fold(i + 'al', 'Reparto del sueldo', count(al), list(al));
    return h + '</div>';
  }
  function bizums(p, i) {
    const found = chosen(p), old = found ? (found.ref.back || []) : [], rows = incoming(i), s = sums(p), n = s.picked.length + (s.one ? old.length : 0);
    const inside = (old.length && s.one ? '<p class="note">Ya restados antes: ' + esc(backText(found.ref)) + '.</p>' : '') +
      (rows.length ? '<div class="bk-ins">' + rows.map(x => {
        const on = p.ins.includes(x.n), dup = old.some(b => near(b.amount, x.r.amount));
        return '<button type="button" class="bk-opt' + (on ? ' on' : '') + '" data-act="bkIn" data-i="' + i + '" data-v="' + x.n + '"><i class="bk-tick">' + (on ? '✓' : '') + '</i><span>' + esc(x.r.desc || 'Ingreso') + '<small>' + dia(x.r.date) + (near(x.r.amount, menu.o.abs) ? ' · mismo importe' : '') + (dup ? ' · parece ya restado' : '') + '</small></span><b>+' + money(x.r.amount) + '</b></button>';
      }).join('') + '</div>' : '<p class="note">En este extracto no hay ingresos sin usar.</p>') +
      '<input class="input" data-bk="hand" data-i="' + i + '" inputmode="decimal" autocomplete="off" placeholder="Otro que no sale aquí (total)" value="' + esc(p.hand) + '" aria-label="Otra devolución">';
    return fold(i + 'bz', 'Me devolvieron el dinero', n ? money(r2(s.was + s.add)) : 'ninguno', inside, 'bk-bz');
  }
  // Con varias partes: cada una toma lo suyo, pero nunca más de lo que queda del pago
  function spread(typed) {
    if (menu.parts.length < 2) return;
    const fixed = menu.parts.filter(p => p.hand0 || p === typed), autoP = menu.parts.filter(p => !fixed.includes(p));
    let room = r2(menu.o.abs - sum(fixed, p => evalAmt(p.a) || 0));
    const set = (p, v) => { v = r2(Math.max(0, Math.min(room, v))); p.a = txt(v); room = r2(room - v); };
    autoP.filter(p => devuelto(p) > 0).forEach(p => set(p, devuelto(p)));
    const resto = autoP.filter(p => !(devuelto(p) > 0));
    resto.filter(p => chosen(p)).forEach(p => { const c = chosen(p); set(p, c.piece ? c.full : c.rest || gross(c.ref)); });
    const sin = resto.filter(p => !chosen(p));
    sin.forEach((p, n) => set(p, n === sin.length - 1 ? room : 0));
  }
  function drawMenu() {
    box('<h2>Asócielo usted</h2>' + bankRow(menu.o) + '<div class="bk-split">' + menu.parts.map(() => '<i></i>').join('') + '<i class="rest"></i></div>' +
      menu.parts.map((p, i) => '<div class="bk-part" style="--c:' + KINDS[p.kind][1] + '"><div class="bk-top"><input class="input" inputmode="decimal" data-bk="a" data-i="' + i + '" value="' + esc(p.a) + '" aria-label="Importe"><span>€</span>' + (menu.parts.length > 1 ? '<button type="button" class="bk-chip" data-act="bkDel" data-i="' + i + '">×</button>' : '') + '</div>' +
        '<div class="bk-chips">' + Object.entries(KINDS).map(([k, x]) => '<button type="button" class="bk-chip' + (p.kind === k ? ' on' : '') + '" style="--c:' + x[1] + '" data-act="bkKind" data-i="' + i + '" data-v="' + k + '">' + x[0] + '</button>').join('') + '</div>' +
        (p.kind === 'debia' || p.kind === 'deben' ? '<input class="input" data-bk="who" data-i="' + i + '" placeholder="¿A quién?" value="' + esc(p.who) + '">' : '') +
        picker(p, i) +
        (p.u === '' && (p.kind === 'mio' || p.kind === 'deben') ? '<select class="input" data-bk="cat" data-i="' + i + '" aria-label="En qué fue"><option value="">¿En qué?</option>' + fin().cats.map(c => '<option' + (c === p.cat ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' : '') +
        ((p.kind === 'deben' || p.kind === 'mio') && (!chosen(p) || chosen(p).pre !== 'a') ? bizums(p, i) : '') +
        '<p class="note bk-eff" data-eff="' + i + '">' + effect(p) + '</p></div>').join('') +
      '<p class="note" id="bkLeft"></p><button type="button" class="btn small ghost" data-act="bkAdd">+ Partir en más</button><div class="wiz-btns">' + btn('bkSave', '', 'Guardar') + btn('bkBack', '', 'Volver a la lista', 'ghost') + '</div>');
    total();
  }
  function total() {
    const bar = $('.bk-split'), l = left();
    menu.parts.forEach((p, i) => { bar.children[i].style.setProperty('--c', KINDS[p.kind][1]); bar.children[i].style.flex = Math.max(0, evalAmt(p.a) || 0); });
    bar.lastChild.style.flex = Math.max(0, l);
    $('#bkLeft').innerHTML = l === 0 ? '' : l > 0 ? 'Quedan ' + money(l) + ' por repartir' : '<span class="neg">Se pasa en ' + money(-l) + '</span>';
    $$('[data-eff]').forEach(el => { el.innerHTML = effect(menu.parts[el.dataset.eff]); });
  }
  function apply() {
    const m = fin().months[aud.key], o = menu.o;
    if (left() !== 0) return 'El reparto debe sumar ' + money(o.abs) + '.';
    const plan = [];
    for (const p of menu.parts) {
      if (!(evalAmt(p.a) > 0)) return 'Cada parte necesita un importe.';
      const solo = nada(p);
      if (p.u === null && !solo) return 'Elija a qué gasto corresponde.';
      if (p.u === '' && (p.kind === 'mio' || p.kind === 'deben') && !p.cat && !solo) return 'Elija en qué fue.';
      const mine = p.kind === 'mio' || p.kind === 'deben';
      const s = sums(mine ? p : Object.assign({}, p, { ins: [], hand: '' }));
      if (p.u && !s.found) return 'Ese gasto ya no está.';
      if (s.net < 0 || (s.now !== null && s.now < 0)) return 'Los Bizum suman más que el gasto.';
      plan.push({ p, s, mine, solo });
    }
    const ids = (m.audIds = m.audIds || []), linked = [];
    // Deja el importe con la cuenta a la vista («91,39-30-30») y la lista de Bizum
    const setBack = (x, amount, s) => {
      if (!near(x.amount, amount)) {
        if (near(amount, x.amount - s.add)) s.fresh.forEach(b => lessAmount(x, b.amount));
        else setAmount(x, [txt(s.total)].concat((x.back || []).concat(s.fresh).map(b => txt(b.amount))).join('-'));
      }
      s.fresh.forEach(b => (x.back = x.back || []).push({ id: uid(), who: b.who, amount: b.amount, date: b.date }));
    };
    for (const { p, s, mine, solo } of plan) {
      const amount = s.total, found = s.found, who = p.who.trim();
      if (found) { linked.push(found); if (mine) anota(m, found.ref.id, o.desc, s.net, o.date); }
      if (found && found.piece) (m.audPz = m.audPz || []).push(found.v.slice(2));
      if (!mine) {
        // No es gasto: si estaba apuntado como gasto, se le quita esa parte
        if (found && found.pre === 's') {
          const x = found.ref;
          if (amount >= x.amount - 0.004) m.spends = m.spends.filter(y => y !== x); else lessAmount(x, amount);
        }
        const list = p.kind === 'casa' ? (m.casa = m.casa || []) : (m.debia = m.debia || []);
        list.push({ id: uid(), date: o.date, amount, desc: o.desc || '', who });
      } else if (found) {
        if (s.now !== null && !s.keep) setBack(found.ref, s.now, s);
        if (p.kind === 'deben') found.ref.note = ((found.ref.note || '') + ' · me lo devuelve ' + who).trim();
      } else if (!solo) {
        const w = findWeek(o.date), month = w ? fin().months[w.key] : m;
        const x = { id: uid(), week: w ? w.i : 0, cat: p.cat, note: (p.kind === 'deben' ? 'Me lo devuelve ' + who + ' · ' : '') + (o.desc || ''), date: o.date };
        setAmount(x, [txt(amount)].concat(s.fresh.map(b => txt(b.amount))).join('-'));
        if (s.fresh.length) x.back = s.fresh.map(b => ({ id: uid(), who: b.who, amount: b.amount, date: b.date }));
        month.spends.push(x); ids.push(x.id);
      }
    }
    linked.forEach(k => ids.push(k.ref.id));
    if (linked.length === 1 && linked[0].pre !== 'a') repLearn(o.desc, linked[0].name);
    (m.audRows = m.audRows || []).push(rowKey({ date: o.date, amount: o.abs, desc: o.desc }));
    // Los ingresos usados como Bizum no se vuelven a ofrecer
    const bz = new Set([].concat(...plan.filter(x => x.mine).map(x => x.p.ins)).map(n => aud.rows[n]));
    bz.forEach(r => (m.audIns = m.audIns || []).push(rowKey(r)));
    aud.inNew = aud.inNew.filter(r => !bz.has(r));
    // Se quita de lo pendiente de esta revisión
    const used = linked.map(k => k.ref);
    aud.doubts = aud.doubts.filter(x => x !== menu.doubt);
    if (menu.doubt && !used.includes(menu.doubt.i.ref)) aud.only.push(menu.doubt.i);
    aud.missing = aud.missing.filter(x => x !== o);
    if (menu.match) { aud.matched = aud.matched.filter(x => x !== menu.match); if (!used.includes(menu.match.i.ref)) aud.only.push(menu.match.i); }
    // Si tomó algo que cuadraba con otro movimiento, ese movimiento vuelve a quedar suelto
    aud.matched.filter(x => used.includes(x.i.ref)).forEach(x => aud.missing.push(x.o));
    aud.matched = aud.matched.filter(x => !used.includes(x.i.ref));
    aud.only = aud.only.filter(i => !used.includes(i.ref));
    aud.doubts.forEach(x => { if (used.includes(x.i.ref)) aud.missing.push(x.o); });
    aud.doubts = aud.doubts.filter(x => !used.includes(x.i.ref));
    aud.solved = (aud.solved || 0) + 1; aud.gone = (aud.gone || 0) + 1;
    return '';
  }
  // Si hay un ingreso del mismo importe, se enseña ya abierto
  const edit = (o, doubt) => { menu = { vista: new Set(), o, doubt, open: openAt(o), parts: [part(o)] }; if (incoming(0).some(x => near(x.r.amount, o.abs))) menu.open.add('0bz'); audWizShow(); };
  const PRE = { gasto: 's', lista: 'e', extra: 'x', reparto: 'a' };
  const part = o => ({ a: txt(o.abs), kind: 'mio', who: '', u: null, cat: '', open: true, ins: [], hand: '' });
  // Abre de entrada la semana del movimiento
  const openAt = o => { const w = findWeek(o.date); return new Set(w && w.key === aud.key ? ['0sem', '0w' + w.i] : ['0sem']); };
  Object.assign(ACTIONS, {
    bkMatched(el) {
      const x = aud.matched[el.dataset.i]; if (!x) return;
      menu = { vista: new Set(), o: x.o, match: x, doubt: null, open: openAt(x.o), parts: [Object.assign(part(x.o), { u: PRE[x.i.src] + ':' + x.i.ref.id, open: false })] };
      audWizShow();
    },
    bkNo(el) { const x = aud.doubts[el.dataset.i]; if (x) edit(x.o, x); },
    bkEdit(el) { const o = aud.missing[el.dataset.i]; if (o) edit(o, null); },
    bkOpen(el) { const p = menu.parts[el.dataset.i]; p.open = !p.open; menu.vista.delete(p); drawMenu(); },
    bkPick(el) { const p = menu.parts[el.dataset.i]; p.u = el.dataset.v; p.open = false; spread(); drawMenu(); },
    bkIn(el) { const p = menu.parts[el.dataset.i], n = Number(el.dataset.v), j = p.ins.indexOf(n); if (j < 0) p.ins.push(n); else p.ins.splice(j, 1); spread(); drawMenu(); },
    bkKind(el) { const p = menu.parts[el.dataset.i]; p.kind = el.dataset.v; p.u = null; p.open = true; p.ins = []; p.hand = ''; if (p.kind === 'deben') menu.open.add(el.dataset.i + 'bz'); spread(); drawMenu(); },
    bkAdd() { menu.parts.push(Object.assign(part(menu.o), { a: '0' })); spread(); drawMenu(); },
    bkDel(el) { menu.parts.splice(Number(el.dataset.i), 1); menu.open = new Set(); if (menu.parts.length === 1) { menu.parts[0].a = txt(menu.o.abs); menu.parts[0].hand0 = false; } else spread(); drawMenu(); },
    bkBack() { menu = null; audWizShow(); },
    bkSave() { step(apply); }
  });
  document.addEventListener('toggle', e => {
    const id = e.target.dataset && e.target.dataset.bkg; if (!menu || !id) return;
    if (e.target.open) menu.open.add(id); else menu.open.delete(id);
  }, true);
  document.addEventListener('input', e => {
    const el = e.target; if (!menu || !el.dataset || !el.dataset.bk) return;
    menu.parts[el.dataset.i][el.dataset.bk] = el.value;
    if (el.dataset.bk === 'a') { const p = menu.parts[el.dataset.i]; p.hand0 = true; spread(p); $$('[data-bk="a"]').forEach(x => { if (x !== el) x.value = menu.parts[x.dataset.i].a; }); }
    if (el.dataset.bk === 'hand') { spread(); $$('[data-bk="a"]').forEach(x => { x.value = menu.parts[x.dataset.i].a; }); }
    if (el.dataset.bk === 'a' || el.dataset.bk === 'hand') total();
  });
  document.addEventListener('change', e => {
    const el = e.target; if (!menu || !el.dataset || !el.dataset.bk) return;
    menu.parts[el.dataset.i][el.dataset.bk] = el.value;
  });

  /* ---------- Buscador (alfred-99) ---------- */
  // Los movimientos se guardan solo en este aparato: no van a la nube
  const MOVS = 'alfred_banco';
  let finding = false, query = '', hits = [];
  const movs = () => { try { const l = JSON.parse(localStorage.getItem(MOVS)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  // Subir otra vez los mismos días no repite nada; dos pagos iguales el mismo día siguen siendo dos
  function guarda(rows) {
    const list = movs(), have = {}, seen = {}; list.forEach(r => { const k = rowKey({ date: r[0], amount: r[1], desc: r[2] }); have[k] = (have[k] || 0) + 1; });
    let n = 0;
    (rows || []).forEach(r => { if (!r.date) return; const k = rowKey(r); seen[k] = (seen[k] || 0) + 1; if (seen[k] > (have[k] || 0)) { list.push([r.date, r.amount, r.desc || '']); n++; } });
    if (n) try { localStorage.setItem(MOVS, JSON.stringify(list)); } catch (e) { toast('No queda sitio para guardar los movimientos'); }
  }
  const enRepaso = () => !!(aud && aud.kind === 'personal' && aud.rows);
  const itemName = (m, id) => { const x = [].concat(m.expenses, m.spends, m.extra ? m.extra.items : [], m.alloc).find(y => y && y.id === id); return x ? x.name || x.note || x.cat : ''; };
  // Cómo está ese movimiento, y qué se puede hacer con él
  function estado(r) {
    const k = rowKey(r), abs = r2(Math.abs(r.amount)), same = o => rowKey({ date: o.date, amount: o.amount, desc: o.desc }) === k;
    if (enRepaso()) {
      const o = aud.missing.find(same); if (o) return { t: 'Pendiente', c: 'warn', act: 'Elegir gasto', go: () => edit(o, null) };
      const d = aud.doubts.find(x => same(x.o)); if (d) return { t: '¿Es ' + d.i.name + '?', c: 'warn', act: 'Mirarlo', go: () => edit(d.o, d) };
      const a = aud.auto.find(g => g.rows.some(same)); if (a) return { t: a.txt, c: 'ok', act: 'No es así', go: () => ACTIONS.bkWrong({ dataset: { i: aud.auto.indexOf(a) } }) };
      const x = aud.matched.find(y => same(y.o)); if (x) return { t: 'Unido a ' + x.i.name, c: 'ok', act: 'Cambiar', go: () => ACTIONS.bkMatched({ dataset: { i: aud.matched.indexOf(x) } }) };
      const s = aud.inOk.find(y => same(y.r)); if (s) return { t: s.name, c: 'ok' };
    }
    if (r.amount < 0) {
      for (const m of Object.values(fin().months)) {
        if (!(m.audRows || []).some(y => sameKey(oldKey(y), k))) continue;
        const names = [];
        Object.entries(m.audPay || {}).forEach(([id, l]) => { if (l.some(p => p[2] === r.date && (near(p[1], abs) || p[0] === tienda(r.desc)))) { const n = itemName(m, id); if (n) names.push(n); } });
        if ((m.casa || []).some(c => c.date === r.date && near(c.amount, abs))) names.push('Ayuda a casa');
        if ((m.debia || []).some(c => c.date === r.date && near(c.amount, abs))) names.push('Lo debía');
        return { t: names.length ? 'Unido a ' + names.join(' y ') : 'Ya revisado', c: 'ok' };
      }
    } else if (Object.values(fin().months).some(m => (m.audIns || []).some(y => sameKey(oldKey(y), k)))) return { t: 'Ingreso ya usado', c: 'ok' };
    if (enRepaso()) {
      if (aud.outside.some(same)) return { t: 'De otro mes' };
      if (aud.inNew.some(same)) return { t: 'Ingreso sin usar' };
      if (aud.rows.some(same)) return { t: 'Ya revisado', c: 'ok' };
    }
    return { t: 'Sin revisar' };
  }
  const cifra = w => /^\d{1,3}(\.\d{3})*(,\d{0,2})?€?$|^\d+([.,]\d{0,2})?€?$/.test(w);
  function match(r, st, words) {
    const text = plain(r.desc + ' ' + st.t), abs = Math.abs(r.amount).toFixed(2).replace('.', ',');
    return words.every(w => {
      if (!cifra(w)) return text.includes(w);
      let n = w.replace('€', ''); n = /^\d{1,3}(\.\d{3})+(,\d*)?$/.test(n) ? n.replace(/\./g, '') : n.replace('.', ',');
      // En el concepto solo cuenta como número suelto, no dentro de una fecha o de la tarjeta
      const solo = text.replace(/\d\d\/\d\d\/\d{4}/g, '').replace(/tarj.*?\d{6,}/g, '');
      return (n.includes(',') ? abs.startsWith(n) : abs.split(',')[0] === n) || new RegExp('(^|\\D)' + w.replace(/\./g, '\\.') + '(\\D|$)').test(solo);
    });
  }
  function results() {
    const words = plain(query).split(/\s+/).filter(Boolean), list = movs().map(x => ({ date: x[0], amount: x[1], desc: x[2] })).sort((a, b) => b.date.localeCompare(a.date));
    hits = list.map(r => ({ r, st: estado(r) })).filter(h => match(h.r, h.st, words));
    if (!list.length) return '<p class="note">Aún no hay movimientos guardados. Suba un extracto y aparecerán aquí.</p>';
    if (!hits.length) return '<p class="note">No hay ningún movimiento con eso.</p>';
    const out = -sum(hits.filter(h => h.r.amount < 0), h => h.r.amount), inn = sum(hits.filter(h => h.r.amount > 0), h => h.r.amount);
    let month = '';
    return '<p class="note">' + hits.length + (hits.length === 1 ? ' movimiento' : ' movimientos') + (out ? ' · pagos ' + money(r2(out)) : '') + (inn ? ' · ingresos ' + money(r2(inn)) : '') + '</p>' + hits.map((h, i) => {
      const k = h.r.date.slice(0, 7), head = k !== month ? '<div class="bk-h">' + monthLabel(k) + '</div>' : ''; month = k;
      return head + '<div class="bk-q bk-mov">' + line(short(h.r.desc), fmtShort(h.r.date), '<span class="' + (h.r.amount > 0 ? 'pos' : '') + '">' + (h.r.amount > 0 ? '+' : '−') + money(Math.abs(h.r.amount)) + '</span>') +
        '<div class="bk-est ' + (h.st.c || '') + '"><span>' + esc(h.st.t) + '</span>' + (h.st.act ? '<button type="button" class="bk-chip" data-act="bkHit" data-i="' + i + '">' + h.st.act + '</button>' : '') + '</div></div>';
    }).join('');
  }
  function drawFind() {
    box('<h2>Buscar en el banco</h2><input class="input" id="bkQ" type="search" autocomplete="off" placeholder="Concepto, persona o cifra" aria-label="Buscar en el banco" value="' + esc(query) + '"><div id="bkRes">' + results() + '</div><div class="wiz-btns">' + btn('bkFindOut', '', enRepaso() ? 'Volver al repaso' : 'Cerrar', 'ghost') + '</div>');
  }
  Object.assign(ACTIONS, {
    bkFind() { const g = repGuardado(); if (g) guarda(g.rows); finding = true; query = ''; menu = null; drawFind(); },
    bkFindOut() { finding = false; if (enRepaso()) audWizShow(); else closeModal(); },
    bkHit(el) { const h = hits[el.dataset.i]; if (h && h.st.go) h.st.go(); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'bkQ') { query = e.target.value; $('#bkRes').innerHTML = results(); } });

  /* Mientras lee el archivo, la barra que escanea */
  const read = audFile;
  audFile = async function (file) {
    menu = null;
    box('<h2>Leyendo el extracto…</h2><div class="bk-scan">' + [80, 60, 90, 70, 50].map(w => '<i style="width:' + w + '%"></i>').join('') + '</div>');
    await new Promise(r => setTimeout(r, 900));
    await read(file);
    if (!aud) document.getElementById('modal').classList.add('hidden');
  };
})();
