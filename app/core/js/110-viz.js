"use strict";
/* Aus Skriva übernommen (features/diagramme/js/190-koordinatensystem-diagramme.js), damit Diagramme in beiden Apps gleich aussehen. */

/* ================= Koordinatensystem und Diagramme ================= */
const Viz = (() => {
  // Farben für Reihen/Funktionen: feste Reihenfolge, nie zyklisch neu gemischt
  const SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#6250d6", "#e34948"];
  const NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, s, attrs) { const t = svg("text", Object.assign({ x, y }, attrs || {}), parent); t.textContent = s; return t; }
  function niceStep(range, target) {
    const raw = range / Math.max(1, target), p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function ticks(a, b, target) {
    if (!(b > a)) return [a];
    const st = niceStep(b - a, target), out = [];
    for (let v = Math.ceil(a / st - 1e-9) * st; v <= b + st * 1e-9; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
    return out;
  }
  function num(v, digits) {
    if (!isFinite(v)) return v > 0 ? "∞" : v < 0 ? "−∞" : "–";
    const r = Math.abs(v) < 1e-12 ? 0 : v;
    return r.toLocaleString("de-DE", { maximumFractionDigits: digits == null ? 4 : digits }).replace("-", "−");
  }
  function tip(host) {
    let t = host.querySelector(".viz-tip");
    if (!t) { t = document.createElement("div"); t.className = "viz-tip"; host.appendChild(t); }
    return {
      show(html, x, y) {
        t.innerHTML = html; t.style.display = "block";
        const W = host.clientWidth, w = t.offsetWidth;
        t.style.left = Math.max(4, Math.min(W - w - 4, x + 14)) + "px"; t.style.top = Math.max(4, y - t.offsetHeight - 10) + "px";
      },
      hide() { t.style.display = "none"; }
    };
  }
  return { SERIES, svg, text, ticks, niceStep, num, tip };
})();

/* Funktionsterme wie „f(x) = 2x² − 3sin(x)“ in eine JS-Funktion übersetzen */
const FnTerm = (() => {
  const FUN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, arcsin: Math.asin, acos: Math.acos, arccos: Math.acos, atan: Math.atan, arctan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, wurzel: Math.sqrt, abs: Math.abs, betrag: Math.abs, ln: Math.log, log: Math.log10, lg: Math.log10, ld: Math.log2,
    exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round, sgn: Math.sign, sign: Math.sign };
  function split(src) {
    const m = String(src).match(/^\s*(?:([A-Za-z][\w']*)\s*\(\s*x\s*\)|y)\s*=\s*([\s\S]*)$/);
    return m ? { name: m[1] || "", body: m[2] } : { name: "", body: String(src) };
  }
  function compile(src, others) {
    let s = split(src).body.replace(/²/g, "^2").replace(/³/g, "^3").replace(/[·⋅×]/g, "*").replace(/[−–]/g, "-").replace(/÷|:/g, "/").replace(/π/g, "pi").replace(/√/g, "sqrt");
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      let m;
      if ((m = s.slice(i).match(/^(\d+(?:[.,]\d+)?|[.,]\d+)/))) { toks.push({ k: "n", v: +m[0].replace(",", ".") }); i += m[0].length; continue; }
      if ((m = s.slice(i).match(/^[A-Za-zäöü][\w']*/))) {
        // „2x“, „xsin“: zusammengeschriebene Namen trennen (x, pi, e und Funktionsnamen)
        let w = m[0], out = [];
        while (w) {
          const fn = Object.keys(FUN).concat(Object.keys(others || {})).sort((a, b) => b.length - a.length).find(f => w.toLowerCase().startsWith(f.toLowerCase()) && (w.length === f.length || !/[a-z]/i.test(w[f.length]) || f.length > 1));
          if (fn && FUN[fn.toLowerCase()] && w.length >= fn.length) { out.push(fn.toLowerCase()); w = w.slice(fn.length); continue; }
          if (fn && others && others[fn]) { out.push(fn); w = w.slice(fn.length); continue; }
          if (/^pi/i.test(w)) { out.push("pi"); w = w.slice(2); continue; }
          if (w[0] === "x" || w[0] === "e") { out.push(w[0]); w = w.slice(1); continue; }
          throw new Error("Unbekannt: " + w);
        }
        out.forEach(v => toks.push({ k: "id", v }));
        i += m[0].length; continue;
      }
      if ("+-*/^()|".includes(c)) { toks.push({ k: c }); i++; continue; }
      throw new Error("Zeichen „" + c + "“ geht hier nicht");
    }
    let p = 0;
    const peek = () => toks[p];
    const expect = k => { if (!toks[p] || toks[p].k !== k) throw new Error("„" + k + "“ fehlt"); p++; };
    function expr() { let a = term(); while (peek() && (peek().k === "+" || peek().k === "-")) { const op = toks[p++].k, l = a, r = term(); a = op === "+" ? x => l(x) + r(x) : x => l(x) - r(x); } return a; }
    function term() {
      let a = unary();
      for (;;) {
        const t = peek();
        if (!t) break;
        if (t.k === "*" || t.k === "/") { p++; const l = a, r = unary(); a = t.k === "*" ? x => l(x) * r(x) : x => l(x) / r(x); }
        else if (t.k === "n" || t.k === "(" || t.k === "id" || (t.k === "|" && false)) { const l = a, r = power(); a = x => l(x) * r(x); }
        else break;
      }
      return a;
    }
    function unary() { if (peek() && peek().k === "-") { p++; const a = unary(); return x => -a(x); } if (peek() && peek().k === "+") { p++; return unary(); } return power(); }
    function power() { const b = prim(); if (peek() && peek().k === "^") { p++; const e = unary(); return x => Math.pow(b(x), e(x)); } return b; }
    function prim() {
      const t = toks[p++];
      if (!t) throw new Error("Term unvollständig");
      if (t.k === "n") { const v = t.v; return () => v; }
      if (t.k === "(") { const a = expr(); expect(")"); return a; }
      if (t.k === "|") { const a = expr(); expect("|"); return x => Math.abs(a(x)); }
      if (t.k === "id") {
        if (t.v === "x") return x => x;
        if (t.v === "pi") return () => Math.PI;
        if (t.v === "e") return () => Math.E;
        const f = FUN[t.v] || (others && others[t.v]);
        if (f) {
          let a;
          if (peek() && peek().k === "(") { p++; a = expr(); expect(")"); } else a = power();
          return x => f(a(x));
        }
      }
      throw new Error("Unerwartet: " + (t.v || t.k));
    }
    if (!toks.length) throw new Error("leer");
    const f = expr();
    if (p < toks.length) throw new Error("Unerwartet: " + (toks[p].v || toks[p].k));
    return f;
  }
  // Text für Anzeige: x^2 → x², * → ·
  function pretty(s) { return String(s).replace(/\^2(?![\d.])/g, "²").replace(/\^3(?![\d.])/g, "³").replace(/\*/g, "·").replace(/-/g, "−").replace(/\bpi\b/g, "π").replace(/sqrt/g, "√"); }
  return { compile, split, pretty };
})();

/* Punkte wie „A(1|2); B(-3|0,5)“ */
function parsePoints(s) {
  const out = [];
  String(s || "").replace(/([A-Za-zÄÖÜ][\w']*)?\s*\(\s*(-?[\d.,]+)\s*[|;]\s*(-?[\d.,]+)\s*\)/g, (_, n, a, b) => { out.push({ name: n || "", x: +a.replace(",", "."), y: +b.replace(",", ".") }); return ""; });
  return out;
}
