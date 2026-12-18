// El Mac manda `tiros` y `partidosJugador` en columnas (ver `payload::en_columnas`): aquí se rehacen las filas que usan las vistas.
const esColumnas = (x) => x && typeof x === "object" && x.__columnas === 1;

export function desdeColumnas(c) {
  const claves = Object.keys(c.cols);
  const cols = claves.map((k) => c.cols[k]);
  const filas = new Array(c.n);
  for (let i = 0; i < c.n; i++) {
    const f = {};
    for (let j = 0; j < claves.length; j++) {
      const col = cols[j];
      const v = Array.isArray(col) ? col[i] : col.i[i] == null ? null : col.d[col.i[i]];
      if (v !== null && v !== undefined) f[claves[j]] = v;
    }
    filas[i] = f;
  }
  return filas;
}

export function desplegarPayload(p) {
  if (p && typeof p === "object") for (const k of ["tiros", "partidosJugador"]) if (esColumnas(p[k])) p[k] = desdeColumnas(p[k]);
  return p;
}
