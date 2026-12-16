# tls-statistik — MCP-Server-Prototyp (TLS-Datenbank)

MCP-Server (stdio), der einem LLM-Agenten (z. B. LibreChat) gezielten Zugriff
auf die Datentabellen des Thüringer Landesamts für Statistik
(<https://statistik.thueringen.de>) gibt. Zwei Werkzeuge:

- **`tabellen_suchen`** — Tabellen über das Register finden (Titel, Thema,
  Tags; Groß-/Kleinschreibung egal, Wortbestandteile reichen; optionale
  Region filtert).
- **`tabelle_abrufen`** — ausgewählte Tabelle live abrufen. Der Parser
  klassifiziert deterministisch (`typ`: zeitreihe, querschnitt, blocktabelle,
  matrix, unbekannt — nie ratend); zeitreihe/querschnitt/blocktabelle werden
  konfektioniert (`zeilen` mit generischen `dimensionen`), matrix/unbekannt
  ehrlich mit `status: "nicht_unterstuetzt"` und bereinigtem Markdown-Extrakt.
  Jede Antwort enthält `typ`, `status`, `quelle`, `abrufdatum` und `hinweise`
  (Stichtage, Zählweise-Änderungen, Zensus-Anpassungen). Details und Beispiele:
  [`TOOLS.md`](TOOLS.md).

Dazu ein CLI-Befehl:

- **`npm run register:update`** — Register-Aktualisierung: Katalogseiten
  scannen, Register abgleichen, Änderungen automatisch committen (siehe unten).

Der Server arbeitet vollständig deterministisch: kein LLM-Aufruf, kein
Embedding, kein Datenbankserver. Verhaltensspezifikation:
[`specs/tls-statistik.allium`](specs/tls-statistik.allium) (Allium v3),
Funktionsdokumentation der Tools und Befehle: [`TOOLS.md`](TOOLS.md)
(Pflicht: bei Änderungen mitpflegen, siehe `AGENTS.md`), Arbeitsprogramm:
[`PLAN.md`](PLAN.md).

## Setup

```bash
npm install
npm run build        # TypeScript kompilieren
npm test             # Offline-Tests (Fixtures, kein Host-Kontakt)
npm run test:live    # Live-Smoke gegen statistik.thueringen.de (bewusst separat)
npm run dev          # Server via tsx starten (stdio)
```

## Konfiguration

| Wert | Standard | Env-Variable |
|---|---|---|
| Request-Timeout | 10 s | — |
| Wiederholungen | genau 1 | — |
| Rate-Limit | max. 4 Requests/s (Env `TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS`) | — |
| Cache-TTL | 24 h | `TLS_STATISTIK_CACHE_TTL_MS` |
| Register-Pfad | `register.json` | `TLS_STATISTIK_REGISTER` |
| Nutzerkontext (Cache-Schlüssel) | — | `TLS_STATISTIK_USER_CONTEXT` |
| User-Agent | `tls-statistik-mcp-prototyp/0.1` | — |

**Nutzerkontext / Cache:** Die Zielinfrastruktur verlangt strikt
nutzerbezogene Zwischenspeicher. Der Prototyp nimmt eine vom MCP-Client
übermittelte Nutzerkennung (hier: Env `TLS_STATISTIK_USER_CONTEXT`) in den
Cache-Schlüssel auf; **ohne** Kennung cachet er global — das muss vor
Produktivbetrieb auf user-scoped umgestellt werden (kommentiert in
`src/cache.ts`).

## Start für LibreChat (stdio)

In der LibreChat-Konfiguration (`mcpServers`):

```yaml
mcpServers:
  tls-statistik:
    command: node
    args: ["C:/Code/mcp-tls/dist/server.js"]
    # optional Nutzerkennung für den Cache:
    # env: { TLS_STATISTIK_USER_CONTEXT: "<kennung>" }
```

Alternativ ohne Build: `command: npx`, `args: ["tsx", "C:/Code/mcp-tls/src/server.ts"]`.

## Beispielaufrufe (Agenten-Sicht)

```
tabellen_suchen { thema: "Schule Absolventen" }   // mehrere Begriffe: leerzeichengetrennt, ODER-verknüpft, gerankt
→ treffer: [{ tabelle_id: "kr001302", titel: "…", verfuegbare_regionen: { "67": "Gotha", "90": "Thüringen" },
                hat_regional: true, zeitmodus: "jahr", url_muster: "…" }],
  hinweis: "Die Daten können mit tabelle_abrufen abgerufen werden …"

tabelle_abrufen { tabelle_id: "kr001302", region: "67", startjahr: 2023 }          // Regionalansicht (portrait.asp)
→ { tabelle_id, titel, typ: "zeitreihe", status: "ok", region: "67", region_name: "Gotha",
    zeilen: [{ dimensionen: { zeitraum: "2023/24" }, werte: { "insgesamt": 1231, … }, gesperrt: [] }, …],
    hinweise: ["2024: Stichtag: 21. August 2024", "1) ab Schuljahr 2024/25: Änderung der Zählweise …", …],
    quelle: "https://…/portrait.asp?TabelleID=kr001302&nr=67&daten=jahr",
    abrufdatum: "2026-12-14T…" }

tabelle_abrufen { tabelle_id: "kr001302", jahr: 2023 }                            // sachliche Ansicht mit Zeitwahl
→ { tabelle_id, titel, typ: "querschnitt", status: "ok",
    zeitraum: "Schuljahr 2022/2023",            // Anzeige-Label der gewählten Zeit, 1:1 aus der Seite
    zeilen: [{ dimensionen: { region: "Gotha" }, werte: { "…insgesamt": 1261, … }, gesperrt: [] }, …],
    quelle: "https://…/TabAnzeige.asp?tabelle=kr001302&zeit=2023%7C%7Cse", … }

tabelle_abrufen { tabelle_id: "KM000322", region: "67", jahr: 2023 }               // Regionalansicht mit Jahreswahl (Delta 3)
→ { tabelle_id, titel, typ: "zeitreihe", status: "ok", region: "67", region_name: "Gotha",
    zeilen: [ // 12 Monatszeilen Jan–Dez 2023; Spalten mit Einheit: „insgesamt Personen“ vs. „Männer %“
      { dimensionen: { zeitraum: "Jan 2023" }, werte: { "insgesamt Personen": 3999, "Männer Personen": 2207, "Männer %": 5.7, … }, gesperrt: [] }, … ],
    quelle: "https://…/portrait.asp?TabelleID=KM000322&nr=67&daten=jahr&AnzeigeJahr=2023", … }

tabelle_abrufen { tabelle_id: "kr000311", jahr: 2024, nur_regionen: ["67", "63"] }  // nur_regionen: Payload-Filter (Delta 3)
→ zeilen nur Gotha + Wartburgkreis (gemessen: 30,4 KiB → 3,5 KiB, −89 %)
```

Antwortaufbau: `typ`/`status` sind Pflichtfelder (`zeitreihe`, `querschnitt`,
`blocktabelle` mit `status: "ok"`; `matrix`/`unbekannt` ehrlich mit
`status: "nicht_unterstuetzt"` + `extrakt` statt `zeilen`). `werte` bildet
Spaltenbeschriftung → Zahl (gesperrte Werte
„-"/"." als `null`); `gesperrt` listet die betroffenen Spalten je Zeile; `dimensionen` trägt je Typ `zeitraum`
(Jahr, Schuljahr, Vierteljahr, Monat), `region` und/oder `block`.
`region` wählt die **Regionalansicht** (`portrait.asp`, nur bei Tabellen mit
`hat_regional: true`); ohne `region` wird die **sachliche Ansicht**
(`TabAnzeige.asp`) abgerufen — dort wählt optional `jahr` (plus `monat` bzw.
`vierteljahr` je `zeitmodus`) die Zeit; die Antwort nennt das gewählte Label
in `zeitraum`. Eine explizit gewählte Zeit, die die Seite nicht bedient, ist
ein sprechender Fehler — nie ein stiller Rückfall auf den Default. Fehler sind
sprechende MCP-Fehler: unbekannte `tabelle_id`, Region ohne Regionalansicht,
unbekannte Region, ungültige Zeitwahl (mit verfügbaren Werten), HTTP-Fehler,
„Seitenstruktur geändert — Register prüfen".

## Register und Aktualisierungsbefehle

`register.json` enthält einen Eintrag je Tabelle (`tabelle_id`, `endpunkt`,
`titel`, `thema`, `regionen`, `tags`, `url_muster`, `zuletzt_geprueft`,
`status`, `zeitwahl`, `hat_portrait`, `portrait_jahre`). `zeitwahl`
(`{ modus, default, codes }`) ist je Tabelle aus der Optionsliste der Seite
gescannt — Tabellen-Präfixe (zr/kr/mr/…) sind **keine** verlässliche Regel.
`hat_portrait` sagt, ob `region` (Regionalansicht) möglich ist.

**Regionalansicht mit Jahreswahl:** bei `regional_jahrwahl: true` (22/337
Tabellen, empirisch gescannt — km/kv) wählt `region` + `jahr` die
Zeitreihe genau des Jahres (`AnzeigeJahr`, gegen `portrait_jahre`
validiert); ohne `jahr` liefert die Seite ihr rollierendes Standard-Fenster.
`nur_regionen` begrenzt sachliche Querschnitte auf die genannten Regionen.

**Regionen-Nummerierung der TLS (per Wertabgleich gesichert, nicht AGS):**
51–56 = kreisfreie Städte (Erfurt, Gera, Jena, Suhl, Weimar, Eisenach),
61–77 = Landkreise (61 Eichsfeld … 77 Altenburger Land; 63 = Wartburgkreis,
67 = Gotha), 90 = Thüringen; 96/97 (Aggregate) tabellenabhängig,
57–60 nicht vergeben.

`npm run register:anreichern` (Delta 2): Live-Scan aller Tabellen nach
Zeitwahl (Optionsliste + selected) und Portrait-Verfügbarkeit (Datenzeilen,
`ListeJahre`); ergänzt fehlende Regionen-Maps mit der empirischen Kreis-Map.
Auto-Commit bei Änderung. Details: TOOLS.md.

`npm run register:update` (Regel `RefreshRegister` in der Spec):

1. Scannt die Katalogseiten über die gleiche höfliche HTTP-Schicht
   (max. 4 Requests/s, User-Agent, Timeout/Retry): „Sachliche Suche“
   (Themenbereiche-Hierarchie über `tabauswahl.asp`, Blätter listen die
   Tabellen) und „Kürzlich bereitgestellte Daten“ (`NeuInDatenbank.asp`).
2. Gleicht ab: bestehende Einträge werden geprüft (Titel/Thema/Tags/
   `zuletzt_geprueft` aktualisieren — nur, wo der Scan einen Wert kennt);
   der handgepflegte Endpunkt und das URL-Muster (z. B. gebietsabhängige
   portrait-URLs) bleiben erhalten. Neue Tabellen werden ergänzt (Endpunkt
   `TabAnzeige.asp`). Nicht gefundene Einträge werden als „verschwunden“
   berichtet und NICHT verändert oder gelöscht — Entfernen bleibt manuell.
3. Schreibt `register.json` atomar und committet bei Änderungen automatisch
   mit sprechender Message; ohne Änderung gibt es keinen Commit. Ein
   gescheiterter Scan lässt das Register unangetastet.

Grenzen des Scans (bewusst, siehe „URL-Verifikation“): Die „Regionale Suche“
füllt ihre Tabellenlisten per JavaScript — statisch nicht scrapebar. Über
`Portrait-Zeitreihe.asp` verlinkte Tabellen werden seit Delta 4b aufgenommen
(`url_muster` = konstruierte TabAnzeige-URL als Default, PTZ-URL in
`url_muster_alternativ`; die Endpunkt-Probe von `register:anreichern` wählt
je Tabelle den ehrlicher konfektionierenden Endpunkt). Regionen und Tags
automatisch gefundener Einträge sind aus dem Katalog nicht extrahierbar und
bleiben leer (handgepflegtes Register).

## URL-Verifikation (Ergebnis der Vorprüfung vom 2026-12-14)

Vor dem Parser-Bau wurden die URL-Muster selbst verifiziert (Vorprüfung des
Briefs als Arbeitsgrundlage, nicht als gegeben). Ergebnisse:

**Endpunkt-Klassen** — die beiden Klassen des Briefs bestätigen sich:

- **A (portrait.asp):** `datenbank/portrait.asp?TabelleID={id}&nr={region}&daten=jahr`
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

**Katalog und Navigation:**

- `datenbank/` leitet auf `default2.asp` („Sachliche Suche“). Die
  Themenbereiche-Hierarchie läuft über `tabauswahl.asp?auswahl=…&BEvas…`;
  die Navigations-Links liegen in `<NOSCRIPT>`-Blöcken (Fallback für Browser
  ohne JavaScript) — der Scan parst deshalb mit deaktiviertem Scripting.
- „Regionale Suche“: `oertlich.asp` → `oertlich1.asp?auswahl=krs&nr={key}`
  (Karte mit JS `VerlinkteSeite(nr)`, Kreise 2-stellig); die Tabellenliste
  der Regionseite wird per JavaScript gefüllt → statisch nicht scrapebar.
  Für den Prototyp kommen Regionen aus dem Register, nicht von dieser Seite.
- „Kürzlich bereitgestellte Daten“: `NeuInDatenbank.asp`.

**Tabellen-IDs:** Groß-/Kleinschreibung uneinheitlich — „Kürzlich
bereitgestellte Daten“ verlinkt Großbuchstaben-Präfixe (ZR, KR, KT, KM, KV,
LD, MR, GM), Blätter der sachlichen Suche Kleinbuchstaben (z. B. `gs…`).
Der Server behandelt IDs case-insensitiv und speichert sie unverändert.

**Zeichenkodierung:** deklariert `charset=iso-8859-1`; in den geprüften Seiten
finden sich keine Windows-1252-only-Bytes (0x80–0x9F), Umlaute meist als
HTML-Entities. Dekodiert wird mit Windows-1252 (sichere Obermenge) gemäß
Content-Type-Header.

**robots.txt:** `User-agent: * / Allow: /` — generisches Crawling erlaubt;
der Prototyp hält zusätzlich max. 4 Requests/s ein
(Env `TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS`, Standard 250 ms).

**Layout-Befund Datentabellen:** Container ist `<table class='table_db'>`;
der Tabellentitel steht im `<h1>` (TabAnzeige) bzw. `<strong>` in der ersten
Tabellenzeile (portrait); Fußnoten/Erläuterungen stehen in Elementen mit
`class='mini'` (`<br>`-getrennt) — daraus werden die `hinweise`. Spalten- und
Merkmalsspalten-Beschriftungen werden unverändert aus Kopf bzw. Label-Spalte
übernommen (Zeilenwechsel in Beschriftungen wird zu Leerzeichen normalisiert).

**Eignung `zr000101`:** bestätigt als landesweiter Starteintrag — Titel
„Bevölkerung und Einwohner je km² am 31.12.“, Bevölkerung 31.12.2023 =
2 114 870 (Größenordnung 2,1–2,2 Mio).

## Tests

- `tests/parser.test.ts` — offline gegen `tests/fixtures/*.html`:
  erwartete Werte kr001302 (2023/24: 1231/126/192/565/348; 2024/25:
  1287/116/235/573/363; 2010/11: 877; 1997/98: 2135), Summenprobe, zr000101
  (Zeiträume, Kopfbeschriftungen, Plausibilität, gesperrter Wert).
- `tests/tools.test.ts` — Suche (AK 4), Jahresfilter, Cache (Nutzerkontext),
  alle Fehlerpfade.
- `tests/register-update.test.ts` — Katalog-Scan und Register-Diff offline
  gegen gespeicherte Katalogseiten (`tests/fixtures/catalogue/`).
- `tests/live/smoke.test.ts` — Live-Smoke (AK 5), nur via
  `npm run test:live`.

## Struktur

```text
src/
  server.ts           # MCP-Server (stdio), beide Werkzeuge
  tools.ts            # Werkzeug-Logik (Suche, Abruf, Fehler, Jahresfilter)
  register.ts         # Register laden/durchsuchen
  register-update.ts  # CLI register:update (Scan, Diff, Auto-Commit)
  http.ts             # GET mit Timeout/Retry/Rate-Limit/Encoding
  parser.ts           # HTML-Parsing, Selektionsregeln pro Endpunktklasse
  cache.ts            # TTL-Cache, user-scoped vorbereitet
register.json         # Tabellenregister (handgepflegt + Update-Befehl)
specs/tls-statistik.allium
PLAN.md
```

## Spätere Ausbaustufen (nicht gebaut)

Nächtlicher Register-Updater (Cron statt Befehl), PDF-Berichte in eine
Wissensakte, GENESIS-Regionaldatenbank als Zweitquelle (REST, Token im
Header `username`, Regionfilter `regionalkey`).
