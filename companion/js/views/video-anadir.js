// Diálogo para añadir al montaje las jugadas que quedaron fuera de los filtros de la lista.
import { h, icono } from "../util.js";
import { fmt } from "./video-comun.js";

const plegar = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** `candidatas`: jugadas que aún no están en la tabla; `alAnadir(marcas)` recibe las elegidas. Usa su propio <dialog>:
 *  el de la aplicación ya lo ocupa la ventana de exportar. */
export function dialogoAnadir({ candidatas, porId, alAnadir }) {
  const elegidas = new Set(); let texto = "", etiqueta = "";
  const lista = h("div", { class: "vanad-lista" }), boton = h("button", { type: "button", class: "btn primario" }), todas = h("button", { type: "button", class: "btn peq" }, "Marcar todas las que se ven");
  const buscar = h("input", { type: "search", placeholder: "Buscar en notas, vídeo, etiqueta o jugador…", "aria-label": "Buscar", oninput: () => { texto = buscar.value; pintar(); } });
  const etiquetas = [...new Set(candidatas.map((m) => m.boton || "Sin etiqueta"))].sort((a, b) => a.localeCompare(b, "es"));
  const filtro = h("select", { "aria-label": "Etiqueta", onchange: () => { etiqueta = filtro.value; pintar(); } }, h("option", { value: "", text: "Todas las etiquetas" }), etiquetas.map((e) => h("option", { value: e, text: e })));
  const visibles = () => { const t = plegar(texto); return candidatas.filter((m) => (!etiqueta || (m.boton || "Sin etiqueta") === etiqueta) && (!t || plegar(`${m.nota} ${m.video} ${m.boton || ""} ${m.jugador || ""}`).includes(t))); };
  const pintar = () => {
    const ver = visibles();
    boton.textContent = `Añadir ${elegidas.size}`; boton.disabled = !elegidas.size;
    lista.replaceChildren(...(ver.length ? ver.map((m) => h("label", { class: "vanad-fila" },
      h("input", { type: "checkbox", checked: elegidas.has(m.id) || null, onchange: (ev) => { ev.target.checked ? elegidas.add(m.id) : elegidas.delete(m.id); pintar(); } }),
      h("span", { class: "vlis-punto", style: `background:${m.color || "#888"}` }),
      h("span", { class: "vanad-txt" }, h("b", { text: [m.boton || "Sin etiqueta", m.jugador].filter(Boolean).join(" · ") }), h("small", { text: `${m.video} · ${fmt(m.t_ini)}${m.nota ? " · " + m.nota : ""}` })),
      m.resultado ? h("span", { class: m.resultado > 0 ? "vlis-res si" : "vlis-res no", role: "img", "aria-label": m.resultado > 0 ? "Positiva" : "Negativa" }, icono(m.resultado > 0 ? "bien" : "cerrar")) : null,
      h("i", { text: `${Math.round(m.t_fin - m.t_ini)} s` })))
      : [h("p", { class: "vid-vacio", text: candidatas.length ? "Ninguna jugada con esa búsqueda." : "No queda ninguna jugada fuera de la tabla." })]));
  };
  todas.onclick = () => { visibles().forEach((m) => elegidas.add(m.id)); pintar(); };
  const d = h("dialog", { class: "dlg-anadir" });
  boton.onclick = () => { const ms = candidatas.filter((m) => elegidas.has(m.id)); d.close(); alAnadir(ms); };
  d.append(h("div", { class: "dlg-head" }, h("h2", { text: "Añadir otras jugadas" }), h("button", { type: "button", class: "btn fantasma", "aria-label": "Cerrar", onclick: () => d.close() }, icono("cerrar"))),
    h("div", { class: "vanad" }, h("p", { class: "vid-ayuda", text: "Jugadas de todos tus vídeos que ahora no están en la tabla (los filtros de la lista las dejaron fuera). Se añaden al final." }),
      h("div", { class: "vanad-filtros" }, buscar, filtro, todas), lista, h("div", { class: "nt-acciones" }, boton)));
  d.addEventListener("close", () => d.remove(), { once: true });
  document.body.append(d); pintar(); d.showModal();
}
