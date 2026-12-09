'use strict';
/* =========================================================
   Alfred — Avisos en el móvil y el escritorio
   Los envía la propia aplicación (función "alfred-avisos" en Supabase).
   ========================================================= */
const PUSH_KEY = 'alfred_push';
const pushPosible = () => location.protocol === 'https:' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const avisosApi = action => api('/functions/v1/alfred-avisos', { method: 'POST', body: JSON.stringify({ action }) });
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

/* ---------- Horario semanal ---------- */
const AV_TIPOS = { oficina: 'Oficina', casa: 'Teletrabajo', libre: 'Libre' };
const AV_DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
let avNext = 0; // 0 = esta semana, 1 = la que viene
function avisos() {
  const a = S.settings.avisos = S.settings.avisos || {};
  a.tipos = a.tipos || {};
  Object.keys(AV_TIPOS).forEach(k => { a.tipos[k] = a.tipos[k] || { m: '08:00', n: '22:30' }; });
  a.weeks = a.weeks || {};
  return a;
}
const avMonday = () => addDays(today(), avNext * 7 - monIdx(today()));
const avDefault = i => { const t = i < 5 ? 'oficina' : 'libre'; return Object.assign({ t }, avisos().tipos[t]); };
const timeBox = (name, value, label) => '<input class="input" type="time" step="300" name="' + name + '" value="' + esc(value) + '" aria-label="' + label + '">';
const avHead = '<span></span><small>☀️ Mañana</small><small>🌙 Noche</small>';
function horarioCard() {
  const a = avisos(), mon = avMonday(), saved = a.weeks[mon];
  const rows = AV_DIAS.map((name, i) => {
    const d = (saved && saved[i]) || avDefault(i);
    return '<div class="av-row"><label><b>' + name + ' ' + Number(addDays(mon, i).slice(8)) + '</b><select class="input" name="t' + i + '" data-av="' + i + '">' +
      Object.keys(AV_TIPOS).map(k => '<option value="' + k + '"' + (d.t === k ? ' selected' : '') + '>' + AV_TIPOS[k] + '</option>').join('') + '</select></label>' +
      timeBox('m' + i, d.m, name + ' mañana') + timeBox('n' + i, d.n, name + ' noche') + '</div>';
  }).join('');
  const tipos = Object.keys(AV_TIPOS).map(k => '<div class="av-row"><b>' + AV_TIPOS[k] + '</b>' + timeBox('m_' + k, a.tipos[k].m, AV_TIPOS[k] + ' mañana') + timeBox('n_' + k, a.tipos[k].n, AV_TIPOS[k] + ' noche') + '</div>').join('');
  return '<section class="card wide"><h3>Horario de avisos</h3><div class="btn-row">' +
    ['Esta semana', 'La que viene'].map((x, i) => '<button class="btn small' + (avNext === i ? '' : ' ghost') + '" data-act="avWeek" data-n="' + i + '">' + x + '</button>').join('') +
    '</div><p class="note">' + (saved ? 'Semana guardada.' : 'Semana sin guardar: se usan sus horarios habituales.') + ' Si deja una hora vacía, no hay aviso.</p>' +
    '<form data-form="avWeek"><input type="hidden" name="monday" value="' + mon + '"><div class="av-row">' + avHead + '</div>' + rows + '<button class="btn small">Guardar semana</button></form>' +
    '<details class="av-tipos"><summary>Mis horarios habituales</summary><form data-form="avTipos"><div class="av-row">' + avHead + '</div>' + tipos + '<button class="btn small">Guardar horarios</button></form></details></section>';
}
// Al cambiar el tipo de día se ponen sus horas habituales.
document.addEventListener('change', e => {
  const el = e.target;
  if (!el || !el.dataset || el.dataset.av === undefined) return;
  const t = avisos().tipos[el.value], i = el.dataset.av;
  el.form.elements['m' + i].value = t.m; el.form.elements['n' + i].value = t.n;
});
FORMS.avWeek = fd => {
  const a = avisos(), mon = String(fd.get('monday'));
  a.weeks[mon] = AV_DIAS.map((_, i) => ({ t: fd.get('t' + i), m: fd.get('m' + i), n: fd.get('n' + i) }));
  const old = addDays(today(), -14);
  Object.keys(a.weeks).forEach(k => { if (k < old) delete a.weeks[k]; });
  save(); render(); toast('Semana guardada');
};
FORMS.avTipos = fd => {
  const a = avisos();
  Object.keys(AV_TIPOS).forEach(k => { a.tipos[k] = { m: fd.get('m_' + k), n: fd.get('n_' + k) }; });
  save(); render(); toast('Horarios guardados');
};
ACTIONS.avWeek = el => { avNext = Number(el.dataset.n); render(); };

function avisosCard() {
  return pushCard() + horarioCard();
}
function pushCard() {
  const head = '<section class="card"><h3>Avisos</h3><p class="note">Por la mañana, sus tareas y fechas. Por la noche, los hábitos por apuntar.';
  if (!pushPosible()) return head + '<br>Se activan desde el icono del iPhone o del escritorio.</p></section>';
  if (!cloudConf() || !syncCfg().refresh) return head + '<br>Primero entre en «Nube e iPhone».</p></section>';
  const on = !!localStorage.getItem(PUSH_KEY);
  return head + (on ? '<br><b>Activados en este aparato.</b>' : '') + '</p><div class="btn-row">' + (on
    ? '<button class="btn small" data-act="pushTest">Enviar prueba</button><button class="btn small ghost" data-act="pushOff">Desactivar</button>'
    : '<button class="btn small" data-act="pushOn">Activar avisos</button>') + '</div></section>';
}
async function pushOn() {
  // El permiso se pide lo primero: el iPhone solo lo deja justo después de tocar.
  if (await Notification.requestPermission() !== 'granted') return toast('Sin permiso para avisar. Revise los ajustes del aparato.');
  const { publicKey } = await avisosApi('key');
  const reg = await navigator.serviceWorker.ready;
  const old = await reg.pushManager.getSubscription();
  if (old) await old.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
  await api('/rest/v1/alfred_push_subs?on_conflict=endpoint', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ endpoint: sub.endpoint, user_id: syncCfg().user, sub: sub.toJSON() })
  });
  localStorage.setItem(PUSH_KEY, sub.endpoint);
  render();
  toast('Avisos activados');
}
async function pushOff() {
  const endpoint = localStorage.getItem(PUSH_KEY);
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) await sub.unsubscribe();
  if (endpoint) await api('/rest/v1/alfred_push_subs?endpoint=eq.' + encodeURIComponent(endpoint), { method: 'DELETE', headers: { Prefer: 'return=representation' } });
  localStorage.removeItem(PUSH_KEY);
  render();
  toast('Avisos desactivados');
}
async function pushTest() {
  const r = await avisosApi('test');
  toast(r.ok ? 'Prueba enviada' : 'No ha salido. Desactive y vuelva a activar.');
}
const pushFail = e => toast('No he podido con los avisos (' + e.message + ')');
Object.assign(ACTIONS, {
  pushOn() { pushOn().catch(pushFail); },
  pushOff() { pushOff().catch(pushFail); },
  pushTest() { pushTest().catch(pushFail); }
});
