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
| `npm run register:anreichern` | CLI-Befehl | Register mit Zeitwahl-/Portrait-Daten anreichern (Live-Scan) |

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
      "hat_regional": true,
      "zeitmodus": "jahr",
      "url_muster": "https://…"
    }
  ],
  "hinweis": "…"
}
```

- `treffer`: Liste der Treffer; `verfuegbare_regionen` ist `null` bei
  Tabellen ohne Regionen-Map.
- `hat_regional`: hat die Tabelle eine Regionalansicht (`portrait.asp`),
  die Daten liefert (Registerfeld `hat_portrait`, empirisch gescannt)?
  Das ist **nicht** dasselbe wie `verfuegbare_regionen !== null` — eine
  Regionen-Map allein sagt nichts über die Regionalansicht aus.
- `regional_jahrwahl`: nimmt die Regionalansicht eine Jahreswahl an
  (Registerfeld `regional_jahrwahl`, Seitenparameter `AnzeigeJahr`,
  empirisch je Tabelle gescannt — gilt fuer km/kv-Monats-/Quartalstabellen,
  nicht fuer kr-Schuljahr- u. a. Zeitreihen)? Dann waehlt
  `tabelle_abrufen` mit `region` + `jahr` die Zeitreihe genau des Jahres.
- `zeitmodus`: wie die sachliche Ansicht ihre Zeitwahl annimmt —
  `"jahr"` (Jahr, z. B. Schuljahr/Stichtag/`99`-Familie), `"jahr_monat"`,
  `"jahr_vierteljahr"`, `"keine"` (Gesamtreihe, Zeitwahl unzulässig),
  `null` (noch nicht gescannt).
- `hinweis`: Handlungsanweisung für den Agenten — bei Treffern der Hinweis,
  die Daten per `tabelle_abrufen` zu holen **plus Zeitgranularitäts-Legende**:
  ID-Präfix mr/km = monatlich, vr/kv = vierteljährlich, zr/kr = jährlich —
  der Agent soll die Variante passend zur gefragten Auflösung wählen (je
  Treffer ist `zeitmodus` die autoritative Angabe); dazu der
  Begrenzungshinweis, falls das Ergebnis gekappt wurde; bei leeren Treffern
  ein klarer, sprechender Hinweis mit Suchvorschlägen (max. 8
  Beispiel-Themen).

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
| `region` | String | nein | Schlüssel oder Name — wählt die **Regionalansicht** (`portrait.asp`, Zeitreihe je Region: ohne `jahr` rollierendes Standard-Fenster, mit `jahr` die Reihe des Jahres); **ohne** `region`: sachliche Ansicht (`TabAnzeige.asp`) |
| `jahr` | Integer | nein | Jahr — sachliche Ansicht: Zeitwahl (z. B. `2023` → Schuljahr 2022/23 bei `se`-Tabellen, ohne Angabe: Default-Zeitraum); Regionalansicht (mit `region`, nur bei `regional_jahrwahl: true`): Zeitreihe genau dieses Jahres statt des rollierenden Standard-Fensters, validiert gegen `portrait_jahre` |
| `monat` | Integer | nein | Monat 1–12, nur mit `jahr` und nur bei `zeitmodus: "jahr_monat"` |
| `vierteljahr` | Integer | nein | Vierteljahr 1–9, nur mit `jahr` und nur bei `zeitmodus: "jahr_vierteljahr"` |
| `nur_regionen` | String[] | nein | **Nur sachliche Ansicht (ohne `region`)**: Zeilen auf diese Regionen begrenzen (Schlüssel oder Namen, z. B. `["67", "63"]`) — drastisch kleinere Antworten bei Querschnittstabellen (gemessen: 30,4 KiB → 3,5 KiB, −89 %) |
| `startjahr` | Integer | nein | ältestes Jahr (filtert nur die `zeitraum`-Dimension) |
| `endjahr` | Integer | nein | jüngstes Jahr (filtert nur die `zeitraum`-Dimension) |
| `raw` | Boolean | nein | Standard `false`; `true` liefert zusätzlich `roh` (vollständiger Seitenextrakt) — teuer, nur für Debugging |

### Output (JSON, als Text-Content)

Pflichtfelder jeder Antwort: `tabelle_id`, `titel`, `typ`, `status`, `hinweise`,
`quelle`, `abrufdatum`. In der sachlichen Ansicht kommt `zeitraum` hinzu: das
Anzeige-Label der gewählten Zeit **1:1 aus der Seite** (z. B.
`"Schuljahr 2024/2025"`, `"Jun 2022"`, `"2025"`); die Regionalansicht
zeigt die ganze Reihe und hat kein `zeitraum`-Feld.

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
  bzw. `"Januar 2026"` — Werte 1:1 aus der Seite). Klar markierte Summen-/
  Teilsummenzeilen (z. B. „Insgesamt 2023“, „Summe“) kippen die Klassifikation
  nicht und werden als eigene Zeile mit Label 1:1 übernommen
  (`@invariant SumRowsPreserved`); im transponierten Layout gilt dasselbe
  für Summenspalten (zählen als Periode mit, verhindern Verschiebungen).
- **Regionalansicht (zeitreihe transponiert):** Spaltentitel setzen sich aus
  Merkmal + Einheit der Seite zusammen ("Männer Personen" = Anzahl,
  "Männer %" = Quote) — gleiche Merkmale mit unterschiedlicher Einheit
  überschreiben sich nicht (`@invariant UnitsPreserved`).
- `typ=querschnitt`: `dimensionen.region` aus der Zeilenbeschriftung
  (z. B. `"Gotha"`, `"Thüringen"`), Zeilen = Regionen.
- `typ=blocktabelle`: `dimensionen.block` (Blocklabel 1:1, z. B.
  `"Nordthüringen"`, `"Erfurt: Bergstraße"`) **und** `dimensionen.zeitraum`.
- `werte` bildet die Spaltenbeschriftung 1:1 aus dem Tabellenkopf auf den
  Zahlwert (Trenn-Artefakte rückgängig gemacht, Fußnotenmarker erhalten);
  gesperrte Werte („-"/„."/"X") sind `null`, `gesperrt` listet die Spalten.
- `region`/`region_name` entfallen in der sachlichen Ansicht (ohne `region`).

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

- **Ansichten:** `region` wählt die Regionalansicht — nur bei Tabellen mit
  `hat_portrait: true` (sonst sprechender Fehler „keine Regionalansicht“);
  die Region muss in der Register-Map stehen (sonst „Unbekannte Region“ mit
  Liste). Ohne `region` wird die sachliche Ansicht abgerufen — auch bei
  Tabellen mit Regionalansicht (die sachliche Ansicht zeigt dann z. B.
  alle Kreise als Querschnitt zur gewählten Zeit). Eine angegebene, aber
  leere Region ist ein Fehler (kein stiller Rückfall auf die sachliche
  Ansicht).
- **PTZ-Endpunkt (Delta 4b):** Einträge mit `endpunkt:
  "Portrait-Zeitreihe.asp"` werden über ihre PTZ-URL bedient (die
  `register:anreichern`-Endpunkt-Probe hat diesen je Tabelle empirisch
  gewählt). Die PTZ-Seite zeigt die Gesamtreihe ohne Zeitwahl-Formular —
  `zeitwahl.modus` ist `keine`, `jahr`/`monat`/`vierteljahr` werden
  ehrlich abgelehnt (sprechender Fehler, kein Abruf). Die nicht gewählte
  URL steht in `url_muster_alternativ`.
- **Klassifikation bei Stichtags-Rastern:** Köpfe mit Vollsdatum-Zellen
  (z. B. „3. Mai 2008“) sind Perioden, keine Merkmals-Spalten — solche
  Seiten bleiben ehrlich `unbekannt`/`nicht_unterstuetzt` mit Extrakt
  statt einer erfundenen Region-Dimension (`@invariant
  HonestClassification`, Fall zr000501 via PTZ).
- **Regionalansicht mit Jahreswahl (Delta 3):** `region` + `jahr` ruft die
  Zeitreihe des Jahres ab (Seitenparameter `AnzeigeJahr`) — nur bei
  `regional_jahrwahl: true` (sonst sprechender Fehler), `jahr` muss in
  `portrait_jahre` stehen (sonst Fehler mit verfügbaren Jahren). Ohne
  `jahr` liefert die Seite ihr rollierendes Standard-Fenster (letzte
  ~23 Monate bei Monatstabellen). `monat`/`vierteljahr` sind in der
  Regionalansicht unzulässig.
- **Zeitwahl-Hinweis (`@guarantee PeriodChoiceHint`):** Eine Antwort mit
  Seiten-Default-Zeit (Aufruf ohne `jahr`/`monat`/`vierteljahr`) sagt das in
  `hinweise` — die sachliche Ansicht nennt die Parameter für eine andere
  Wahl (`jahr` bzw. `jahr`+`monat`/`jahr`+`vierteljahr` je `zeitmodus`) und
  die verfügbare Jahresspanne (kompakt, z. B. „1995–2026 (32 Jahre)“); die
  Regionalansicht einer `regional_jahrwahl`-Tabelle nennt das rollierende
  Standard-Fenster und die verfügbaren Jahre. Explizit gewählte Zeiten und
  Tabellen ohne Zeitwahl bekommen keinen Hinweis. Der Hinweis wird je
  Antwort angefügt (auch aus dem Cache), nie im Cache-Payload gespeichert.
- **nur_regionen (`@guarantee HonestRegionFilter`):** begrenzt die Zeilen
  einer sachlichen Antwort auf die genannten Regionen (Register-Schlüssel
  oder -Namen; Register-Name und Seiten-Label dürfen sich im Präfix
  unterscheiden). Zusammen mit `region`, bei Tabellen ohne
  Regionen-Dimension in den Zeilen oder bei 0 Treffern: sprechender
  Fehler mit den Labels der Seite — nie ein stilles No-Op, nie ein
  leerer Erfolg.
- **Jahresfilter:** `startjahr`/`endjahr` wirken nur auf die `zeitraum`-Dimension;
  ein Schuljahr zählt zu seinem Startjahr; Zeilen ohne `zeitraum`-Dimension
  (z. B. Querschnitt) bleiben unangetastet.
- **Fehlertypen:** `status: "fehler"` nur bei echtem Strukturbruch (Seite lädt,
  aber keine Tabelle auffindbar) — als MCP-Fehler (`isError`) mit Meldung
  „Seitenstruktur hat sich geändert — Register prüfen" **plus** JSON-Body mit
  `typ`/`status`. Querschnitt, matrix und unbekannt sind **keine** Fehler.
  Übrige Fehler bleiben sprechende MCP-Fehler: unbekannte `tabelle_id`
  (mit Anzahl + Beispielen), Region angegeben ohne Regionalansicht,
  unbekannte Region (mit Liste), leere Region, ungültige Zeitwahl
  (Jahr nicht in der Optionsliste mit verfügbaren Jahren; `monat`/`vierteljahr`
  im falschen Zeitmodus; `monat`/`vierteljahr` ohne `jahr`; Zeitwahl bei
  `zeitmodus: "keine"` oder ohne Register-Daten), HTTP-Fehler mit Status
  und URL — sowie **kein stiller Zeit-Rückfall**: eine explizit gewählte
  Zeit, die die Seite nicht bedient (keine Datenzeilen), ist ein Fehler mit
  den verfügbaren Zeiträumen, nie still der Default (`@guarantee
  NoSilentPeriodFallback`).
- **Cache:** TTL 24 h (Env `TLS_STATISTIK_CACHE_TTL_MS`), Schlüssel aus
  Tabelle + Ansicht (Region) + gewählter Zeit + Nutzerkontext —
  verschiedene Zeitwahlen sind getrennte Einträge; Cache speichert die ungefilterte
  Gesamttabelle (keine Strukturbrüche). Ohne Nutzerkontext cachet der
  Prototyp global — muss vor Produktion user-scoped werden (siehe
  `src/cache.ts`). `raw` nutzt den gecachten `roh`-Extrakt, wenn vorhanden,
  sonst wird live geladen.
- **HTTP:** GET mit 10 s Timeout, genau einem Retry, max. 4 Requests/s gegen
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
  verschwunden** (IDs) sowie Anzahl neuer Einträge mit PTZ-Alternative
  (Endpunkt-Probe via `register:anreichern` ausstehend).
- Exit 0; Exit 1 bei gescheitertem Scan (Register bleibt unangetastet).

### Besonderheiten

- Bestehende Einträge werden **nur** in Titel/Thema/Tags/`zuletzt_geprueft`
  aufgefrischt — und nur, wo der Scan einen Wert kennt; der handgepflegte
  Endpunkt, das URL-Muster (z. B. gebietsabhängige portrait-URLs) und die
  Regionen bleiben erhalten. Fehlt einem bestehenden Eintrag die
  `url_muster_alternativ`, trägt der Scan sie nach (wo der Katalog eine
  PTZ-Verlinkung kennt).
- **Neue Einträge** bekommen Endpunkt `TabAnzeige.asp`, leere Tags, `regionen:
  null`, `status: "aktiv"`, `hat_portrait: false` (bis ein
  `register:anreichern`-Lauf die Regionalansicht prüft); Regionen/Tags sind
  aus dem Katalog nicht extrahierbar (hand nachzupflegen).
- **PTZ-verlinkte Tabellen (Delta 4b):** Über `Portrait-Zeitreihe.asp`
  gelinkte Tabellen werden nicht mehr übersprungen. `url_muster` ist die
  konstruierte TabAnzeige-URL (Default-Endpunkt — dort existiert das
  Zeitwahl-Formular), die verlinkte PTZ-URL steht in
  `url_muster_alternativ` für die Endpunkt-Probe der Anreicherung
  (`@guarantee HonestEndpointChoice`).
- **Verschwundene** Einträge (nicht im Katalog gefunden) bleiben unverändert
  im Register und werden nur berichtet — Entfernen bleibt manuell.
- **Auto-Commit:** geänderte register.json wird mit sprechender Message
  committet (`git add` + `git commit -F -`); ohne Änderung kein Commit.
- Scan nutzt die gleiche höfliche HTTP-Schicht (max. 4 Requests/s, via
  `TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS` tunbar); ein voller Lauf über
  ~220 Katalogseiten dauert dadurch rund 1–2 Minuten.
- Die „Regionale Suche" ist JavaScript-basiert und wird nicht gescannt
  (README → „URL-Verifikation").
- Operator-Werkzeug, **kein** MCP-Tool; dem LLM-Agenten nicht ausgesetzt.

---

## `npm run register:anreichern` (CLI-Befehl)

### Beschreibung

Reichert `register.json` mit empirisch gescannten Daten an: je Tabelle die
**Zeitwahl** der sachlichen Ansicht (Options-Codes + markierter Default aus
der TabAnzeige-Seite), die **Portrait-Verfügbarkeit** (Datenzeilen der
`portrait.asp`-Ansicht, Seiten-Marker `ListeJahre`) und — seit Delta 4b —
die **Endpunkt-Wahl** zwischen TabAnzeige und Portrait-Zeitreihe für Einträge
mit `url_muster_alternativ`. Alles wird je Tabelle gescannt — nie aus
Tabellen-Präfixen abgeleitet (siehe
`verifikation-zeitwahl-tabellenpraefixe.md`, `verifikation-portrait-ansichten.md`,
`verifikation-portrait-zeitreihe.md`).

### Input

Keine Argumente. Scan läuft über alle Registereinträge: je Tabelle die
sachliche Ansicht (`url_muster`) und die Regionalansicht
(`portrait.asp?TabelleID=…&nr=90&daten=jahr`), max. 4 Requests/s
(via `TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS` tunbar).

### Output

- Je Eintrag: `zeitwahl` (`{ modus, default, codes }` — Codes 1:1 aus der
  Optionsliste), `hat_portrait` (Boolean), `portrait_jahre` (Jahre aus
  `ListeJahre`; `null` bei Pseudo-Wert `0000`/unbekannt).
- **Titel-Anreicherung:** Einträge mit generischem Katalog-Linktext
  („Ergebnisse nach Kreisen", „Monatsdaten ab 1995" — ohne fachlichen Gehalt)
  bekommen die Überschrift (h1) der Tabellen-Seite als Titel (1:1 aus der
  Seite, nie geraten); aussagekräftige Titel bleiben. Ohne h1/Abruffehler
  bleibt der alte Titel. (Bootstrap für den Bestand:
  `npx tsx scripts/titel-anreicherung.mts`.)
- **Jahreswahl-Probe (Delta 3):** je Portrait-Tabelle ein zusätzlicher
  Abruf `AnzeigeJahr=<neuestes ListeJahr>` (Region 67); konfektionierbar
  und wirklich das gewählte Jahr → `regional_jahrwahl: true`
  (22/337: ausschließlich km 19/20 — Ausnahme km000662 — und kv 3/3).
- **Endpunkt-Probe (Delta 4b, `@guarantee HonestEndpointChoice`):** Einträge
  mit `url_muster_alternativ` werden auf **beiden** Endpunkten abgerufen
  und geparst; gedient wird vom ehrlicher konfektionierenden: `status ok`
  schlägt `nicht_unterstuetzt`, unter zwei `ok` gewinnt die vollständigere
  Konfektion (mehr Zeilen); Gleichstand oder zwei Fehlschläge dienen dem
  TabAnzeige-Default. Bei PTZ-Sieg: `endpunkt: "Portrait-Zeitreihe.asp"`,
  URLs getauscht (die nicht gewählte bleibt in `url_muster_alternativ`),
  `zeitwahl` von der gewählten Seite (PTZ: `modus: "keine"`, kein
  Zeitwahl-Formular). Die Wahl ist je Tabelle empirisch, nie per Präfix,
  und selbstkorrigierend (verschlechtert die PTZ-Seite, wird zurückgewählt).
- Bei Portrait-Tabellen ohne eigene Regionen-Map wird die empirische
  Kreis-Map gesetzt (TLS-Nummerierung 51–56 kreisfreie Städte, 61–77
  Landkreise, 90 Thüringen — per Wertabgleich gesichert, **nicht** die
  AGS-Reihenfolge; 96/97 Aggregate tabellenabhängig, Gemeindeebene offen).
- Abschlussbericht + atomares Schreiben + Auto-Commit wie `register:update`;
  ohne Änderung kein Commit.

### Besonderheiten

- Die Optionsliste der Seite ist die Quelle der Wahrheit: `se` = Schuljahr
  (Jahr ist Schuljahresende), `sj` = Anfangsjahr, `99`/`00`/`s1`–`s9`/`t2`/
  `t3` = Stichtage/Jahreswerte, `01`–`12` = konkreter Monat, `k0`–`kb` =
  kumulativ „Januar bis Monat m“, `v1`–`v9` = Vierteljahr, `mm`/`vv` = Raster,
  `0000||xx` = keine Zeitwahl (Gesamtreihe).
- Einträge ohne Scan-Ergebnis (Seite nicht erreichbar) bleiben unangetastet.
- Operator-Werkzeug, **kein** MCP-Tool; ein voller Lauf über 987 Tabellen
  dauert bei 2–3 Requests/Tabelle und 4 Requests/s etwa 8–12 Minuten
  (Rate via `TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS` tunbar).
