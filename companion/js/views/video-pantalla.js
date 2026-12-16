// Ventana del vídeo (otro monitor): reproduce el archivo y enseña la línea de tiempo y el recorte; todo lo demás (marcar, notas, tabla)
// lo hace el editor, que le manda por un canal las marcas y recibe las acciones. #/video?v=ID&pantalla=1[&t=SEG]
import { h, icono, vacioMsg } from "../util.js";
import { invoke } from "../api.js";
import { paramHash } from "../state.js";
import { videoEl, activarAtajos } from "./video-comun.js";
import { idTecla, saltoFlecha, controlJKL } from "./video-teclas.js";
import { recortador } from "./video-recorte.js";
import { lineaTiempo, envolverHud } from "./video-linea.js";
import { reproductorLocal, servir } from "./video-reproductor.js";

/** Canal entre las dos ventanas por los eventos de Tauri. Cada ventana recibe también sus propios mensajes, pero filtra por `para`. */
export function canalTauri() {
  const T = window.__TAURI__.event;
  return {
    enviar: (m) => { T.emit("video-pantalla", m).catch(() => {}); },
    recibir: (cb) => {
      let off = null, cerrado = false;
      T.listen("video-pantalla", (e) => cb(e.payload)).then((f) => { if (cerrado) f(); else off = f; });
      return () => { cerrado = true; if (off) off(); };
    },
  };
}

export async function vistaPantalla(root, id) {
  const videos = await invoke("listar_videos");
  const video = videos.find((v) => String(v.id) === String(id));
  if (!video) { root.replaceChildren(vacioMsg("El vídeo ya no existe", "Cierra esta ventana.")); return; }
  const idV = video.id, canal = canalTauri();
  const el = videoEl(video, { controls: true });
  const capturar = async () => {
    if (!el.videoWidth) return null;
    const c = document.createElement("canvas"); c.width = el.videoWidth; c.height = el.videoHeight;
    c.getContext("2d").drawImage(el, 0, 0);
    return c.toDataURL("image/png");
  };
  const local = reproductorLocal(el, capturar);
  const dejarServir = servir(local, canal, idV);
  const accion = (a, extra = {}) => canal.enviar({ video: idV, para: "editor", tipo: "accion", accion: a, ...extra });

  let vista = { objetivo: null, marcas: [], cuartos: [], nueva: null }, presionado = false;
  document.addEventListener("pointerdown", () => { presionado = true; });
  document.addEventListener("pointerup", () => { presionado = false; });
  const linea = lineaTiempo(el, { marcas: () => vista.marcas, cuartos: () => vista.cuartos, nueva: () => vista.nueva, saltar: (m) => accion("saltar", { id: m }) });
  const recorte = recortador(el, {
    objetivo: () => vista.objetivo,
    mover: (ini, fin) => { if (vista.objetivo) { vista.objetivo = { ...vista.objetivo, ini, fin }; } accion("mover", { ini, fin }); },
    soltar: () => accion("soltar"),
    inicio: () => accion("inicio"), fin: () => accion("fin"), descartar: () => accion("descartar"), cerrar: () => accion("cerrar"), guardarSinEtiqueta: () => accion("guardarSinEtiqueta"),
    reproducir: (ini, fin) => local.reproducir(ini, fin),
  });
  const dejarVista = canal.recibir((m) => {
    if (m.video !== idV || m.para !== "pantalla" || m.tipo !== "vista" || presionado) return; // no pisar un tirador mientras se arrastra
    vista = { objetivo: m.objetivo, marcas: m.marcas, cuartos: m.cuartos, nueva: m.nueva };
    linea.pintar(); recorte.pintar();
  });

  const jkl = controlJKL(el);
  activarAtajos((ev) => {
    if (ev.key === " ") { ev.preventDefault(); jkl.parar(); el.paused ? el.play() : el.pause(); return; }
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); jkl.parar(); saltoFlecha(el, ev); return; }
    const tid = idTecla(ev);
    if (tid && jkl.tecla(tid)) { ev.preventDefault(); return; }
    ev.preventDefault();
    canal.enviar({ video: idV, para: "editor", tipo: "tecla", key: ev.key, code: ev.code, shiftKey: ev.shiftKey });
  }, el, () => { dejarVista(); dejarServir(); });

  const traer = h("button", { type: "button", class: "btn", onclick: () => window.__TAURI__.window.getCurrentWindow().close() }, icono("cerrar"), "Traer el vídeo");
  root.replaceChildren(h("div", { class: "vid-pantalla" }, h("div", { class: "vid-pantalla-cab" }, h("b", { text: video.titulo }), traer),
    envolverHud(el, el, jkl), linea.el, recorte.el));
  recorte.pintar();
  const t = Number(paramHash("t")) || 0;
  const ir = () => { if (t > 0) el.currentTime = t; canal.enviar({ video: idV, para: "editor", tipo: "lista" }); };
  if (el.readyState >= 1) ir(); else el.addEventListener("loadedmetadata", ir, { once: true });
}
