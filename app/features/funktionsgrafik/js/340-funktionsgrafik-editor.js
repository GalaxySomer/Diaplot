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
      s.insertAdjacentHTML("beforeend", '<div class="hint">Funktionen, Schnittpunkte, Flächen, Hilfslinien und Wertekästen bearbeitest du im Grafik-Werkzeug – genau wie in Skriva.</div>');
      UI.btn(UI.row(s), "📐 Im Grafik-Werkzeug bearbeiten", open, "primary");
      const t = UI.sec(I, "Titel");
      UI.input(t, "", ctx.doc.data.title, v => ctx.change(() => { ctx.doc.data.title = v; }, "title"), { placeholder: "optional" });
      const v = UI.sec(I, "Vorlagen");
      const r = UI.row(v);
      Object.keys(GraphTool.TPL).forEach(k => UI.btn(r, TPLN[k] || k, async () => {
        if (ctx.doc.data.fns.length && !(await ask("Grafik durch die Vorlage „" + (TPLN[k] || k) + "“ ersetzen?", [], "Ersetzen"))) return;
        ctx.change(() => { ctx.doc.data = GraphTool.normalize(GraphTool.TPL[k]()); });
        inspector();
      }));
      v.insertAdjacentHTML("beforeend", '<div class="hint">Rückgängig mit Strg+Z.</div>');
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
