/** TS% de un jugador en 0-100. Los paquetes exportados antes (para el iPad) lo traen en 0-1: un TS% real nunca pasa de 1,5 en esa escala. */
export const tsPct = (v) => (v == null ? null : v <= 1.5 ? v * 100 : v);

/** «2026-12-18 071440.2» (sello interno de una nota) → «18/12/2026 07:14». Lo que no tenga ese formato se deja tal cual. */
export const creadaLegible = (c) => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2})(\d{2})\d{2}/.exec(c || "");
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : c || "";
};

/** Tiempo que queda de una tarea según lo avanzado (`fraccion` 0-1) y los ms que lleva. Vacío si aún no se puede estimar. */
export const tiempoRestante = (fraccion, ms) => {
  if (!(fraccion >= 0.02) || fraccion >= 1) return "";
  const s = Math.round((ms * (1 - fraccion)) / fraccion / 1000);
  return s < 60 ? `quedan unos ${Math.max(s, 1)} s` : `quedan unos ${Math.round(s / 60)} min`;
};
