'use strict';
/* =========================================================
   Alfred — Todo a salvo (30-12-2026)
   Una tarjeta dice si sus datos están en la nube y de cuándo son las copias.
   «Borrar todo» pregunta dónde, y antes guarda una copia que dura 30 días.
   ========================================================= */
const haceDias = f => { const n = f ? diffDays(f, today()) : null; return n == null ? 'Nunca' : n <= 0 ? 'Hoy' : n === 1 ? 'Ayer' : 'Hace ' + n + ' días'; };
function salvoEstado() {
  const k = syncCfg(), sinRed = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (sinSitio) return { c: 'inv', t: 'No cabe más', s: 'Descargue una copia ahora. Lo último no se ha guardado en este aparato.', n: 'Sin guardar' };
  if (!k.refresh) return { c: 'coc', t: 'Solo en este aparato', s: 'Entre con su cuenta y se guardará también en la nube.', n: 'Sin conectar' };
  if (k.caducada) return { c: 'coc', t: 'La nube le espera', s: 'La sesión ha caducado. Entre otra vez con su cuenta.', n: 'Sesión caducada' };
  if (sinRed) return { c: 'coc', t: 'Sin internet', s: k.dirty ? 'Puede seguir. Sus cambios subirán solos.' : 'Puede seguir. Todo lo anterior está en la nube.', n: 'Esperando' };
  if (k.dirty || !k.okAt) return { c: 'coc', t: syncing ? 'Guardando' : 'Hay cambios por subir', s: 'Están guardados aquí y subirán solos a la nube.', n: 'Esperando' };
  const d = new Date(k.okAt), dia = ymd(d), h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  return { c: 'aho', t: 'Todo a salvo', s: 'Comprobado con la nube ' + (dia === today() ? 'hoy' : 'el ' + fmtShort(dia)) + ' a las ' + h + '.', n: 'Al día', ok: true };
}
function salvoCard() {
  const e = salvoEstado(), k = syncCfg(), sem = copiasList().find(c => c.kind === 'semana'), ds = sem ? ymd(new Date(sem.at)) : null, arch = S.settings.archivo;
  const color = (f, tope) => (f && diffDays(f, today()) <= tope ? 'aho' : 'coc');
  const linea = (n, v, c) => '<div class="row"><span class="label"><i class="s-pt" style="background:var(--' + c + ')"></i>' + n + '</span><span class="meta">' + v + '</span></div>';
  const n = copiasList().length;
  return '<section class="card" id="salvo"><h3>¿Está todo a salvo?</h3>' +
    '<div class="vk s-es" style="' + (typeof COLOR === 'undefined' ? '' : COLOR.W(e.c)) + '"><b>' + e.t + '</b><small>' + e.s + '</small></div>' +
    linea('Nube', e.n, e.ok ? 'aho' : e.c) + linea('Copia semanal', haceDias(ds), color(ds, 8)) + linea('Copia en un archivo suyo', haceDias(arch), color(arch, 31)) +
    '<div class="btn-row v-cbt">' + (k.refresh && !k.caducada ? '<button class="btn" data-act="cloudSync">Guardar en la nube ahora</button>' : '') + '<button class="btn' + (k.refresh && !k.caducada ? ' ghost' : '') + '" data-act="exportData">Descargar copia</button></div>' +
    '<details class="grupo" data-g="salvo-copias"' + (openGroups.has('salvo-copias') ? ' open' : '') + '><summary><span>Volver a una copia <small>' + n + ' ›</small></span></summary>' + copiasHtml() +
    '<div class="btn-row v-cbt"><label class="btn small ghost" style="cursor:pointer">Usar un archivo mío<input type="file" accept=".json,application/json" id="importFile" hidden></label></div></details>' +
    (k.refresh ? '<p class="note v-cen">Su cuenta: ' + esc(k.email || '') + (k.caducada ? '' : ' <button class="link" data-act="cloudOut">Cerrar sesión</button>') + '</p>' : '') +
    '<div class="btn-row v-cbt"><button class="btn danger" data-act="resetAll">Borrar todo</button></div></section>';
}
// Vacía Alfred. 'aqui': este aparato deja de estar conectado y la nube no se toca. 'todos': también la nube.
async function borraTodo(donde) {
  if (hasData(S)) {
    copiaSave('borrado');
    const c = copiasList().find(x => x.kind === 'borrado');
    if (!c || c.data !== JSON.stringify(S)) { dice('No cabe la copia de seguridad\nNo he borrado nada. Descargue antes una copia.'); return false; }
  }
  clearTimeout(pushTimer);
  if (donde === 'aqui') {
    if (syncing) await syncing;
    clearTimeout(pushTimer);
    localStorage.removeItem(SYNC_KEY); localStorage.removeItem(BASE_KEY);
    S = defaults(); localSave();
  } else { S = defaults(); save(); }
  render();
  return true;
}
ACTIONS.resetAll = async () => {
  const nube = !!syncCfg().refresh;
  const d = nube ? await elige('¿Dónde quiere borrar?\nAntes guardo una copia que dura 30 días en este aparato.', [['aqui', 'Solo en este aparato'], ['todos', 'En todos y en la nube', true]])
    : await pregunta('¿Borrar todo en este aparato?\nAntes guardo una copia que dura 30 días.', { si: 'Borrar todo', malo: true }) && 'aqui';
  if (!d) return;
  if (d === 'todos' && !await pregunta('¿Seguro que en todos?\nSe vaciarán el iPhone, el PC y la nube.', { si: 'Borrar en todos', malo: true })) return;
  if (await borraTodo(d)) toast(d === 'todos' ? 'Todo borrado. La copia está en Ajustes.' : nube ? 'Borrado aquí. En la nube sigue todo.' : 'Borrado. La copia está en Ajustes.');
};
if (typeof window !== 'undefined' && window.addEventListener) ['online', 'offline'].forEach(x => window.addEventListener(x, () => { if (x === 'online') syncNow(); if (currentView() === 'ajustes') render(); }));
