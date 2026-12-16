// «Consultar listas de reproducción»: los montajes guardados al exportar o con «Guardar sin exportar», filtrables por equipo.
import { h, vacioMsg, dialogo, icono } from "../util.js";
import { invoke } from "../api.js";
import { fmt, cargarEnlazables } from "./video-comun.js";
import { dialogoExportar } from "./video-exportar.js";

const F = { equipos: new Set() };
const fechaHora = (t) => { const d = new Date(String(t).replace(" ", "T") + "Z"); return Number.isNaN(+d) ? "" : d.toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }); };

export async function vistaListas(root) {
  if (window.__quitarAtajos) window.__quitarAtajos();
  const cab = h("div", { class: "vid-cab" }, h("a", { class: "btn peq", href: "#/video?biblioteca=1" }, "← Vídeos"), h("b", { class: "vid-h", text: "Listas de reproducción guardadas" }));
  const listas = await invoke("listar_listas");
  if (!listas.length) { root.replaceChildren(cab, vacioMsg("Aún no hay listas guardadas", "Crea una lista de reproducción y expórtala o guárdala: aparecerá aquí.")); return; }
  const equipos = [...new Set(listas.flatMap((l) => l.equipos))].sort((a, b) => a.localeCompare(b, "es"));
  for (const e of F.equipos) if (!equipos.includes(e)) F.equipos.delete(e);
  const chips = h("div", { class: "vlis-chips" }), rejilla = h("div", { class: "vlst" });
  const error = (x) => dialogo("No se pudo completar", h("p", { text: String(x?.message || x) }));
  const abrir = async (l) => {
    try {
      const [guardada, todas, videos, docs] = await Promise.all([invoke("leer_lista", { id: l.id }), invoke("listar_marcas"), invoke("listar_videos"), cargarEnlazables()]);
      await dialogoExportar({ marcas: [], todas, videos, docs, guardada, alCerrar: () => vistaListas(root) });
    } catch (x) { error(x); }
  };
  const eliminar = (l) => {
    const d = dialogo("Eliminar lista", h("div", { class: "vbib-conf" }, h("p", { text: `Se eliminará la lista «${l.nombre}».` }), h("p", { class: "vid-ayuda", text: "No se borran las jugadas ni el vídeo exportado." }),
      h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Cancelar"),
        h("button", { type: "button", class: "btn primario", onclick: async () => { d.close(); try { await invoke("borrar_lista", { id: l.id }); await vistaListas(root); } catch (x) { error(x); } } }, "Eliminar"))));
  };
  const tarjeta = (l) => {
    const nombre = h("input", { class: "vbib-tit", value: l.nombre, "aria-label": "Nombre de la lista", onchange: async () => {
      if (!nombre.value.trim()) { nombre.value = l.nombre; return; }
      l.nombre = nombre.value.trim(); await invoke("renombrar_lista", { id: l.id, nombre: l.nombre }).catch(error); },
      onkeydown: (ev) => { if (ev.key === "Enter") nombre.blur(); } });
    return h("article", { class: "card vlst-card" }, nombre,
      h("div", { class: "vid-enls" }, l.equipos.map((e) => h("span", { class: "vid-chip-s", text: e }))),
      h("div", { class: "vbib-meta", text: `${l.n} ${l.n === 1 ? "recorte" : "recortes"} · ${fmt(l.duracion)} · guardada ${fechaHora(l.modificada)}` }),
      h("div", { class: "vbib-meta", text: l.exportada ? `Exportada ${fechaHora(l.exportada)}${l.existe ? "" : " (el archivo ya no está)"}` : "Sin exportar" }),
      h("div", { class: "vbib-acc" }, h("button", { type: "button", class: "btn primario peq", onclick: () => abrir(l) }, icono("abrir"), "Abrir"),
        l.existe ? h("button", { type: "button", class: "btn peq", onclick: () => invoke("mostrar_video", { ruta: l.ruta }).catch(error) }, "Mostrar en el Finder") : null,
        h("button", { type: "button", class: "btn peq fantasma vbib-borrar", onclick: () => eliminar(l) }, "Eliminar")));
  };
  const pintar = () => {
    chips.replaceChildren(...equipos.map((e) => h("button", { type: "button", class: "vlis-chip", "aria-pressed": String(F.equipos.has(e)), onclick: () => { F.equipos.has(e) ? F.equipos.delete(e) : F.equipos.add(e); pintar(); } }, e)));
    const ver = listas.filter((l) => !F.equipos.size || l.equipos.some((e) => F.equipos.has(e)));
    rejilla.replaceChildren(...(ver.length ? ver.map(tarjeta) : [h("p", { class: "vid-vacio", text: "Ninguna lista con esos equipos." })]));
  };
  root.replaceChildren(cab, equipos.length ? h("div", { class: "card vlis-filtros" }, h("span", { class: "vid-ayuda", text: "Equipo:" }), chips) : "", rejilla);
  pintar();
}
