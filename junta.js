'use strict';
/* =========================================================
   Alfred — Juntar los cambios de dos equipos
   base = lo último que ambos tenían igual; mine = este equipo; theirs = la nube.
   - Lo que cambió en un solo lado, se queda.
   - Lo nuevo de los dos lados, se queda.
   - Si los dos cambiaron el mismo dato, manda este equipo (antes se guarda copia).
   - Si uno borró algo que el otro modificó, se conserva.
   ========================================================= */
function jSame(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined);
  return ka.length === kb.length && ka.every(k => jSame(a[k], b[k]));
}
const jObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Cómo se reconoce cada elemento de una lista.
function jKey(x) {
  if (typeof x === 'string') return 's:' + x;
  if (!jObj(x)) return null;
  for (const k of ['id', 'fila', 'name', 'start']) if (x[k] != null) return k + ':' + x[k];
  return x.date != null && x.km != null ? 'km:' + x.date + ':' + x.km : null;
}
function jKeys(list) {
  const ks = list.map(jKey);
  return ks.every(k => k != null) && new Set(ks).size === ks.length ? ks : null;
}
function jMerge(base, mine, theirs, path) {
  path = path || [];
  if (jSame(mine, theirs)) return mine;
  if (jSame(base, mine)) return theirs;
  if (jSame(base, theirs)) return mine;
  if (mine === undefined) return theirs;
  if (theirs === undefined) return mine;
  if (jObj(mine) && jObj(theirs)) {
    const b = jObj(base) ? base : {}, out = {};
    new Set(Object.keys(mine).concat(Object.keys(theirs))).forEach(k => {
      const v = jMerge(b[k], mine[k], theirs[k], path.concat(k));
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : [];
    const kb = jKeys(b), km = jKeys(mine), kt = jKeys(theirs);
    if (!kb || !km || !kt) return mine; // lista sin forma de reconocer elementos: manda este equipo
    const at = (list, keys, k) => list[keys.indexOf(k)];
    return km.concat(kt.filter(k => !km.includes(k)))
      .map(k => jMerge(at(b, kb, k), at(mine, km, k), at(theirs, kt, k), path.concat(k)))
      .filter(v => v !== undefined);
  }
  // Saldos de ahorro: si los dos apuntaron dinero, se suman los dos movimientos.
  if (path[path.length - 1] === 'balance' && path.includes('pots') && [base, mine, theirs].every(n => typeof n === 'number'))
    return Math.round((mine + theirs - base) * 100) / 100;
  return mine;
}
// Cambia el contenido sin cambiar los objetos, para que una ventana abierta siga apuntando al dato bueno.
function jAdopt(target, src) {
  if (Array.isArray(target)) {
    const keys = jKeys(target);
    const next = src.map(v => {
      const i = keys ? keys.indexOf(jKey(v)) : -1;
      return i >= 0 && jObj(v) ? jAdopt(target[i], v) : v;
    });
    target.length = 0;
    target.push(...next);
    return target;
  }
  Object.keys(target).forEach(k => { if (!(k in src)) delete target[k]; });
  Object.keys(src).forEach(k => {
    const a = target[k], b = src[k];
    target[k] = (jObj(a) && jObj(b)) || (Array.isArray(a) && Array.isArray(b)) ? jAdopt(a, b) : b;
  });
  return target;
}
if (typeof module !== 'undefined') module.exports = { jSame, jMerge, jAdopt };
