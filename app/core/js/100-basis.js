"use strict";

/* ================= Grundlagen: Hilfsfunktionen, Speicher, Meldungen ================= */
const $ = id => document.getElementById(id);
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
const clone = o => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const feat = name => { try { return (0, eval)("typeof " + name) !== "undefined"; } catch (e) { return false; } };
const HAS = id => !!(window.MS_APP && window.MS_APP.features && window.MS_APP.features.includes(id));
// Verbindung zum HUB (nur in der Desktop-Version vorhanden)
const Hub = window.hubLink || null;

let toastT = 0;
function toast(t, ms) {
  const el = $("toast");
  el.textContent = t; el.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), ms || 2600);
}

/* Eigener Dialog (statt prompt), z. B. für Namen */
function ask(title, fields, okLabel) {
  return new Promise(res => {
    const d = $("dlg"), body = $("dlgBody");
    $("dlgTitle").textContent = title;
    $("dlgOk").textContent = okLabel || "OK";
    body.innerHTML = fields.map((f, i) => '<label class="ip-f">' + esc(f.label || "") + (f.type === "textarea"
      ? '<textarea class="in" rows="' + (f.rows || 4) + '" data-i="' + i + '"></textarea>'
      : '<input class="in" data-i="' + i + '" ' + (f.type ? 'type="' + f.type + '"' : "") + ">") + "</label>").join("");
    fields.forEach((f, i) => { const e = body.querySelector('[data-i="' + i + '"]'); e.value = f.value == null ? "" : f.value; if (f.placeholder) e.placeholder = f.placeholder; });
    d.hidden = false;
    const first = body.querySelector("[data-i]");
    setTimeout(() => { first.focus(); if (first.select) first.select(); }, 20);
    const done = v => { d.hidden = true; $("dlgBox").onsubmit = null; $("dlgCancel").onclick = null; d.onkeydown = null; res(v); };
    $("dlgBox").onsubmit = e => { e.preventDefault(); done(fields.map((f, i) => body.querySelector('[data-i="' + i + '"]').value)); };
    $("dlgCancel").onclick = () => done(null);
    d.onkeydown = e => { if (e.key === "Escape") done(null); if (e.key === "Enter" && e.ctrlKey) $("dlgBox").requestSubmit(); };
  });
}

/* Ablage: IndexedDB (Bilder können groß sein), Ersatz localStorage */
const Store = (() => {
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error("kein IndexedDB"));
      const r = indexedDB.open("diaplot", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("docs", { keyPath: "id" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction("docs", mode), s = t.objectStore("docs");
      const r = fn(s);
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  };
  const LS = "diaplot-docs";
  const lsAll = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch (e) { return []; } };
  return {
    async all() { try { return await tx("readonly", s => s.getAll()); } catch (e) { return lsAll(); } },
    async put(doc) { try { await tx("readwrite", s => s.put(doc)); } catch (e) { const a = lsAll().filter(x => x.id !== doc.id); a.push(doc); localStorage.setItem(LS, JSON.stringify(a)); } },
    async del(id) { try { await tx("readwrite", s => s.delete(id)); } catch (e) { localStorage.setItem(LS, JSON.stringify(lsAll().filter(x => x.id !== id))); } }
  };
})();
const prefs = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem("diaplot-" + k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("diaplot-" + k, JSON.stringify(v)); } catch (e) {} }
};

/* Herunterladen */
function download(blobOrUrl, name) {
  const a = document.createElement("a");
  a.href = typeof blobOrUrl === "string" ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { if (typeof blobOrUrl !== "string") URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const fileSafe = s => (String(s || "Grafik").replace(/[\\/:*?"<>|]+/g, "-").trim() || "Grafik").slice(0, 80);
function readFile(file, as) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); as === "text" ? fr.readAsText(file) : fr.readAsDataURL(file); });
}
function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error("Bild konnte nicht gelesen werden")); im.src = src; });
}
// große Bilder verkleinern (wie in Skriva), damit sie in Mitschriften passen
async function shrinkImage(src, max) {
  const im = await loadImage(src);
  const k = Math.min(1, (max || 1600) / Math.max(im.width, im.height));
  if (k === 1 && src.length < 600000) return { src, w: im.width, h: im.height };
  const c = document.createElement("canvas");
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
  return { src: c.toDataURL("image/jpeg", 0.88), w: c.width, h: c.height };
}

/* Dropdown-Menüs der Kopfzeile */
function closeMenus(except) { document.querySelectorAll(".drop.open").forEach(d => { if (d !== except) d.classList.remove("open"); }); }
document.addEventListener("mousedown", e => { if (!e.target.closest(".dd")) closeMenus(); });
function bindMenu(btn, drop) { btn.addEventListener("click", () => { const o = !drop.classList.contains("open"); closeMenus(); drop.classList.toggle("open", o); }); }
