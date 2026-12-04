// Editor de un vídeo (estilo Nacsport): el usuario marca inicio y final de cada jugada (o usa «antes/después» del botón),
// las ajusta en la barra de recorte y quedan guardadas como minivídeos (un tramo del original: no se copia ningún archivo).
// Cada jugada guarda el tiempo del vídeo, el tiempo de juego (cuarto + reloj), la nota y, si el vídeo está vinculado a un
// partido FEB, el jugador.
import { h, dialogo, icono } from "../util.js";
import { invoke, MODO } from "../api.js";
import { paramHash, jugadorKey, S } from "../state.js";
import { elegirDocumento } from "./relacionado.js";
import { abrirEnVentana, fmt, fmtJuego, NOMBRES_PERIODO, nombreCuarto, videoEl, cargarEnlazables, pintarEnlaces, activarAtajos } from "./video-comun.js";
import { idTecla, saltoFlecha, controlJKL } from "./video-teclas.js";
import { recortador } from "./video-recorte.js";
import { equiposDe } from "./video-equipos.js";

const EN_VENTANA = MODO === "nativo";
const fmtArchivo = (t) => { t = Math.floor(t || 0); const hh = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return `${hh ? hh + "h" : ""}${String(m).padStart(2, "0")}m${String(s).padStart(2, "0")}s`; };
const V = { docs: [], botones: [], eventos: [], cuartos: [], posiciones: new Map(), tGuardado: 0, video: null, filtro: "", sel: null, partido: null, jugadores: [], vinculo: { j1: "", j2: "", e1: "", e2: "", jugada: null }, cache: new Map(), aviso: "", orden: { col: "t", dir: 1 }, pendiente: null, ini: null, fin: null };

// ---- cuartos: el entrenador marca dónde empieza cada cuarto/prórroga y el cuarto de cada jugada se deduce de ahí ----
const cuartoEn = (t) => V.cuartos.filter((c) => c.t_video <= t + 0.5).pop()?.periodo ?? null;

/** Partido y jugadores de cada partido al que apunta el vídeo o alguna de sus marcas (la marca puede ir a otro partido). */
async function datosPartido(grupo_db, partido_id) {
  if (!grupo_db || !partido_id) return null;
  const k = `${grupo_db}|${partido_id}`;
  if (V.cache.has(k)) return V.cache.get(k);
  let r = null;
  try {
    const P = await invoke("leer_payload", { db: grupo_db });
    const partido = P.partidos.find((x) => String(x.partido_id) === String(partido_id));
    if (partido) r = { partido, jugadores: P.jugadores.filter((j) => j.equipo === partido.equipo_local || j.equipo === partido.equipo_visitante).sort((a, b) => a.equipo.localeCompare(b.equipo, "es") || a.jugador.localeCompare(b.jugador, "es")) };
  } catch { /* datos FEB no disponibles: el vídeo funciona sin vínculo */ }
  V.cache.set(k, r);
  return r;
}
const datosDe = (e) => V.cache.get(`${e.grupo_db || V.video.grupo_db}|${e.partido_id || V.video.partido_id}`) || null;
async function resolverPartido() {
  V.partido = null; V.jugadores = [];
  const v = V.video;
  const propio = await datosPartido(v.grupo_db, v.partido_id);
  if (propio) { V.partido = propio.partido; V.jugadores = propio.jugadores; }
  for (const e of V.eventos) if (e.partido_id && e.grupo_db) await datosPartido(e.grupo_db, e.partido_id);
}

export async function vistaEditor(root, id) {
  const videos = await invoke("listar_videos");
  const video = videos.find((v) => String(v.id) === String(id));
  if (!video) { location.replace("#/video?biblioteca=1"); return; }
  const clave = (v) => `${v?.id}|${v?.partido_id}|${v?.equipos}`; // otro partido u otros equipos: lo elegido antes ya no vale
  if (clave(V.video) !== clave(video)) Object.assign(V, { video, sel: null, pendiente: null, ini: null, fin: null, vinculo: { j1: "", j2: "", e1: "", e2: "", jugada: null }, filtro: "" });
  V.video = video;
  [V.botones, V.eventos, V.cuartos, V.docs, V.tGuardado] = await Promise.all([invoke("listar_botones"), invoke("listar_eventos", { videoId: video.id }), invoke("listar_cuartos", { videoId: video.id }), cargarEnlazables(), invoke("leer_estado_video", { videoId: video.id }).catch(() => 0)]);
  await resolverPartido();
  await cargarPosiciones();
  pintar(root);
  const t = Number(paramHash("t")) || (V.tGuardado > 1 ? V.tGuardado : 0); // #/video?v=ID&t=SEG: salta a la jugada; sin t, vuelve donde se dejó
  if (t > 0) { const el = root.querySelector("video"); if (el) { const ir = () => { el.currentTime = t; }; if (el.readyState >= 1) ir(); else el.addEventListener("loadedmetadata", ir, { once: true }); } }
}

async function cargarPosiciones() {
  V.posiciones = new Map();
  if (!V.video?.partido_id) return;
  V.posGlobal = new Map();
  try { for (const r of await invoke("listar_jugadores_propios")) if (r.posicion) V.posGlobal.set(String(r.jugador_id), r.posicion); } catch { /* sin posiciones de ficha */ }
  try { for (const r of await invoke("listar_posiciones", { partidoId: String(V.video.partido_id) })) V.posiciones.set(String(r.jugador_id), r.posicion); } catch { /* sin posiciones */ }
}
const POSICIONES = [["base", "Base"], ["escolta", "Escolta"], ["alero", "Alero"], ["ala-pivot", "Ala-pívot"], ["pivot", "Pívot"]];

/** Posición de cada jugador del partido, puesta a mano (sirve de filtro en las listas de reproducción). */
function dialogoPosiciones() {
  if (!V.partido) return;
  const cuerpo = h("div", { class: "nt-form" }, h("p", { text: "La posición se guarda en la ficha del jugador y vale para todos sus partidos. Si ya tiene una y la cambias aquí, el cambio es solo para este partido; «—» vuelve a la de la ficha. Se usa para filtrar las jugadas y las listas de reproducción." }),
    [V.partido.equipo_local, V.partido.equipo_visitante].map((eq) => h("div", null, h("b", { text: eq }),
      V.jugadores.filter((j) => j.equipo === eq).map((j) => h("div", { class: "vid-pos-fila" }, h("span", { text: `${j.dorsal ? "#" + j.dorsal + " " : ""}${j.jugador}` }),
        h("select", { "aria-label": `Posición de ${j.jugador}`, onchange: async (ev) => {
          await invoke("guardar_posicion", { partidoId: String(V.video.partido_id), jugadorId: String(j.jugador_id), posicion: ev.target.value || null });
          await cargarPosiciones(); S.data = null; d.close(); dialogoPosiciones(); } },
          h("option", { value: "", text: V.posGlobal.get(String(j.jugador_id)) ? `— (ficha: ${POSICIONES.find((x) => x[0] === V.posGlobal.get(String(j.jugador_id)))?.[1]})` : "—" }), POSICIONES.map(([k, t]) => h("option", { value: k, selected: (V.posiciones.get(String(j.jugador_id)) || V.posGlobal.get(String(j.jugador_id))) === k || null, text: t }))))))));
  const d = dialogo("Posiciones del partido", cuerpo, `${V.partido.equipo_local} – ${V.partido.equipo_visitante}`);
}

const claveJ = (j) => `${j.equipo}\x01${j.jugador}`;

function pintar(root) {
  const cab = h("div", { class: "vid-cab" }, h("a", { class: "btn peq", href: "#/video?biblioteca=1" }, "← Vídeos"), h("b", { class: "vid-h", text: V.video.titulo }),
    equiposDe(V.video).length ? h("span", { class: "vid-ayuda vid-estudiados", text: `Equipos estudiados: ${equiposDe(V.video).join(", ")}` }) : null,
    V.partido ? h("span", { class: "vid-ok", text: `${V.partido.equipo_local} – ${V.partido.equipo_visitante}` }) : null,
    V.partido ? h("button", { type: "button", class: "btn peq", onclick: dialogoPosiciones, title: "Base, escolta, alero, ala-pívot o pívot de cada jugador en este partido" }, "Posiciones") : null,
    h("a", { class: "btn peq", href: "#/video?lista=1" }, icono("play"), "Listas de reproducción"));

  const faltaAviso = V.video.existe === false ? h("div", { class: "vid-falta" }, h("span", { text: `No encuentro el archivo de este vídeo (${V.video.ruta}). Localízalo desde la lista de vídeos. Tus jugadas se conservan.` })) : null;
  const vid = videoEl(V.video, { controls: true });
  const tl = h("div", { class: "vid-tl", title: "Línea de tiempo" });
  const tabla = h("tbody");
  clearTimeout(V.avisoTimer); V.aviso = "";
  const avisoTxt = h("span");
  const aviso = h("p", { class: "vid-ayuda vid-aviso", hidden: true }, avisoTxt,
    h("button", { type: "button", class: "btn fantasma vid-aviso-x", "aria-label": "Cerrar aviso", onclick: () => decir("") }, icono("cerrar")));
  const decir = (txt) => { // el aviso se cierra solo a los 20 s o con la ✕
    clearTimeout(V.avisoTimer); V.aviso = txt; avisoTxt.textContent = txt; aviso.hidden = !txt;
    if (txt) V.avisoTimer = setTimeout(() => decir(""), 20000);
  };
  const guardar = async (e) => { await invoke("guardar_evento", { evento: { id: e.id, video_id: V.video.id, boton_id: e.boton_id, t_ini: e.t_ini, t_fin: e.t_fin, nota: e.nota, equipo: e.equipo, jugador: e.jugador, cuarto: e.cuarto, reloj_s: e.reloj_s, equipo_id: e.equipo_id || null, jugador_id: e.jugador_id || null,
    partido_id: e.partido_id || null, grupo_db: e.grupo_db || null, equipo2: e.equipo2 || null, equipo2_id: e.equipo2_id || null, jugador2: e.jugador2 || null, jugador2_id: e.jugador2_id || null, jugada_id: e.jugada_id || null } }); };

  let tramo = null; // jugada que se está reproduciendo: al llegar a su final, se pausa
  const reproducir = (ini, fin) => { tramo = { ini, fin }; vid.currentTime = ini; vid.play(); };
  const saltar = (e) => { V.ini = V.fin = null; V.sel = e.id; reproducir(e.t_ini, e.t_fin); pintarTabla(); recorte.pintar(); };
  vid.addEventListener("timeupdate", () => {
    if (!tramo) return;
    if (vid.currentTime < tramo.ini - 1 || vid.currentTime > tramo.fin + 1) tramo = null; // el usuario se ha ido a otro punto
    else if (vid.currentTime >= tramo.fin) { tramo = null; vid.pause(); }
  });
  const pintarTl = () => {
    const d = vid.duration || 0, pos = (t) => (d ? Math.min(100, (t / d) * 100) : 0);
    const seg = (ini, fin, props) => h("button", { type: "button", ...props, style: `left:${pos(ini)}%;width:${pos(fin) - pos(ini)}%;${props.style || ""}` });
    const cabezal = h("i", { class: "vid-cabezal" });
    tl._cabezal = cabezal;
    tl.replaceChildren(...V.cuartos.map((c) => h("i", { class: "vid-cuarto", style: `left:${pos(c.t_video)}%`, "data-n": nombreCuarto(c.periodo) })), ...V.eventos.map((e) => seg(e.t_ini, e.t_fin, { class: "vid-marca" + (V.sel === e.id ? " sel" : ""), style: `background:${e.color || "#888"}`, title: `${fmt(e.t_ini)}–${fmt(e.t_fin)} ${e.boton || ""}`, onclick: (ev) => { ev.stopPropagation(); saltar(e); } })),
      ...(V.ini != null ? [seg(V.ini, V.fin ?? Math.max(V.ini, vid.currentTime), { class: "vid-marca nueva", title: "Jugada sin guardar" })] : []), cabezal);
    moverCabezal();
  };
  const moverCabezal = () => { const c = tl._cabezal; if (c && vid.duration) c.style.left = `${Math.min(100, (vid.currentTime / vid.duration) * 100)}%`; };
  vid.addEventListener("timeupdate", moverCabezal);
  const aTiempo = (ev) => { const r = tl.getBoundingClientRect(); if (vid.duration) vid.currentTime = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * vid.duration; };
  tl.addEventListener("pointerdown", (ev) => { // arrastrar sobre la línea mueve el vídeo (scrubbing); una marca conserva su propio clic
    if (ev.target.closest(".vid-marca")) return;
    tl.setPointerCapture(ev.pointerId); tl.classList.add("arrastrando"); aTiempo(ev);
    const mover = (e) => aTiempo(e), soltar = () => { tl.classList.remove("arrastrando"); tl.removeEventListener("pointermove", mover); tl.removeEventListener("pointerup", soltar); };
    tl.addEventListener("pointermove", mover); tl.addEventListener("pointerup", soltar);
  });

  // ---- inicio y final marcados por el usuario ----
  const marcarInicio = () => { V.ini = vid.currentTime; if (V.fin != null && V.fin <= V.ini) V.fin = null; V.sel = null; recorte.pintar(); pintarTabla(); };
  const marcarFin = () => {
    if (V.ini == null || vid.currentTime <= V.ini) { decir("Marca primero el inicio (tecla I) en un punto anterior del vídeo."); return; }
    V.fin = vid.currentTime; vid.pause(); decir(""); recorte.pintar(); pintarTl();
  };
  const descartar = () => { V.ini = V.fin = null; recorte.pintar(); pintarTl(); };

  // Un recorte puede ir a 1-2 equipos y 1-2 jugadores del partido al que apunta (por defecto, el del vídeo).
  const selJugador = (valor, onCambio, vacio = "Jugador", d = { partido: V.partido, jugadores: V.jugadores }) => {
    const equipos = d?.partido ? [d.partido.equipo_local, d.partido.equipo_visitante] : [];
    return h("select", { class: "vid-jug", "aria-label": vacio, onchange: (ev) => onCambio(ev.target.value) }, h("option", { value: "", text: vacio }),
      equipos.map((eq) => h("optgroup", { label: eq }, (d?.jugadores || []).filter((j) => j.equipo === eq).map((j) => h("option", { value: claveJ(j), selected: claveJ(j) === valor || null, text: `${j.dorsal ? "#" + j.dorsal + " " : ""}${j.jugador}` })))));
  };
  const selEquipo = (valor, onCambio, vacio = "Equipo", d = { partido: V.partido }) => h("select", { class: "vid-jug", "aria-label": vacio, onchange: (ev) => onCambio(ev.target.value) },
    h("option", { value: "", text: vacio }), (d?.partido ? [d.partido.equipo_local, d.partido.equipo_visitante] : []).map((eq) => h("option", { value: eq, selected: eq === valor || null, text: eq })));
  const idEquipo = (eq, d) => { const x = (d?.jugadores || []).find((j) => j.equipo === eq); return x?.equipo_id || null; };
  // Aplica a `o` (marca o vínculo de «las siguientes») un jugador y asegura que su equipo esté entre los dos equipos.
  const ponerJugador = (o, n, clave, d) => {
    const [eq, ju] = clave ? clave.split("\x01") : [null, null]; const j = clave && (d?.jugadores || []).find((x) => claveJ(x) === clave);
    const suf = n === 1 ? "" : "2"; o["jugador" + suf] = ju; o["jugador" + suf + "_id"] = j?.jugador_id || null;
    if (eq && o.equipo !== eq && o.equipo2 !== eq) { const k = !o.equipo ? "equipo" : !o.equipo2 ? "equipo2" : null; if (k) { o[k] = eq; o[k + "_id"] = idEquipo(eq, d); } }
  };
  const ponerEquipo = (o, n, eq, d) => { const k = n === 1 ? "equipo" : "equipo2"; o[k] = eq || null; o[k + "_id"] = eq ? idEquipo(eq, d) : null; };

  // enlaces a notas y jugadas del Playbook citadas en la nota de la marca: se pueden abrir con un clic
  const enlacesDe = (e) => { const caja = h("div", { class: "vid-enls" }); pintarEnlaces(caja, V.docs, e.nota, EN_VENTANA); return caja; };
  const botonEnlace = (e, nota, tipo, ico, ayuda) => h("button", { type: "button", class: "btn fantasma vid-b", title: ayuda, "aria-label": ayuda, onclick: async () => {
    const m = await elegirDocumento({ tipos: [tipo], inicial: tipo === "jugada" ? { equipo: e.equipo || "", jugador: e.jugador || "" } : null }); if (!m) return;
    nota.value = `${nota.value} ${m}`.trim(); e.nota = nota.value; const mj = tipo === "jugada" && m.match(/^\[\[táctica:([^|\]]+)/); if (mj) e.jugada_id = mj[1]; await guardar(e); const caja = nota.closest("td")?.querySelector(".vid-enls"); if (caja) pintarEnlaces(caja, V.docs, e.nota, EN_VENTANA); } }, icono(ico));

  /** Estadísticas del jugador en otra ventana, para analizarlas al lado del vídeo. */
  const botonStats = (clave, db) => (EN_VENTANA && clave && db ? h("button", { type: "button", class: "btn fantasma vid-b", title: "Ver sus estadísticas en otra ventana", "aria-label": "Estadísticas en otra ventana",
    onclick: () => { const [eq, ju] = clave.split("\x01"); const q = new URLSearchParams({ db, ju: jugadorKey(ju, eq) }); abrirEnVentana(`#/jugadores?${q}`, `${ju} · estadísticas`); } }, icono("estadisticas")) : null);
  // El jugador puede ser de cualquiera de los dos equipos: la clave sale de la lista del partido, no de `e.equipo`.
  const claveDe = (e, n, d) => { const nom = e["jugador" + (n === 1 ? "" : "2")], id = e["jugador" + (n === 1 ? "" : "2") + "_id"]; if (!nom) return "";
    const j = (d?.jugadores || []).find((x) => (id && String(x.jugador_id) === String(id)) || x.jugador === nom); return j ? claveJ(j) : ""; };
  const vinculosFila = (e) => {
    const d = datosDe(e) || { partido: V.partido, jugadores: V.jugadores };
    const cambiar = async () => { await guardar(e); pintarTabla(); };
    return h("div", { class: "vid-vinc-g" },
      h("button", { type: "button", class: "btn fantasma vid-b vid-part", title: "Partido de esta jugada: pulsa para cambiarlo", onclick: () => elegirPartido(e) }, icono("enlace"), d.partido ? d.partido.equipo_local + " – " + d.partido.equipo_visitante : "Partido"),
      h("div", { class: "vid-j-stats" }, selJugador(claveDe(e, 1, d), async (c) => { ponerJugador(e, 1, c, d); await cambiar(); }, "Jugador 1", d), botonStats(claveDe(e, 1, d), e.grupo_db || V.video.grupo_db)),
      h("div", { class: "vid-j-stats" }, selJugador(claveDe(e, 2, d), async (c) => { ponerJugador(e, 2, c, d); await cambiar(); }, "Jugador 2", d), botonStats(claveDe(e, 2, d), e.grupo_db || V.video.grupo_db)),
      selEquipo(e.equipo, async (v) => { ponerEquipo(e, 1, v, d); await cambiar(); }, "Equipo 1", d),
      selEquipo(e.equipo2, async (v) => { ponerEquipo(e, 2, v, d); await cambiar(); }, "Equipo 2", d));
  };
  // Cambia el partido de una jugada: grupo y partido de entre los descargados. Los jugadores y equipos ya puestos se quitan (eran de otro partido).
  const elegirPartido = async (e) => {
    const grupos = await invoke("listar_grupos"); const sg = h("select", { "aria-label": "Grupo" }, h("option", { value: "", text: "Grupo…" }), grupos.map((g) => h("option", { value: g.db, selected: g.db === (e.grupo_db || V.video.grupo_db) || null, text: `${g.temporada} · ${g.grupo}` })));
    const sp = h("select", { "aria-label": "Partido" }); const cuerpo = h("div", { class: "nt-form" }, sg, sp);
    const pintarP = async () => { sp.replaceChildren(h("option", { value: "", text: "Partido…" })); if (!sg.value) return;
      const P = await invoke("leer_payload", { db: sg.value }); sp.replaceChildren(h("option", { value: "", text: "Partido…" }), ...P.partidos.slice().sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "")).map((p) => h("option", { value: p.partido_id, selected: String(p.partido_id) === String(e.partido_id || V.video.partido_id) || null, text: `${(p.fecha || "").slice(0, 10)} · ${p.equipo_local} – ${p.equipo_visitante}` }))); };
    sg.addEventListener("change", pintarP); await pintarP();
    const dlg = dialogo("Partido de la jugada", cuerpo);
    cuerpo.append(h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn primario", onclick: async () => {
      if (!sg.value || !sp.value) return; dlg.close();
      Object.assign(e, { grupo_db: sg.value, partido_id: String(sp.value), equipo: null, equipo_id: null, equipo2: null, equipo2_id: null, jugador: null, jugador_id: null, jugador2: null, jugador2_id: null });
      await datosPartido(e.grupo_db, e.partido_id); await guardar(e); pintarTabla(); } }, "Usar este partido")));
  };

  const fila = (e, i) => {
    const nota = h("textarea", { rows: 1, placeholder: "¿Por qué lo marcas?", onchange: async () => { e.nota = nota.value; await guardar(e); const caja = nota.closest("td")?.querySelector(".vid-enls"); if (caja) pintarEnlaces(caja, V.docs, e.nota, EN_VENTANA); if (e.nota.trim() && V.pendiente === e.id) { V.pendiente = null; pintarTabla(); } },
      onkeydown: (ev) => { if (ev.key === "Escape" || (ev.key === "Enter" && !ev.shiftKey)) { ev.preventDefault(); nota.blur(); } } }, e.nota || "");
    const cuarto = h("select", { class: "vid-juego", "aria-label": "Cuarto", title: "Cuarto o prórroga de la jugada", onchange: async (ev) => { e.cuarto = ev.target.value ? Number(ev.target.value) : null; await guardar(e); } },
      h("option", { value: "", text: "—" }), NOMBRES_PERIODO.map(([k, t]) => h("option", { value: k, selected: e.cuarto === k || null, text: nombreCuarto(k) + " · " + t })));
    return h("tr", { class: V.sel === e.id ? "sel" : "", "data-id": e.id, onclick: (ev) => { if (!ev.target.closest("button,a,select,input,textarea") && V.sel !== e.id) saltar(e); } },
      h("td", { text: i + 1 }),
      h("td", null, h("button", { type: "button", class: "vid-t", onclick: () => saltar(e) }, icono("play"), `${fmt(e.t_ini)}–${fmt(e.t_fin)}`)),
      h("td", null, cuarto),
      h("td", null, h("select", { class: "vid-chip", style: `background:${e.color || "#888"}`, "aria-label": "Etiqueta", onchange: async (ev) => { const b = V.botones.find((x) => String(x.id) === ev.target.value); Object.assign(e, { boton_id: b?.id ?? null, boton: b?.nombre ?? null, color: b?.color ?? null }); await guardar(e); pintarTabla(); } },
        h("option", { value: "", text: "Sin etiqueta" }), V.botones.map((b) => h("option", { value: b.id, selected: b.id === e.boton_id || null, text: b.nombre })))),
      V.partido ? h("td", { class: "vid-vinc" }, vinculosFila(e)) : null,
      h("td", { class: "vid-nota" }, h("div", { class: "vid-nota-fila" }, nota, botonEnlace(e, nota, "jugada", "tactica", "Enlazar una táctica del Playbook en la nota de esta marca"), botonEnlace(e, nota, "nota", "notas", "Enlazar una nota en la nota de esta marca")), enlacesDe(e)),
      h("td", null, h("button", { type: "button", class: "btn fantasma", "aria-label": "Borrar jugada", onclick: async () => { await invoke("borrar_evento", { id: e.id }); V.eventos = V.eventos.filter((x) => x.id !== e.id); if (V.sel === e.id) V.sel = null; pintarTabla(); recorte.pintar(); } }, icono("cerrar"))));
  };
  const cuenta = h("b");
  const COLS = [["n", "#"], ["t", "Vídeo"], ["juego", "Cuarto"], ["boton", "Etiqueta"], V.partido ? ["jugador", "Vínculos"] : null, ["nota", "Nota"]].filter(Boolean);
  const coll = new Intl.Collator("es", { sensitivity: "base", numeric: true });
  const clave = (e, c) => c === "t" || c === "n" ? e.t_ini : c === "juego" ? (e.cuarto ?? Infinity) : (e[c] || "");
  const ordenar = (ev) => {
    const { col, dir } = V.orden;
    return ev.slice().sort((a, b) => { const x = clave(a, col), y = clave(b, col); return dir * (typeof x === "number" ? x - y : coll.compare(x, y)); });
  };
  const cabecera = h("tr");
  const pintarCabecera = () => cabecera.replaceChildren(...COLS.map(([c, t]) => h("th", { class: "ord", "aria-sort": V.orden.col === c ? (V.orden.dir > 0 ? "ascending" : "descending") : "none",
    onclick: () => { V.orden = { col: c, dir: V.orden.col === c ? -V.orden.dir : 1 }; pintarTabla(); }, text: t + (V.orden.col === c ? (V.orden.dir > 0 ? " ▲" : " ▼") : "") }), h("th")));
  const pintarTabla = () => {
    let ev = ordenar(V.eventos.filter((e) => !V.filtro || String(e.boton_id) === V.filtro));
    const pend = V.pendiente && ev.find((e) => e.id === V.pendiente && !(e.nota || "").trim());
    if (pend) ev = [pend, ...ev.filter((e) => e !== pend)]; // la marca por rellenar siempre arriba, junto al vídeo
    else V.pendiente = null;
    cuenta.textContent = `Jugadas guardadas (${V.eventos.length})`;
    pintarCabecera();
    tabla.replaceChildren(...(ev.length ? ev.map((e) => fila(e, V.eventos.indexOf(e))) : [h("tr", null, h("td", { colspan: 7, class: "vid-vacio", text: "Sin jugadas todavía. Marca inicio (I) y fin (O) y elige una etiqueta, o pulsa directamente un botón mientras ves el partido." }))]));
    pintarTl();
  };

  // Guarda una jugada con la etiqueta `b` (o sin etiqueta). Con inicio marcado usa ese tramo; si no, «antes/después» del botón.
  // «Vincular las siguientes marcas»: equipos, jugadores y jugada elegidos se aplican a cada marca nueva.
  const aplicarVinculo = (ev) => {
    const d = { partido: V.partido, jugadores: V.jugadores }, v = V.vinculo;
    if (v.e1) ponerEquipo(ev, 1, v.e1, d); if (v.e2) ponerEquipo(ev, 2, v.e2, d);
    if (v.j1) ponerJugador(ev, 1, v.j1, d); if (v.j2) ponerJugador(ev, 2, v.j2, d);
    if (v.jugada) { ev.jugada_id = v.jugada.id; ev.nota = `[[táctica:${v.jugada.id}|${v.jugada.titulo.replace(/[\[\]|]/g, "")}]]`; }
  };
  const marcar = async (b) => {
    vid.pause(); // al registrar un momento, el vídeo se detiene para poder escribir la nota
    tramo = null;
    const t = vid.currentTime, propio = V.ini != null;
    const t_ini = propio ? V.ini : Math.max(0, t - (b?.pre_s ?? 5));
    const t_fin = propio ? (V.fin ?? (t > V.ini ? t : V.ini + (b?.post_s ?? 5))) : t + (b?.post_s ?? 5);
    const ev = { video_id: V.video.id, boton_id: b?.id ?? null, t_ini, t_fin, nota: "", equipo: null, jugador: null, cuarto: cuartoEn(propio ? t_ini : t), reloj_s: null };
    ev.partido_id = V.video.partido_id ? String(V.video.partido_id) : null; ev.grupo_db = V.video.grupo_db || null;
    if (V.partido) aplicarVinculo(ev);
    ev.id = await invoke("guardar_evento", { evento: ev });
    ev.boton = b?.nombre ?? null; ev.color = b?.color ?? null;
    V.eventos.push(ev); V.eventos.sort((a, c) => a.t_ini - c.t_ini); V.sel = ev.id; V.pendiente = ev.id; V.ini = V.fin = null;
    pintarTabla(); recorte.pintar();
    document.querySelector(".vid-tabla")?.scrollTo(0, 0);
    document.querySelector(`tr[data-id="${ev.id}"] textarea`)?.focus(); // escribir el porqué de inmediato (Enter/Esc vuelve a los atajos)
  };

  const recorte = recortador(vid, {
    objetivo: () => { if (V.ini != null) return { nueva: true, ini: V.ini, fin: V.fin }; const e = V.eventos.find((x) => x.id === V.sel); return e ? { nueva: false, id: e.id, ini: e.t_ini, fin: e.t_fin, nombre: e.boton || "Sin etiqueta" } : null; },
    mover: (ini, fin) => { tramo = null; if (V.ini != null) { V.ini = ini; V.fin = fin; } else { const e = V.eventos.find((x) => x.id === V.sel); if (e) { e.t_ini = ini; e.t_fin = fin; } } pintarTl(); },
    soltar: async () => { if (V.ini != null) return; const e = V.eventos.find((x) => x.id === V.sel); if (e) { await guardar(e); V.eventos.sort((a, c) => a.t_ini - c.t_ini); pintarTabla(); } },
    inicio: marcarInicio, fin: marcarFin, descartar, reproducir, guardarSinEtiqueta: () => marcar(null),
    cerrar: () => { V.sel = null; tramo = null; pintarTabla(); recorte.pintar(); },
  });

  let capturando = false; // antirrebote: una pulsación = una captura
  const capturar = async () => {
    if (capturando) return; capturando = true; setTimeout(() => { capturando = false; }, 1200);
    if (!vid.videoWidth) { decir("El vídeo aún no está cargado."); return; }
    const c = document.createElement("canvas"); c.width = vid.videoWidth; c.height = vid.videoHeight;
    try {
      c.getContext("2d").drawImage(vid, 0, 0);
      const p = V.partido;
      const base = p ? `${p.equipo_local} vs ${p.equipo_visitante}_${(p.fecha || "").slice(0, 10)}` : V.video.titulo;
      const ruta = await invoke("guardar_captura", { nombre: `${base}_${fmtArchivo(vid.currentTime)}`, pngBase64: c.toDataURL("image/png") });
      decir(`Captura guardada: ${ruta}`);
    } catch (err) { decir(`No se pudo capturar: ${err?.message || err}`); }
  };

  const panelVinculo = () => {
    const d = { partido: V.partido, jugadores: V.jugadores }, v = V.vinculo, caja = h("div", { class: "vid-activo" });
    const pintarV = () => caja.replaceChildren(h("label", { text: "Vincular las siguientes marcas a" }),
      h("div", { class: "vid-vinc-g" }, h("div", { class: "vid-j-stats" }, selJugador(v.j1, (c) => { v.j1 = c; pintarV(); }, "Jugador 1", d), botonStats(v.j1, V.video.grupo_db)), h("div", { class: "vid-j-stats" }, selJugador(v.j2, (c) => { v.j2 = c; pintarV(); }, "Jugador 2", d), botonStats(v.j2, V.video.grupo_db)),
        selEquipo(v.e1, (c) => { v.e1 = c; }, "Equipo 1", d), selEquipo(v.e2, (c) => { v.e2 = c; }, "Equipo 2", d)),
      h("div", { class: "vid-vinc-j" }, h("button", { type: "button", class: "btn fantasma vid-b", onclick: async () => {
        const m = await elegirDocumento({ tipos: ["jugada"], inicial: { equipo: v.e1 ? v.e1 : "", jugador: v.j1 ? v.j1.split("\x01")[0] : "" } }); const mj = m && m.match(/^\[\[táctica:([^|\]]+)\|(.*)\]\]$/);
        if (mj) { v.jugada = { id: mj[1], titulo: mj[2] }; pintarV(); } } }, icono("tactica"), "Táctica…"),
        v.jugada ? h("span", { class: "vid-chip-s" }, v.jugada.titulo, h("button", { type: "button", "aria-label": "Quitar", onclick: () => { v.jugada = null; pintarV(); } }, icono("cerrar"))) : null));
    pintarV(); return caja;
  };

  // ---- panel derecho: botones de marcado agrupados por categoría ----
  const cats = [...new Set(V.botones.map((b) => b.categoria || ""))];
  const panelBotones = h("div", { class: "vid-panel" },
    V.partido ? panelVinculo() : null,
    cats.map((cat) => h("div", { class: "vid-cat" }, cat ? h("div", { class: "vid-cat-t", text: cat }) : null,
      h("div", { class: "vid-botones" }, V.botones.filter((b) => (b.categoria || "") === cat).map((b) =>
        h("button", { type: "button", class: "vid-btn", style: `--c:${b.color}`, onclick: () => marcar(b) }, h("span", { text: b.nombre }), b.atajo ? h("kbd", { text: b.atajo }) : null))))),
    !V.botones.length ? h("p", { class: "vid-vacio", text: "No hay botones. Créalos en Ajustes → Botones de vídeo." }) : null);

  // ---- cuartos del partido ----
  const selP = h("select", { "aria-label": "Cuarto o prórroga" }, NOMBRES_PERIODO.map(([k, t]) => h("option", { value: k, text: t })));
  const irA = h("select", { "aria-label": "Ir al inicio de un cuarto", onchange: (ev) => { const c = V.cuartos.find((x) => String(x.periodo) === ev.target.value); if (c) { tramo = null; vid.currentTime = c.t_video; } ev.target.value = ""; } });
  const pintarCuartos = () => {
    irA.replaceChildren(h("option", { value: "", text: V.cuartos.length ? "Ir a…" : "Sin marcar" }), ...V.cuartos.map((c) => h("option", { value: c.periodo, text: `${NOMBRES_PERIODO.find((x) => x[0] === c.periodo)?.[1] ?? c.periodo} · ${fmt(c.t_video)}` })));
    chips.replaceChildren(...V.cuartos.map((c) => h("span", { class: "vid-chip-s", title: "Inicio marcado" }, `${nombreCuarto(c.periodo)} ${fmt(c.t_video)}`,
      h("button", { type: "button", "aria-label": "Quitar", onclick: async () => { await invoke("borrar_cuarto", { videoId: V.video.id, periodo: c.periodo }); V.cuartos = V.cuartos.filter((x) => x !== c); pintarCuartos(); } }, icono("cerrar")))));
  };
  const chips = h("span", { class: "vid-sincros" });
  const marcarCuarto = async () => {
    const periodo = Number(selP.value);
    await invoke("guardar_cuarto", { videoId: V.video.id, periodo, tVideo: vid.currentTime });
    V.cuartos = await invoke("listar_cuartos", { videoId: V.video.id }); pintarCuartos();
    const sig = NOMBRES_PERIODO.find((x) => x[0] === periodo + 1); if (sig) selP.value = String(sig[0]);
    decir(`Inicio de ${NOMBRES_PERIODO.find((x) => x[0] === periodo)[1].toLowerCase()} marcado en ${fmt(vid.currentTime)}.`);
  };
  vid.addEventListener("loadedmetadata", pintarTl);

  const barraReloj = h("div", { class: "vid-reloj-barra" }, h("b", { text: "Cuartos" }), selP,
    h("button", { type: "button", class: "btn", onclick: marcarCuarto, title: "Marca que el cuarto elegido empieza en este instante del vídeo" }, "Marcar inicio aquí"), irA, chips,
    h("button", { type: "button", class: "btn vid-cam", onclick: capturar, title: "Capturar imagen del vídeo (tecla C)", "aria-label": "Capturar imagen del vídeo" }, icono("camara")));

  const filtro = h("select", { onchange: (e) => { V.filtro = e.target.value; pintarTabla(); } },
    h("option", { value: "", text: "Todas las jugadas" }), V.botones.map((b) => h("option", { value: b.id, selected: String(b.id) === V.filtro || null, text: b.nombre })));

  const jkl = controlJKL(vid);
  /** Controles flotantes translúcidos sobre el vídeo (aparecen al mover el ratón): código de tiempo, fotograma, reproducir y velocidad. */
  const envolverHud = (v) => {
    const tc = h("output", { class: "hud-tc", "aria-label": "Tiempo" });
    const pintarTc = () => { tc.textContent = `${fmt(v.currentTime)} / ${fmt(v.duration || 0)}`; };
    const play = h("button", { type: "button", class: "btn fantasma", "aria-label": "Reproducir o pausar", onclick: () => { jkl.parar(); v.paused ? v.play() : v.pause(); } }, icono("play"));
    const paso = (d) => h("button", { type: "button", class: "btn fantasma", title: d < 0 ? "Fotograma anterior (←)" : "Fotograma siguiente (→)", onclick: () => { jkl.parar(); v.pause(); v.currentTime = Math.max(0, v.currentTime + d / 30); } }, icono(d < 0 ? "fotAnterior" : "fotSiguiente"));
    const vel = h("select", { "aria-label": "Velocidad", onchange: (e) => { v.playbackRate = Number(e.target.value); } }, [0.25, 0.5, 1, 1.5, 2].map((x) => h("option", { value: x, selected: x === 1 || null }, `${x}×`)));
    v.addEventListener("timeupdate", pintarTc); v.addEventListener("loadedmetadata", pintarTc);
    v.addEventListener("play", () => { play.replaceChildren(icono("pausa")); }); v.addEventListener("pause", () => { play.replaceChildren(icono("play")); });
    const caja = h("div", { class: "vid-wrap" }, v, h("div", { class: "hud vid-hud" }, paso(-1), play, paso(1), tc, vel));
    let tm = 0; caja.addEventListener("pointermove", () => { caja.classList.add("activo"); clearTimeout(tm); tm = setTimeout(() => caja.classList.remove("activo"), 2200); });
    return caja;
  };
  const teclas = (ev) => {
    if (ev.key === " ") { ev.preventDefault(); jkl.parar(); vid.paused ? vid.play() : vid.pause(); return; }
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); jkl.parar(); saltoFlecha(vid, ev); return; }
    if (ev.key === "Escape") { if (V.ini != null) descartar(); return; }
    const id = idTecla(ev);
    if (id && jkl.tecla(id)) { ev.preventDefault(); return; }
    if (id === "I") { marcarInicio(); return; }
    if (id === "O") { marcarFin(); return; }
    if (id === "C") { capturar(); return; }
    const b = id && V.botones.find((x) => x.atajo === id);
    if (b) { ev.preventDefault(); marcar(b); }
  };
  const guardarPos = () => { if (vid.currentTime > 0.5) invoke("guardar_estado_video", { videoId: V.video.id, t: vid.currentTime }).catch(() => {}); };
  let ultimoGuardado = 0;
  vid.addEventListener("timeupdate", () => { const n = Date.now(); if (n - ultimoGuardado > 2000) { ultimoGuardado = n; guardarPos(); } });
  vid.addEventListener("pause", guardarPos);
  activarAtajos(teclas, vid, guardarPos);
  vid.addEventListener("timeupdate", () => { recorte.cursor(); if (V.ini != null && V.fin == null) pintarTl(); });
  vid.addEventListener("loadedmetadata", () => { recorte.pintar(); if (!V.video.duracion && vid.duration) { V.video.duracion = vid.duration; invoke("actualizar_video", { id: V.video.id, datos: { duracion: vid.duration } }).catch(() => {}); } });

  root.replaceChildren(cab,
    h("div", { class: "vid-main" },
      h("div", { class: "vid-izq" }, faltaAviso, envolverHud(vid), tl, recorte.el, barraReloj, aviso),
      panelBotones),
    h("div", { class: "card vid-reg" }, h("div", { class: "vid-der-cab" }, cuenta, filtro),
      h("div", { class: "vid-tabla" }, h("table", null,
        h("thead", null, cabecera), tabla))));
  pintarTabla(); pintarCuartos(); recorte.pintar();
}
