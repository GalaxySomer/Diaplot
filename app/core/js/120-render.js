"use strict";

/* ================= Zeichnen der Grafiken als SVG =================
   Diagramm und Koordinatensystem rechnen genau wie die Blöcke in Skriva (gleiche Datenformate),
   damit eine Grafik in beiden Apps gleich aussieht. Zusätzlich kennt Diaplot eigene Farben (colors)
   und Wertebeschriftungen (values); Skriva zeigt beides ebenfalls an. */
const Render = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const S = Viz.svg, T = Viz.text;
  const P = v => typeof v === "number" ? v : (() => { const s = String(v == null ? "" : v).trim().replace(/\s/g, "").replace(/[−–]/g, "-"); if (!s) return null; const t = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s; const n = Number(t.replace(/%$/, "")); return isFinite(n) ? n : null; })();
  const CHART_DEF = () => ({ kind: "col", src: "own", rows: [["", "Reihe 1"], ["A", "3"], ["B", "5"], ["C", "2"]], title: "", xlabel: "", ylabel: "", stacked: false, h: 320 });
  const PLOT_DEF = () => ({ fns: ["x^2 - 2"], pts: "", x0: -5, x1: 5, y0: -4, y1: 6, grid: true, special: false, h: 360, title: "" });
  const colorOf = (st, k) => (Array.isArray(st.colors) && st.colors[k]) || Viz.SERIES[k % 8];

  /* ---------- Diagramm ---------- */
  function chartModel(st) {
    const rows = st.rows;
    if (!rows || !rows.length) return null;
    const hasHead = rows[0].slice(1).some(v => v !== "" && P(v) == null) || rows[0].slice(1).every(v => v === "");
    const head = hasHead ? rows[0] : rows[0].map((_, i) => i ? "Reihe " + i : "");
    const body = (hasHead ? rows.slice(1) : rows).filter(r => r.some(v => v !== "" && v != null));
    const series = [];
    for (let c = 1; c < head.length; c++) {
      const vals = body.map(r => { const v = P(r[c]); return v == null || !isFinite(v) ? null : v; });
      if (vals.some(v => v != null)) series.push({ name: String(head[c] || "Reihe " + c).trim() || "Reihe " + c, vals, color: colorOf(st, series.length) });
    }
    const cats = body.map(r => String(r[0] ?? "").trim());
    const xnum = body.map(r => P(r[0]));
    return { cats, series, xnum, numericX: body.length > 0 && xnum.every(v => v != null && isFinite(v)) };
  }
  function chart(st0, opt = {}) {
    const st = Object.assign(CHART_DEF(), st0 || {});
    const W = 720, h = st.h || 320, m = chartModel(st);
    const s = S("svg", { viewBox: "0 0 " + W + " " + h, width: W, height: h, class: "viz-svg chart-svg", role: "img" });
    const tip = opt.host ? Viz.tip(opt.host) : null;
    const hoverTip = (elx, html) => { if (!tip) return; elx.addEventListener("pointermove", e => { const r = opt.host.getBoundingClientRect(); tip.show(html, e.clientX - r.left, e.clientY - r.top); }); elx.addEventListener("pointerleave", () => tip.hide()); };
    S("rect", { x: 0, y: 0, width: W, height: h, fill: "#fff", class: "bg" }, s);
    if (!m || !m.series.length) { T(s, W / 2, h / 2, "Keine Zahlen gefunden – trage unten Werte ein.", { "text-anchor": "middle", class: "ch-note" }); return s; }
    s.setAttribute("aria-label", (st.title || "Diagramm") + ": " + m.series.map(x => x.name).join(", "));
    let top = 12;
    if (st.title) { T(s, W / 2, 20, st.title, { class: "ch-title", "text-anchor": "middle" }); top = 34; }
    if (m.series.length >= 2 && st.kind !== "pie") {
      const lg = S("g", { class: "ch-legend" }, s);
      let x = 0; const items = m.series.map(se => { const w = 22 + se.name.length * 7; const it = { se, x, w }; x += w + 14; return it; });
      const off = Math.max(8, (W - x + 14) / 2);
      items.forEach(it => { S("rect", { x: off + it.x, y: top, width: 12, height: 12, rx: 3, fill: it.se.color }, lg); T(lg, off + it.x + 18, top + 10.5, it.se.name); });
      top += 26;
    }
    if (st.kind === "pie") { pie(s, st, m, top, h, W, hoverTip); return s; }
    const horiz = st.kind === "bar";
    const L = horiz ? Math.min(160, 16 + Math.max(...m.cats.map(c => c.length)) * 7) : 54, R = 16, B = st.xlabel ? 46 : 30, Tp = top + 6 + (st.values && !horiz ? 8 : 0);
    const pw = W - L - R - (st.values && horiz ? 30 : 0), ph = h - Tp - B;
    let lo = 0, hi = 0;
    const stack = st.stacked && (st.kind === "col" || st.kind === "bar");
    if (stack) m.cats.forEach((_, i) => { let p = 0, n = 0; m.series.forEach(se => { const v = se.vals[i] || 0; v >= 0 ? p += v : n += v; }); hi = Math.max(hi, p); lo = Math.min(lo, n); });
    else m.series.forEach(se => se.vals.forEach(v => { if (v != null) { hi = Math.max(hi, v); lo = Math.min(lo, v); } }));
    if (st.kind === "line" || st.kind === "scatter") { const all = m.series.flatMap(se => se.vals.filter(v => v != null)); lo = Math.min(...all); hi = Math.max(...all); if (lo > 0 && lo < (hi - lo) * .6) lo = 0; const pad = (hi - lo || 1) * .08; if (lo !== 0) lo -= pad; hi += pad; }
    if (hi === lo) hi = lo + 1;
    const vt = Viz.ticks(lo, hi, horiz ? 6 : Math.max(3, Math.round(ph / 50)));
    const vst = vt.length > 1 ? vt[1] - vt[0] : 1;
    if (vt[vt.length - 1] < hi - vst * 1e-9) vt.push(+(vt[vt.length - 1] + vst).toPrecision(12));
    if (vt[0] > lo + vst * 1e-9) vt.unshift(+(vt[0] - vst).toPrecision(12));
    lo = Math.min(lo, vt[0]); hi = Math.max(hi, vt[vt.length - 1]);
    const V = v => horiz ? L + (v - lo) / (hi - lo) * pw : Tp + ph - (v - lo) / (hi - lo) * ph;
    const g = S("g", { class: "ch-grid" }, s);
    vt.forEach(v => {
      if (horiz) { S("line", { x1: V(v), x2: V(v), y1: Tp, y2: Tp + ph, class: v === 0 ? "ch-base" : "" }, g); T(g, V(v), Tp + ph + 16, Viz.num(v), { "text-anchor": "middle" }); }
      else { S("line", { x1: L, x2: L + pw, y1: V(v), y2: V(v), class: v === 0 ? "ch-base" : "" }, g); T(g, L - 8, V(v) + 4, Viz.num(v), { "text-anchor": "end" }); }
    });
    if (st.ylabel) T(s, horiz ? L + pw / 2 : 14, horiz ? h - 8 : Tp + ph / 2, st.ylabel, { class: "ch-axtitle", "text-anchor": "middle", transform: horiz ? null : "rotate(-90 14 " + (Tp + ph / 2) + ")" });
    if (st.xlabel) T(s, horiz ? 14 : L + pw / 2, horiz ? Tp + ph / 2 : h - 8, st.xlabel, { class: "ch-axtitle", "text-anchor": "middle", transform: horiz ? "rotate(-90 14 " + (Tp + ph / 2) + ")" : null });
    const n = m.cats.length;
    const valLabels = S("g", { class: "ch-vals" });
    if (st.kind === "col" || st.kind === "bar") {
      const band = (horiz ? ph : pw) / n, inner = band * .72, gap = 2;
      const k = stack ? 1 : m.series.length, bw = Math.max(2, (inner - gap * (k - 1)) / k);
      const marks = S("g", { class: "ch-marks" }, s);
      m.cats.forEach((c, i) => {
        const c0 = (horiz ? Tp : L) + band * i + (band - inner) / 2;
        let pos = 0, neg = 0;
        m.series.forEach((se, j) => {
          const v = se.vals[i]; if (v == null) return;
          let a, b;
          if (stack) { if (v >= 0) { a = pos; b = pos + v; pos = b; } else { a = neg; b = neg + v; neg = b; } } else { a = 0; b = v; }
          const p0 = V(a), p1 = V(b), off = stack ? 0 : j * (bw + gap);
          const isEnd = !stack || j === m.series.length - 1 || m.series.slice(j + 1).every(x => x.vals[i] == null || Math.sign(x.vals[i]) !== Math.sign(v));
          const path = S("path", { d: barPath(horiz, c0 + off, bw, p0, p1, isEnd ? 4 : 0, stack && a !== 0 ? 2 : 0), fill: se.color, class: "ch-bar" }, marks);
          hoverTip(path, "<b>" + esc(c) + "</b><br><span class='viz-sw' style='background:" + se.color + "'></span>" + esc(se.name) + ": " + Viz.num(v));
          if (st.values) {
            if (stack) T(valLabels, horiz ? (p0 + p1) / 2 : c0 + bw / 2, horiz ? c0 + bw / 2 + 4 : (p0 + p1) / 2 + 4, Viz.num(v), { "text-anchor": "middle", class: "ch-val in" });
            else if (horiz) T(valLabels, p1 + (v >= 0 ? 5 : -5), c0 + off + bw / 2 + 4, Viz.num(v), { "text-anchor": v >= 0 ? "start" : "end", class: "ch-val" });
            else T(valLabels, c0 + off + bw / 2, p1 + (v >= 0 ? -5 : 13), Viz.num(v), { "text-anchor": "middle", class: "ch-val" });
          }
        });
        if (horiz) T(s, L - 8, c0 + inner / 2 + 4, c, { class: "ch-cat", "text-anchor": "end" });
        else T(s, c0 + inner / 2, Tp + ph + 16, c.length > Math.max(4, band / 7) ? c.slice(0, Math.max(3, Math.floor(band / 7) - 1)) + "…" : c, { class: "ch-cat", "text-anchor": "middle" });
      });
      s.appendChild(valLabels);
      return s;
    }
    const numX = m.numericX && (st.kind === "scatter" || n > 1);
    let xl = 0, xh = 1;
    if (numX) { xl = Math.min(...m.xnum); xh = Math.max(...m.xnum); if (xl === xh) { xl -= 1; xh += 1; } }
    const xt = numX ? Viz.ticks(xl, xh, 8) : null;
    if (numX) { xl = Math.min(xl, xt[0]); xh = Math.max(xh, xt[xt.length - 1]); }
    const XP = i => numX ? L + (m.xnum[i] - xl) / (xh - xl) * pw : L + pw * (i + 0.5) / n;
    if (numX) xt.forEach(v => T(s, L + (v - xl) / (xh - xl) * pw, Tp + ph + 16, Viz.num(v), { class: "ch-cat", "text-anchor": "middle" }));
    else { const every = Math.ceil(n / Math.max(1, Math.floor(pw / 60))); m.cats.forEach((c, i) => { if (i % every === 0) T(s, XP(i), Tp + ph + 16, c, { class: "ch-cat", "text-anchor": "middle" }); }); }
    const marks = S("g", { class: "ch-marks" }, s);
    m.series.forEach(se => {
      if (st.kind === "line") {
        let d = "", pen = false;
        const idx = m.cats.map((_, i) => i).sort((a, b) => numX ? m.xnum[a] - m.xnum[b] : a - b);
        idx.forEach(i => { const v = se.vals[i]; if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + XP(i).toFixed(1) + " " + V(v).toFixed(1); pen = true; });
        S("path", { d, stroke: se.color, class: "ch-line" }, marks);
      }
      se.vals.forEach((v, i) => {
        if (v == null) return;
        const c = S("circle", { cx: XP(i), cy: V(v), r: st.kind === "line" ? 4 : 5, fill: se.color, class: "ch-dot" }, marks);
        hoverTip(c, "<b>" + esc(numX ? Viz.num(m.xnum[i]) : m.cats[i]) + "</b><br><span class='viz-sw' style='background:" + se.color + "'></span>" + esc(se.name) + ": " + Viz.num(v));
        if (st.values) T(valLabels, XP(i), V(v) - 9, Viz.num(v), { "text-anchor": "middle", class: "ch-val" });
      });
    });
    s.appendChild(valLabels);
    return s;
  }
  function barPath(horiz, c0, bw, p0, p1, r, inset) {
    const lo = Math.min(p0, p1), hiP = Math.max(p0, p1), len = hiP - lo;
    r = Math.min(r, bw / 2, len);
    if (horiz) {
      const toRight = p1 >= p0, x0 = toRight ? p0 + inset : p0 - inset, x1 = p1, y0 = c0, y1 = c0 + bw;
      if (!r) return `M${x0} ${y0}H${x1}V${y1}H${x0}Z`;
      return toRight ? `M${x0} ${y0}H${x1 - r}Q${x1} ${y0} ${x1} ${y0 + r}V${y1 - r}Q${x1} ${y1} ${x1 - r} ${y1}H${x0}Z`
        : `M${x0} ${y0}H${x1 + r}Q${x1} ${y0} ${x1} ${y0 + r}V${y1 - r}Q${x1} ${y1} ${x1 + r} ${y1}H${x0}Z`;
    }
    const up = p1 <= p0, y0 = up ? p0 - inset : p0 + inset, y1 = p1, x0 = c0, x1 = c0 + bw;
    if (!r) return `M${x0} ${y0}V${y1}H${x1}V${y0}Z`;
    return up ? `M${x0} ${y0}V${y1 + r}Q${x0} ${y1} ${x0 + r} ${y1}H${x1 - r}Q${x1} ${y1} ${x1} ${y1 + r}V${y0}Z`
      : `M${x0} ${y0}V${y1 - r}Q${x0} ${y1} ${x0 + r} ${y1}H${x1 - r}Q${x1} ${y1} ${x1} ${y1 - r}V${y0}Z`;
  }
  function pie(s, st, m, top, h, W, hoverTip) {
    const se = m.series[0];
    let items = m.cats.map((c, i) => ({ c, v: se.vals[i] })).filter(x => x.v != null && x.v > 0);
    if (items.length > 8) { const rest = items.slice(7).reduce((a, x) => a + x.v, 0); items = items.slice(0, 7).concat({ c: "Andere", v: rest }); }
    const sum = items.reduce((a, x) => a + x.v, 0);
    if (!sum) return;
    const cx = W / 2, cy = top + (h - top) / 2, R = Math.min((h - top) / 2 - 22, 150);
    let a = -Math.PI / 2;
    const g = S("g", { class: "ch-pie" }, s);
    items.forEach((it, k) => {
      const da = it.v / sum * Math.PI * 2, a2 = a + da, col = colorOf(st, k);
      const p = (ang, r) => [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
      const [x1, y1] = p(a, R), [x2, y2] = p(a2, R);
      const d = items.length === 1 ? `M${cx - R} ${cy}A${R} ${R} 0 1 1 ${cx + R} ${cy}A${R} ${R} 0 1 1 ${cx - R} ${cy}Z` : `M${cx} ${cy}L${x1} ${y1}A${R} ${R} 0 ${da > Math.PI ? 1 : 0} 1 ${x2} ${y2}Z`;
      const path = S("path", { d, fill: col, class: "ch-slice" }, g);
      const pct = Viz.num(it.v / sum * 100, 1) + " %";
      hoverTip(path, "<b>" + esc(it.c) + "</b><br>" + Viz.num(it.v) + " (" + pct + ")");
      const mid = (a + a2) / 2, [lx, ly] = p(mid, R + 14), right = Math.cos(mid) >= 0;
      if (da > 0.12) {
        S("line", { x1: p(mid, R + 2)[0], y1: p(mid, R + 2)[1], x2: lx, y2: ly, class: "ch-leader" }, g);
        T(g, lx + (right ? 4 : -4), ly + 4, it.c + " " + (st.values ? Viz.num(it.v) + " · " : "") + pct, { "text-anchor": right ? "start" : "end", class: "ch-plabel" });
      }
      a = a2;
    });
    if (m.series.length > 1) T(s, W / 2, h - 6, "Kreisdiagramm zeigt nur die erste Reihe: " + se.name, { class: "ch-note", "text-anchor": "middle" });
  }

  /* ---------- Koordinatensystem ---------- */
  const NAMES = ["f", "g", "h", "k", "p", "q", "r", "s"];
  function compileFns(st) {
    const others = {};
    return st.fns.map((src, k) => {
      const sp = FnTerm.split(src);
      const name = sp.name || NAMES[k] || "f" + (k + 1);
      try { const f = FnTerm.compile(src, others); others[name] = f; return { name, body: sp.body.trim(), f, color: colorOf(st, k), ok: true }; }
      catch (e) { return { name, body: sp.body.trim(), err: e.message, color: colorOf(st, k), ok: false }; }
    });
  }
  function specials(st, f) {
    const res = { zeros: [], ext: [] }, n = 800, dx = (st.x1 - st.x0) / n;
    let px = st.x0, py = f(px);
    const g = x => { const h = 1e-5 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); };
    let pd = g(px);
    for (let k = 1; k <= n; k++) {
      const x = st.x0 + k * dx, y = f(x), d = g(x);
      if (isFinite(py) && isFinite(y)) {
        if (y === 0) res.zeros.push(x);
        else if (py * y < 0 && Math.abs(y - py) < (st.y1 - st.y0) * 2) { let a = px, b = x; for (let it = 0; it < 60; it++) { const m = (a + b) / 2; (f(a) * f(m) <= 0) ? b = m : a = m; } res.zeros.push((a + b) / 2); }
      }
      if (isFinite(pd) && isFinite(d) && ((pd < 0 && d >= 0) || (pd > 0 && d <= 0)) && Math.abs(pd - d) < 1e6) {
        let a = px, b = x; for (let it = 0; it < 60; it++) { const m = (a + b) / 2; (g(a) * g(m) <= 0) ? b = m : a = m; }
        const xe = (a + b) / 2, ye = f(xe);
        if (isFinite(ye)) res.ext.push({ x: xe, y: ye, max: pd > 0 });
      }
      px = x; py = y; pd = d;
    }
    res.zeros = res.zeros.filter((z, i, a) => i === 0 || Math.abs(z - a[i - 1]) > dx * 2);
    return res;
  }
  function plot(st0) {
    const st = Object.assign(PLOT_DEF(), st0 || {});
    if (!Array.isArray(st.fns)) st.fns = [];
    const W = 720, h = st.h || 360;
    const X = x => (x - st.x0) / (st.x1 - st.x0) * W, Y = y => h - (y - st.y0) / (st.y1 - st.y0) * h;
    const fc = compileFns(st);
    const s = S("svg", { viewBox: "0 0 " + W + " " + h, width: W, height: h, class: "viz-svg plot-svg", role: "img" });
    s.setAttribute("aria-label", "Koordinatensystem mit " + fc.map(f => f.name + "(x) = " + f.body).join(", "));
    S("rect", { x: 0, y: 0, width: W, height: h, fill: "#fff", class: "bg" }, s);
    const gx = Viz.ticks(st.x0, st.x1, 10), gy = Viz.ticks(st.y0, st.y1, Math.max(4, Math.round(10 * h / W * 1.4)));
    const grid = S("g", { class: "pl-grid" }, s);
    if (st.grid) {
      const sx = gx[1] - gx[0] || 1, sy = gy[1] - gy[0] || 1;
      Viz.ticks(st.x0, st.x1, 50).forEach(v => { if (Math.abs((v / sx) - Math.round(v / sx)) > 1e-6) S("line", { x1: X(v), x2: X(v), y1: 0, y2: h, class: "pl-minor" }, grid); });
      Viz.ticks(st.y0, st.y1, gy.length * 5).forEach(v => { if (Math.abs((v / sy) - Math.round(v / sy)) > 1e-6) S("line", { y1: Y(v), y2: Y(v), x1: 0, x2: W, class: "pl-minor" }, grid); });
      gx.forEach(v => S("line", { x1: X(v), x2: X(v), y1: 0, y2: h, class: "pl-major" }, grid));
      gy.forEach(v => S("line", { y1: Y(v), y2: Y(v), x1: 0, x2: W, class: "pl-major" }, grid));
    }
    const ax = S("g", { class: "pl-axes" }, s);
    const yA = Math.min(h - 1, Math.max(1, Y(0))), xA = Math.min(W - 1, Math.max(1, X(0)));
    S("line", { x1: 0, x2: W - 2, y1: yA, y2: yA }, ax);
    S("line", { x1: xA, x2: xA, y1: h, y2: 2 }, ax);
    S("path", { d: `M${W - 1} ${yA} l-9 -4.5 v9 z`, class: "pl-arrow" }, ax);
    S("path", { d: `M${xA} 1 l-4.5 9 h9 z`, class: "pl-arrow" }, ax);
    T(ax, W - 6, yA - 8, "x", { class: "pl-axname", "text-anchor": "end" });
    T(ax, xA + 8, 14, "y", { class: "pl-axname" });
    const lab = S("g", { class: "pl-ticks" }, s);
    const below = yA > h - 18;
    gx.forEach(v => { if (v === 0 || X(v) < 8 || X(v) > W - 18) return; S("line", { x1: X(v), x2: X(v), y1: yA - 3, y2: yA + 3, class: "pl-tick" }, lab); T(lab, X(v), below ? yA - 7 : yA + 15, Viz.num(v), { "text-anchor": "middle" }); });
    const left = xA > W - 40;
    gy.forEach(v => { if (v === 0 || Y(v) < 10 || Y(v) > h - 6) return; S("line", { y1: Y(v), y2: Y(v), x1: xA - 3, x2: xA + 3, class: "pl-tick" }, lab); T(lab, left ? xA + 6 : xA - 6, Y(v) + 4, Viz.num(v), { "text-anchor": left ? "start" : "end" }); });
    if (st.x0 < 0 && st.x1 > 0 && st.y0 < 0 && st.y1 > 0) T(lab, xA - 5, yA + 14, "0", { "text-anchor": "end" });
    const curves = S("g", { class: "pl-curves" }, s);
    const N = 900, info = [];
    fc.forEach(f => {
      if (!f.ok) return;
      let d = "", pen = false, prevY = null;
      for (let k = 0; k <= N; k++) {
        const x = st.x0 + (st.x1 - st.x0) * k / N;
        let y; try { y = f.f(x); } catch (e) { y = NaN; }
        const py = Y(y);
        if (!isFinite(y) || Math.abs(py) > h * 20 || (prevY !== null && Math.abs(py - prevY) > h * 1.5)) { pen = false; prevY = isFinite(y) ? py : null; if (!isFinite(y)) continue; }
        const cy = Math.max(-h * 2, Math.min(h * 3, py));
        d += (pen ? "L" : "M") + (k / N * W).toFixed(2) + " " + cy.toFixed(2);
        pen = true; prevY = py;
      }
      S("path", { d, stroke: f.color, class: "pl-curve" }, curves);
      if (st.special) {
        const sp = specials(st, f.f);
        const mk = S("g", { class: "pl-special" }, s);
        sp.zeros.forEach(z => S("circle", { cx: X(z), cy: Y(0), r: 4.5, stroke: f.color, "data-tip": "Nullstelle von " + f.name + ": x ≈ " + Viz.num(z, 3) }, mk));
        sp.ext.forEach(e => S("circle", { cx: X(e.x), cy: Y(e.y), r: 4.5, stroke: f.color, "data-tip": (e.max ? "Hochpunkt" : "Tiefpunkt") + " von " + f.name + ": (" + Viz.num(e.x, 3) + " | " + Viz.num(e.y, 3) + ")" }, mk));
        let y0; try { y0 = f.f(0); } catch (e) {}
        if (isFinite(y0) && st.x0 <= 0 && st.x1 >= 0) S("circle", { cx: X(0), cy: Y(y0), r: 4.5, stroke: f.color }, mk);
        const parts = [];
        if (sp.zeros.length) parts.push("Nullstellen x ≈ " + sp.zeros.map(z => Viz.num(z, 3)).join("; "));
        if (sp.ext.length) parts.push(sp.ext.map(e => (e.max ? "H" : "T") + "(" + Viz.num(e.x, 3) + " | " + Viz.num(e.y, 3) + ")").join(", "));
        if (isFinite(y0)) parts.push("Sy(0 | " + Viz.num(y0, 3) + ")");
        info.push({ name: f.name, color: f.color, text: parts.join(" · ") || "keine besonderen Punkte im Bereich" });
      }
    });
    const pg = S("g", { class: "pl-points" }, s);
    parsePoints(st.pts).forEach(pt => {
      S("circle", { cx: X(pt.x), cy: Y(pt.y), r: 4.5 }, pg);
      if (pt.name) T(pg, X(pt.x) + 7, Y(pt.y) - 7, pt.name);
    });
    const shown = fc.filter(f => f.ok && f.body);
    if (shown.length) {
      const lg = S("g", { class: "pl-legend" }, s);
      const lines = shown.map(f => f.name + "(x) = " + FnTerm.pretty(f.body));
      const w = Math.min(W - 20, 26 + Math.max(...lines.map(l => l.length)) * 7.4), lh = 19;
      S("rect", { x: 8, y: 8, width: w, height: 8 + lh * lines.length, rx: 6, class: "pl-legbox" }, lg);
      lines.forEach((l, k) => { S("line", { x1: 16, x2: 30, y1: 18 + k * lh, y2: 18 + k * lh, stroke: shown[k].color, "stroke-width": 3, "stroke-linecap": "round" }, lg); T(lg, 36, 22 + k * lh, l); });
    }
    if (st.title) T(s, W - 10, 18, st.title, { class: "pl-title", "text-anchor": "end" });
    return { svg: s, fns: fc, info, X, Y, W, h, st };
  }

  /* ---------- Zeichnung (gleiches Format wie der Zeichnung-Block in Skriva) ---------- */
  const DRAW_W = 800;
  const DASH = { dash: "10 7", dot: "1 6" };
  const FONT = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  function bbox(sh) {
    if (sh.t === "pen") {
      const xs = sh.pts.map(p => p[0]), ys = sh.pts.map(p => p[1]);
      return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
    }
    if (sh.t === "text") {
      const lines = String(sh.text || "").split("\n");
      const w = Math.max(...lines.map(l => textWidth(l, sh)));
      return { x1: sh.x1, y1: sh.y1, x2: sh.x1 + w, y2: sh.y1 + lines.length * sh.size * 1.25 };
    }
    return { x1: Math.min(sh.x1, sh.x2), y1: Math.min(sh.y1, sh.y2), x2: Math.max(sh.x1, sh.x2), y2: Math.max(sh.y1, sh.y2) };
  }
  let mctx = null;
  function textWidth(t, sh) {
    if (!mctx) mctx = document.createElement("canvas").getContext("2d");
    mctx.font = (sh.i ? "italic " : "") + (sh.b ? "bold " : "") + sh.size + "px " + FONT;
    return mctx.measureText(t).width;
  }
  function shape(sh, parent) {
    const g = S("g", { opacity: sh.op != null && sh.op < 1 ? sh.op : null }, parent);
    const st = { stroke: sh.color, "stroke-width": sh.w, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-dasharray": DASH[sh.dash] ? DASH[sh.dash].split(" ").map(v => +v * Math.max(1, sh.w / 2)).join(" ") : null };
    const fillA = () => sh.fill ? { fill: sh.fc || sh.color, "fill-opacity": sh.fo != null ? sh.fo : sh.fc ? 1 : 0.25 } : { fill: "none" };
    const noStroke = sh.w === 0 ? { stroke: "none" } : {};
    switch (sh.t) {
      case "pen": {
        const d = sh.pts.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join("") + (sh.pts.length === 1 ? "l0.1 0" : "");
        S("path", Object.assign({ d, fill: "none" }, st), g); break;
      }
      case "line": S("line", Object.assign({ x1: sh.x1, y1: sh.y1, x2: sh.x2, y2: sh.y2 }, st), g); break;
      case "arrow": {
        const a = Math.atan2(sh.y2 - sh.y1, sh.x2 - sh.x1), L = 10 + sh.w * 2;
        const back = Math.min(L * 0.6, Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1));
        S("line", Object.assign({ x1: sh.x1, y1: sh.y1, x2: sh.x2 - back * Math.cos(a), y2: sh.y2 - back * Math.sin(a) }, st), g);
        S("path", { d: `M${sh.x2} ${sh.y2}L${sh.x2 - L * Math.cos(a - 0.4)} ${sh.y2 - L * Math.sin(a - 0.4)}L${sh.x2 - L * Math.cos(a + 0.4)} ${sh.y2 - L * Math.sin(a + 0.4)}Z`, fill: sh.color, stroke: sh.color, "stroke-width": 1, "stroke-linejoin": "round" }, g);
        break;
      }
      case "rect": { const b = bbox(sh); S("rect", Object.assign({ x: b.x1, y: b.y1, width: b.x2 - b.x1, height: b.y2 - b.y1, rx: sh.r || null }, st, fillA(), noStroke), g); break; }
      case "ellipse": { const b = bbox(sh); S("ellipse", Object.assign({ cx: (b.x1 + b.x2) / 2, cy: (b.y1 + b.y2) / 2, rx: (b.x2 - b.x1) / 2, ry: (b.y2 - b.y1) / 2 }, st, fillA(), noStroke), g); break; }
      case "triangle": S("path", Object.assign({ d: `M${(sh.x1 + sh.x2) / 2} ${sh.y1}L${sh.x2} ${sh.y2}L${sh.x1} ${sh.y2}Z` }, st, fillA(), noStroke), g); break;
      case "axes": axes(sh, g); break;
      case "text": {
        const t = S("text", { x: sh.x1, y: sh.y1, fill: sh.color, "font-size": sh.size, "font-family": FONT, "font-weight": sh.b ? "bold" : null, "font-style": sh.i ? "italic" : null }, g);
        String(sh.text || "").split("\n").forEach((l, i) => { const ts = S("tspan", { x: sh.x1, y: sh.y1 + i * sh.size * 1.25 + sh.size * 0.86 }, t); ts.textContent = l || " "; });
        break;
      }
      case "img": {
        const b = bbox(sh);
        const im = S("image", { x: b.x1, y: b.y1, width: b.x2 - b.x1, height: b.y2 - b.y1, preserveAspectRatio: "none" }, g);
        im.setAttribute("href", sh.src);
        if (sh.w > 0 && sh.frame) S("rect", { x: b.x1, y: b.y1, width: b.x2 - b.x1, height: b.y2 - b.y1, fill: "none", stroke: sh.color, "stroke-width": sh.w }, g);
        break;
      }
    }
    return g;
  }
  function axes(sh, g) {
    const b = bbox(sh), cx = (b.x1 + b.x2) / 2, cy = (b.y1 + b.y2) / 2, step = 20, lw = Math.max(1, sh.w / 2);
    const head = (x1, y1, x2, y2) => {
      S("line", { x1, y1, x2, y2, stroke: sh.color, "stroke-width": lw }, g);
      const a = Math.atan2(y2 - y1, x2 - x1);
      S("path", { d: `M${x2} ${y2}L${x2 - 9 * Math.cos(a - 0.4)} ${y2 - 9 * Math.sin(a - 0.4)}L${x2 - 9 * Math.cos(a + 0.4)} ${y2 - 9 * Math.sin(a + 0.4)}Z`, fill: sh.color }, g);
    };
    head(b.x1, cy, b.x2, cy); head(cx, b.y2, cx, b.y1);
    const tx = (x, y, s, anchor, base, extra) => { const t = S("text", Object.assign({ x, y, fill: sh.color, "font-size": 10, "font-family": FONT, "text-anchor": anchor, "dominant-baseline": base }, extra || {}), g); t.textContent = s; };
    for (let i = 1; cx + i * step < b.x2 - 10; i++) [1, -1].forEach(d => {
      const x = cx + d * i * step; if (x < b.x1 + 4) return;
      S("line", { x1: x, y1: cy - 3, x2: x, y2: cy + 3, stroke: sh.color, "stroke-width": lw }, g);
      tx(x, cy + 5, String(d * i), "middle", "hanging");
    });
    for (let i = 1; cy - i * step > b.y1 + 10; i++) [1, -1].forEach(d => {
      const y = cy - d * i * step; if (y > b.y2 - 4) return;
      S("line", { x1: cx - 3, y1: y, x2: cx + 3, y2: y, stroke: sh.color, "stroke-width": lw }, g);
      tx(cx - 5, y, String(d * i), "end", "central");
    });
    tx(b.x2 - 2, cy + 6, "x", "end", "hanging", { "font-size": 13, "font-style": "italic" });
    tx(cx + 7, b.y1, "y", "start", "hanging", { "font-size": 13, "font-style": "italic" });
  }
  function draw(d, opt = {}) {
    const h = d.h || 400;
    const s = S("svg", { viewBox: "0 0 " + DRAW_W + " " + h, width: DRAW_W, height: h, class: "draw-svg" });
    S("rect", { x: 0, y: 0, width: DRAW_W, height: h, fill: "#fff", class: "bg" }, s);
    if (d.grid && !opt.noGrid) {
      let p = "";
      for (let x = 20; x < DRAW_W; x += 20) p += `M${x + .5} 0V${h}`;
      for (let y = 20; y < h; y += 20) p += `M0 ${y + .5}H${DRAW_W}`;
      S("path", { d: p, stroke: "#dfe6ee", "stroke-width": 1, fill: "none", class: "grid" }, s);
    }
    if (d.base && d.base.src) { const im = S("image", { x: 0, y: 0, width: DRAW_W, height: h, preserveAspectRatio: "none", class: "base" }, s); im.setAttribute("href", d.base.src); }
    const layer = S("g", { class: "shapes" }, s);
    (d.shapes || []).forEach((sh, i) => { const g = shape(sh, layer); g.dataset.i = i; });
    return s;
  }

  /* ---------- Export ---------- */
  const PROPS = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "font-size", "font-weight", "font-style", "font-family", "paint-order", "opacity", "text-anchor", "dominant-baseline", "display"];
  // CSS-Klassen in Attribute schreiben, damit die Datei überall gleich aussieht
  function standalone(svg) {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-99999px;top:0;width:2000px;visibility:hidden";
    const c = svg.cloneNode(true);
    host.appendChild(c); document.body.appendChild(host);
    const all = [c, ...c.querySelectorAll("*")];
    const src = [svg, ...svg.querySelectorAll("*")];
    // erst lesen, dann schreiben
    const styles = all.map(el => { const cs = getComputedStyle(el); return PROPS.map(p => [p, cs.getPropertyValue(p)]); });
    all.forEach((el, i) => {
      if (el.tagName === "tspan") return;
      styles[i].forEach(([p, v]) => { if (v && v !== "normal" && v !== "auto" && !(p === "display" && v !== "none")) el.setAttribute(p, v); });
      el.removeAttribute("class");
    });
    void src;
    host.remove();
    c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    c.querySelectorAll(".h-ui, [data-ui]").forEach(e => e.remove());
    return c;
  }
  function svgString(svg) { return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(standalone(svg)); }
  function size(svg) { const vb = (svg.getAttribute("viewBox") || "0 0 800 400").split(/\s+/).map(Number); return { w: vb[2], h: vb[3] }; }
  async function png(svg, scale, type) {
    const { w, h } = size(svg);
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgString(svg));
    const im = await loadImage(url);
    const c = document.createElement("canvas");
    c.width = Math.round(w * (scale || 2)); c.height = Math.round(h * (scale || 2));
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL(type || "image/png", 0.9);
  }
  return { chart, plot, draw, bbox, shape, compileFns, standalone, svgString, png, size, DRAW_W, CHART_DEF, PLOT_DEF, NAMES, parseNum: P, textWidth, FONT };
})();
