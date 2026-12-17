# URL-Verifikation — Ergebnisse der Vorprüfung vom 2026-12-14

Vor dem Parser-Bau wurden die URL-Muster selbst verifiziert (Vorprüfung des
Briefs als Arbeitsgrundlage, nicht als gegeben). Ausgelagert aus der README,
dort steht jetzt nur der Link.

## Endpunkt-Klassen

Die beiden Klassen des Briefs bestätigen sich:

- **A (portrait.asp):**
  `datenbank/portrait.asp?TabelleID={id}&nr={region}&daten=jahr`
  funktioniert **nur mit `TabelleID`, `nr`, `daten`** — die auf den Seiten
  auftauchenden Zusatzparameter (`auswahl`, `Aevas2`, `ersterAufruf`,
  `AnzeigeAuswahl`, `fontgr`, `SZDT`) sind nicht erforderlich. Die Tabelle
  ist **transponiert**: Spalten = Zeiträume („Schuljahr 1994/1995“ …),
  Zeilen = Merkmale (gruppiert über rowspan-Zellen); Tausendertrennzeichen
  ist `&nbsp;` (NBSP), kein Punkt.
- **B (TabAnzeige.asp):** `datenbank/TabAnzeige.asp?tabelle={id}` funktioniert
  **ohne den in Kataloglinks auftauchenden `||`-Suffix**. Zeilen = Zeiträume,
  mehrzeiliger Kopf mit colspan/rowspan; eine abschließende „Einheiten“-Zeile
  (einheitlicher Text über allen Wertspalten) ist nicht Teil der
  Spaltenbeschriftung. `.` ist ein gesperrter Wert (z. B. zr000101, 1950,
  Einwohner je km²).
- **Abweichung C:** `Portrait-Zeitreihe.asp?tabelle={id}||` — landesweite
  Zeitreihen-Seiten, verlinkt aus „Kürzlich bereitgestellte Daten“ (und den
  Themen-Katalogen). Seit Delta 4b integriert (dritte Endpunkt-Klasse
  `portrait_zeitreihe`): gleiche Tabelle, anderes Rendering — pro Tabelle
  entscheidet die `register:anreichern`-Endpunkt-Probe empirisch, welcher
  Endpunkt ehrlicher konfektioniert (`ok` > `nicht_unterstuetzt`, mehr
  Zeilen; Gleichstand → TabAnzeige-Default). PTZ-Seiten tragen kein
  Zeitwahl-Formular (`zeitwahl.modus: "keine"`). Siehe
  `verifikation-portrait-zeitreihe.md`.

## Katalog und Navigation

- `datenbank/` leitet auf `default2.asp` („Sachliche Suche“). Die
  Themenbereiche-Hierarchie läuft über `tabauswahl.asp?auswahl=…&BEvas…`;
  die Navigations-Links liegen in `<NOSCRIPT>`-Blöcken (Fallback für Browser
  ohne JavaScript) — der Scan parst deshalb mit deaktiviertem Scripting.
- „Regionale Suche“: `oertlich.asp` → `oertlich1.asp?auswahl=krs&nr={key}`
  (Karte mit JS `VerlinkteSeite(nr)`, Kreise 2-stellig); die Tabellenliste
  der Regionseite wird per JavaScript gefüllt → statisch nicht scrapebar.
  Für den Prototyp kommen Regionen aus dem Register, nicht von dieser Seite.
- „Kürzlich bereitgestellte Daten“: `NeuInDatenbank.asp`.

## Tabellen-IDs

Groß-/Kleinschreibung uneinheitlich — „Kürzlich bereitgestellte Daten“
verlinkt Großbuchstaben-Präfixe (ZR, KR, KT, KM, KV, LD, MR, GM), Blätter
der sachlichen Suche Kleinbuchstaben (z. B. `gs…`). Der Server behandelt
IDs case-insensitiv und speichert sie unverändert.

## Zeichenkodierung

Deklariert `charset=iso-8859-1`; in den geprüften Seiten finden sich keine
Windows-1252-only-Bytes (0x80–0x9F), Umlaute meist als HTML-Entities.
Dekodiert wird mit Windows-1252 (sichere Obermenge) gemäß
Content-Type-Header.

## robots.txt

`User-agent: * / Allow: /` — generisches Crawling erlaubt; der Prototyp
hält zusätzlich max. 4 Requests/s ein
(`TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS`, Standard 250 ms).

## Layout-Befund Datentabellen

Container ist `<table class='table_db'>`; der Tabellentitel steht im `<h1>`
(TabAnzeige) bzw. `<strong>` in der ersten Tabellenzeile (portrait);
Fußnoten/Erläuterungen stehen in Elementen mit `class='mini'`
(`<br>`-getrennt) — daraus werden die `hinweise`. Spalten- und
Merkmalsspalten-Beschriftungen werden unverändert aus Kopf bzw. Label-Spalte
übernommen (Zeilenwechsel in Beschriftungen wird zu Leerzeichen normalisiert).

## Eignung `zr000101`

Bestätigt als landesweiter Starteintrag — Titel „Bevölkerung und Einwohner
je km² am 31.12.“, Bevölkerung 31.12.2023 = 2 114 870
(Größenordnung 2,1–2,2 Mio).
