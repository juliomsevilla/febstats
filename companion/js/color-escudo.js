// Color de un escudo y color de texto legible sobre él. Puro: recibe los píxeles RGBA de un canvas.
const hex = (r, g, b) => "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");

/** Color dominante sin contar blanco ni negro si hay otro con color; si solo hay grises, el más frecuente que no sea casi blanco. */
export function colorDominante(rgba) {
  const grupos = new Map();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const x = grupos.get(k) || { n: 0, r: 0, g: 0, b: 0, color: Math.max(r, g, b) - Math.min(r, g, b) >= 40, claro: Math.min(r, g, b) > 235 };
    x.n++; x.r += r; x.g += g; x.b += b; grupos.set(k, x);
  }
  const mejor = (f) => [...grupos.values()].filter(f).sort((a, b) => b.n - a.n)[0];
  const x = mejor((g) => g.color) || mejor((g) => !g.claro);
  return x ? hex(x.r / x.n, x.g / x.n, x.b / x.n) : null;
}

export function textoSobre(color) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111" : "#fff";
}
