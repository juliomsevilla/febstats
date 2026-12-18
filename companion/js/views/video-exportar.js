// Exportar a un solo MP4 los recortes que se vean en la lista de reproducción, con portada opcional antes de cada uno.
import { h, dialogo, icono } from "../util.js";
import { invoke, escuchar, MODO } from "../api.js";
import { fmt, videoEl, sistemasDe, abrirEnVentana } from "./video-comun.js";
import { asegurarConversor } from "./video-conv.js";
import { mover, secuencia, serializar, restaurar } from "./video-montaje.js";
import { dialogoAnadir } from "./video-anadir.js";
import { previsualizar } from "./video-previa.js";
import { equiposDe } from "./video-equipos.js";
import { tiempoRestante } from "../escalas.js";
import { cargarPortadas, guardarPortada, portadaNueva, editarPortada, datosDe, dibujarRecorte, dibujarGeneral, imagenSubtitulo, olvidarPayloads } from "./video-portada.js";

const nombreDeArchivo = (t) => String(t || "Recortes").replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim() || "Recortes";

/** Fotograma del recorte (para la miniatura de la tabla). Se piden de uno en uno y se espera a que el vídeo pinte el fotograma tras
 *  el salto: si se dibuja en cuanto llega «seeked», WebKit entrega el lienzo en negro. */
let cola = Promise.resolve();
const fotogramaEn = (v, t) => (cola = cola.then(() => fotograma(v, t)).catch(() => null));
function fotograma(v, t) {
  return new Promise((res) => {
    const el = videoEl(v, { preload: "auto" }); el.muted = true; el.playsInline = true;
    // fuera del documento WebKit no decodifica fotogramas: se monta invisible pero con tamaño real
    Object.assign(el.style, { position: "fixed", left: "0", top: "0", width: "320px", height: "180px", opacity: "0", pointerEvents: "none", zIndex: "-1" });
    document.body.append(el);
    let hecho = false;
    const fin = (x) => { if (hecho) return; hecho = true; clearTimeout(limite); el.remove(); el.removeAttribute("src"); el.load(); res(x); };
    const limite = setTimeout(() => fin(null), 30000);
    const dibujar = () => {
      try {
        const c = document.createElement("canvas"); c.width = 192; c.height = Math.round((192 * el.videoHeight) / el.videoWidth) || 108;
        const g = c.getContext("2d"); g.drawImage(el, 0, 0, c.width, c.height);
        const px = g.getImageData(0, 0, c.width, c.height).data; let luz = 0; for (let i = 0; i < px.length; i += 64) luz += px[i] + px[i + 1] + px[i + 2];
        fin(luz > 0 ? c.toDataURL("image/jpeg", 0.6) : null);
      } catch { fin(null); }
    };
    el.addEventListener("error", () => fin(null), { once: true });
    el.addEventListener("loadedmetadata", () => { el.currentTime = Math.max(0, Math.min(t, (el.duration || t) - 0.1)); }, { once: true });
    el.addEventListener("seeked", () => {
      let ya = false; const una = () => { if (!ya) { ya = true; dibujar(); } };
      if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(una);
      setTimeout(una, 600);
    }, { once: true });
  });
}
const caratulas = new Map(); // `${video}:${seg}` -> data URL, para no repetirlas al reabrir

// Las menciones [[…]] que la app añade al final de la nota se conservan aunque se edite la descripción desde aquí.
const COLA = /(\s*\[\[[^\]]*\]\])+\s*$/;
const descripcionDe = (nota) => String(nota || "").replace(COLA, "");
const conEnlaces = (texto, nota) => [texto.trim(), (String(nota || "").match(COLA)?.[0] || "").trim()].filter(Boolean).join(" ");
const legible = (t) => t.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1");

const VISTAS = "feb.vistasPrevias";
const verVistas = () => { try { return localStorage.getItem(VISTAS) === "1"; } catch { return false; } };
const recordarVistas = (si) => { try { si ? localStorage.setItem(VISTAS, "1") : localStorage.removeItem(VISTAS); } catch { /* sin almacenamiento */ } };

/** `marcas`: jugadas (de listar_marcas) que dejan los filtros; `todas`: todas las jugadas, para poder añadir las que quedaron fuera;
 *  `videos`: biblioteca; `docs`: notas y tácticas, para poner el nombre de la táctica. */
/** Jugadas que el usuario desmarcó: al volver a abrir el diálogo (otro filtro, otra vez) no se vuelven a marcar todas. */
const DESMARCADAS = new Set();
const recordar = (f) => (f.sel ? DESMARCADAS.delete(f.m.id) : DESMARCADAS.add(f.m.id));

export async function dialogoExportar({ marcas, todas = marcas, videos, docs, guardada = null, alCerrar }) {
  const porId = new Map(videos.map((v) => [v.id, v]));
  const jugadaDe = (m) => sistemasDe(m).map((id) => docs.find((d) => d.tipo === "jugada" && d.id === id)?.titulo).find(Boolean) || "";
  olvidarPayloads(); // la ficha del jugador puede haber cambiado desde la última exportación
  const portadas = await cargarPortadas();
  const nuevaFila = (m) => { const v = porId.get(m.video_id); return { m, v, sel: !DESMARCADAS.has(m.id), nombre: jugadaDe(m) || m.boton || "Jugada", cfg: { ...portadaNueva(false), ...portadas.get(`clip:${m.id}`) }, falta: v?.existe === false }; };
  let filas, general, borradas = 0, listaId = guardada?.id ?? null;
  if (guardada) {
    const r = restaurar(guardada.datos, todas, porId, () => portadaNueva(false));
    filas = r.filas; general = { ...portadaNueva(false), stats: [], ...r.general }; borradas = r.borradas;
  } else {
    filas = marcas.filter((m) => porId.get(m.video_id)?.existe !== false).map(nuevaFila);
    if (!filas.length && !todas.length) { dialogo("Exportar recortes", h("p", { text: "No hay jugadas disponibles." })); return; }
    general = { ...portadaNueva(false), stats: [], ...portadas.get("general") };
  }
  const hoy = new Date().toLocaleDateString("es-ES");
  const nombreLista = h("input", { type: "text", class: "vexp-lista", "aria-label": "Nombre de la lista", value: guardada?.nombre || `Recortes ${hoy}` });
  let vistas = verVistas();
  const cuerpoTabla = h("tbody"); const resumen = h("b"); const estado = h("p", { class: "vid-ayuda", role: "status" }); const barra = h("progress", { max: 1, value: 0, hidden: true, style: { width: "100%" } });
  const fallo = (x) => { estado.textContent = `No se pudo guardar: ${x?.message || x}`; };
  const guardarCfg = (clave, cfg) => guardarPortada(clave, cfg).catch(fallo);
  const casilla = (marcada, etiqueta, alCambiar) => h("input", { type: "checkbox", "aria-label": etiqueta, checked: marcada || null, onchange: (ev) => alCambiar(ev.target.checked) });

  // ---- arrastrar con el ratón: el asa de cada fila ----
  const arrastrar = (ev, de) => {
    ev.preventDefault(); document.activeElement?.blur();
    const asa = ev.currentTarget, caja = asa.closest(".vexp-tabla"); let destino = de, ultimoY = ev.clientY, reloj = 0;
    asa.setPointerCapture(ev.pointerId);
    const filasDom = () => [...cuerpoTabla.children];
    const marcarDestino = () => {
      const trs = filasDom(); const y = ultimoY;
      destino = trs.findIndex((tr) => { const r = tr.getBoundingClientRect(); return y < r.top + r.height / 2; });
      if (destino < 0) destino = trs.length;
      trs.forEach((tr, i) => { tr.classList.toggle("vexp-destino", i === destino && i !== de && i !== de + 1); tr.classList.toggle("vexp-destino-fin", destino === trs.length && i === trs.length - 1 && de !== i); });
    };
    const rueda = () => {
      const r = caja.getBoundingClientRect();
      if (ultimoY < r.top + 40) caja.scrollTop -= 12; else if (ultimoY > r.bottom - 40) caja.scrollTop += 12;
      marcarDestino();
    };
    reloj = setInterval(rueda, 40);
    asa.classList.add("arrastrando"); filasDom()[de]?.classList.add("vexp-origen");
    asa.onpointermove = (e) => { ultimoY = e.clientY; marcarDestino(); };
    const soltar = () => {
      clearInterval(reloj); asa.onpointermove = asa.onpointerup = asa.onpointercancel = null;
      const fin = destino > de ? destino - 1 : destino;
      if (fin !== de) { const y = caja.scrollTop; filas = mover(filas, de, fin); pintar(); caja.scrollTop = y; } else pintar();
    };
    asa.onpointerup = soltar; asa.onpointercancel = soltar;
  };

  const pintar = () => {
    const sel = filas.filter((f) => f.sel && !f.falta), dur = secuencia(filas, general).reduce((s, p) => s + p.dur, 0);
    resumen.textContent = `${sel.length} de ${filas.length} recortes · ${fmt(dur)}`;
    previa.disabled = !sel.length; boton.disabled = trabajando || !sel.length;
    cuerpoTabla.replaceChildren(...filas.map((f, i) => {
      const k = `${f.m.video_id}:${Math.floor(f.m.t_ini)}`;
      let mini = null;
      if (vistas) {
        mini = h("img", { class: "vexp-mini", alt: "", src: caratulas.get(k) || "" });
        if (!caratulas.has(k) && !f.falta) fotogramaEn(f.v, f.m.t_ini + 0.5).then((d) => { if (d) { caratulas.set(k, d); mini.src = d; } });
      }
      const clave = `clip:${f.m.id}`;
      const desc = h("textarea", { rows: 1, "aria-label": "Descripción", placeholder: "Nota del recorte", onchange: async () => {
        const nota = conEnlaces(desc.value, f.m.nota);
        try { await invoke("guardar_nota_evento", { id: f.m.id, nota }); f.m.nota = nota; } catch (x) { fallo(x); }
      } }, descripcionDe(f.m.nota));
      const ajustar = MODO === "nativo" && !f.falta ? h("button", { type: "button", class: "btn fantasma vid-b", title: "Ajustar recorte en una ventana aparte", "aria-label": "Ajustar recorte", onclick: () => abrirEnVentana(`#/video?v=${f.m.video_id}&m=${f.m.id}&solo=1`, `Ajustar recorte · ${f.m.video}`) }, icono("tijeras")) : null;
      return h("tr", { class: f.falta ? "falta" : "" },
        h("td", { class: "vexp-orden" }, h("button", { type: "button", class: "btn fantasma vid-b vexp-asa", "aria-label": "Arrastrar para ordenar", title: "Arrastra para cambiar el orden", onpointerdown: (ev) => arrastrar(ev, i) }, icono("lista")), ajustar),
        h("td", null, casilla(f.sel, "Incluir", (v) => { f.sel = v; recordar(f); pintar(); })),
        vistas ? h("td", null, h("div", { class: "vexp-mini-caja" }, mini)) : null,
        h("td", { class: "vexp-nom" }, h("div", { class: "vexp-nom-fila" }, f.m.resultado ? h("span", { class: f.m.resultado > 0 ? "vlis-res si" : "vlis-res no", role: "img", "aria-label": f.m.resultado > 0 ? "Positiva" : "Negativa" }, icono(f.m.resultado > 0 ? "bien" : "cerrar")) : null, h("input", { type: "text", value: f.nombre, "aria-label": "Nombre del recorte", title: f.m.video, onchange: (ev) => { f.nombre = ev.target.value; } })),
          vistas ? h("small", { class: "vexp-video", title: f.m.video, text: f.falta ? `${f.m.video} (sin archivo)` : f.m.video }) : null),
        h("td", { class: "vexp-desc" }, desc),
        h("td", null, casilla(f.cfg.subtitulos, "Estampar la descripción como subtítulo", (v) => { f.cfg.subtitulos = v; guardarCfg(clave, f.cfg); })),
        h("td", { class: "vexp-por" }, casilla(f.cfg.usar, "Portada antes de este recorte", (v) => { f.cfg.usar = v; guardarCfg(clave, f.cfg); pintar(); }),
          h("button", { type: "button", class: "btn peq", onclick: async () => editarPortada({ clave, cfg: f.cfg, nombre: f.nombre, datos: await datosDe(f.m, f.v), alCerrar: pintar }) }, "Editar…")),
        h("td", { text: `${Math.round(f.m.t_fin - f.m.t_ini)} s` }),
        h("td", { class: "vexp-orden" },
          h("button", { type: "button", class: "btn fantasma vid-b", "aria-label": "Subir", disabled: i === 0 || null, onclick: () => { filas = mover(filas, i, i - 1); pintar(); } }, icono("arriba")),
          h("button", { type: "button", class: "btn fantasma vid-b", "aria-label": "Bajar", disabled: i === filas.length - 1 || null, onclick: () => { filas = mover(filas, i, i + 1); pintar(); } }, icono("abajo"))));
    }));
  };

  // imágenes de cada pieza: las mismas para el MP4 y para la previsualización
  const imagenDe = async (paso) => {
    if (paso.tipo === "portada") return { portada: paso.fila ? await dibujarRecorte(paso.fila.cfg, paso.fila.nombre, await datosDe(paso.fila.m, paso.fila.v)) : await dibujarGeneral(general), subtitulo: null };
    const f = paso.fila;
    return { portada: null, subtitulo: f.cfg.subtitulos ? imagenSubtitulo(legible(descripcionDe(f.m.nota))) : null };
  };

  const equiposDeLista = () => [...new Set(filas.flatMap((f) => [f.m.equipo, f.m.equipo2, ...equiposDe(f.v)]).filter(Boolean))];
  const instantanea = () => JSON.stringify([nombreLista.value, serializar(filas, general)]);
  let guardadoEn = instantanea();
  /** Guarda la lista (nueva si `comoNueva`). Devuelve false y avisa si falla. */
  const guardarLista = async (comoNueva = false) => {
    try {
      listaId = await invoke("guardar_lista", { lista: { id: comoNueva ? null : listaId, nombre: nombreLista.value, equipos: equiposDeLista(), n: filas.filter((f) => f.sel && !f.falta).length,
        duracion: secuencia(filas, general).reduce((s, p) => s + p.dur, 0), datos: serializar(filas, general) } });
      guardadoEn = instantanea(); pintarGuardar(); return true;
    } catch (x) { estado.textContent = `No se pudo guardar la lista: ${x?.message || x}`; return false; }
  };
  let dejar = null, trabajando = false;
  const exportar = async () => {
    const sel = filas.filter((f) => f.sel && !f.falta); if (!sel.length || trabajando) return;
    if (!(await asegurarConversor())) return;
    const T = window.__TAURI__; const ruta = await T.dialog.save({ defaultPath: `${nombreDeArchivo(nombreLista.value)}.mp4`, filters: [{ name: "MP4", extensions: ["mp4"] }] }); if (!ruta) return;
    if (!(await guardarLista())) return; // el montaje queda a salvo aunque la exportación falle o se cancele
    trabajando = true; boton.disabled = true; barra.hidden = false; barra.value = 0; cancelar.hidden = false;
    try {
      const piezas = [];
      const pasos = secuencia(filas, general);
      for (const [i, p] of pasos.entries()) {
        estado.textContent = `Preparando pieza ${i + 1} de ${pasos.length}…`;
        const img = await imagenDe(p);
        if (p.tipo === "portada") piezas.push({ portada: img.portada });
        else piezas.push({ video_id: p.fila.m.video_id, t_ini: p.fila.m.t_ini, t_fin: p.fila.m.t_fin, portada: null, subtitulo: img.subtitulo });
      }
      estado.textContent = "Exportando… no cierres FEBstats hasta que termine.";
      const inicio = Date.now();
      dejar = await escuchar("video-conversion", ({ payload: p }) => {
        barra.value = p.fraccion;
        const quedan = tiempoRestante(p.fraccion, Date.now() - inicio);
        estado.textContent = `Exportando… ${Math.round(p.fraccion * 100)} %${quedan ? " · " + quedan : ""}. No cierres FEBstats hasta que termine.`;
      });
      const r = await invoke("exportar_recortes", { piezas, destino: ruta });
      barra.value = 1; await invoke("marcar_lista_exportada", { id: listaId, ruta: r.ruta }).catch(() => {});
      estado.replaceChildren(`Listo: ${r.ruta} `, h("button", { type: "button", class: "btn peq", onclick: () => invoke("mostrar_video", { ruta: r.ruta }) }, "Mostrar en el Finder"));
    } catch (x) { estado.textContent = String(x?.message || x); barra.hidden = true; }
    finally { dejar?.(); dejar = null; trabajando = false; cancelar.hidden = true; pintar(); }
  };
  const boton = h("button", { type: "button", class: "btn primario", onclick: exportar }, "Exportar MP4…");
  const guardarBtn = h("button", { type: "button", class: "btn", onclick: async () => { if (await guardarLista()) estado.textContent = "Lista guardada."; } }, "Guardar sin exportar");
  const comoNueva = h("button", { type: "button", class: "btn", onclick: async () => { if (await guardarLista(true)) estado.textContent = "Guardada como lista nueva."; } }, "Guardar como nueva");
  const pintarGuardar = () => { comoNueva.hidden = listaId == null; };
  const previa = h("button", { type: "button", class: "btn", onclick: () => previsualizar({ pasos: secuencia(filas, general), imagenDe }) }, icono("play"), "Previsualizar");
  const cancelar = h("button", { type: "button", class: "btn", hidden: true, onclick: () => invoke("cancelar_conversion") }, "Cancelar");
  const todos = h("input", { type: "checkbox", checked: true, "aria-label": "Marcar o desmarcar todos", onchange: (ev) => { filas.forEach((f) => { f.sel = ev.target.checked; recordar(f); }); pintar(); } });
  const usarGeneral = casilla(general.usar, "Portada general", (v) => { general.usar = v; guardarCfg("general", general); pintar(); });
  const todas_ = (clave, texto) => h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: filas.every((f) => f.cfg[clave]) || null, onchange: (ev) => { for (const f of filas) { f.cfg[clave] = ev.target.checked; guardarCfg(`clip:${f.m.id}`, f.cfg); } pintar(); } }), texto);
  const interruptor = h("label", { class: "vlis-casilla vexp-previas" }, h("input", { type: "checkbox", checked: vistas || null, onchange: (ev) => { vistas = ev.target.checked; recordarVistas(vistas); pintar(); cabecera(); } }), "Vistas previas");
  const cabeza = h("tr");
  const cabecera = () => cabeza.replaceChildren(...[h("th"), h("th", null, todos), vistas ? h("th") : null, ...["Nombre", "Descripción", "Subtítulos", "Portada", "Duración", ""].map((t) => h("th", { text: t }))].filter(Boolean));
  const enFila = new Set(); // jugadas ya en la tabla
  const otras = () => { enFila.clear(); filas.forEach((f) => enFila.add(f.m.id)); return todas.filter((m) => !enFila.has(m.id) && porId.get(m.video_id)?.existe !== false); };
  const anadir = h("button", { type: "button", class: "btn vexp-otras", onclick: () => dialogoAnadir({ candidatas: otras(), porId, alAnadir: (ms) => { filas = [...filas, ...ms.map(nuevaFila)]; pintar(); } }) }, "Añadir otras jugadas…");
  const cuerpo = h("div", { class: "vexp" },
    h("p", { class: "vid-ayuda", text: "Se unen en un solo MP4, en el orden de la tabla (arrastra el asa de cada fila o usa las flechas). Los vídeos originales no se modifican. La descripción es la nota de cada recorte: si la cambias aquí, cambia también en su vídeo." }),
    h("label", { class: "vexp-nombre" }, "Nombre de la lista", nombreLista),
    borradas ? h("p", { class: "vid-falta", text: `${borradas} ${borradas === 1 ? "jugada de esta lista ya no existe" : "jugadas de esta lista ya no existen"}.` }) : null,
    h("div", { class: "vexp-opc" }, h("label", { class: "vlis-casilla" }, usarGeneral, "Portada general al principio"),
      h("button", { type: "button", class: "btn peq", onclick: () => editarPortada({ clave: "general", cfg: general, nombre: "Recortes", alCerrar: () => { usarGeneral.checked = true; pintar(); } }) }, "Editar portada general…"),
      todas_("usar", "Portada en todos los recortes"), todas_("subtitulos", "Subtítulos en todos"), interruptor, anadir),
    h("div", { class: "vexp-tabla" }, h("table", null, h("thead", null, cabeza), cuerpoTabla)),
    resumen, barra, estado, h("div", { class: "nt-acciones" }, cancelar, guardarBtn, comoNueva, previa, boton));
  const d = dialogo("Exportar recortes", cuerpo);
  d.classList.add("dlg-ancho");
  // al cerrar la ventana de ajuste se releen los tiempos: la miniatura, la duración y lo que se exporte son los nuevos
  const dejarAjuste = MODO === "nativo" ? await escuchar("ventana-cerrada", async ({ payload }) => {
    if (!String(payload).startsWith("#/video")) return;
    const nuevas = new Map((await invoke("listar_marcas")).map((m) => [m.id, m]));
    for (const f of filas) { const n = nuevas.get(f.m.id); if (n) Object.assign(f.m, { t_ini: n.t_ini, t_fin: n.t_fin }); }
    pintar();
  }) : null;
  // con cambios sin guardar, cerrar (✕, Esc o clic fuera) pregunta antes
  const cerrarReal = d.close.bind(d);
  d.close = (...a) => { if (!trabajando && instantanea() !== guardadoEn) preguntarGuardar(cerrarReal); else cerrarReal(...a); };
  d.oncancel = (ev) => { ev.preventDefault(); d.close(); };
  const preguntarGuardar = (cerrar) => {
    const q = h("dialog", { class: "dlg-anadir" });
    const b = (t, f, c = "") => h("button", { type: "button", class: `btn ${c}`, onclick: async () => { q.close(); await f(); } }, t);
    q.append(h("div", { class: "dlg-head" }, h("h2", { text: "Hay cambios sin guardar" })), h("div", { class: "vanad" }, h("p", { text: "¿Guardas el montaje antes de cerrar?" }),
      h("div", { class: "nt-acciones" }, b("Seguir editando", async () => {}), b("Descartar", async () => cerrar()), b("Guardar", async () => { if (await guardarLista()) cerrar(); }, "primario"))));
    q.addEventListener("close", () => q.remove(), { once: true });
    document.body.append(q); q.showModal();
  };
  d.addEventListener("close", () => { delete d.close; d.oncancel = null; dejarAjuste?.(); if (trabajando) invoke("cancelar_conversion"); d.classList.remove("dlg-ancho"); alCerrar?.(); }, { once: true });
  cabecera(); pintar(); pintarGuardar();
}
