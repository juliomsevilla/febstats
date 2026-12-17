// Dispersión SVG (uso vs eficiencia): puntos (o caras) con tooltip, líneas de referencia, cuadrantes y zoom a una zona.
import { h, s, tip, icono } from "../util.js";
import { fuenteImagen } from "../imagenes.js";

let recortes = 0;
const paso = (rango) => { const p = 10 ** Math.floor(Math.log10(rango / 6)), r = rango / 6 / p; return p * (r > 5 ? 10 : r > 2 ? 5 : r > 1 ? 2 : 1); };

/** puntos: [{x, y, r, color, imagen (ref de imagenes.js: la cara sustituye al punto), titulo, corto, filas:[[k,v]], sel, tenue, etiqueta, onclick}]
 *  refX/refY: valores de las líneas de referencia; cuadrantes: [{x:"izq"|"der", y:"arr"|"aba", texto}]
 *  vista: objeto que conserva el zoom ({d: {x0,x1,y0,y1} | null}) aunque se repinte la pantalla */
export function scatter({ puntos, ejeX, ejeY, refX, refY, cuadrantes = [], vista = { d: null } }) {
  const W = 720, H = 440, m = { t: 14, r: 16, b: 40, l: 46 }, aw = W - m.l - m.r, ah = H - m.t - m.b;
  if (!puntos.length) return h("div", { class: "vacio", text: "Sin datos" });
  const xs = puntos.map((p) => p.x), ys = puntos.map((p) => p.y);
  const todo = { x0: 0, x1: Math.ceil(Math.max(...xs, refX ?? 0) * 1.08 / 5) * 5, y0: 0, y1: Math.ceil(Math.max(...ys, refY ?? 0) * 1.08 * 10) / 10 };
  const svg = s("svg", { class: "linechart scatter", viewBox: `0 0 ${W} ${H}`, role: "img" });
  const recorte = `cara-${++recortes}`;
  let X, Y, arrastrado = false;

  const punto = (p, escala) => {
    const cx = X(p.x), cy = Y(p.y), r = p.r * escala, cursor = p.onclick ? "pointer" : "default";
    const borde = { stroke: p.sel ? "var(--acento-texto)" : p.imagen ? "var(--suave)" : "var(--panel)", "stroke-width": p.sel ? 2.4 : 1 };
    const circulo = s("circle", { cx, cy, r, style: { fill: p.imagen ? "var(--panel-2)" : p.color, "fill-opacity": p.tenue ? 0.22 : p.imagen ? 1 : 0.78, ...borde } });
    const c = s("g", { style: { cursor } }, circulo);
    if (p.imagen) {
      const iniciales = s("text", { x: cx, y: cy + r * 0.3, "text-anchor": "middle", style: { "font-size": `${r * 0.85}px` } }, p.imagen.texto.replace(/^\S+\.\s*/, "").slice(0, 2));
      c.append(iniciales);
      // la cara se recorta por arriba (xMidYMin) y el borde se repinta encima
      const cara = () => { iniciales.remove(); c.append(s("image", { href: p.src, x: cx - r, y: cy - r, width: r * 2, height: r * 2, preserveAspectRatio: "xMidYMin slice", "clip-path": `url(#${recorte})` }),
        s("circle", { cx, cy, r, style: { fill: "none", ...borde } })); };
      if (p.src) cara();
      else fuenteImagen(p.imagen).then((src) => { if (!src) return; const prueba = new Image(); prueba.onload = () => { p.src = src; cara(); }; prueba.src = src; });
    }
    const ver = (ev) => tip.show(h("div", null, h("b", { text: p.titulo }), p.filas.map(([k, v]) => h("div", { class: "fila" }, h("span", { class: "m", text: k }), h("span", { text: v })))), ev);
    c.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") ver(ev); });
    c.addEventListener("pointermove", (ev) => { if (ev.pointerType === "mouse") tip.move(ev); });
    c.addEventListener("pointerleave", (ev) => { if (ev.pointerType === "mouse") tip.hide(); });
    c.addEventListener("click", (ev) => { if (arrastrado) return; if (!p.directo && ev.pointerType !== "mouse" && matchMedia("(hover: none)").matches) { ver(ev); return; } tip.hide(); p.onclick?.(); });
    return c;
  };

  const pintar = () => {
    const d = vista.d || todo, { x0, x1, y0, y1 } = d;
    X = (v) => m.l + ((v - x0) / (x1 - x0)) * aw; Y = (v) => m.t + (1 - (v - y0) / (y1 - y0)) * ah;
    svg.replaceChildren(s("clipPath", { id: recorte, clipPathUnits: "objectBoundingBox" }, s("circle", { cx: 0.5, cy: 0.5, r: 0.5 })),
      s("rect", { x: m.l, y: m.t, width: aw, height: ah, fill: "transparent" }));
    const marcas = (lo, hi, linea) => { const p = paso(hi - lo), dec = Math.max(0, -Math.floor(Math.log10(p) + 1e-9)); for (let v = Math.ceil(lo / p - 1e-6) * p; v <= hi + 1e-9; v += p) linea(v, v.toFixed(dec).replace(".", ",")); };
    marcas(x0, x1, (v, t) => svg.append(s("line", { class: "eje", x1: X(v), x2: X(v), y1: m.t, y2: H - m.b, "stroke-dasharray": "2 4" }), s("text", { x: X(v), y: H - m.b + 15, "text-anchor": "middle" }, t)));
    marcas(y0, y1, (v, t) => svg.append(s("line", { class: "eje", x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), "stroke-dasharray": "2 4" }), s("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end" }, t)));
    svg.append(s("line", { class: "eje", x1: m.l, x2: m.l, y1: m.t, y2: H - m.b }), s("line", { class: "eje", x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b }));
    const ref = { style: { stroke: "var(--suave)" }, "stroke-width": 1.4, "stroke-dasharray": "6 4" };
    if (refX != null && refX >= x0 && refX <= x1) svg.append(s("line", { x1: X(refX), x2: X(refX), y1: m.t, y2: H - m.b, ...ref }));
    if (refY != null && refY >= y0 && refY <= y1) svg.append(s("line", { x1: m.l, x2: W - m.r, y1: Y(refY), y2: Y(refY), ...ref }));
    for (const c of cuadrantes) {
      // con zoom, el rótulo solo se pone si esa esquina sigue cayendo en su cuadrante
      if ((c.x === "izq" ? x0 >= refX : x1 <= refX) || (c.y === "arr" ? y1 <= refY : y0 >= refY)) continue;
      svg.append(s("text", { class: "cuadrante", x: c.x === "izq" ? m.l + 8 : W - m.r - 8, y: c.y === "arr" ? m.t + 16 : H - m.b - 8, "text-anchor": c.x === "izq" ? "start" : "end" }, c.texto));
    }
    svg.append(s("text", { class: "eje-t", x: (m.l + W - m.r) / 2, y: H - 4, "text-anchor": "middle" }, ejeX), s("text", { class: "eje-t", transform: `translate(12 ${(m.t + H - m.b) / 2}) rotate(-90)`, "text-anchor": "middle" }, ejeY));
    const dentro = puntos.filter((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1);
    const escala = Math.min(1.8, Math.sqrt((todo.x1 - todo.x0) / (x1 - x0))); // al acercarse, las caras crecen algo, mucho menos que la distancia entre ellas
    // los puntos tenues van debajo, los pequeños sobre los grandes para que no queden tapados y el seleccionado encima
    for (const p of dentro.sort((a, b) => (b.tenue ? 1 : 0) - (a.tenue ? 1 : 0) || (a.sel ? 1 : 0) - (b.sel ? 1 : 0) || b.r - a.r)) {
      svg.append(punto(p, escala));
      const et = p.etiqueta || (vista.d && dentro.length <= 15 ? p.corto : null);
      if (!et) continue;
      const izq = X(p.x) > W * 0.82; // cerca del borde derecho la etiqueta se pone a la izquierda del punto
      svg.append(s("text", { class: "punto-et", x: X(p.x) + (izq ? -1 : 1) * (p.r * escala + 3), y: Y(p.y) + 3, "text-anchor": izq ? "end" : "start" }, et));
    }
    quitar.disabled = menos.disabled = mano.disabled = !vista.d;
    const conMano = !!(vista.mano && vista.d);
    mano.setAttribute("aria-pressed", String(conMano)); svg.classList.toggle("sc-mano", conMano);
  };

  /** Fija la zona visible, sin salirse del gráfico entero ni pasar de 12 aumentos. */
  const ver = (cx, cy, ancho, alto) => {
    const aT = todo.x1 - todo.x0, hT = todo.y1 - todo.y0, k = Math.max(ancho / aT, alto / hT, 1 / 12); // misma escala en los dos ejes que el gráfico entero
    const w = aT * Math.min(1, k), a = hT * Math.min(1, k), x0 = Math.max(todo.x0, Math.min(todo.x1 - w, cx - w / 2)), y0 = Math.max(todo.y0, Math.min(todo.y1 - a, cy - a / 2));
    vista.d = k >= 0.999 ? null : { x0, x1: x0 + w, y0, y1: y0 + a };
    tip.hide(); pintar();
  };
  const escalar = (f) => {
    const d = vista.d || todo;
    // al acercar por primera vez se va a donde están los jugadores (su mediana), no al centro de los ejes
    const med = (v) => v.slice().sort((a, b) => a - b)[Math.floor(v.length / 2)];
    ver(vista.d ? (d.x0 + d.x1) / 2 : med(xs), vista.d ? (d.y0 + d.y1) / 2 : med(ys), (d.x1 - d.x0) * f, (d.y1 - d.y0) * f);
  };
  const boton = (texto, titulo, accion) => h("button", { type: "button", class: "btn peq", title: titulo, "aria-label": titulo, onclick: accion }, texto);
  const menos = boton("−", "Alejar", () => escalar(2)), quitar = boton("Ver todo", "Quitar el zoom", () => { vista.d = null; pintar(); });

  const mano = boton([icono("mano"), "Mover"], "Mano: arrastra para desplazarte por la zona ampliada", () => { vista.mano = !vista.mano; pintar(); });

  // arrastrar dibuja el recuadro que se amplía (o, con la mano, desplaza); doble clic acerca a ese punto
  const libre = (ev) => new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
  const enSvg = (ev) => { const p = libre(ev); return { x: Math.max(m.l, Math.min(W - m.r, p.x)), y: Math.max(m.t, Math.min(H - m.b, p.y)) }; };
  const aDatos = (q) => { const d = vista.d || todo; return { x: d.x0 + ((q.x - m.l) / aw) * (d.x1 - d.x0), y: d.y0 + (1 - (q.y - m.t) / ah) * (d.y1 - d.y0) }; };
  svg.addEventListener("pointerdown", (ev) => {
    arrastrado = false;
    const desplazar = vista.mano && vista.d;
    if (ev.button || (ev.pointerType === "touch" && !desplazar)) return; // sin la mano, el dedo desplaza la página
    ev.preventDefault();
    if (desplazar) {
      const p0 = libre(ev), d = { ...vista.d }, w = d.x1 - d.x0, alto = d.y1 - d.y0;
      const mover = (e) => {
        const p = libre(e);
        if (!arrastrado && Math.hypot(p.x - p0.x, p.y - p0.y) < 4) return;
        arrastrado = true; svg.classList.add("sc-moviendo");
        ver((d.x0 + d.x1) / 2 - ((p.x - p0.x) / aw) * w, (d.y0 + d.y1) / 2 + ((p.y - p0.y) / ah) * alto, w, alto);
      };
      const soltar = () => { svg.classList.remove("sc-moviendo"); window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); window.removeEventListener("pointercancel", soltar); };
      window.addEventListener("pointermove", mover); window.addEventListener("pointerup", soltar); window.addEventListener("pointercancel", soltar);
      return;
    }
    const ini = enSvg(ev);
    let marco = null, fin = ini;
    const mover = (e) => {
      fin = enSvg(e);
      if (!marco && Math.hypot(fin.x - ini.x, fin.y - ini.y) < 6) return;
      if (!marco) { arrastrado = true; tip.hide(); marco = s("rect", { class: "sc-marco" }); svg.append(marco); }
      for (const [k, v] of Object.entries({ x: Math.min(ini.x, fin.x), y: Math.min(ini.y, fin.y), width: Math.abs(fin.x - ini.x), height: Math.abs(fin.y - ini.y) })) marco.setAttribute(k, v);
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); window.removeEventListener("pointercancel", soltar);
      if (!marco) return;
      marco.remove();
      const a = aDatos(ini), b = aDatos(fin);
      ver((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    };
    window.addEventListener("pointermove", mover); window.addEventListener("pointerup", soltar); window.addEventListener("pointercancel", soltar);
  });
  svg.addEventListener("dblclick", (ev) => { if (vista.mano && vista.d) return; const c = aDatos(enSvg(ev)), d = vista.d || todo; ver(c.x, c.y, (d.x1 - d.x0) / 2, (d.y1 - d.y0) / 2); });

  svg.__exp = { svg, csv: { cab: ["Punto", ejeX || "X", ejeY || "Y"], filas: puntos.map((p) => [p.etiqueta || p.titulo, p.x, p.y]) } };
  pintar();
  return h("div", null,
    h("div", { class: "sc-zoom" }, h("span", { class: "vid-ayuda", text: "Arrastra un recuadro o haz doble clic para ampliar" }), boton([icono("buscar"), "+"], "Acercar", () => escalar(0.5)), menos, mano, quitar),
    svg);
}
