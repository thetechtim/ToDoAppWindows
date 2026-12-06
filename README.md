# Klar

Klar ist eine kleine Aufgaben-App für Windows mit drei frei wählbaren Wichtigkeitsgruppen. Sie speichert Aufgaben lokal im Browser, kann offline laufen und lässt sich als eigenes App-Fenster installieren.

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
- Lokale Speicherung und Offline-Start nach dem ersten Laden

## Daten und nächste Plattformen

Die Oberfläche speichert Aufgaben über einen kleinen `todoRepository`-Vertrag in `app.js`; so kann der lokale Speicher später durch IndexedDB oder einen synchronisierten Dienst ersetzt werden. Die Daten bleiben im Browserprofil dieses Geräts. Eine geräteübergreifende Synchronisierung ist in dieser ersten Version noch nicht eingerichtet.
