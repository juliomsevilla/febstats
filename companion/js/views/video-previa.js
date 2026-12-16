// Previsualiza el montaje dentro de la aplicación: reproduce los originales en orden y enseña las mismas portadas y subtítulos
// que llevará el MP4, sin generar ningún archivo.
import { h, icono } from "../util.js";
import { urlVideo } from "../api.js";
import { fmt, videoEl } from "./video-comun.js";
import { PORTADA_S } from "./video-montaje.js";

/** `pasos`: salida de `secuencia()`; `imagenDe(paso)` → { portada, subtitulo } (data URL PNG). */
export function previsualizar({ pasos, imagenDe }) {
  if (!pasos.length) return;
  const total = pasos.reduce((s, p) => s + p.dur, 0);
  const vid = videoEl({ ruta: "" }, { controls: false }); vid.removeAttribute("src");
  const img = h("img", { class: "vprev-img", alt: "", hidden: true });
  const tiempo = h("output", { class: "vprev-t" }), cuenta = h("span", { class: "vid-ayuda" });
  const imagenes = new Map(); // paso → promesa, para tener preparada la siguiente
  const imagen = (i) => { if (!imagenes.has(i)) imagenes.set(i, imagenDe(pasos[i]).catch(() => ({ portada: null, subtitulo: null }))); return imagenes.get(i); };
  let i = -1, turno = 0, pausado = false, reloj = 0, restante = 0, desde = 0, cerrado = false;

  const pintarTiempo = () => {
    const p = pasos[i]; if (!p) return;
    const dentro = p.tipo === "portada" ? Math.min(PORTADA_S, PORTADA_S - restante / 1000) : Math.max(0, vid.currentTime - p.fila.m.t_ini);
    tiempo.textContent = `${fmt(p.ini + dentro)} / ${fmt(total)}`;
  };
  const parar = () => { clearTimeout(reloj); reloj = 0; };
  const fin = () => { parar(); vid.pause(); img.hidden = true; cuenta.textContent = "Fin del montaje"; tiempo.textContent = `${fmt(total)} / ${fmt(total)}`; };
  const ir = async (n) => {
    parar(); const yo = ++turno;
    if (n < 0) n = 0;
    if (n >= pasos.length) { i = pasos.length - 1; return fin(); }
    i = n; const p = pasos[i];
    cuenta.textContent = `Paso ${i + 1} de ${pasos.length}`;
    const im = await imagen(i); if (yo !== turno || cerrado) return;
    if (i + 1 < pasos.length) imagen(i + 1);
    if (p.tipo === "portada") {
      vid.pause(); img.src = im.portada || ""; img.hidden = !im.portada; restante = PORTADA_S * 1000;
      if (!pausado) arrancarPortada(yo);
      pintarTiempo();
    } else {
      img.src = im.subtitulo || ""; img.hidden = !im.subtitulo; img.classList.toggle("sub", !!im.subtitulo);
      const v = p.fila.v, empezar = () => { if (yo !== turno) return; vid.currentTime = p.fila.m.t_ini; if (!pausado) vid.play().catch(() => {}); };
      if (vid.dataset.id !== String(v.id)) { vid.dataset.id = String(v.id); vid.addEventListener("loadedmetadata", empezar, { once: true }); vid.src = urlVideo(v); }
      else empezar();
    }
  };
  const arrancarPortada = (yo) => { desde = performance.now(); reloj = setTimeout(() => { if (yo === turno) ir(i + 1); }, restante); };
  img.addEventListener("load", () => img.classList.toggle("portada", pasos[i]?.tipo === "portada"));
  vid.addEventListener("timeupdate", () => {
    const p = pasos[i]; if (!p || p.tipo !== "recorte" || vid.dataset.id !== String(p.fila.v.id) || vid.seeking) return;
    pintarTiempo(); if (vid.currentTime >= p.fila.m.t_fin) ir(i + 1);
  });
  vid.addEventListener("ended", () => ir(i + 1));
  vid.addEventListener("error", () => { if (!cerrado && pasos[i]?.tipo === "recorte") { cuenta.textContent = `No se puede reproducir «${pasos[i].fila.m.video}»: se salta.`; ir(i + 1); } });

  const alternar = () => {
    pausado = !pausado;
    const p = pasos[i];
    if (!p) return;
    if (p.tipo === "portada") { if (pausado) { restante -= performance.now() - desde; parar(); } else arrancarPortada(turno); }
    else pausado ? vid.pause() : vid.play().catch(() => {});
    icono_play.replaceChildren(icono(pausado ? "play" : "pausa"));
  };
  const icono_play = h("button", { type: "button", class: "btn", "aria-label": "Pausa o reproducir", onclick: alternar }, icono("pausa"));
  const d = h("dialog", { class: "dlg-previa" });
  d.append(h("div", { class: "dlg-head" }, h("h2", { text: "Previsualización" }), h("button", { type: "button", class: "btn fantasma", "aria-label": "Cerrar", onclick: () => d.close() }, icono("cerrar"))),
    h("div", { class: "vprev" }, h("div", { class: "vprev-caja" }, vid, img),
      h("div", { class: "vprev-mandos" }, h("button", { type: "button", class: "btn", "aria-label": "Paso anterior", onclick: () => ir(i - 1) }, icono("pistaAnterior")), icono_play,
        h("button", { type: "button", class: "btn", "aria-label": "Paso siguiente", onclick: () => ir(i + 1) }, icono("pistaSiguiente")), tiempo, cuenta),
      h("p", { class: "vid-ayuda", text: "Espacio: pausa · ↑/↓: paso anterior o siguiente. Es una vista aproximada: el MP4 se genera al exportar." })));
  d.addEventListener("keydown", (ev) => {
    if (ev.key === " ") { ev.preventDefault(); alternar(); } else if (ev.key === "ArrowUp") { ev.preventDefault(); ir(i - 1); } else if (ev.key === "ArrowDown") { ev.preventDefault(); ir(i + 1); }
  });
  d.addEventListener("close", () => { cerrado = true; turno++; parar(); vid.pause(); vid.removeAttribute("src"); vid.load(); d.remove(); }, { once: true });
  document.body.append(d); d.showModal(); ir(0);
}
