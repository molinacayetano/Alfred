'use strict';
/* =========================================================
   Alfred — Nube (Supabase) y arranque
   Los datos se guardan en el equipo y se copian a una base privada
   que solo abre el dueño, con su correo y contraseña.
   ========================================================= */
const SYNC_KEY = 'alfred_sync';
const syncCfg = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } };
const syncSet = patch => localStorage.setItem(SYNC_KEY, JSON.stringify(Object.assign(syncCfg(), patch)));
const cloudConf = () => (window.ALFRED_CLOUD && window.ALFRED_CLOUD.url && window.ALFRED_CLOUD.key ? window.ALFRED_CLOUD : null);

let syncStatus = '', changeCount = 0, syncing = null, pushTimer = null;
const localSave = save;
// Cada guardado marca cambios pendientes y los sube al poco.
save = function () {
  localSave();
  changeCount++;
  if (!syncCfg().refresh) return;
  syncSet({ dirty: true });
  clearTimeout(pushTimer);
  pushTimer = setTimeout(syncNow, 1500);
};
const hasData = s => !!(s && ((s.habits || []).length || (s.tasks || []).length || (s.finance && Object.keys(s.finance.months || {}).length)));

async function api(path, opts, retry) {
  const c = cloudConf(), k = syncCfg();
  const res = await fetch(c.url.replace(/\/$/, '') + path, Object.assign({}, opts, {
    headers: Object.assign({ apikey: c.key, 'Content-Type': 'application/json' }, k.access ? { Authorization: 'Bearer ' + k.access } : {}, (opts || {}).headers)
  }));
  if (res.status === 401 && !retry && k.refresh) { await token('refresh_token', { refresh_token: k.refresh }); return api(path, opts, true); }
  if (!res.ok) throw new Error('error ' + res.status);
  return res.status === 204 ? null : res.json();
}
async function token(type, body) {
  const c = cloudConf();
  const res = await fetch(c.url.replace(/\/$/, '') + '/auth/v1/token?grant_type=' + type, { method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) { const e = new Error('sesión'); e.status = res.status; throw e; }
  const j = await res.json();
  syncSet({ access: j.access_token, refresh: j.refresh_token, user: j.user.id, email: j.user.email });
}
function pull(row) {
  localStorage.setItem('alfred_backup', JSON.stringify(S)); // copia por si acaso
  S = migrate(Object.assign(defaults(), row.data, { seedV: row.data.seedV || 1 }));
  localSave();
  syncSet({ remoteAt: row.updated_at, dirty: false });
  render();
}
async function push() {
  const before = changeCount;
  const rows = await api('/rest/v1/alfred_state?on_conflict=user_id', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: syncCfg().user, data: S, updated_at: new Date().toISOString() })
  });
  syncSet({ remoteAt: rows[0].updated_at, dirty: changeCount !== before });
}
async function doSync() {
  const rows = await api('/rest/v1/alfred_state?select=data,updated_at');
  const row = rows[0], k = syncCfg();
  if (!row) {
    if (!hasData(S)) { syncStatus = 'La nube está vacía. Entre primero desde su PC para subir los datos.'; return; }
    await push();
  } else if (!k.remoteAt) { // primera vez en este equipo
    if (!hasData(S) || confirm('Ya hay datos en la nube.\n\nAceptar: usar los de la nube.\nCancelar: sustituirlos por los de este equipo.')) pull(row);
    else await push();
  } else if (row.updated_at !== k.remoteAt) { // otro equipo guardó algo
    if (!k.dirty || confirm('Se cambiaron datos en dos equipos.\n\nAceptar: quedarme con los de la nube.\nCancelar: quedarme con los de este equipo.')) pull(row);
    else await push();
  } else if (k.dirty) await push();
  syncStatus = 'Al día · ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}
function syncNow() {
  if (!cloudConf() || !syncCfg().refresh) return Promise.resolve();
  if (syncing) return syncing.then(() => (syncCfg().dirty ? syncNow() : null));
  syncing = doSync().catch(e => { syncStatus = 'Sin conexión con la nube (' + e.message + '). Sus cambios siguen guardados aquí.'; })
    .then(() => { syncing = null; if (currentView() === 'ajustes') render(); });
  return syncing;
}
function cloudCard() {
  if (!cloudConf()) return '<section class="card"><h3>Nube e iPhone</h3><p class="note">Todavía sin activar. Faltan las cuentas gratuitas: siga la guía «GUIA-PUBLICAR».</p></section>';
  const k = syncCfg();
  return '<section class="card"><h3>Nube e iPhone</h3>' + (k.refresh
    ? '<p class="note">Conectado como ' + esc(k.email) + '.<br>' + esc(syncStatus) + '</p><div class="btn-row"><button class="btn small" data-act="cloudSync">Sincronizar ahora</button><button class="btn small ghost" data-act="cloudOut">Cerrar sesión</button></div>'
    : '<p class="note">Entre con el usuario que creó en Supabase.</p><form data-form="cloudIn">' + field('Correo', inp('email', '', 'type="email" required autocomplete="username"')) +
      field('Contraseña', inp('password', '', 'type="password" required autocomplete="current-password"')) + '<button class="btn small">Entrar</button></form>') + '</section>';
}
FORMS.cloudIn = fd => {
  token('password', { email: fd.get('email'), password: fd.get('password') })
    .then(() => { syncSet({ remoteAt: null }); return syncNow(); })
    .then(() => { render(); toast('Sesión iniciada'); })
    .catch(e => toast(e.status === 400 ? 'Correo o contraseña incorrectos' : 'No he podido conectar'));
};
ACTIONS.cloudSync = () => { syncNow().then(render); };
ACTIONS.cloudOut = () => { if (confirm('¿Cerrar la sesión en este equipo?')) { localStorage.removeItem(SYNC_KEY); render(); } };

/* ---------- Arranque ---------- */
render();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  syncNow().then(() => { render(); briefIfNewDay(); });
});
// Primero intenta traer la nube (máximo 3 segundos) y luego saluda.
Promise.race([syncNow(), new Promise(r => setTimeout(r, 3000))]).then(briefIfNewDay);
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // Novedades: si hay versión nueva, la carga sola una vez
  const hadSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !sessionStorage.getItem('alfred_recarga')) { sessionStorage.setItem('alfred_recarga', '1'); location.reload(); } });
}
