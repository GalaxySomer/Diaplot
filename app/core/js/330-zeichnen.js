"use strict";

/* ================= Editor: Zeichnung und Bild beschriften =================
   Gleiches Format wie der Zeichnung-Block in Skriva (800 Pixel breit, Formen in „shapes“).
   Zusätzliche Eigenschaften (Füllfarbe, Strichart, Deckkraft, Bilder, fett/kursiv) zeigt Skriva ebenfalls an. */
const DRAW_TOOLS = [["select", "↖", "Auswählen und verschieben (V)", "v"], ["pen", "✎", "Stift (P)", "p"], ["line", "╱", "Linie (L)", "l"], ["arrow", "→", "Pfeil (A)", "a"],
  ["rect", "▭", "Rechteck (R)", "r"], ["ellipse", "◯", "Kreis/Ellipse (E)", "e"], ["triangle", "△", "Dreieck (D)", "d"], ["axes", "┼", "Koordinatenachsen (K)", "k"],
  ["text", "T", "Text (T)", "t"], ["img", "🖼", "Bild einfügen (I)", "i"]];
const BOXY = new Set(["rect", "ellipse", "triangle", "axes", "img"]);

function makeDrawEditor(ctx, isImage) {
  const D = () => ctx.doc.data;
  const shapes = () => D().shapes || (D().shapes = []);
  const W = Render.DRAW_W, H = () => D().h || 400;
  let tool = "select", sel = [], drag = null, preview = null, band = null, textEd = null;
  const def = Object.assign({ color: "#1f2933", w: 2, fill: false, fc: "#2a78d6", fo: 1, dash: "", op: 1, size: 18, b: false, i: false, r: 0 }, prefs.get("style", {}));
  const saveDef = () => prefs.set("style", def);
  let snapOn = prefs.get("snap", true);
  const host = ctx.host;

  /* ---------- Geometrie ---------- */
  const bbox = s => Render.bbox(s);
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
    let t = l ? ((px - x1) * dx + (py - y1) * dy) / l : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
  }
  function hit(s, p) {
    const tol = Math.max(6, (s.w || 2) + 4) / Math.min(1, App.z || 1);
    if (s.t === "line" || s.t === "arrow") return distSeg(p.x, p.y, s.x1, s.y1, s.x2, s.y2) < tol;
    if (s.t === "pen") return s.pts.some((q, i) => i && distSeg(p.x, p.y, s.pts[i - 1][0], s.pts[i - 1][1], q[0], q[1]) < tol) || (s.pts.length === 1 && Math.hypot(p.x - s.pts[0][0], p.y - s.pts[0][1]) < tol);
    const b = bbox(s);
    return p.x >= b.x1 - tol && p.x <= b.x2 + tol && p.y >= b.y1 - tol && p.y <= b.y2 + tol;
  }
  function move(s, dx, dy) {
    if (s.t === "pen") s.pts = s.pts.map(([x, y]) => [x + dx, y + dy]);
    s.x1 += dx; s.y1 += dy;
    if (s.x2 !== undefined) { s.x2 += dx; s.y2 += dy; }
  }
  const union = list => list.map(bbox).reduce((a, b) => ({ x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1), x2: Math.max(a.x2, b.x2), y2: Math.max(a.y2, b.y2) }));
  const snap = (v, e) => snapOn && !(e && e.altKey) ? Math.round(v / 10) * 10 : v;
  function pos(e) {
    const svg = host.querySelector("svg.main"), r = svg.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H() / r.height };
  }
  // Griffe der Auswahl
  function handles() {
    if (sel.length !== 1) return [];
    const s = shapes()[sel[0]];
    if (!s || s.lock) return [];
    if (s.t === "line" || s.t === "arrow") return [["p1", s.x1, s.y1], ["p2", s.x2, s.y2]];
    if (!BOXY.has(s.t) && s.t !== "pen" && s.t !== "text") return [];
    const b = bbox(s), mx = (b.x1 + b.x2) / 2, my = (b.y1 + b.y2) / 2;
    if (s.t === "pen" || s.t === "text") return [["se", b.x2, b.y2]];
    return [["nw", b.x1, b.y1], ["n", mx, b.y1], ["ne", b.x2, b.y1], ["e", b.x2, my], ["se", b.x2, b.y2], ["s", mx, b.y2], ["sw", b.x1, b.y2], ["w", b.x1, my]];
  }
  const HCUR = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", p1: "move", p2: "move" };

  /* ---------- Zeichnen ---------- */
  function render() {
    const d = D();
    const svg = Render.draw({ shapes: shapes(), h: H(), grid: !isImage && d.grid, base: isImage ? d.base : null });
    svg.classList.add("main", "t-" + tool);
    const ui = Viz.svg("g", { "data-ui": 1, class: "h-ui" }, svg);
    if (preview) Render.shape(preview, ui);
    const z = App.z || 1, pad = 5 / z;
    sel.forEach(i => { const s = shapes()[i]; if (!s) return; const b = bbox(s); Viz.svg("rect", { x: b.x1 - pad, y: b.y1 - pad, width: b.x2 - b.x1 + pad * 2, height: b.y2 - b.y1 + pad * 2, class: "h-box", "stroke-width": 1 / z }, ui); });
    if (sel.length > 1) { const b = union(sel.map(i => shapes()[i]).filter(Boolean)); Viz.svg("rect", { x: b.x1 - pad * 2, y: b.y1 - pad * 2, width: b.x2 - b.x1 + pad * 4, height: b.y2 - b.y1 + pad * 4, class: "h-box", "stroke-width": 1.4 / z }, ui); }
    handles().forEach(([id, x, y]) => { const c = Viz.svg("rect", { x: x - 5 / z, y: y - 5 / z, width: 10 / z, height: 10 / z, rx: 2 / z, class: "h-hdl", "stroke-width": 1.5 / z }, ui); c.style.cursor = HCUR[id] || "nwse-resize"; });
    if (band) Viz.svg("rect", { x: Math.min(band.x1, band.x2), y: Math.min(band.y1, band.y2), width: Math.abs(band.x2 - band.x1), height: Math.abs(band.y2 - band.y1), class: "h-band", "stroke-width": 1 / z }, ui);
    const old = host.querySelector("svg.main");
    if (old) old.replaceWith(svg); else host.prepend(svg);
    ctx.fit();
  }
  let raf = 0;
  const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };

  /* ---------- Maus ---------- */
  host.addEventListener("pointerdown", e => {
    if (e.button !== 0 || !e.target.closest("svg.main") || textEd) return;
    host.setPointerCapture(e.pointerId);
    const p = pos(e), list = shapes();
    if (tool === "select") {
      const z = App.z || 1;
      const h = handles().find(([, x, y]) => Math.abs(p.x - x) < 8 / z && Math.abs(p.y - y) < 8 / z);
      if (h) { ctx.snapshot(); drag = { mode: "resize", h: h[0], orig: clone(list[sel[0]]), start: p }; return; }
      let idx = -1;
      for (let i = list.length - 1; i >= 0; i--) if (!list[i].lock && hit(list[i], p)) { idx = i; break; }
      if (idx >= 0) {
        if (e.shiftKey || e.ctrlKey) { sel = sel.includes(idx) ? sel.filter(x => x !== idx) : sel.concat(idx); if (!sel.includes(idx)) { render(); inspector(); return; } }
        else if (!sel.includes(idx)) sel = [idx];
        drag = { mode: "move", start: p, orig: sel.map(i => clone(list[i])), box: union(sel.map(i => list[i])), moved: false };
        render(); inspector(); return;
      }
      if (!e.shiftKey) sel = [];
      band = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, add: e.shiftKey ? sel.slice() : [] };
      drag = { mode: "band" }; render(); inspector(); return;
    }
    if (tool === "text") { e.preventDefault(); addText(p); return; }
    if (tool === "img") { pickImg(p); return; }
    const sp = { x: tool === "pen" ? p.x : snap(p.x, e), y: tool === "pen" ? p.y : snap(p.y, e) };
    drag = { mode: "draw", start: sp };
    preview = tool === "pen" ? { t: "pen", pts: [[p.x, p.y]], color: def.color, w: def.w, x1: p.x, y1: p.y }
      : Object.assign({ t: tool, x1: sp.x, y1: sp.y, x2: sp.x, y2: sp.y, color: def.color, w: def.w }, BOXY.has(tool) ? style(["fill", "fc", "fo"]) : {});
    Object.assign(preview, style(["dash", "op"]));
    if (tool === "rect" && def.r) preview.r = def.r;
    render();
  });
  host.addEventListener("pointermove", e => {
    if (!drag) { hoverCursor(e); return; }
    const p = pos(e), list = shapes();
    if (drag.mode === "move") {
      let dx = p.x - drag.start.x, dy = p.y - drag.start.y;
      if (!drag.moved && Math.hypot(dx, dy) < 2) return;
      if (!drag.moved) { ctx.snapshot(); drag.moved = true; }
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      if (snapOn && !e.altKey) { dx = snap(drag.box.x1 + dx) - drag.box.x1; dy = snap(drag.box.y1 + dy) - drag.box.y1; }
      sel.forEach((i, k) => { list[i] = clone(drag.orig[k]); move(list[i], dx, dy); });
      redraw(); return;
    }
    if (drag.mode === "resize") { resize(list[sel[0]], drag, p, e); redraw(); return; }
    if (drag.mode === "band") { band.x2 = p.x; band.y2 = p.y; redraw(); return; }
    if (drag.mode === "draw") {
      if (preview.t === "pen") { const l = preview.pts[preview.pts.length - 1]; if (Math.hypot(p.x - l[0], p.y - l[1]) > 1.2) preview.pts.push([+p.x.toFixed(1), +p.y.toFixed(1)]); }
      else {
        let x = snap(p.x, e), y = snap(p.y, e);
        if (e.shiftKey) {
          if (BOXY.has(preview.t)) { const dd = Math.max(Math.abs(x - preview.x1), Math.abs(y - preview.y1)); x = preview.x1 + Math.sign(x - preview.x1 || 1) * dd; y = preview.y1 + Math.sign(y - preview.y1 || 1) * dd; }
          else { const a = Math.round(Math.atan2(y - preview.y1, x - preview.x1) / (Math.PI / 12)) * Math.PI / 12, L = Math.hypot(x - preview.x1, y - preview.y1); x = preview.x1 + L * Math.cos(a); y = preview.y1 + L * Math.sin(a); }
        }
        preview.x2 = x; preview.y2 = y;
      }
      redraw();
    }
  });
  const up = () => {
    if (!drag) return;
    const list = shapes();
    if (drag.mode === "move" && drag.moved) ctx.changed();
    if (drag.mode === "resize") ctx.changed();
    if (drag.mode === "band") {
      const x1 = Math.min(band.x1, band.x2), x2 = Math.max(band.x1, band.x2), y1 = Math.min(band.y1, band.y2), y2 = Math.max(band.y1, band.y2);
      if (x2 - x1 > 3 || y2 - y1 > 3) { const inside = list.map((s, i) => [s, i]).filter(([s]) => { if (s.lock) return false; const b = bbox(s); return b.x1 < x2 && b.x2 > x1 && b.y1 < y2 && b.y2 > y1; }).map(([, i]) => i); sel = [...new Set(band.add.concat(inside))]; }
      band = null; render(); inspector();
    }
    if (drag.mode === "draw" && preview) {
      const tiny = preview.t !== "pen" && Math.hypot(preview.x2 - preview.x1, preview.y2 - preview.y1) < 3;
      if (preview.t === "axes" && tiny) { preview.x1 -= 150; preview.x2 = preview.x1 + 300; preview.y1 -= 120; preview.y2 = preview.y1 + 240; }
      else if ((preview.t === "rect" || preview.t === "ellipse" || preview.t === "triangle") && tiny) { preview.x2 = preview.x1 + 120; preview.y2 = preview.y1 + 80; }
      if (!tiny || preview.t === "axes" || BOXY.has(preview.t)) {
        if (BOXY.has(preview.t)) { const b = bbox(preview); Object.assign(preview, { x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2 }); }
        const p = preview;
        ctx.change(() => { list.push(p); });
        if (p.t !== "pen") { sel = [list.length - 1]; inspector(); }
      }
      preview = null; render();
    }
    drag = null;
  };
  host.addEventListener("pointerup", up);
  host.addEventListener("pointercancel", up);
  host.addEventListener("dblclick", e => {
    if (!e.target.closest("svg.main")) return;
    const p = pos(e), list = shapes();
    for (let i = list.length - 1; i >= 0; i--) if (list[i].t === "text" && hit(list[i], p)) { sel = [i]; render(); inspector(); editText(i); return; }
    if (tool === "select") { setTool("text"); addText(p); }
  });
  function hoverCursor(e) {
    if (tool !== "select" || !e.target.closest("svg.main")) return;
    const p = pos(e), z = App.z || 1, svg = host.querySelector("svg.main");
    const h = handles().find(([, x, y]) => Math.abs(p.x - x) < 8 / z && Math.abs(p.y - y) < 8 / z);
    if (h) { svg.style.cursor = HCUR[h[0]]; return; }
    svg.style.cursor = shapes().some(s => !s.lock && hit(s, p)) ? "move" : "";
  }
  function resize(s, dr, p, e) {
    const o = dr.orig;
    Object.keys(s).forEach(k => delete s[k]); Object.assign(s, clone(o));
    const x = snap(p.x, e), y = snap(p.y, e);
    if (dr.h === "p1") { s.x1 = x; s.y1 = y; return; }
    if (dr.h === "p2") { s.x2 = x; s.y2 = y; return; }
    const b = bbox(o);
    if (s.t === "text") { const k = Math.max(0.2, (p.y - b.y1) / Math.max(4, b.y2 - b.y1)); s.size = clamp(Math.round(o.size * k), 6, 200); return; }
    if (s.t === "pen") {
      const kx = Math.max(0.05, (p.x - b.x1) / Math.max(1, b.x2 - b.x1)), ky = e.shiftKey ? kx : Math.max(0.05, (p.y - b.y1) / Math.max(1, b.y2 - b.y1));
      s.pts = o.pts.map(([px, py]) => [+(b.x1 + (px - b.x1) * kx).toFixed(1), +(b.y1 + (py - b.y1) * ky).toFixed(1)]); return;
    }
    let { x1, y1, x2, y2 } = b;
    if (dr.h.includes("w")) x1 = x; if (dr.h.includes("e")) x2 = x;
    if (dr.h.includes("n")) y1 = y; if (dr.h.includes("s")) y2 = y;
    if (e.shiftKey && dr.h.length === 2 || (s.t === "img" && !e.shiftKey && dr.h.length === 2)) {
      const ar = (b.x2 - b.x1) / Math.max(1, b.y2 - b.y1), w = Math.abs(x2 - x1), hh = w / ar;
      if (dr.h.includes("n")) y1 = y2 - hh; else y2 = y1 + hh;
    }
    if (x2 - x1 < 4) { if (dr.h.includes("w")) x1 = x2 - 4; else x2 = x1 + 4; }
    if (y2 - y1 < 4) { if (dr.h.includes("n")) y1 = y2 - 4; else y2 = y1 + 4; }
    Object.assign(s, { x1, y1, x2, y2 });
  }

  /* ---------- Text direkt auf der Fläche ---------- */
  function addText(p) {
    const s = Object.assign({ t: "text", x1: p.x, y1: p.y - def.size * 0.6, text: "", color: def.color, size: def.size, w: def.w }, def.b ? { b: true } : {}, def.i ? { i: true } : {});
    ctx.change(() => shapes().push(s));
    sel = [shapes().length - 1]; render(); inspector();
    editText(sel[0], true);
  }
  function editText(i, fresh) {
    const s = shapes()[i]; if (!s) return;
    const svg = host.querySelector("svg.main"), r = svg.getBoundingClientRect(), hr = host.getBoundingClientRect(), z = r.width / W;
    const ta = document.createElement("textarea");
    ta.className = "txt-edit"; ta.value = s.text || ""; ta.spellcheck = true;
    Object.assign(ta.style, { left: (r.left - hr.left + s.x1 * z - 3) + "px", top: (r.top - hr.top + s.y1 * z - 2) + "px", fontSize: s.size * z + "px", color: s.color,
      fontWeight: s.b ? "bold" : "", fontStyle: s.i ? "italic" : "", minWidth: 60 * z + "px" });
    const fit = () => { ta.style.height = "0"; ta.style.height = ta.scrollHeight + "px"; ta.style.width = "0"; ta.style.width = Math.max(60 * z, ta.scrollWidth + 8) + "px"; };
    host.appendChild(ta); textEd = ta;
    const oldText = s.text;
    s.text = ""; render();
    fit(); ta.focus(); ta.select();
    ta.addEventListener("input", fit);
    let done = false;
    const finish = keep => {
      if (done) return; done = true; textEd = null;
      const v = keep ? ta.value.replace(/\s+$/, "") : oldText;
      ta.remove();
      if (!v) { s.text = oldText || ""; ctx.change(() => { shapes().splice(shapes().indexOf(s), 1); }); sel = []; inspector(); return; }
      s.text = oldText;
      if (v !== oldText) ctx.change(() => { s.text = v; }); else render();
      if (fresh) setTool("select");
    };
    ta.addEventListener("blur", () => finish(true));
    ta.addEventListener("keydown", e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); finish(!fresh); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); ta.blur(); }
    });
  }

  /* ---------- Bilder ---------- */
  const imgIn = UI.el('<input type="file" accept="image/*" hidden>');
  host.appendChild(imgIn);
  let imgAt = null;
  function pickImg(p) { imgAt = p || null; imgIn.click(); }
  imgIn.onchange = async () => { const f = imgIn.files[0]; imgIn.value = ""; if (f) addImage(await readFile(f), imgAt); setTool("select"); };
  async function addImage(src, p) {
    const im = await shrinkImage(src, 1400);
    let w = Math.min(W * 0.6, im.w), h = w * im.h / im.w;
    if (h > H() * 0.8) { h = H() * 0.8; w = h * im.w / im.h; }
    const x = p ? p.x : (W - w) / 2, y = p ? p.y : (H() - h) / 2;
    ctx.change(() => shapes().push({ t: "img", src: im.src, x1: x, y1: y, x2: x + w, y2: y + h, color: def.color, w: 0 }));
    sel = [shapes().length - 1]; render(); inspector();
  }

  /* ---------- Stil ---------- */
  function style(keys) { const o = {}; keys.forEach(k => { if (k === "fill") { if (def.fill) o.fill = true; } else if (k === "dash") { if (def.dash) o.dash = def.dash; } else if (k === "op") { if (def.op < 1) o.op = def.op; } else if (def.fill) o[k] = def[k]; }); return o; }
  function setProp(s, k, v) {
    if (k === "fillc") { if (v === "none") { delete s.fill; delete s.fc; delete s.fo; } else { s.fill = true; s.fc = v; if (s.fo == null) s.fo = def.fo; } return; }
    if (k === "dash") { if (v) s.dash = v; else delete s.dash; return; }
    if (k === "op") { if (v < 1) s.op = v; else delete s.op; return; }
    if ((k === "b" || k === "i") && !v) { delete s[k]; return; }
    s[k] = v;
  }
  function apply(k, v, key) {
    if (k === "fillc") { def.fill = v !== "none"; if (v !== "none") def.fc = v; } else def[k] = v;
    saveDef();
    const list = shapes(), on = sel.filter(i => list[i] && !list[i].lock);
    if (!on.length) return;
    ctx.change(() => on.forEach(i => {
      const s = list[i];
      if ((k === "fillc" || k === "fo") && !BOXY.has(s.t)) return;
      if ((k === "size" || k === "b" || k === "i") && s.t !== "text") return;
      if (k === "r" && s.t !== "rect") return;
      setProp(s, k, v);
    }), key);
  }

  /* ---------- Anordnen, Ausrichten, Zwischenablage ---------- */
  let clip = null;
  function arrange(how) {
    if (!sel.length) return;
    ctx.change(() => {
      const list = shapes(), picked = sel.slice().sort((a, b) => a - b), items = picked.map(i => list[i]);
      if (how === "front" || how === "back") {
        for (let k = picked.length - 1; k >= 0; k--) list.splice(picked[k], 1);
        if (how === "front") { list.push(...items); sel = items.map((_, k) => list.length - items.length + k); }
        else { const base = list.findIndex(s => !s.lock); const at = base < 0 ? list.length : base; list.splice(at, 0, ...items); sel = items.map((_, k) => at + k); }
      } else {
        const dir = how === "up" ? 1 : -1, order = dir > 0 ? picked.slice().reverse() : picked;
        order.forEach(i => { const j = i + dir; if (j < 0 || j >= list.length || sel.includes(j) || list[j].lock) return; [list[i], list[j]] = [list[j], list[i]]; sel = sel.map(x => x === i ? j : x); });
      }
    });
    render(); inspector();
  }
  function align(how) {
    const list = shapes(), items = sel.map(i => list[i]);
    if (items.length < 2) return;
    const U = union(items);
    ctx.change(() => items.forEach(s => {
      const b = bbox(s);
      const dx = how === "l" ? U.x1 - b.x1 : how === "r" ? U.x2 - b.x2 : how === "c" ? (U.x1 + U.x2) / 2 - (b.x1 + b.x2) / 2 : 0;
      const dy = how === "t" ? U.y1 - b.y1 : how === "b" ? U.y2 - b.y2 : how === "m" ? (U.y1 + U.y2) / 2 - (b.y1 + b.y2) / 2 : 0;
      move(s, dx, dy);
    }));
    render();
  }
  function distribute(axis) {
    const list = shapes(), items = sel.map(i => list[i]);
    if (items.length < 3) return;
    const k1 = axis === "h" ? "x1" : "y1", k2 = axis === "h" ? "x2" : "y2";
    const sorted = items.slice().sort((a, b) => bbox(a)[k1] - bbox(b)[k1]);
    const total = sorted.reduce((a, s) => a + bbox(s)[k2] - bbox(s)[k1], 0), U = union(items);
    const gap = (U[k2] - U[k1] - total) / (sorted.length - 1);
    ctx.change(() => { let at = U[k1]; sorted.forEach(s => { const b = bbox(s); const d = at - b[k1]; move(s, axis === "h" ? d : 0, axis === "h" ? 0 : d); at += b[k2] - b[k1] + gap; }); });
    render();
  }
  function del() { if (!sel.length) return; const drop = new Set(sel); ctx.change(() => { ctx.doc.data.shapes = shapes().filter((s, i) => !drop.has(i)); }); sel = []; render(); inspector(); }
  function dup() {
    if (!sel.length) return;
    const list = shapes(), copies = sel.map(i => { const c = clone(list[i]); move(c, 20, 20); return c; });
    ctx.change(() => list.push(...copies));
    sel = copies.map((_, k) => list.length - copies.length + k); render(); inspector();
  }
  function paste() {
    if (!clip) return;
    const list = shapes(), copies = clip.map(s => { const c = clone(s); move(c, 20, 20); return c; });
    clip = copies.map(clone);
    ctx.change(() => list.push(...copies));
    sel = copies.map((_, k) => list.length - copies.length + k); render(); inspector();
  }
  function setTool(t) {
    if (t === "img") { pickImg(null); return; }
    tool = t;
    if (t !== "select") sel = [];
    ctx.insp.querySelectorAll(".tools button").forEach(b => b.classList.toggle("on", b.dataset.t === tool));
    render(); inspector();
  }

  /* ---------- Rechte Leiste ---------- */
  function inspector() {
    const I = ctx.insp, keepScroll = I.scrollTop; I.innerHTML = "";
    const list = shapes(), cur = sel.map(i => list[i]).filter(Boolean), one = cur[0];
    const tl = UI.sec(I, "Werkzeuge"), tg = UI.el('<div class="tools"></div>');
    DRAW_TOOLS.forEach(([t, ic, title]) => { const b = UI.el('<button type="button" title="' + esc(title) + '">' + ic + "</button>"); b.dataset.t = t; b.classList.toggle("on", t === tool); b.onclick = () => setTool(t); tg.appendChild(b); });
    tl.appendChild(tg);
    const v = k => one && one[k] != null ? one[k] : def[k];
    const st = UI.sec(I, cur.length ? (cur.length === 1 ? "Ausgewählt: " + shapeName(one) : cur.length + " Formen ausgewählt") : "Stil für neue Formen");
    st.insertAdjacentHTML("beforeend", '<div class="ip-f">Linie und Text</div>');
    UI.swatches(st, v("color"), c => apply("color", c, "color"));
    const showFill = !cur.length ? ["rect", "ellipse", "triangle", "select"].includes(tool) : cur.some(s => BOXY.has(s.t) && s.t !== "axes");
    if (showFill) {
      st.insertAdjacentHTML("beforeend", '<div class="ip-f">Füllung</div>');
      UI.swatches(st, one ? (one.fill ? one.fc || one.color : "none") : (def.fill ? def.fc : "none"), c => apply("fillc", c, "fill"), true);
      UI.range(st, "Deckkraft der Füllung", Math.round((one && one.fill ? (one.fo != null ? one.fo : one.fc ? 1 : .25) : def.fo) * 100), 5, 100, 5, x => apply("fo", x / 100, "fo"), x => x + " %");
    }
    UI.range(st, "Strichstärke", v("w"), 0, 16, 1, x => apply("w", x, "w"), x => x ? x + " px" : "ohne");
    st.insertAdjacentHTML("beforeend", '<div class="ip-f">Linienart</div>');
    UI.seg(st, [["", "━━ durchgezogen"], ["dash", "╍╍ gestrichelt"], ["dot", "┈┈ gepunktet"]], v("dash") || "", x => apply("dash", x));
    UI.range(st, "Deckkraft", Math.round((one ? (one.op != null ? one.op : 1) : def.op) * 100), 10, 100, 5, x => apply("op", x / 100, "op"), x => x + " %");
    if ((!cur.length && tool === "text") || cur.some(s => s.t === "text")) {
      UI.range(st, "Schriftgröße", v("size"), 8, 96, 1, x => apply("size", x, "size"), x => x + " px");
      const r = UI.row(st);
      UI.check(r, "Fett", v("b"), x => apply("b", x));
      UI.check(r, "Kursiv", v("i"), x => apply("i", x));
      if (cur.length === 1 && one.t === "text") UI.btn(r, "✎ Text ändern", () => editText(sel[0]));
    }
    if ((!cur.length && tool === "rect") || cur.some(s => s.t === "rect")) UI.range(st, "Ecken abrunden", v("r") || 0, 0, 40, 1, x => apply("r", x, "r"), x => x ? x + " px" : "eckig");
    if (cur.length) {
      const ar = UI.sec(I, "Anordnen");
      const r1 = UI.row(ar);
      UI.btn(r1, "⤒ Vorne", () => arrange("front"), "", "Ganz nach vorne");
      UI.btn(r1, "↑", () => arrange("up"), "", "Eine Ebene nach vorne");
      UI.btn(r1, "↓", () => arrange("down"), "", "Eine Ebene nach hinten");
      UI.btn(r1, "⤓ Hinten", () => arrange("back"), "", "Ganz nach hinten");
      const r2 = UI.row(ar);
      UI.btn(r2, "⧉ Duplizieren", dup, "", "Strg+D");
      UI.btn(r2, "🗑 Löschen", del, "danger", "Entf");
      if (cur.length > 1) {
        const al = UI.sec(I, "Ausrichten");
        const a1 = UI.row(al);
        [["l", "⇤ Links"], ["c", "↔ Mitte"], ["r", "⇥ Rechts"]].forEach(([k, l]) => UI.btn(a1, l, () => align(k)));
        const a2 = UI.row(al);
        [["t", "⤒ Oben"], ["m", "↕ Mitte"], ["b", "⤓ Unten"]].forEach(([k, l]) => UI.btn(a2, l, () => align(k)));
        if (cur.length > 2) { const a3 = UI.row(al); UI.btn(a3, "Abstände waagerecht", () => distribute("h")); UI.btn(a3, "senkrecht", () => distribute("v")); }
      }
    }
    const cv = UI.sec(I, isImage ? "Bild" : "Zeichenfläche");
    if (!isImage) {
      UI.range(cv, "Höhe", H(), 150, 1400, 10, x => ctx.change(() => { ctx.doc.data.h = x; }, "ch"), x => x + " px");
      UI.check(cv, "Kariert (Kästchen)", D().grid, x => ctx.change(() => { ctx.doc.data.grid = x; }));
    } else {
      cv.insertAdjacentHTML("beforeend", '<div class="ip-f">Größe in der Mitschrift</div>');
      UI.seg(cv, [[25, "klein"], [50, "halb"], [75, "groß"], [100, "volle Breite"]], D().width || 75, x => ctx.change(() => { ctx.doc.data.width = x; }));
      UI.input(cv, "Bildunterschrift", (D().caption || "").replace(/<[^>]+>/g, ""), x => ctx.change(() => { ctx.doc.data.caption = esc(x); }, "cap"), { placeholder: "optional" });
      UI.btn(UI.row(cv), "Bild ersetzen", () => baseIn.click());
    }
    UI.check(cv, "Am Raster einrasten (Alt = frei)", snapOn, x => { snapOn = x; prefs.set("snap", x); });
    UI.sec(I, "Tastenkürzel").insertAdjacentHTML("beforeend", '<div class="hint">V Auswahl · P Stift · L Linie · A Pfeil · R Rechteck · E Ellipse · T Text<br>Umschalt beim Zeichnen: gerade Winkel und Quadrate · Strg+D duplizieren · Pfeiltasten verschieben · Doppelklick auf Text: bearbeiten</div>');
    I.scrollTop = keepScroll;
  }
  const baseIn = UI.el('<input type="file" accept="image/*" hidden>');
  host.appendChild(baseIn);
  baseIn.onchange = async () => {
    const f = baseIn.files[0]; baseIn.value = ""; if (!f) return;
    const im = await shrinkImage(await readFile(f), 1800);
    ctx.change(() => { const d = ctx.doc.data; d.base = { src: im.src, w: im.w, h: im.h }; d.h = Math.round(W * im.h / im.w); });
  };
  function shapeName(s) { return { pen: "Freihand", line: "Linie", arrow: "Pfeil", rect: "Rechteck", ellipse: "Ellipse", triangle: "Dreieck", axes: "Achsen", text: "Text", img: "Bild" }[s.t] || "Form"; }

  inspector();
  return {
    render,
    zoomed: render,
    pasteImage: src => addImage(src),
    key(e) {
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), list = shapes();
      if ((e.key === "Delete" || e.key === "Backspace") && sel.length) { e.preventDefault(); del(); return; }
      if (e.key === "Escape") { if (sel.length) { sel = []; render(); inspector(); } else setTool("select"); return; }
      if (mod && k === "a") { e.preventDefault(); sel = list.map((s, i) => s.lock ? -1 : i).filter(i => i >= 0); setTool("select"); sel = list.map((s, i) => s.lock ? -1 : i).filter(i => i >= 0); render(); inspector(); return; }
      if (mod && k === "d") { e.preventDefault(); dup(); return; }
      if (mod && (k === "c" || k === "x") && sel.length) { e.preventDefault(); clip = sel.map(i => clone(list[i])); if (k === "x") del(); toast(sel.length > 1 || k === "x" ? "Formen in der Zwischenablage." : "Form kopiert."); return; }
      if (mod && k === "v" && clip) { e.preventDefault(); paste(); return; }
      if (e.key.startsWith("Arrow") && sel.length) {
        e.preventDefault();
        const st = e.shiftKey ? 10 : 1, dx = e.key === "ArrowLeft" ? -st : e.key === "ArrowRight" ? st : 0, dy = e.key === "ArrowUp" ? -st : e.key === "ArrowDown" ? st : 0;
        ctx.change(() => sel.forEach(i => move(list[i], dx, dy)), "nudge"); render(); return;
      }
      if (e.key === "PageUp" && sel.length) { e.preventDefault(); arrange(e.shiftKey ? "front" : "up"); return; }
      if (e.key === "PageDown" && sel.length) { e.preventDefault(); arrange(e.shiftKey ? "back" : "down"); return; }
      if (!mod && !e.altKey) { const t = DRAW_TOOLS.find(x => x[3] === k); if (t) { e.preventDefault(); setTool(t[0]); } }
    },
    destroy() { if (textEd) textEd.remove(); }
  };
}
Editors.draw = { mount: ctx => makeDrawEditor(ctx, false) };
Editors.image = { mount: ctx => makeDrawEditor(ctx, true) };
