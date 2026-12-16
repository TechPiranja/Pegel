# Pegel (Arbeitstitel) – MVP als Web-App

Ruhige, reizarme Alltagshilfe für Reize und Energie. Diese Version läuft im Handy-Browser und lässt sich auf den Home-Bildschirm legen (PWA). Gestaltung und Abläufe folgen Prototyp v0.5.

## Starten

```bash
npm install
npm run dev        # http://localhost:5173, im gleichen WLAN auch am Handy über die angezeigte Netzwerk-Adresse
npm run build      # fertige Dateien in dist/
npm run preview    # gebaute Version ansehen
```

Jeder Push auf `main` baut die App und stellt sie über GitHub Pages bereit (`.github/workflows/pages.yml`).

## Warum dieser Tech-Stack

- **Vite + TypeScript, ohne Framework.** Der Prototyp ist schon HTML/JS, die Ansichten wurden fast 1:1 übernommen. Ergebnis: ca. 20 KB JavaScript (gzip), startet sofort, auch auf älteren Handys.
- **Später native App mit Capacitor.** Capacitor packt genau diesen Code in eine iOS- und Android-App. Für echte Erinnerungen kommt dann `@capacitor/local-notifications` dazu, für die Datenbank optional `@capacitor-community/sqlite`. Die Logik bleibt gleich.
- **Warum nicht Flutter Web?** Flutter Web zeichnet alles auf eine Canvas, lädt mehrere MB und fühlt sich im Handy-Browser träge an. Außerdem müsste der Prototyp komplett neu geschrieben werden. Wenn ihr später doch Flutter wollt, bleiben Inhalte (`src/content.ts`), Datenmodell (`src/db.ts`) und Auswertungen (`src/stats.ts`) als klare Vorlage.

## Sicherheit und Datenschutz

- Alle Daten liegen nur in IndexedDB auf dem Gerät. Kein Backend, kein Konto, keine Analyse, keine Cookies.
- Content-Security-Policy erlaubt nur eigene Dateien (`default-src 'self'`), die Schrift ist lokal eingebunden (kein Google Fonts).
- Alle Texte von Nutzerinnen werden beim Anzeigen maskiert (`esc()`), Sicherungsdateien werden vor dem Laden streng geprüft.
- CSV-Export entschärft Zellen, die mit `= + - @` beginnen (Formel-Injektion in Excel).
- Nach dem Onboarding fragt die App `navigator.storage.persist()` an, damit der Browser die Daten nicht von selbst löscht.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/main.ts` | Zustand, alle Ansichten, Eingaben |
| `src/ui.ts` | Bausteine aus dem Prototyp (Knöpfe, Auswahl, Info, Smileys) |
| `src/content.ts` | Alle Texte: Kategorien, Hilfen, Ideen |
| `src/db.ts` | Datenbank, Sicherung, Laden, Löschen |
| `src/stats.ts` | Statistik und Rückblicke |
| `src/export.ts` | JSON-Sicherung und CSV-Export |

## Annahmen und Grenzen dieser Version

- **Erinnerungen:** Im Browser ohne Push-Server nicht zuverlässig möglich. Die Einstellung wird gespeichert, wirkt aber erst in der App-Version.
- **iOS:** Daten bleiben nur verlässlich, wenn Pegel zum Home-Bildschirm hinzugefügt wird. Browser und Home-Bildschirm-App haben getrennte Daten.
- **Hilfen-Namen in der Statistik** („Später planen“, „Pause, kleiner Schritt“, „Weniger Reize“, „Pause und Ruhe“) sind von mir benannt.
- **„Reize“** zählt Check-ins mit mindestens einem Auslöser aus der Kategorie Reize.
- **„Hat geholfen“** in Prozent: Ja = 1, Ein bisschen = 0,5, Nein = 0.
- **Wochenrückblick** zeigt die letzten 7 Tage, nicht die Kalenderwoche.
- **Energie auf der Startseite** wird erst nach „Energie speichern“ gespeichert, damit ein versehentliches Tippen nichts einträgt.
- **Sicherungsdatei** ist nicht verschlüsselt.
- **Impulse** (flüchten wollen, zum Handy greifen) werden getrennt von Check-ins gespeichert und beeinflussen die Energie-Statistik nicht. Die Hilfe danach ist an „Urge Surfing“ angelehnt, die Alternativen richten sich nach „Was war davor?“.
- **Dunkelmodus** gibt es nur in der Ruhe-Ansicht, wie im Prototyp.

Icons: Lucide (ISC). Schrift: Atkinson Hyperlegible Next (SIL OFL). Keine medizinische Anwendung.
