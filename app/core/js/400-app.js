"use strict";

/* ================= App: geöffnetes Dokument, Rückgängig, Zoom, Speichern, Export ================= */

const App = {
  doc: null, ed: null, undo: [], redo: [], lastKey: "", lastT: 0, zoom: prefs.get("zoom", 0),   // 0 = einpassen
  ctx() {
    const self = this;
    return {
      get doc() { return self.doc; },
      host: $("canvasHost"), above: $("above"), below: $("below"), insp: $("insp"),
      // Änderung mit Rückgängig: gleiche Taste (key) kurz hintereinander wird zusammengefasst (Tippen)
      change(fn, key) { self.snapshot(key); fn(); self.changed(); },
      snapshot: key => self.snapshot(key),
      changed: () => self.changed(),
      fit: () => self.fit()
    };
  },
  snapshot(key) {
    const now = Date.now();
    if (key && key === this.lastKey && now - this.lastT < 1200) { this.lastT = now; return; }
    this.lastKey = key || ""; this.lastT = now;
    this.undo.push(JSON.stringify(this.doc.data)); if (this.undo.length > 200) this.undo.shift();
    this.redo = [];
    this.syncUndo();
  },
  changed() { if (!this.doc) return; this.ed.render(); this.fit(); this.save(); },
  syncUndo() { $("btnUndo").disabled = !this.undo.length; $("btnRedo").disabled = !this.redo.length; },
  step(back) {
    const from = back ? this.undo : this.redo, to = back ? this.redo : this.undo;
    if (!this.doc || !from.length) return;
    to.push(JSON.stringify(this.doc.data));
    this.doc.data = JSON.parse(from.pop());
    this.lastKey = "";
    this.mount(); this.save(); this.syncUndo();
  },
  async open(id) {
    const d = typeof id === "string" ? Docs.get(id) : id;
    if (!d || !kindOk(d.kind)) { if (d) toast("Für „" + KINDS[d.kind].name + "“ fehlt ein Feature. Du kannst es im HUB installieren."); return; }
    if (this.doc && this.doc !== d) await this.flush();
    this.doc = d; this.undo = []; this.redo = []; this.lastKey = ""; this.syncUndo();
    prefs.set("last", d.id);
    document.body.classList.remove("no-doc");
    $("welcome").hidden = true; $("editor").hidden = false; $("zoomBar").hidden = false;
    $("docName").value = d.name; $("docName").disabled = false;
    $("dragHandle").classList.remove("off");
    this.mount();
    Link.show();
    Lib.render();
    if (!d.thumb) this.save();
  },
  mount() {
    if (this.ed && this.ed.destroy) this.ed.destroy();
    // frische Fläche, damit keine Maus-Ereignisse des vorigen Editors übrig bleiben
    const old = $("canvasHost"), fresh = document.createElement("div");
    fresh.id = "canvasHost"; old.replaceWith(fresh);
    $("above").innerHTML = ""; $("below").innerHTML = ""; $("insp").innerHTML = "";
    this.ed = Editors[this.doc.kind].mount(this.ctx());
    this.ed.render();
    this.fit();
  },
  close() {
    if (this.ed && this.ed.destroy) this.ed.destroy();
    this.doc = null; this.ed = null;
    document.body.classList.add("no-doc");
    $("welcome").hidden = false; $("editor").hidden = true; $("zoomBar").hidden = true;
    $("docName").value = ""; $("docName").disabled = true;
    $("dragHandle").classList.add("off");
    $("insp").innerHTML = ""; $("canvasHost").innerHTML = ""; $("above").innerHTML = ""; $("below").innerHTML = "";
    Link.show(); Lib.render(); this.syncUndo();
  },
  async create(kind, data, name) {
    if (!kindOk(kind)) return toast("Dafür fehlt das Feature „" + (kind === "graph" ? "Funktionsgrafik" : kind) + "“. Du kannst es im HUB installieren.");
    if (kind === "image" && !data) return pickImage();
    prefs.set("lastKind", kind);
    const d = Docs.make(kind, data, name);
    await Docs.save(d);
    await this.open(d);
    return d;
  },
  /* Zoom: SVG in natürlicher Größe mal Faktor; 0 = an die Breite anpassen */
  fit() {
    const svg = $("canvasHost").querySelector("svg.main");
    if (!svg) return;
    const { w, h } = Render.size(svg);
    const avail = $("stage").clientWidth - 52 - 36;
    const z = this.zoom || clamp(avail / w, 0.3, 1.1);
    this.z = z;
    svg.style.width = Math.round(w * z) + "px"; svg.style.height = Math.round(h * z) + "px";
    svg.setAttribute("width", Math.round(w * z)); svg.setAttribute("height", Math.round(h * z));
    $("zoomVal").textContent = Math.round(z * 100) + " %";
  },
  setZoom(z) { this.zoom = z ? clamp(z, 0.25, 4) : 0; prefs.set("zoom", this.zoom); this.fit(); if (this.ed && this.ed.zoomed) this.ed.zoomed(); },
  /* Speichern (verzögert) mit Vorschaubild; danach Live-Abgleich mit Skriva */
  saveT: 0, saving: null,
  save() {
    if (!this.doc) return;
    clearTimeout(this.saveT);
    const d = this.doc;
    this.saveT = setTimeout(() => { this.saving = this.persist(d); }, 350);
  },
  async persist(d) {
    try { await refreshImages(d); } catch (e) { console.warn(e); }
    await Docs.save(d);
    Lib.render();
    Link.changed(d);
  },
  async flush() { if (this.saveT) { clearTimeout(this.saveT); this.saveT = 0; if (this.doc) await this.persist(this.doc); } else if (this.saving) await this.saving; }
};

/* ---------- Kopfzeile ---------- */
$("docName").addEventListener("input", () => { if (!App.doc) return; App.doc.name = $("docName").value || KINDS[App.doc.kind].name; App.save(); });
$("btnUndo").onclick = () => App.step(true);
$("btnRedo").onclick = () => App.step(false);
$("zoomBar").addEventListener("click", e => {
  const z = e.target.dataset.z; if (!z) return;
  if (z === "fit") return App.setZoom(0);
  App.setZoom((App.z || 1) * (z === "in" ? 1.2 : 1 / 1.2));
});
window.addEventListener("resize", () => App.fit());
function fillNewMenu() {
  const items = Object.entries(KINDS).filter(([k]) => kindOk(k));
  $("wKinds").innerHTML = items.map(([k, v]) => '<button class="w-kind" data-new="' + k + '" title="' + esc(v.desc) + '"><span class="ic">' + v.icon + "</span>" + esc(v.name) + "</button>").join("");
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-new]"); if (!b) return;
  closeMenus(); App.create(b.dataset.new);
});
$("btnTpls").onclick = () => { const open = $("wTpls").hidden; $("wTpls").hidden = !open; $("btnTpls").setAttribute("aria-expanded", open); };
$("btnHome").onclick = async () => { await App.flush(); prefs.set("last", ""); App.close(); };
bindMenu($("btnExport"), $("exportMenu"));
$("exportMenu").addEventListener("click", e => { const b = e.target.closest("[data-x]"); if (b) { closeMenus(); exportAs(b.dataset.x); } });

/* ---------- Export ---------- */
async function exportAs(kind) {
  const d = App.doc;
  if (kind === "open") return $("btnOpen").click();
  if (!d) return toast("Erst eine Grafik öffnen oder erstellen.");
  const name = fileSafe(d.name);
  try {
    if (kind === "file") { download(new Blob([JSON.stringify({ diaplot: 1, kind: d.kind, name: d.name, data: d.data }, null, 1)], { type: "application/json" }), name + ".diaplot"); return; }
    const svg = docSvg(d);
    if (kind === "svg") return download(new Blob([Render.svgString(svg)], { type: "image/svg+xml" }), name + ".svg");
    const png = await Render.png(svg, d.kind === "image" ? Math.max(1, d.data.base.w / 800) : 3);
    if (kind === "png") return download(png, name + ".png");
    if (kind === "copy") {
      const blob = await (await fetch(png)).blob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast("Als Bild kopiert. Mit Strg+V z. B. in Word, PowerPoint oder Skriva einfügen.");
    }
  } catch (e) { toast("Ging nicht: " + e.message); }
}

/* ---------- Öffnen: Diaplot-Datei, Skriva-Block oder Bild ---------- */
function pickImage() { $("fileIn").accept = "image/*"; $("fileIn").click(); }
$("btnOpen").onclick = () => { $("fileIn").accept = ".diaplot,.json,image/*"; $("fileIn").click(); };
$("fileIn").onchange = async () => { const f = $("fileIn").files[0]; $("fileIn").value = ""; if (f) openFile(f); };
async function openFile(f) {
  try {
    if (f.type.startsWith("image/")) {
      const d = await Docs.imageDoc(await readFile(f), f.name.replace(/\.[^.]+$/, ""));
      await Docs.save(d); return App.open(d);
    }
    const j = JSON.parse(await readFile(f, "text"));
    let d;
    if (j && j.diaplot && KINDS[j.kind]) d = Docs.make(j.kind, j.data, j.name);
    else d = await Docs.fromBlock(j, f.name.replace(/\.[^.]+$/, ""));
    await Docs.save(d); App.open(d);
  } catch (e) { toast("„" + f.name + "“ ließ sich nicht öffnen: " + e.message, 4000); }
}
// Im HUB (ab 2.6.1): .diaplot-Dateien, die eine andere App aus ihrem Explorer weiterreicht (z. B. aus Skriva)
if (window.hubFile && typeof window.hubFile.onFile === "function")
  window.hubFile.onFile(f => { if (f && f.data) openFile(new File([f.data], f.name, { type: "application/json" })); else toast("„" + (f && f.name) + "“ ließ sich nicht öffnen.", 4000); });
// Dateien oder Blöcke auf Diaplot ziehen
let dragDepth = 0;
const isOwnDrag = () => Drag.active;
document.addEventListener("dragenter", e => { if (isOwnDrag()) return; const t = [...e.dataTransfer.types]; if (t.includes("Files") || t.includes(Drag.TYPE)) { dragDepth++; document.body.classList.add("dropping"); } });
document.addEventListener("dragleave", () => { if (dragDepth && --dragDepth === 0) document.body.classList.remove("dropping"); });
document.addEventListener("dragover", e => { if (isOwnDrag()) return; const t = [...e.dataTransfer.types]; if (t.includes("Files") || t.includes(Drag.TYPE)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } });
document.addEventListener("drop", async e => {
  dragDepth = 0; document.body.classList.remove("dropping");
  if (isOwnDrag()) return;
  const raw = e.dataTransfer.getData(Drag.TYPE);
  const f = e.dataTransfer.files[0];
  if (!raw && !f) return;
  e.preventDefault();
  if (raw) { try { const d = await Docs.fromBlock(JSON.parse(raw)); await Docs.save(d); App.open(d); } catch (er) { toast(er.message); } return; }
  openFile(f);
});

/* ---------- Ziehen in Skriva (und andere Programme) ---------- */
const Drag = {
  TYPE: "application/x-skriva-block", active: false,
  // Inhalt: Skriva-Block (JSON), dazu HTML mit Bild (Word, PowerPoint) und eine PNG-Datei (Desktop/Explorer)
  fill(e, doc, ghost) {
    const block = Docs.toBlock(doc);
    if (!block) return e.preventDefault();
    const png = doc.flat || doc.thumb || "";
    const json = JSON.stringify(Object.assign(block, { from: "diaplot", name: doc.name }));
    const b64 = btoa(unescape(encodeURIComponent(json)));
    const dt = e.dataTransfer;
    dt.effectAllowed = "copy";
    dt.setData(Drag.TYPE, json);
    dt.setData("text/html", '<img src="' + png + '" alt="' + esc(doc.name) + '" data-skriva-block="' + b64 + '">');
    dt.setData("text/plain", doc.name);
    if (png) dt.setData("DownloadURL", (png.startsWith("data:image/jpeg") ? "image/jpeg:" + fileSafe(doc.name) + ".jpg:" : "image/png:" + fileSafe(doc.name) + ".png:") + png);
    if (ghost) try { dt.setDragImage(ghost, 20, 16); } catch (er) {}
    Drag.active = true;
    document.body.classList.add("dragging-out");
    if (Hub && Hub.dragging) Hub.dragging(json);
  },
  end() { Drag.active = false; document.body.classList.remove("dragging-out"); }
};
document.addEventListener("dragend", () => Drag.end());
$("dragHandle").addEventListener("dragstart", e => {
  if (!App.doc) return e.preventDefault();
  const g = new Image(); g.src = App.doc.thumb || ""; g.style.width = "120px";
  Drag.fill(e, App.doc, App.doc.thumb ? g : null);
});

/* ---------- Tastatur ---------- */
document.addEventListener("keydown", e => {
  const typing = e.target.matches("input, textarea, select, [contenteditable]");
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "s") { e.preventDefault(); if (Link.of(App.doc && App.doc.id)) Link.apply(); else exportAs("file"); return; }
  if (mod && e.key === "Enter") { e.preventDefault(); Link.apply(); return; }
  if (mod && e.shiftKey && k === "c") { e.preventDefault(); exportAs("copy"); return; }
  if (mod && k === "n") { e.preventDefault(); App.create(prefs.get("lastKind", "chart")); return; }
  if (mod && k === "o") { e.preventDefault(); $("btnOpen").click(); return; }
  if (typing) return;
  if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); App.step(true); return; }
  if (mod && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); App.step(false); return; }
  if (mod && (e.key === "+" || e.key === "=")) { e.preventDefault(); App.setZoom((App.z || 1) * 1.2); return; }
  if (mod && e.key === "-") { e.preventDefault(); App.setZoom((App.z || 1) / 1.2); return; }
  if (mod && e.key === "0") { e.preventDefault(); App.setZoom(0); return; }
  if (App.ed && App.ed.key) App.ed.key(e);
});
// Bild aus der Zwischenablage → neues Bild-Dokument (wenn der Editor es nicht selbst nimmt)
document.addEventListener("paste", async e => {
  if (e.target.matches("input, textarea")) return;
  const f = [...(e.clipboardData && e.clipboardData.files || [])].find(x => x.type.startsWith("image/"));
  if (!f) return;
  e.preventDefault();
  if (App.ed && App.ed.pasteImage) return App.ed.pasteImage(await readFile(f));
  openFile(f);
});
