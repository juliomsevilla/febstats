// Pestaña «Posiciones»: el equipo sobre las cinco posiciones; quien juega en dos vecinas ocupa las dos columnas.
import { h } from "../util.js";
import { POSICIONES, ORDEN_POS, tramo } from "../posiciones.js";
import { conImagenes, foto, refJugador } from "../imagenes.js";

const CLASE_ROL = { "Referente": "rol-ref", "Infrautilizado": "rol-infra", "Punto débil": "rol-debil" };

/** `alPulsar(j)` abre la ficha; `alAsignar(j, posicion)` pone la principal (null: solo lectura). */
export function mosaicoPosiciones(jugadores, { alPulsar, alAsignar }) {
  const orden = jugadores.slice().sort((a, b) => (b.minutos_total || 0) - (a.minutos_total || 0));
  const carta = (j, extra) => h("button", { type: "button", class: `pos-carta ${CLASE_ROL[j.rol] || ""}`, title: `${j.jugador}${j.rol ? " · " + j.rol : ""}`, onclick: () => alPulsar(j) },
    conImagenes ? foto(refJugador(j.jugador, j.equipo, j.jugador_id), "cara grande") : null,
    h("b", { text: `${j.dorsal ? "#" + j.dorsal + " " : ""}${j.jugador}` }),
    j.rol && CLASE_ROL[j.rol] ? h("small", { class: "pos-rol", text: j.rol }) : null, extra);
  const colocados = orden.map((j) => {
    const t = tramo(j.posicion, j.posicion2);
    if (!t) return null;
    const lejos = j.posicion2 && t[0] === t[1] ? h("small", { text: `también ${POSICIONES[j.posicion2]}` }) : null;
    const c = carta(j, lejos); c.style.gridColumn = `${t[0]} / ${t[1] + 1}`;
    return c;
  }).filter(Boolean);
  const sin = orden.filter((j) => !tramo(j.posicion, j.posicion2));
  return h("div", { class: "pos" },
    h("div", { class: "pos-rejilla pos-cab" }, ORDEN_POS.map((k, i) => h("div", null, h("i", { text: String(i + 1) }), h("span", { text: POSICIONES[k] })))),
    colocados.length ? h("div", { class: "pos-rejilla pos-cartas" }, colocados) : h("p", { class: "vid-ayuda", text: "Aún no hay ningún jugador con posición principal." }),
    h("div", { class: "pos-leyenda" }, Object.entries(CLASE_ROL).map(([rol, c]) => h("span", null, h("i", { class: c }), rol)), h("span", null, h("i"), "Secundario o sin rol")),
    sin.length ? h("div", { class: "pos-sin" }, h("h3", { text: `Sin posición (${sin.length})` }),
      h("div", { class: "pos-sin-lista" }, sin.map((j) => h("div", null, carta(j),
        alAsignar && j.jugador_id ? h("select", { "aria-label": `Posición principal de ${j.jugador}`, onchange: (ev) => alAsignar(j, ev.target.value) },
          h("option", { value: "", text: "Posición…" }), ORDEN_POS.map((k) => h("option", { value: k, text: POSICIONES[k] }))) : null)))) : null);
}
