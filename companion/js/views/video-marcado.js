// Qué se pregunta al marcar una jugada y quién jugó el partido. Puro: sin DOM ni acceso a datos.
import { asignadoEn } from "../dorsales.js";

export const RESULTADOS = [["1", "Positivas"], ["-1", "Negativas"], ["0", "Sin valorar"]];
export const claveResultado = (m) => (m?.resultado === 1 ? "1" : m?.resultado === -1 ? "-1" : "0");

/** Ventanas que salen tras guardar la jugada, en orden. */
export function pasosTrasMarcar(boton, { jugadorFijado, hayPlantilla }) {
  if (!boton) return [];
  const pasos = [];
  if (boton.pide_resultado) pasos.push("resultado");
  if (boton.pide_jugador && !jugadorFijado && hayPlantilla) pasos.push("jugador");
  return pasos;
}

const jugoAlgo = (minutos) => { const [m, s] = String(minutos || "0:0").split(":").map(Number); return (m || 0) * 60 + (s || 0) > 0; };

/** Un bloque por equipo con quien tuvo minutos en el acta. Primero el estudiado (si solo lo es uno); si no, el local. */
export function plantillaDelPartido(P, partido, estudiados) {
  const filas = (P?.partidosJugador || []).filter((f) => String(f.partido_id) === String(partido.partido_id) && jugoAlgo(f.minutos));
  const equipos = [partido.equipo_local, partido.equipo_visitante];
  const bloque = (equipo) => {
    const c = P.clasificacion?.find((x) => x.equipo === equipo);
    const jugadores = filas.filter((f) => f.equipo === equipo).map((f) => {
      const j = P.jugadores?.find((x) => x.jugador === f.jugador && x.equipo === equipo);
      return { clave: `${equipo}\x01${f.jugador}`, jugador: f.jugador, apellidos: j?.apellidos, dorsal: String(f.dorsal ?? ""), jugador_id: j?.jugador_id };
    });
    // un número puesto en el vídeo significa que se le ha visto jugar, lo diga o no el acta
    for (const j of P.jugadores || []) {
      const dorsal = j.equipo === equipo ? asignadoEn(P, partido.partido_id, j.jugador_id) : undefined;
      if (dorsal != null && !jugadores.some((x) => x.jugador === j.jugador)) jugadores.push({ clave: `${equipo}\x01${j.jugador}`, jugador: j.jugador, apellidos: j.apellidos, dorsal, jugador_id: j.jugador_id });
    }
    jugadores.sort((a, b) => (parseInt(a.dorsal, 10) || 999) - (parseInt(b.dorsal, 10) || 999) || a.jugador.localeCompare(b.jugador, "es"));
    return { equipo, equipo_id: c?.equipo_id, logo: c?.logo || null, local: equipo === partido.equipo_local, jugadores };
  };
  const bloques = equipos.map(bloque).filter((b) => b.jugadores.length);
  const solo = estudiados?.length === 1 ? estudiados[0] : null;
  return solo ? bloques.sort((a, b) => (b.equipo === solo) - (a.equipo === solo)) : bloques;
}
