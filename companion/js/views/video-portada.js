// Portadas y subtítulos de los recortes exportados, dibujados en un canvas de 1920×1080.
// La portada la propone el sistema y el usuario la retoca (o sube su propia imagen); lo que quede vacío o desmarcado no se pone.
import { asignadoEn } from "../dorsales.js";
import { h } from "../util.js";
import { invoke } from "../api.js";
import { fuenteImagen } from "../imagenes.js";
import { C } from "../court.js";

const W = 1920, H = 1080, ACENTO = "#f4571d", TINTA = "#111113", SUAVE = "#55555c";
const f1 = (x) => (x == null || !Number.isFinite(+x) ? "—" : Number(x).toFixed(1).replace(".", ","));
const porPJ = (r, k) => (r.partidos ? f1((r[k] ?? 0) / r.partidos) : "—");
const num = (k) => (r, media) => (media ? porPJ(r, k) : String(r[k] ?? 0));
const metidos = (p) => (r, media) => (media ? `${porPJ(r, p + "_aciertos")}/${porPJ(r, p + "_intentos")}` : `${r[p + "_aciertos"] ?? 0}/${r[p + "_intentos"] ?? 0}`);
const pct = (p) => (r) => (r[p + "_intentos"] ? `${f1((100 * (r[p + "_aciertos"] ?? 0)) / r[p + "_intentos"])}%` : "—");

/** `valor(fila, media)`: la fila es la del partido del recorte o, con `media`, la de la temporada. `pj` solo existe en la media. */
export const ESTADISTICAS = [
  ["pj", "Partidos jugados", (r) => String(r.partidos ?? "—")],
  ["min", "Minutos", (r, media) => (media ? porPJ(r, "minutos_total") : r.minutos || "—")], ["pts", "Puntos", num("puntos")], ["ast", "Asistencias", num("asistencias")],
  ["reb", "Rebotes", num("reb_tot")], ["of", "Rebotes ofensivos", num("reb_of")], ["def", "Rebotes defensivos", num("reb_def")],
  ["t3", "Tiros de 3", metidos("t3")], ["t3p", "% de 3", pct("t3")], ["t2", "Tiros de 2", metidos("t2")], ["t2p", "% de 2", pct("t2")],
  ["tl", "Tiros libres", metidos("tl")], ["tlp", "% TL", pct("tl")],
];
const disponibles = (media) => ESTADISTICAS.filter(([k]) => media || k !== "pj");
const cifras = (cfg, d) => (cfg.ambito === "media" ? { fila: d.jugador, tiros: d.tirosTodos, media: true } : { fila: d.linea, tiros: d.tiros, media: false });

/** `null` en título o subtítulo = el propuesto; "" = sin él. */
export const portadaNueva = (usar) => ({ usar, subtitulos: true, imagen: null, titulo: null, subtitulo: null, vinetas: "", logoLocal: true, logoVisitante: true, equipo: true, foto: true, mapa: true,
  ambito: "partido", stats: ["pj", "min", "pts", "ast", "reb", "t3", "t3p"] });

export async function cargarPortadas() {
  const m = new Map();
  for (const f of (await invoke("listar_portadas").catch(() => [])) || []) { try { m.set(f.clave, JSON.parse(f.datos)); } catch { /* portada ilegible: se propone de nuevo */ } }
  return m;
}
export const guardarPortada = (clave, cfg) => invoke("guardar_portada", { clave, datos: JSON.stringify(cfg) });

const payloads = new Map();
export const payloadDe = (db) => { if (!db) return Promise.resolve(null); if (!payloads.has(db)) payloads.set(db, invoke("leer_payload", { db }).catch(() => null)); return payloads.get(db); };
export const olvidarPayloads = () => payloads.clear();

const cargarImg = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

/** Lo que se sabe de un recorte: partido, equipos y jugador nº 1, con sus cifras y tiros en ese partido y en la temporada. */
export async function datosDe(m, video) {
  const P = await payloadDe(m.grupo_db || video?.grupo_db);
  const partido = P?.partidos.find((p) => String(p.partido_id) === String(m.partido_marca || "")) || null;
  const local = partido?.equipo_local || m.equipo || "", visitante = partido?.equipo_visitante || m.equipo2 || "";
  // quien ha jugado en dos equipos tiene una fila por equipo: vale la del partido de la jugada
  const suyas = (m.jugador_id && P?.jugadores.filter((j) => String(j.jugador_id) === String(m.jugador_id))) || [];
  const filas = suyas.length ? suyas : P?.jugadores.filter((j) => j.jugador === m.jugador) || [];
  const jugoEste = (j) => !!partido && P.partidosJugador.some((l) => l.jugador === j.jugador && l.equipo === j.equipo && String(l.partido_id) === String(partido.partido_id));
  const jugador = filas.find(jugoEste) || filas.find((j) => j.equipo === m.equipo) || filas.find((j) => j.equipo === local || j.equipo === visitante) || filas[0] || null;
  const delPartido = (x) => !!partido && !!jugador && x.jugador === jugador.jugador && x.equipo === jugador.equipo && String(x.partido_id) === String(partido.partido_id);
  const tirosTodos = jugador ? P.tiros.filter((t) => t.jugador === jugador.jugador && t.equipo === jugador.equipo) : [];
  const tiros = P?.tiros.filter(delPartido) || [], linea = P?.partidosJugador.find(delPartido) || null;
  return { P, local, visitante, jugador: jugador && asignadoEn(P, partido?.partido_id, jugador.jugador_id) ? { ...jugador, dorsal: asignadoEn(P, partido.partido_id, jugador.jugador_id) } : jugador, linea, nombre: jugador?.jugador || m.jugador || "", tiros, tirosTodos, equipo: jugador?.equipo || m.equipo || "",
    subtitulo: local && visitante ? `${local} – ${visitante}` : m.equipo || "" };
}

const imagenEquipo = async (P, eq) => { if (!eq) return null; const f = P?.clasificacion?.find((x) => x.equipo === eq); return cargarImg(await fuenteImagen({ clave: `e:${f?.equipo_id || eq}`, url: f?.logo || null, texto: eq })); };

function lineas(ctx, texto, ancho, max) {
  const out = []; let l = "";
  for (const p of String(texto).split(/\s+/).filter(Boolean)) { const t = l ? `${l} ${p}` : p; if (ctx.measureText(t).width > ancho && l) { out.push(l); l = p; } else l = t; }
  if (l) out.push(l);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/\s*\S*$/, "") + "…"; }
  return out;
}
const fuente = (ctx, peso, px, color = TINTA) => { ctx.font = `${peso} ${px}px system-ui, sans-serif`; ctx.fillStyle = color; };
function encajar(ctx, img, x, y, w, hh) {
  if (!img) return;
  const k = Math.min(w / img.width, hh / img.height), iw = img.width * k, ih = img.height * k;
  ctx.drawImage(img, x + (w - iw) / 2, y + (hh - ih) / 2, iw, ih);
}
function circulo(ctx, img, x, y, lado) {
  ctx.save(); ctx.beginPath(); ctx.arc(x + lado / 2, y + lado / 2, lado / 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "#e4e4e7"; ctx.fillRect(x, y, lado, lado);
  if (img) { const k = Math.max(lado / img.width, lado / img.height); ctx.drawImage(img, x + (lado - img.width * k) / 2, y, img.width * k, img.height * k); }
  ctx.restore();
}

/** Media pista con el aro arriba (misma geometría que court.js) y los tiros: verde dentro, rojo fuera. */
function mapaTiros(ctx, tiros, x0, y0, alto) {
  const k = alto / C.L, P = (x, y) => [x0 + y * k, y0 + x * k], KY0 = (C.W - C.KW) / 2, xEsq = C.HX + Math.sqrt(C.R3 ** 2 - (C.ESQ - C.HY) ** 2);
  const traza = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...P(...p)) : ctx.moveTo(...P(...p)))); ctx.stroke(); };
  const arco = (cx, cy, r, a0, a1) => Array.from({ length: 49 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 48; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  ctx.save();
  ctx.fillStyle = "#f6f1ea"; ctx.fillRect(x0, y0, C.W * k, alto);
  ctx.strokeStyle = "#8a8a92"; ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, C.W * k, alto);
  traza([[0, KY0], [C.KD, KY0], [C.KD, KY0 + C.KW], [0, KY0 + C.KW]]);
  traza(arco(C.KD, C.W / 2, C.FT, -Math.PI / 2, Math.PI / 2));
  const a = Math.atan2(C.ESQ - C.HY, xEsq - C.HX);
  traza([[0, C.ESQ], ...arco(C.HX, C.HY, C.R3, a, -a), [0, C.W - C.ESQ]]);
  traza(arco(C.HX, C.HY, C.RA, -Math.PI / 2, Math.PI / 2));
  traza(arco(C.L, C.W / 2, C.FT, Math.PI / 2, (3 * Math.PI) / 2));
  traza(arco(C.HX, C.HY, 0.225, 0, Math.PI * 2));
  for (const t of tiros) {
    if (t.Xinv == null || t.Yinv == null) continue;
    ctx.beginPath(); ctx.arc(...P(Math.min(C.L, t.Xinv), t.Yinv), 7, 0, Math.PI * 2);
    ctx.fillStyle = t.resultado === "acierto" ? "rgba(22,150,80,.85)" : "rgba(214,60,50,.7)"; ctx.fill();
  }
  ctx.restore();
}

function lienzo(w = W, hh = H) { const c = document.createElement("canvas"); c.width = w; c.height = hh; return c; }
function base() {
  const c = lienzo(), ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.fillStyle = ACENTO; ctx.fillRect(0, 0, 24, H);
  return [c, ctx];
}
async function subida(src) {
  const c = lienzo(), ctx = c.getContext("2d"), img = await cargarImg(src);
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); encajar(ctx, img, 0, 0, W, H);
  return c.toDataURL("image/png");
}
function titulos(ctx, titulo, subtitulo, ancho, y) {
  ctx.textAlign = "center";
  if (titulo) { fuente(ctx, 700, 70); for (const l of lineas(ctx, titulo, ancho, 2)) { ctx.fillText(l, W / 2, y); y += 82; } }
  if (subtitulo) { fuente(ctx, 500, 40, SUAVE); ctx.fillText(subtitulo, W / 2, y - 12, ancho); y += 44; }
  if (titulo || subtitulo) { ctx.fillStyle = ACENTO; ctx.fillRect(W / 2 - 110, y - 20, 220, 8); y += 20; }
  ctx.textAlign = "left";
  return y;
}
function vinetas(ctx, texto, y) {
  const puntos = String(texto || "").split("\n").map((l) => l.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);
  if (!puntos.length) return;
  const hueco = H - 60 - y, px = Math.max(26, Math.min(44, Math.floor(hueco / puntos.length / 1.4))), paso = px * 1.35;
  fuente(ctx, 400, px, "#2a2a30");
  for (const p of puntos) {
    for (const [i, l] of lineas(ctx, p, W - 300, 3).entries()) {
      if (y + paso > H - 40) return;
      y += paso;
      if (!i) ctx.fillText("•", 130, y);
      ctx.fillText(l, 175, y);
    }
  }
}

/** Portada general del vídeo: solo título, subtítulo y viñetas. */
export async function dibujarGeneral(cfg) {
  if (cfg.imagen) return subida(cfg.imagen);
  const [c, ctx] = base();
  const y = titulos(ctx, cfg.titulo ?? "Recortes", cfg.subtitulo ?? "", W - 300, 320);
  vinetas(ctx, cfg.vinetas, y + 20);
  return c.toDataURL("image/png");
}

/** Portada de un recorte. `nombre`: nombre elegido para el recorte; `d`: datosDe(). */
export async function dibujarRecorte(cfg, nombre, d) {
  if (cfg.imagen) return subida(cfg.imagen);
  const [c, ctx] = base();
  const [local, visitante] = await Promise.all([cfg.logoLocal ? imagenEquipo(d.P, d.local) : null, cfg.logoVisitante ? imagenEquipo(d.P, d.visitante) : null]);
  encajar(ctx, local, 60, 40, 180, 180);
  encajar(ctx, visitante, W - 240, 40, 180, 180);
  const y = titulos(ctx, cfg.titulo ?? nombre, cfg.subtitulo ?? d.subtitulo, W - 600, 110);
  const ALTO = 480, top = Math.max(y, 240);
  const { fila, tiros, media } = cifras(cfg, d);
  const stats = fila ? disponibles(media).filter(([k]) => cfg.stats.includes(k)) : [];
  const conFoto = cfg.foto && !!d.nombre, conMapa = cfg.mapa && tiros.length > 0;
  let abajo = top;
  if (conFoto || conMapa || stats.length) {
    const anchos = [conFoto ? 380 : 0, conMapa ? (ALTO * C.W) / C.L : 0, stats.length ? 640 : 0].filter(Boolean);
    let x = (W - anchos.reduce((s, a) => s + a, 0) - 60 * (anchos.length - 1)) / 2;
    if (conFoto) {
      const img = await cargarImg(await fuenteImagen({ clave: `j:${d.jugador?.jugador_id || `${d.nombre}|${d.equipo}`}`, url: /^\d+$/.test(String(d.jugador?.jugador_id || "")) ? `https://imagenes.feb.es/foto.aspx?c=${d.jugador.jugador_id}` : null, texto: d.nombre }));
      circulo(ctx, img, x + 20, top + 30, 340);
      ctx.textAlign = "center"; fuente(ctx, 700, 38); ctx.fillText(`${d.jugador?.dorsal ? "#" + d.jugador.dorsal + " " : ""}${d.nombre}`, x + 190, top + 430, 400);
      fuente(ctx, 500, 28, SUAVE); ctx.fillText(d.equipo, x + 190, top + 470, 400); ctx.textAlign = "left";
      x += 440;
    }
    if (conMapa) { mapaTiros(ctx, tiros, x, top, ALTO); x += (ALTO * C.W) / C.L + 60; }
    if (stats.length) {
      fuente(ctx, 700, 28, ACENTO); ctx.fillText(media ? "Media por partido" : "En este partido", x, top + 26);
      const paso = Math.min(66, (ALTO - 46) / stats.length);
      stats.forEach(([, etiqueta, valor], i) => {
        const yy = top + 46 + paso * (i + 0.72);
        fuente(ctx, 500, Math.min(32, paso * 0.62), SUAVE); ctx.fillText(etiqueta, x, yy, 430);
        fuente(ctx, 700, Math.min(40, paso * 0.74)); ctx.textAlign = "right"; ctx.fillText(valor(fila, media), x + 640, yy, 200); ctx.textAlign = "left";
      });
    }
    abajo = top + ALTO + 20;
  } else if (cfg.equipo && d.equipo) {
    const img = await imagenEquipo(d.P, d.equipo);
    if (img) { encajar(ctx, img, W / 2 - 190, top + 20, 380, 380); ctx.textAlign = "center"; fuente(ctx, 600, 40); ctx.fillText(d.equipo, W / 2, top + 456, W - 300); ctx.textAlign = "left"; abajo = top + ALTO; }
  }
  vinetas(ctx, cfg.vinetas, abajo);
  return c.toDataURL("image/png");
}

/** Texto como subtítulo: imagen transparente que ffmpeg superpone durante todo el recorte. */
export function imagenSubtitulo(texto) {
  const t = String(texto || "").trim();
  if (!t) return null;
  const c = lienzo(), ctx = c.getContext("2d");
  fuente(ctx, 600, 46);
  const ls = t.split("\n").flatMap((p) => lineas(ctx, p, W - 360, 5)).slice(0, 5);
  const paso = 60, alto = ls.length * paso + 30, ancho = Math.max(...ls.map((l) => ctx.measureText(l).width)) + 70, y = H - 50 - alto;
  ctx.fillStyle = "rgba(0,0,0,.66)"; ctx.fillRect((W - ancho) / 2, y, ancho, alto);
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ls.forEach((l, i) => ctx.fillText(l, W / 2, y + 15 + paso * (i + 0.5)));
  return c.toDataURL("image/png");
}

function reducir(fichero) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(fichero), im = new Image();
    im.onload = () => { const k = Math.min(1, W / im.width, H / im.height), c = lienzo(Math.round(im.width * k), Math.round(im.height * k)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.9)); };
    im.onerror = () => { URL.revokeObjectURL(url); mal(new Error("No se pudo leer esa imagen.")); };
    im.src = url;
  });
}

/** Editor de una portada con vista previa. Sin `datos` es la general (título, subtítulo y viñetas). Guarda al cerrar. */
export function editarPortada({ clave, cfg, nombre, datos = null, alCerrar }) {
  const vista = h("img", { class: "vpor-vista", alt: "Vista previa de la portada" });
  const propuesto = { titulo: datos ? nombre : "Recortes", subtitulo: datos ? datos.subtitulo : "" };
  let turno = 0, espera = 0;
  const pintar = () => { clearTimeout(espera); espera = setTimeout(async () => { const yo = ++turno; const png = datos ? await dibujarRecorte(cfg, nombre, datos) : await dibujarGeneral(cfg); if (yo === turno) vista.src = png; }, 150); };
  const form = h("div", { class: "vpor-form" });
  const texto = (k, etiqueta) => h("label", null, etiqueta, h("input", { type: "text", value: cfg[k] ?? propuesto[k], oninput: (ev) => { cfg[k] = ev.target.value; pintar(); } }));
  const casilla = (marcada, etiqueta, alCambiar) => h("label", { class: "vlis-casilla" }, h("input", { type: "checkbox", checked: marcada || null, onchange: (ev) => { alCambiar(ev.target.checked); pintar(); } }), etiqueta);
  const opcion = (k, etiqueta) => casilla(cfg[k], etiqueta, (v) => { cfg[k] = v; });
  const fichero = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (!f) return; try { cfg.imagen = await reducir(f); pintarForm(); pintar(); } catch (x) { form.prepend(h("p", { class: "vid-falta", text: x.message })); } } });
  const ambito = (v, etiqueta) => h("label", { class: "vlis-casilla" }, h("input", { type: "radio", name: "vpor-ambito", checked: (cfg.ambito || "partido") === v || null, onchange: () => {
    cfg.ambito = v; if (v === "media" && !cfg.stats.includes("pj")) cfg.stats = ["pj", ...cfg.stats]; pintarForm(); pintar(); } }), etiqueta);
  const pintarForm = () => form.replaceChildren(...[
    h("div", { class: "vpor-fila" }, h("button", { type: "button", class: "btn peq", onclick: () => fichero.click() }, cfg.imagen ? "Cambiar imagen…" : "Subir mi portada…"),
      cfg.imagen ? h("button", { type: "button", class: "btn peq", onclick: () => { cfg.imagen = null; pintarForm(); pintar(); } }, "Usar la propuesta") : null, fichero),
    ...(cfg.imagen ? [h("p", { class: "vid-ayuda", text: "Se usa tu imagen tal cual." })] : [
      texto("titulo", "Título"), texto("subtitulo", "Subtítulo"),
      h("label", null, "Descripción (una viñeta por línea)", h("textarea", { rows: 5, oninput: (ev) => { cfg.vinetas = ev.target.value; pintar(); } }, cfg.vinetas)),
      datos ? h("div", { class: "vpor-opc" }, datos.local ? opcion("logoLocal", `Logo de ${datos.local}`) : null, datos.visitante ? opcion("logoVisitante", `Logo de ${datos.visitante}`) : null,
        datos.nombre ? opcion("foto", "Imagen del jugador") : datos.equipo ? opcion("equipo", "Imagen del equipo") : null, cifras(cfg, datos).tiros.length ? opcion("mapa", "Mapa de tiro") : null) : null,
      datos?.jugador ? h("fieldset", { class: "vpor-opc" }, h("legend", { text: "Cifras y mapa de tiro" }), ambito("partido", "De este partido"), ambito("media", "Media de todos sus partidos")) : null,
      datos && cifras(cfg, datos).fila ? h("fieldset", { class: "vpor-opc" }, h("legend", { text: `Estadísticas de ${datos.nombre}` }),
        disponibles(cfg.ambito === "media").map(([k, t]) => casilla(cfg.stats.includes(k), t, (v) => { cfg.stats = v ? [...cfg.stats, k] : cfg.stats.filter((x) => x !== k); }))) : null,
      datos?.nombre && !cifras(cfg, datos).fila ? h("p", { class: "vid-ayuda", text: datos.jugador ? "Sin cifras de este partido: la jugada no está vinculada a un partido en el que figure este jugador. Puedes usar la media." : "Sin cifras: este jugador no está en los datos descargados." }) : null,
      h("p", { class: "vid-ayuda", text: "Lo que borres o desmarques no aparece en la portada." }),
    ]),
  ].filter(Boolean));
  const d = h("dialog", { class: "dlg-portada" });
  d.append(h("div", { class: "dlg-head" }, h("h2", { text: datos ? `Portada · ${nombre}` : "Portada general del vídeo" }), h("button", { type: "button", class: "btn primario", onclick: () => d.close() }, "Listo")),
    h("div", { class: "vpor" }, form, vista));
  d.addEventListener("close", async () => { d.remove(); cfg.usar = true; await guardarPortada(clave, cfg); alCerrar?.(); }, { once: true });
  document.body.append(d);
  pintarForm(); pintar(); d.showModal();
}
