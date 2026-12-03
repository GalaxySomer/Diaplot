"use strict";

/* ================= Dokumente: Arten, Umwandlung in Skriva-Blöcke, Bibliothek ================= */
const KINDS = {
  chart: { name: "Diagramm", icon: "📊", desc: "Säulen, Balken, Linie, Kreis oder Punkte aus einer Tabelle" },
  plot: { name: "Koordinatensystem", icon: "📈", desc: "Funktionen zeichnen, Nullstellen und Extrempunkte" },
  draw: { name: "Zeichnung", icon: "✏️", desc: "Formen, Pfeile, Text, Skizzen und Achsen" },
  image: { name: "Bild beschriften", icon: "🖼", desc: "Pfeile, Markierungen und Text auf ein Bild" },
  graph: { name: "Funktionsgrafik", icon: "📐", desc: "Grafik-Werkzeug für Wirtschaft und Mathe", feature: "funktionsgrafik" }
};
const kindOk = k => KINDS[k] && (!KINDS[k].feature || HAS(KINDS[k].feature) || feat("GraphTool"));

const Docs = {
  list: [],
  defaults(kind) {
    if (kind === "chart") return Object.assign(Render.CHART_DEF(), { rows: [["Monat", "Einnahmen", "Ausgaben"], ["Jan", "420", "310"], ["Feb", "380", "290"], ["Mär", "510", "330"], ["Apr", "470", "360"]] });
    if (kind === "plot") return Render.PLOT_DEF();
    if (kind === "draw") return { shapes: [], h: 400, grid: true };
    if (kind === "graph") return GraphTool.normalize({ fns: [{ src: "0,5x^2 - 2", label: "f(x)", color: "#2a78d6", width: 2.2 }] });
    return null;
  },
  make(kind, data, name) {
    const now = Date.now();
    return { id: uid(), kind, name: name || KINDS[kind].name, data: data || Docs.defaults(kind), created: now, updated: now };
  },
  // Diaplot-Dokument → Block für Skriva (gleiches Format wie dort)
  toBlock(doc) {
    const d = clone(doc.data);
    if (doc.kind === "chart") return { type: "chart", chart: d };
    if (doc.kind === "plot") return { type: "plot", plot: d };
    if (doc.kind === "graph") return { type: "graph", graph: d };
    if (doc.kind === "draw") return { type: "draw", shapes: d.shapes || [], h: d.h || 400, grid: d.grid !== false };
    if (doc.kind === "image") return { type: "image", src: doc.flat || d.base.src, width: d.width || 75, caption: d.caption || "", edit: { base: d.base, shapes: d.shapes, h: d.h } };
    return null;
  },
  // Block aus Skriva → Diaplot-Dokument
  async fromBlock(b, name) {
    if (!b || !b.type) throw new Error("Unbekannter Inhalt");
    if (b.type === "chart") return Docs.make("chart", Object.assign(Render.CHART_DEF(), clone(b.chart || {})), name || (b.chart && b.chart.title) || "Diagramm");
    if (b.type === "plot") return Docs.make("plot", Object.assign(Render.PLOT_DEF(), clone(b.plot || {})), name || (b.plot && b.plot.title) || "Koordinatensystem");
    if (b.type === "graph") {
      if (!feat("GraphTool")) throw new Error("Für Funktionsgrafiken braucht Diaplot das Feature „Funktionsgrafik“. Du kannst es im HUB installieren.");
      return Docs.make("graph", GraphTool.normalize(b.graph), name || (b.graph && b.graph.title) || "Funktionsgrafik");
    }
    if (b.type === "draw") return Docs.make("draw", { shapes: clone(b.shapes || []), h: b.h || 400, grid: b.grid !== false }, name || "Zeichnung");
    if (b.type === "image") {
      if (b.edit && b.edit.base) return Docs.make("image", { base: b.edit.base, shapes: clone(b.edit.shapes || []), h: b.edit.h, width: b.width || 75, caption: b.caption || "" }, name || "Bild");
      if (!b.src) throw new Error("Der Bild-Block enthält noch kein Bild.");
      return Docs.imageDoc(b.src, name || "Bild", { width: b.width, caption: b.caption });
    }
    throw new Error("Diese Art von Block kann Diaplot nicht öffnen.");
  },
  async imageDoc(src, name, extra) {
    const im = await shrinkImage(src, 1800);
    const h = Math.round(Render.DRAW_W * im.h / im.w);
    return Docs.make("image", Object.assign({ base: { src: im.src, w: im.w, h: im.h }, shapes: [], h, width: 75, caption: "" }, extra || {}), name);
  },
  async load() { Docs.list = (await Store.all()).filter(d => d && KINDS[d.kind]).sort((a, b) => b.updated - a.updated); },
  async save(doc) { doc.updated = Date.now(); if (!Docs.list.includes(doc)) Docs.list.unshift(doc); await Store.put(doc); },
  async remove(id) { Docs.list = Docs.list.filter(d => d.id !== id); await Store.del(id); },
  get: id => Docs.list.find(d => d.id === id)
};

/* SVG eines Dokuments (ohne Bearbeitungshilfen) */
function docSvg(doc) {
  if (doc.kind === "chart") return Render.chart(doc.data);
  if (doc.kind === "plot") return Render.plot(doc.data).svg;
  if (doc.kind === "draw") return Render.draw(doc.data);
  if (doc.kind === "image") return Render.draw({ base: doc.data.base, shapes: doc.data.shapes, h: doc.data.h, grid: false });
  if (doc.kind === "graph" && feat("GraphTool")) return GraphTool.render(doc.data).svg;
  return Render.draw({ shapes: [], h: 200 });
}
// Vorschaubild und Bild für Drag & Drop erneuern
async function refreshImages(doc) {
  const svg = docSvg(doc);
  const { w } = Render.size(svg);
  const scale = doc.kind === "image" ? Math.max(1, Math.min(2.5, doc.data.base.w / w)) : 2;
  const jpg = doc.kind === "image" && /^data:image\/jpe?g/.test(doc.data.base.src);
  doc.flat = await Render.png(svg, scale, jpg ? "image/jpeg" : "image/png");
  doc.thumb = await Render.png(svg, 160 / w);
}

/* ---------- Bibliothek links ---------- */
const Lib = {
  render() {
    const q = $("libSearch").value.trim().toLowerCase();
    const list = Docs.list.filter(d => !q || d.name.toLowerCase().includes(q) || KINDS[d.kind].name.toLowerCase().includes(q));
    $("libCount").textContent = Docs.list.length || "";
    const when = t => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }); };
    $("libList").innerHTML = list.length ? list.map(d => '<div class="lib-item' + (App.doc && App.doc.id === d.id ? " on" : "") + '" draggable="true" data-id="' + d.id + '" title="Öffnen · zum Einfügen in eine Mitschrift ziehen">' +
      '<span class="th" style="background-image:url(' + (d.thumb || "") + ')"></span><span style="min-width:0"><div class="nm">' + esc(d.name) + '</div><div class="sub">' + KINDS[d.kind].icon + " " + esc(KINDS[d.kind].name) + " · " + when(d.updated) +
      (Link.of(d.id) ? ' · <span class="lk">↔ Skriva</span>' : "") + '</div></span><button class="x" data-del="' + d.id + '" title="Löschen">✕</button></div>').join("")
      : '<div class="lib-empty">' + (q ? "Nichts gefunden." : "Noch keine Grafiken.<br>Erstelle oben mit <b>＋ Neu</b> die erste.") + "</div>";
  }
};
$("libSearch").addEventListener("input", () => Lib.render());
$("libList").addEventListener("click", async e => {
  const del = e.target.closest("[data-del]");
  if (del) {
    const d = Docs.get(del.dataset.del);
    const ok = await ask("„" + d.name + "“ löschen?", [], "Löschen");
    if (!ok) return;
    await Docs.remove(d.id);
    if (App.doc && App.doc.id === d.id) App.close();
    Lib.render(); return;
  }
  const it = e.target.closest(".lib-item"); if (it) App.open(it.dataset.id);
});
$("libList").addEventListener("dragstart", e => {
  const it = e.target.closest(".lib-item"); if (!it) return;
  const d = Docs.get(it.dataset.id);
  if (!d) return;
  Drag.fill(e, d, it.querySelector(".th"));
});
$("btnLib").onclick = () => { document.body.classList.toggle("no-lib"); prefs.set("lib", !document.body.classList.contains("no-lib")); App.fit(); };
if (prefs.get("lib", true) === false) document.body.classList.add("no-lib");
