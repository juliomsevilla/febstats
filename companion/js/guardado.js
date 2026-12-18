// Registro de «guardar lo pendiente»: cada vista con edición diferida se apunta, y el Mac lo ejecuta antes de salir.
const vaciadores = new Set();

export function registrarVaciado(fn) { vaciadores.add(fn); return () => vaciadores.delete(fn); }

/** Ejecuta todos los guardados pendientes; un fallo en uno no impide los demás. */
export async function vaciarPendientes() { await Promise.allSettled([...vaciadores].map(async (f) => f())); }
