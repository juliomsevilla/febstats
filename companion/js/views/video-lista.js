// Listas de reproducción: las jugadas guardadas de todos los vídeos, filtradas (p. ej. todos los pick and roll),
// reproducidas una tras otra saltando entre archivos.
import { h, vacioMsg, icono } from "../util.js";
import { invoke, urlVideo } from "../api.js";
import { fmt, fmtJuego, videoEl, activarAtajos, cargarEnlazables, sistemasDe } from "./video-comun.js";
import { dialogoExportar } from "./video-exportar.js";
import { MODO, escuchar } from "../api.js";
import { payloadDe } from "./video-portada.js";
import { abrirEnVentana } from "./video-comun.js";
import { fechaCorta } from "../util.js";
import { equiposDe } from "./video-equipos.js";
import { RESULTADOS, claveResultado } from "./video-marcado.js";

// En cada desplegable se pueden marcar varias opciones; sin ninguna marcada, valen todas.
const F = { etiquetas: new Set(), equipos: new Set(), partidos: new Set(), jugadores: new Set(), posiciones: new Set(), jugadas: new Set(), resultados: new Set(), texto: "", seguido: true, repetir: false };
let abierto = "";
const plegar = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export async function vistaLista(root) {
  const [videos, primeras, docs] = await Promise.all([invoke("listar_videos"), invoke("listar_marcas"), cargarEnlazables()]);
  let marcas = primeras;
  const jugadas = new Map(docs.filter((d) => d.tipo === "jugada").map((d) => [d.id, d.titulo]));
  const POS = { base: "Base", escolta: "Escolta", alero: "Alero", "ala-pivot": "Ala-pívot", pivot: "Pívot" };
  const porId = new Map(videos.map((v) => [v.id, v]));
  const disponible = (m) => porId.get(m.video_id)?.existe !== false;
  const cab = h("div", { class: "vid-cab" }, h("a", { class: "btn peq", href: "#/video?biblioteca=1" }, "← Vídeos"), h("b", { class: "vid-h", text: "Crear lista de reproducción" }));
  if (window.__quitarAtajos) window.__quitarAtajos();
  if (!marcas.length) { root.replaceChildren(cab, vacioMsg("Aún no hay recortes", "Abre un vídeo y guarda jugadas: aparecerán aquí para verlas todas seguidas.")); return; }

  let lista = [], actual = null;
  const vid = videoEl(porId.get(marcas[0].video_id), { controls: true });
  vid.removeAttribute("src");
  const ficha = h("div", { class: "vlis-ficha" });
  const ol = h("ol", { class: "vlis-items" });
  const cuenta = h("b");

  const reproducir = (m) => {
    actual = m;
    const v = porId.get(m.video_id);
    const empezar = () => { if (actual !== m) return; vid.currentTime = m.t_ini; vid.play().catch(() => {}); };
    if (vid.dataset.id !== String(v.id)) { vid.pause(); vid.dataset.id = String(v.id); vid.addEventListener("loadedmetadata", empezar, { once: true }); vid.src = urlVideo(v); }
    else if (vid.readyState >= 1) empezar(); else vid.addEventListener("loadedmetadata", empezar, { once: true });
    marcarActual();
  };
  /** Avanza `d` puestos saltando las jugadas cuyo archivo no está. */
  const mover = (d) => {
    const posibles = lista.filter(disponible); if (!posibles.length) return;
    let i = posibles.findIndex((m) => m.id === actual?.id);
    i = i < 0 ? 0 : i + d;
    if (i >= posibles.length) { if (!F.repetir) { vid.pause(); return; } i = 0; }
    reproducir(posibles[Math.max(0, i)]);
  };
  let terminada = null; // evita avanzar dos veces por la misma jugada (timeupdate + ended)
  const acabar = () => {
    const m = actual; if (!m || terminada === m) return;
    terminada = m;
    if (F.seguido) mover(1); else vid.pause();
  };
  vid.addEventListener("timeupdate", () => { const m = actual; if (!m || vid.dataset.id !== String(m.video_id) || vid.seeking || vid.readyState < 2) return;
    if (vid.currentTime < m.t_fin) { if (terminada === m && vid.currentTime < m.t_fin - 0.3) terminada = null; } else if (!vid.paused) acabar(); });
  vid.addEventListener("ended", acabar);
  vid.addEventListener("error", () => { if (actual) ficha.replaceChildren(h("p", { class: "vid-falta", text: `No se puede reproducir «${actual.video}».` })); });

  const ajustar = (m) => { vid.pause(); abrirEnVentana(`#/video?v=${m.video_id}&m=${m.id}&solo=1`, `Ajustar recorte · ${m.video}`); };

  const marcarActual = () => {
    ol.querySelectorAll("li").forEach((li) => li.classList.toggle("sel", li.dataset.id === String(actual?.id)));
    ol.querySelector("li.sel")?.scrollIntoView({ block: "nearest" });
    const m = actual && lista.find((x) => x.id === actual.id);
    ficha.replaceChildren(...(m ? [h("div", { class: "vlis-tit" }, h("span", { class: "vid-chip", style: `background:${m.color || "#888"}`, text: m.boton || "Sin etiqueta" }),
      h("b", { text: [m.jugador, m.equipo].filter(Boolean).join(" · ") || m.video }), MODO === "nativo" ? h("button", { type: "button", class: "btn peq", title: "Abre el vídeo en otra ventana; al cerrarla se actualiza la lista", onclick: () => ajustar(m) }, icono("tijeras"), "Ajustar recorte") : null,
        h("a", { class: "btn peq fantasma", href: `#/video?v=${m.video_id}&t=${Math.floor(m.t_ini)}` }, "Abrir en el editor")),
      h("p", { class: "vid-ayuda", text: [m.video, `${fmt(m.t_ini)}–${fmt(m.t_fin)}`, fmtJuego(m.cuarto, m.reloj_s)].filter(Boolean).join(" · ") }),
      m.nota ? h("p", { class: "vlis-nota", text: m.nota }) : null].filter(Boolean) : []));
  };

  // Partido de cada jugada (o su vídeo, si no está vinculado a ninguno), quién lo juega y de qué equipo es cada jugador.
  const fuenteDe = (m) => (m.partido_marca ? `p:${m.partido_marca}` : `v:${m.video_id}`);
  const estudiados = (m) => equiposDe(porId.get(m.video_id));
  const fuentes = new Map();
  const cargarFuentes = async () => {
    fuentes.clear();
    for (const m of marcas) {
      const k = fuenteDe(m);
      if (fuentes.has(k)) continue;
      const P = m.partido_marca ? await payloadDe(m.grupo_db || porId.get(m.video_id)?.grupo_db) : null;
      const p = P?.partidos.find((x) => String(x.partido_id) === String(m.partido_marca));
      const juegan = new Set(p ? [p.equipo_local, p.equipo_visitante] : []);
      const equipoDe = new Map((p ? P.jugadores : []).filter((j) => juegan.has(j.equipo)).flatMap((j) => [[String(j.jugador_id), j.equipo], [j.jugador, j.equipo]]));
      fuentes.set(k, p ? { texto: `${fechaCorta(p.fecha)} · ${p.equipo_local} – ${p.equipo_visitante}`, orden: p.fecha || "", juegan, equipoDe }
        : { texto: m.video, orden: "", juegan, equipoDe });
    }
  };
  /** Jugadas de los vídeos que estudian alguno de los equipos elegidos. */
  const delEquipo = () => marcas.filter((m) => !F.equipos.size || estudiados(m).some((e) => F.equipos.has(e)));
  /** Partidos (o vídeos sueltos) que se pueden elegir: con equipo marcado, los que ese equipo juega. */
  const partidosPosibles = () => [...new Set(delEquipo().map(fuenteDe))].map((k) => [k, fuentes.get(k)])
    .filter(([, f]) => !F.equipos.size || !f.juegan.size || [...F.equipos].some((e) => f.juegan.has(e)))
    .sort((a, b) => b[1].orden.localeCompare(a[1].orden) || a[1].texto.localeCompare(b[1].texto, "es"));
  const enPartidos = () => delEquipo().filter((m) => !F.partidos.size || F.partidos.has(fuenteDe(m)));
  // jugador y posición se identifican por el id de la FEB; con equipo marcado solo cuentan los jugadores de ese equipo
  const jugadoresDe = (m) => [[m.jugador, m.jugador_id, m.posicion], [m.jugador2, m.jugador2_id, m.posicion2]].filter((j) => j[0])
    .map(([nombre, id, posicion]) => ({ clave: String(id || nombre), nombre, posicion, equipo: fuentes.get(fuenteDe(m))?.equipoDe.get(String(id || nombre)) }))
    .filter((j) => !F.equipos.size || F.equipos.has(j.equipo));
  const porJugador = (m) => (!F.jugadores.size && !F.posiciones.size)
    || jugadoresDe(m).some((j) => (!F.jugadores.size || F.jugadores.has(j.clave)) && (!F.posiciones.size || F.posiciones.has(j.posicion)));

  // las etiquetas cuentan solo los recortes que dejan los filtros de arriba; una marcada sigue visible aunque se quede en 0, para poder quitarla
  const pintarChips = (previas) => {
    const etiquetas = new Map();
    for (const m of marcas) {
      const k = m.boton_id ?? 0;
      if (!etiquetas.has(k)) etiquetas.set(k, { nombre: m.boton || "Sin etiqueta", color: m.color || "#888", n: 0 });
    }
    for (const m of previas) etiquetas.get(m.boton_id ?? 0).n++;
    for (const k of F.etiquetas) if (!etiquetas.has(k)) F.etiquetas.delete(k);
    chips.replaceChildren(...[...etiquetas].filter(([k, e]) => e.n || F.etiquetas.has(k)).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, "es")).map(([k, e]) =>
      h("button", { type: "button", class: "vlis-chip", style: `--c:${e.color}`, "aria-pressed": String(F.etiquetas.has(k)), onclick: () => { F.etiquetas.has(k) ? F.etiquetas.delete(k) : F.etiquetas.add(k); filtrar(); } }, `${e.nombre} (${e.n})`)));
  };

  const filtrar = () => {
    const t = plegar(F.texto);
    const previas = enPartidos().filter((m) => porJugador(m) && (!F.jugadas.size || sistemasDe(m).some((id) => F.jugadas.has(id))) && (!F.resultados.size || F.resultados.has(claveResultado(m))) && (!t || plegar(`${m.nota} ${m.video} ${m.boton || ""}`).includes(t)));
    pintarChips(previas);
    lista = previas.filter((m) => !F.etiquetas.size || F.etiquetas.has(m.boton_id ?? 0));
    const total = lista.reduce((s, m) => s + (m.t_fin - m.t_ini), 0);
    cuenta.textContent = `${lista.length} ${lista.length === 1 ? "recorte" : "recortes"} · ${fmt(total)}`;
    ol.replaceChildren(...(lista.length ? lista.map((m) => h("li", { "data-id": m.id, class: disponible(m) ? "" : "falta" },
      h("button", { type: "button", disabled: !disponible(m) || null, title: disponible(m) ? "" : "Archivo de vídeo no encontrado", onclick: () => { terminada = null; reproducir(m); } },
        h("span", { class: "vlis-punto", style: `background:${m.color || "#888"}` }),
        h("span", { class: "vlis-txt" }, h("b", null, m.resultado ? h("span", { class: m.resultado > 0 ? "vlis-res si" : "vlis-res no", role: "img", "aria-label": m.resultado > 0 ? "Positiva" : "Negativa" }, icono(m.resultado > 0 ? "bien" : "cerrar")) : null, [m.boton || "Sin etiqueta", m.jugador].filter(Boolean).join(" · ")), m.resultado ? h("span", { class: m.resultado > 0 ? "vlis-res si" : "vlis-res no", role: "img", "aria-label": m.resultado > 0 ? "Positiva" : "Negativa" }, icono(m.resultado > 0 ? "bien" : "cerrar")) : null, h("small", { text: `${m.video} · ${fmt(m.t_ini)}${m.nota ? " · " + m.nota : ""}` })),
        h("i", { text: `${Math.round(m.t_fin - m.t_ini)} s` })),
      MODO === "nativo" && disponible(m) ? h("button", { type: "button", class: "vlis-ajustar", title: "Ajustar recorte en una ventana aparte", "aria-label": "Ajustar recorte", onclick: () => ajustar(m) }, icono("tijeras")) : null)) : [h("li", { class: "vid-vacio", text: "Ningún recorte con estos filtros." })]));
    marcarActual();
  };

  const chips = h("div", { class: "vlis-chips" });
  const campos = h("div", { class: "vlis-campos" });
  const buscar = h("input", { type: "search", placeholder: "Buscar en las notas…", value: F.texto, oninput: () => { F.texto = buscar.value; filtrar(); } });
  const casilla = (clave, texto) => h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: F[clave] || null, onchange: (ev) => { F[clave] = ev.target.checked; } }), texto);
  const desplegable = (clave, titulo, opciones) => {
    const elegidos = F[clave], marcar = (v, si) => { si ? elegidos.add(v) : elegidos.delete(v); pintarFiltros(); };
    const unico = elegidos.size === 1 ? opciones.find(([v]) => elegidos.has(v))?.[1] : null;
    return h("details", { class: "vlis-multi", open: abierto === clave || null },
      h("summary", { onclick: (ev) => { ev.preventDefault(); abierto = abierto === clave ? "" : clave; pintarFiltros(); } }, `${titulo}: ${!elegidos.size ? "todos" : unico || `${elegidos.size} elegidos`}`),
      h("div", { class: "vlis-menu" },
        h("div", { class: "vlis-menu-acc" }, h("button", { type: "button", class: "btn peq", onclick: () => { elegidos.clear(); pintarFiltros(); } }, "Quitar selección")),
        opciones.length ? opciones.map(([v, t]) => h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: elegidos.has(v) || null, onchange: (ev) => marcar(v, ev.target.checked) }), t))
          : h("p", { class: "vid-ayuda", text: "Nada que elegir." })));
  };
  const soloExistentes = (clave, opciones) => { const hay = new Set(opciones.map(([v]) => v)); for (const v of F[clave]) if (!hay.has(v)) F[clave].delete(v); return opciones; };
  const porTexto = (a, b) => a[1].localeCompare(b[1], "es");

  /** Equipos estudiados → sus partidos → los jugadores, posiciones y tácticas que quedan. */
  const pintarFiltros = () => {
    const scroll = campos.querySelector("details[open] .vlis-menu")?.scrollTop || 0;
    const equipos = soloExistentes("equipos", [...new Set(marcas.flatMap(estudiados))].map((x) => [x, x]).sort(porTexto));
    const conEquipo = delEquipo();
    const partidos = soloExistentes("partidos", partidosPosibles().map(([k, f]) => [k, `${f.texto} (${conEquipo.filter((m) => fuenteDe(m) === k).length})`]));
    const base = enPartidos();
    const hay = base.flatMap(jugadoresDe);
    const jugadores = soloExistentes("jugadores", [...new Map(hay.map((j) => [j.clave, j.nombre]))].sort(porTexto));
    const posiciones = soloExistentes("posiciones", Object.entries(POS).filter(([k]) => hay.some((j) => j.posicion === k)));
    const planes = soloExistentes("jugadas", [...new Set(base.flatMap(sistemasDe))].filter((id) => jugadas.has(id)).map((id) => [id, jugadas.get(id)]).sort(porTexto));
    campos.replaceChildren(...[desplegable("equipos", "1 · Equipos", equipos), desplegable("partidos", "2 · Partidos", partidos), desplegable("jugadores", "3 · Jugadores", jugadores),
      desplegable("posiciones", "Posiciones", posiciones), desplegable("jugadas", "Tácticas del Playbook", planes), desplegable("resultados", "Resultado", soloExistentes("resultados", RESULTADOS.filter(([k]) => base.some((m) => claveResultado(m) === k)))), buscar,
      MODO === "nativo" ? h("button", { type: "button", class: "btn peq", title: "Une en un MP4 los recortes que se ven ahora", onclick: () => dialogoExportar({ marcas: lista, todas: marcas, videos, docs, alCerrar: filtrar }) }, icono("descargar"), "Exportar MP4…") : null].filter(Boolean));
    const menu = campos.querySelector("details[open] .vlis-menu");
    if (menu) { menu.scrollTop = scroll; const sobra = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 8); if (sobra > 0) menu.style.left = `${-sobra}px`; }
    filtrar();
  };
  const fuera = (ev) => { if (abierto && !ev.target.closest?.(".vlis-multi")) { abierto = ""; pintarFiltros(); } };

  // al cerrar la ventana de ajuste se releen las jugadas para que la lista tenga el recorte nuevo
  const refrescar = async () => {
    marcas = await invoke("listar_marcas");
    await cargarFuentes();
    actual = actual && (marcas.find((m) => m.id === actual.id) || null);
    terminada = actual;
    pintarFiltros();
  };
  let dejar = null;
  if (MODO === "nativo") dejar = await escuchar("ventana-cerrada", ({ payload }) => { if (String(payload).startsWith("#/video")) refrescar().catch(() => {}); });

  activarAtajos((ev) => {
    if (ev.key === " ") { ev.preventDefault(); if (!actual) mover(0); else vid.paused ? vid.play() : vid.pause(); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); terminada = null; mover(-1); }
    else if (ev.key === "ArrowDown") { ev.preventDefault(); terminada = null; mover(1); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); vid.currentTime -= 3; }
    else if (ev.key === "ArrowRight") { ev.preventDefault(); vid.currentTime += 3; }
  }, vid, () => { dejar?.(); document.removeEventListener("click", fuera); abierto = ""; });
  document.addEventListener("click", fuera);

  const boton = (texto, accion, clase = "") => h("button", { type: "button", class: `btn peq ${clase}`, onclick: accion }, texto);
  root.replaceChildren(cab,
    h("div", { class: "card vlis-filtros" }, campos, chips),
    h("div", { class: "vlis" },
      h("div", { class: "vid-izq" }, vid,
        h("div", { class: "vlis-mandos" }, boton([icono("play"), "Reproducir lista"], () => { actual = terminada = null; mover(0); }, "primario"), boton([icono("pistaAnterior"), "Anterior"], () => { terminada = null; mover(-1); }), boton(["Siguiente", icono("pistaSiguiente")], () => { terminada = null; mover(1); }),
          casilla("seguido", "Seguido"), casilla("repetir", "Repetir")),
        ficha, h("p", { class: "vid-ayuda", text: "Espacio: pausa · ↑/↓: recorte anterior o siguiente · ←/→: ±3 s" })),
      h("div", { class: "card vlis-lat" }, cuenta, ol)));
  await cargarFuentes();
  pintarFiltros();
}
