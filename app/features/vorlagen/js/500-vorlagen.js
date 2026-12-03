"use strict";

/* ================= Vorlagen ================= */
const TEMPLATES = (() => {
  const box = (x, y, w, h, text, fc, extra) => [
    Object.assign({ t: "rect", x1: x, y1: y, x2: x + w, y2: y + h, color: "#1f2933", w: 2, fill: true, fc, fo: 1, r: 10 }, extra || {}),
    { t: "text", x1: x + 14, y1: y + h / 2 - 11, text, color: "#1f2933", size: 18, w: 2 }];
  const arrow = (x1, y1, x2, y2) => ({ t: "arrow", x1, y1, x2, y2, color: "#5f6b7a", w: 2 });
  const flow = [...box(300, 30, 200, 56, "Start", "#d9f2ef", { t: "ellipse" }), arrow(400, 86, 400, 130), ...box(280, 130, 240, 60, "Daten einlesen", "#e5eefc"), arrow(400, 190, 400, 236),
    { t: "triangle", x1: 300, y1: 236, x2: 500, y2: 330, color: "#1f2933", w: 2, fill: true, fc: "#fff3d9", fo: 1 }, { t: "text", x1: 362, y1: 296, text: "Gültig?", color: "#1f2933", size: 18, w: 2 },
    arrow(500, 300, 600, 300), { t: "text", x1: 520, y1: 272, text: "nein", color: "#e34948", size: 15, w: 2 }, ...box(600, 272, 160, 56, "Fehler", "#fdecef"),
    arrow(400, 330, 400, 380), { t: "text", x1: 410, y1: 342, text: "ja", color: "#12804a", size: 15, w: 2 }, ...box(300, 380, 200, 56, "Ende", "#d9f2ef", { t: "ellipse" })];
  const mind = [...box(310, 190, 180, 64, "Thema", "#e4f6f4"),
    ...[[90, 50, "Begriff 1", "#e5eefc"], [560, 50, "Begriff 2", "#fff3d9"], [90, 360, "Begriff 3", "#fdecef"], [560, 360, "Begriff 4", "#efe8ff"]].flatMap(([x, y, t, c]) => [
      { t: "line", x1: 400, y1: 222, x2: x + 75, y2: y + 26, color: "#8a95a3", w: 3 }, ...box(x, y, 150, 52, t, c)])];
  // Linien zuerst zeichnen, damit sie hinter den Kästen liegen
  mind.sort((a, b) => (b.t === "line") - (a.t === "line"));
  const time = [{ t: "arrow", x1: 40, y1: 200, x2: 770, y2: 200, color: "#1f2933", w: 3 },
    ...[[100, "1914", "Beginn"], [260, "1918", "Ende"], [420, "1933", "Wende"], [580, "1949", "Gründung"]].flatMap(([x, y, t], k) => [
      { t: "ellipse", x1: x - 8, y1: 192, x2: x + 8, y2: 208, color: "#2a78d6", w: 2, fill: true, fc: "#2a78d6", fo: 1 },
      { t: "text", x1: x - 20, y1: k % 2 ? 222 : 148, text: y, color: "#2a78d6", size: 18, w: 2, b: true },
      { t: "text", x1: x - 30, y1: k % 2 ? 248 : 122, text: t, color: "#1f2933", size: 15, w: 2 }])];
  return [
    { name: "Umfrage-Ergebnis", kind: "chart", desc: "Säulen mit Werten", data: { kind: "col", rows: [["Antwort", "Stimmen"], ["Sehr gut", "18"], ["Gut", "27"], ["Mittel", "12"], ["Schlecht", "4"]], title: "Wie gefällt dir das Modul?", values: true, h: 320 } },
    { name: "Messreihe", kind: "chart", desc: "Punkte mit Zahlen auf der x-Achse", data: { kind: "line", rows: [["Zeit in s", "Weg in m"], ["0", "0"], ["1", "4,9"], ["2", "19,6"], ["3", "44,1"], ["4", "78,5"]], title: "Freier Fall", xlabel: "Zeit in s", ylabel: "Weg in m", h: 340 } },
    { name: "Anteile", kind: "chart", desc: "Kreisdiagramm in Prozent", data: { kind: "pie", rows: [["Posten", "Anteil"], ["Miete", "45"], ["Essen", "20"], ["Freizeit", "15"], ["Mobilität", "10"], ["Sonstiges", "10"]], title: "Monatsbudget", values: false, h: 340 } },
    { name: "Vergleich zweier Reihen", kind: "chart", desc: "Balken nebeneinander", data: { kind: "bar", rows: [["Fach", "2025", "2026"], ["Mathe", "2,3", "1,9"], ["Recht", "2,7", "2,2"], ["Informatik", "1,7", "1,5"]], title: "Notenschnitt", h: 300 } },
    { name: "Parabel", kind: "plot", desc: "mit Nullstellen und Scheitel", data: { fns: ["0,5x^2 - x - 4"], pts: "", x0: -6, x1: 8, y0: -6, y1: 8, grid: true, special: true, h: 380, title: "" } },
    { name: "Sinus und Kosinus", kind: "plot", desc: "zwei Funktionen", data: { fns: ["sin(x)", "cos(x)"], pts: "", x0: -7, x1: 7, y0: -2, y1: 2, grid: true, special: false, h: 300, title: "" } },
    { name: "Flussdiagramm", kind: "draw", desc: "Start, Schritte, Entscheidung", data: { shapes: flow, h: 470, grid: false } },
    { name: "Mindmap", kind: "draw", desc: "Thema mit vier Begriffen", data: { shapes: mind, h: 450, grid: false } },
    { name: "Zeitstrahl", kind: "draw", desc: "Ereignisse auf einer Linie", data: { shapes: time, h: 320, grid: false } }
  ];
})();
async function fillTemplates() {
  const host = $("wTpls");
  host.innerHTML = TEMPLATES.map((t, i) => '<button class="w-card" data-tpl="' + i + '"><span class="pv" data-pv="' + i + '"></span><b>' + esc(t.name) + "</b><small>" + KINDS[t.kind].icon + " " + esc(t.desc) + "</small></button>").join("");
  host.onclick = e => { const b = e.target.closest("[data-tpl]"); if (!b) return; const t = TEMPLATES[+b.dataset.tpl]; App.create(t.kind, Object.assign(Docs.defaults(t.kind), clone(t.data)), t.name); };
  for (let i = 0; i < TEMPLATES.length; i++) {
    const t = TEMPLATES[i], d = { kind: t.kind, data: Object.assign(Docs.defaults(t.kind), clone(t.data)) };
    try { host.querySelector('[data-pv="' + i + '"]').style.backgroundImage = "url(" + await Render.png(docSvg(d), 0.4) + ")"; } catch (e) {}
  }
}
