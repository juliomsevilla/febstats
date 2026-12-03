// Atajos de teclado del vídeo.
export const RESERVADAS = new Set([" ", "ArrowLeft", "ArrowRight", "C", "I", "O", "J", "K", "L", "Escape"]);

/** Identificador de tecla independiente del teclado/idioma. */
export function idTecla(ev) {
  const c = ev.code || "";
  let k = c.startsWith("Key") ? c.slice(3) : c.startsWith("Digit") ? c.slice(5) : c.startsWith("Numpad") ? "Num" + c.slice(6) : /^F\d+$/.test(c) ? c : ev.key.length === 1 ? ev.key.toUpperCase() : ev.key;
  if (["Shift", "Control", "Alt", "Meta"].includes(ev.key)) return null;
  return (ev.shiftKey ? "Shift+" : "") + k;
}

export const FOTOGRAMA = 1 / 30;

/** Desplazamiento con ←/→: un fotograma en pausa, 3 s reproduciendo, 10 s con ⇧ (como siempre). */
export function saltoFlecha(vid, ev) {
  const dir = ev.key === "ArrowLeft" ? -1 : 1;
  const paso = ev.shiftKey ? 10 : vid.paused ? FOTOGRAMA : 3;
  vid.currentTime = Math.max(0, vid.currentTime + dir * paso);
}

/** J/K/L al estilo de edición de vídeo: L avanza (pulsaciones repetidas 1×, 2×, 4×), J retrocede (el navegador no reproduce hacia atrás: se emula a saltos) y K pausa. */
export function controlJKL(vid) {
  let sentido = 0, vel = 0, reloj = 0;
  const parar = () => { clearInterval(reloj); reloj = 0; sentido = 0; vel = 0; vid.playbackRate = 1; };
  vid.addEventListener("pause", () => { if (!reloj) vid.playbackRate = 1; });
  return {
    tecla(id) {
      if (id === "K") { parar(); vid.pause(); return true; }
      if (id !== "J" && id !== "L") return false;
      const dir = id === "L" ? 1 : -1;
      vel = sentido === dir ? Math.min(4, vel * 2) : 1; sentido = dir;
      clearInterval(reloj); reloj = 0;
      if (dir > 0) { vid.playbackRate = vel; vid.play(); }
      else { vid.pause(); reloj = setInterval(() => { if (vid.currentTime <= 0) { parar(); return; } vid.currentTime = Math.max(0, vid.currentTime - 0.1 * vel * 2); }, 100); }
      return true;
    },
    parar,
  };
}
