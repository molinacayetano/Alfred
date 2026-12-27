'use strict';
/* =========================================================
   Alfred — Copias automáticas en este equipo
   Una por semana (las 8 últimas) y una antes de juntar o sustituir datos (las 5 últimas).
   ========================================================= */
const COPIAS_KEY = 'alfred_copias';
const COPIAS_MAX = { semana: 8, cambio: 5 };
function copiasList() { try { return JSON.parse(localStorage.getItem(COPIAS_KEY)) || []; } catch (e) { return []; } }
function copiaSave(kind, data) {
  const list = copiasList(), text = JSON.stringify(data || S);
  const last = list.find(c => c.kind === kind);
  if (kind === 'cambio' && last && last.data === text) return;
  list.unshift({ id: uid(), kind, at: new Date().toISOString(), data: text });
  const seen = {};
  let keep = list.filter(c => (seen[c.kind] = (seen[c.kind] || 0) + 1) <= COPIAS_MAX[c.kind]);
  while (keep.length) { // si no cabe, se descartan las más antiguas
    try { localStorage.setItem(COPIAS_KEY, JSON.stringify(keep)); return; } catch (e) { keep = keep.slice(0, -1); }
  }
}
function copiaWeekly() {
  if (!(S.habits.length || S.tasks.length || Object.keys((S.finance || {}).months || {}).length)) return;
  const last = copiasList().find(c => c.kind === 'semana');
  if (!last || Date.now() - Date.parse(last.at) >= 7 * 864e5) copiaSave('semana');
}
const copiaWhen = c => new Date(c.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function copiasHtml() {
  const list = copiasList().slice().sort((a, b) => b.at.localeCompare(a.at));
  if (!list.length) return '<p class="note">La primera copia automática se hará en cuanto haya datos.</p>';
  return list.map(c => '<div class="row"><span class="label">' + copiaWhen(c) + '<br><span class="meta">' + (c.kind === 'semana' ? 'copia semanal' : 'antes de un cambio de la nube') +
    '</span></span><button class="btn small ghost" data-act="copiaRestore" data-id="' + c.id + '">Recuperar</button></div>').join('');
}
ACTIONS.copiaRestore = async el => {
  const c = copiasList().find(x => x.id === el.dataset.id);
  if (!c || !await pregunta('¿Volver a los datos del ' + copiaWhen(c) + '?\nLo que tiene ahora se guarda como otra copia.', { si: 'Volver' })) return;
  const data = JSON.parse(c.data);
  copiaSave('cambio');
  S = migrate(Object.assign(defaults(), data, { seedV: data.seedV || 1 }));
  save(); render(); toast('Datos recuperados');
};
copiaWeekly();
