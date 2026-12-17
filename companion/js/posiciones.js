// Posiciones de los jugadores y clasificación de triples. Puro: sin DOM ni acceso a datos.
export const POSICIONES = { base: "Base", escolta: "Escolta", alero: "Alero", "ala-pivot": "Ala-pívot", pivot: "Pívot" };
export const ORDEN_POS = Object.keys(POSICIONES);

/** Columnas 1-5 que ocupa en el mosaico: las dos posiciones si son vecinas; si no, solo la principal. */
export function tramo(principal, secundaria) {
  const a = ORDEN_POS.indexOf(principal) + 1, b = ORDEN_POS.indexOf(secundaria) + 1;
  if (!a) return null;
  return b && Math.abs(a - b) === 1 ? [Math.min(a, b), Math.max(a, b)] : [a, a];
}

/** Posiciones puestas en el vídeo que no son ni la principal ni la secundaria, con en cuántos partidos. */
export function posicionesDeVideo(filas, principal, secundaria) {
  const n = new Map();
  for (const f of filas) if (f.posicion !== principal && f.posicion !== secundaria) n.set(f.posicion, (n.get(f.posicion) || 0) + 1);
  return [...n].map(([posicion, partidos]) => ({ posicion, partidos })).sort((a, b) => b.partidos - a.partidos);
}

export const MIN_T3 = 10;
export const CLASES_T3 = ["Tira mucho y mete", "Tira mucho y mete poco", "Tira poco y mete", "Ni tira ni mete"];
const t3x40 = (j) => (j.minutos_total > 0 ? ((j.t3_intentos || 0) / j.minutos_total) * 40 : null);

/** Referencias del grupo (triples intentados por 40 minutos y % de acierto) y clase de cada jugador; `clase` null con menos de MIN_T3 intentos. */
export function clasificarTriples(jugadores) {
  const suma = (k) => jugadores.reduce((a, j) => a + (j[k] || 0), 0);
  const min = suma("minutos_total"), int = suma("t3_intentos");
  const refVol = min ? (int / min) * 40 : null, refPct = int ? (100 * suma("t3_aciertos")) / int : null;
  const clase = (j) => {
    if ((j.t3_intentos || 0) < MIN_T3 || refVol == null) return null;
    const mucho = t3x40(j) >= refVol, mete = (100 * (j.t3_aciertos || 0)) / j.t3_intentos >= refPct;
    return CLASES_T3[mucho ? (mete ? 0 : 1) : mete ? 2 : 3];
  };
  return { refVol, refPct, filas: jugadores.map((j) => ({ ...j, t3_40: t3x40(j), t3_acierto: j.t3_intentos ? (100 * (j.t3_aciertos || 0)) / j.t3_intentos : null, clase_t3: clase(j) })) };
}
