// Línea de tiempo y controles del vídeo, compartidos por el editor y por la ventana del vídeo. Reciben un «vid» que se comporta como
// un <video> (el de verdad o el reproductor remoto).
import { h, icono } from "../util.js";
import { fmt, nombreCuarto } from "./video-comun.js";

/** `api`: marcas() → [{ id, t_ini, t_fin, color, boton, sel }], cuartos() → [{ periodo, t_video }], nueva() → { ini, fin }|null, saltar(id). */
export function lineaTiempo(vid, api) {
  const tl = h("div", { class: "vid-tl", title: "Línea de tiempo" });
  const moverCabezal = () => { const c = tl._cabezal; if (c && vid.duration) c.style.left = `${Math.min(100, (vid.currentTime / vid.duration) * 100)}%`; };
  const pintar = () => {
    const d = vid.duration || 0, pos = (t) => (d ? Math.min(100, (t / d) * 100) : 0);
    const seg = (ini, fin, props) => h("button", { type: "button", ...props, style: `left:${pos(ini)}%;width:${pos(fin) - pos(ini)}%;${props.style || ""}` });
    const cabezal = h("i", { class: "vid-cabezal" });
    tl._cabezal = cabezal;
    const nueva = api.nueva();
    tl.replaceChildren(...api.cuartos().map((c) => h("i", { class: "vid-cuarto", style: `left:${pos(c.t_video)}%`, "data-n": nombreCuarto(c.periodo) })),
      ...api.marcas().map((e) => seg(e.t_ini, e.t_fin, { class: "vid-marca" + (e.sel ? " sel" : ""), style: `background:${e.color || "#888"}`, title: `${fmt(e.t_ini)}–${fmt(e.t_fin)} ${e.boton || ""}`, onclick: (ev) => { ev.stopPropagation(); api.saltar(e.id); } })),
      ...(nueva ? [seg(nueva.ini, nueva.fin ?? Math.max(nueva.ini, vid.currentTime), { class: "vid-marca nueva", title: "Jugada sin guardar" })] : []), cabezal);
    moverCabezal();
  };
  vid.addEventListener("timeupdate", moverCabezal);
  const aTiempo = (ev) => { const r = tl.getBoundingClientRect(); if (vid.duration) vid.currentTime = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * vid.duration; };
  tl.addEventListener("pointerdown", (ev) => { // arrastrar sobre la línea mueve el vídeo (scrubbing); una marca conserva su propio clic
    if (ev.target.closest(".vid-marca")) return;
    tl.setPointerCapture(ev.pointerId); tl.classList.add("arrastrando"); aTiempo(ev);
    const mover = (e) => aTiempo(e), soltar = () => { tl.classList.remove("arrastrando"); tl.removeEventListener("pointermove", mover); tl.removeEventListener("pointerup", soltar); };
    tl.addEventListener("pointermove", mover); tl.addEventListener("pointerup", soltar);
  });
  return { el: tl, pintar };
}

/** Controles flotantes translúcidos (aparecen al mover el ratón): código de tiempo, fotograma, reproducir y velocidad. */
export function controles(v, jkl) {
  const tc = h("output", { class: "hud-tc", "aria-label": "Tiempo" });
  const pintarTc = () => { tc.textContent = `${fmt(v.currentTime)} / ${fmt(v.duration || 0)}`; };
  const play = h("button", { type: "button", class: "btn fantasma", "aria-label": "Reproducir o pausar", onclick: () => { jkl.parar(); v.paused ? v.play() : v.pause(); } }, icono(v.paused ? "play" : "pausa"));
  const paso = (d) => h("button", { type: "button", class: "btn fantasma", title: d < 0 ? "Fotograma anterior (←)" : "Fotograma siguiente (→)", onclick: () => { jkl.parar(); v.pause(); v.currentTime = Math.max(0, v.currentTime + d / 30); } }, icono(d < 0 ? "fotAnterior" : "fotSiguiente"));
  const vel = h("select", { "aria-label": "Velocidad", onchange: (e) => { v.playbackRate = Number(e.target.value); } }, [0.25, 0.5, 1, 1.5, 2].map((x) => h("option", { value: x, selected: x === 1 || null }, `${x}×`)));
  v.addEventListener("timeupdate", pintarTc); v.addEventListener("loadedmetadata", pintarTc);
  v.addEventListener("play", () => { play.replaceChildren(icono("pausa")); }); v.addEventListener("pause", () => { play.replaceChildren(icono("play")); });
  return h("div", { class: "hud vid-hud" }, paso(-1), play, paso(1), tc, vel);
}

/** El vídeo con sus controles encima. */
export function envolverHud(elemento, v, jkl) {
  const caja = h("div", { class: "vid-wrap" }, elemento, controles(v, jkl));
  let tm = 0; caja.addEventListener("pointermove", () => { caja.classList.add("activo"); clearTimeout(tm); tm = setTimeout(() => caja.classList.remove("activo"), 2200); });
  return caja;
}
