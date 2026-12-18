// Métricas de equipo y de partido calculadas en el front a partir de las filas del acta (partidosJugador): así valen en el Mac,
// en el acceso remoto y en el Companion (también con paquetes exportados antes). Mismas fórmulas que payload.rs.
import { f1, f2, fpct, fsigno } from "./util.js";

const FTL = 0.44;
/** Con menos minutos que estos el uso de un partido es ruido (8:31 daba 61,8 %). */
const MIN_USO_PARTIDO = 10;
const div = (a, b) => (b > 0 ? a / b : null);
const pct = (a, b) => (b > 0 ? (100 * a) / b : null);
const CAMPOS = ["puntos", "t2_aciertos", "t2_intentos", "t3_aciertos", "t3_intentos", "tc_aciertos", "tc_intentos", "tl_aciertos", "tl_intentos",
  "reb_of", "reb_def", "reb_tot", "asistencias", "recuperaciones", "perdidas", "tapones_favor", "tapones_contra", "mates", "faltas_cometidas", "faltas_recibidas", "valoracion"];
const minDe = (t) => { const [m, s] = String(t || "").split(":"); return (parseInt(m, 10) || 0) + (parseInt(s, 10) || 0) / 60; };
const cero = () => Object.fromEntries([...CAMPOS, "min"].map((k) => [k, 0]));
const sumar = (a, b) => { for (const k in a) a[k] += b[k] || 0; };
const usadas = (x) => x.tc_intentos + FTL * x.tl_intentos + x.perdidas;
const posesiones = (x) => usadas(x) - x.reb_of;
const tsDe = (x) => pct(x.puntos, 2 * (x.tc_intentos + FTL * x.tl_intentos));

// Catálogo: [clave, etiqueta, formato, mejor (1 = más es mejor, -1 = menos es mejor, 0 = ni uno ni otro), ayuda]
const M = (key, label, fmt, mejor, ayuda) => ({ key, label, fmt, mejor, ayuda });
const pp = (key, label, mejor, ayuda) => M(key, label, f1, mejor, `${ayuda} (media por partido)`);
export const GRUPOS_METRICAS = [
  ["general", "General", [M("pct_v", "% Victorias", fpct, 1, "Porcentaje de partidos ganados"), pp("pts", "Puntos", 1, "Puntos anotados"), pp("pts_riv", "Puntos encajados", -1, "Puntos recibidos"), M("dif", "Diferencia/PJ", fsigno, 1, "Puntos a favor menos en contra, por partido"), pp("val", "Valoración", 1, "Valoración FEB del equipo")]],
  ["ataque", "Ataque y defensa", [pp("pos", "Pos/PJ", 0, "Posesiones propias: tiros de campo + 0,44 × tiros libres + pérdidas − rebotes ofensivos"), M("oer", "Ataque", f1, 1, "Puntos anotados por cada 100 posesiones propias"), M("der", "Defensa", f1, -1, "Puntos recibidos por cada 100 posesiones del rival. Más bajo = mejor"), M("neto", "Neto", fsigno, 1, "Ataque menos Defensa, en puntos por 100 posesiones")]],
  ["tiro", "Tiro", [pp("t2a", "T2 anotados", 1, "Tiros de 2 anotados"), pp("t2i", "T2 intentados", 0, "Tiros de 2 intentados"), M("t2p", "T2%", fpct, 1, "Acierto en tiros de 2"),
    pp("t3a", "T3 anotados", 1, "Triples anotados"), pp("t3i", "T3 intentados", 0, "Triples intentados"), M("t3p", "T3%", fpct, 1, "Acierto en triples"),
    pp("tla", "TL anotados", 1, "Tiros libres anotados"), pp("tli", "TL intentados", 1, "Tiros libres intentados"), M("tlp", "TL%", fpct, 1, "Acierto en tiros libres"),
    M("tcp", "TC%", fpct, 1, "Acierto en tiros de campo"), M("efg", "eFG%", fpct, 1, "Acierto efectivo: (canastas + 0,5 × triples) / tiros de campo"), M("ts", "TS%", fpct, 1, "True shooting: puntos / (2 × (tiros de campo + 0,44 × tiros libres))"),
    M("ppt2", "PPT2", f2, 1, "Puntos por tiro de 2"), M("ppt3", "PPT3", f2, 1, "Puntos por triple"), M("pct_t3", "% T3", fpct, 0, "Porcentaje de los tiros de campo que son triples")]],
  ["rebote", "Rebote", [pp("reb", "Rebotes", 1, "Rebotes totales"), pp("reb_of", "Reb. ofensivos", 1, "Rebotes en ataque"), pp("reb_def", "Reb. defensivos", 1, "Rebotes en defensa"), M("orb_pct", "% Reb. of.", fpct, 1, "Rebotes ofensivos capturados de los disponibles"), M("drb_pct", "% Reb. def.", fpct, 1, "Rebotes defensivos capturados de los disponibles"), pp("reb_riv", "Rebotes del rival", -1, "Rebotes que captura el rival")]],
  ["balon", "Balón y defensa", [pp("ast", "Asistencias", 1, "Pases que acaban en canasta"), pp("per", "Pérdidas", -1, "Balones perdidos"), pp("rec", "Recuperaciones", 1, "Balones robados"), M("ast_per", "Ast/Pérdida", f2, 1, "Asistencias por cada pérdida"), M("per_pct", "% Pérdidas", fpct, -1, "Porcentaje de posesiones usadas que acaban en pérdida"),
    pp("tap", "Tapones", 1, "Tapones puestos"), pp("fal", "Faltas cometidas", -1, "Faltas personales cometidas"), pp("fal_r", "Faltas recibidas", 1, "Faltas recibidas")]],
  ["rival", "Lo que concede", [M("riv_t2p", "T2% rival", fpct, -1, "Acierto del rival en tiros de 2"), M("riv_t3p", "T3% rival", fpct, -1, "Acierto del rival en triples"), M("riv_ts", "TS% rival", fpct, -1, "True shooting del rival"), pp("riv_ast", "Asistencias rival", -1, "Asistencias del rival"), pp("riv_per", "Pérdidas rival", 1, "Pérdidas que provoca la defensa"), pp("riv_reb_of", "Reb. of. rival", -1, "Rebotes ofensivos que concede")]],
];
export const METRICAS = GRUPOS_METRICAS.flatMap(([, , m]) => m);
export const metrica = (k) => METRICAS.find((m) => m.key === k);

const cache = new WeakMap();
/** Sumas por partido y equipo: Map(partido_id → Map(equipo → sumas)). */
function porPartido(D) {
  let c = cache.get(D); if (c) return c;
  const pj = new Map();
  for (const r of D.partidosJugador) {
    let p = pj.get(r.partido_id); if (!p) pj.set(r.partido_id, (p = new Map()));
    let e = p.get(r.equipo); if (!e) p.set(r.equipo, (e = cero()));
    for (const k of CAMPOS) e[k] += r[k] || 0;
    e.min += minDe(r.minutos);
  }
  cache.set(D, (c = { pj, equipos: null }));
  return c;
}
/** Métricas de temporada de cada equipo: Map(equipo → {pj, …claves del catálogo}). Solo cuentan partidos con el acta del equipo. */
export function metricasEquipos(D) {
  const c = porPartido(D); if (c.equipos) return c.equipos;
  const ag = new Map();
  for (const p of D.partidos) {
    const m = c.pj.get(p.partido_id); if (!m) continue;
    for (const [eq, riv, a, b] of [[p.equipo_local, p.equipo_visitante, p.pts_local, p.pts_visitante], [p.equipo_visitante, p.equipo_local, p.pts_visitante, p.pts_local]]) {
      const x = m.get(eq); if (!x) continue;
      let g = ag.get(eq); if (!g) ag.set(eq, (g = { pj: 0, pg: 0, pf: 0, pc: 0, s: cero(), n: 0, mio: cero(), riv: cero(), pcN: 0, pfN: 0 }));
      g.pj++; g.pg += a > b ? 1 : 0; g.pf += a; g.pc += b; sumar(g.s, x);
      const y = m.get(riv); // las métricas frente al rival necesitan las dos actas del mismo partido
      if (y) { g.n++; sumar(g.mio, x); sumar(g.riv, y); g.pfN += a; g.pcN += b; }
    }
  }
  const out = new Map();
  for (const [eq, g] of ag) {
    const s = g.s, n = g.pj, a = g.mio, r = g.riv, k = g.n, med = (v) => v / n, medR = (v) => div(v, k);
    const x100 = (v) => (v == null ? null : 100 * v), oer = k ? x100(div(g.pfN, posesiones(a))) : null, der = k ? x100(div(g.pcN, posesiones(r))) : null;
    out.set(eq, { pj: n, pct_v: pct(g.pg, n), pts: g.pf / n, pts_riv: g.pc / n, dif: (g.pf - g.pc) / n, val: med(s.valoracion),
      pos: med(posesiones(s)), oer, der, neto: oer != null && der != null ? oer - der : null,
      t2a: med(s.t2_aciertos), t2i: med(s.t2_intentos), t2p: pct(s.t2_aciertos, s.t2_intentos), t3a: med(s.t3_aciertos), t3i: med(s.t3_intentos), t3p: pct(s.t3_aciertos, s.t3_intentos),
      tla: med(s.tl_aciertos), tli: med(s.tl_intentos), tlp: pct(s.tl_aciertos, s.tl_intentos), tcp: pct(s.tc_aciertos, s.tc_intentos),
      efg: pct(s.tc_aciertos + 0.5 * s.t3_aciertos, s.tc_intentos), ts: pct(2 * s.t2_aciertos + 3 * s.t3_aciertos + s.tl_aciertos, 2 * (s.tc_intentos + FTL * s.tl_intentos)),
      ppt2: div(2 * s.t2_aciertos, s.t2_intentos), ppt3: div(3 * s.t3_aciertos, s.t3_intentos), pct_t3: pct(s.t3_intentos, s.tc_intentos),
      reb: med(s.reb_tot), reb_of: med(s.reb_of), reb_def: med(s.reb_def), orb_pct: pct(a.reb_of, a.reb_of + r.reb_def), drb_pct: pct(a.reb_def, a.reb_def + r.reb_of), reb_riv: medR(r.reb_tot),
      ast: med(s.asistencias), per: med(s.perdidas), rec: med(s.recuperaciones), ast_per: div(s.asistencias, s.perdidas), per_pct: pct(s.perdidas, usadas(s)), tap: med(s.tapones_favor), fal: med(s.faltas_cometidas), fal_r: med(s.faltas_recibidas),
      riv_t2p: pct(r.t2_aciertos, r.t2_intentos), riv_t3p: pct(r.t3_aciertos, r.t3_intentos), riv_ts: pct(g.pcN, 2 * (r.tc_intentos + FTL * r.tl_intentos)), riv_ast: medR(r.asistencias), riv_per: medR(r.perdidas), riv_reb_of: medR(r.reb_of) });
  }
  c.equipos = out;
  return out;
}
/** Puesto de un equipo en una métrica entre todos los equipos del ámbito: {puesto, de}. Empates comparten puesto. */
export function puestoLiga(todas, equipo, m) {
  const v = todas.get(equipo)?.[m.key]; if (v == null) return null;
  const vals = [...todas.values()].map((x) => x[m.key]).filter((x) => x != null);
  const dir = m.mejor === -1 ? -1 : 1, r = (x) => Math.round(x * 1e6);
  return { puesto: 1 + vals.filter((x) => (r(x) - r(v)) * dir > 0).length, de: vals.length };
}
/** TS% y uso de un jugador en un partido concreto (fila del acta). */
export function avanzadasFila(D, f) {
  const t = porPartido(D).pj.get(f.partido_id)?.get(f.equipo), min = minDe(f.minutos);
  const pu = (f.tc_intentos || 0) + FTL * (f.tl_intentos || 0) + (f.perdidas || 0);
  return { ts_partido: tsDe({ puntos: f.puntos || 0, tc_intentos: f.tc_intentos || 0, tl_intentos: f.tl_intentos || 0 }),
    uso_partido: t && min >= MIN_USO_PARTIDO ? pct(pu * (t.min / 5), min * usadas(t)) : null };
}
