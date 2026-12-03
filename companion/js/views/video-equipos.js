// Equipos asignados a un vídeo (además del partido vinculado): sirven para filtrar las listas de reproducción.
import { h, dialogo } from "../util.js";
import { invoke } from "../api.js";
import { payloadDe } from "./vinculo.js";

const plegar = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const equiposDe = (v) => { try { const l = JSON.parse(v?.equipos || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };

export async function elegirEquipos(v, grupos, alCerrar) {
  const marcados = new Set(equiposDe(v)), nombres = new Set(marcados);
  for (const g of grupos) for (const c of (await payloadDe(g.db))?.clasificacion || []) nombres.add(c.equipo);
  const lista = h("div", { class: "vequ-lista" }), buscar = h("input", { type: "search", placeholder: "Buscar equipo…", "aria-label": "Buscar equipo", oninput: () => pintar() });
  const pintar = () => lista.replaceChildren(...[...nombres].filter((n) => plegar(n).includes(plegar(buscar.value))).sort((a, b) => marcados.has(b) - marcados.has(a) || a.localeCompare(b, "es"))
    .map((n) => h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: marcados.has(n) || null, onchange: (ev) => { ev.target.checked ? marcados.add(n) : marcados.delete(n); } }), n)));
  pintar();
  const d = dialogo("Equipos del vídeo", h("div", { class: "nt-form" },
    h("p", { text: nombres.size ? "Marca uno o varios. Los dos equipos del partido vinculado ya cuentan sin marcarlos." : "No hay datos de la FEB descargados: descarga un grupo para elegir equipos." }),
    buscar, lista,
    h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Cancelar"),
      h("button", { type: "button", class: "btn primario", onclick: async () => {
        const equipos = [...marcados];
        try { await invoke("actualizar_video", { id: v.id, datos: { equipos } }); v.equipos = JSON.stringify(equipos); d.close(); alCerrar?.(); }
        catch (x) { dialogo("No se pudo guardar", h("p", { text: String(x?.message || x) })); }
      } }, "Guardar"))), v.titulo);
}
