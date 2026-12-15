# Verifikation: Portrait-Ansichten (regionales/thematisches Portrait)

Stand: 2026-12-15 · Basis: `register.json` (987 Einträge), delta-spec-2
(Punkte 3–5). **Status: Beobachtungen, keine Spec-Änderung, keine Umsetzung.**

## Methodik (zum Nachprüfen)

Alle Requests mit `User-Agent: tls-statistik-mcp-prototyp/0.1`, max. 1 Request/s.
URL-Form: `https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID={id}&nr={region}&daten=jahr`
(Percent-Kodierung der Parameterwerte). Geladene Seiten liegen unter
`C:\Users\nbe\AppData\Local\Temp\tls\portrait\`, der laufende Vollscan
schreibt `portraitscan.json` (Nachtrag, wenn fertig).

**Availability-Marker:** Eine Portrait-Ansicht existiert genau dann, wenn
die Seite eine `table_db` **mit Datenzeilen** liefert. Tabellen ohne
Portrait liefern eine reproduzierbare **Leerhülle** (exakt 15 558 Bytes,
`table_db` mit 0 Datenzeilen; gs-Tabellen: 15 332 Bytes). Das ist ein
binärer, maschinell prüfbarer Marker — kein Rätselraten über "leere Seite".

## Zentrale Befunde

### 1. URL-Parameter (bestätigt und präzisiert)

| Parameter | Befund |
|---|---|
| `TabelleID` | tabellen_id aus dem Register (groß/klein irrelevant) |
| `nr` | Regionsnummer, s. Regionen-Matrix unten |
| `daten` | `jahr` genügt. Ohne `daten` identisches Ergebnis (kr000401: byte-identisch 40 032); `daten=monat/quartal/zeit` ändern die **Tabelle nicht** (gleicher Inhalt, Byte-Unterschiede nur durch Grafik-/Chart-Teile). Korrektur zu delta-spec-2: `daten=jahr` ist praktisch konstant, keine weiteren Ansichten |

### 2. Welche Präfixe haben Portrait-Ansichten? (Stichproben, Vollscan folgt)

| Präfix | Portrait (nr=90) | Bemerkung |
|---|---|---|
| kr | ✅ kr000401 (9 Zeilen), kr001302 (6) | Kreis-Zeitreihe, wie erwartet |
| kt | ✅ kt000118 (4 Zeilen) | **thematisches Kreisportrait** (Kreis + Thema) |
| km | ✅ KM000322 (15 Zeilen, `ListeJahre` 2021–2026) | Kreis + Monatsdaten |
| kz | ✅ kz000121 (8 Zeilen, `ListeJahre`=`'0000'`!) | s. u. |
| kv | ✅ kv000101 (10 Zeilen) | Kreis + Vierteljahr |
| ld, ge, gg, zr, zt, mr, mt, vr, vt, nt, gt, lm, nm, gm, gs, lg, lz | ❌ Leerhülle (je 1–2 Stichproben) | Sach-/Land-Tabellen ohne Regionalsicht |

Der laufende Vollscan (987 Tabellen × 1 Request) liefert die vollständige
`hat_portrait`-Verteilung als Nachtrag.

### 3. Seiten-Marker der Arbeitsseiten (fürs Register!)

Jede funktionierende Portrait-Seite trägt ein GET-Formular (`formular1`)
mit Hidden-Inputs — maschinell extrahierbar:

| Marker | Inhalt (Beleg kr000401/nr=90) | Nutzen fürs Register |
|---|---|---|
| `ListeJahre` | `'1995,1996,…,2025'` (komma-separiert) | **verfügbare Zeitachse des Portraits** — der Server nennt selbst, welche Jahre die Regionalsicht hat |
| `nr` | `'90'` | gewählte Region |
| `tabelle` | `'kr000401||'` | Tabellen-ID mit `||`-Suffix (interne Konvention) |
| `mitWerte` | `'1'` | Werte vorhanden |
| `daten` | `'jahr'` | Ansichtsmodus |
| `datcsv`, `XLS` | leer (Formular-Buttons) | CSV/XLS-Export existiert als Funktion (nicht Teil des Prototyp-Ziels) |
| `AnzeigeJahr`, `AnzeigeAuswahl`, `auswahl`, `umsort`, `portraitArt`, `anzahlH`, `fontgr`, `Aevas2`/`evas2` | teils leer / `'x'` | beobachtet, Bedeutung teils unklar — **nicht implementieren**, nur dokumentieren |

Achtung: kz000121 hat `ListeJahre='0000'` — die Jahresliste kann leer/
pseudo sein (Tabelle zeigt trotzdem 8 Datenzeilen; die Zeitachse steckt dann
in den Zeilen, nicht im Parameter). Marker also nicht als einziges Kriterium
nutzen; `hat_portrait` an den **Datenzeilen** festmachen, `ListeJahre` nur
als Zusatzinformation.

### 4. Regionen-Matrix (per aktiven Abrufen, nicht aus Seitenlesbaren)

Wichtig: **Die Portrait-Seite nennt keine Liste gültiger Regionen** (keine
`nr=`-Links, kein Regions-Select im HTML). Die gültige Menge muss je Tabelle
geprüft oder approximiert werden. Verifiziert an kr000401 (alle 34 Nummern)
+ Gegenproben an kt000118, KM000322, kz000121, kr001302:

| Region | Befund |
|---|---|
| 51–56 (6 kreisfreie Städte) | ✅ immer mit Daten (alle 5 Proben-Tabellen) |
| 61–77 (17 Landkreise) | ✅ immer mit Daten |
| 90 (Land Thüringen) | ✅ immer mit Daten |
| 96 („kreisfreie Städte" Aggregat), 97 („Landkreise" Aggregat) | ⚠️ **tabellenabhängig**: kr000401, kr001302, kz000121 ✅ — kt000118, KM000322 ❌ (Leerhülle). Neue Erkenntnis gegenüber delta-spec-2 (dort nur 51–77/90 als funktionierend gelistet) |
| 57–60 | nicht vergeben → Leerhülle |
| 161–164 (Planungsregionen) | ❌ nie (bestätigt delta-spec-2) |

Gemeindeebene (fünfstellige Schlüssel) in portrait: nicht geprüft (offen).

### 5. Konsequenzen für das Register-Design (Vorschlag, nicht umgesetzt)

Pro Tabellen-Eintrag zusätzlich erfassen (Ziel: dem LLM alle Parameter je
Seite mitgeben):

```json
{
  "hat_portrait": true,
  "portrait_url_muster": "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr000401&nr={region}&daten=jahr",
  "portrait_regionen": ["51", "52", "…", "77", "90", "96", "97"],
  "portrait_jahre": [1995, 1996, "…", 2025]
}
```

- `hat_portrait` + `portrait_jahre` (= `ListeJahre`) mit **einem** Request
  je Tabelle beim `register:update` erfassbar (Scan läuft, Nachtrag folgt).
- `portrait_regionen`: 51–77 + 90 als sichere Basis bei allen
  Portrait-Tabellen; 96/97 je Tabelle mit **zwei** Zusatz-Requests prüfen
  (oder im Prototyp weglassen und nur die sichere Basis listen).
- Sachliche Ansicht (TabAnzeige) und Portrait sind **zwei Ansichten
  derselben Tabelle**: kr000401 hat beide (sachliche Zeitwahl `99` +
  Portrait-Zeitreihe). Das Register kann beides je Eintrag tragen —
  einheitlich, statt Sonderweg „endpunkt=portrait.asp" nur für kr001302.

## Belege (URLs zum Nachprüfen)

| Abruf | Beobachtung |
|---|---|
| `portrait.asp?TabelleID=kr000401&nr=90&daten=jahr` | 9 Datenzeilen, `ListeJahre=1995,…`, 40 032 Bytes |
| `portrait.asp?TabelleID=kr000401&nr=67` | 9 Datenzeilen (Gotha), 38 748 Bytes |
| `portrait.asp?TabelleID=kr000401&nr=51…77,90,96,97` | alle mit Daten (26/26); `nr=57…60,161…164` Leerhülle |
| `portrait.asp?TabelleID=kr000401&nr=90` ohne `daten` | byte-identisch zu `daten=jahr` |
| `portrait.asp?TabelleID=kr000401&nr=90&daten=monat/quartal/zeit` | gleiche Tabelle, nur Chart-/Byte-Unterschiede |
| `portrait.asp?TabelleID=kt000118&nr=90` | 4 Datenzeilen (thematisches Kreisportrait) |
| `portrait.asp?TabelleID=KM000322&nr=51/67/90` | je 15 Datenzeilen; `nr=96/97` Leerhülle |
| `portrait.asp?TabelleID=kz000121&nr=51/67/90/96/97` | je 8 Datenzeilen; `ListeJahre='0000'`; `nr=161` Leerhülle |
| `portrait.asp?TabelleID=kr001302&nr=90/96/97` | je 6 Datenzeilen |
| `portrait.asp?TabelleID=zr000101&nr=90` | Leerhülle 15 558 Bytes (0 Datenzeilen) |
| `portrait.asp?TabelleID=MR001931&nr=90` | Leerhülle 15 558 Bytes (bestätigt delta-spec-2 Punkt 4) |
| `portrait.asp?TabelleID=gs110110&nr=90` | Leerhülle 15 332 Bytes |
