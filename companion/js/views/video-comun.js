// Piezas comunes de las vistas de vídeo (biblioteca, editor y listas de reproducción).
import { h, icono } from "../util.js";
import { invoke, urlVideo } from "../api.js";
import { menciones, apunta, hashDeDoc, docsDeNotas, docsDeJugadas } from "../relaciones.js";

export const fmt = (t) => { t = Math.max(0, t || 0); const hh = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = String(Math.floor(t % 60)).padStart(2, "0"); return hh ? `${hh}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`; };
/** Periodo del partido: 1-4 cuartos, 5 en adelante prórrogas. */
export const nombreCuarto = (c) => (c == null ? "" : c <= 4 ? `${c}T` : `P${c - 4}`);
export const NOMBRES_PERIODO = [[1, "1.º cuarto"], [2, "2.º cuarto"], [3, "3.º cuarto"], [4, "4.º cuarto"], [5, "Prórroga 1"], [6, "Prórroga 2"], [7, "Prórroga 3"]];
export const fmtJuego = (c, s) => (c == null ? "" : s == null ? nombreCuarto(c) : `${nombreCuarto(c)} ${fmt(s)}`);

export const videoEl = (v, extra = {}) => h("video", { class: "vid", preload: "metadata", crossorigin: "anonymous", src: urlVideo(v), playsinline: true, ...extra });

/** Notas y jugadas, para abrir lo que se cite con [[ ]] en un texto. */
export async function cargarEnlazables() {
  const [ns, js] = await Promise.all([invoke("notas_listar").catch(() => []), invoke("listar_jugadas").catch(() => [])]);
  return [...docsDeNotas(ns), ...docsDeJugadas(js)];
}
/** Sistemas del Playbook de una marca: el vinculado y los citados en su nota (las notas antiguas o escritas a mano solo tienen la mención). */
export const sistemasDe = (m) => [...new Set([String(m.jugada_id || ""), ...menciones(m.nota).filter((x) => x.startsWith("jugada:")).map((x) => x.slice(7).trim())].filter(Boolean))];
/** `enVentana`: abre la nota o jugada en otra ventana (solo app del Mac) para consultarla sin perder el sitio del vídeo. */
export const abrirEnVentana = (hash, titulo) => invoke("abrir_ventana", { ruta: hash, titulo }).catch(() => { location.hash = hash; });
export const pintarEnlaces = (caja, docs, txt, enVentana = false) => caja.replaceChildren(...menciones(txt).map((m) => { const d = docs.find((x) => apunta(x, m));
  return d ? h("a", { class: "vid-enl", href: hashDeDoc(d), title: (d.tipo === "jugada" ? "Abrir la táctica en el Playbook" : "Abrir la nota") + (enVentana ? " en otra ventana" : ""),
    onclick: enVentana ? (ev) => { ev.preventDefault(); abrirEnVentana(hashDeDoc(d), d.titulo); } : null }, icono(d.tipo === "jugada" ? "tactica" : "notas"), d.titulo) : h("span", { class: "vid-enl rota", title: "Esa nota o táctica ya no existe" }, `⚠ ${m}`); }));

/** Atajos de teclado y limpieza de la vista activa: se retiran al cambiar de pantalla (main.js llama a __quitarAtajos). */
export function activarAtajos(teclas, vid, alSalir = null) {
  if (window.__quitarAtajos) window.__quitarAtajos();
  const manejar = (ev) => {
    if (["TEXTAREA", "INPUT", "SELECT"].includes(ev.target.tagName) || ev.ctrlKey || ev.metaKey || ev.altKey || document.getElementById("dlg")?.open) return; // escribiendo
    teclas(ev);
  };
  document.addEventListener("keydown", manejar);
  window.__quitarAtajos = () => { document.removeEventListener("keydown", manejar); try { alSalir && alSalir(); } catch { /* no impide salir */ } vid.pause(); window.__quitarAtajos = null; };
}
