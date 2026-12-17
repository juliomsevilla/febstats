// Ventanas que salen al marcar una jugada: acierto o fallo, y quién la hizo (camisetas con el color del escudo).
import { h, dialogo, icono } from "../util.js";
import { fuenteImagen, refEquipo, refCamiseta } from "../imagenes.js";
import { primerApellido } from "../jugada-modelo.js";
import { colorDominante, textoSobre } from "../color-escudo.js";

/** Espera a que se cierre el diálogo; `valor()` da lo elegido (null si se cierra sin elegir). */
const esperar = (d, valor) => new Promise((res) => d.addEventListener("close", () => res(valor()), { once: true }));

/** 1 = positiva, -1 = negativa, null = saltar o cerrar. */
export function pedirResultado(titulo) {
  let elegido = null;
  const poner = (v) => { elegido = v; d.close(); };
  const si = h("button", { type: "button", class: "btn vres-si", onclick: () => poner(1) }, icono("bien"), h("span", { text: "Acierto" }), h("kbd", { text: "1" }));
  const no = h("button", { type: "button", class: "btn vres-no", onclick: () => poner(-1) }, icono("cerrar"), h("span", { text: "Fallo" }), h("kbd", { text: "2" }));
  const saltar = h("button", { type: "button", class: "btn fantasma vdlg-saltar", onclick: () => d.close() }, "Saltar");
  const d = dialogo("¿Cómo salió la jugada?", h("div", { class: "vres" }, h("div", { class: "vres-bot" }, si, no), saltar), titulo);
  const alTeclar = (ev) => { if (ev.key === "1") { ev.preventDefault(); poner(1); } else if (ev.key === "2") { ev.preventDefault(); poner(-1); } };
  d.addEventListener("keydown", alTeclar);
  d.addEventListener("close", () => d.removeEventListener("keydown", alTeclar), { once: true }); // #dlg es de todas las ventanas
  si.focus();
  return esperar(d, () => elegido);
}

const SVG = "http://www.w3.org/2000/svg";
function camiseta(dorsal, relleno, franja, tinta) {
  const s = (n, a) => { const e = document.createElementNS(SVG, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
  const svg = s("svg", { viewBox: "0 0 64 64", class: "vjug-svg", "aria-hidden": "true" });
  svg.append(s("path", { d: "M22 6l-16 8 6 14 7-3v33h26V25l7 3 6-14-16-8c-2 5-6 7-10 7s-8-2-10-7z", fill: relleno, stroke: "#00000040", "stroke-width": 1.5 }),
    s("path", { d: "M19 25v33M45 25v33", stroke: franja, "stroke-width": 4, fill: "none", opacity: franja === relleno ? 0 : 1 }));
  const t = s("text", { x: 32, y: 42, "text-anchor": "middle", "font-size": dorsal.length > 2 ? 15 : 20, "font-weight": 800, fill: tinta, "font-family": "system-ui, sans-serif" });
  t.textContent = dorsal;
  svg.append(t);
  return svg;
}

/** Color del escudo leído en un canvas pequeño; null si no hay escudo o no se puede leer. */
async function colorDeEscudo(bloque) {
  try {
    const src = await fuenteImagen(refEquipo(bloque.equipo, bloque.equipo_id, bloque.logo));
    if (!src) return null;
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
    const c = document.createElement("canvas"); c.width = c.height = 48;
    const g = c.getContext("2d"); g.drawImage(img, 0, 0, 48, 48);
    return colorDominante(g.getImageData(0, 0, 48, 48).data);
  } catch { return null; }
}

/** Devuelve la clave `equipo\x01jugador` del elegido, o null. `plantilla` es el resultado de plantillaDelPartido. */
export function pedirJugador(titulo, plantilla) {
  let elegido = null;
  const bloques = plantilla.map((b) => {
    const botones = b.jugadores.map((j) => {
      const ape = primerApellido(j.jugador, j.apellidos);
      const caja = h("span", { class: "vjug-caja" });
      const pintar = (color) => {
        const c = color || "#6b7280";
        caja.replaceChildren(b.local ? camiseta(j.dorsal, c, c, textoSobre(c)) : camiseta(j.dorsal, "#ffffff", c, textoSobre(c) === "#111" ? "#111" : c));
      };
      const num = String(j.dorsal ?? "");
      fuenteImagen(refCamiseta(b.equipo, b.equipo_id)).then((src) => { // la camiseta que el usuario añadió al equipo sustituye al dibujo
        if (!src) return;
        const im = h("img", { class: "vjug-img", src, alt: "" });
        caja.replaceChildren(im, h("span", { class: "vjug-num", text: num })); caja.classList.add("con-img");
      });
      pintar(null); (b._color ||= colorDeEscudo(b)).then((c) => { if (c && !caja.classList.contains("con-img")) pintar(c); });
      const nombre = `${j.dorsal ? "#" + j.dorsal + " " : ""}${j.jugador}, ${b.equipo}`;
      return h("button", { type: "button", class: "vjug-camiseta", title: nombre, "aria-label": nombre, onclick: () => { elegido = j.clave; d.close(); } }, caja, h("span", { class: "vjug-ape", text: ape }));
    });
    return h("section", { class: "vjug-equipo" }, h("b", { text: b.equipo }), h("div", { class: "vjug-rejilla" }, botones));
  });
  const d = dialogo("¿Quién la hizo?", h("div", { class: "vjug" }, bloques, h("button", { type: "button", class: "btn fantasma vdlg-saltar", onclick: () => d.close() }, "Saltar")), titulo);
  d.classList.add("dlg-ancho");
  const limpiar = () => d.classList.remove("dlg-ancho");
  d.addEventListener("close", limpiar, { once: true });
  return esperar(d, () => elegido);
}
