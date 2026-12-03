"use strict";

/* ================= Start ================= */
(async function start() {
  document.body.classList.add("no-doc");
  $("docName").disabled = true; $("dragHandle").classList.add("off");
  App.syncUndo();
  fillNewMenu();
  if (typeof fillTemplates === "function") fillTemplates();
  await Docs.load();
  Lib.render();
  $("welcome").hidden = false;
  const last = Docs.get(prefs.get("last", ""));
  if (last && !Hub) App.open(last);
  if (Hub) Hub.ready();   // Aufträge aus Skriva abholen, die beim Start schon warteten
})();
// für automatische Tests
window.__diaplot = { App, Docs, Render, Link, Editors };
