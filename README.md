# Klar

Klar ist eine kleine Aufgaben-App für Windows mit drei Wichtigkeitsgruppen. Sie speichert Aufgaben als einfache JSON-Datei und lässt sich als eigenes App-Fenster installieren.

## Starten

Voraussetzung ist Node.js 20 oder neuer. Im Projektordner:

```powershell
npm start
```

Öffne danach [http://localhost:4173](http://localhost:4173) in Microsoft Edge. Über **… → Apps → Diese Website als App installieren** kannst du Klar wie ein normales Windows-Programm an Start oder Taskleiste anheften.

## Funktionen

- Aufgaben notieren, bearbeiten, löschen und abhaken
- Aufgaben in „Jetzt wichtig“, „Als Nächstes“ und „Irgendwann“ gruppieren
- Gruppen in der Übersicht bündeln oder gezielt nach Gruppe filtern
- Aufgaben suchen und erledigte Aufgaben ansehen
- Aufgaben direkt in `data/todos.json` speichern
- Die JSON-Datei kann einfach kopiert oder gesichert werden

## Daten und nächste Plattformen

Der Node-Server liest und schreibt `data/todos.json`; die App verwendet keinen Browser-Speicher. Die Oberfläche greift über einen kleinen `todoRepository`-Vertrag in `app.js` auf die Datei zu, damit später eine plattformübergreifende Dateiablage oder Synchronisierung ergänzt werden kann. Die Daten bleiben auf diesem Gerät. Eine geräteübergreifende Synchronisierung ist in dieser Version noch nicht eingerichtet. Der Server muss laufen, solange du Klar verwendest.
