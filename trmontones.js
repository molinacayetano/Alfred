/* =========================================================
   Trade Republic · recorrido por montones.
   Al subir el extracto, Alfred junta lo parecido (intereses, buzón,
   traspasos, aportaciones desde el banco...) y pregunta un toque
   por montón. Al final enseña todo lo que tiene claro para que se
   pueda cambiar. Nada se guarda hasta pulsar «Guardar».
   ========================================================= */
const TM_TRASPASO = 'Traspaso a otra cuenta';
['Intereses', 'Buzón de EE. UU.', TM_TRASPASO].forEach(c => { if (!TR_CATS.amazon.includes(c)) TR_CATS.amazon.push(c); });
const TM_ORDER = ['Aportaciones', 'Traspasos', 'Intereses', 'Buzón', 'Amazon', 'Viajes', 'Coche', 'Dudas'];
let tm = null;
const tmVis = { amazon: true, viajes: true, coche: true };
const tmTrust = () => { const t = trade(); t.trust = t.trust || { streak: 0, auto: false }; return t.trust; };

/* ---------- Reconocer ---------- */
// Aportación desde el banco: se reparte como el reparto de ese mes.
function tmSplit(x) {
  const m = fin().months[(x.date || '').slice(0, 7)];
  if (!m) return null;
  const al = k => ((m.alloc || []).find(a => a.name === TR_POTS[k].pot) || {}).amount || 0;
  const c = al('coche'), v = al('viajes');
  if (!(c + v) || x.amount < c + v - 0.005) return null;
  const why = 'Repartido como su reparto de ' + monthLabel((x.date || '').slice(0, 7)).toLowerCase() + ': coche ' + money(c) + ', viajes ' + money(v) + ' y el resto a Amazon.';
  const mk = (pot, amount, part) => ({ viejo: x.viejo, date: x.date, desc: x.desc + ' · ' + part, amount: r2(amount), pot, cat: TR_CATS[pot].includes('Aportación') ? 'Aportación' : '', why, grp: 'Aportaciones', conf: 91 });
  const out = [];
  if (c) out.push(mk('coche', c, 'parte coche'));
  if (v) out.push(mk('viajes', v, 'parte viajes'));
  const rest = r2(x.amount - c - v);
  if (rest > 0.004) out.push(mk('amazon', rest, 'resto Amazon'));
  return out;
}
function tmClassify(x) {
  const d = plain(x.desc || ''), base = trClassify(x.desc, x.amount), learned = trade().rules[merchantKey(x.desc)];
  const set = (pot, cat, why, grp, conf) => ({ pot, cat, why, grp, conf: learned && grp !== 'Dudas' ? Math.max(conf, 95) : conf });
  if (x.amount > 0 && /inter[e]s|interest/.test(d)) return set('amazon', 'Intereses', 'Los intereses se suman siempre al saldo de Amazon.', 'Intereses', 96);
  if (x.amount < 0 && /mailbox|buzon|usps|ipostal|postal ?box|us ?mail/.test(d)) return set('amazon', 'Buzón de EE. UU.', 'El buzón de EE. UU. (14–15 € al mes) va a Amazon.', 'Buzón', 96);
  if (/wise/.test(d)) return set('amazon', TM_TRASPASO, 'Es un traspaso: el dinero sigue siendo de Amazon y saldrá también en el extracto de la otra cuenta. No es un gasto.', 'Traspasos', 92);
  if (/santander/.test(d) && x.amount < 0) return base.pot !== 'pendiente'
    ? set(base.pot, base.cat, 'Por el concepto de la transferencia.', 'Aportaciones', 91)
    : set('pendiente', '', 'Transferencia a Santander sin concepto claro. Si pone en qué lo gasta (vuelo, taller…), lo entiendo.', 'Aportaciones', 30);
  if (/santander/.test(d)) return set('pendiente', '', 'Desde Santander, pero no tengo el reparto de ese mes para dividirlo.', 'Aportaciones', 30);
  if (base.pot === 'pendiente') return { pot: 'pendiente', cat: '', why: base.why, grp: 'Dudas', conf: 20 };
  const grp = base.pot === 'coche' ? 'Coche' : base.pot === 'viajes' ? 'Viajes' : 'Amazon';
  const taller = base.cat === 'Taller y piezas';
  return { pot: base.pot, cat: base.cat, why: taller ? 'Parece un taller: compruebe que es del coche.' : base.why, grp, conf: learned ? 95 : taller ? 75 : 90 };
}
const tmPrepare0 = trPrepare;
trPrepare = function () {
  tmPrepare0();
  const out = [], hechos = {}, delBanco = x => x.amount > 0 && /santander|es\d{2}0049/.test(plain(x.desc || ''));
  trSkipTicked(); // primero lo que ya sumó, para no repartirlo otra vez
  trImp.items.forEach(x => {
    if (x.pot === 'ignorar' && delBanco(x)) return out.push(Object.assign(x, { cat: '', why: 'Ya lo tenía sumado.', grp: 'Aportaciones', conf: 99, orig: 'ignorar|' }));
    let parts = null;
    // Lo que llega de Santander sin estar sumado: la primera vez del mes, según el reparto; el resto, a Amazon
    if (delBanco(x) && !x.viejo) {
      const mes = (x.date || '').slice(0, 7);
      parts = hechos[mes] ? null : tmSplit(x);
      if (parts) hechos[mes] = true;
      else parts = [Object.assign(x, { pot: 'amazon', cat: 'Aportación', why: 'Llega de su Santander.', grp: 'Aportaciones', conf: 91 })];
    }
    (parts || [Object.assign(x, tmClassify(x))]).forEach(p => out.push(Object.assign({}, p, { orig: p.pot + '|' + p.cat })));
  });
  out.sort((a, b) => TM_ORDER.indexOf(a.grp) - TM_ORDER.indexOf(b.grp) || (a.date || '').localeCompare(b.date || ''));
  // Lo anterior ya contado queda solo como historial: ni se pregunta ni cambia saldos
  out.forEach(x => { if (x.viejo && x.pot === 'pendiente') Object.assign(x, { pot: 'ignorar', cat: '', why: '' }); if (x.viejo) x.conf = 99; });
  trImp.items = out;
};


/* ---------- Gráfica de tendencia de los saldos ---------- */
const TM_COL = TRG_COL;
function tmTrend() {
  const items = trImp.items.filter(x => x.date && TR_POTS[x.pot] && trSince(x.date));
  if (!items.length) return '';
  const dates = [...new Set(items.map(x => x.date))].sort(), W = 320, H = 150, L = 8, R = 8, T = 14, B = 22;
  const series = Object.keys(TR_POTS).map(k => {
    let v = trBal(k) ? trBal(k).balance : 0; const pts = [v];
    dates.forEach(d => { v = r2(v + sum(items.filter(x => x.pot === k && x.date === d), x => x.amount)); pts.push(v); });
    return { k, pts };
  });
  series.forEach(s2 => { s2.rel = s2.pts.map(v => v - s2.pts[0]); });
  const shown = series.filter(s2 => tmVis[s2.k]), one = shown.length === 1;
  const all = (shown.length ? shown : series).flatMap(s2 => s2.rel), lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 1;
  const X = i => L + i / dates.length * (W - L - R), Y = v => T + (1 - (v - lo) / span) * (H - T - B);
  const lines = shown.map(s2 => {
    const d = s2.rel.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
    const last = s2.pts[s2.pts.length - 1], diff = r2(last - s2.pts[0]);
    const lab = one ? s2.pts.map((v, i) => (i && v === s2.pts[i - 1] && i < s2.pts.length - 1 ? '' : '<text x="' + Math.min(W - 30, Math.max(30, X(i))).toFixed(1) + '" y="' + (Y(s2.rel[i]) - 7).toFixed(1) + '" font-size="12" text-anchor="middle" fill="#eef1ff">' + Number(v).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</text>')).join('') : '';
    return { s: s2, d, last, diff, svg: lab + '<path d="' + d + '" fill="none" stroke="' + TM_COL[s2.k] + '" stroke-width="2.5" stroke-linejoin="round"/><circle cx="' + X(s2.pts.length - 1).toFixed(1) + '" cy="' + Y(last - s2.pts[0]).toFixed(1) + '" r="4" fill="' + TM_COL[s2.k] + '"/><circle cx="' + X(0) + '" cy="' + Y(0).toFixed(1) + '" r="3" fill="none" stroke="' + TM_COL[s2.k] + '"/>' };
  });
  return '<div class="tm-chart"><small>Cómo suben o bajan sus saldos</small><div class="tm-chips">' + Object.keys(TR_POTS).map(k => '<button type="button" class="tm-chip' + (tmVis[k] ? ' on' : '') + '" data-act="tmLine" data-k="' + k + '" style="--c:' + TM_COL[k] + '">' + esc(TR_POTS[k].label) + '</button>').join('') + '</div><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Tendencia de los saldos"><line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '" stroke="#2a3558" stroke-dasharray="4 4"/>' +
    lines.map(l => l.svg).join('') + '<text x="' + L + '" y="' + (H - 6) + '" font-size="12" style="fill:var(--muted)">Antes</text><text x="' + (W - R) + '" y="' + (H - 6) + '" font-size="12" style="fill:var(--muted)" text-anchor="end">' + fmtShortY(dates[dates.length - 1]) + '</text></svg>' +
    '<p class="note" style="margin:4px 0">La línea de puntos es donde estaban antes. Cada línea sube o baja desde ahí.</p><div class="tm-leg">' + (lines.length ? '' : '<span>Elija al menos una línea.</span>') + lines.map(l => '<span><i style="background:' + TM_COL[l.s.k] + '"></i>' + esc(TR_POTS[l.s.k].label) + '<b class="' + (l.diff < 0 ? 'neg' : 'pos') + '">' + money(l.s.pts[0]) + ' → ' + money(l.last) + '</b></span>').join('') + '</div></div>';
}

/* ---------- Pantalla del recorrido ---------- */
// Modelo C: solo se pregunta lo dudoso. Lo seguro se ve en el resumen final.
const tmDoubt = x => x.conf < 90 || x.pot === 'pendiente';
const tmGroups = () => TM_ORDER.filter(g => trImp.items.some(x => x.grp === g && (tmDoubt(x) || x.touched)));
const tmPot = k => (TR_POTS[k] ? TR_POTS[k].icon + ' ' + TR_POTS[k].label : trLabel(k));
const tmRow = (x, i, extra) => '<div class="row"><span class="label">' + (extra || '') + esc(x.desc || 'Sin concepto') + '<small class="sub">' + (x.date ? fmtShortY(x.date) : '') + (x.cat ? ' · ' + esc(x.cat) : '') + '</small></span>' +
  '<span class="meta ' + (x.amount < 0 ? 'neg' : 'pos') + '">' + signed(x.amount) + '</span></div>';
function tmBox(html) {
  const m = document.getElementById('modal'), old = m.querySelector('.tm-wiz'), st = old ? old.scrollTop : 0;
  m.innerHTML = '<div class="modal-box aud-wiz tm-wiz">' + html + '</div>'; m.classList.remove('hidden');
  if (st) m.querySelector('.tm-wiz').scrollTop = st;
}
function tmShow() {
  if (!trImp) return closeModal();
  const gs = tm.gs, n = gs.length, items = trImp.items, btn = (act, label, cls, extra) => '<button type="button" class="btn ' + (cls || '') + '" data-act="' + act + '"' + (extra || '') + '>' + label + '</button>';
  const sure = items.filter(x => !tmDoubt(x)).length, doubts = items.filter(tmDoubt).length;
  const bar = '<div class="tm-segs">' + Array.from({ length: n + 2 }, (_, k) => '<i data-act="tmJump" data-k="' + (k - 1) + '" class="' + (k - 1 < tm.step ? 'on' : '') + (k - 1 === tm.step ? ' cur' : '') + '"></i>').join('') + '</div>';
  const nav = '<div class="tm-nav">' + btn('tmPrev', '◀ Atrás', 'ghost', tm.step < 0 ? ' disabled' : '') + btn('tmNext', 'Siguiente ▶', 'ghost', tm.step > n - 1 ? ' disabled' : '') + '</div>';
  let body;
  if (tm.step < 0) {
    body = '<h2>Extracto de Trade Republic</h2><p class="wiz-big">' + items.length + ' movimientos</p><p>Tengo claros <b>' + sure + '</b> y no los molesto: los verá todos al final. ' + (n ? 'Solo le pregunto por <b>' + doubts + '</b> con dudas.' : 'No tengo ninguna duda.') + '</p>' +
      '<div class="wiz-btns">' + btn('tmNext', n ? 'Ver las dudas' : 'Ir al resumen') + btn('closeModal', 'Ahora no', 'ghost') + '</div>';
  } else if (tm.step < n) {
    const g = gs[tm.step], L = items.map((x, i) => [x, i]).filter(([x]) => x.grp === g && (tmDoubt(x) || x.touched)), tot = r2(sum(L, ([x]) => x.amount));
    const allSet = L.every(([x]) => x.pot !== 'pendiente');
    body = '<small class="wiz-step">Duda ' + (tm.step + 1) + ' de ' + n + '</small><h2>' + esc(g) + '</h2><p class="wiz-big ' + (tot < 0 ? 'neg' : 'pos') + '">' + signed(tot) + '</p>' +
      '<div class="tm-list">' + L.map(([x, i]) => tmRow(x, i) + (allSet && !tm.edit ? '<div class="tm-badge"><span class="chip">' + esc(tmPot(x.pot)) + '</span></div>' : '<div class="tr-picks">' + picks(x, 'data-wi="' + i + '"') + '</div>')).join('') + '</div>' +
      (L[0][0].why ? '<p class="note tm-why">' + esc(L[0][0].why) + '</p>' : '') +
      '<div class="wiz-btns">' + (allSet && !tm.edit ? btn('tmYes', 'Sí, así está bien') + btn('tmEdit', 'Cambiar', 'ghost') : btn('tmYes', 'Listo', '', allSet ? '' : ' disabled') + (allSet ? '' : '<p class="note">Elija el apartado de cada uno.</p>')) + '</div>';
  } else {
    const by = {}; items.forEach(x => { if (TR_POTS[x.pot]) by[x.pot] = r2((by[x.pot] || 0) + x.amount); });
    const open = items.filter(x => x.pot === 'pendiente').length, corr = items.filter(x => x.pot + '|' + x.cat !== x.orig).length, tr = tmTrust();
    body = '<h2>Lo que Alfred tiene claro</h2><p class="note">Compruébelo de un vistazo. Si algo está mal, cámbielo aquí o marque varios y cámbielos juntos.</p>' +
      '<div class="tm-list tm-all">' + items.map((x, i) => x.pot === 'pendiente' ? '' :
        '<div class="tm-line"><input type="checkbox" data-tmsel="' + i + '"' + (tm.sel[i] ? ' checked' : '') + '><div class="tm-d">' + esc(x.desc || 'Sin concepto') + '<small class="sub">' + (x.date ? fmtShortY(x.date) : '') + ' · ' + signed(x.amount) + '</small></div>' +
        '<select class="input" data-wi="' + i + '" data-k="pot">' + potOpts(x.pot) + '</select></div>').join('') + '</div>' +
      '<div class="tm-bulk"><select class="input" id="tmBulkPot">' + potOpts('amazon') + '</select>' + btn('tmBulk', 'Cambiar los marcados', 'ghost small') + '</div>' +
      tmTrend() + '<div class="tm-sums">' + Object.keys(by).map(k => '<span><small>' + esc(tmPot(k)) + '</small><b class="' + (by[k] < 0 ? 'neg' : 'pos') + '">' + signed(by[k]) + '</b></span>').join('') + '</div>' +
      (open ? '<p class="note warn-note">' + open + ' siguen «sin organizar». Se guardan así y puede ordenarlos luego.</p>' : '') +
      '<p class="note">Meses seguidos sin corregirle: <b>' + tr.streak + '</b>' + (corr ? ' · en este ha cambiado ' + corr : '') + '.</p>' +
      '<div class="wiz-btns">' + btn('tmSave', 'Guardar ' + items.length + ' movimientos') + '</div>';
  }
  tmBox(bar + '<div class="tm-body">' + body + '</div>' + (tm.step < 0 ? '' : nav));
}
function tmStart() { tm = { step: -1, edit: false, sel: {}, gs: tmGroups() }; tmShow(); }

Object.assign(ACTIONS, {
  tmOpen() { if (trImp) tmStart(); },
  tmNext() { tm.step++; tm.edit = false; tmShow(); },
  tmPrev() { if (tm.step > -1) { tm.step--; tm.edit = false; tmShow(); } },
  tmJump(el) { tm.step = +el.dataset.k; tm.edit = false; tmShow(); },
  tmYes() { tm.step++; tm.edit = false; tmShow(); },
  tmEdit() { tm.edit = true; tmShow(); },
  tmLine(el) { const k = el.dataset.k, on = Object.keys(tmVis).filter(x => tmVis[x]); tmVis[k] = on.length === 1 && on[0] === k ? true : !tmVis[k]; tmShow(); },
  tmBulk() {
    const v = document.getElementById('tmBulkPot').value;
    Object.keys(tm.sel).filter(i => tm.sel[i]).forEach(i => { const x = trImp.items[i]; x.pot = v; x.cat = ''; x.touched = true; x.why = ''; });
    tm.sel = {}; tmShow();
  },
  tmSave() {
    const corr = trImp.items.some(x => x.pot + '|' + x.cat !== x.orig), tr = tmTrust();
    tr.streak = corr ? 0 : tr.streak + 1;
    tm = null; closeModal(); trSaveImport();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (!tm || !trImp || !t.matches) return;
  if (t.matches('[data-tmsel]')) { tm.sel[t.dataset.tmsel] = t.checked; return; }
  if (!t.matches('[data-wi]')) return;
  const x = trImp.items[+t.dataset.wi]; if (!x) return;
  if (t.dataset.k === 'pot') { x.pot = t.value; x.cat = ''; } else x.cat = t.value;
  x.touched = true; x.why = ''; tmShow();
});

/* Se abre solo al subir el extracto, y hay un botón para repetirlo. */
const tmStart0 = trStartImport;
trStartImport = function (sheets, fileName) { tmStart0(sheets, fileName); if (trImp && trImp.items.length) tmStart(); };
const tmCard0 = trImportCard;
trImportCard = function () {
  return tmCard0().replace('<details', '<div class="btn-row"><button class="btn" data-act="tmOpen">▶ Hacer el recorrido</button></div><details');
};
