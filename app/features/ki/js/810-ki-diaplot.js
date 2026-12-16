"use strict";

/* ================= KI-Assistent in Diaplot: Diagramme, Koordinatensysteme, Zeichnungen und Bilder ================= */
(() => {
  const cp = o => JSON.parse(JSON.stringify(o));
  const FORMATS = {
    chart: "Diagramm: { kind: \"col\"|\"bar\"|\"line\"|\"pie\"|\"scatter\", rows: [[\"\", \"Reihe 1\", …], [\"Kategorie\", \"Zahl\", …], …] (erste Zeile Reihennamen, erste Spalte Kategorien, Zahlen als Text, Komma oder Punkt), title, xlabel, ylabel, stacked: bool, h: Höhe in px (Standard 320) }",
    plot: "Koordinatensystem: { fns: [\"f(x) = 0,5x^2 - 2\", \"sin(x)\"] (^ für Potenzen, sin cos tan sqrt abs ln log exp), pts: \"A(1|2); B(-3|0,5)\", x0, x1, y0, y1 (Sichtbereich), grid: bool, special: bool (Nullstellen, Extrempunkte markieren), h (Standard 360), title }",
    draw: "Zeichnung: { shapes: [Form, …], h: Höhe (Breite immer 800), grid: bool }",
    image: "Bild beschriften: { base: {src, w, h} (das Bild, nicht ändern), shapes: [Form, …], h, width: Breite in Skriva in %, caption }",
    graph: "Funktionsgrafik (Grafik-Werkzeug für Wirtschaft/Mathe): { title, ratio: \"3:2\"|\"16:9\"|\"4:3\"|\"1:1\"|\"2:1\", fs, ax: { x0, x1, y0, y1, xname, yname, grid: \"fine\"|\"coarse\"|\"none\" }, fns: [{ src: \"0,5x^2 - 2\", label: \"f(x)\", color, width }], pts, lines, areas, notes, xs } – im Zweifel erst grafik_lesen auf eine vorhandene Funktionsgrafik"
  };
  const SHAPE = "Form: { t: \"line\"|\"arrow\"|\"rect\"|\"ellipse\"|\"triangle\"|\"axes\"|\"text\"|\"pen\", x1, y1, x2, y2 (Koordinaten auf der 800 breiten Fläche, y nach unten), color: \"#1f2933\", w: Strichstärke (Standard 2, 0 = kein Rand), " +
    "dash: \"\"|\"dash\"|\"dot\", fill: bool, fc: Füllfarbe, fo: Deckkraft der Füllung 0–1, op: Deckkraft 0–1, r: Eckenradius (rect); text: Inhalt (\\n für Zeilen), size: Schriftgröße (Standard 18), b: fett, i: kursiv (nur text, x1/y1 = linke obere Ecke); pts: [[x,y], …] (nur pen) }";
  const cur = () => { if (!App.doc) throw new Error("Es ist keine Grafik geöffnet. Lege mit neue_grafik eine an oder öffne eine."); return App.doc; };
  const forAi = d => {
    const o = cp(d.data);
    if (d.kind === "image" && o.base) o.base = { w: o.base.w, h: o.base.h, src: "(Bild, für dich nicht sichtbar)" };
    (o.shapes || []).forEach(s => { if (s.t === "img") s.src = "(Bild)"; if (s.t === "pen" && s.pts && s.pts.length > 40) s.pts = "(" + s.pts.length + " Punkte Freihand)"; });
    return o;
  };
  const show = d => "„" + d.name + "“ (" + KINDS[d.kind].name + ", id " + d.id + ")\n" + JSON.stringify(forAi(d));
  // Daten ersetzen: mit Rückgängig in Diaplot selbst und neu zeichnen
  function setData(fn, msg) {
    const d = cur();
    App.snapshot();
    fn(d);
    App.mount(); App.save();
    KI.note(msg);
    return "Erledigt. Neuer Stand:\n" + show(d);
  }
  function normData(kind, data, base) {
    const o = Object.assign({}, base || Docs.defaults(kind) || {}, data || {});
    if (kind === "chart") { o.rows = Array.isArray(o.rows) ? o.rows.map(r => (Array.isArray(r) ? r : [r]).map(c => String(c == null ? "" : c))) : Render.CHART_DEF().rows; }
    if (kind === "plot") { if (!Array.isArray(o.fns)) o.fns = o.fns ? [String(o.fns)] : []; o.fns = o.fns.map(String); ["x0", "x1", "y0", "y1"].forEach(k => o[k] = Number(o[k])); if (!(o.x1 > o.x0) || !(o.y1 > o.y0)) Object.assign(o, { x0: -5, x1: 5, y0: -4, y1: 6 }); }
    if (kind === "draw" || kind === "image") o.shapes = (o.shapes || []).map(normShape);
    if (kind === "graph") return GraphTool.normalize(o);
    return o;
  }
  function normShape(s) {
    if (!s || typeof s !== "object") throw new Error("Ungültige Form.");
    const t = String(s.t || "");
    if (!["line", "arrow", "rect", "ellipse", "triangle", "axes", "text", "pen", "img"].includes(t)) throw new Error("Unbekannte Form „" + t + "“.");
    const o = Object.assign({ color: "#1f2933", w: 2 }, s);
    ["x1", "y1", "x2", "y2"].forEach(k => { if (o[k] != null) o[k] = Number(o[k]); });
    if (t === "text") { o.text = String(o.text || ""); o.size = Number(o.size) || 18; }
    else if (t === "pen") { if (!Array.isArray(o.pts) || !o.pts.length) throw new Error("pen braucht pts."); o.x1 = o.pts[0][0]; o.y1 = o.pts[0][1]; }
    else if (t !== "img" && [o.x1, o.y1, o.x2, o.y2].some(v => !isFinite(v))) throw new Error(t + " braucht x1, y1, x2, y2.");
    return o;
  }

  const T = [];
  const tool = (level, name, description, properties, required, run) => T.push({ level, name, description, schema: { type: "object", properties: properties || {}, required: required || [] }, run });
  tool("sehen", "grafik_lesen", "Liest die geöffnete Grafik mit allen Daten (JSON).", {}, [], () => show(cur()));
  tool("sehen", "formate", "Erklärt die Datenformate aller Grafikarten und der Formen in Zeichnungen.", {}, [], () => Object.entries(FORMATS).filter(([k]) => kindOk(k)).map(([k, v]) => k + " – " + v).join("\n") + "\n" + SHAPE);
  tool("dokument", "neue_grafik", "Legt eine neue Grafik an und öffnet sie. art: chart (Diagramm), plot (Koordinatensystem), draw (Zeichnung)" + (kindOk("graph") ? ", graph (Funktionsgrafik)" : "") + ". daten im Format der Art (siehe formate), weglassen = Vorlage.",
    { art: { type: "string", enum: ["chart", "plot", "draw", "graph"] }, name: { type: "string" }, daten: { type: "object" } }, ["art"], async a => {
      if (!kindOk(a.art)) throw new Error("Diese Art gibt es hier nicht (Feature fehlt).");
      const d = await App.create(a.art, normData(a.art, a.daten), a.name ? String(a.name) : undefined);
      if (!d) throw new Error("Konnte die Grafik nicht anlegen.");
      created.push(d.id);
      KI.note("Grafik „" + d.name + "“ angelegt"); KI.docChanged();
      return "Angelegt und geöffnet:\n" + show(d);
    });
  tool("dokument", "grafik_aendern", "Ändert Daten der geöffneten Grafik. daten wird mit dem bisherigen Stand zusammengeführt (nur angegebene Felder ändern sich; bei Listen wie rows, fns oder shapes die ganze Liste angeben).",
    { daten: { type: "object" } }, ["daten"], a => setData(d => { d.data = normData(d.kind, a.daten, d.data); }, "Grafik geändert"));
  tool("dokument", "grafik_umbenennen", "Gibt der geöffneten Grafik einen neuen Namen.", { name: { type: "string" } }, ["name"], a => {
    const d = cur(); d.name = String(a.name).trim() || d.name; $("docName").value = d.name; App.save(); KI.note("umbenannt in „" + d.name + "“"); return "Name: " + d.name;
  });
  tool("dokument", "formen_hinzufuegen", "Fügt Formen in die geöffnete Zeichnung oder das beschriftete Bild ein. " + SHAPE, { formen: { type: "array", items: { type: "object" } } }, ["formen"], a => {
    const d = cur(); if (!d.data.shapes) throw new Error("Formen gibt es nur in Zeichnungen und Bildern.");
    const list = (a.formen || []).map(normShape);
    return setData(x => x.data.shapes.push(...list), list.length + (list.length > 1 ? " Formen" : " Form") + " eingefügt");
  });
  tool("dokument", "form_aendern", "Ändert eine Form (Index aus shapes, ab 0). aenderungen enthält nur die zu ändernden Felder.", { index: { type: "integer" }, aenderungen: { type: "object" } }, ["index", "aenderungen"], a => {
    const d = cur(), sh = d.data.shapes || [];
    if (!sh[a.index]) throw new Error("Form " + a.index + " gibt es nicht (0 bis " + (sh.length - 1) + ").");
    const next = normShape(Object.assign({}, sh[a.index], a.aenderungen || {}));
    return setData(x => { x.data.shapes[a.index] = next; }, "Form geändert");
  });
  tool("dokument", "formen_loeschen", "Löscht Formen anhand ihrer Indizes.", { indizes: { type: "array", items: { type: "integer" } } }, ["indizes"], a => {
    const d = cur(), sh = d.data.shapes || [], idx = [...new Set(a.indizes || [])].filter(i => sh[i]).sort((x, y) => y - x);
    if (!idx.length) throw new Error("Keine gültigen Indizes.");
    return setData(x => idx.forEach(i => x.data.shapes.splice(i, 1)), idx.length + " Formen gelöscht");
  });
  // „Ordner“ ist in Diaplot die Bibliothek „Meine Grafiken“
  tool("ordner", "grafiken_liste", "Listet alle Grafiken in „Meine Grafiken“ (id, Art, Name).", {}, [], () => Docs.list.map(d => d.id + " · " + KINDS[d.kind].name + " · „" + d.name + "“" + (App.doc === d ? " (geöffnet)" : "")).join("\n") || "(keine)");
  tool("ordner", "grafik_oeffnen", "Öffnet eine Grafik aus „Meine Grafiken“ anhand ihrer id.", { id: { type: "string" } }, ["id"], async a => {
    const d = Docs.get(a.id); if (!d) throw new Error("Gibt es nicht.");
    await App.open(d); KI.docChanged(); return "Geöffnet:\n" + show(d);
  });
  tool("ordner", "grafik_loeschen", "Löscht eine Grafik aus „Meine Grafiken“ (nur, wenn der Nutzer es ausdrücklich will).", { id: { type: "string" } }, ["id"], async a => {
    const d = Docs.get(a.id); if (!d) throw new Error("Gibt es nicht.");
    if (App.doc === d) App.close();
    deleted.push(cp(d)); await Docs.remove(d.id); Lib.render(); KI.note("Grafik „" + d.name + "“ gelöscht"); return "Gelöscht.";
  });
  let deleted = [], created = [];

  KI.register({
    app: "Diaplot", key: "diaplot",
    about: "Diaplot ist eine Grafik-App: Diagramme aus Tabellen, Koordinatensysteme mit Funktionen, Zeichnungen (Formen, Pfeile, Text, Achsen) und beschriftete Bilder für Mitschriften in Skriva. " +
      "Die Grafiken liegen in „Meine Grafiken“. Bevor du etwas Größeres zeichnest, ruf formate auf. Plane Zeichnungen sauber auf der 800 breiten Fläche (Abstände, Ausrichtung, gut lesbare Schrift).",
    hint: "Ich kann Diagramme, Koordinatensysteme und Zeichnungen erstellen und ändern und dir erklären, was sie zeigen.",
    doc: () => App.doc ? App.doc.name : null,
    view() {
      if (!App.doc) return "Keine Grafik geöffnet. In „Meine Grafiken“ sind " + Docs.list.length + " Grafiken.";
      return "Geöffnete Grafik: " + show(App.doc) + "\nFormat: " + (FORMATS[App.doc.kind] || "") + (App.doc.data.shapes ? "\n" + SHAPE : "");
    },
    tools: T,
    snapshot: () => { deleted = []; created = []; return App.doc ? { doc: App.doc, data: cp(App.doc.data), name: App.doc.name } : null; },
    async restore(s) {
      for (const id of created) { if (App.doc && App.doc.id === id) App.close(); await Docs.remove(id); }
      for (const d of deleted) { await Docs.save(d); }
      deleted = []; created = []; Lib.render();
      if (!s) return;
      if (!Docs.get(s.doc.id)) await Docs.save(s.doc);
      if (App.doc !== s.doc) await App.open(s.doc);
      App.snapshot(); s.doc.data = cp(s.data); s.doc.name = s.name; $("docName").value = s.name; App.mount(); App.save();
    }
  });
})();
