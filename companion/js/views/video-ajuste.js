// Ventana aparte para ajustar el recorte de una jugada desde la lista de reproducción (#/video?v=ID&m=MARCA&solo=1).
import { h, vacioMsg } from "../util.js";
import { invoke } from "../api.js";
import { paramHash } from "../state.js";
import { videoEl, activarAtajos } from "./video-comun.js";
import { recortador } from "./video-recorte.js";

export async function vistaAjuste(root, id) {
  const [videos, eventos] = await Promise.all([invoke("listar_videos"), invoke("listar_eventos", { videoId: Number(id) })]);
  const video = videos.find((v) => String(v.id) === String(id)), e = eventos.find((x) => String(x.id) === paramHash("m"));
  if (!video || !e) { root.replaceChildren(vacioMsg("La jugada ya no existe", "Cierra esta ventana.")); return; }

  const vid = videoEl(video, { controls: true });
  const estado = h("p", { class: "vid-ayuda", role: "status", text: "Los cambios se guardan al momento. Cierra la ventana cuando termines." });
  let tramo = null;
  const reproducir = (ini, fin) => { tramo = { ini, fin }; vid.currentTime = ini; vid.play(); };
  const guardar = async () => {
    try { await invoke("guardar_tramo", { id: e.id, tIni: e.t_ini, tFin: e.t_fin }); estado.textContent = "Recorte guardado."; }
    catch (x) { estado.textContent = `No se pudo guardar: ${x?.message || x}`; }
  };
  const extremo = async (cual) => {
    const t = vid.currentTime;
    if (cual === "ini" ? t >= e.t_fin : t <= e.t_ini) { estado.textContent = "El final tiene que ir después del inicio."; return; }
    e[cual === "ini" ? "t_ini" : "t_fin"] = t; await guardar(); recorte.pintar();
  };
  const recorte = recortador(vid, {
    objetivo: () => ({ nueva: false, id: e.id, ini: e.t_ini, fin: e.t_fin, nombre: e.boton || "Sin etiqueta" }),
    mover: (ini, fin) => { tramo = null; e.t_ini = ini; e.t_fin = fin; },
    soltar: guardar, reproducir, cerrar: () => window.__TAURI__?.window.getCurrentWindow().close(),
  });
  vid.addEventListener("timeupdate", () => { recorte.cursor(); if (tramo && vid.currentTime >= tramo.fin) { tramo = null; vid.pause(); } });
  vid.addEventListener("loadedmetadata", () => { vid.currentTime = e.t_ini; recorte.pintar(); });
  activarAtajos((ev) => {
    if (ev.key === " ") { ev.preventDefault(); vid.paused ? vid.play() : vid.pause(); }
    else if (ev.key === "ArrowLeft") { ev.preventDefault(); vid.currentTime -= ev.shiftKey ? 10 : 3; }
    else if (ev.key === "ArrowRight") { ev.preventDefault(); vid.currentTime += ev.shiftKey ? 10 : 3; }
    else if (ev.key.toLowerCase() === "i") extremo("ini");
    else if (ev.key.toLowerCase() === "o") extremo("fin");
  }, vid);
  root.replaceChildren(h("div", { class: "vid-izq" }, vid, recorte.el, estado));
  recorte.pintar();
}
