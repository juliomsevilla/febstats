// Reproductor del editor de vídeo, local o remoto. El editor solo habla con esta interfaz: así el vídeo puede estar en su propia
// ventana (otro monitor) y marcar sigue cayendo en el segundo que se ve. Puro: sin DOM ni acceso a datos.
//
// Un reproductor es { vid, instante(), reproducir(ini, fin), olvidarTramo(), capturar(), soltar() }, donde `vid` se comporta como un <video>.
// Un canal es { enviar(msg), recibir(cb) → dejar }. Los mensajes llevan `video` y `para` ("pantalla" = la ventana del vídeo, "editor").
const EVENTOS = ["play", "pause", "timeupdate", "loadedmetadata", "seeked", "ended", "ratechange"];

export function reproductorLocal(video, capturar = null) {
  let tramo = null;
  video.addEventListener("timeupdate", () => {
    if (!tramo) return;
    if (video.currentTime < tramo.ini - 1 || video.currentTime > tramo.fin + 1) tramo = null; // el usuario se ha ido a otro punto
    else if (video.currentTime >= tramo.fin) { tramo = null; video.pause(); }
  });
  return {
    vid: video,
    instante: async (pausar = true) => { if (pausar) video.pause(); return video.currentTime; },
    reproducir: (ini, fin) => { tramo = { ini, fin }; video.currentTime = ini; video.play(); },
    olvidarTramo: () => { tramo = null; },
    capturar: async () => (capturar ? capturar() : null),
    soltar() {},
  };
}

/** Lado de la ventana del vídeo: obedece las órdenes del editor y le cuenta su estado. Devuelve la función que deja de servir. */
export function servir(local, canal, videoId) {
  const v = local.vid; let ultimo = 0;
  const estado = (evento) => canal.enviar({ video: videoId, para: "editor", tipo: "estado", n: ultimo, t: v.currentTime, duracion: v.duration || 0, pausado: v.paused, velocidad: v.playbackRate, ancho: v.videoWidth || 0, evento });
  const oyentes = EVENTOS.map((e) => { const f = () => estado(e); v.addEventListener(e, f); return [e, f]; });
  const responder = (m, valor, error) => canal.enviar({ video: videoId, para: "editor", tipo: "respuesta", n: m.n, valor, error });
  const dejar = canal.recibir(async (m) => {
    if (m.video !== videoId || m.para !== "pantalla" || m.tipo !== "orden") return;
    try {
      switch (m.orden) {
        case "play": await v.play(); break;
        case "pause": v.pause(); break;
        case "ir": v.currentTime = m.valor; break;
        case "vel": v.playbackRate = m.valor; break;
        case "tramo": local.reproducir(m.valor.ini, m.valor.fin); break;
        case "olvidar": local.olvidarTramo(); break;
        case "instante": ultimo = m.n; responder(m, await local.instante(m.valor !== false)); estado(); return;
        case "capturar": ultimo = m.n; responder(m, await local.capturar()); return;
        default: break;
      }
    } catch (x) { ultimo = m.n; responder(m, null, String(x?.message || x)); return; }
    ultimo = m.n; estado();
  });
  return () => { dejar(); for (const [e, f] of oyentes) v.removeEventListener(e, f); };
}

/** Lado del editor cuando el vídeo está en otra ventana. */
export function reproductorRemoto(canal, videoId, { ahora = () => performance.now(), espera = 1500 } = {}) {
  const et = new EventTarget();
  let n = 0, s = { t: 0, duracion: 0, pausado: true, velocidad: 1, ancho: 0, recibido: ahora() };
  const esperando = new Map();
  const orden = (o, valor) => { n++; canal.enviar({ video: videoId, para: "pantalla", tipo: "orden", n, orden: o, valor }); return n; };
  const ahoraT = () => (s.pausado ? s.t : Math.min(s.duracion || Infinity, s.t + ((ahora() - s.recibido) / 1000) * s.velocidad));
  const fijar = (cambios) => { s = { ...s, t: ahoraT(), recibido: ahora(), ...cambios }; };
  const recibir = (m) => {
    if (m.video !== videoId || m.para !== "editor") return;
    if (m.tipo === "respuesta") { const r = esperando.get(m.n); if (r) { esperando.delete(m.n); r(m); } return; }
    if (m.tipo !== "estado" || m.n < n) return; // un estado anterior a mi última orden no debe deshacerla
    s = { t: m.t, duracion: m.duracion, pausado: m.pausado, velocidad: m.velocidad, ancho: m.ancho, recibido: ahora() };
    if (m.evento) et.dispatchEvent(new Event(m.evento));
  };
  const dejar = canal.recibir(recibir);
  const pedir = (o, plazo, valor) => new Promise((res) => {
    const id = orden(o, valor); const t = setTimeout(() => { esperando.delete(id); res(null); }, plazo);
    esperando.set(id, (m) => { clearTimeout(t); res(m); });
  });
  const vid = Object.defineProperties(et, Object.getOwnPropertyDescriptors({
    get currentTime() { return ahoraT(); },
    set currentTime(x) { fijar({ t: x }); orden("ir", x); },
    get duration() { return s.duracion; },
    get paused() { return s.pausado; },
    get playbackRate() { return s.velocidad; },
    set playbackRate(x) { fijar({ velocidad: x }); orden("vel", x); },
    get readyState() { return s.duracion > 0 ? 4 : 0; },
    get videoWidth() { return s.ancho; },
    play() { fijar({ pausado: false }); orden("play"); return Promise.resolve(); },
    pause() { fijar({ pausado: true }); orden("pause"); },
    _recibir: recibir,
  }));
  return {
    vid,
    async instante(pausar = true) {
      const r = await pedir("instante", espera, pausar);
      if (r && typeof r.valor === "number") fijar(pausar ? { t: r.valor, pausado: true } : { t: r.valor });
      else if (pausar) fijar({ pausado: true });
      return s.t;
    },
    reproducir: (ini, fin) => { fijar({ t: ini, pausado: false }); orden("tramo", { ini, fin }); },
    olvidarTramo: () => { orden("olvidar"); },
    async capturar() { const r = await pedir("capturar", 15000); if (r?.error) throw new Error(r.error); return r?.valor ?? null; },
    soltar: dejar,
  };
}
