# TOOLS.md — Funktionsdokumentation tls-statistik

Diese Datei dokumentiert alle benutzer- bzw. agentensichtbaren Funktionen des
MCP-Servers und des CLI. **Pflicht:** Bei jeder Verhaltensänderung an einem
Tool muss diese Datei mitgeändert und mit dem Code zusammen committet werden
(siehe `AGENTS.md`). Verhaltensquelle ist die Spec `specs/tls-statistik.allium`;
weicht TOOLS.md davon ab, gilt die Spec.

Übersicht:

| Funktion | Typ | Zweck |
|---|---|---|
| `tabellen_suchen` | MCP-Tool | Tabellen im Register finden |
| `tabelle_abrufen` | MCP-Tool | ausgewählte Tabelle live abrufen |
| `npm run register:update` | CLI-Befehl | Register aus den Katalogseiten aktualisieren |

---

## `tabellen_suchen` (MCP-Tool)

### Beschreibung

Durchsucht das Tabellenregister des Thüringer Landesamts für Statistik (TLS)
nach thematischen Begriffen und liefert passende Tabellen mit ihren IDs,
Titeln, verfügbaren Regionen und URL-Mustern. Basis ist `register.json`
(auf dem Stand des letzten `register:update`-Laufs bzw. der Handpflege).

### Input

| Parameter | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `thema` | String | ja | Suchbegriffe, **leerzeichengetrennt** bei mehreren (ODER-verknüpft, gerankt, max. 100 Treffer) |
| `region` | String | nein | Regionsschlüssel (z. B. `67` = Landkreis Gotha, `90` = Thüringen) oder Regionsname aus dem Register |

### Output (JSON, als Text-Content)

```json
{
  "treffer": [
    {
      "tabelle_id": "kr001302",
      "titel": "…",
      "verfuegbare_regionen": { "67": "Landkreis Gotha", "90": "Thüringen" },
      "url_muster": "https://…"
    }
  ],
  "hinweis": "…"
}
```

- `treffer`: Liste der Treffer; `verfuegbare_regionen` ist `null` bei
  landesweiten Tabellen.
- `hinweis`: Handlungsanweisung für den Agenten — bei Treffern der Hinweis,
  die Daten per `tabelle_abrufen` zu holen (plus Begrenzungshinweis, falls
  das Ergebnis gekappt wurde); bei leeren Treffern ein klarer, sprechender
  Hinweis mit Suchvorschlägen (max. 8 Beispiel-Themen).

### Besonderheiten

- **Mehrfach-Suche (ODER):** `thema` darf mehrere Begriffe enthalten,
  leerzeichengetrennt. Die Begriffe sind **ODER-verknüpft** — der Suchraum
  wird erweitert, die semantische Auswahl relevanter Treffer übernimmt der
  Agent. Ein Begriff matcht in Titel **oder** Thema **oder** Tags
  (Wortbestandteile reichen, Groß-/Kleinschreibung egal). Beispiel:
  `"Schule Absolventen"` liefert Tabellen zu Schulen, zu Absolventen oder
  beiden.
- **Ranking:** Treffer sind nach Anzahl übereinstimmender Begriffe sortiert
  (beste/begriffsreichste zuerst); Gleichstand hält die Registerreihenfolge.
- **Cap:** maximal 100 Treffer pro Suche (`TLS_STATISTIK_MAX_SEARCH_HITS`);
  bei Begrenzung nennt der `hinweis` die Gesamtzahl und bittet, die Suche zu
  präzisieren.
- Leerer/whitespace-only Suchbegriff: keine Treffer, Hinweis statt Fehler.
- Mit `region` werden nur Treffer zugelassen, die diese Region führen
  (Schlüssel **oder** Name); landesweite Tabellen werden dann ausgeschlossen.
- Leere Treffer sind **kein Fehler** — bewusst Hinweis statt MCP-Fehler
  (`@guarantee EmptySearchIsHintNotError`), damit der Agent weitersucht.
- Vollständig deterministisch, kein LLM-Aufruf, kein Host-Kontakt.

---

## `tabelle_abrufen` (MCP-Tool)

### Beschreibung

Ruft eine Datentabelle des TLS live von statistik.thueringen.de ab. Der Parser
klassifiziert die Seite deterministisch (`classify()`, nie ratend): **zeitreihe**,
**querschnitt**, **blocktabelle** werden konfektioniert geliefert; **matrix** und
**unbekannt** werden ehrlich mit `status: "nicht_unterstuetzt"` und einem
bereinigten Markdown-Extrakt geliefert — kein stiller Informationsverlust.
Jede Antwort zitiert ihre Herkunft (`quelle`, `abrufdatum`) und die fachlichen
Einschränkungen (`hinweise`: Stichtage, Zählweise-Änderungen, Zensus-Anpassungen).

### Input

| Parameter | Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `tabelle_id` | String | ja | Tabellen-ID aus dem Register (case-insensitiv), z. B. `kr001302` |
| `region` | String | je nach Tabelle | Schlüssel oder Name — **Pflicht** für Gebietstabellen, **unzulässig** für landesweite Tabellen |
| `startjahr` | Integer | nein | ältestes Jahr (filtert nur die `zeitraum`-Dimension) |
| `endjahr` | Integer | nein | jüngstes Jahr (filtert nur die `zeitraum`-Dimension) |
| `raw` | Boolean | nein | Standard `false`; `true` liefert zusätzlich `roh` (vollständiger Seitenextrakt) — teuer, nur für Debugging |

### Output (JSON, als Text-Content)

Pflichtfelder jeder Antwort: `tabelle_id`, `titel`, `typ`, `status`, `hinweise`,
`quelle`, `abrufdatum`.

**Konfektioniert (`status: "ok"`)** — `zeilen` mit generischen `dimensionen`:

```json
{
  "tabelle_id": "kr001302", "titel": "…", "typ": "zeitreihe", "status": "ok",
  "region": "67", "region_name": "Landkreis Gotha",
  "zeilen": [
    { "dimensionen": { "zeitraum": "2023/24" }, "werte": { "insgesamt": 1231, "ohne Hauptschulabschluss": 126, "…": null }, "gesperrt": ["…"] }
  ],
  "hinweise": ["2024: Stichtag: 21. August 2024"],
  "quelle": "https://…/portrait.asp?TabelleID=kr001302&nr=67&daten=jahr",
  "abrufdatum": "2026-12-14T10:15:00+01:00"
}
```

- `typ=zeitreihe`: `dimensionen.zeitraum` (Jahr `"2024"`, Schuljahr `"2023/24"`,
  Vierteljahr/Quartal/Halbjahr `"1. Vierteljahr 2026"`, Monat `"Jan 2026"`
  bzw. `"Januar 2026"` — Werte 1:1 aus der Seite).
- `typ=querschnitt`: `dimensionen.region` aus der Zeilenbeschriftung
  (z. B. `"Gotha"`, `"Thüringen"`), Zeilen = Regionen.
- `typ=blocktabelle`: `dimensionen.block` (Blocklabel 1:1, z. B.
  `"Nordthüringen"`, `"Erfurt: Bergstraße"`) **und** `dimensionen.zeitraum`.
- `werte` bildet die Spaltenbeschriftung 1:1 aus dem Tabellenkopf auf den
  Zahlwert (Trenn-Artefakte rückgängig gemacht, Fußnotenmarker erhalten);
  gesperrte Werte („-"/„."/"X") sind `null`, `gesperrt` listet die Spalten.
- `region`/`region_name` entfallen bei landesweiten Tabellen.

**Nicht konfektioniert (`status: "nicht_unterstuetzt"`)** — ehrlicher Extrakt:

```json
{
  "tabelle_id": "nt000420", "typ": "matrix", "status": "nicht_unterstuetzt",
  "extrakt": "| Gegenstand der Nachweisung | Eröffnete Insolvenzverfahren | …\n**Anzahl**\n| … |",
  "hinweise": ["1 Deckungsquote im engeren Sinne: …", "Hinweis: Matrixstruktur erkannt, wird nicht konfektioniert. Die Antwort enthält den bereinigten Extrakt."],
  "quelle": "https://…", "abrufdatum": "…"
}
```

- `typ=matrix`: Matrixstruktur erkannt (z. B. Zeit in Kopf und erster Spalte,
  Zahlformate im Kopf) — wird nicht konfektioniert.
- `typ=unbekannt`: Typ nicht erkennbar — wird nicht geraten. Auch eine
  erkannte, aber nicht konfektionierbare Tabelle landet hier (ehrlicher
  Extrakt statt Strukturbruch-Meldung).
- Der Extrakt hält die Worte der Seite 1:1 (inkl. Silbentrennung und
  gesperrter Wertzeichen wie „-"), Blocklabel-Zeilen als `**…**`,
  Kopfzeilen als Markdown-Tabellenkopf; nur Tabellen der Seite, keine
  Navigation/Menütexte; der Werkzeug-Hinweis wird `hinweise` mit Präfix
  „Hinweis:" angehängt (erkennbar gegenüber Seiten-Fußnoten).

### Besonderheiten

- **Region-Regeln** je Endpunktklasse des Registers: `portrait.asp` =
  Gebietstabelle (region Pflicht; muss im Register stehen), `TabAnzeige.asp`
  = landesweit (region unzulässig). Verstöße sind sprechende Fehler mit den
  verfügbaren Regionen im Text.
- **Jahresfilter:** `startjahr`/`endjahr` wirken nur auf die `zeitraum`-Dimension;
  ein Schuljahr zählt zu seinem Startjahr; Zeilen ohne `zeitraum`-Dimension
  (z. B. Querschnitt) bleiben unangetastet.
- **Fehlertypen:** `status: "fehler"` nur bei echtem Strukturbruch (Seite lädt,
  aber keine Tabelle auffindbar) — als MCP-Fehler (`isError`) mit Meldung
  „Seitenstruktur hat sich geändert — Register prüfen" **plus** JSON-Body mit
  `typ`/`status`. Querschnitt, matrix und unbekannt sind **keine** Fehler.
  Übrige Fehler (unbekannte `tabelle_id` mit Anzahl + Beispielen, unbekannte
  Region, Region fehlt/unzulässig, HTTP-Fehler mit Status und URL) bleiben
  sprechende MCP-Fehler.
- **Cache:** TTL 24 h (Env `TLS_STATISTIK_CACHE_TTL_MS`), Schlüssel aus
  Tabelle + Region + Nutzerkontext; Cache speichert die ungefilterte
  Gesamttabelle (keine Strukturbrüche). Ohne Nutzerkontext cachet der
  Prototyp global — muss vor Produktion user-scoped werden (siehe
  `src/cache.ts`). `raw` nutzt den gecachten `roh`-Extrakt, wenn vorhanden,
  sonst wird live geladen.
- **HTTP:** GET mit 10 s Timeout, genau einem Retry, max. 1 Request/s gegen
  den Host, User-Agent `tls-statistik-mcp-prototyp/0.1`; Dekodierung der
  Seiten als Windows-1252.
- Vollständig deterministisch, kein LLM-Aufruf, kein Datenbankserver.

---

## `npm run register:update` (CLI-Befehl)

### Beschreibung

Aktualisiert `register.json` aus den Katalogseiten der TLS-Datenbank:
Walk über die „Sachliche Suche" (Themenbereiche-Hierarchie) und „Kürzlich
bereitgestellte Daten"; Abgleich per Diff; atomares Schreiben; automatischer
Git-Commit bei Änderungen. Für den Prototyp bewusst per Befehl auslösbar
(statt nächtlichem Updater).

### Input

Keine Argumente. Konfiguration über `src/config.ts` bzw. Env:

| Env | Bedeutung |
|---|---|
| `TLS_STATISTIK_REGISTER` | Pfad zu register.json (Default: Repo-Wurzel) |
| `TLS_STATISTIK_CACHE_TTL_MS` | (nur indirekt) Cache-TTL |

### Output (Bericht auf stderr/stdout, Exit-Code)

- Fortschritt je Katalogseite; Abschlusszeile mit Anzahl gefundener Tabellen;
  nicht erreichbare Katalogseiten werden einzeln aufgelistet (Diagnose für
  „verschwindende“ Einträge: eine nicht erreichbare Blattseite lässt ihre
  Tabellen im Bericht als verschwunden erscheinen, obwohl sie existieren).
- Bericht: Quellen (Anzahl Katalogseiten), **geprüft / hinzugefügt /
  verschwunden** (IDs), übersprungene Tabellen (nicht unterstützter
  Endpunkt `Portrait-Zeitreihe.asp`).
- Exit 0; Exit 1 bei gescheitertem Scan (Register bleibt unangetastet).

### Besonderheiten

- Bestehende Einträge werden **nur** in Titel/Thema/Tags/`zuletzt_geprueft`
  aufgefrischt — und nur, wo der Scan einen Wert kennt; der handgepflegte
  Endpunkt, das URL-Muster (z. B. gebietsabhängige portrait-URLs) und die
  Regionen bleiben erhalten.
- **Neue Einträge** bekommen Endpunkt `TabAnzeige.asp`, leere Tags, `regionen:
  null`, `status: "aktiv"`; Regionen/Tags sind aus dem Katalog nicht
  extrahierbar (hand nachzupflegen).
- **Verschwundene** Einträge (nicht im Katalog gefunden) bleiben unverändert
  im Register und werden nur berichtet — Entfernen bleibt manuell.
- **Auto-Commit:** geänderte register.json wird mit sprechender Message
  committet (`git add` + `git commit -F -`); ohne Änderung kein Commit.
- Scan nutzt die gleiche höfliche HTTP-Schicht (max. 1 Request/s); ein
  voller Lauf über ~220 Katalogseiten dauert dadurch einige Minuten.
- Die „Regionale Suche" ist JavaScript-basiert und wird nicht gescannt
  (README → „URL-Verifikation").
- Operator-Werkzeug, **kein** MCP-Tool; dem LLM-Agenten nicht ausgesetzt.
