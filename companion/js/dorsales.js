// Con qué números ha jugado alguien: el asignado al partido en el vídeo y, si no, el del acta. Puro.
/** Número puesto en el vídeo para un jugador en un partido, o undefined. */
export const asignadoEn = (P, partido_id, jugador_id) => P?.dorsalesPartido?.find((a) => String(a.partido_id) === String(partido_id) && String(a.jugador_id) === String(jugador_id))?.dorsal;

const jugo = (minutos) => String(minutos || "").split(":").some((n) => Number(n) > 0);

export function dorsalesUsados(filas, asignados = []) {
  const usados = new Map(), contados = new Set();
  const sumar = (numero, deVideo) => {
    const dorsal = String(numero ?? "").trim();
    if (!dorsal) return;
    const u = usados.get(dorsal) || { dorsal, partidos: 0, video: 0 };
    u.partidos++;
    if (deVideo) u.video++;
    usados.set(dorsal, u);
  };
  for (const f of filas) if (jugo(f.minutos)) { contados.add(String(f.partido_id)); sumar(f.dorsal_partido ?? f.dorsal_feb ?? f.dorsal, f.dorsal_partido != null); }
  for (const a of asignados) if (!contados.has(String(a.partido_id))) sumar(a.dorsal, true);
  return [...usados.values()].sort((a, b) => b.partidos - a.partidos || Number(a.dorsal) - Number(b.dorsal));
}
