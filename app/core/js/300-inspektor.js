"use strict";

/* ================= Bausteine für die rechte Leiste (Inspektor) ================= */
const Editors = {};   // je Art: { mount(ctx) → { render(), destroy?(), key?(e), zoomed?() } }
const UI = {
  el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; },
  // Abschnitt der rechten Leiste. closed: zugeklappt, bis man ihn öffnet (Zustand bleibt je Titel erhalten)
  open: {},
  sec(parent, title, extra, closed) {
    const s = UI.el('<div class="ip-sec"><h3>' + title + '<span class="sp"></span>' + (extra || "") + "</h3></div>");
    if (closed != null) {
      const key = String(title).replace(/<[^>]+>/g, "");
      s.classList.add("fold");
      const isOpen = key in UI.open ? UI.open[key] : !closed;
      s.classList.toggle("shut", !isOpen);
      s.firstChild.onclick = e => { if (e.target.closest("button")) return; s.classList.toggle("shut"); UI.open[key] = !s.classList.contains("shut"); };
    }
    parent.appendChild(s); return s;
  },
  // Eingabefeld; on(value) bei jeder Änderung
  input(parent, label, value, on, o = {}) {
    const f = UI.el('<label class="ip-f">' + esc(label) + "<input" + (o.type ? ' type="' + o.type + '"' : "") + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : "") + ' spellcheck="false"></label>');
    const i = f.querySelector("input");
    i.value = value == null ? "" : value;
    i.addEventListener(o.change ? "change" : "input", () => on(i.value, i));
    parent.appendChild(f); return i;
  },
  check(parent, label, value, on, title) {
    const f = UI.el('<label class="ip-f inl"' + (title ? ' title="' + esc(title) + '"' : "") + '><input type="checkbox"> ' + esc(label) + "</label>");
    const i = f.querySelector("input"); i.checked = !!value;
    i.onchange = () => on(i.checked);
    parent.appendChild(f); return i;
  },
  range(parent, label, value, min, max, step, on, fmt) {
    const f = UI.el('<label class="ip-f"><span style="display:flex;justify-content:space-between">' + esc(label) + '<b class="rv"></b></span><input type="range" min="' + min + '" max="' + max + '" step="' + step + '"></label>');
    const i = f.querySelector("input"), rv = f.querySelector(".rv");
    const show = () => rv.textContent = fmt ? fmt(+i.value) : i.value;
    i.value = value; show();
    i.oninput = () => { show(); on(+i.value); };
    parent.appendChild(f); return i;
  },
  seg(parent, items, value, on, cls) {
    const s = UI.el('<div class="seg ' + (cls || "") + '"></div>');
    items.forEach(([v, label, title]) => {
      const b = UI.el('<button type="button"' + (title ? ' title="' + esc(title) + '"' : "") + ">" + label + "</button>");
      b.dataset.v = v; if (String(v) === String(value)) b.classList.add("on");
      b.onclick = () => { s.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); on(v); };
      s.appendChild(b);
    });
    parent.appendChild(s); return s;
  },
  PALETTE: ["#1f2933", "#2a78d6", "#1baf7a", "#eda100", "#eb6834", "#e34948", "#6250d6", "#ffffff"],
  // Farbfelder + freie Farbe; allowNone für „keine Füllung“
  swatches(parent, value, on, allowNone) {
    const s = UI.el('<div class="swatches"></div>');
    const mark = v => s.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.c === String(v)));
    if (allowNone) { const b = UI.el('<button type="button" class="none" title="Keine"></button>'); b.dataset.c = "none"; b.onclick = () => { mark("none"); on("none"); }; s.appendChild(b); }
    UI.PALETTE.forEach(c => { const b = UI.el('<button type="button" title="' + c + '"></button>'); b.style.background = c; b.dataset.c = c; b.onclick = () => { mark(c); ci.value = c; on(c); }; s.appendChild(b); });
    const ci = UI.el('<input type="color" title="Eigene Farbe">');
    ci.value = /^#[0-9a-f]{6}$/i.test(value) ? value : "#2a78d6";
    ci.oninput = () => { mark(ci.value); on(ci.value); };
    s.appendChild(ci); mark(value);
    parent.appendChild(s); return s;
  },
  note(parent, html, info) { const n = UI.el('<div class="ip-note' + (info ? " info" : "") + '">' + html + "</div>"); parent.appendChild(n); return n; },
  btn(parent, label, on, cls, title) { const b = UI.el('<button type="button" class="btn sm ' + (cls || "") + '"' + (title ? ' title="' + esc(title) + '"' : "") + ">" + label + "</button>"); b.onclick = on; parent.appendChild(b); return b; },
  row(parent) { const r = UI.el('<div class="ip-row"></div>'); parent.appendChild(r); return r; }
};
const numDe = v => Viz.num(+v, 6).replace(/\./g, "");
