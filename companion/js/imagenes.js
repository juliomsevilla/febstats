// Escudos de los equipos y caras de los jugadores. Si hay imagen, se pone siempre: la que haya añadido el usuario tiene prioridad
// sobre la de la FEB. En el Mac las de la FEB se guardan en disco (comando imagen_feb), así se ven también sin conexión.
import { h, dialogo } from "./util.js";
import { invoke, MODO, enEscritorio } from "./api.js";
import { S } from "./state.js";

export const conImagenes = enEscritorio;                       // la web publicada (Vercel) no cambia
export const puedeEditarImagenes = MODO === "nativo" || MODO === "remoto";
const manual = new Map(), cache = new Map();
let carga;
/** Tras importar un paquete en el iPad: se vuelven a leer las imágenes. */
export function olvidarImagenes() { carga = null; manual.clear(); }
export function cargarImagenes() {
  return (carga ||= (async () => { if (!conImagenes) return; try { for (const x of (await invoke("listar_fotos")) || []) manual.set(x.clave, x.datos); } catch { /* sin imágenes propias */ } })());
}
const filaEquipo = (equipo) => (S.completo?.clasificacion || []).find((c) => c.equipo === equipo);
export const refEquipo = (equipo, id, logo) => { const c = filaEquipo(equipo); return { clave: `e:${id || c?.equipo_id || equipo}`, url: logo || c?.logo || null, texto: equipo }; };
export const refCamiseta = (equipo, id) => { const c = filaEquipo(equipo); return { clave: `c:${id || c?.equipo_id || equipo}`, url: null, texto: equipo }; };
export function refJugador(jugador, equipo, id) {
  const jid = id || S.completo?.jugadores.find((j) => j.jugador === jugador && j.equipo === equipo)?.jugador_id;
  return { clave: `j:${jid || `${jugador}|${equipo}`}`, url: /^\d+$/.test(jid || "") ? `https://imagenes.feb.es/foto.aspx?c=${jid}` : null, texto: jugador };
}
/** Dirección utilizable de la imagen (data: en el Mac) o null. */
export async function fuenteImagen(ref) {
  await cargarImagenes();
  const propia = manual.get(ref.clave); if (propia) return propia;
  if (!ref.url) return null;
  if (!puedeEditarImagenes) return ref.url;
  if (!cache.has(ref.url)) cache.set(ref.url, invoke("imagen_feb", { url: ref.url }).catch(() => { cache.delete(ref.url); return null; }));
  return cache.get(ref.url);
}
const iniciales = (t) => String(t || "?").replace(/^[A-ZÑ]\.\s*/i, "").split(/\s+/).filter((p) => p.length > 1).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
/** Elemento con la imagen; mientras no llega (o si no existe) muestra las iniciales por CSS, sin texto que ensucie los CSV. */
export function foto(ref, clase = "") {
  const el = h("span", { class: `foto ${clase}`, "data-i": iniciales(ref.texto), "aria-hidden": "true" });
  fuenteImagen(ref).then((src) => { if (!src) return; const im = new Image(); im.alt = ""; im.onload = () => { el.classList.add("con"); el.replaceChildren(im); }; im.src = src; });
  return el;
}
export const nombreEquipo = (equipo, fila) => (conImagenes ? h("span", { class: "con-foto" }, foto(refEquipo(equipo, fila?.equipo_id, fila?.equipo_logo), "escudo"), h("span", { text: equipo })) : h("span", { text: equipo }));
export const nombreJugador = (r) => (conImagenes ? h("span", { class: "con-foto" }, foto(refJugador(r.jugador, r.equipo, r.jugador_id), "cara"), h("strong", { text: r.jugador })) : h("strong", { text: r.jugador }));

/** Reduce la imagen elegida a 320 px como mucho (PNG, conserva la transparencia de los escudos). */
function reducir(fichero) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(fichero), im = new Image();
    im.onload = () => { const k = Math.min(1, 320 / Math.max(im.width, im.height)), c = h("canvas", { width: Math.round(im.width * k), height: Math.round(im.height * k) }); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL("image/png")); };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error("No se pudo leer esa imagen.")); };
    im.src = url;
  });
}
/** Botón para añadir o quitar la imagen propia de un equipo o jugador (solo en la app del Mac o en acceso remoto). */
export function botonImagen(ref, etiqueta, alCambiar, etiquetaQuitar = "Quitar imagen") {
  if (!puedeEditarImagenes) return null;
  const guardar = async (datos) => { await invoke("guardar_foto", { clave: ref.clave, datos }); if (datos) manual.set(ref.clave, datos); else manual.delete(ref.clave); alCambiar?.(); };
  const fallo = (e) => dialogo("No se pudo guardar la imagen", h("p", { text: String(e?.message || e) }));
  const fichero = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) try { await guardar(await reducir(f)); } catch (e) { fallo(e); } } });
  const quitar = h("button", { type: "button", class: "btn fantasma", title: "Quitar la imagen que añadiste", onclick: () => guardar(null).catch(fallo) }, etiquetaQuitar);
  const caja = h("span", { class: "foto-edit" }, h("button", { type: "button", class: "btn fantasma", onclick: () => fichero.click() }, etiqueta), fichero);
  cargarImagenes().then(() => { if (manual.has(ref.clave)) caja.append(quitar); });
  return caja;
}
