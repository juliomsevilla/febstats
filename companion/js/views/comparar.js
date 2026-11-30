// Pestaña «Comparar» de Equipos: pantalla dividida con las métricas de los equipos elegidos y su puesto en la liga en cada una.
import { h, vacioMsg, conAyuda } from "../util.js";
import { S } from "../state.js";
import { GRUPOS_METRICAS, metricasEquipos, puestoLiga } from "../metricas.js";
import { foto, refEquipo } from "../imagenes.js";

const MAX = 4;
const C = { db: "", equipos: [] };

export function panelComparar(f, rerender) {
  const D = S.data, todas = metricasEquipos(D), nombres = [...todas.keys()].sort((a, b) => a.localeCompare(b, "es"));
  if (nombres.length < 2) return vacioMsg("Aún no hay datos suficientes", "Hacen falta al menos dos equipos con partidos jugados.");
  C.equipos = C.equipos.filter((e) => todas.has(e));
  if (f.eq && C.foco !== f.eq && todas.has(f.eq)) C.equipos = [f.eq, ...C.equipos.filter((e) => e !== f.eq)].slice(0, MAX); // el equipo filtrado arriba entra el primero
  C.foco = f.eq;
  const orden = D.clasificacion.map((c) => c.equipo).filter((e) => todas.has(e));
  for (const e of [...orden, ...nombres]) { if (C.equipos.length >= 2) break; if (!C.equipos.includes(e)) C.equipos.push(e); }
  const elegidos = C.equipos;
  const card = h("div", null, h("h2", { text: "Comparador de equipos" }, h("span", { class: "sub", text: `medias por partido y puesto entre los ${nombres.length} equipos ${S.completo?.es_categoria && !D.ambito_grupo ? "de toda la categoría" : "del grupo"}` })));
  const cab = elegidos.map((e, i) => h("th", { scope: "col" }, h("div", { class: "cmp-cab" }, foto(refEquipo(e), "escudo grande"),
    h("select", { "aria-label": `Equipo ${i + 1}`, onchange: (ev) => { const v = ev.target.value, j = elegidos.indexOf(v); if (j >= 0) elegidos[j] = e; elegidos[i] = v; rerender(); } }, nombres.map((n) => h("option", { value: n, selected: n === e || null }, n))),
    h("small", { text: `${todas.get(e).pj} partidos` }),
    elegidos.length > 2 ? h("button", { type: "button", class: "btn fantasma", onclick: () => { elegidos.splice(i, 1); rerender(); } }, "Quitar") : null)));
  const libre = [...orden, ...nombres].find((n) => !elegidos.includes(n));
  if (elegidos.length < MAX && libre) card.append(h("div", { class: "cmp-anadir" }, h("button", { type: "button", class: "btn", onclick: () => { elegidos.push(libre); rerender(); } }, "+ Añadir equipo")));
  const filas = GRUPOS_METRICAS.flatMap(([, titulo, ms]) => [h("tr", { class: "cmp-grupo" }, h("th", { colspan: elegidos.length + 1, scope: "colgroup", text: titulo })),
    ...ms.map((m) => {
      const vals = elegidos.map((e) => todas.get(e)[m.key]), validos = vals.filter((v) => v != null);
      const mejor = m.mejor && validos.length > 1 && new Set(validos.map((v) => v.toFixed(4))).size > 1 ? (m.mejor > 0 ? Math.max(...validos) : Math.min(...validos)) : null;
      return h("tr", null, h("th", { scope: "row" }, conAyuda(m.label, m.ayuda, m.label)), elegidos.map((e, i) => {
        const p = puestoLiga(todas, e, m), tono = !p || !m.mejor ? "" : p.puesto <= Math.ceil(p.de / 3) ? "alto" : p.puesto > p.de - Math.ceil(p.de / 3) ? "bajo" : "";
        return h("td", null, h("span", { class: "cmp-v" + (mejor != null && vals[i] === mejor ? " mejor" : ""), text: m.fmt(vals[i]) }), " ", p ? h("span", { class: `cmp-p ${tono}`, title: `Puesto ${p.puesto} de ${p.de}`, text: `${p.puesto}º/${p.de}` }) : null);
      }));
    })]);
  card.append(h("div", { class: "tabla-wrap" }, h("table", { class: "tabla comparador" }, h("thead", null, h("tr", null, h("th", { scope: "col", text: "Métrica" }), cab)), h("tbody", null, filas))),
    h("p", { class: "nota-kpi", text: "En verde y en negrita, el mejor de los equipos comparados. Junto a cada valor, su puesto en la liga (1º = el mejor; en pérdidas, faltas y lo que concede, el más bajo). El color del puesto marca el tercio alto y el bajo. En métricas sin «mejor» (posesiones, intentos) el 1º es el valor más alto." }));
  return card;
}
