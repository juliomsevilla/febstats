// Exportar a un solo MP4 los recortes que se vean en la lista de reproducción, con portada opcional antes de cada uno.
import { h, dialogo, icono } from "../util.js";
import { invoke, escuchar, MODO } from "../api.js";
import { fmt, videoEl, sistemasDe, abrirEnVentana } from "./video-comun.js";
import { asegurarConversor } from "./video-conv.js";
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

/** `lista`: marcas (de listar_marcas) ya filtradas; `videos`: biblioteca; `docs`: notas y jugadas, para poner el nombre de la jugada. */
export async function dialogoExportar(lista, videos, docs, alCerrar) {
  const porId = new Map(videos.map((v) => [v.id, v]));
  const jugadaDe = (m) => sistemasDe(m).map((id) => docs.find((d) => d.tipo === "jugada" && d.id === id)?.titulo).find(Boolean) || "";
  olvidarPayloads(); // la ficha del jugador puede haber cambiado desde la última exportación
  const portadas = await cargarPortadas();
  const filas = lista.filter((m) => porId.get(m.video_id)?.existe !== false).map((m) => ({ m, v: porId.get(m.video_id), sel: true, nombre: jugadaDe(m) || m.boton || "Jugada",
    cfg: { ...portadaNueva(true), ...portadas.get(`clip:${m.id}`) } }));
  if (!filas.length) { dialogo("Exportar recortes", h("p", { text: "No hay recortes disponibles con los filtros actuales." })); return; }
  const general = { ...portadaNueva(false), stats: [], ...portadas.get("general") };
  const cuerpoTabla = h("tbody"); const resumen = h("b"); const estado = h("p", { class: "vid-ayuda", role: "status" }); const barra = h("progress", { max: 1, value: 0, hidden: true, style: { width: "100%" } });
  const fallo = (x) => { estado.textContent = `No se pudo guardar: ${x?.message || x}`; };
  const guardarCfg = (clave, cfg) => guardarPortada(clave, cfg).catch(fallo);
  const casilla = (marcada, etiqueta, alCambiar) => h("input", { type: "checkbox", "aria-label": etiqueta, checked: marcada || null, onchange: (ev) => alCambiar(ev.target.checked) });
  const pintar = () => {
    const sel = filas.filter((f) => f.sel), dur = sel.reduce((s, f) => s + (f.m.t_fin - f.m.t_ini) + (f.cfg.usar ? 3 : 0), general.usar ? 3 : 0);
    resumen.textContent = `${sel.length} de ${filas.length} recortes · ${fmt(dur)}`;
    cuerpoTabla.replaceChildren(...filas.map((f, i) => {
      const k = `${f.m.video_id}:${Math.floor(f.m.t_ini)}`; const img = h("img", { class: "vexp-mini", alt: "", src: caratulas.get(k) || "" });
      if (!caratulas.has(k)) fotogramaEn(f.v, f.m.t_ini + 0.5).then((d) => { if (d) { caratulas.set(k, d); img.src = d; } });
      const clave = `clip:${f.m.id}`;
      const desc = h("textarea", { rows: 2, "aria-label": "Descripción", placeholder: "Nota del recorte", onchange: async () => {
        const nota = conEnlaces(desc.value, f.m.nota);
        try { await invoke("guardar_nota_evento", { id: f.m.id, nota }); f.m.nota = nota; } catch (x) { fallo(x); }
      } }, descripcionDe(f.m.nota));
      return h("tr", null,
        h("td", null, casilla(f.sel, "Incluir", (v) => { f.sel = v; pintar(); })),
        h("td", null, h("div", { class: "vexp-mini-caja" }, img,
          MODO === "nativo" ? h("button", { type: "button", class: "btn peq", title: "Ajustar recorte en una ventana aparte", onclick: () => abrirEnVentana(`#/video?v=${f.m.video_id}&m=${f.m.id}&solo=1`, `Ajustar recorte · ${f.m.video}`) }, icono("tijeras"), "Ajustar") : null)),
        h("td", null, h("input", { type: "text", value: f.nombre, "aria-label": "Nombre del recorte", onchange: (ev) => { f.nombre = ev.target.value; } }),
          h("small", { class: "vexp-video", title: f.m.video, text: f.m.video })),
        h("td", { class: "vexp-desc" }, desc),
        h("td", null, casilla(f.cfg.subtitulos, "Estampar la descripción como subtítulo", (v) => { f.cfg.subtitulos = v; guardarCfg(clave, f.cfg); })),
        h("td", { class: "vexp-por" }, casilla(f.cfg.usar, "Portada antes de este recorte", (v) => { f.cfg.usar = v; guardarCfg(clave, f.cfg); pintar(); }),
          h("button", { type: "button", class: "btn peq", onclick: async () => editarPortada({ clave, cfg: f.cfg, nombre: f.nombre, datos: await datosDe(f.m, f.v), alCerrar: pintar }) }, "Editar…")),
        h("td", { text: `${Math.round(f.m.t_fin - f.m.t_ini)} s` }),
        h("td", { class: "vexp-orden" }, h("button", { type: "button", class: "btn fantasma vid-b", "aria-label": "Subir", disabled: i === 0 || null, onclick: () => { [filas[i - 1], filas[i]] = [filas[i], filas[i - 1]]; pintar(); } }, icono("arriba")),
          h("button", { type: "button", class: "btn fantasma vid-b", "aria-label": "Bajar", disabled: i === filas.length - 1 || null, onclick: () => { [filas[i + 1], filas[i]] = [filas[i], filas[i + 1]]; pintar(); } }, icono("abajo"))));
    }));
  };
  let dejar = null, trabajando = false;
  const exportar = async () => {
    const sel = filas.filter((f) => f.sel); if (!sel.length || trabajando) return;
    if (!(await asegurarConversor())) return;
    const T = window.__TAURI__; const ruta = await T.dialog.save({ defaultPath: `${nombreDeArchivo(sel.length === 1 ? sel[0].nombre : "Recortes")}.mp4`, filters: [{ name: "MP4", extensions: ["mp4"] }] }); if (!ruta) return;
    trabajando = true; boton.disabled = true; barra.hidden = false; barra.value = 0; cancelar.hidden = false;
    try {
      const piezas = general.usar ? [{ portada: await dibujarGeneral(general) }] : [];
      for (const [i, f] of sel.entries()) {
        estado.textContent = `Preparando recorte ${i + 1} de ${sel.length}…`;
        piezas.push({ video_id: f.m.video_id, t_ini: f.m.t_ini, t_fin: f.m.t_fin,
          portada: f.cfg.usar ? await dibujarRecorte(f.cfg, f.nombre, await datosDe(f.m, f.v)) : null,
          subtitulo: f.cfg.subtitulos ? imagenSubtitulo(legible(descripcionDe(f.m.nota))) : null });
      }
      estado.textContent = "Exportando… no cierres FEBstats hasta que termine.";
      dejar = await escuchar("video-conversion", ({ payload: p }) => { barra.value = p.fraccion; });
      const r = await invoke("exportar_recortes", { piezas, destino: ruta });
      barra.value = 1; estado.replaceChildren(`Listo: ${r.ruta} `, h("button", { type: "button", class: "btn peq", onclick: () => invoke("mostrar_video", { ruta: r.ruta }) }, "Mostrar en el Finder"));
    } catch (x) { estado.textContent = String(x?.message || x); barra.hidden = true; }
    finally { dejar?.(); dejar = null; trabajando = false; boton.disabled = false; cancelar.hidden = true; }
  };
  const boton = h("button", { type: "button", class: "btn primario", onclick: exportar }, "Exportar MP4…");
  const cancelar = h("button", { type: "button", class: "btn", hidden: true, onclick: () => invoke("cancelar_conversion") }, "Cancelar");
  const todos = h("input", { type: "checkbox", checked: true, "aria-label": "Marcar o desmarcar todos", onchange: (ev) => { filas.forEach((f) => { f.sel = ev.target.checked; }); pintar(); } });
  const usarGeneral = casilla(general.usar, "Portada general", (v) => { general.usar = v; guardarCfg("general", general); pintar(); });
  const todas = (clave, texto) => h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: filas.every((f) => f.cfg[clave]) || null, onchange: (ev) => { for (const f of filas) { f.cfg[clave] = ev.target.checked; guardarCfg(`clip:${f.m.id}`, f.cfg); } pintar(); } }), texto);
  const cuerpo = h("div", { class: "vexp" },
    h("p", { class: "vid-ayuda", text: "Se unen en un solo MP4, en el orden de la tabla. Los vídeos originales no se modifican. La descripción es la nota de cada recorte: si la cambias aquí, cambia también en su vídeo." }),
    h("div", { class: "vexp-opc" }, h("label", { class: "vlis-casilla" }, usarGeneral, "Portada general al principio"),
      h("button", { type: "button", class: "btn peq", onclick: () => editarPortada({ clave: "general", cfg: general, nombre: "Recortes", alCerrar: () => { usarGeneral.checked = true; pintar(); } }) }, "Editar portada general…"),
      todas("usar", "Portada en todos los recortes"), todas("subtitulos", "Subtítulos en todos")),
    h("div", { class: "vexp-tabla" }, h("table", null, h("thead", null, h("tr", null, h("th", null, todos), h("th"), ["Nombre", "Descripción", "Subtítulos", "Portada", "Duración", ""].map((t) => h("th", { text: t })))), cuerpoTabla)),
    resumen, barra, estado, h("div", { class: "nt-acciones" }, cancelar, boton));
  const d = dialogo("Exportar recortes", cuerpo);
  d.classList.add("dlg-ancho");
  // al cerrar la ventana de ajuste se releen los tiempos: la miniatura, la duración y lo que se exporte son los nuevos
  const dejarAjuste = MODO === "nativo" ? await escuchar("ventana-cerrada", async ({ payload }) => {
    if (!String(payload).startsWith("#/video")) return;
    const nuevas = new Map((await invoke("listar_marcas")).map((m) => [m.id, m]));
    for (const f of filas) { const n = nuevas.get(f.m.id); if (n) Object.assign(f.m, { t_ini: n.t_ini, t_fin: n.t_fin }); }
    pintar();
  }) : null;
  d.addEventListener("close", () => { dejarAjuste?.(); if (trabajando) invoke("cancelar_conversion"); d.classList.remove("dlg-ancho"); alCerrar?.(); }, { once: true });
  pintar();
}
