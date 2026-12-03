"use strict";

/* ================= Editor: Funktionsgrafik (Grafik-Werkzeug aus Skriva) ================= */
Editors.graph = {
  mount(ctx) {
    const TPLN = { kvr: "Kritische Menge", bep: "Break-even-Point", markt: "Marktgleichgewicht", schule: "Schul-Koordinatensystem", leer: "Leer (Wirtschaft)" };
    function open() {
      GraphEditor.open(clone(ctx.doc.data), ns => { if (JSON.stringify(ns) !== JSON.stringify(ctx.doc.data)) ctx.change(() => { ctx.doc.data = ns; }); });
    }
    function inspector() {
      const I = ctx.insp; I.innerHTML = "";
      const s = UI.sec(I, "Grafik-Werkzeug");
      UI.btn(UI.row(s), "📐 Bearbeiten", open, "primary", "Funktionen, Schnittpunkte, Flächen und Hilfslinien bearbeiten (auch Doppelklick auf die Grafik)");
      const t = UI.sec(I, "Titel", "", true);
      UI.input(t, "", ctx.doc.data.title, v => ctx.change(() => { ctx.doc.data.title = v; }, "title"), { placeholder: "optional" });
      const v = UI.sec(I, "Vorlagen", "", true);
      const r = UI.row(v);
      Object.keys(GraphTool.TPL).forEach(k => UI.btn(r, TPLN[k] || k, async () => {
        if (ctx.doc.data.fns.length && !(await ask("Grafik durch die Vorlage „" + (TPLN[k] || k) + "“ ersetzen?", [], "Ersetzen"))) return;
        ctx.change(() => { ctx.doc.data = GraphTool.normalize(GraphTool.TPL[k]()); });
        inspector();
      }));
    }
    ctx.host.addEventListener("dblclick", open);
    inspector();
    return {
      render() {
        ctx.host.innerHTML = "";
        const { svg } = GraphTool.render(ctx.doc.data);
        svg.classList.add("main"); svg.style.cursor = "pointer"; svg.setAttribute("title", "Doppelklick: im Grafik-Werkzeug bearbeiten");
        ctx.host.appendChild(svg);
      },
      destroy() { ctx.host.removeEventListener("dblclick", open); }
    };
  }
};
