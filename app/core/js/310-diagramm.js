"use strict";

/* ================= Editor: Diagramm (Säulen, Balken, Linie, Kreis, Punkte) ================= */
Editors.chart = {
  mount(ctx) {
    const st = () => ctx.doc.data;
    const ic = d => '<i><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="0">' + d + "</svg></i>";
    const KIND = [
      ["col", ic('<rect x="3" y="11" width="4.5" height="10" rx="1"/><rect x="9.75" y="5" width="4.5" height="16" rx="1"/><rect x="16.5" y="8" width="4.5" height="13" rx="1"/>') + "Säulen"],
      ["bar", ic('<rect x="3" y="3" width="12" height="4.5" rx="1"/><rect x="3" y="9.75" width="18" height="4.5" rx="1"/><rect x="3" y="16.5" width="8" height="4.5" rx="1"/>') + "Balken"],
      ["line", ic('<path d="M3 18l5-6 4 3 8-9" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>') + "Linie"],
      ["pie", ic('<path d="M12 3a9 9 0 1 0 9 9h-9z" opacity=".55"/><path d="M14 1.5a8.5 8.5 0 0 1 8.5 8.5H14z"/>') + "Kreis"],
      ["scatter", ic('<circle cx="5" cy="17" r="2.2"/><circle cx="10" cy="11" r="2.2"/><circle cx="14" cy="15" r="2.2"/><circle cx="19" cy="6" r="2.2"/><circle cx="17" cy="12" r="2.2"/>') + "Punkte"]];
    let colorsSec = null, stackChk = null, axSec = null;

    function inspector() {
      const I = ctx.insp; I.innerHTML = "";
      const s = st();
      UI.seg(UI.sec(I, "Art"), KIND, s.kind, v => ctx.change(() => { st().kind = v; }) || syncVis(), "grid");
      const lab = UI.sec(I, "Beschriftung");
      UI.input(lab, "Titel", s.title, v => ctx.change(() => { st().title = v; }, "title"), { placeholder: "optional" });
      axSec = UI.el("<div></div>"); lab.appendChild(axSec);
      UI.input(axSec, "x-Achse", s.xlabel, v => ctx.change(() => { st().xlabel = v; }, "xl"), { placeholder: "z. B. Monat" });
      UI.input(axSec, "y-Achse", s.ylabel, v => ctx.change(() => { st().ylabel = v; }, "yl"), { placeholder: "z. B. Euro" });
      axSec.style.cssText = "display:flex;flex-direction:column;gap:8px";
      const look = UI.sec(I, "Darstellung");
      stackChk = UI.check(look, "Gestapelt", s.stacked, v => ctx.change(() => { st().stacked = v; }), "Reihen übereinander statt nebeneinander");
      UI.check(look, "Werte anzeigen", s.values, v => ctx.change(() => { st().values = v; }), "Zahlen an Säulen, Punkten und Kreisstücken");
      UI.range(look, "Höhe", s.h || 320, 200, 640, 10, v => ctx.change(() => { st().h = v; }, "h"), v => v + " px");
      colorsSec = UI.sec(I, "Farben", '<button class="mini" data-a="reset" title="Standardfarben">↺</button>');
      colorsSec.querySelector("[data-a=reset]").onclick = () => ctx.change(() => { delete st().colors; }) || colors();
      colors();
      if (String(s.src || "").startsWith("table:")) UI.note(UI.sec(I, "Daten"), "Die Werte stammen aus einer <b>Tabelle der Mitschrift</b>. Solange du sie hier nicht änderst, bleibt das Diagramm mit der Tabelle verbunden.", true);
      const tip = UI.sec(I, "Tipp");
      tip.insertAdjacentHTML("beforeend", '<div class="hint">Werte aus Excel oder einer Skriva-Tabelle kannst du direkt in die Datentabelle einfügen (Strg+V). Mit <b>⠿ In Mitschrift ziehen</b> oben landet das Diagramm als bearbeitbarer Block in Skriva.</div>');
      syncVis();
    }
    function names() {
      const s = st(), m = s.rows || [];
      if (s.kind === "pie") return m.slice(1).map(r => String(r[0] || "").trim()).filter(Boolean).slice(0, 8);
      return (m[0] || []).slice(1).map((v, i) => String(v || "").trim() || "Reihe " + (i + 1));
    }
    function colors() {
      colorsSec.querySelectorAll(".ser-row").forEach(e => e.remove());
      names().forEach((n, k) => {
        const r = UI.el('<div class="ser-row"><input type="color"><span class="nm"></span><span></span></div>');
        r.querySelector(".nm").textContent = n;
        const ci = r.querySelector("input");
        ci.value = (st().colors && st().colors[k]) || Viz.SERIES[k % 8];
        ci.oninput = () => ctx.change(() => { const c = st().colors = (st().colors || []).slice(); while (c.length < k) c.push(Viz.SERIES[c.length % 8]); c[k] = ci.value; }, "col" + k);
        colorsSec.appendChild(r);
      });
    }
    function syncVis() {
      const k = st().kind;
      if (stackChk) stackChk.parentNode.hidden = !(k === "col" || k === "bar");
      if (axSec) axSec.hidden = k === "pie";
      if (colorsSec) colors();
    }

    /* Datentabelle */
    const card = UI.el('<div class="data-card"><div class="data-head"><b>Daten</b><span class="hint">Erste Zeile: Namen der Reihen · erste Spalte: Kategorien</span><span class="sp"></span>' +
      '<button class="btn sm" data-a="row">＋ Zeile</button><button class="btn sm" data-a="col">＋ Reihe</button><button class="btn sm" data-a="swap" title="Zeilen und Spalten tauschen">⇄ Tauschen</button></div><div class="grid-wrap"><table class="dgrid"></table></div></div>');
    ctx.below.appendChild(card);
    const tbl = card.querySelector("table");
    const rows = () => st().rows || (st().rows = [[""]]);
    const ownData = () => { st().src = "own"; };
    function grid() {
      const R = rows(), C = Math.max(...R.map(r => r.length));
      R.forEach(r => { while (r.length < C) r.push(""); });
      let h = '<thead><tr><th class="rn"></th>' + Array.from({ length: C }, (_, c) => '<th><div class="colh">' + (c ? "Reihe " + c : "Kategorie") + (c ? '<button class="del" data-dc="' + c + '" title="Spalte löschen">✕</button>' : "") + "</div></th>").join("") + "</tr></thead><tbody>";
      R.forEach((r, i) => { h += '<tr><td class="rn">' + (i ? i : "⚑") + (i ? ' <button class="del" data-dr="' + i + '" title="Zeile löschen">✕</button>' : "") + "</td>" + r.map((v, c) => '<td><input data-r="' + i + '" data-c="' + c + '" value="' + esc(v) + '"></td>').join("") + "</tr>"; });
      tbl.innerHTML = h + "</tbody>";
    }
    tbl.addEventListener("input", e => {
      const i = e.target; if (!i.dataset.r) return;
      const r = +i.dataset.r, c = +i.dataset.c;
      ctx.change(() => { rows()[r][c] = i.value; ownData(); }, "cell" + r + "/" + c);
      if (r === 0 || (st().kind === "pie" && c === 0)) colors();
    });
    tbl.addEventListener("keydown", e => {
      const i = e.target; if (!i.dataset.r) return;
      const r = +i.dataset.r, c = +i.dataset.c;
      const go = (rr, cc) => { const n = tbl.querySelector('[data-r="' + rr + '"][data-c="' + cc + '"]'); if (n) { n.focus(); n.select(); return true; } return false; };
      if (e.key === "Enter") { e.preventDefault(); if (!go(r + (e.shiftKey ? -1 : 1), c) && !e.shiftKey) { addRow(); go(r + 1, c); } }
      else if (e.key === "ArrowDown") { e.preventDefault(); go(r + 1, c); }
      else if (e.key === "ArrowUp") { e.preventDefault(); go(r - 1, c); }
      else if (e.key === "ArrowRight" && i.selectionStart === i.value.length) { if (go(r, c + 1)) e.preventDefault(); }
      else if (e.key === "ArrowLeft" && i.selectionStart === 0) { if (go(r, c - 1)) e.preventDefault(); }
    });
    // Einfügen aus Excel/Tabellen: Block ab der Zelle füllen
    tbl.addEventListener("paste", e => {
      const i = e.target; if (!i.dataset.r) return;
      const t = (e.clipboardData || window.clipboardData).getData("text/plain");
      if (!/[\t\n;]/.test(t.trim())) return;
      e.preventDefault();
      const lines = t.replace(/\r/g, "").split("\n").filter((l, k, a) => l.trim() || k < a.length - 1).map(l => l.split(/\t|;/).map(x => x.trim()));
      const r0 = +i.dataset.r, c0 = +i.dataset.c;
      ctx.change(() => {
        const R = rows();
        lines.forEach((cells, k) => {
          while (R.length <= r0 + k) R.push(Array(R[0].length).fill(""));
          cells.forEach((v, j) => { const row = R[r0 + k]; while (row.length <= c0 + j) R.forEach(x => x.push("")); row[c0 + j] = v; });
        });
        ownData();
      });
      grid(); colors();
    });
    function addRow() { ctx.change(() => { const R = rows(); R.push(Array(R[0].length).fill("")); ownData(); }); grid(); }
    card.querySelector(".data-head").addEventListener("click", e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === "row") { addRow(); const last = tbl.querySelector('[data-r="' + (rows().length - 1) + '"][data-c="0"]'); if (last) last.focus(); }
      if (a === "col") ctx.change(() => { rows().forEach((r, i) => r.push(i ? "" : "Reihe " + r.length)); ownData(); });
      if (a === "swap") ctx.change(() => { const R = rows(), C = Math.max(...R.map(r => r.length)); st().rows = Array.from({ length: C }, (_, c) => R.map(r => r[c] == null ? "" : r[c])); ownData(); });
      if (a !== "row") { grid(); colors(); }
    });
    tbl.addEventListener("click", e => {
      const b = e.target.closest(".del"); if (!b) return;
      if (b.dataset.dr) ctx.change(() => { rows().splice(+b.dataset.dr, 1); ownData(); });
      if (b.dataset.dc) ctx.change(() => { rows().forEach(r => r.splice(+b.dataset.dc, 1)); ownData(); });
      grid(); colors();
    });

    inspector(); grid();
    return {
      render() {
        const svg = Render.chart(st(), { host: ctx.host });
        svg.classList.add("main");
        ctx.host.querySelectorAll("svg, .viz-tip").forEach(x => x.remove());
        ctx.host.classList.add("viz-host");
        ctx.host.appendChild(svg);
      },
      // nach Rückgängig: Tabelle und Leiste neu aufbauen
      destroy() {}
    };
  }
};
