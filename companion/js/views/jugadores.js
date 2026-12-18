// Vista "Jugadores": Estadísticas · Índice de Versatilidad · Qué significa, más el detalle por jugador/partido.
import { dorsalesUsados } from "../dorsales.js";
import { POSICIONES, posicionesDeVideo, clasificarTriples, CLASES_T3, MIN_T3 } from "../posiciones.js";
import { mosaicoPosiciones } from "./posiciones-mosaico.js";
import { h, f0, f1, f2, fpct, tabla, vacioMsg, icono, dialogo, kpi, fechaCorta, tabsBar, conAyuda } from "../util.js";
import { S, ir, leerHash, jugadorKey, equipoEnFoco, nombreDeKey, equipoDeKey, partidosDeEquipo } from "../state.js";
import { AYUDA } from "../ayuda.js";
import { invoke, MODO } from "../api.js";
import { mapaCancha } from "./tiros.js";
import { scatter } from "../charts/scatter.js";
import { radar } from "../charts/radar.js";
import { botonCSV, nombreArchivo } from "../export.js";
import { avanzadasFila } from "../metricas.js";
import { tsPct } from "../escalas.js";
import { partirNombre } from "../jugada-modelo.js";
import { olvidarPayloads, CTX_VACIO, tituloAuto } from "./vinculo.js";
import { panelRelacionado } from "./relacionado.js";
import { conImagenes, nombreJugador, nombreEquipo, foto, refJugador, botonImagen } from "../imagenes.js";

const J = { orden: { col: "puntos", dir: -1 }, ordenIdx: { col: "indice_final", dir: -1 }, ordenPJ: { col: "fecha", dir: 1 }, ordenProm: { col: "puntos_prom", dir: -1 }, ordenBox: { col: "puntos", dir: -1 }, ordenTiro: { col: "ppt", dir: -1 }, ordenUso: { col: "uso_pct", dir: -1 }, ordenT3: { col: "t3_40", dir: -1 }, zoomT3: { d: null, foco: null }, radarA: "", radarB: "", q: "", tab: "temporada", zoom: { d: null, foco: null } };
const T = (key, label, extra = {}) => ({ key, label, title: AYUDA[key], ...extra });
const idx100 = (r) => (r.muestra_insuficiente || r.indice_final == null ? null : r.indice_final * 100);
const celdaIdx = (r) => (idx100(r) == null ? h("span", { class: "pill", title: "Menos de 30 tiros de campo: fuera del ranking", text: "—" })
  : h("span", { class: "idx" }, h("b", { text: f1(idx100(r)) }), h("span", { class: "barra" }, h("i", { style: { width: idx100(r) + "%" } }))));
const perfil = (r) => (r.perfil ? h("span", { class: "pill", text: r.perfil }) : "—");

const ts100 = (r) => tsPct(r.ts_pct);
const porPJ = (k) => (r) => (r.partidos ? (r[k] ?? 0) / r.partidos : null);
const BASE = [
  T("jugador", "Jugador", { render: nombreJugador }), T("equipo", "Equipo", { render: (r) => nombreEquipo(r.equipo, r) }), T("dorsal", "#", { sec: true, num: true, val: (r) => parseInt(r.dorsal, 10) || 0, fmt: null, render: (r) => r.dorsal ?? "—" }),
  T("partidos", "PJ", { num: true }),
];
const COLS_PCT = [
  T("tc_pct", "TC%", { num: true, fmt: fpct }), T("t2_pct", "T2%", { sec: true, num: true, fmt: fpct }), T("t3_pct", "T3%", { num: true, fmt: fpct }), T("tl_pct", "TL%", { num: true, fmt: fpct }),
  T("ts_pct", "TS%", { num: true, val: ts100, fmt: fpct }), T("uso_pct", "Uso", { num: true, fmt: fpct }),
  T("indice_final", "Índice", { num: true, val: idx100, render: celdaIdx, title: AYUDA.indice_final }), T("perfil", "Perfil", { render: perfil }),
];
const COLS_TEMP = [...BASE,
  T("minutos_total", "Min", { num: true, fmt: f0 }), T("puntos", "Pts", { num: true, fmt: f0 }), T("reb_tot", "Reb", { num: true }), T("reb_of", "RO", { sec: true, num: true }), T("reb_def", "RD", { sec: true, num: true }),
  T("asistencias", "Ast", { num: true }), T("recuperaciones", "Rec", { num: true }), T("perdidas", "Per", { num: true }), T("valoracion", "Val", { num: true }), ...COLS_PCT,
];
const media = (key, label, de) => ({ key, label, title: `${AYUDA[de] || label} (media por partido)`, num: true, val: porPJ(de), fmt: f1 });
const COLS_PROM = [...BASE,
  media("min_prom", "Min/PJ", "minutos_total"), media("puntos_prom", "Pts/PJ", "puntos"), media("reb_tot_prom", "Reb/PJ", "reb_tot"), media("reb_of_prom", "RO/PJ", "reb_of"), media("reb_def_prom", "RD/PJ", "reb_def"),
  media("asistencias_prom", "Ast/PJ", "asistencias"), media("recuperaciones_prom", "Rec/PJ", "recuperaciones"), media("perdidas_prom", "Per/PJ", "perdidas"), media("valoracion_prom", "Val/PJ", "valoracion"), ...COLS_PCT,
];
const COLS_IDX = [
  T("jugador", "Jugador", { render: nombreJugador }), T("equipo", "Equipo", { render: (r) => nombreEquipo(r.equipo, r) }), T("dorsal", "#", { sec: true, num: true, val: (r) => parseInt(r.dorsal, 10) || 0, render: (r) => r.dorsal ?? "—" }), T("partidos", "PJ", { num: true }),
  T("tiros_campo", "TC (temporada)", { num: true }), T("produccion_40", "Producción/40", { num: true, fmt: f1 }), T("zone_entropy", "Entropía zonal", { num: true, fmt: f2 }),
  T("versatilidad_espacial", "Versatilidad espacial", { num: true, fmt: f2 }), T("indice_final", "Índice de Versatilidad", { num: true, val: idx100, render: celdaIdx }), T("perfil", "Perfil", { render: perfil }),
];
const ROL_COLOR = { "Referente": "var(--ok)", "Punto débil": "var(--mal)", "Infrautilizado": "var(--azul)" };
const celdaRol = (r) => (r.rol ? h("span", { class: "pill", style: { color: ROL_COLOR[r.rol], borderColor: ROL_COLOR[r.rol] }, text: r.rol }) : "—");
const IDENT = [T("jugador", "Jugador", { render: nombreJugador }), T("equipo", "Equipo", { render: (r) => nombreEquipo(r.equipo, r) }), T("partidos", "PJ", { num: true })];
const COLS_TIRO = [...IDENT, T("tiros_campo", "TC", { num: true, title: AYUDA.tiros_campo }), T("t2_intentos", "T2I", { num: true }), T("t3_intentos", "T3I", { num: true }), T("tl_intentos", "TLI", { num: true }),
  T("tc_pct", "TC%", { num: true, fmt: fpct }), T("t2_pct", "T2%", { num: true, fmt: fpct }), T("t3_pct", "T3%", { num: true, fmt: fpct }), T("tl_pct", "TL%", { num: true, fmt: fpct }),
  T("ts_pct", "TS%", { num: true, val: ts100, fmt: fpct }), T("ppt2", "PPT2", { num: true, fmt: f2 }), T("ppt3", "PPT3", { num: true, fmt: f2 }), T("ppt", "PPT", { num: true, fmt: f2 }), T("ppm", "Pts/min", { num: true, fmt: f2 })];
const COLS_USO = [...IDENT, T("minutos_total", "Min", { num: true, fmt: f0 }), T("pos_usadas", "Pos", { num: true, fmt: f0 }), T("uso_pct", "Uso", { num: true, fmt: fpct }), T("pp_pos", "Pts/pos", { num: true, fmt: f2 }),
  T("abs_t2", "% T2 eq.", { num: true, fmt: fpct }), T("abs_t3", "% T3 eq.", { num: true, fmt: fpct }), T("abs_tc", "% TC eq.", { num: true, fmt: fpct }), T("rol", "Rol", { render: celdaRol })];
const fr = (a, i) => `${a}/${i}`;
const COLS_BOX = [
  T("jugador", "Jugador", { render: nombreJugador }), T("equipo", "Equipo", { render: (r) => nombreEquipo(r.equipo, r) }), T("minutos", "Min", { num: true }), T("puntos", "Pts", { num: true }), T("reb_tot", "Reb", { num: true }),
  T("asistencias", "Ast", { num: true }), T("recuperaciones", "Rec", { num: true }), T("perdidas", "Per", { num: true }), T("valoracion", "Val", { num: true }), T("mas_menos", "+/-", { num: true }),
  T("t2", "T2", { par: ["t2_aciertos", "t2_intentos"], num: true, val: (r) => r.t2_aciertos, render: (r) => fr(r.t2_aciertos, r.t2_intentos) }), T("t3", "T3", { par: ["t3_aciertos", "t3_intentos"], num: true, val: (r) => r.t3_aciertos, render: (r) => fr(r.t3_aciertos, r.t3_intentos) }),
  T("tl", "TL", { par: ["tl_aciertos", "tl_intentos"], num: true, val: (r) => r.tl_aciertos, render: (r) => fr(r.tl_aciertos, r.tl_intentos) }),
  { key: "ts_partido", label: "TS%", num: true, fmt: fpct, title: AYUDA.ts_pct }, { key: "uso_partido", label: "Uso", num: true, fmt: fpct, title: AYUDA.uso_pct },
];
const conAvanzadas = (r) => ({ ...r, ...avanzadasFila(S.data, r) });

/** Columnas de las pestañas de jugadores, reutilizadas por Scouting (mismas filas: jugador de temporada con sus métricas). */
export const COLS_JUGADOR = { temporada: COLS_TEMP, promedios: COLS_PROM, tiro: COLS_TIRO, uso: COLS_USO, indice: COLS_IDX };

export function vistaJugadores(root, f) {
  const foco = equipoEnFoco(f), rerender = () => vistaJugadores(root, f);
  const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  root.replaceChildren(h("div", { class: "titulo" }, h("h1", { text: "Jugadores" }), h("p", { text: foco || "Todos los equipos del grupo" })));
  root.append(h("div", { class: "card" }, tabsBar([["temporada", "Totales"], ["promedios", "Por partido"], ["tiro", "Tiro"], ["uso", "Posesión y reparto"], ["dispersion", "Uso vs eficiencia"], ["triples", "Triples"], ["posiciones", "Posiciones"], ["radar", "Radar"], ["indice", "Índice de Versatilidad"], ["info", "Qué significa"]], J.tab, (v) => { J.tab = v; rerender(); }),
    J.tab === "info" ? explicacion() : J.tab === "indice" ? panelIndice(f, foco, rerender) : J.tab === "tiro" ? panelTabla("tiro", COLS_TIRO, "ordenTiro", "Tiro y eficiencia", "puntos por tiro y porcentajes", f, foco, rerender, norm)
      : J.tab === "promedios" && !f.ju && !f.pa ? panelTabla("promedios", COLS_PROM, "ordenProm", "Medias por partido", "totales divididos entre los partidos jugados", f, foco, rerender, norm)
      : J.tab === "uso" ? panelTabla("uso", COLS_USO, "ordenUso", "Posesión y reparto de tiros", "uso de posesión, eficiencia y peso en los tiros del equipo", f, foco, rerender, norm)
      : J.tab === "dispersion" ? panelDispersion(f, foco, rerender) : J.tab === "triples" ? panelTriples(f, foco, rerender, norm) : J.tab === "posiciones" ? panelPosiciones(foco, rerender) : J.tab === "radar" ? panelRadar(f, foco, rerender) : panelStats(f, foco, rerender, norm)));
  if (J.reabrir) {
    const j = S.data.jugadores.find((x) => x.jugador_id === J.reabrir); J.reabrir = null;
    if (j) fichaJugador(j, rerender, "config");
  }
}

function buscador(rerender, norm) {
  return h("div", { class: "buscar" }, icono("buscar"), h("input", { type: "search", placeholder: "Buscar jugador…", value: J.q, "aria-label": "Buscar jugador",
    oninput: (e) => { J.q = e.target.value; const pos = e.target.selectionStart; rerender(); const i = document.querySelector(".buscar input"); i.focus(); i.setSelectionRange(pos, pos); } }));
}
function pool(foco, norm) {
  let filas = S.data.jugadores.filter((j) => !foco || j.equipo === foco);
  const q = norm(J.q.trim());
  return q ? filas.filter((j) => norm(j.jugador).includes(q)) : filas;
}
const selClase = (f) => (r) => (jugadorKey(r.jugador, r.equipo) === f.ju ? "sel" : "");
const nota = (n) => (n ? h("p", { class: "nota-kpi", text: `${n} jugador(es) con menos de 30 tiros de campo en la temporada quedan fuera del ranking (muestra insuficiente): su índice se muestra como «—».` }) : null);

function panelIndice(f, foco, rerender) {
  const filas = pool(foco, (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase());
  const cols = foco ? COLS_IDX.filter((c) => c.key !== "equipo") : COLS_IDX;
  return h("div", null, h("h2", { text: "Índice de Versatilidad" }, h("span", { class: "sub", text: "producción, eficiencia y versatilidad espacial" }),
    h("div", { class: "acciones" }, botonCSV({ cols, filas, orden: J.ordenIdx, nombre: nombreArchivo("indice_versatilidad", foco, S.data.temporada) }))),
    tabla({ cols: foco ? COLS_IDX.filter((c) => c.key !== "equipo") : COLS_IDX, filas, orden: J.ordenIdx, onOrden: (o) => { J.ordenIdx = o; rerender(); }, onFila: (r) => ir({ f: { ju: jugadorKey(r.jugador, r.equipo) } }), claseFila: selClase(f) }),
    nota(filas.filter((x) => x.muestra_insuficiente).length));
}

function panelTabla(id, colsTodas, claveOrden, titulo, sub, f, foco, rerender, norm) {
  const filas = pool(foco, norm), cols = foco ? colsTodas.filter((c) => c.key !== "equipo") : colsTodas;
  return h("div", null, h("h2", null, titulo, h("span", { class: "sub", text: sub }), h("span", { style: { flex: 1 } }), buscador(rerender, norm),
    botonCSV({ cols, filas, orden: J[claveOrden], nombre: nombreArchivo(id + "_jugadores", foco, S.data.temporada) })),
    tabla({ cols, filas, orden: J[claveOrden], onOrden: (o) => { J[claveOrden] = o; rerender(); }, onFila: (r) => ir({ f: { ju: jugadorKey(r.jugador, r.equipo) } }), claseFila: selClase(f), vacioTxt: "Ningún jugador coincide" }),
    id === "uso" ? h("p", { class: "nota-kpi", text: "El rol (Referente / Punto débil / Infrautilizado) solo se asigna con 30 o más tiros de campo en la temporada." }) : null);
}

function panelDispersion(f, foco, rerender) {
  const D = S.data, MIN_TC = 30;
  const todos = D.jugadores.filter((j) => (!foco || j.equipo === foco) && j.uso_pct != null && j.pp_pos != null && (j.tc_intentos || 0) >= MIN_TC);
  if (!todos.length) return vacioMsg("Aún no hay jugadores con muestra suficiente", "Hacen falta al menos 30 tiros de campo por jugador.");
  const pos = D.jugadores.reduce((a, j) => a + (j.pos_usadas || 0), 0), pts = D.jugadores.reduce((a, j) => a + (j.puntos || 0), 0), liga = pos ? pts / pos : null;
  const mins = todos.map((j) => j.minutos_total || 0), minMin = Math.min(...mins), maxMin = Math.max(...mins);
  const [rMin, rMax] = !conImagenes ? [3, 14] : todos.length > 60 ? [7, 15] : [10, 20]; // con muchas caras, más pequeñas para que no se tapen
  const radio = (m) => rMin + (rMax - rMin) * (maxMin === minMin ? 0.5 : (m - minMin) / (maxMin - minMin)); // del que menos al que más minutos juega
  const puntos = todos.map((j) => {
    const key = jugadorKey(j.jugador, j.equipo), sel = key === f.ju;
    return {
      x: j.uso_pct, y: j.pp_pos, r: radio(j.minutos_total || 0), color: ROL_COLOR[j.rol] || "var(--suave)", imagen: conImagenes ? refJugador(j.jugador, j.equipo, j.jugador_id) : null, sel,
      titulo: foco ? j.jugador : `${j.jugador} (${j.equipo})`, corto: j.jugador, etiqueta: sel || (foco && todos.length <= 16) ? j.jugador : null,
      filas: [["Equipo", j.equipo], ["Uso", fpct(j.uso_pct)], ["Pts/posesión", f2(j.pp_pos)], ["Minutos", f0(j.minutos_total)], ["Rol", j.rol || "—"]],
      onclick: () => fichaJugador(j, rerender), directo: true,
    };
  });
  if (J.zoom.foco !== foco) J.zoom = { d: null, foco }; // otro equipo, otro encuadre
  return h("div", null, h("h2", { text: "Uso vs eficiencia" }, h("span", { class: "sub", text: foco ? `${foco}; las líneas de referencia son las del grupo entero` : "todos los jugadores del grupo; pulsa uno para ver su ficha" })),
    scatter({ vista: J.zoom, puntos, ejeX: "Uso de posesión (%)", ejeY: "Puntos por posesión usada", refX: USO_REF, refY: liga,
      cuadrantes: [{ x: "der", y: "arr", texto: "Referente" }, { x: "der", y: "aba", texto: "Punto débil" }, { x: "izq", y: "arr", texto: "Infrautilizado" }, { x: "izq", y: "aba", texto: "Secundario" }] }),
    h("div", { class: "leyenda-rol" }, ...(conImagenes ? [] : [...Object.entries(ROL_COLOR), ["Secundario", "var(--suave)"]].map(([k, c]) => h("span", null, h("i", { style: { background: c } }), k))),
      h("span", { text: `Tamaño ${conImagenes ? "de la cara" : "del punto"} = minutos jugados (de ${f0(minMin)} a ${f0(maxMin)})` })),
    h("p", { class: "nota-kpi", text: `Línea vertical: 20 % de uso (lo normal con 5 jugadores en pista). Línea horizontal: ${f2(liga)} puntos por posesión, la media del grupo. Solo jugadores con 30 o más tiros de campo.` }));
}
const USO_REF = 20;

const EDITABLE = () => MODO === "nativo" || MODO === "remoto";

/** Guarda las posiciones de la ficha y las pone en los datos abiertos, sin recargarlos. */
async function guardarPosiciones(j, principal, secundaria) {
  const otra = secundaria && secundaria !== principal ? secundaria : null;
  try { await invoke("guardar_posiciones_jugador", { jugadorId: j.jugador_id, principal: principal || null, secundaria: otra }); }
  catch (x) { dialogo("No se pudo guardar", h("p", { text: String(x.message || x) })); return false; }
  olvidarPayloads();
  for (const x of (S.completo || S.data).jugadores) if (x.jugador_id === j.jugador_id) Object.assign(x, { posicion: principal || null, posicion2: otra });
  return true;
}

function panelPosiciones(foco, rerender) {
  if (!foco) return vacioMsg("Elige un equipo", "El mapa de posiciones es de un equipo: selecciónalo en el filtro de arriba.");
  return h("div", null, h("h2", { text: "Posiciones" }, h("span", { class: "sub", text: `${foco}; el color es el rol de uso y eficiencia` })),
    mosaicoPosiciones(S.data.jugadores.filter((j) => j.equipo === foco), {
      alPulsar: (j) => fichaJugador(j, rerender),
      alAsignar: EDITABLE() ? async (j, p) => { if (p && await guardarPosiciones(j, p, j.posicion2)) rerender(); } : null,
    }));
}

const COLOR_T3 = Object.fromEntries(CLASES_T3.map((c, i) => [c, ["var(--ok)", "var(--mal)", "light-dark(#c99700, #f0c53a)", "var(--suave)"][i]]));
function panelTriples(f, foco, rerender, norm) {
  const { filas, refVol, refPct } = clasificarTriples(S.data.jugadores); // las referencias son las del grupo entero
  if (refVol == null) return vacioMsg("Aún no hay triples registrados");
  const delEquipo = new Set(pool(foco, norm).map((j) => jugadorKey(j.jugador, j.equipo)));
  const vis = filas.filter((j) => delEquipo.has(jugadorKey(j.jugador, j.equipo)));
  const conClase = vis.filter((j) => j.clase_t3);
  if (J.zoomT3.foco !== foco) J.zoomT3 = { d: null, foco };
  const mins = conClase.map((j) => j.minutos_total || 0), lo = Math.min(...mins), hi = Math.max(...mins);
  const [rMin, rMax] = !conImagenes ? [3, 14] : conClase.length > 60 ? [7, 15] : [10, 20];
  const puntos = conClase.map((j) => {
    const key = jugadorKey(j.jugador, j.equipo), sel = key === f.ju;
    return {
      x: j.t3_40, y: j.t3_acierto, r: rMin + (rMax - rMin) * (hi === lo ? 0.5 : (j.minutos_total - lo) / (hi - lo)), color: COLOR_T3[j.clase_t3], sel,
      imagen: conImagenes ? refJugador(j.jugador, j.equipo, j.jugador_id) : null,
      titulo: foco ? j.jugador : `${j.jugador} (${j.equipo})`, corto: j.jugador, etiqueta: sel || (foco && conClase.length <= 16) ? j.jugador : null,
      filas: [["Equipo", j.equipo], ["Triples", `${j.t3_aciertos}/${j.t3_intentos}`], ["Intentos/40", f1(j.t3_40)], ["Acierto", fpct(j.t3_acierto)], ["Tipo", j.clase_t3]],
      onclick: () => fichaJugador(j, rerender), directo: true,
    };
  });
  const cols = [...IDENT, T("minutos_total", "Min", { num: true, fmt: f0 }), T("t3_aciertos", "T3A", { num: true, title: "Triples anotados" }), T("t3_intentos", "T3I", { num: true, title: "Triples intentados" }),
    T("t3_40", "T3I/40", { num: true, fmt: f1, title: "Triples intentados por cada 40 minutos" }), T("t3_acierto", "T3%", { num: true, fmt: fpct }),
    T("clase_t3", "Tipo", { render: (r) => (r.clase_t3 ? h("span", { class: "pill", style: { borderColor: COLOR_T3[r.clase_t3] }, text: r.clase_t3 }) : "—") })].filter((c) => !foco || c.key !== "equipo");
  return h("div", null,
    h("h2", null, "Triples: volumen y eficiencia", h("span", { class: "sub", text: foco ? `${foco}; las líneas de referencia son las del grupo entero` : "todos los jugadores del grupo" }),
      h("span", { style: { flex: 1 } }), buscador(rerender, norm), botonCSV({ cols, filas: vis, orden: J.ordenT3, nombre: nombreArchivo("triples", foco, S.data.temporada) })),
    puntos.length ? scatter({ vista: J.zoomT3, puntos, ejeX: "Triples intentados por 40 minutos", ejeY: "Acierto en triples (%)", refX: refVol, refY: refPct,
      cuadrantes: [{ x: "der", y: "arr", texto: CLASES_T3[0] }, { x: "der", y: "aba", texto: CLASES_T3[1] }, { x: "izq", y: "arr", texto: CLASES_T3[2] }, { x: "izq", y: "aba", texto: CLASES_T3[3] }] })
      : vacioMsg("Aún no hay jugadores con muestra suficiente", `Hacen falta al menos ${MIN_T3} triples intentados.`),
    h("p", { class: "nota-kpi", text: `Líneas: medias del grupo, ${f1(refVol)} triples intentados por 40 minutos y ${fpct(refPct)} de acierto. Con menos de ${MIN_T3} intentos no se clasifica.` }),
    tabla({ cols, filas: vis, orden: J.ordenT3, onOrden: (o) => { J.ordenT3 = o; rerender(); }, onFila: (r) => ir({ f: { ju: jugadorKey(r.jugador, r.equipo) } }), claseFila: selClase(f), vacioTxt: "Ningún jugador coincide" }));
}

function camposPosiciones(j, alCambiar) {
  const editable = EDITABLE() && j.jugador_id;
  const otras = posicionesDeVideo((S.data.posicionesPartido || []).filter((a) => String(a.jugador_id) === String(j.jugador_id) && S.idx.partidos.has(a.partido_id)), j.posicion, j.posicion2);
  const vistas = otras.map((o) => `${POSICIONES[o.posicion]} (${o.partidos} ${o.partidos === 1 ? "partido" : "partidos"})`);
  const caja = h("div", { class: "ficha-pos" });
  const campo = (titulo, valor, poner) => (editable
    ? h("label", null, titulo, h("select", { "aria-label": titulo, onchange: async (ev) => { if (await poner(ev.target.value)) { alCambiar(); pintar(); } } },
        h("option", { value: "", text: "—" }), Object.entries(POSICIONES).map(([k, t]) => h("option", { value: k, selected: valor === k || null, text: t }))))
    : h("div", null, titulo, h("span", { text: POSICIONES[valor] || "—" })));
  const pintar = () => caja.replaceChildren(
    campo("Posición principal", j.posicion, (v) => guardarPosiciones(j, v, j.posicion2)),
    campo("Posición secundaria", j.posicion2, (v) => guardarPosiciones(j, j.posicion, v)),
    // solo informa: lo que hay se puso partido a partido en el vídeo
    h("label", null, "Otras vistas en vídeo", h("select", { "aria-label": "Otras vistas en vídeo" }, (vistas.length ? vistas : ["—"]).map((t) => h("option", { text: t })))));
  pintar();
  return caja;
}

/** Con qué números ha jugado; elegir uno lo deja como dorsal de su ficha. */
function selectorDorsal(j, log, alCambiar) {
  const usados = dorsalesUsados(log, (S.data.dorsalesPartido || []).filter((a) => String(a.jugador_id) === String(j.jugador_id) && S.idx.partidos.has(a.partido_id)));
  const editable = EDITABLE() && j.jugador_id;
  const caja = h("div", { class: "ficha-dorsales" });
  const pintar = () => {
    const feb = String(j.dorsal_feb ?? j.dorsal ?? ""), actual = String(j.dorsal ?? "");
    const todos = [...usados, ...[...new Set([actual, feb])].filter((d) => d && !usados.some((u) => u.dorsal === d)).map((dorsal) => ({ dorsal, partidos: 0, video: 0 }))];
    caja.replaceChildren(h("h3", { text: "Dorsal de la ficha" }),
      h("div", { class: "ficha-chips", role: "radiogroup", "aria-label": "Dorsal de la ficha" }, todos.map((u) => h("label", { class: "ficha-chip" },
        h("input", { type: "radio", name: "ficha-dorsal", value: u.dorsal, checked: u.dorsal === actual || null, disabled: !editable || null,
          onchange: async () => { if (await guardarDorsal(j, u.dorsal)) alCambiar(); pintar(); } }),
        h("b", { text: `#${u.dorsal}` }), h("span", { text: `${u.partidos} ${u.partidos === 1 ? "partido" : "partidos"}` }),
        u.video ? h("small", { text: `${u.video} según tus vídeos` }) : null, u.dorsal === feb ? h("small", { text: "FEB" }) : null))));
  };
  pintar();
  return caja;
}

/** Cambia el dorsal de la ficha sin cerrarla y lo pone en los datos abiertos. */
async function guardarDorsal(j, dorsal) {
  const feb = String(j.dorsal_feb ?? j.dorsal ?? ""), nombre = nombrePropio(j);
  try {
    await invoke("guardar_jugador_propio", { jugadorId: j.jugador_id, nombre: nombre.nombre || null, apellidos: nombre.apellidos || null,
      dorsal: dorsal === feb ? null : dorsal, equipo: j.equipo, temporada: S.data.temporada });
  } catch (x) { dialogo("No se pudo guardar", h("p", { text: String(x.message || x) })); return false; }
  olvidarPayloads();
  const D = S.completo || S.data;
  for (const x of [...D.jugadores, ...D.partidosJugador]) {
    if (x.equipo !== j.equipo || x.jugador !== j.jugador) continue;
    x.dorsal_feb ??= x.dorsal;
    if (x.dorsal_partido == null) x.dorsal = dorsal;
  }
  j.dorsal_feb ??= feb; j.dorsal = dorsal;
  return true;
}

function tirosEnNumeros(j) {
  const fila = (tipo, k) => ({ tipo, a: j[`${k}_aciertos`], i: j[`${k}_intentos`], pct: j[`${k}_pct`], pj: j.partidos ? (j[`${k}_intentos`] || 0) / j.partidos : null });
  return tabla({ cols: [{ key: "tipo", label: "Tiro" }, { key: "a", label: "Anotados", num: true }, { key: "i", label: "Intentados", num: true },
    { key: "pct", label: "Acierto", num: true, fmt: fpct }, { key: "pj", label: "Intentos/PJ", num: true, fmt: f1 }],
  filas: [fila("De 2", "t2"), fila("Triples", "t3"), fila("De campo", "tc"), fila("Libres", "tl")], orden: { col: "tipo", dir: 0 }, onOrden: () => {} });
}

export function fichaJugador(j, alCerrar, inicial = "resumen") {
  let cambiado = false, tab = inicial, d;
  const cambiar = () => { cambiado = true; pintarCabecera(); };
  const tiros = S.data.tiros.filter((t) => t.equipo === j.equipo && t.jugador === j.jugador), key = jugadorKey(j.jugador, j.equipo);
  const log = S.data.partidosJugador.filter((r) => r.equipo === j.equipo && r.jugador === j.jugador).map((r) => ({ ...r, p: S.idx.partidos.get(r.partido_id) })).sort((a, b) => (a.p?.fecha || "").localeCompare(b.p?.fecha || ""));
  const editable = EDITABLE() && j.jugador_id;
  const ref = refJugador(j.jugador, j.equipo, j.jugador_id);
  const cabecera = h("div", { class: "ficha-cab" });
  const pintarCabecera = () => cabecera.replaceChildren(
    conImagenes ? foto(ref, "cara enorme") : "",
    h("b", { class: "ficha-num", text: `#${j.dorsal ?? "?"}` }),
    h("div", { class: "ficha-quien" }, h("span", { text: POSICIONES[j.posicion] || "Sin posición" }), j.perfil ? h("span", { class: "pill", text: j.perfil }) : null));
  pintarCabecera();

  const vistas = {
    resumen: () => h("div", { class: "kpis" }, kpi("Partidos", j.partidos), kpi("Puntos/PJ", f1(j.puntos_prom)), kpi("Rebotes/PJ", f1(j.reb_tot_prom)), kpi("Asistencias/PJ", f1(j.asistencias_prom)), kpi("TC%", fpct(j.tc_pct)),
      kpi("Valoración/PJ", f1(j.valoracion_prom)), kpi("Índice de Versatilidad", idx100(j) == null ? "—" : f1(idx100(j)), { nota: AYUDA.indice_final }), kpi("TS%", fpct(ts100(j)), { nota: AYUDA.ts_pct }), kpi("Uso (USG%)", fpct(j.uso_pct), { nota: AYUDA.uso_pct })),
    tiro: () => h("div", { class: "ficha-tiro" },
      h("div", { class: "grid dos" },
        h("div", null, tiros.length ? mapaCancha({ tiros, modo: "zonas", tamano: "mini" }).el : vacioMsg("Sin tiros registrados")),
        h("div", null, tirosEnNumeros(j), h("button", { type: "button", class: "btn", onclick: () => { d.close(); ir({ view: "tiros", f: { ju: key } }); } }, "Ver su mapa de tiros completo"))),
      h("h3", { text: "Partido a partido" }),
      tabla({ cols: [T("f", "Fecha", { val: (r) => r.p?.fecha || "", render: (r) => fechaCorta(r.p?.fecha) }), T("rival", "Rival", { val: (r) => (r.p ? (r.p.equipo_local === j.equipo ? r.p.equipo_visitante : r.p.equipo_local) : "") }),
        T("minutos", "Min", { num: true }), T("puntos", "Pts", { num: true }), T("reb_tot", "Reb", { num: true }), T("asistencias", "Ast", { num: true }), T("faltas_cometidas", "Fal", { num: true, render: (r) => (r.faltas_cometidas >= 5 ? h("span", { class: "fal-excl", title: "5 faltas: excluido" }, `${r.faltas_cometidas} · excl.`) : String(r.faltas_cometidas ?? "—")) }), T("valoracion", "Val", { num: true })],
      filas: log, orden: { col: "f", dir: 1 }, onOrden: () => {} })),
    config: () => {
      const dorsales = selectorDorsal(j, log, () => { cambiar(); const i = propios?.querySelector("[name=dorsal]"); if (i) i.value = j.dorsal ?? ""; });
      const propios = editable ? formularioPropios(j, d, () => { cambiar(); pintar(); }) : null;
      const ficheroFoto = conImagenes ? botonImagen(ref, "Cambiar foto", pintarCabecera) : null;
      return h("div", { class: "ficha-datos" }, ficheroFoto ? h("div", { class: "nt-acciones" }, ficheroFoto) : null, propios, camposPosiciones(j, cambiar), dorsales);
    },
    contacto: () => panelContacto(j),
    notas: () => panelNotas(j),
  };
  const pestanas = [["resumen", "Resumen"], ["tiro", "Tiro y partidos"], ["config", "Configuración"], ...(editable && MODO === "nativo" ? [["contacto", "Contacto"]] : []), ...(conImagenes ? [["notas", "Notas"]] : [])];
  const zona = h("div", { class: "ficha" });
  const pintar = () => zona.replaceChildren(cabecera,
    tabsBar(pestanas, tab, (v) => { tab = v; pintar(); }), vistas[tab]());
  pintar();
  d = dialogo(j.jugador, zona, `${j.equipo}${j.jugador_feb ? ` · FEB: ${j.jugador_feb}` : ""}`);
  d.addEventListener("close", () => { if (cambiado) alCerrar?.(); }, { once: true });
}


// Ejes del radar: [etiqueta, valor(j), formato, mayor_es_mejor]. Cada eje se normaliza entre el peor (0) y el mejor (1) jugador con muestra suficiente.
const p40 = (k) => (j) => (j.minutos_total > 0 ? (j[k] / j.minutos_total) * 40 : null);
const EJES_JUG = [["Puntos/40", p40("puntos"), f1], ["Rebotes/40", p40("reb_tot"), f1], ["Asist./40", p40("asistencias"), f1], ["Robos/40", p40("recuperaciones"), f1],
  ["TS%", (j) => tsPct(j.ts_pct), fpct], ["Uso", (j) => j.uso_pct, fpct], ["Pts/pos", (j) => j.pp_pos, f2]];
const AYUDA_EJE = {
  "Puntos/40": "Puntos anotados por cada 40 minutos jugados (un partido completo), para no penalizar a quien juega menos.",
  "Rebotes/40": "Rebotes totales (defensivos + ofensivos) por cada 40 minutos jugados.",
  "Asist./40": "Asistencias por cada 40 minutos jugados.",
  "Robos/40": "Recuperaciones (balones robados al rival) por cada 40 minutos jugados.",
  "TS%": AYUDA.ts_pct, "Uso": AYUDA.uso_pct, "Pts/pos": AYUDA.pp_pos,
};
const MIN_MIN_RADAR = 150, COLOR_A = "#d9480f", COLOR_B = "#2f6fed";

function panelRadar(f, foco, rerender) {
  const D = S.data, todos = D.jugadores.filter((j) => j.minutos_total > 0);
  // umbral de minutos: 150, o la mediana si aún se han jugado pocos partidos (así siempre se compara contra la mitad del grupo con más minutos)
  const mins = todos.map((j) => j.minutos_total).sort((a, b) => a - b), umbral = Math.min(MIN_MIN_RADAR, Math.round(mins[Math.floor(mins.length / 2)] || 0));
  const calif = todos.filter((j) => j.minutos_total >= umbral);
  if (calif.length < 2) return vacioMsg("Aún no hay datos suficientes", "El radar necesita al menos dos jugadores con minutos.");
  const key = (j) => jugadorKey(j.jugador, j.equipo), porKey = new Map(todos.map((j) => [key(j), j]));
  const lista = todos.filter((j) => !foco || j.equipo === foco).sort((a, b) => a.jugador.localeCompare(b.jugador, "es"));
  const etq = (j) => (foco ? j.jugador : `${j.jugador} (${j.equipo})`);
  const valido = (k) => k && porKey.has(k) && (!foco || porKey.get(k).equipo === foco);
  const ka = f.ju && porKey.has(f.ju) ? f.ju : valido(J.radarA) ? J.radarA : key(lista.slice().sort((a, b) => b.puntos - a.puntos)[0] || todos[0]);
  const kb = J.radarB && porKey.has(J.radarB) && J.radarB !== ka ? J.radarB : "";
  const A = porKey.get(ka), B = kb ? porKey.get(kb) : null;
  const rango = EJES_JUG.map(([, v]) => { const x = calif.map(v).filter((n) => n != null); return [Math.min(...x), Math.max(...x)]; });
  const media = EJES_JUG.map(([, v]) => { const x = calif.map(v).filter((n) => n != null); return x.reduce((a, n) => a + n, 0) / x.length; });
  const valores = (j) => EJES_JUG.map(([, v], i) => (j ? v(j) : media[i]));
  const va = valores(A), vb = valores(B);
  const norm = (v, i) => { const [lo, hi] = rango[i]; return v == null ? 0 : Math.max(0, Math.min(1, hi === lo ? 0.5 : (v - lo) / (hi - lo))); };
  const ejes = EJES_JUG.map(([l], i) => ({ label: l, a: norm(va[i], i), b: norm(vb[i], i)}));
  const nomA = etq(A), nomB = B ? `${B.jugador} (${B.equipo})` : "Media del grupo";
  const sel = (id, etiqueta, opciones, valor, onCambio) => h("div", { class: "campo" }, h("label", { for: id, text: etiqueta }),
    h("select", { id, onchange: (e) => onCambio(e.target.value) }, opciones.map(([v, t]) => h("option", { value: v, selected: v === valor || null }, t))));
  const filas = EJES_JUG.map(([l], i) => ({ eje: l, a: va[i], b: vb[i] }));
  // en la tabla, el valor más alto de cada fila va en verde (en todos los ejes de jugadores, más alto = más lejos del centro)
  const celda = (lado) => (r) => {
    const fm = EJES_JUG.find(([l]) => l === r.eje)[2], propio = r[lado], otro = r[lado === "a" ? "b" : "a"];
    return h("span", { class: propio != null && otro != null && propio > otro ? "mejor" : "" }, fm(propio));
  };
  return h("div", null,
    h("h2", { text: "Radar de jugadores" }, h("span", { class: "sub", text: `centro = peor, borde = mejor entre jugadores con ${umbral}+ minutos; valores reales en la tabla` })),
    h("div", { class: "radar-ctrl" },
      sel("rj-a", "Jugador", lista.map((j) => [key(j), etq(j)]), ka, (v) => { J.radarA = v; if (f.ju) ir({ f: { ju: v } }); else rerender(); }),
      sel("rj-b", "Comparar con", [["", "Media del grupo"], ...todos.filter((j) => key(j) !== ka).sort((a, b) => a.jugador.localeCompare(b.jugador, "es")).map((j) => [key(j), `${j.jugador} (${j.equipo})`])], kb, (v) => { J.radarB = v; rerender(); })),
    h("div", { class: "leyenda-radar" }, h("span", null, h("i", { style: { background: COLOR_A } }), nomA), h("span", null, h("i", { style: { background: COLOR_B } }), nomB)),
    radar({ ejes, colores: [COLOR_A, COLOR_B] }),
    h("p", { class: "nota-kpi", style: { textAlign: "center" }, text: "En todos los ejes, más lejos del centro = valor más alto dentro del grupo. El centro es el jugador que menos tiene, y el borde el que más." }),
    tabla({ cols: [{ key: "eje", label: "Métrica", render: (r) => conAyuda(r.eje, AYUDA_EJE[r.eje], r.eje) }, { key: "a", label: nomA, num: true, fmt: null, render: celda("a") }, { key: "b", label: nomB, num: true, fmt: null, render: celda("b") }], filas, orden: { col: "eje", dir: 0 }, onOrden: () => {} }),
    h("p", { class: "nota-kpi", text: "En verde, el valor más alto de cada métrica. El uso no es 'mejor' por ser alto: hay que leerlo junto a los puntos por posesión (ver la pestaña Uso vs eficiencia)." }),
    A.minutos_total < umbral ? h("p", { class: "nota-kpi", text: `${A.jugador} tiene menos de ${umbral} minutos: sus ratios por 40 minutos son poco fiables.` }) : null);
}

function panelStats(f, foco, rerender, norm) {
  const D = S.data;
  if (f.ju && f.pa) { // un jugador en un partido concreto
    const nom = nombreDeKey(f.ju), eq = equipoDeKey(f.ju), p = S.idx.partidos.get(f.pa);
    const l = D.partidosJugador.find((r) => r.jugador === nom && r.equipo === eq && r.partido_id === f.pa);
    const riv = p ? (p.equipo_local === eq ? p.equipo_visitante : p.equipo_local) : "";
    if (!l) return vacioMsg("Este jugador no disputó este partido.");
    const c = [["Minutos", l.minutos], ["Puntos", l.puntos], ["Rebotes", l.reb_tot], ["Asistencias", l.asistencias], ["Recuperaciones", l.recuperaciones], ["Pérdidas", l.perdidas],
      ["T2", fr(l.t2_aciertos, l.t2_intentos)], ["T3", fr(l.t3_aciertos, l.t3_intentos)], ["TL", fr(l.tl_aciertos, l.tl_intentos)], ["Valoración", l.valoracion], ["+/-", l.mas_menos], ["TS%", fpct(avanzadasFila(D, l).ts_partido)], ["Uso", fpct(avanzadasFila(D, l).uso_partido)]];
    return h("div", null, h("h2", null, conImagenes ? foto(refJugador(nom, eq), "cara grande") : null, `${nom} (${eq}) — vs ${riv}`), h("div", { class: "kpis" }, c.map(([a, b]) => kpi(a, b))));
  }
  if (f.ju && J.tab !== "temporada") { // un jugador: partido a partido (Totales sigue mostrando la fila de temporada, con él resaltado)
    const nom = nombreDeKey(f.ju), eq = equipoDeKey(f.ju), pe = partidosDeEquipo(eq);
    const filas = D.partidosJugador.filter((r) => r.jugador === nom && r.equipo === eq).map((r) => { const p = pe.find((x) => x.partido_id === r.partido_id); return { ...conAvanzadas(r), rival: p?.rival || r.partido_id, fecha: p?.fecha || "", resultado: p?.resultado || "" }; });
    const cols = [T("fecha", "Fecha", { val: (r) => r.fecha, render: (r) => fechaCorta(r.fecha) }), T("rival", "Rival"), T("resultado", "Res."), ...COLS_BOX.slice(2)];
    return h("div", null, h("h2", null, conImagenes ? foto(refJugador(nom, eq), "cara grande") : null, `${nom} (${eq}) — partido a partido`, h("div", { class: "acciones" }, h("button", { type: "button", class: "btn", onclick: () => fichaJugador(D.jugadores.find((j) => jugadorKey(j.jugador, j.equipo) === f.ju)) }, "Ver ficha"),
      botonCSV({ cols, filas, orden: J.ordenPJ, nombre: nombreArchivo("partidos", nom, S.data.temporada) }))),
      tabla({ cols, filas, orden: J.ordenPJ, onOrden: (o) => { J.ordenPJ = o; rerender(); }, onFila: (r) => ir({ f: { pa: r.partido_id } }) }));
  }
  if (f.pa) { // box score de un partido
    const p = S.idx.partidos.get(f.pa);
    const filas = D.partidosJugador.filter((r) => r.partido_id === f.pa).map(conAvanzadas);
    return h("div", null, h("h2", { text: `Box score — ${p ? p.equipo_local + " vs " + p.equipo_visitante : ""}` }, h("div", { class: "acciones" }, botonCSV({ cols: COLS_BOX, filas, orden: J.ordenBox, nombre: nombreArchivo("boxscore", p?.equipo_local, p?.equipo_visitante, p?.fecha?.slice(0, 10)) }))),
      tabla({ cols: COLS_BOX, filas, orden: J.ordenBox, onOrden: (o) => { J.ordenBox = o; rerender(); }, onFila: (r) => ir({ f: { ju: jugadorKey(r.jugador, r.equipo) } }) }));
  }
  const filas = pool(foco, norm);
  const colsE = foco ? COLS_TEMP.filter((c) => c.key !== "equipo") : COLS_TEMP;
  return h("div", null, h("h2", null, `${foco ? foco + " — jugadores" : "Jugadores — todo el grupo"} (${filas.length})`, h("span", { style: { flex: 1 } }), buscador(rerender, norm),
    f.ju ? h("button", { type: "button", class: "btn", onclick: () => fichaJugador(D.jugadores.find((j) => jugadorKey(j.jugador, j.equipo) === f.ju), rerender) }, "Ver ficha") : null,
    botonCSV({ cols: colsE, filas, orden: J.orden, nombre: nombreArchivo("estadisticas_jugadores", foco, S.data.temporada) })),
    tabla({ cols: foco ? COLS_TEMP.filter((c) => c.key !== "equipo") : COLS_TEMP, filas, orden: J.orden, onOrden: (o) => { J.orden = o; rerender(); }, onFila: (r) => ir({ f: { ju: jugadorKey(r.jugador, r.equipo) } }), claseFila: selClase(f), vacioTxt: "Ningún jugador coincide" }),
    nota(filas.filter((x) => x.muestra_insuficiente).length));
}

function explicacion() {
  const li = (a, b) => h("li", null, h("strong", { text: a }), " — " + b);
  const parte = (titulo, texto, ...items) => [h("h3", { text: titulo }), texto ? h("p", { text: texto }) : null, items.length ? h("ul", null, items) : null];
  return h("div", { class: "explica" },
    h("h2", { text: "Qué significa cada cosa" }),
    h("p", { text: "«El grupo» es lo que estás viendo: un grupo o, si eliges toda la categoría, la categoría entera. Al filtrar un jugador, Totales lo resalta en la tabla y Por partido muestra sus partidos; al filtrar un partido, su acta. Pulsa un jugador para filtrarlo." }),
    ...parte("Totales y Por partido", "Totales suma toda la temporada; Por partido divide esos totales entre los partidos jugados.",
      li("PJ, Min, Pts", "partidos, minutos y puntos."), li("Reb, Ast, Rec, Per", "rebotes, asistencias, recuperaciones y pérdidas."), li("Val", AYUDA.valoracion),
      li("TC% / T2% / T3% / TL%", "acierto en tiros de campo, de 2, triples y libres."), li("TS%", "true shooting: puntos / (2 × (tiros de campo + 0,44 × tiros libres))."),
      li("Uso (USG%)", "porcentaje de las posesiones del equipo que acaba el jugador mientras está en pista: 100 × ((TC + 0,44 × TL + pérdidas) × minutos del equipo / 5) / (minutos del jugador × (TC + 0,44 × TL + pérdidas del equipo)). Lo normal, con 5 en pista, es 20 %."),
      li("Índice y Perfil", "se explican más abajo.")),
    ...parte("Un partido o un jugador filtrado", "En el acta y en la lista partido a partido, T2, T3 y TL son anotados/intentados, TS% y Uso se calculan solo con ese partido y +/- es la diferencia de puntos del equipo con el jugador en pista."),
    ...parte("Tiro", "",
      li("TC", "tiros de campo intentados."), li("PPT2 / PPT3 / PPT", "puntos por tiro de 2, por triple y por tiro de campo: permiten comparar tiros de distinto valor."), li("Pts/min", AYUDA.ppm)),
    ...parte("Posesión y reparto", "",
      li("Pos", AYUDA.pos_usadas), li("Uso", AYUDA.uso_pct), li("Pts/pos", AYUDA.pp_pos), li("% T2 / T3 / TC eq.", "parte de los tiros de su equipo que lanza él (sin ajustar por minutos)."),
      li("Rol", "solo con 30 o más tiros de campo en la temporada."), li("Referente", "uso del 20 % o más y más puntos por posesión que la media del grupo."),
      li("Punto débil", "uso del 20 % o más pero por debajo de la media: gasta posesiones sin sacarles rendimiento."), li("Infrautilizado", "poco uso pero eficiente: candidato a tener más balón.")),
    ...parte("Uso vs eficiencia", "Gráfico de los jugadores con 30 o más tiros de campo: uso en horizontal, puntos por posesión en vertical y tamaño según los minutos. Las líneas marcan el 20 % de uso y la media de puntos por posesión de todo el grupo, aunque filtres un equipo. Quien queda con poco uso y poca eficiencia aparece como «Secundario». En la aplicación cada jugador es su cara y, al pulsarla, se abre su ficha. Para ampliar: arrastra un recuadro, doble clic o los botones + y −; «Mover» desplaza la zona ampliada y «Ver todo» la quita."),
    ...parte("Triples", "Como Uso vs eficiencia, pero solo con triples: en horizontal los intentados por 40 minutos y en vertical el % de acierto. Las líneas son las medias del grupo entero. Al pulsar una cara se abre su ficha. Con menos de 10 triples intentados no se clasifica.",
      li("Tira mucho y mete", "por encima de la media en intentos y en acierto."), li("Tira mucho y mete poco", "muchos intentos con un acierto por debajo de la media."),
      li("Tira poco y mete", "pocos intentos con buen acierto."), li("Ni tira ni mete", "por debajo de la media en las dos cosas."), li("T3A / T3I", "triples anotados e intentados."), li("T3I/40", "triples intentados por cada 40 minutos jugados.")),
    ...parte("Posiciones", "El equipo elegido sobre las cinco posiciones (1 base a 5 pívot), según la principal y la secundaria de cada ficha. Si son vecinas, la tarjeta ocupa las dos columnas; si no, va en la principal. Quien no tiene posición sale debajo.",
      li("Verde", "referente."), li("Amarillo", "infrautilizado."), li("Rojo", "punto débil."), li("Sin color", "secundario o sin rol.")),
    ...parte("Ficha del jugador", "",
      li("Posición principal y secundaria", "se eligen en la ficha; la principal sale puesta por defecto en el vídeo."),
      li("Otras vistas en vídeo", "posiciones puestas en algún partido desde el vídeo que no son ninguna de las dos."),
      li("Dorsal de la ficha", "cada número con los partidos jugados con él, según el acta y los números puestos en el vídeo; el que elijas queda como su dorsal.")),
    ...parte("Radar", "Compara a un jugador con otro o con la media en puntos, rebotes, asistencias y robos por 40 minutos, TS%, uso y puntos por posesión. Cada eje va del valor más bajo (centro) al más alto (borde) entre los jugadores con 150 minutos o más (o con más de la mitad de los minutos habituales, si se ha jugado poco). Más uso no significa ser mejor: léelo junto a los puntos por posesión."),
    ...parte("Índice de Versatilidad (0-100)", "Combina tres bloques, cada uno comparado por percentil con el resto de jugadores del grupo (100 = el mejor, 50 = en la media):",
      li("Producción (40 %)", "la valoración de la FEB por 40 minutos (columna Producción/40), para no penalizar a quien juega menos."),
      li("Eficiencia (30 %)", "el TS%."),
      li("Versatilidad espacial (30 %)", "con los tiros de campo acertados: la media pista se divide en 9 zonas y combina en cuántas anota (entropía zonal: 0 = todo desde una, 1 = repartido por igual) y cuánto se extienden sus aciertos alrededor de su punto medio.")),
    h("p", { text: "Con menos de 30 tiros de campo en la temporada se marca como muestra insuficiente y queda fuera del ranking («—»)." }),
    ...parte("Perfil de juego", "Agrupa automáticamente a los jugadores en 4 grupos según sus estadísticas por 40 minutos. La etiqueta es la estadística en la que su grupo más destaca, así que dos grupos pueden compartir nombre y no tienen por qué aparecer todas:",
      ...[["Anotador", "puntos"], ["Reboteador", "rebotes totales"], ["Organizador", "asistencias"], ["Recuperador", "recuperaciones"], ["Taponador", "tapones a favor"]].map(([a, b]) => li(a, `destaca en ${b}.`))),
    h("p", { class: "claro", text: "Con menos de 150 minutos en la temporada no se asigna perfil: sus cifras por 40 minutos son poco fiables." }));
}

const nombrePropio = (j) => (!j.jugador_feb ? { nombre: "", apellidos: "" } : j.apellidos ? { nombre: j.jugador.slice(0, -j.apellidos.length).trim(), apellidos: j.apellidos } : partirNombre(j.jugador));

/** Nombre y dorsal propios: se guardan por id de la FEB, así que las descargas nuevas no los pisan. Vacío = el de la FEB. */
async function guardarPropios(j, dlg, { nombre, apellidos, dorsal }, alCambiar) {
  const feb = j.jugador_feb || j.jugador, dorsalFeb = String(j.dorsal_feb ?? j.dorsal ?? "");
  const completo = `${(nombre || "").trim()} ${(apellidos || "").trim()}`.trim(), deFeb = !completo || completo === feb;
  const nuevo = deFeb ? feb : completo;
  // sin cambio de nombre no hace falta recargar los datos ni cerrar la ficha
  if (nuevo === j.jugador) { if (await guardarDorsal(j, dorsal || dorsalFeb)) alCambiar(); return; }
  try {
    await invoke("guardar_jugador_propio", { jugadorId: j.jugador_id, nombre: deFeb ? null : nombre, apellidos: deFeb ? null : apellidos,
      dorsal: dorsal && dorsal !== dorsalFeb ? dorsal : null, equipo: j.equipo, temporada: S.data.temporada });
  } catch (x) { dialogo("No se pudo guardar", h("p", { text: String(x.message || x) })); return; }
  olvidarPayloads();
  const f = leerHash().f; J.reabrir = j.jugador_id; dlg.close(); S.data = null;
  ir({ f: { ju: f.ju === jugadorKey(j.jugador, j.equipo) ? jugadorKey(nuevo, j.equipo) : f.ju } });
}

function formularioPropios(j, dlg, alCambiar) {
  const partes = j.apellidos ? { nombre: j.jugador.slice(0, -j.apellidos.length).trim(), apellidos: j.apellidos } : partirNombre(j.jugador);
  const campo = (name, valor, extra = {}) => h("input", { type: "text", name, value: valor, ...extra });
  const nombre = campo("nombre", partes.nombre), apellidos = campo("apellidos", partes.apellidos), dorsal = campo("dorsal", j.dorsal ?? "", { inputmode: "numeric", maxlength: 2 });
  const guardar = (vacio) => guardarPropios(j, dlg, { nombre: vacio ? "" : nombre.value, apellidos: vacio ? "" : apellidos.value, dorsal: vacio ? "" : dorsal.value.trim() }, alCambiar);
  return h("div", { class: "nt-form" },
    h("div", { class: "ficha-campos" }, h("label", null, "Nombre", nombre), h("label", null, "Apellidos", apellidos), h("label", null, "Dorsal", dorsal)),
    h("p", { class: "vid-ayuda", text: `En la FEB: ${j.jugador_feb || j.jugador}. El dorsal vale solo para ${j.equipo} en la temporada ${S.data.temporada}; el nombre, para cualquier equipo y año.` }),
    h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn fantasma", onclick: () => guardar(true) }, "Volver al nombre y dorsal de la FEB"), h("button", { type: "button", class: "btn primario", onclick: () => guardar(false) }, "Guardar nombre y dorsal")));
}

const CAMPOS_CONTACTO = [["telefono", "Teléfono", "tel"], ["email", "Correo electrónico", "email"], ["direccion", "Dirección"], ["cp", "Código postal"], ["localidad", "Localidad"], ["provincia", "Provincia"],
  ["redes", "Redes sociales"], ["representante", "Representante o tutor"], ["representante_telefono", "Teléfono del representante", "tel"], ["representante_email", "Correo del representante", "email"], ["observaciones", "Observaciones", "area"]];

/** Datos de contacto para scouting: solo en usuario.db, no salen en el paquete para iPad ni llegan al asistente. */
function panelContacto(j) {
  const caja = h("div", { class: "nt-form" }, h("p", { class: "nt-vacio", text: "Cargando…" }));
  invoke("leer_contacto", { jugadorId: j.jugador_id }).then((datos) => {
    const campos = CAMPOS_CONTACTO.map(([k, t, tipo]) => {
      const el = tipo === "area" ? h("textarea", { name: k, rows: 4 }) : h("input", { type: tipo || "text", name: k, autocomplete: "off" });
      el.value = datos?.[k] || "";
      return [k, el, h("label", { class: tipo === "area" || k === "direccion" ? "ancho" : null }, t, el)];
    });
    const aviso = h("small", { role: "status" });
    const guardar = async () => {
      try { await invoke("guardar_contacto", { jugadorId: j.jugador_id, datos: Object.fromEntries(campos.map(([k, el]) => [k, el.value])) }); aviso.textContent = "Guardado."; }
      catch (x) { aviso.textContent = String(x.message || x); }
    };
    caja.replaceChildren(h("div", { class: "ficha-campos", oninput: () => { aviso.textContent = "Cambios sin guardar"; } }, campos.map((c) => c[2])),
      h("div", { class: "nt-acciones" }, aviso, h("button", { type: "button", class: "btn primario", onclick: guardar }, "Guardar contacto")));
  }).catch((x) => caja.replaceChildren(h("p", { class: "nt-vacio", text: String(x.message || x) })));
  return caja;
}

/** Notas vinculadas a este jugador y alta rápida de una nueva. */
function panelNotas(j) {
  const lista = h("div"), texto = h("textarea", { rows: 3, placeholder: "Nueva nota sobre este jugador…", "aria-label": "Nueva nota" }), aviso = h("small", { role: "status" });
  const ctx = { jugador: j.jugador_id || j.jugador, jugador_txt: j.jugador };
  const pintar = () => panelRelacionado({ ctx }, { titulo: "", tipos: ["nota"] }).then((el) => lista.replaceChildren(el.querySelector(".rel-item") ? el : h("p", { class: "nt-vacio", text: "Todavía no hay notas de este jugador." })));
  pintar();
  const guardar = async () => {
    const t = texto.value.trim(); if (!t) return;
    const s = new Date().toLocaleString("sv-SE") + "." + String(Date.now() % 1000).padStart(3, "0"), sello = s.replace(/:/g, "");
    const g = S.grupos.find((x) => x.db === S.db), e = S.data.clasificacion.find((c) => c.equipo === j.equipo);
    const meta = { ...CTX_VACIO, ...ctx, temporada: S.data.temporada, grupo: String(g?.grupo || "").replace(/"/g, ""), equipo: e?.equipo_id || j.equipo, equipo_txt: j.equipo, titulo: tituloAuto("Nota sobre", { jugador_txt: j.jugador }), creada: sello };
    try { await invoke("notas_crear", { meta, contenido: t, sello }); texto.value = ""; aviso.textContent = "Nota guardada."; pintar(); }
    catch (x) { aviso.textContent = String(x.message || x); }
  };
  return h("div", { class: "nt-form" }, lista, MODO === "nativo" || MODO === "remoto" ? [texto, h("div", { class: "nt-acciones" }, aviso, h("button", { type: "button", class: "btn primario", onclick: guardar }, "Guardar nota"))] : null);
}
