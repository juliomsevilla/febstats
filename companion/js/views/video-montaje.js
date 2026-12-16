// Orden, secuencia y serialización de una lista de recortes para exportar. Puro: sin DOM ni acceso a datos.
export const PORTADA_S = 3;

export function mover(filas, de, a) {
  const l = filas.slice();
  if (!l.length) return l;
  const [x] = l.splice(Math.max(0, Math.min(l.length - 1, de)), 1);
  l.splice(Math.max(0, Math.min(l.length, a)), 0, x);
  return l;
}

/** Piezas del montaje en orden, con su inicio dentro del montaje; `fila: null` es la portada general. */
export function secuencia(filas, general) {
  const pasos = []; let t = 0;
  const poner = (tipo, fila, dur) => { pasos.push({ tipo, fila, ini: t, dur }); t += dur; };
  if (general?.usar) poner("portada", null, PORTADA_S);
  for (const f of filas) {
    if (!f.sel || f.falta) continue;
    if (f.cfg?.usar) poner("portada", f, PORTADA_S);
    poner("recorte", f, f.m.t_fin - f.m.t_ini);
  }
  return pasos;
}

export const serializar = (filas, general) => ({ version: 1, general, filas: filas.map((f) => ({ id: f.m.id, sel: f.sel, nombre: f.nombre, cfg: f.cfg })) });

/** Reconstruye las filas con los tiempos y notas actuales de cada jugada; las que ya no existen se cuentan en `borradas`. */
export function restaurar(datos, marcas, porVideo, cfgNueva) {
  const porId = new Map(marcas.map((m) => [m.id, m]));
  const filas = []; let borradas = 0;
  for (const d of datos.filas || []) {
    const m = porId.get(d.id);
    if (!m) { borradas++; continue; }
    const v = porVideo.get(m.video_id);
    filas.push({ m, v, sel: d.sel, nombre: d.nombre, cfg: { ...cfgNueva(), ...d.cfg }, falta: v?.existe === false });
  }
  return { filas, general: datos.general || {}, borradas };
}
