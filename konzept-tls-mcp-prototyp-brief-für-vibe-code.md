# Prototyp: MCP-Server "tls-statistik" (Register plus Live-Abruf)

## Auftrag

Baue einen Prototyp eines MCP-Servers, der einem LLM-Agenten (LibreChat, Anbindung per stdio-Transport) gezielten Zugriff auf die Datentabellen des Thüringer Landesamts für Statistik (TLS) gibt. Die TLS-Website ist die maßgebliche Datenquelle (die Regionaldatenbank GENESIS ist nicht aktuell und weicht definitionsbedingt leicht ab, daher bewusst außer Ansatz). Der Server arbeitet vollständig deterministisch: kein LLM-Aufruf, kein Embedding, kein Datenbankserver.

Zwei Funktionen: Tabellen über ein Register finden, ausgewählte Tabelle live abrufen.

## Die Quelle: zwei Endpunkt-Klassen (Vorschlag, selbst verifizieren)

Eine Vorprüfung am 14.12.2026 hat zwei Klassen von Seitentypen gezeigt. Die Muster sind Arbeitsgrundlage, aber vom Coding-Agenten selbst zu verifizieren (siehe Verifikationsauftrag unten).

**Klasse A: Gebietsansichten per `portrait.asp`**

- Muster: `https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID={tabelle_id}&nr={region}&daten=jahr`
- Eine Tabelle, ein Gebiet, Zeitreihe über Jahre. `nr` ist der Gebietsschlüssel: `67` = Landkreis Gotha, `90` = Thüringen (Landesebene derselben Tabelle, verifiziert), fünfstellig = Gemeindeschlüssel.
- Neben `daten=jahr` tauchen weitere Parameter auf (`auswahl`, `Aevas2`, `ersterAufruf`, `daten=monat`, `AnzeigeAuswahl`, `fontgr`, `SZDT`). Für den Prototyp nur `TabelleID`, `nr` und `daten` nutzen; ob die Seite ohne die übrigen Parameter auskommt, ausprobieren und im README festhalten.

**Klasse B: Landesweite Tabellen per `TabAnzeige.asp`**

- Muster: `https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle={tabelle_id}`
- Ohne Gebietsparameter. Beispiele aus der Vorprüfung: `nt010101` (Mikrozensus, Thüringen), `zr000101` (Bevölkerung und Einwohner je km² am 31.12., Thüringen), `kr000102` (Bevölkerung nach Geschlecht und Kreisen: alle Kreise in einer Tabelle).
- Die ID-Präfixe scheinen die regionale Ebene zu codieren (kr/KT/KM = Kreise, GG/ge = Gemeinden, zr/nt = Landesebene), Groß-/Kleinschreibung war in der Stichprobe uneinheitlich.

**Verifikationsauftrag:** Bevor der Parser finalisiert wird, die URL-Struktur selbst verifizieren: die Katalogseiten der Datenbank ("Sachliche Suche", "Regionale Suche") durchgehen, die dort vorgefundenen URL-Muster mit den beiden Klassen vergleichen, Abweichungen und Sonderfälle im README dokumentieren. Die Muster nicht als gegeben voraussetzen.

Gemeinsam gilt für beide Klassen:

- Statische HTML-Seiten, per GET abrufbar, kein JavaScript nötig. Die robots.txt erlaubt generisches Crawling.
- Zeichenkodierung der Seiten prüfen (Vermutung: Windows-1252 bzw. ISO-8859-1) und korrekt dekodieren, sonst kommen Umlaute und Beschriftungen als Müll heraus.

## Das Register: `register.json`

Maschinenlesbare Datei im Repo, ein Eintrag je Tabelle. Im Prototyp von Hand gepflegt, später von einem nächtlichen Updater. Felder:

```json
{
  "tabelle_id": "kr001302",
  "endpunkt": "portrait.asp",
  "titel": "Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten",
  "thema": "Bildung und Schule",
  "regionen": { "67": "Landkreis Gotha", "90": "Thüringen" },
  "tags": ["Schule", "Abschluss", "Bildung", "Absolventen"],
  "url_muster": "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr001302&nr={region}&daten=jahr",
  "zuletzt_geprueft": "2026-12-14",
  "status": "aktiv"
}
```

Landesweite Tabellen ohne Gebietswahl bekommen `regionen: null` und ein URL-Muster ohne `{region}`-Platzhalter:

```json
{
  "tabelle_id": "zr000101",
  "endpunkt": "TabAnzeige.asp",
  "titel": "Bevölkerung und Einwohner je km² am 31.12.",
  "thema": "Bevölkerung",
  "regionen": null,
  "tags": ["Bevölkerung", "Thüringen"],
  "url_muster": "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zr000101",
  "zuletzt_geprueft": "2026-12-14",
  "status": "aktiv"
}
```

Als Startinhalt beide Einträge setzen: `kr001302` (feste Werte für die Tests, siehe unten) und `zr000101` (landesweite Tabelle aus der Vorprüfung; beim Verifikationsschritt prüfen und notfalls durch eine besser passende landesweite Tabelle ersetzen).

## Tool 1: `tabellen_suchen`

- Parameter: `thema` (String, Freitext), optional `region` (Regionsschlüssel oder Regionsname aus dem Register).
- Verhalten: durchsucht `titel`, `thema` und `tags` des Registers, Groß-/Kleinschreibung ignorieren, Wortbestandteile reichen.
- Rückgabe: Liste der Treffer mit `tabelle_id`, `titel`, `verfuegbare_regionen`, `url_muster`, plus dem Hinweis, dass die Daten per `tabelle_abrufen` geholt werden.
- Leere Treffer sind ein klarer, sprechender Hinweis, keine Fehlermeldung.

## Tool 2: `tabelle_abrufen`

- Parameter: `tabelle_id` (String), optional `region` (String, Schlüssel aus dem Register): Pflicht, wenn der Register-Eintrag `regionen` führt; unzulässig, wenn `regionen` null ist. Optional `startjahr`/`endjahr` (ganzzahlig, filtert die Zeilen nach Zeitraum).
- Ablauf: URL aus dem Muster bauen, GET mit Timeout (10 s) und einem Retry, dann die Datentabelle parsen.
- Rückgabe (JSON):

```json
{
  "tabelle_id": "kr001302",
  "titel": "Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten",
  "region": "67",
  "region_name": "Landkreis Gotha",
  "zeilen": [
    { "zeitraum": "2023/24", "werte": { "Insgesamt": 1231, "ohne HSA": 126, "mit HSA": 192, "RSA": 565, "Abitur": 348 } }
  ],
  "hinweise": ["2024: Stichtag: 21. August 2024", "ab Schuljahr 2024/25: Änderung der Zählweise ..."],
  "quelle": "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr001302&nr=67&daten=jahr",
  "abrufdatum": "2026-12-11T12:00:00+01:00"
}
```

`quelle`, `abrufdatum` und `hinweise` sind Pflichtfelder jeder Antwort, damit der Agent die Herkunft und die fachlichen Einschränkungen zitieren kann. `region` und `region_name` entfallen bei landesweiten Tabellen.

## Parsing-Regeln (in Vorversuchen validiert)

- Nur die Datentabelle parsen: die Tabelle mit einer Zeitraumspalte. Die genaue Selektionsregel gegen die Fixture entwickeln und im Code dokumentieren. Bei landesweiten Tabellen (`TabAnzeige.asp`) kann das Layout anders sein: Selektionsregel dort separat gegen die zweite Fixture entwickeln.
- Spaltenbeschriftungen 1:1 aus dem Tabellenkopf übernehmen, nicht interpretieren oder umbenennen.
- Fußnoten und Erläuterungsblöcke der Seite extrahieren und als `hinweise` mitliefern (Stichtage, Zählweise-Änderungen, Zensus-Anpassungen). Sie sind Fachinhalt, gerade bei Definitionswechseln zwischen Jahren.
- Zahlen: Tausenderpunkte entfernen; Werte sind ganzzahlig, bei Dezimalen Komma in Punkt überführen.
- `"-"` und `"."` bedeuten gesperrter Wert: als `null` liefern, gekennzeichnet.
- Zeiträume normalisieren, Schuljahre wie `1994/95` als String behalten.

## Caching und Nutzerkontext

- Regel der Zielinfrastruktur: Zwischenspeicher müssen strikt nutzerbezogen (user-scoped) sein, da Ergebnisse pro Nutzerkontext unterschiedlich sein können. Der Prototyp cachet mit TTL (Standard 24 h, konfigurierbar), Schlüssel aus URL plus Region.
- Wenn der MCP-Client eine Nutzerkennung übermittelt, geht sie in den Cache-Schlüssel ein. Wenn nicht: globaler Cache zulassen, im Code aber deutlich kommentieren, dass das in Produktion auf user-scoped umgestellt werden MUSS.

## Höflichkeit und Robustheit

- Höchstens ein Request pro Sekunde gegen den Host.
- Sprechender User-Agent, z. B. `tls-statistik-mcp-prototyp/0.1`.
- Fehler als verständliche MCP-Fehler: unbekannte `tabelle_id`, unbekannte `region`, HTTP-Fehler, "Seitenstruktur geändert, Register prüfen" (wenn die Tabelle nicht gefunden wird, obwohl die Seite geladen ist).

## Abnahmekriterien (Tests)

1. Fixture-Test: einmalig die Live-Seite `portrait.asp?TabelleID=kr001302&nr=67&daten=jahr` als `tests/fixtures/kr001302_gotha.html` speichern. Der Parser-Test läuft offline gegen diese Datei.
2. Erwartete Werte (Schuljahr: Insgesamt; ohne Hauptschulabschluss; mit Hauptschulabschluss; Realschulabschluss; Abitur):
  - `2023/24`: 1231; 126; 192; 565; 348
  - `2024/25`: 1287; 116; 235; 573; 363
  - `2010/11`: 877 (Insgesamt), `1997/98`: 2135 (Insgesamt)  
   Die konkreten Spaltenbeschriftungen aus dem Kopf der Fixture übernehmen und im Test auf die Werte mappen.
3. Summenprobe: je Schuljahr müssen die Abschlussarten die Gesamtzahl ergeben (Beispiel: 126 + 192 + 565 + 348 = 1231). Als Test assertion umsetzen.
4. `tabellen_suchen("Schule")` findet `kr001302`; `tabellen_suchen("Bevölkerung")` findet `zr000101`.
5. Live-Smoke-Test: `tabelle_abrufen("kr001302", "67")` liefert dieselben Werte wie der Fixture-Test.
6. Zweite Fixture für die landesweite Tabelle: `TabAnzeige.asp?tabelle=zr000101` als `tests/fixtures/zr000101_thueringen.html` speichern und den Parser dagegen testen (ohne Gebietsparameter, anderer Seitenaufbau). Mindestens prüfen: Titel, Zeiträume, mindestens ein Werte-Plausibilitätstest (Bevölkerung Thüringen am 31.12.2023 in der Größenordnung 2,1 bis 2,2 Millionen).
7. Das Ergebnis der URL-Verifikation (welche Muster real existieren, welche Abweichungen) steht im README.

## Technologie und Struktur

- Empfehlung: Python mit dem offiziellen MCP Python SDK (oder FastMCP), stdio-Transport. Alternativ TypeScript mit `@modelcontextprotocol/sdk`.
- Vorschlag für die Repo-Struktur:

```text
tls-statistik-mcp/
  server.py          # MCP-Server mit beiden Tools
  register.json      # Tabellenregister
  parser.py          # HTML-Parsing, eigene Einheit
  cache.py           # TTL-Cache, user-scoped vorbereitet
  tests/
    test_parser.py
    test_tools.py
    fixtures/
      kr001302_gotha.html
      zr000101_thueringen.html
  README.md          # Konfiguration, Start für LibreChat (stdio), Beispielaufrufe
```

## Spätere Ausbaustufen (nicht bauen, nur benennen)

- Nächtlicher Register-Updater: diff gegen die Katalogseiten und "Kürzlich bereitgestellte Daten" des TLS, Änderungen als Commit.
- PDF-Berichte in eine Wissensakte/Ablage einspeisen (separater Pfad, kein Vektorisieren von Zahlen).
- Optional: GENESIS-Regionaldatenbank als Zweitquelle (REST, Token im Header `username`, Regionfilter `regionalkey`, Endpunkt `POST /genesisws/rest/2020/...`).