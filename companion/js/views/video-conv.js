// Conversor de vídeo (Ajustes), con ffmpeg. La biblioteca no convierte nada: avisa y envía aquí. Solo en la app del Mac: el iPad no puede tocar los archivos.
import { h, dialogo } from "../util.js";
import { invoke, escuchar, MODO } from "../api.js";

export const puedeConvertir = MODO === "nativo";
export const necesitaConversion = (v) => /\.mkv$/i.test(v.ruta || "");
export const tamano = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2).replace(".", ",")} GB` : `${Math.round(b / 1e6)} MB`);

const aviso = (titulo, texto, ...extra) => dialogo(titulo, h("div", { class: "vbib-conf" }, h("p", { text: texto }), ...extra));

/** Devuelve true si hay ffmpeg; si falta, ofrece descargarlo. */
export async function asegurarConversor() {
  const e = await invoke("estado_ffmpeg");
  if (e.disponible) return true;
  if (!e.descargable) { aviso("Falta el conversor de vídeo", "Instala ffmpeg en este equipo y vuelve a intentarlo."); return false; }
  return await new Promise((res) => {
    const msg = h("p", { class: "vid-ayuda" });
    const si = h("button", { type: "button", class: "btn primario", onclick: async () => {
      si.disabled = true; msg.textContent = "Descargando…";
      try { await invoke("instalar_ffmpeg"); res(true); d.close(); } catch (x) { si.disabled = false; msg.textContent = String(x?.message || x); }
    } }, "Descargar");
    const d = aviso("Descargar el conversor de vídeo", `Para esto FEBstats necesita ffmpeg, un programa libre (unos ${e.mb} MB). Se descarga de GitHub una sola vez y se guarda en la carpeta «bin».`,
      msg, h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Cancelar"), si));
    d.addEventListener("close", () => res(false), { once: true });
  });
}

const mensaje = (x) => String(x?.message || x);
async function conAvance(args, alAvanzar) {
  const dejar = await escuchar("video-conversion", ({ payload: p }) => alAvanzar(p.fraccion));
  try { return await invoke("convertir_video", args); } finally { dejar?.(); }
}

/** La biblioteca no admite MKV: lo explica y lleva al conversor con el archivo ya elegido. */
export function avisarMKV(ruta) {
  if (!puedeConvertir) { aviso("Hay que convertirlo antes", "Los archivos MKV no se pueden reproducir. Conviértelo a MP4 en el Mac (Ajustes → Conversor de vídeo) y añade la copia."); return; }
  const d = aviso("Hay que convertirlo antes", "Los archivos MKV no se pueden reproducir. Conviértelo a MP4 con el conversor de vídeo y después añade la copia a la biblioteca.",
    h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Cancelar"),
      h("button", { type: "button", class: "btn primario", onclick: async () => { d.close(); location.hash = "#/ajustes?tab=videos"; if (C.fraccion == null) { C.calidad = "compatible"; await usarOrigen(ruta); } } }, "Ir al conversor")));
}

// [clave, texto, kbit/s aproximados (vídeo + audio)]
const CALIDADES = [["compatible", "Solo pasar a MP4 (sin reducir)", 0], ["1080", "1080p · buena calidad", 3628], ["720", "720p · recomendada", 2128], ["540", "540p · lo más pequeño", 1228]];
const EXTENSIONES = ["mp4", "m4v", "mov", "webm", "mkv", "avi", "ts", "mts", "m2ts"];
// Estado del conversor: vive fuera de la pantalla para que cambiar de pestaña no pierda una conversión en marcha.
const C = { origen: null, info: null, destino: null, calidad: "720", fraccion: null, resultado: "", copia: null, pintar: null };

const nombre = (ruta) => ruta.split(/[\\/]/).pop();
const sugerido = () => C.origen.replace(/\.[^.\\/]*$/, "") + (C.calidad === "compatible" ? (/\.mp4$/i.test(C.origen) ? " (copia)" : "") : ` (${C.calidad}p)`) + ".mp4";
const repintar = () => C.pintar?.();

async function elegirOrigen() {
  const r = await window.__TAURI__.dialog.open({ multiple: false, filters: [{ name: "Vídeo", extensions: EXTENSIONES }] });
  if (r) await usarOrigen(r);
}
async function usarOrigen(r) {
  Object.assign(C, { origen: r, info: null, destino: null, resultado: "", copia: null });
  try { C.info = await invoke("info_video", { ruta: r }); } catch (x) { C.resultado = mensaje(x); }
  repintar();
}
async function elegirDestino() {
  const r = await window.__TAURI__.dialog.save({ defaultPath: C.destino || sugerido(), filters: [{ name: "Vídeo MP4", extensions: ["mp4"] }] });
  if (r) { Object.assign(C, { destino: r, resultado: "", copia: null }); repintar(); }
}
async function lanzar() {
  try {
    if (!(await asegurarConversor())) return;
    Object.assign(C, { fraccion: 0, resultado: "", copia: null }); repintar();
    const r = await conAvance({ origen: C.origen, destino: C.destino, calidad: C.calidad }, (f) => { C.fraccion = f; repintar(); });
    Object.assign(C, { copia: r.ruta, destino: null, resultado: `Vídeo guardado: ${tamano(r.despues)} (el original ocupa ${tamano(r.antes)}). Para trabajar con él, añádelo en Vídeo → «+ Añadir vídeo».` });
  } catch (x) { C.resultado = mensaje(x); }
  C.fraccion = null; repintar();
}

/** Panel de Ajustes → Conversor de vídeo. */
export function panelConversor(cont) {
  const caja = h("div", { class: "card rut-fila" });
  const fila = (titulo, boton, texto) => [h("b", { text: titulo }), h("div", { class: "vid-herr" }, boton), texto ? h("code", { class: "rut-ruta", text: texto }) : null];
  const boton = (texto, accion, off, clase = "") => h("button", { type: "button", class: `btn ${clase}`, disabled: off || null, onclick: accion }, texto);
  const pintar = () => {
    const ocupado = C.fraccion != null;
    const kbps = CALIDADES.find((c) => c[0] === C.calidad)[2], estimado = (C.info?.duracion || 0) * kbps * 125;
    const datos = C.info ? `Ocupa ${tamano(C.info.bytes)}${estimado ? (estimado < C.info.bytes * 0.9 ? ` · la copia ocupará unos ${tamano(estimado)}` : " · con esta calidad no ganarías espacio") : ""}` : "";
    caja.replaceChildren(...[
      ...fila("1. Vídeo", boton("Elegir archivo…", elegirOrigen, ocupado), C.origen),
      datos ? h("span", { class: "vid-ayuda", text: datos }) : null,
      h("b", { text: "2. Conversión" }),
      h("div", { class: "vid-herr" }, h("select", { class: "peq", disabled: ocupado || null, "aria-label": "Tipo de conversión", onchange: (e) => { C.calidad = e.target.value; C.destino = null; repintar(); } },
        CALIDADES.map(([k, t]) => h("option", { value: k, selected: k === C.calidad || null, text: t })))),
      ...fila("3. Dónde guardarlo", boton("Elegir destino…", elegirDestino, ocupado || !C.origen), C.destino),
      ocupado ? h("div", { class: "dat-prog" }, h("progress", { max: 1, value: C.fraccion, "aria-label": `Convirtiendo ${nombre(C.origen)}` }), h("span", { text: `${Math.floor(C.fraccion * 100)} %` })) : null,
      h("div", { class: "vid-herr" }, ocupado ? boton("Cancelar conversión", () => invoke("cancelar_conversion"))
        : boton("Convertir", lanzar, !C.origen || !C.destino, "primario"),
        C.copia ? boton("Mostrar en el Finder", () => invoke("mostrar_video", { ruta: C.copia })) : null),
      C.resultado ? h("p", { class: "vid-ayuda", role: "status", text: C.resultado }) : null,
    ].filter(Boolean));
  };
  C.pintar = () => { if (caja.isConnected) pintar(); };
  cont.replaceChildren(h("p", { class: "vid-ayuda", text: "Convierte un vídeo a MP4 o haz que ocupe menos. El original no se modifica y la biblioteca de vídeos no cambia. Un partido completo puede tardar bastante; no cierres FEBstats." }), caja);
  pintar();
}
