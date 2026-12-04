// Búsqueda global (⌘F): jugadores, equipos y partidos del grupo abierto, más notas, jugadas y vídeos.
import { h } from "../util.js";
import { S, hashDe, leerHash, jugadorKey } from "../state.js";
import { cargarDocs, hashDeDoc } from "../relaciones.js";
import { enEscritorio } from "../api.js";

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const TIPO = { nota: "Nota", jugada: "Táctica", video: "Vídeo", marca: "Marca" };

async function catalogo() {
  const D = S.data, { db } = leerHash(), ir = (f) => hashDe({ view: "equipo", db, f: { gr: "", eq: "", ju: "", pa: "", ...f } });
  const L = [];
  if (D) {
    for (const e of D.equipos) L.push({ t: e, tipo: "Equipo", href: ir({ eq: e }) });
    for (const j of D.jugadores) L.push({ t: j.jugador, sub: j.equipo, tipo: "Jugador", href: hashDe({ view: "jugadores", db, f: { gr: "", eq: j.equipo, ju: jugadorKey(j.jugador, j.equipo), pa: "" } }) });
    for (const p of D.partidos) L.push({ t: `${p.equipo_local} – ${p.equipo_visitante}`, sub: (p.fecha || "").slice(0, 10), tipo: "Partido", href: hashDe({ view: "partidos", db, f: { gr: "", eq: "", ju: "", pa: String(p.partido_id) } }) });
  }
  if (enEscritorio) for (const d of await cargarDocs().catch(() => [])) L.push({ t: d.titulo || "(sin título)", tipo: TIPO[d.tipo] || d.tipo, href: hashDeDoc(d) });
  return L;
}

export async function abrirBusqueda() {
  if (document.getElementById("paleta")) return;
  const items = await catalogo();
  let res = [], sel = 0;
  const q = h("input", { type: "search", placeholder: "Buscar jugadores, equipos, partidos, notas, tácticas…", "aria-label": "Búsqueda global", autocomplete: "off" });
  const ul = h("ul", { role: "listbox" });
  const dlg = h("dialog", { id: "paleta", class: "paleta" }, q, ul);
  const ir = (r) => { if (!r) return; dlg.close(); location.hash = r.href; };
  const pintar = () => {
    const t = fold(q.value).trim();
    res = (t ? items.filter((i) => fold(i.t + " " + (i.sub || "")).includes(t)) : items.slice(0, 0)).slice(0, 40);
    sel = Math.min(sel, Math.max(0, res.length - 1));
    ul.replaceChildren(...(res.length ? res.map((r, i) => h("li", { role: "option", "aria-selected": String(i === sel), onclick: () => ir(r), onmousemove: () => { if (sel !== i) { sel = i; marcar(); } } },
      h("span", { text: r.t }), r.sub ? h("small", { text: r.sub }) : null, h("small", { text: r.tipo }))) : [h("li", { class: "insp-vacio", style: "display:block" }, t ? "Sin resultados." : "Escribe para buscar.")]));
  };
  const marcar = () => ul.querySelectorAll("li[role=option]").forEach((li, i) => { li.setAttribute("aria-selected", String(i === sel)); if (i === sel) li.scrollIntoView({ block: "nearest" }); });
  q.addEventListener("input", () => { sel = 0; pintar(); });
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(res.length - 1, sel + 1); marcar(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); marcar(); }
    else if (e.key === "Escape") { e.preventDefault(); dlg.close(); }
    else if (e.key === "Enter") { e.preventDefault(); ir(res[sel]); }
  });
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg); pintar(); dlg.showModal(); q.focus();
}
