// Equipos asignados a un vídeo (además del partido vinculado): sirven para filtrar las listas de reproducción.
import { h, dialogo } from "../util.js";
import { invoke } from "../api.js";
import { payloadDe } from "./vinculo.js";

const plegar = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const equiposDe = (v) => { try { const l = JSON.parse(v?.equipos || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };

/** Cambiar equipos o partido borra lo asignado en las marcas: se avisa antes. Devuelve false si se cancela. */
export async function confirmarBorrado(v) {
  const n = (await invoke("listar_eventos", { videoId: v.id })).filter((e) => e.equipo || e.equipo2 || e.jugador || e.jugador2).length;
  if (!n) return true;
  return new Promise((res) => {
    let seguir = false;
    const d = dialogo("Se borrarán jugadores y equipos", h("div", { class: "nt-form" },
      h("p", { text: `Se borrarán los jugadores y equipos asignados en ${n} ${n === 1 ? "jugada" : "jugadas"} de este vídeo. Las jugadas se conservan. Esta operación es irreversible.` }),
      h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Cancelar"),
        h("button", { type: "button", class: "btn primario", onclick: () => { seguir = true; d.close(); } }, "Borrar y cambiar"))), v.titulo);
    d.addEventListener("close", () => res(seguir), { once: true });
  });
}

export async function elegirEquipos(v, grupos, alCerrar) {
  const marcados = new Set(equiposDe(v)), nombres = new Set(marcados);
  for (const g of grupos) for (const c of (await payloadDe(g.db))?.clasificacion || []) nombres.add(c.equipo);
  const lista = h("div", { class: "vequ-lista" }), buscar = h("input", { type: "search", placeholder: "Buscar equipo…", "aria-label": "Buscar equipo", oninput: () => pintar() });
  const pintar = () => lista.replaceChildren(...[...nombres].filter((n) => plegar(n).includes(plegar(buscar.value))).sort((a, b) => marcados.has(b) - marcados.has(a) || a.localeCompare(b, "es"))
    .map((n) => h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: marcados.has(n) || null, onchange: (ev) => { ev.target.checked ? marcados.add(n) : marcados.delete(n); } }), n)));
  pintar();
  const d = dialogo("Equipos del vídeo", h("div", { class: "nt-form" },
    h("p", { text: nombres.size ? "Marca los equipos que estudias en este vídeo. Son los que se pueden filtrar en las listas de reproducción." : "No hay datos de la FEB descargados: descarga un grupo para elegir equipos." }),
    buscar, lista,
    h("div", { class: "nt-acciones" }, h("button", { type: "button", class: "btn", onclick: () => d.close() }, "Cancelar"),
      h("button", { type: "button", class: "btn primario", onclick: async () => {
        const equipos = [...marcados], antes = equiposDe(v);
        const cambia = antes.length && (antes.length !== marcados.size || antes.some((x) => !marcados.has(x)));
        try {
          if (cambia && !(await confirmarBorrado(v))) return; await invoke("actualizar_video", { id: v.id, datos: { equipos } }); v.equipos = JSON.stringify(equipos); d.close(); alCerrar?.(); }
        catch (x) { dialogo("No se pudo guardar", h("p", { text: String(x?.message || x) })); }
      } }, "Guardar"))), v.titulo);
}
