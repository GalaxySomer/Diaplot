"use strict";

/* ================= Verbindung zu Skriva über den HUB =================
   Skriva schickt einen Block („In Diaplot bearbeiten“), Diaplot öffnet ihn als Dokument und
   schreibt Änderungen zurück – auf Wunsch sofort (Live) oder mit „In Skriva übernehmen“. */
const Link = {
  map: new Map(),   // Dokument-ID → { job, source, note, live, gone }
  of(id) { return id ? Link.map.get(id) : null; },
  async receive(job) {
    try {
      const d = await Docs.fromBlock(job.block, job.name);
      d.name = job.name || d.name;
      await Docs.save(d);
      Link.map.set(d.id, { job: job.id, source: job.source || "Skriva", note: job.note || "", live: prefs.get("live", true), gone: false });
      await App.open(d);
      toast("Aus " + (job.source || "Skriva") + " geöffnet. Änderungen erscheinen " + (prefs.get("live", true) ? "sofort" : "mit „In Skriva übernehmen“") + " in der Mitschrift.", 3800);
    } catch (e) {
      toast(e.message, 5000);
      if (Hub) Hub.reply(job.id, null, e.message);
    }
  },
  show() {
    const l = App.doc && Link.of(App.doc.id), b = $("banner");
    $("linkChip").hidden = true; $("btnApplyBack").hidden = !l || l.live;   // Verbindung steht nur in der Leiste über der Grafik
    if (!l) { b.hidden = true; return; }
    $("linkChip").className = "link-chip" + (l.gone ? " gone" : "");
    $("linkChip").innerHTML = "↔ " + esc(l.source) + (l.note ? " · " + esc(l.note) : "");
    $("linkChip").title = l.gone ? "Die Mitschrift ist nicht mehr geöffnet" : "Verknüpft mit einem Block in " + l.source;
    b.hidden = false; b.className = l.gone ? "gone" : "";
    b.innerHTML = l.gone
      ? '<span class="txt" title="Die Grafik bleibt hier gespeichert und lässt sich in die Mitschrift ziehen."><b>Verbindung getrennt</b> · die Mitschrift ist nicht mehr geöffnet</span>'
      : '<span class="txt" title="' + (l.live ? "Jede Änderung erscheint sofort in der Mitschrift." : "Mit „In Skriva übernehmen“ (Strg+Enter) zurückschreiben.") + '">↔ <b>' + esc(l.source) + "</b>" + (l.note ? " · " + esc(l.note) : "") + "</span>" +
        '<label title="Änderungen sofort in die Mitschrift schreiben"><input type="checkbox" id="liveSync"' + (l.live ? " checked" : "") + "> Live</label>" +
        '<button class="btn sm" id="btnUnlink" title="Verbindung lösen; die Grafik bleibt in Diaplot">Lösen</button>';
    const live = $("liveSync");
    if (live) live.onchange = () => { l.live = live.checked; prefs.set("live", l.live); Link.show(); if (l.live) Link.apply(true); };
    const un = $("btnUnlink");
    if (un) un.onclick = () => { Link.map.delete(App.doc.id); Link.show(); Lib.render(); };
  },
  // nach dem Speichern: bei Live sofort zurückschreiben
  changed(doc) { const l = Link.of(doc.id); if (l && l.live && !l.gone) Link.send(doc, true); },
  async apply(quiet) {
    const d = App.doc, l = d && Link.of(d.id);
    if (!l) return;
    await App.flush();
    await Link.send(d, quiet);
  },
  async send(doc, quiet) {
    const l = Link.of(doc.id);
    if (!l || !Hub) return;
    const r = await Hub.reply(l.job, Docs.toBlock(doc));
    if (r && r.ok) { if (!quiet) toast("In " + l.source + " übernommen."); return; }
    l.gone = true; Link.show(); Lib.render();
    if (!quiet || !l.warned) { l.warned = true; toast((r && r.error) || "Die Mitschrift ist nicht mehr geöffnet.", 4500); }
  }
};
$("btnApplyBack").onclick = () => Link.apply();
if (Hub) {
  Hub.onEdit(job => Link.receive(job));
  Hub.onSourceClosed && Hub.onSourceClosed(jobIds => {
    for (const l of Link.map.values()) if (jobIds.includes(l.job)) l.gone = true;
    Link.show(); Lib.render();
  });
}
