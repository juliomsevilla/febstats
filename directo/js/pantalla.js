// La pantalla no debe atenuarse ni apagarse mientras se usa la app (Screen Wake Lock).
// El sistema retira el permiso al salir de la app: se vuelve a pedir al volver y con cada toque.

export const pantalla = { soportado: "wakeLock" in navigator, activa: false, error: "" };
let bloqueo = null, pidiendo = false;
const oyentes = new Set();
export const alCambiarPantalla = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const avisar = () => { for (const f of oyentes) { try { f(pantalla); } catch (e) { console.error(e); } } };

async function pedir() {
  if (!pantalla.soportado || pidiendo || (bloqueo && !bloqueo.released) || document.visibilityState !== "visible") return;
  pidiendo = true;
  try {
    bloqueo = await navigator.wakeLock.request("screen");
    pantalla.activa = true; pantalla.error = "";
    bloqueo.addEventListener("release", () => {
      pantalla.activa = false; avisar();
      setTimeout(pedir, 1000); // si sigue a la vista (p. ej. el sistema lo retiró), se recupera solo
    });
  } catch (e) {
    // Ahorro de batería u otra restricción del sistema.
    pantalla.activa = false; pantalla.error = e?.message || String(e);
  } finally { pidiendo = false; avisar(); }
}

export function mantenerPantalla() {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pedir(); });
  // Algunos navegadores solo lo conceden tras un toque del usuario.
  document.addEventListener("pointerdown", pedir, { capture: true, passive: true });
  document.addEventListener("keydown", pedir, { capture: true });
  window.addEventListener("pageshow", pedir);
  window.addEventListener("focus", pedir);
  pedir();
}
