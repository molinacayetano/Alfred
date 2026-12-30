'use strict';
/* =========================================================
   Alfred — Nube (Supabase) y arranque
   Los datos se guardan en el equipo y se copian a una base privada
   que solo abre el dueño, con su correo y contraseña.
   ========================================================= */
const SYNC_KEY = 'alfred_sync';
const syncCfg = () => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch (e) { return {}; } };
const syncSet = patch => guarda(SYNC_KEY, JSON.stringify(Object.assign(syncCfg(), patch)));
const cloudConf = () => (window.ALFRED_CLOUD && window.ALFRED_CLOUD.url && window.ALFRED_CLOUD.key ? window.ALFRED_CLOUD : null);

let syncStatus = '', changeCount = 0, syncing = null, pushTimer = null;
const localSave = save;
// Cada guardado marca cambios pendientes y los sube al poco.
save = function () {
  const bien = localSave();
  changeCount++;
  if (!syncCfg().refresh) return bien;
  syncSet({ dirty: true });
  clearTimeout(pushTimer);
  pushTimer = setTimeout(syncNow, 1500);
  return bien;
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
  syncSet({ access: j.access_token, refresh: j.refresh_token, user: j.user.id, email: j.user.email, caducada: false });
}
// La "base" es lo último que este equipo y la nube tenían igual. Sirve para juntar cambios.
const BASE_KEY = 'alfred_base';
const baseGet = () => { try { return JSON.parse(localStorage.getItem(BASE_KEY)); } catch (e) { return null; } };
const baseSet = text => { try { localStorage.setItem(BASE_KEY, text); } catch (e) { localStorage.removeItem(BASE_KEY); } };
function adopt(data) {
  jAdopt(S, migrate(Object.assign(defaults(), data, { seedV: data.seedV || 1 })));
  localSave();
  render();
}
function pull(row) {
  copiaSave('cambio'); // copia por si acaso
  adopt(row.data);
  baseSet(JSON.stringify(row.data));
  syncSet({ remoteAt: row.updated_at, dirty: false });
}
// Sube los datos. Si otro equipo guardó entretanto, no pisa nada y devuelve false.
async function push(since) {
  const before = changeCount, sent = JSON.stringify(S), user = syncCfg().user;
  const body = JSON.stringify({ user_id: user, data: JSON.parse(sent), updated_at: new Date().toISOString() });
  const rows = await api(since ? '/rest/v1/alfred_state?user_id=eq.' + user + '&updated_at=eq.' + encodeURIComponent(since)
    : '/rest/v1/alfred_state?on_conflict=user_id',
    { method: since ? 'PATCH' : 'POST', headers: { Prefer: since ? 'return=representation' : 'resolution=merge-duplicates,return=representation' }, body });
  if (!rows.length) return false;
  baseSet(sent);
  syncSet({ remoteAt: rows[0].updated_at, dirty: changeCount !== before });
  return true;
}
async function doSync(tries) {
  const rows = await api('/rest/v1/alfred_state?select=data,updated_at');
  const row = rows[0], k = syncCfg();
  let ok = true;
  if (!row) {
    if (!hasData(S)) { syncStatus = 'La nube está vacía. Entre primero desde su PC para subir los datos.'; return; }
    await push();
  } else if (!k.remoteAt) { // primera vez en este equipo
    if (!hasData(S) || await pregunta('Ya hay datos en la nube.\n¿Cuáles quiere usar? De los otros se guarda una copia.', { si: 'Los de la nube', no: 'Los de este equipo' })) pull(row);
    else { copiaSave('cambio', row.data); ok = await push(row.updated_at); }
  } else if (row.updated_at !== k.remoteAt) { // otro equipo guardó algo
    const base = baseGet();
    if (!k.dirty) pull(row);
    else if (base) { // los dos cambiaron: se juntan
      copiaSave('cambio'); copiaSave('cambio', row.data);
      adopt(jMerge(base, JSON.parse(JSON.stringify(S)), row.data));
      baseSet(JSON.stringify(row.data));
      syncSet({ remoteAt: row.updated_at, dirty: true });
      ok = await push(row.updated_at);
      if (ok) toast('He juntado los cambios de sus dos equipos.');
    } else if (await pregunta('Se cambiaron datos en dos equipos.\n¿Con cuáles se queda? De los otros se guarda una copia.', { si: 'Los de la nube', no: 'Los de este equipo' })) pull(row);
    else { copiaSave('cambio', row.data); ok = await push(row.updated_at); }
  } else if (k.dirty) ok = await push(row.updated_at);
  else if (!baseGet()) baseSet(JSON.stringify(row.data));
  if (!ok) {
    if ((tries || 0) >= 3) throw new Error('otro equipo está guardando');
    return doSync((tries || 0) + 1);
  }
  syncSet({ okAt: new Date().toISOString() });
  syncStatus = 'Al día · ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}
function syncNow() {
  if (!cloudConf() || !syncCfg().refresh) return Promise.resolve();
  if (syncing) return syncing.then(() => (syncCfg().dirty ? syncNow() : null));
  syncing = doSync().catch(e => { if (e.message === 'sesión' && e.status >= 400 && e.status < 500 && e.status !== 429) syncSet({ caducada: true }); syncStatus = 'Sin conexión con la nube (' + e.message + '). Sus cambios siguen guardados aquí.'; })
    .then(() => { syncing = null; if (currentView() === 'ajustes') render(); });
  return syncing;
}
function cloudCard() {
  if (!cloudConf()) return '<section class="card"><h3>Nube e iPhone</h3><p class="note">Todavía sin activar. Faltan las cuentas gratuitas: siga la guía «GUIA-PUBLICAR».</p></section>';
  const k = syncCfg();
  if (k.refresh && !k.caducada) return ''; // conectado: lo cuenta la tarjeta «¿Está todo a salvo?»
  return '<section class="card"><h3>Nube e iPhone</h3>' + (k.refresh && !k.caducada
    ? '<p class="note">Conectado como ' + esc(k.email) + '.<br>' + esc(syncStatus) + '</p><div class="btn-row"><button class="btn small" data-act="cloudSync">Sincronizar ahora</button><button class="btn small ghost" data-act="cloudOut">Cerrar sesión</button></div>'
    : '<p class="note">Entre con el correo y la contraseña de su cuenta de Alfred. Así verá lo mismo en el PC y en el iPhone.</p><form data-form="cloudIn">' + field('Correo', inp('email', '', 'type="email" required autocomplete="username"')) +
      field('Contraseña', inp('password', '', 'type="password" required autocomplete="current-password"')) + '<button class="btn small">Entrar</button></form>') + '</section>';
}
FORMS.cloudIn = fd => {
  const eraCaducada = syncCfg().caducada && syncCfg().email === String(fd.get('email')).trim(); // misma cuenta: sigue donde estaba
  token('password', { email: fd.get('email'), password: fd.get('password') })
    .then(() => { if (!eraCaducada) syncSet({ remoteAt: null }); return syncNow(); })
    .then(() => { render(); toast('Sesión iniciada'); })
    .catch(e => toast(e.status === 400 ? 'Correo o contraseña incorrectos' : 'No he podido conectar'));
};
ACTIONS.cloudSync = () => { syncNow().then(render); };
ACTIONS.cloudOut = async () => { if (await pregunta('¿Cerrar la sesión en este equipo?', { si: 'Cerrar sesión' })) { localStorage.removeItem(SYNC_KEY); localStorage.removeItem(BASE_KEY); render(); } };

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
