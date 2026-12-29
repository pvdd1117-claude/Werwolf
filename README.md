# Mondheuler

Werwolf-Partyspiel für 5 bis 7 Personen an einem Handy. HTML, CSS, JavaScript, offline als PWA.

- Tests: `npm test`
- Lokal starten: `python3 -m http.server`, dann `http://localhost:8000` öffnen.
- `game.js` ist die Spiellogik, `app.js` die Oberfläche.
- Nach Änderungen an App-Dateien die Cache-Version in `sw.js` erhöhen.

## Regeln
- 5 Spieler: 1 Werwolf, sonst 2. Dazu 1 Seherin, 1 Heiler, der Rest Dorfbewohner.
- In der ersten Nacht stirbt niemand.
- Bei 2 Wölfen schlägt der erste vor, der zweite entscheidet. Die Reihenfolge wechselt jede Nacht.
- Der Heiler darf sich selbst schützen, aber niemanden zweimal hintereinander.
- Beim Tod wird die Rolle aufgedeckt.
- Geheime Abstimmung, Enthalten geht, bei Gleichstand fliegt niemand raus.
- Die Wölfe gewinnen, wenn sie so viele sind wie der Rest. Das Dorf gewinnt, wenn alle Wölfe tot sind.
