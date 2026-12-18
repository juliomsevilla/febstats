// Inspector lateral: contexto en foco (equipo, jugador, partido), documentos relacionados y nota rápida vinculada.
import { h, icono } from "../util.js";
import { invoke, enEscritorio } from "../api.js";
import { contextoActual, chipsDe, tituloAuto } from "./vinculo.js";
import { panelRelacionado } from "./relacionado.js";

const CLAVE = "feb.inspector";
const pad = (n, l = 2) => String(n).padStart(l, "0");
const sello = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;

export const inspectorAbierto = () => { try { return localStorage.getItem(CLAVE) === "1"; } catch { return false; } };

/** Muestra u oculta el panel; con `forzar` lo deja en ese estado. */
export function alternarInspector(forzar) {
  const app = document.querySelector(".app"), panel = document.getElementById("inspector");
  if (!app || !panel) return;
  const abrir = forzar ?? !app.classList.contains("con-inspector");
  app.classList.toggle("con-inspector", abrir); panel.hidden = !abrir;
  try { localStorage.setItem(CLAVE, abrir ? "1" : "0"); } catch { /* sin almacenamiento */ }
  if (abrir) pintarInspector();
}

export async function pintarInspector() {
  const panel = document.getElementById("inspector");
  if (!panel || panel.hidden) return;
  const ctx = contextoActual(), hay = ctx.equipo || ctx.jugador || ctx.partido;
  const texto = h("textarea", { placeholder: "Nota rápida sobre lo que ves…", "aria-label": "Nota rápida" });
  const aviso = h("small", { class: "insp-vacio" });
  const guardar = h("button", { type: "button", class: "btn primario", onclick: async () => {
    const t = texto.value.trim(); if (!t) return;
    try { const s = sello(); await invoke("notas_crear", { meta: { ...ctx, titulo: tituloAuto("Nota rápida sobre", ctx), creada: s }, contenido: t, sello: s }); texto.value = ""; aviso.textContent = "Nota guardada."; pintarInspector(); }
    catch (e) { aviso.textContent = String(e.message || e); }
  } }, "Guardar nota");
  panel.replaceChildren(
    h("header", { class: "insp-cab" }, h("b", { text: "Inspector" }),
      h("button", { type: "button", class: "btn fantasma", title: "Cerrar (Esc)", "aria-label": "Cerrar el inspector", onclick: () => alternarInspector(false) }, icono("cerrar"))),
    h("section", null, h("h3", { text: "En foco" }),
      hay ? h("ul", { class: "insp-ctx" }, chipsDe(ctx).map((c) => h("li", { text: c }))) : h("p", { class: "insp-vacio", text: "Elige un equipo, jugador o partido en la barra superior." })),
    enEscritorio ? h("section", null, h("h3", { text: "Nota rápida" }), texto, h("div", { class: "insp-acciones" }, guardar, aviso)) : null,
    enEscritorio ? h("section", null, h("h3", { text: "Relacionado" }), await panelRelacionado({ ctx }, { titulo: "" }).catch(() => h("p", { class: "insp-vacio", text: "No disponible." }))) : null);
}
