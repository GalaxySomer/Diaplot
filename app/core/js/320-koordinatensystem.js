"use strict";

/* ================= Editor: Koordinatensystem mit Funktionen ================= */
Editors.plot = {
  mount(ctx) {
    const st = () => ctx.doc.data;
    let res = null, rangeIns = {};
    const info = UI.el('<div class="data-card" style="display:none"></div>');
    ctx.below.appendChild(info);

    function inspector() {
      const I = ctx.insp; I.innerHTML = "";
      const s = st();
      const fs = UI.sec(I, "Funktionen");
      s.fns.forEach((src, k) => {
        const sp = FnTerm.split(src), name = sp.name || Render.NAMES[k] || "f" + (k + 1);
        const r = UI.el('<div class="fn-row"><input type="color" title="Farbe"><span class="fname"></span><input class="in" spellcheck="false" placeholder="z. B. 0,5x^2 - 2x + 1"><button class="mini danger" title="Entfernen">✕</button></div>');
        const [ci, , ti] = [r.children[0], r.children[1], r.children[2]];
        ci.value = (s.colors && s.colors[k]) || Viz.SERIES[k % 8];
        ci.oninput = () => ctx.change(() => { const c = st().colors = (st().colors || []).slice(); while (c.length < k) c.push(Viz.SERIES[c.length % 8]); c[k] = ci.value; }, "fc" + k);
        r.children[1].textContent = name + "(x) =";
        ti.value = sp.name ? sp.body.trim() : src;
        ti.oninput = () => ctx.change(() => { st().fns[k] = sp.name ? sp.name + "(x) = " + ti.value : ti.value; }, "fn" + k);
        ti.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); add(); } };
        r.children[3].onclick = () => { ctx.change(() => { st().fns.splice(k, 1); if (st().colors) st().colors.splice(k, 1); }); inspector(); };
        fs.appendChild(r);
      });
      const add = () => { if (st().fns.length >= 8) return; ctx.change(() => st().fns.push("")); inspector(); const ins = ctx.insp.querySelectorAll(".fn-row .in"); ins[ins.length - 1].focus(); };
      UI.btn(UI.row(fs), "＋ Funktion", add).disabled = s.fns.length >= 8;
      fs.insertAdjacentHTML("beforeend", '<div class="hint">Schreibweise: <code>2x^2 - 3</code>, <code>sin(x)</code>, <code>sqrt(x)</code>, <code>e^x</code>, <code>|x|</code>. Mit <code>g(x) = f(x) + 1</code> kannst du andere Funktionen benutzen.</div>');
      const pt = UI.sec(I, "Punkte");
      UI.input(pt, "", s.pts, v => ctx.change(() => { st().pts = v; }, "pts"), { placeholder: "z. B. A(1|2); B(-3|0,5)" });
      const ra = UI.sec(I, "Bereich");
      const r1 = UI.row(ra), r2 = UI.row(ra);
      [["x0", "x von", r1], ["x1", "bis", r1], ["y0", "y von", r2], ["y1", "bis", r2]].forEach(([k, l, p]) => {
        rangeIns[k] = UI.input(p, l, numDe(s[k]), (v, i) => {
          const n = Render.parseNum(v);
          const ok = n != null && isFinite(n) && (k.endsWith("0") ? n < st()[k[0] + "1"] : n > st()[k[0] + "0"]);
          i.classList.toggle("bad", !ok);
          if (ok) ctx.change(() => { st()[k] = n; }, "r" + k);
        });
      });
      const bt = UI.row(ra);
      UI.btn(bt, "↕ Einpassen", () => { ctx.change(fitY); syncRange(); }, "", "y-Bereich an die Funktionen anpassen");
      UI.btn(bt, "1:1", () => { ctx.change(equal); syncRange(); }, "", "Gleiche Einheit auf beiden Achsen");
      UI.btn(bt, "Standard", () => { ctx.change(() => Object.assign(st(), { x0: -10, x1: 10, y0: -7, y1: 7 })); syncRange(); }, "", "−10 bis 10");
      const lk = UI.sec(I, "Darstellung");
      UI.check(lk, "Gitter (Kästchen)", s.grid, v => ctx.change(() => { st().grid = v; }));
      UI.check(lk, "Besondere Punkte", s.special, v => ctx.change(() => { st().special = v; }), "Nullstellen, Hoch-/Tiefpunkte und Schnittpunkt mit der y-Achse");
      UI.input(lk, "Titel", s.title, v => ctx.change(() => { st().title = v; }, "title"), { placeholder: "optional" });
      UI.range(lk, "Höhe", s.h || 360, 220, 640, 10, v => ctx.change(() => { st().h = v; }, "h"), v => v + " px");
      UI.sec(I, "Bedienung").insertAdjacentHTML("beforeend", '<div class="hint">In der Grafik ziehen = verschieben, Mausrad = zoomen (Umschalt: nur x, Alt: nur y). Beim Überfahren zeigt Diaplot die Funktionswerte.</div>');
    }
    function syncRange() { for (const k in rangeIns) if (document.activeElement !== rangeIns[k]) { rangeIns[k].value = numDe(st()[k]); rangeIns[k].classList.remove("bad"); } }
    function round() { const s = st(), r = v => +(+v).toPrecision(6); s.x0 = r(s.x0); s.x1 = r(s.x1); s.y0 = r(s.y0); s.y1 = r(s.y1); }
    function fitY() {
      const s = st(), fc = Render.compileFns(s);
      let lo = Infinity, hi = -Infinity;
      fc.forEach(f => { if (!f.ok) return; const ys = []; for (let k = 0; k <= 400; k++) { let y; try { y = f.f(s.x0 + (s.x1 - s.x0) * k / 400); } catch (e) {} if (isFinite(y)) ys.push(y); } ys.sort((a, b) => a - b); if (ys.length) { lo = Math.min(lo, ys[Math.floor(ys.length * .02)]); hi = Math.max(hi, ys[Math.ceil(ys.length * .98) - 1]); } });
      parsePoints(s.pts).forEach(p => { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); });
      if (!isFinite(lo)) { lo = -5; hi = 5; }
      if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
      const pad = (hi - lo) * .1;
      s.y0 = lo > 0 && lo < (hi - lo) ? -pad : lo - pad; s.y1 = hi + pad; round();
    }
    function equal() { const s = st(), cy = (s.y0 + s.y1) / 2, half = (s.x1 - s.x0) * (s.h || 360) / 720 / 2; s.y0 = cy - half; s.y1 = cy + half; round(); }

    /* Ziehen, Zoomen, Werte beim Überfahren */
    let drag = null, raf = 0, hoverG = null;
    const host = ctx.host;
    const local = e => { const svg = host.querySelector("svg.main"), r = svg.getBoundingClientRect(); return { px: (e.clientX - r.left) / r.width * 720, py: (e.clientY - r.top) / r.height * (st().h || 360), r }; };
    const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; api.render(); ctx.fit(); }); };
    host.addEventListener("pointerdown", e => {
      if (e.button !== 0 || !e.target.closest("svg.main")) return;
      const s = st(), { r } = local(e);
      ctx.snapshot("pan");
      drag = { x: e.clientX, y: e.clientY, v: [s.x0, s.x1, s.y0, s.y1], sx: (s.x1 - s.x0) / r.width, sy: (s.y1 - s.y0) / r.height, moved: false };
      host.setPointerCapture(e.pointerId); host.style.cursor = "grabbing";
    });
    host.addEventListener("pointermove", e => {
      if (drag) {
        const s = st(), dx = (e.clientX - drag.x) * drag.sx, dy = (e.clientY - drag.y) * drag.sy;
        if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 2) drag.moved = true;
        s.x0 = drag.v[0] - dx; s.x1 = drag.v[1] - dx; s.y0 = drag.v[2] + dy; s.y1 = drag.v[3] + dy;
        tipEl().style.display = "none"; redraw(); return;
      }
      hover(e);
    });
    const endDrag = () => { if (!drag) return; host.style.cursor = ""; if (drag.moved) { round(); syncRange(); ctx.changed(); } drag = null; };
    host.addEventListener("pointerup", endDrag);
    host.addEventListener("pointercancel", endDrag);
    host.addEventListener("pointerleave", () => { tipEl().style.display = "none"; if (hoverG) hoverG.style.display = "none"; });
    let wheelT = 0;
    host.addEventListener("wheel", e => {
      if (!e.target.closest("svg.main")) return;
      e.preventDefault();
      const s = st(), { px, py } = local(e), h = s.h || 360;
      const cx = s.x0 + px / 720 * (s.x1 - s.x0), cy = s.y0 + (h - py) / h * (s.y1 - s.y0), k = e.deltaY > 0 ? 1.15 : 1 / 1.15;
      if (Date.now() - wheelT > 800) ctx.snapshot("wheel");
      wheelT = Date.now();
      if (!e.altKey) { s.x0 = cx - (cx - s.x0) * k; s.x1 = cx + (s.x1 - cx) * k; }
      if (!e.shiftKey) { s.y0 = cy - (cy - s.y0) * k; s.y1 = cy + (s.y1 - cy) * k; }
      round(); syncRange(); redraw(); ctx.changed();
    }, { passive: false });
    function tipEl() { let t = host.querySelector(".viz-tip"); if (!t) { t = document.createElement("div"); t.className = "viz-tip"; host.appendChild(t); } return t; }
    function hover(e) {
      if (!res || !e.target.closest("svg.main")) return;
      const { px, r } = local(e), s = st(), x = s.x0 + px / 720 * (s.x1 - s.x0), h = s.h || 360;
      if (!hoverG) return;
      hoverG.style.display = "";
      const vl = hoverG.querySelector("line"); vl.setAttribute("x1", px); vl.setAttribute("x2", px);
      const shown = res.fns.filter(f => f.ok && f.body);
      let html = "x = " + Viz.num(x, 3);
      shown.forEach((f, k) => {
        let y; try { y = f.f(x); } catch (er) { y = NaN; }
        const d = hoverG.querySelectorAll("circle")[k];
        if (d) { if (isFinite(y) && res.Y(y) >= -5 && res.Y(y) <= h + 5) { d.setAttribute("cx", px); d.setAttribute("cy", res.Y(y)); d.style.display = ""; } else d.style.display = "none"; }
        html += "<br><span class='viz-sw' style='background:" + f.color + "'></span>" + esc(f.name) + "(x) = " + (isFinite(y) ? Viz.num(y, 3) : "nicht definiert");
      });
      const tEl = e.target.getAttribute && e.target.getAttribute("data-tip");
      if (tEl) html = "<b>" + esc(tEl) + "</b><br>" + html;
      const t = tipEl(); t.innerHTML = html; t.style.display = "block";
      const hr = host.getBoundingClientRect();
      t.style.left = clamp(e.clientX - hr.left + 14, 4, hr.width - t.offsetWidth - 4) + "px"; t.style.top = Math.max(4, e.clientY - hr.top - t.offsetHeight - 10) + "px";
      void r;
    }

    inspector();
    const api = {
      render() {
        res = Render.plot(st());
        const svg = res.svg; svg.classList.add("main"); svg.style.cursor = "grab";
        hoverG = Viz.svg("g", { class: "pl-hover", "data-ui": 1 }, svg);
        Viz.svg("line", { y1: 0, y2: res.h, class: "pl-cross" }, hoverG);
        res.fns.filter(f => f.ok && f.body).forEach(f => Viz.svg("circle", { r: 4, fill: f.color, class: "pl-dot" }, hoverG));
        hoverG.style.display = "none";
        host.querySelectorAll("svg").forEach(x => x.remove());
        host.classList.add("viz-host");
        host.prepend(svg);
        const errs = res.fns.filter(f => !f.ok && f.body);
        info.style.display = res.info.length || errs.length ? "" : "none";
        info.innerHTML = res.info.map(i => "<div><b style='color:" + i.color + "'>●</b> " + esc(i.name) + ": " + esc(i.text) + "</div>").join("") +
          errs.map(f => "<div style='color:var(--danger)'>⚠ " + esc(f.name) + ": " + esc(f.err) + "</div>").join("");
      }
    };
    return api;
  }
};
