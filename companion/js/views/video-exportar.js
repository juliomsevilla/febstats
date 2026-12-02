// Exportar a un solo MP4 los recortes que se vean en la lista de reproducción, con portada opcional antes de cada uno.
import { h, dialogo } from "../util.js";
import { invoke, escuchar } from "../api.js";
import { fmt, videoEl } from "./video-comun.js";
import { asegurarConversor } from "./video-conv.js";
import { crearPortada } from "./video-portada.js";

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

/** `lista`: marcas (de listar_marcas) ya filtradas; `videos`: biblioteca; `docs`: notas y jugadas, para poner el nombre de la jugada. */
export async function dialogoExportar(lista, videos, docs) {
  const porId = new Map(videos.map((v) => [v.id, v]));
  const jugadaDe = (m) => (m.jugada_id ? docs.find((d) => d.tipo === "jugada" && d.id === String(m.jugada_id))?.titulo || "" : "");
  const filas = lista.filter((m) => porId.get(m.video_id)?.existe !== false).map((m) => ({ m, v: porId.get(m.video_id), sel: true, nombre: jugadaDe(m) || [m.boton || "Jugada", m.jugador].filter(Boolean).join(" · ") }));
  if (!filas.length) { dialogo("Exportar recortes", h("p", { text: "No hay recortes disponibles con los filtros actuales." })); return; }
  const opc = { portada: true };
  const cuerpoTabla = h("tbody"); const resumen = h("b"); const estado = h("p", { class: "vid-ayuda", role: "status" }); const barra = h("progress", { max: 1, value: 0, hidden: true, style: { width: "100%" } });
  const pintar = () => {
    const sel = filas.filter((f) => f.sel), dur = sel.reduce((s, f) => s + (f.m.t_fin - f.m.t_ini) + (opc.portada ? 3 : 0), 0);
    resumen.textContent = `${sel.length} de ${filas.length} recortes · ${fmt(dur)}`;
    cuerpoTabla.replaceChildren(...filas.map((f, i) => {
      const k = `${f.m.video_id}:${Math.floor(f.m.t_ini)}`; const img = h("img", { class: "vexp-mini", alt: "", src: caratulas.get(k) || "" });
      if (!caratulas.has(k)) fotogramaEn(f.v, f.m.t_ini + 0.5).then((d) => { if (d) { caratulas.set(k, d); img.src = d; } });
      return h("tr", null,
        h("td", null, h("input", { type: "checkbox", "aria-label": "Incluir", checked: f.sel || null, onchange: (ev) => { f.sel = ev.target.checked; pintar(); } })),
        h("td", null, img),
        h("td", null, h("input", { type: "text", value: f.nombre, "aria-label": "Nombre del recorte", onchange: (ev) => { f.nombre = ev.target.value; } })),
        h("td", { text: `${Math.round(f.m.t_fin - f.m.t_ini)} s` }), h("td", { text: f.m.video }), h("td", { text: jugadaDe(f.m) || "—" }),
        h("td", null, h("button", { type: "button", class: "btn fantasma vid-b", "aria-label": "Subir", disabled: i === 0 || null, onclick: () => { [filas[i - 1], filas[i]] = [filas[i], filas[i - 1]]; pintar(); } }, "↑"),
          h("button", { type: "button", class: "btn fantasma vid-b", "aria-label": "Bajar", disabled: i === filas.length - 1 || null, onclick: () => { [filas[i + 1], filas[i]] = [filas[i], filas[i + 1]]; pintar(); } }, "↓")));
    }));
  };
  let dejar = null, trabajando = false;
  const exportar = async () => {
    const sel = filas.filter((f) => f.sel); if (!sel.length || trabajando) return;
    if (!(await asegurarConversor())) return;
    const T = window.__TAURI__; const ruta = await T.dialog.save({ defaultPath: `${nombreDeArchivo(sel.length === 1 ? sel[0].nombre : "Recortes")}.mp4`, filters: [{ name: "MP4", extensions: ["mp4"] }] }); if (!ruta) return;
    trabajando = true; boton.disabled = true; barra.hidden = false; barra.value = 0; cancelar.hidden = false;
    try {
      const piezas = [];
      for (const [i, f] of sel.entries()) {
        estado.textContent = opc.portada ? `Preparando portada ${i + 1} de ${sel.length}…` : "Preparando…";
        piezas.push({ video_id: f.m.video_id, t_ini: f.m.t_ini, t_fin: f.m.t_fin, portada: opc.portada ? await crearPortada(f.m, f.v, f.nombre) : null });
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
  const cuerpo = h("div", { class: "vexp" },
    h("p", { class: "vid-ayuda", text: "Se unen en un solo MP4, en el orden de la tabla. Los vídeos originales no se modifican." }),
    h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: true, onchange: (ev) => { opc.portada = ev.target.checked; pintar(); } }), " Portada de 3 s antes de cada recorte (escudos y jugada, o foto y estadísticas del jugador)"),
    h("div", { class: "vexp-tabla" }, h("table", null, h("thead", null, h("tr", null, h("th", null, todos), h("th"), h("th", { text: "Nombre" }), h("th", { text: "Duración" }), h("th", { text: "Vídeo original" }), h("th", { text: "Jugada" }), h("th"))), cuerpoTabla)),
    resumen, barra, estado, h("div", { class: "nt-acciones" }, cancelar, boton));
  const d = dialogo("Exportar recortes", cuerpo);
  d.classList.add("dlg-ancho");
  d.addEventListener("close", () => { if (trabajando) invoke("cancelar_conversion"); d.classList.remove("dlg-ancho"); }, { once: true });
  pintar();
}
