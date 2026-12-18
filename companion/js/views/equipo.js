// Vista "Equipo": KPIs, racha, resultados, progresión y clasificación.
import { h, f0, f1, f2, fsigno, fpct, kpi, tabla, vacioMsg, minutos, fechaCorta, tabsBar, conAyuda } from "../util.js";
import { S, ir, equipoEnFoco, partidosDeEquipo, nombreDeKey, equipoDeKey, grupoDeEquipo } from "../state.js";
import { AYUDA } from "../ayuda.js";
import { lineChart } from "../charts/line.js";
import { radar } from "../charts/radar.js";
import { botonCSV, csvDatos, pngSvg, nombreArchivo } from "../export.js";
import { icono } from "../util.js";
import { metricasEquipos, metrica, METRICAS, GRUPOS_METRICAS } from "../metricas.js";
import { conImagenes, nombreEquipo, foto, refEquipo, refCamiseta, botonImagen, fuenteImagen } from "../imagenes.js";
import { dispersionEquipos } from "../charts/equipos.js";
import { panelComparar } from "./comparar.js";

const V = { ejeX: "der", ejeY: "oer", ordenRB: { col: "reb", dir: -1 }, ordenBL: { col: "ast", dir: -1 }, orden: { col: "posicion", dir: 1 }, ordenAD: { col: "neto", dir: -1 }, ordenTiro: { col: "ppt", dir: -1 }, tabCl: "general", radarA: "", radarB: "", ordenRes: { col: "fecha", dir: 1 }, vars: ["valoracion"] };
const VARS = [
  ["valoracion", "Valoración", "#1b8a5a"], ["puntos", "Puntos", "#d9480f"], ["reb_tot", "Rebotes", "#2f6fed"],
  ["asistencias", "Asistencias", "#8a4fd9"], ["recuperaciones", "Recuperaciones", "#0aa5a0"], ["perdidas", "Pérdidas", "#c23616"],
  ["mas_menos", "+/-", "#6b7280"], ["minutos", "Minutos", "#e0a100"],
];

function kpisPartido(f, foco) {
  const p = S.idx.partidos.get(f.pa);
  if (!p) return null;
  const parc = (a) => (a || []).join(" / ");
  if (foco && (p.equipo_local === foco || p.equipo_visitante === foco)) {
    const loc = p.equipo_local === foco, a = loc ? p.pts_local : p.pts_visitante, b = loc ? p.pts_visitante : p.pts_local;
    const rival = loc ? p.equipo_visitante : p.equipo_local, gana = a > b;
    return [kpi("Resultado", gana ? "V" : "D", { tono: gana ? "win" : "loss" }), kpi("Marcador", `${a} - ${b}`), kpi("Rival", rival),
      kpi("Fecha", fechaCorta(p.fecha)), kpi(`Parciales ${foco}`, parc(loc ? p.parciales_local : p.parciales_visitante)), kpi(`Parciales ${rival}`, parc(loc ? p.parciales_visitante : p.parciales_local))];
  }
  return [kpi("Local", p.equipo_local), kpi("Visitante", p.equipo_visitante), kpi("Marcador", `${p.pts_local} - ${p.pts_visitante}`),
    kpi("Fecha", fechaCorta(p.fecha)), kpi("Parciales local", parc(p.parciales_local)), kpi("Parciales visitante", parc(p.parciales_visitante))];
}

function camisetaSubida(equipo) {
  const ref = refCamiseta(equipo), hueco = h("span");
  fuenteImagen(ref).then((src) => { if (src) hueco.replaceWith(foto(ref, "grande")); });
  return hueco;
}

export function vistaEquipo(root, f) {
  const foco = equipoEnFoco(f), D = S.data;
  const rerender = () => vistaEquipo(root, f);
  root.replaceChildren(h("div", { class: "titulo" }, h("h1", null, foco && conImagenes ? foto(refEquipo(foco), "escudo grande") : null, foco && conImagenes ? camisetaSubida(foco) : null, foco || "Visión general del grupo"),
    foco ? null : h("p", { text: "Clasificación y datos globales. Selecciona un equipo para ver su detalle." }), foco ? botonImagen(refEquipo(foco), "Cambiar escudo", rerender) : null, foco ? botonImagen(refCamiseta(foco), "Añadir camiseta", rerender, "Quitar camiseta") : null));
  if (!D.partidos.length) { root.append(vacioMsg("Aún no hay partidos", "Extrae la temporada para ver datos aquí.")); return; }

  let kpis;
  if (f.pa) kpis = kpisPartido(f, foco);
  else if (foco) {
    const c = D.clasificacion.find((x) => x.equipo === foco), dif = c.pf_prom - c.pc_prom;
    kpis = [kpi("Partidos jugados", c.pj), kpi("Victorias – derrotas", `${c.pg} – ${c.pp}`), kpi("Puntos a favor (prom.)", f1(c.pf_prom)),
      kpi("Puntos en contra (prom.)", f1(c.pc_prom)), kpi("Diferencial (prom.)", fsigno(dif), { tono: dif >= 0 ? "win" : "loss" }),
      kpi("Ritmo (pos/PJ)", f1(c.ritmo)), kpi("Ataque (pts/100 pos)", f1(c.ortg)), kpi("Defensa (pts/100 pos)", f1(c.drtg)),
      kpi("Concentración de anotación (Gini)", c.gini_puntos != null ? fpct(c.gini_puntos) : "—")];
  } else {
    const tot = D.partidos.reduce((a, p) => a + p.pts_local + p.pts_visitante, 0);
    const lider = D.jugadores.slice().sort((a, b) => (b.puntos || 0) - (a.puntos || 0))[0];
    kpis = [kpi("Equipos", D.equipos.length), kpi("Partidos jugados", D.partidos.length), kpi("Puntos por partido (ambos equipos)", f1(tot / D.partidos.length)),
      kpi("Máximo anotador", lider ? `${lider.jugador} (${lider.equipo})` : "—"), kpi("Puntos del máximo anotador", lider ? f0(lider.puntos) : "—")];
  }
  if (kpis) root.append(h("div", { class: "kpis" }, kpis));
  if (foco) {
    const lista = partidosDeEquipo(foco);
    root.append(h("div", { class: "card" }, h("h2", { text: "Racha" }, h("span", { class: "sub", text: "pulsa un partido para filtrar" })),
      h("div", { class: "racha" }, lista.map((p) => h("button", { type: "button", class: p.resultado + (p.partido_id === f.pa ? " act" : ""),
        title: `${fechaCorta(p.fecha)} · ${p.local ? "vs" : "@"} ${p.rival} (${p.pts_propios}-${p.pts_rival})`,
        onclick: () => ir({ f: { pa: p.partido_id === f.pa ? "" : p.partido_id } }) }, p.resultado)))));
    const colsRes = [
          { key: "fecha", label: "Fecha", render: (r) => fechaCorta(r.fecha), csv: (r) => (r.fecha || "").slice(0, 10) },
          { key: "cond", label: "", csvLabel: "Condición", val: (r) => (r.local ? "Local" : "Visitante"), render: (r) => h("span", { class: "pill", text: r.local ? "Local" : "Visit." }) },
          { key: "rival", label: "Rival", title: AYUDA.rival, render: (r) => nombreEquipo(r.rival) },
          { key: "resultado", label: "Res.", render: (r) => h("strong", { class: r.resultado === "V" ? "ok" : "mal", text: r.resultado }) },
          { key: "pts_propios", label: "PF", num: true, title: AYUDA.pf }, { key: "pts_rival", label: "PC", num: true, title: AYUDA.pc },
          { key: "dif", label: "Dif", num: true, val: (r) => r.pts_propios - r.pts_rival, fmt: fsigno },
          { key: "parc", label: "Parciales", val: (r) => 0, render: (r) => (r.parciales_local || []).join(" · "), csv: (r) => (r.parciales_local || []).join(" ") },
          { key: "parc_r", label: "Parc. rival", val: (r) => 0, render: (r) => (r.parciales_visitante || []).join(" · "), csv: (r) => (r.parciales_visitante || []).join(" ") },
    ];
    const filasRes = lista.map((r) => ({ ...r, parciales_local: r.local ? r.parciales_local : r.parciales_visitante, parciales_visitante: r.local ? r.parciales_visitante : r.parciales_local }));
    root.append(h("div", { class: "card" }, h("h2", { text: "Resultados" }, h("span", { class: "sub", text: `${lista.length} partidos` }),
      h("div", { class: "acciones" }, botonCSV({ cols: colsRes, filas: filasRes, orden: V.ordenRes, nombre: nombreArchivo("resultados", foco, S.data.temporada) }))),
      tabla({
        cols: colsRes, filas: filasRes,
        orden: V.ordenRes, onOrden: (o) => { V.ordenRes = o; rerender(); },
        onFila: (r) => ir({ f: { pa: r.partido_id === f.pa ? "" : r.partido_id } }), claseFila: (r) => (r.partido_id === f.pa ? "sel" : ""),
      })));
  }
  root.append(progresion(f, foco));

  root.append(panelClasificacion(f, foco, rerender));
}

// Clasificación en pestañas: las columnas se reparten por temas para que ninguna tabla sea enorme.
const LEAD = [
  { key: "posicion", label: "#", num: true, title: AYUDA.posicion }, { key: "equipo", label: "Equipo", title: AYUDA.equipo, render: (r) => nombreEquipo(r.equipo) },
  { key: "pj", label: "PJ", num: true, title: AYUDA.pj },
];
const colNum = (key, label, fmt = f1) => ({ key, label, num: true, fmt, title: AYUDA[key] });
const COLS_CL = {
  general: [...LEAD, { key: "pg", label: "PG", num: true, title: AYUDA.pg }, { key: "pp", label: "PP", num: true, title: AYUDA.pp },
    { key: "pf", label: "PF", num: true, title: AYUDA.pf }, { key: "pc", label: "PC", num: true, title: AYUDA.pc },
    { key: "dif", label: "DIF", num: true, title: AYUDA.dif, fmt: (v) => (v > 0 ? "+" : "") + v },
    { key: "pct_victorias", label: "%", num: true, title: AYUDA.pct_victorias, fmt: fpct }, { key: "ptos", label: "PT", num: true, title: AYUDA.ptos },
    { key: "racha", label: "R", num: true, title: AYUDA.racha, fmt: (v) => (v > 0 ? "+" : "") + v },
    colNum("pf_prom", "PF/PJ"), colNum("pc_prom", "PC/PJ"), colNum("gini_puntos", "Gini", fpct)],
  ataque: [...LEAD, colNum("pos", "Pos", f0), colNum("ritmo", "Ritmo"), colNum("ortg", "Ataque"), colNum("drtg", "Defensa"), colNum("neto", "Neto", fsigno)],
  tiro: [...LEAD, colNum("ppt2", "PPT2", f2), colNum("ppt3", "PPT3", f2), colNum("ppt", "PPT", f2), colNum("pct_t3", "% T3", fpct), colNum("ts_pct", "TS%", fpct)],
};
// App del Mac y Companion: más columnas (medias por partido calculadas del acta) y gráfico de dispersión. La web publicada no cambia.
const colM = (k) => { const m = metrica(k); return { key: k, label: m.label, num: true, fmt: m.fmt, title: m.ayuda }; };
const cols = (...k) => k.map(colM);
if (conImagenes) {
  COLS_CL.general.push(...cols("reb", "ast", "per", "rec", "val"));
  const i = COLS_CL.ataque.findIndex((c) => c.key === "pos"); COLS_CL.ataque[i] = { ...colM("pos"), key: "pos_pj" }; // en la app, posesiones por partido (como Comparar y Dispersión), no el total
  COLS_CL.tiro = [...LEAD, ...cols("t2a", "t2i", "t2p", "t3a", "t3i", "t3p", "tla", "tli", "tlp", "tcp", "efg", "ts", "ppt2", "ppt3"), colNum("ppt", "PPT", f2), colNum("pct_t3", "% T3", fpct)];
  COLS_CL.rebote = [...LEAD, ...GRUPOS_METRICAS.find(([k]) => k === "rebote")[2].map((m) => colM(m.key))];
  COLS_CL.balon = [...LEAD, ...GRUPOS_METRICAS.find(([k]) => k === "balon")[2].map((m) => colM(m.key))];
}
const TABS_CL = [["general", "General"], ["ataque", "Ataque y defensa"], ["tiro", "Tiro"], ...(conImagenes ? [["rebote", "Rebote"], ["balon", "Balón y defensa"], ["dispersion", "Dispersión"]] : []), ["radar", "Radar"], ...(conImagenes ? [["comparar", "Comparar"]] : []), ["info", "Qué significa"]]; // «Qué significa» va siempre la última
const ORDENES = { general: ["orden", "clasificacion"], ataque: ["ordenAD", "ataque_defensa"], tiro: ["ordenTiro", "tiro"], rebote: ["ordenRB", "rebote"], balon: ["ordenBL", "balon"] };

function panelDispersion(foco, rerender) {
  const todas = metricasEquipos(S.data), mx = metrica(V.ejeX), my = metrica(V.ejeY);
  const equipos = [...todas].filter(([, v]) => v[mx.key] != null && v[my.key] != null).map(([equipo, v]) => ({ equipo, x: v[mx.key], y: v[my.key], sel: equipo === foco, onclick: () => ir({ f: { eq: equipo === foco ? "" : equipo, ju: "", pa: "" } }) }));
  const sel = (id, etiqueta, clave) => h("div", { class: "campo" }, h("label", { for: id, text: etiqueta }), h("select", { id, onchange: (e) => { V[clave] = e.target.value; rerender(); } },
    GRUPOS_METRICAS.map(([, titulo, ms]) => h("optgroup", { label: titulo }, ms.map((m) => h("option", { value: m.key, selected: m.key === V[clave] || null }, m.label))))));
  return h("div", null, h("h2", { text: `${my.label} vs ${mx.label}` }, h("span", { class: "sub", text: "líneas discontinuas: media de los equipos; clic en un escudo para filtrarlo" })),
    h("div", { class: "radar-ctrl" }, sel("disp-x", "Eje X", "ejeX"), sel("disp-y", "Eje Y", "ejeY")),
    equipos.length ? dispersionEquipos({ equipos, mx, my }) : vacioMsg("Sin datos para estas variables"),
    h("p", { class: "nota-kpi", text: "OER = puntos anotados por posesión; DER = puntos recibidos por posesión (más a la izquierda = mejor defensa). Con DER en X y OER en Y, arriba a la izquierda están los mejores." }));
}

function panelClasificacion(f, foco, rerender) {
  const D = S.data, card = h("div", { class: "card" });
  card.append(tabsBar(TABS_CL, V.tabCl, (v) => { V.tabCl = v; rerender(); }));
  if (V.tabCl === "radar") return card.append(panelRadar(foco, rerender)), card;
  if (V.tabCl === "info") return card.append(explicacionEquipo()), card;
  if (V.tabCl === "comparar") return card.append(panelComparar(f, rerender)), card;
  if (V.tabCl === "dispersion") return card.append(panelDispersion(foco, rerender)), card;
  const [clave, nombre] = ORDENES[V.tabCl], orden = V[clave];
  // En una categoría con varios grupos cada grupo tiene su propia clasificación: con un equipo en foco se muestra la de su grupo; sin él, todas con una columna «Grupo».
  const enCat = !!S.completo?.es_categoria && !D.ambito_grupo, gFoco = foco ? grupoDeEquipo(foco) : "";
  const extra = conImagenes ? metricasEquipos(D) : null;
  const filas = (enCat && foco ? D.clasificacion.filter((c) => c.grupo === gFoco) : D.clasificacion).map((c) => ({ ...extra?.get(c.equipo), ...c, pos_pj: extra?.get(c.equipo)?.pos }));
  const base = D.no_oficial ? COLS_CL[V.tabCl].filter((c) => c.key !== "posicion" && c.key !== "ptos") : COLS_CL[V.tabCl]; // partidos de Directo: no hay puestos ni puntos de clasificación
  const cols_ = enCat && !foco ? [{ key: "grupo", label: "Grupo" }, ...base] : base;
  const ordenOK = cols_.some((c) => c.key === orden.col) ? orden : { col: "pg", dir: -1 }; // sin la columna «#» (partidos de Directo) se ordena por victorias
  const nombreTabla = V.tabCl === "general" ? (D.no_oficial ? "Balance de partidos de Directo" : "Clasificación") : TABS_CL.find(([k]) => k === V.tabCl)[1];
  card.append(h("h2", { text: enCat && foco ? `${nombreTabla} · ${gFoco.replace(/"/g, "")}` : nombreTabla }, h("span", { class: "sub", text: "clic en un equipo para ver su detalle" }),
    h("div", { class: "acciones" }, botonCSV({ cols: cols_, filas, orden: ordenOK, nombre: nombreArchivo(nombre, enCat && foco ? gFoco : D.grupo, D.temporada) }))),
    tabla({
      cols: cols_, filas, orden: ordenOK, onOrden: (o) => { V[clave] = o; rerender(); },
      claseFila: (r) => (r.equipo === foco ? "sel" : ""),
      onFila: (r) => ir({ f: { eq: r.equipo === foco ? "" : r.equipo, ju: "", pa: "" } }),
    }));
  if (D.no_oficial) card.append(h("p", { class: "nota-kpi", text: "Partidos registrados con FEBstats Directo: no son oficiales y no entran en ninguna clasificación ni en los índices de los grupos de la FEB. Los índices y percentiles de aquí se calculan solo entre estos partidos." }));
  if (enCat && foco) card.append(h("p", { class: "nota-kpi", text: "Es la clasificación de su grupo. Los índices de jugadores, los radares y los mapas de tiro comparan con toda la categoría; para ver solo un grupo, elige «Grupo» arriba." }));
  if (D.clasificacion.some((c) => c.ortg == null) && V.tabCl !== "general") card.append(h("p", { class: "nota-kpi", text: "Los equipos sin box score del rival en algún partido no tienen ataque/defensa calculados." }));
  return card;
}

// Ejes del radar: [clave, etiqueta, mayor_es_mejor]. Cada eje se normaliza entre el peor (0) y el mejor (1) equipo del grupo.
const EJES_RADAR = [["ritmo", "Ritmo", true], ["ortg", "Ataque", true], ["drtg", "Defensa", false], ["ppt2", "PPT2", true], ["ppt3", "PPT3", true], ["ts_pct", "TS%", true]];
const FMT_RADAR = { ritmo: f1, ortg: f1, drtg: f1, ppt2: f2, ppt3: f2, ts_pct: fpct };
const COLOR_A = "#d9480f", COLOR_B = "#2f6fed";

function panelRadar(foco, rerender) {
  const D = S.data, equipos = D.clasificacion.filter((c) => c.ortg != null);
  const cont = h("div", null);
  if (equipos.length < 2) return vacioMsg("Aún no hay datos suficientes", "El radar necesita el box score de al menos dos equipos.");
  const nombres = equipos.map((c) => c.equipo);
  const A = foco && nombres.includes(foco) ? foco : (nombres.includes(V.radarA) ? V.radarA : nombres[0]);
  const B = nombres.includes(V.radarB) && V.radarB !== A ? V.radarB : "";
  const rango = Object.fromEntries(EJES_RADAR.map(([k]) => { const v = equipos.map((c) => c[k]); return [k, [Math.min(...v), Math.max(...v)]]; }));
  const norm = (k, v, mejor) => { const [lo, hi] = rango[k], t = hi === lo ? 0.5 : (v - lo) / (hi - lo); return mejor ? t : 1 - t; };
  const media = (k) => equipos.reduce((a, c) => a + c[k], 0) / equipos.length;
  const valores = (nom) => EJES_RADAR.map(([k]) => (nom === "" ? media(k) : equipos.find((c) => c.equipo === nom)[k]));
  const va = valores(A), vb = valores(B);
  const ejes = EJES_RADAR.map(([k, l, mejor], i) => ({ label: l, a: norm(k, va[i], mejor), b: norm(k, vb[i], mejor) }));
  const nomB = B || "Media del grupo";
  const sel = (id, etiqueta, opciones, valor, onCambio) => h("div", { class: "campo" }, h("label", { for: id, text: etiqueta }),
    h("select", { id, onchange: (e) => onCambio(e.target.value) }, opciones.map(([v, t]) => h("option", { value: v, selected: v === valor || null }, t))));
  cont.append(h("h2", { text: "Radar de equipos" }, h("span", { class: "sub", text: "centro = peor equipo del grupo, borde = mejor. Valores reales en la tabla" })),
    h("div", { class: "radar-ctrl" },
      foco ? h("div", { class: "campo" }, h("label", { text: "Equipo" }), h("b", { text: foco })) : sel("rd-a", "Equipo", nombres.map((n) => [n, n]), A, (v) => { V.radarA = v; rerender(); }),
      sel("rd-b", "Comparar con", [["", "Media del grupo"], ...nombres.filter((n) => n !== A).map((n) => [n, n])], B, (v) => { V.radarB = v; rerender(); })),
    h("div", { class: "leyenda-radar" }, h("span", null, h("i", { style: { background: COLOR_A } }), A), h("span", null, h("i", { style: { background: COLOR_B } }), nomB)),
    radar({ ejes, colores: [COLOR_A, COLOR_B] }),
    h("p", { class: "nota-kpi", style: { textAlign: "center" }, text: "En todos los ejes, más lejos del centro = mejor. En Defensa, mejor es encajar menos puntos: por eso un valor más bajo queda más lejos del centro." }));
  // en la tabla, el mejor valor de cada fila va en verde (en Defensa, el más bajo)
  const info = (r) => EJES_RADAR.find(([, l]) => l === r.eje);
  const celda = (lado) => (r) => {
    const [k, , mejor] = info(r), propio = r[lado], otro = r[lado === "a" ? "b" : "a"];
    const gana = propio !== otro && (mejor ? propio > otro : propio < otro);
    return h("span", { class: gana ? "mejor" : "" }, FMT_RADAR[k](propio));
  };
  const filas = EJES_RADAR.map(([k, l], i) => ({ eje: l, a: va[i], b: vb[i] }));
  cont.append(tabla({ cols: [{ key: "eje", label: "Métrica", render: (r) => conAyuda(r.eje, AYUDA[info(r)[0]], r.eje) },
    { key: "a", label: A, num: true, fmt: null, render: celda("a") }, { key: "b", label: nomB, num: true, fmt: null, render: celda("b") }], filas, orden: { col: "eje", dir: 0 }, onOrden: () => {} }),
    h("p", { class: "nota-kpi", text: "En verde, el mejor valor de cada métrica." }));
  return cont;
}

// Explica cada pestaña. Las métricas de la app salen del mismo catálogo que las tablas, así no se quedan atrasadas.
function explicacionEquipo() {
  const li = (a, b) => h("li", null, h("strong", { text: a }), " — " + b);
  const parte = (titulo, texto, ...items) => [h("h3", { text: titulo }), texto ? h("p", { text: texto }) : null, items.length ? h("ul", null, items) : null];
  const catalogo = (clave) => GRUPOS_METRICAS.find(([k]) => k === clave)[2].map((m) => li(m.label, m.ayuda));
  return h("div", { class: "explica" }, h("h2", { text: "Qué significa cada cosa" }),
    h("p", null, "Contar solo puntos engaña: un equipo que juega rápido anota más sin ser mejor. Por eso se normaliza por ", h("strong", { text: "posesiones" }), ": tiros de campo + 0,44 × tiros libres + pérdidas − rebotes ofensivos (el rebote ofensivo no cuenta: la posesión continúa)."),
    ...parte("Arriba de la página", "Con un equipo filtrado: sus tarjetas de resumen, la racha (V victoria, D derrota; pulsa una para filtrar ese partido), la lista de resultados y la progresión partido a partido. Las tablas de estas pestañas son siempre de la temporada: el filtro Partido no las cambia.",
      li("Concentración de anotación (Gini)", "0 % = todos anotan lo mismo; cuanto más alto, más depende el equipo de pocos anotadores.")),
    ...parte("General", `La clasificación se ordena como la de la FEB: con la liga terminada, por puntos y, a igualdad, por los enfrentamientos directos; mientras se juega, por porcentaje de victorias y, a igualdad, diferencia de puntos.${conImagenes ? " Rebotes, asistencias, pérdidas, recuperaciones y valoración son medias por partido." : ""}`,
      li("PJ / PG / PP", "partidos jugados, ganados y perdidos."), li("PF / PC / DIF", "puntos a favor, en contra y diferencia, en total."), li("%", AYUDA.pct_victorias), li("PT", AYUDA.ptos), li("R", AYUDA.racha), li("PF/PJ y PC/PJ", "las medias por partido."), li("Gini", "concentración de anotación.")),
    ...parte("Ataque y defensa", "",
      conImagenes ? li("Pos/PJ", "posesiones propias del equipo por partido.") : li("Pos", "posesiones totales de la temporada."), li("Ritmo", `posesiones por partido, media de las de los dos equipos. Alto = partidos rápidos; no es ni bueno ni malo.${conImagenes ? " Si Pos/PJ es mayor que Ritmo, el equipo juega más posesiones estimadas que sus rivales." : ""}`),
      li("Ataque / Defensa", "puntos anotados / recibidos por cada 100 posesiones. Mejor ataque = más alto; mejor defensa = más bajo."), li("Neto", "ataque − defensa."),
      conImagenes ? li("OER / DER", "lo mismo que Ataque y Defensa, pero por una sola posesión: un Ataque de 105 es un OER de 1,05. Solo cuentan los partidos con el acta de los dos equipos.") : null),
    ...parte("Tiro", conImagenes ? "Anotados e intentados son medias por partido; los porcentajes, de toda la temporada." : "",
      ...(conImagenes ? catalogo("tiro") : [li("PPT2 / PPT3", "puntos por tiro de 2 y por triple."), li("TS%", AYUDA.ts_pct)]),
      li("PPT", "puntos por tiro de campo (T2 y triples juntos). Un 40 % en triples (1,20) rinde más que un 55 % en tiros de 2 (1,10): con porcentajes no se pueden comparar, con puntos por tiro sí."), conImagenes ? null : li("% T3", AYUDA.pct_t3)),
    ...(conImagenes ? [
      ...parte("Rebote", "El % de rebote mide los rebotes capturados de los que había en juego, así no depende de cuántos tiros se fallen.", ...catalogo("rebote")),
      ...parte("Balón y defensa", "", ...catalogo("balon")),
      ...parte("Dispersión", "Cada equipo es su escudo. Eliges qué métrica va en cada eje (por defecto DER en horizontal y OER en vertical). Las líneas discontinuas son la media de los equipos y forman cuatro cuadrantes; con DER y OER, arriba a la izquierda están los que mejor atacan y defienden. Pasa el ratón (o toca) para ver los valores; pulsa un escudo para filtrar ese equipo."),
    ] : []),
    ...parte("Radar", "Cada eje (ritmo, ataque, defensa, PPT2, PPT3 y TS%) va del peor equipo (centro) al mejor (borde), así se pueden comparar métricas con unidades distintas. En defensa se invierte: borde = pocos puntos encajados. En ritmo, el borde es solo el más rápido. Se compara con otro equipo o con la media."),
    ...(conImagenes ? parte("Comparar", "De 2 a 4 equipos, métrica a métrica, en medias por partido. En verde y negrita, el mejor de los comparados. Junto a cada valor, su puesto en la liga: 1º es el mejor (en pérdidas, faltas o lo que se concede, el valor más bajo); donde no hay un «mejor», como en posesiones o intentos, 1º es el más alto. El color marca el tercio alto y el bajo. Además de las métricas anteriores incluye estas:",
      ...catalogo("general"), ...catalogo("rival")) : []));
}

function progresion(f, foco) {
  const D = S.data, card = h("div", { class: "card" });
  // Gráfico + botones de exportación (PNG del gráfico y CSV con sus datos)
  const grafico = (titulo, series, etiquetas, archivo) => {
    const ch = lineChart({ series, etiquetas });
    card.append(ch); // los botones de exportar (PNG/CSV) los añade exportar-auto.js, solo en la app del Mac
  };
  const vacio = (t) => card.append(vacioMsg(t));
  if (f.ju) {
    const nom = nombreDeKey(f.ju), eq = equipoDeKey(f.ju);
    card.append(h("h2", { text: `Progresión de la temporada — ${nom}` }));
    const por = new Map(D.partidosJugador.filter((r) => r.jugador === nom && r.equipo === eq).map((r) => [r.partido_id, { ...r, minutos: minutos(r.minutos) }]));
    const jugados = partidosDeEquipo(eq).filter((p) => por.has(p.partido_id));
    card.append(h("div", { class: "chips", style: { marginBottom: "10px" } }, VARS.map(([k, l, c]) =>
      h("button", { type: "button", class: "chip", "aria-pressed": String(V.vars.includes(k)), style: { "--c": c },
        onclick: () => { V.vars = V.vars.includes(k) ? V.vars.filter((x) => x !== k) : [...V.vars, k]; ir({}); } }, l))));
    const sel = VARS.filter(([k]) => V.vars.includes(k));
    if (!jugados.length) vacio("Sin partidos para mostrar.");
    else if (!sel.length) vacio("Elige al menos una variable.");
    else grafico(`Progresión — ${nom}`, sel.map(([k, l, c]) => ({ label: l, color: c, valores: jugados.map((p) => por.get(p.partido_id)[k] ?? 0) })), jugados.map((p) => `${p.local ? "vs" : "@"} ${p.rival}`), nombreArchivo("progresion", nom, D.temporada));
  } else if (foco) {
    card.append(h("h2", { text: `Progresión de la temporada — ${foco}` }));
    const l = partidosDeEquipo(foco);
    if (!l.length) vacio("Sin partidos para mostrar.");
    else grafico(`Progresión — ${foco}`, [{ label: "Puntos a favor", color: "#d9480f", valores: l.map((p) => p.pts_propios) }, { label: "Puntos en contra", color: "#6b7280", valores: l.map((p) => p.pts_rival) }], l.map((p) => `${p.local ? "vs" : "@"} ${p.rival}`), nombreArchivo("progresion", foco, D.temporada));
  } else {
    card.append(h("h2", { text: "Progresión de la temporada — puntos totales por día de partido (todo el grupo)" }));
    const por = new Map();
    for (const p of D.partidos) { const d = (p.fecha || "?").slice(0, 10); por.set(d, (por.get(d) || 0) + p.pts_local + p.pts_visitante); }
    const dias = [...por.keys()].sort();
    grafico("Puntos totales por día de partido", [{ label: "Puntos totales", color: "#d9480f", valores: dias.map((d) => por.get(d)) }], dias.map(fechaCorta), nombreArchivo("progresion_grupo", D.temporada));
  }
  return card;
}
