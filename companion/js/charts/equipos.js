// Dispersión de equipos: cada equipo es su escudo, con líneas discontinuas en la media de cada eje (cuatro cuadrantes) y tooltip.
import { h, s, tip } from "../util.js";
import { fuenteImagen, refEquipo } from "../imagenes.js";

function paso(rango) { const p = 10 ** Math.floor(Math.log10(rango / 5)), r = rango / 5 / p; return p * (r > 5 ? 10 : r > 2 ? 5 : r > 1 ? 2 : 1); }
const iniciales = (t) => t.split(/\s+/).filter((p) => p.length > 2).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || t.slice(0, 2);

/** equipos: [{equipo, x, y, sel, onclick}]; mx, my: métricas {label, fmt}. */
export function dispersionEquipos({ equipos, mx, my }) {
  const W = 760, H = 520, m = { t: 16, r: 28, b: 46, l: 58 }, lado = equipos.length > 40 ? 22 : equipos.length > 20 ? 32 : 44;
  const media = (k) => equipos.reduce((a, e) => a + e[k], 0) / equipos.length;
  const dominio = (k) => { const v = equipos.map((e) => e[k]), lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || Math.abs(hi) * 0.2 || 1; return [lo - r * 0.09, hi + r * 0.09]; };
  const [x0, x1] = dominio("x"), [y0, y1] = dominio("y"), mediaX = media("x"), mediaY = media("y");
  const X = (v) => m.l + ((v - x0) / (x1 - x0)) * (W - m.l - m.r), Y = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * (H - m.t - m.b);
  const svg = s("svg", { class: "linechart scatter disp-eq", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${my.label} frente a ${mx.label}` });
  const marcas = (lo, hi, pintar) => { const p = paso(hi - lo), dec = Math.max(0, -Math.floor(Math.log10(p))); for (let v = Math.ceil(lo / p) * p; v <= hi + 1e-9; v += p) pintar(v, v.toFixed(dec).replace(".", ",")); };
  marcas(x0, x1, (v, t) => svg.append(s("line", { class: "eje", x1: X(v), x2: X(v), y1: m.t, y2: H - m.b, "stroke-dasharray": "2 4" }), s("text", { x: X(v), y: H - m.b + 16, "text-anchor": "middle" }, t)));
  marcas(y0, y1, (v, t) => svg.append(s("line", { class: "eje", x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), "stroke-dasharray": "2 4" }), s("text", { x: m.l - 7, y: Y(v) + 4, "text-anchor": "end" }, t)));
  const ref = { style: { stroke: "var(--suave)" }, "stroke-width": 1.4, "stroke-dasharray": "7 5" };
  svg.append(s("line", { class: "media-x", x1: X(mediaX), x2: X(mediaX), y1: m.t, y2: H - m.b, ...ref }), s("line", { class: "media-y", x1: m.l, x2: W - m.r, y1: Y(mediaY), y2: Y(mediaY), ...ref }));
  svg.append(s("text", { class: "eje-t", x: (m.l + W - m.r) / 2, y: H - 6, "text-anchor": "middle" }, mx.label), s("text", { class: "eje-t", transform: `translate(13 ${(m.t + H - m.b) / 2}) rotate(-90)`, "text-anchor": "middle" }, my.label));
  for (const e of equipos.slice().sort((a, b) => (a.sel ? 1 : 0) - (b.sel ? 1 : 0))) {
    const cx = X(e.x), cy = Y(e.y);
    const g = s("g", { class: "eq-punto", tabindex: 0, style: { cursor: "pointer" } });
    if (e.sel) g.append(s("circle", { cx, cy, r: lado * 0.68, style: { fill: "var(--acento-soft)", stroke: "var(--acento-texto)", "stroke-width": 2 } }));
    const marca = s("g", null, s("circle", { cx, cy, r: lado * 0.36, style: { fill: "var(--panel-2)", stroke: "var(--suave)" } }), s("text", { x: cx, y: cy + 4, "text-anchor": "middle" }, iniciales(e.equipo)));
    g.append(marca, s("rect", { x: cx - lado / 2, y: cy - lado / 2, width: lado, height: lado, fill: "transparent" }));
    fuenteImagen(refEquipo(e.equipo)).then((src) => { if (!src) return; const prueba = new Image(); prueba.onload = () => marca.replaceChildren(s("image", { href: src, x: cx - lado / 2, y: cy - lado / 2, width: lado, height: lado, preserveAspectRatio: "xMidYMid meet" })); prueba.src = src; });
    const ver = (ev) => tip.show(h("div", null, h("b", { text: e.equipo }), [[mx, e.x], [my, e.y]].map(([mm, v]) => h("div", { class: "fila" }, h("span", { class: "m", text: mm.label }), h("span", { text: mm.fmt(v) })))), ev);
    g.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") ver(ev); });
    g.addEventListener("pointermove", (ev) => { if (ev.pointerType === "mouse") tip.move(ev); });
    g.addEventListener("pointerleave", (ev) => { if (ev.pointerType === "mouse") tip.hide(); });
    g.addEventListener("focus", () => { const r = g.getBoundingClientRect(); ver({ clientX: r.right - 10, clientY: r.bottom - 10 }); });
    g.addEventListener("blur", () => tip.hide());
    g.addEventListener("click", (ev) => { if (ev.pointerType !== "mouse" && matchMedia("(hover: none)").matches) { ver(ev); return; } tip.hide(); e.onclick?.(); });
    svg.append(g);
  }
  svg.__exp = { svg, csv: { cab: ["Equipo", mx.label, my.label], filas: equipos.map((e) => [e.equipo, e.x, e.y]) } };
  return svg;
}
