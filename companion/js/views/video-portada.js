// Portadas de los recortes exportados: una imagen 1920×1080 por recorte, dibujada en un canvas.
// Con jugador: foto, nombre, posición y estadísticas básicas de la temporada. Solo con equipo: escudos y nombre de la jugada.
import { invoke } from "../api.js";
import { fuenteImagen } from "../imagenes.js";

const W = 1920, H = 1080, ACENTO = "#f4571d", FONDO = "#ffffff";
const f1 = (x) => (x == null ? "—" : Number(x).toFixed(1).replace(".", ","));
const POS = { base: "Base", escolta: "Escolta", alero: "Alero", "ala-pivot": "Ala-pívot", pivot: "Pívot" };
const sinMenciones = (t) => String(t || "").replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/\s+/g, " ").trim();

const cargarImg = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const payloads = new Map();
const payloadDe = (db) => { if (!db) return Promise.resolve(null); if (!payloads.has(db)) payloads.set(db, invoke("leer_payload", { db }).catch(() => null)); return payloads.get(db); };

function lineas(ctx, texto, ancho, max) {
  const out = []; let l = "";
  for (const p of String(texto).split(/\s+/).filter(Boolean)) { const t = l ? `${l} ${p}` : p; if (ctx.measureText(t).width > ancho && l) { out.push(l); l = p; } else l = t; }
  if (l) out.push(l);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/\s*\S*$/, "") + "…"; }
  return out;
}
function recuadro(ctx, img, x, y, w, h, redondo) {
  ctx.save(); ctx.beginPath();
  if (redondo) ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); else ctx.rect(x, y, w, h);
  ctx.clip();
  if (img) { const k = redondo ? Math.max(w / img.width, h / img.height) : Math.min(w / img.width, h / img.height); const iw = img.width * k, ih = img.height * k; ctx.drawImage(img, x + (w - iw) / 2, redondo ? y : y + (h - ih) / 2, iw, ih); }
  else { ctx.fillStyle = "#e4e4e7"; ctx.fillRect(x, y, w, h); }
  ctx.restore();
}

/** `m`: recorte (de listar_marcas); `video`: su vídeo; `titulo`: nombre elegido para el recorte. Devuelve un PNG como data URL. */
export async function crearPortada(m, video, titulo) {
  const db = m.grupo_db || video?.grupo_db, P = await payloadDe(db);
  const c = document.createElement("canvas"); c.width = W; c.height = H; const ctx = c.getContext("2d");
  ctx.fillStyle = FONDO; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ACENTO; ctx.fillRect(0, 0, 24, H);
  ctx.fillStyle = "#111113"; ctx.textBaseline = "alphabetic";

  const jugadores = [[m.jugador, m.jugador_id, m.equipo], [m.jugador2, m.jugador2_id, m.equipo2 || m.equipo]].filter((j) => j[0]);
  const equipos = [m.equipo, m.equipo2].filter(Boolean);
  const desc = sinMenciones(m.nota);

  const logos = await Promise.all(equipos.map(async (eq) => { const fila = P?.clasificacion?.find((x) => x.equipo === eq); return cargarImg(await fuenteImagen({ clave: `e:${fila?.equipo_id || eq}`, url: fila?.logo || null, texto: eq })); }));
  // con jugadores los escudos van pequeños arriba a la derecha; sin ellos, grandes en el centro
  const esq = 170, hueco = esq + 30, reservado = jugadores.length ? equipos.length * hueco : 0;
  if (jugadores.length) logos.forEach((l, i) => recuadro(ctx, l, W - 100 - (equipos.length - i) * hueco + 30, 60, esq, esq, false));

  ctx.font = "700 76px system-ui, sans-serif";
  const tit = lineas(ctx, titulo || m.boton || "Jugada", W - 240 - reservado, 2);
  tit.forEach((l, i) => ctx.fillText(l, 120, 150 + i * 90));
  let y = 150 + tit.length * 90 + 10;
  ctx.fillStyle = ACENTO; ctx.fillRect(120, y, 220, 8); y += 70;

  if (jugadores.length) {
    const n = jugadores.length, ancho = n === 1 ? 1500 : 800, x0 = n === 1 ? 120 : 120;
    for (let i = 0; i < n; i++) {
      const [nombre, id, equipo] = jugadores[i];
      const fila = P?.jugadores?.find((j) => (id && String(j.jugador_id) === String(id)) || (j.jugador === nombre && j.equipo === equipo));
      const img = await cargarImg(await fuenteImagen({ clave: `j:${id || `${nombre}|${equipo}`}`, url: /^\d+$/.test(String(id || "")) ? `https://imagenes.feb.es/foto.aspx?c=${id}` : null, texto: nombre }));
      const x = x0 + i * (ancho + 80), t = y + 20, cara = n === 1 ? 300 : 230;
      recuadro(ctx, img, x, t, cara, cara, true);
      ctx.fillStyle = "#111113"; ctx.font = `700 ${n === 1 ? 62 : 48}px system-ui, sans-serif`; ctx.fillText(`${fila?.dorsal ? "#" + fila.dorsal + " " : ""}${nombre}`, x + cara + 40, t + 80, ancho - cara - 40);
      ctx.fillStyle = "#55555c"; ctx.font = `500 ${n === 1 ? 38 : 30}px system-ui, sans-serif`;
      const pos = POS[i === 0 ? m.posicion : m.posicion2];
      ctx.fillText([equipo, pos].filter(Boolean).join(" · "), x + cara + 40, t + 135, ancho - cara - 40);
      if (fila) {
        ctx.fillStyle = "#111113"; ctx.font = `600 ${n === 1 ? 44 : 32}px system-ui, sans-serif`;
        const linea1 = `${fila.partidos ?? "—"} PJ · ${f1(fila.puntos_prom)} pts`, linea2 = `${f1(fila.reb_tot_prom)} reb · ${f1(fila.asistencias_prom)} ast${fila.tc_pct != null ? ` · TC ${Number(fila.tc_pct).toFixed(0)}%` : ""}`;
        ctx.fillText(linea1, x + cara + 40, t + 205, ancho - cara - 40); ctx.fillText(linea2, x + cara + 40, t + 205 + (n === 1 ? 60 : 44), ancho - cara - 40);
      }
    }
    y += 360;
  } else if (equipos.length) {
    const tam = 300, sep = 120, total = equipos.length * tam + (equipos.length - 1) * sep; let x = (W - total) / 2;
    equipos.forEach((eq, i) => { recuadro(ctx, logos[i], x, y, tam, tam, false); ctx.fillStyle = "#111113"; ctx.font = "600 40px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(eq, x + tam / 2, y + tam + 56, tam + sep - 20); ctx.textAlign = "left"; x += tam + sep; });
    y += tam + 120;
  }
  if (desc) {
    ctx.fillStyle = "#2a2a30"; ctx.font = "400 46px system-ui, sans-serif";
    lineas(ctx, desc, W - 240, Math.max(1, Math.floor((H - y - 90) / 62))).forEach((l, i) => ctx.fillText(l, 120, y + 40 + i * 62));
  }
  ctx.fillStyle = "#8a8a92"; ctx.font = "500 30px system-ui, sans-serif"; ctx.fillText("FEBstats", 120, H - 50);
  return c.toDataURL("image/png");
}
