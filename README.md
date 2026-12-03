# Diaplot

Diaplot ist die Grafik-App im HUB: Diagramme, Koordinatensysteme, Zeichnungen und beschriftete Bilder – gemacht für Mitschriften in [Skriva](https://github.com/GalaxySomer/Skriva).

## So ist Diaplot aufgebaut

- **Startseite**: oben die Arten (Diagramm, Koordinatensystem, Zeichnung, Bild beschriften, Funktionsgrafik), darunter „Meine Grafiken“. Vorlagen klappen auf Wunsch auf.
- **Bearbeiten**: in der Mitte die Grafik, rechts nur das Wichtigste. Seltener gebrauchte Einstellungen (Beschriftung, Farben, Linie und Deckkraft, Bereich, Zeichenfläche …) sind zugeklappt. Bei Zeichnungen schweben die Werkzeuge über der Fläche.
- **Kopfzeile**: ‹ zurück zur Startseite, Name, Rückgängig, ⋯ (Kopieren, PNG, SVG, Datei speichern und öffnen) und **⠿ In Mitschrift ziehen**.

## Was Diaplot kann

- **Diagramme**: Säulen, Balken, Linie, Kreis und Punkte aus einer Datentabelle (Werte aus Excel oder Skriva direkt einfügen), eigene Farben, Werte an den Säulen, Titel und Achsen.
- **Koordinatensysteme**: Funktionen wie `0,5x^2 - 2` oder `sin(x)`, Punkte, Nullstellen und Hoch-/Tiefpunkte, Verschieben und Zoomen mit der Maus.
- **Zeichnungen**: Stift, Linien, Pfeile, Rechtecke (auch abgerundet), Ellipsen, Dreiecke, Achsen, Text und Bilder. Auswählen mit Rahmen, Größe ändern an den Griffen, Füllfarbe, Strichart, Deckkraft, Ebenen, Ausrichten, Einrasten, Rückgängig.
- **Bilder beschriften**: Pfeile, Markierungen und Text auf ein Foto oder einen Screenshot.
- **Funktionsgrafik** (Feature): das Grafik-Werkzeug aus Skriva für Wirtschaft und Mathe.
- **Vorlagen** (Feature): Umfrage, Messreihe, Anteile, Parabel, Flussdiagramm, Mindmap, Zeitstrahl und mehr.
- Export als **PNG**, **SVG**, in die Zwischenablage oder als `.diaplot`-Datei.

## Zusammenspiel mit Skriva

- **Hineinziehen**: Oben auf **⠿ In Mitschrift ziehen** klicken und die Grafik in eine geöffnete Mitschrift ziehen. Sie landet als bearbeitbarer Block genau dort, wo du sie loslässt. Auch Einträge aus „Meine Grafiken“ lassen sich ziehen. In Word, PowerPoint oder auf den Desktop gezogen, wird daraus ein Bild.
- **In Diaplot bearbeiten**: In Skriva haben Diagramme, Koordinatensysteme, Grafiken, Zeichnungen und Bilder den Knopf **◆ Diaplot**. Diaplot öffnet sich (der HUB startet es bei Bedarf) und jede Änderung erscheint sofort in der Mitschrift (**Live**). Ohne Live schreibt **In Skriva übernehmen** (Strg+Enter) zurück.

Beides geht in der Desktop-Version über den HUB. Die Datenformate sind die der Skriva-Blöcke, deshalb sieht eine Grafik in beiden Apps gleich aus.

## Installieren

Über den [HUB](https://github.com/GalaxySomer/Mitschriften_HUB) (ab Version 2.3.0): Diaplot erscheint dort unter **Alle Apps** und lässt sich mit einem Klick installieren.

## Aufbau

Gleicher Aufbau wie Skriva, damit der HUB Diaplot installieren und aktualisieren kann:

```
app/
  index.template.html     Grundgerüst der Oberfläche
  features.json           Features mit Namen und Beschreibung (von Hand gepflegt)
  manifest.json           Version, Features und Dateien mit SHA-256 (von tools/build.js erzeugt)
  core/                   Grundprogramm: Darstellung, Editoren, Bibliothek, Verbindung zum HUB
  features/funktionsgrafik/   Grafik-Werkzeug (aus Skriva übernommen)
  features/vorlagen/      Vorlagen
tools/build.js            erzeugt app/manifest.json und dist/diaplot.html (Browser-Version in einer Datei)
```

`core/js/110-viz.js` und `features/funktionsgrafik/` sind Kopien aus Skriva (`features/diagramme`). Wird dort etwas am Aussehen der Diagramme geändert, hier mitziehen.

### Neue Version veröffentlichen

```
node tools/build.js            # Manifest aktualisieren: geänderte Features bekommen automatisch eine neue Version
git add -A && git commit && git push
```

Der HUB vergleicht die Prüfsummen und bietet das Update an.

### Abhängigkeiten (requires)

In `app/features.json` lässt sich festlegen, was die App-Version oder ein einzelnes Feature voraussetzt. Der HUB (ab 2.4.0) prüft das vor dem Installieren und Aktualisieren:

```json
"requires": { "hub": "2.4.0", "apps": { "skriva": "2.3.0" } }
```

Oben in der Datei gilt es für die ganze App, an einem Feature nur für dieses Feature. Ist der HUB zu alt, bietet er zuerst ein HUB-Update an; fehlt eine andere App oder ist sie zu alt, installiert oder aktualisiert er sie vorher. `node tools/build.js` prüft die Angaben und schreibt sie ins Manifest. Neue Features brauchen keine neue HUB-Version.
