# PLAN — Implementierung tls-statistik MCP-Server (Prototyp)

> **Phase 0–9 (Erstbau) ist abgeschlossen** — siehe Abschnitt unten.
> **Delta „Stichprobentest 2026-12-14“ (D0–D5) ist abgeschlossen.**
> **Delta 3 (F0–F6) und Delta 4a (SumRowsPreserved) sind abgeschlossen.**
> Aktuell: **Delta 4b „Portrait-Zeitreihe.asp-Integration“ (G0–G4)** auf
> Basis von `verifikation-portrait-zeitreihe.md` (109 übersprungene Tabellen;
> 106 eindeutige IDs, 0 davon bereits im Register).

## Delta 4b: Portrait-Zeitreihe.asp-Integration (G0–G4)

Ziel: Die 106 über `Portrait-Zeitreihe.asp` verlinkten Tabellen werden ins
Register aufgenommen; pro Tabelle dient der Endpunkt, der ehrlicher
konfektioniert — empirisch gewählt, nie per Präfix. Voraussetzung: Der Parser
erfindet bei Stichtags-Rastern (zr000501) keine Region-Dimension mehr.

- **G0 Parser-Straffung:** Regel 4 (querschnitt) greift nie bei Kopf-Zellen
  mit Vollsdokumenten („3. Mai 2008“) — `isDateCell()`-Guard
  (`HonestClassification`); zr000501 via PTZ bleibt ehrlich
  unbekannt/nicht_unterstuetzt mit Extrakt statt region „Milchkühe“. ✓
- **G1 Spec (/tend):** Endpoint +`portrait_zeitreihe`; TableDescriptor/
  RegisterEntry +`alternative_url_pattern` (JSON `url_muster_alternativ`);
  RefreshRegister-Guidance: PTZ-Links erzeugen Deskriptoren (url_pattern =
  TabAnzeige-Default, PTZ-URL als Alternative); RegisterMaintenance provides
  +`EnrichRegister`, `@guarantee HonestEndpointChoice` (ok >
  nicht_unterstuetzt, mehr Zeilen, Gleichstand → TabAnzeige-Default;
  selbstkorrigierend). `allium check`/`analyse`: 0 Findings. ✓
- **G2 Code:** register-update (PTZ-Deskriptoren, Merge der Alternative,
  Bericht ohne Überspringen), register-anreichern (Endpunkt-Probe beider
  URLs je Eintrag, `waehleEndpunkt` rein/idempotent, zeitwahl von der
  gewählten Seite — PTZ: modus keine), types.ts (Endpoint-Wert
  „Portrait-Zeitreihe.asp“, url_muster_alternativ). ✓
- **G3 Tests:** 134 Offline-Tests grün (neu: Regel-4-Guard, Endpunkt-Wahl,
  PTZ-Abruf + modus-keine-Fehler, PTZ-Deskriptor/Registereintrag);
  117/117 Plan-Obligations per Marker; Live-Smoke PTZ (zr001301 ok/30 Jahre,
  zr000501 ehrlich) grün. ✓
- **G4 Register & Doku:** register:update nimmt die PTZ-Tabellen auf
  (url_muster = TabAnzeige-Default + Alternative); register:anreichern-Probe
  wählt je Tabelle den Endpunkt; TOOLS.md/README/SESSIONS.md
  aktualisiert. ✓ (Live-Läufe siehe SESSIONS.md)

## Delta 3: Regionalansicht mit Jahreswahl, Region-Filter, Einheiten (F0–F6)

Ziel (aus der Effizienz-Analyse am Anwendungsfall „Arbeitslosenzahlen Gotha &
Wartburgkreis 2023 bis aktuell"): Der Agent kommt mit 4 statt 26 Abrufen zum
vollständigen monatlichen Datensatz; Querschnitt-Antworten schrumpfen um ~90 %;
Anzahl und Quote verwechselbare Spalten sind unterscheidbar.

- **F0 Empirie:** `AnzeigeJahr=J` filtert die Portrait-Zeitreihe auf das Jahr J
  (km: 12 Monate, kv: 4 Quartale); `daten`-Parameter irrelevant; `ListeJahre`
  ist die Optionsliste; außerhalb → Leerhülle. Ausnahmen (keine Präfix-Regel):
  kr001302, km000662. → `verifikation-regional-jahreswahl.md`. ✓
- **F1 Spec (/tend):** RegisterEntry +`regional_year_choice`; FetchTable
  +`regions_only?`; FetchLive: regionale Jahreswahl validiert gegen
  regional_year_choice/regional_years (requires .9); TableServed mit
  regions_only; neue Garantien HonestRegionFilter, Parser-@invariant
  UnitsPreserved (Merkmal + Einheit im transponierten Layout); TableSearch
  exposes regional_year_choice. `allium check`/`analyse`: 0 Findings. ✓
- **F2 Register:** `regional_jahrwahl` (Pflichtfeld) per Live-Probe über alle
  337 Portrait-Tabellen gescannt (22 true: km 19/20 — Ausnahme km000662 —,
  kv 3/3; kr/kt/kz 0); `register:anreichern` um probeJahreswahl erweitert;
  Bootstrap-Skript `scripts/regional-jahrwahl-bootstrap.mts`. ✓
- **F3 Code:** tools.ts — region+jahr → `&AnzeigeJahr=J` (Cache-Schlüssel
  enthält die Jahreswahl), Validierung vor Abruf mit sprechenden Fehlern,
  monat/vierteljahr in der Regionalansicht unzulässig; `nur_regionen`
  (Filter mit Both-Ways-Matching Register-Name ↔ Seiten-Label, Fehler bei
  region-Dimension fehlt/0 Treffer/mit region); parser.ts — Einheiten-Suffix
  aus der Einheit-Zelle des transponierten Layouts (Guard: keine Ziffern,
  kurz); server.ts — Schema + Beschreibungen. ✓
- **F4 Tests:** 112 Offline-Tests grün; 114/114 Plan-Obligations per Marker
  (neu: FetchLive.9, HonestRegionFilter, UnitsPreserved); Fixtures
  km000322_regional_2023.html (Roh-Bytes). ✓
- **F5 Live-Akzeptanz:** MCP-Client 20 Checks grün — 4-Abrufe-Pfad (je 12
  Monatszeilen, ~9,5 KiB/Abruf, 37,4 KiB gesamt statt ~615 KiB),
  rollierendes Fenster ohne jahr, nur_regionen 30,4 → 3,5 KiB (−89 %),
  Fehlerpfade 1–2 ms ohne HTTP, Schema. Live-Smoke grün. ✓
- **F6 Doku:** TOOLS.md (Jahreswahl, nur_regionen, UnitsPreserved, Probe),
  README (Beispiele, Effizienzmesswerte), SESSIONS.md. ✓

## Delta 2: Zeitwahl & Ansichten (E0–E6)

Ziel: Das Register trägt pro Tabelle alle Parameter, die die Seite selbst
anbietet (Zeitwahl-Codes, Default, Regionalansicht, Regionen, Jahre) —
empirisch gescannt, nicht aus Präfixen geraten. `tabelle_abrufen` unterstützt
jahres-/monats-/quartalsweise Auswahl, weist den gelieferten Zeitraum immer
aus und fällt bei ungültiger Wahl nie stumm auf den Default zurück.
`region` wählt die Regionalansicht (portrait.asp); Sachliches und
Regionales sind zwei Ansichten derselben Tabelle.

| Phase | Inhalt | Abnahme |
|---|---|---|
| E0 | Spec (/tend): Zeitmodus/Zeitwahl, RegisterEntry-Felder (zeitwahl, has_regional, regional_years), TableData.selected_period, CacheEntry.zeit, chosen_view/zeitwahl_accepts/page_is_period_empty, Garantien HonestPeriod + NoSilentPeriodFallback, Parser-Invariante PeriodMarker | `allium check` 0 Fehler, `analyse` 0 Findings |
| E1 | Register-Anreicherung: `anreichern()` (rein, Scan-Daten → Registerfelder), Bootstrap aus den beiden Vollscan-JSONs (offline), CLI `npm run register:anreichern` (live, 1 req/s, Auto-Commit) | register.json: 987 Einträge mit zeitwahl/hat_portrait/portrait_jahre; Regionen-Map empirisch (51–56, 61–77, 90; Namen per Wertabgleich) |
| E2 | Parser: selected-Marker (Wert + Label) extrahieren; Tools: jahr/monat/vierteljahr-Parameter, zeit-URL-Bau, Leer-Erkennung (kein stiller Rückfall), region ⇒ Regionalansicht (portrait-URL), Cache-Key um zeit erweitert; Server: Tool-Schema | Unit-/Fixture-Tests grün |
| E3 | Fixtures (bytengenau aus den Verifikations-Läufen): kr001302 sachlich Default + 2023 mit `se`, kr000401 sachlich 2015 mit `99`, ge001623 2000 mit `00`, KM000322 2022-06, kr000401 portrait 67/90, zr000101 (keine Zeitwahl) | Dateien in `tests/fixtures/`, Werte wie in den Verifikationsberichten |
| E4 | Tests: neu (Zeitwahl-Validierung, selected_period, Regionalansicht über region, Zeitwahl-Fehler mit verfügbaren Werten, Cache-Key mit zeit, anreichern-Unit) + bestehende angepasst (Testregister um neue Felder, kr001302-Migration) + obligation-Marker | `npx vitest run` grün; `allium plan` vs. Marker ohne Lücke |
| E5 | Doku: TOOLS.md (Parameter, zeitraum/selected_period, Zeitmodi, Regionalansicht, Fehlerbilder) + README | Review |
| E6 | Live-Akzeptanz: Stichprobe über die Werkzeuge (sachlich Default, sachlich mit Jahr, regional) + Live-Smoke | Werte decken sich mit den Verifikationsberichten |

Verbindliche Beobachtungen aus den Vollscans (nicht verhandeln):
- Zeit-Code ist pro Tabelle (Optionsliste der Seite = Quelle der Wahrheit).
- Region 67 = Gotha (TLS-Nummerierung, per Wertabgleich gesichert; weicht
  von der AGS-Reihenfolge ab, die delta-spec-2 vorschlug).
- 96/97 (Aggregate) sind tabellenabhängig verfügbar — im Bootstrap nicht
  setzen, nur wo geprüft.
- `daten=jahr` ist faktisch konstant; `ListeJahre` kann pseudo ('0000') sein.


## Delta: Änderungen nach Stichprobentest (D0–D5)

Ziel: kein stiller Informationsverlust mehr; alles nicht sicher
Konfektionierbare wird ehrlich als Extrakt geliefert. Deterministisch, kein LLM.

| Phase | Inhalt | Abnahme |
|---|---|---|
| D0 | Fixtures live speichern: `zt000642_planungsregionen.html`, `zt002204_messorte.html`, `nt000420_matrix.html`, `kr000618_querschnitt.html`, `ztw00232.html` | 5 Dateien bytengenau in `tests/fixtures/` |
| D1 (Ä1+Ä6) | `classify()` im Parser: matrix → zeitreihe → blocktabelle → querschnitt → unbekannt, in dieser Reihenfolge, bei Mehrdeutigkeit `unbekannt`; Duplikat-/Kopfzeilenprüfung (kein zeitreihe bei Duplikaten ohne Blocklabels, kein zeitreihe bei Zahlformat-Kopf) | Unit-Tests der Prüfungen (Ä6) |
| D2 (Ä2+Ä3) | Antwortschema: Pflichtfelder `typ`/`status`, `zeilen[].dimensionen` statt `zeitraum`; Meldungen (Querschnitt konfektioniert statt Fehler; matrix/unbekannt = nicht_unterstuetzt + Meldung; Strukturbruch nur bei echtem Strukturbruch, `status: "fehler"`) | Bestehende Fixture-Tests (kr001302, zr000101) auf dimensionen-Schema umgebaut, Werte/Summenprobe unverändert |
| D3 (Ä4+Ä5) | Extrakt-Fallback (Markdown-Tabelle, `**Block**`-Überschriften, nur Seitentabellen, Worte 1:1 inkl. Silbentrennung und gesperrte Werte); Label-Hygiene (Trenn-Artefakte rückgängig, NBSP); `raw`-Parameter (vol roh Extrakt, Standard false) | nt000420/kr000618-Lookup liefert Extrakt bzw. konfektionierten Querschnitt |
| D4 (Ä7) | Sechs Fixture-Akzeptanztests: zt000642 (blocktabelle, 4×18, Werte), zt002204 (blocktabelle, 3×23, Werte), nt000420 (matrix/nicht_unterstuetzt, Extrakt enthält „30 148"/„3 967", Fußnote), kr000618 (querschnitt, Gotha/Thüringen-Werte), kr001302+zr000101 (neu), ztw00232 (Regression: 102 Zeilen, 1991/2024-Werte, keine Trenn-Artefakte) | Alle 6 grün (`npm test`) |
| D5 (Ä8) | TOOLS.md (Schema mit typ/status/dimensionen/extrakt, je ein Beispiel je Typ, `raw`), README, SESSIONS | Doku aktuell |
| D6 | Live-Akzeptanz: Wiederholung der 20er-Stichprobe (sample.csv) über den MCP-Pfad gegen aktuelles register.json | Keine Meldung „Seitenstruktur geändert" bei intakten Querschnitten; keine zeitreihe-Antwort mit Duplikat-Zeitschlüsseln; keine Zahlwerte als Keys in `werte` |

Nicht im Scope (bewusst): Mehrfachtabellen pro Seite, Auswahlsteuerungen,
Registerpflege, Caching-Verhalten. Kompaktformat für breite Tabellen nur bei
Restkapazität (nicht Teil der Abnahme).

Verbindliche Regeln: Spec zuerst (/tend, erfolgt), keine Tests schwächen,
TOOLS.md im selben Commit wie Verhaltensänderungen.

---

## Erstbau (Phasen 0–9, abgeschlossen 2026-12-14)

Basis: `konzept-tls-mcp-prototyp-brief-für-vibe-code.md` (Auftrag) und
`specs/tls-statistik.allium` (verhaltensbezogene Spezifikation, Allium v3,
Englisch). Dieser Plan ist das Arbeitsprogramm für die Umsetzung; jede Phase
endet mit den genannten Abnahmekriterien (AK).

## Entscheidungen

| Thema | Entscheidung |
|---|---|
| Sprache/Runtime | TypeScript, Node.js, `@modelcontextprotocol/sdk` (stdio-Transport) |
| Spec | `specs/tls-statistik.allium`, Inhalte Englisch; Werkzeugnamen des Briefs (`tabellen_suchen`, `tabelle_abrufen`) bleiben unberührt |
| Datenquelle | Nur statistik.thueringen.de; GENESIS bewusst außer Ansatz |
| Register | `register.json`, Feldnamen wie im Brief (`tabelle_id`, `endpunkt`, `titel`, `thema`, `regionen`, `tags`, `url_muster`, `zuletzt_geprueft`, `status`); im Prototyp von Hand gepflegt |
| Register-Aktualisierung | CLI-Befehl `npm run register:update` (Spec: Regel `RefreshRegister`, Surface `RegisterMaintenance`); Änderungen an register.json werden automatisch mit sprechender Message committet, unverändertes Register nicht |
| Spec-Validierung | Allium-CLI ist aktuell nicht installiert; Spec wurde manuell gegen die Sprachreferenz geprüft. Sobald CLI verfügbar: `allium`-Strukturcheck nachziehen (siehe Phase 9) |

## Repo-Struktur (Ziel)

```text
mcp-tls/
  specs/tls-statistik.allium
  PLAN.md
  SESSIONS.md
  package.json
  tsconfig.json
  register.json
  src/
    server.ts        # MCP-Server, beide Tools, Fehlermeldungen
    register.ts      # Register laden/durchsuchen
    register-update.ts  # CLI: Katalogseiten scannen, Register aktualisieren, Auto-Commit
    http.ts          # GET mit Timeout, Retry, Rate-Limit, User-Agent, Dekodierung
    parser.ts        # HTML-Parsing (eigene Einheit), Selektionsregeln pro Endpunktklasse
    cache.ts         # TTL-Cache, Schlüssel aus URL + Region + Nutzerkontext
  tests/
    parser.test.ts
    tools.test.ts
    register-update.test.ts
    fixtures/
      kr001302_gotha.html
      zr000101_thueringen.html
      catalogue/     # gespeicherte Katalogseiten für Offline-Tests des Updaters
  README.md
```

## Spec-Mapping

| Spec-Konstrukt | Modul |
|---|---|
| `contract TlsHttpSource` (Rate-Limit, Timeout/Retry, User-Agent, Charset) | `src/http.ts` |
| `contract TablePageParser` (nur Datentabelle, Spalten 1:1, Fußnoten, Zahlen, gesperrte Werte, Zeiträume) | `src/parser.ts` |
| `entity RegisterEntry` + Defaults (`kr001302`, `zr000101`) | `register.json` + `src/register.ts` |
| `rule SearchRegister` / `surface TableSearch` | Tool `tabellen_suchen` in `src/server.ts` + `src/register.ts` |
| `rule ServeFromCache`, `rule FetchLive` / `surface ServedTable` | Tool `tabelle_abrufen` in `src/server.ts` |
| `rule RefreshRegister`, `entity RegisterUpdateReport`/`RegisterChange`, `surface RegisterMaintenance` | `src/register-update.ts` (CLI `npm run register:update`) |
| `entity CacheEntry`, `config.cache_ttl`, Invariante `CacheKeyUniqueness` | `src/cache.ts` |
| `@guarantee SpeakingErrors` | Fehlerpfade in `src/server.ts` |
| `config` (Timeout 10 s, 1 Retry, 1 req/s, TTL 24 h, User-Agent) | Konfiguration in `src/http.ts` / `src/cache.ts`, im README dokumentiert |

## Phasen

### Phase 0 — Projekt-Setup
- `package.json`, `tsconfig.json`, Testrunner (z. B. Vitest), SDK-Abhängigkeit.
- **AK:** `npm test` läuft leer-grün, `npm run build` kompiliert.

### Phase 1 — URL- und Quellen-Verifikation (Verifikationsauftrag des Briefs)
Vor der Parser-Arbeit die URL-Muster selbst verifizieren — die Muster sind
Arbeitsgrundlage, nicht gegeben:
- Katalogseiten „Sachliche Suche" und „Regionale Suche" durchgehen, vorgefundene
  URL-Muster mit den beiden Klassen (portrait.asp, TabAnzeige.asp) vergleichen,
  Abweichungen/Sonderfälle notieren.
- `portrait.asp` ohne die Zusatzparameter (`auswahl`, `Aevas2`, `ersterAufruf`,
  `AnzeigeAuswahl`, `fontgr`, `SZDT`) aufrufen und festhalten, ob die Seite
  auskommt.
- Zeichenkodierung der Seiten prüfen (Vermutung Windows-1252/ISO-8859-1).
- Eignung von `zr000101` als landesweite Starttabelle prüfen; ggf. im Register
  durch eine besser passende Tabelle ersetzen (Spec-Default `thueringen_population`
  mit /tend nachziehen).
- robots.txt: generisches Crawling erlaubt —tgl. prüfen und dokumentieren.
- **AK:** Ergebnisse im README (Abschnitt „URL-Verifikation") festgehalten; die
  vier `open question`s der Spec sind beantwortet und per `/tend` aus der Spec
  entfernt. Genauer One-Request-pro-Sekunde beim Verifizieren einhalten.

### Phase 2 — Fixtures
- `tests/fixtures/kr001302_gotha.html`: Live-Seite
  `portrait.asp?TabelleID=kr001302&nr=67&daten=jahr` einmalig speichern (bytengenau).
- `tests/fixtures/zr000101_thueringen.html`: `TabAnzeige.asp?tabelle=zr000101`.
- **AK:** Beide Dateien im Repo, Feldstudien zu Layout-Unterschieden notiert
  (Portrait vs. TabAnzeige), Tests laufen offline gegen die Fixtures.

### Phase 3 — Register + Aktualisierungsbefehl
- `register.json` mit den beiden Starteinträgen gemäß Brief (kr001302, zr000101),
  inkl. `zuletzt_geprueft` (Datum der Verifikation) und `status: "aktiv"`.
- `src/register.ts`: Laden + Suche (`matches_query`: Titel, Thema, Tags;
  Groß-/Kleinschreibung ignorieren, Wortbestandteile reichen; optionale
  Region filtert über Schlüssel oder Namen — Spec: `matches_query`, `has_region`).
- `src/register-update.ts` + npm-Skript `register:update` (Spec:
  `RefreshRegister`/`RegisterMaintenance`):
  - Katalogseiten („Sachliche Suche", „Regionale Suche", „Kürzlich
    bereitgestellte Daten") per `src/http.ts` scannen (Rate-Limit!),
    Tabellendeskriptoren extrahieren (Titel, Thema, URL-Muster, Endpunktklasse,
    Regionen; Tags ggf. leer).
  - Diff gegen das Register: aktualisieren, hinzufügen, verschwundene Einträge
    als `missing` berichten (nicht löschen — Entfernung bleibt manuell).
  - `register.json` atomar schreiben; bei Änderungen automatisch committen
    (sprechende Message, Mention des Scan-Datums), ohne Änderungen kein Commit.
  - Fehlgeschlagener Scan: Register unangetastet, sprechende Fehlermeldung.
- **AK:** AK 4 — `tabellen_suchen("Schule")` findet `kr001302`,
  `tabellen_suchen("Bevölkerung")` findet `zr000101` (Unit-Test).
- **AK Updater:** Offline-Test gegen gespeicherte Katalogseiten (Fixtures
  `tests/fixtures/catalogue/`): aktualisiert/hinzugefügt/verschwunden korrekt,
  Register bei Scan-Fehler unverändert; ein manueller Live-Lauf gegen den Host
  dokumentiert das Ergebnis. Auto-Commit nur bei geändertem Register.

### Phase 4 — HTTP-Schicht (TlsHttpSource)
- GET mit Timeout 10 s, genau 1 Retry, sprechender User-Agent
  `tls-statistik-mcp-prototyp/0.1`, höchstens 1 Request/s gegen den Host
  (Serialisierung der Requests), Dekodierung gemäß Seiten-Encoding.
- **AK:** Konfigurierbare Werte entsprechen dem `config`-Block der Spec;
  Verhalten mit gelocktem Fake-Transport getestet (kein echter Host-Call in
  Unit-Tests); Encoding-Dekodierung anhand der Fixtures verifiziert (Umlaute
  intakt).

### Phase 5 — Parser (TablePageParser)
- Selektionsregel „Datentabelle = Tabelle mit Zeitraumspalte" gegen Fixture
  kr001302 entwickeln und im Code dokumentieren; separate Selektionsregel für
  TabAnzeige gegen Fixture zr000101.
- Umsetzung aller Parser-Invarianten der Spec: Spaltenbeschriftungen 1:1,
  Fußnoten/Erläuterungen als `hinweise`, Tausenderpunkte entfernen, Komma→Punkt,
  `-`/`.` → `null` + Kennzeichnung `gesperrt`, Schuljahre als String,
  `startjahr`/`endjahr`-Filter (Schuljahr nach Startjahr gemappt).
- **AK:** AK 1, 2, 3 — Fixture-Test kr001302 mit den erwarteten Werten
  (2023/24: 1231/126/192/565/348; 2024/25: 1287/116/235/573/363; 2010/11:
  877; 1997/98: 2135 Insgesamt), Summenprobe je Schuljahr als Assertion.

### Phase 6 — Cache
- TTL-Cache (Standard 24 h, konfigurierbar), Schlüssel aus URL + Region
  (+ Nutzerkennung, wenn der MCP-Client eine übermittelt). Invariante
  `CacheKeyUniqueness` der Spec beachten: kein zweiter Eintrag mit gleichem
  Schlüssel.
- Ohne Nutzerkennung: globaler Cache zulässig, im Code deutlich kommentieren,
  dass in Produktion auf user-scoped umgestellt werden MUSS
  (Spec-`@guarantee UserScopedCache`).
- **AK:** Unit-Tests: Treffer aus dem Cache, Ablauf nach TTL, unterschiedliche
  Nutzerkontexte bekommen unterschiedliche Einträge.

### Phase 7 — MCP-Server
- `src/server.ts`: stdio-Transport, beide Tools mit Parametern gemäß Brief;
  Pflichtfelder jeder `tabelle_abrufen`-Antwort: `quelle`, `abrufdatum`,
  `hinweise` (Spec-`@guarantee EveryResponseCitesSource`); `region`/`region_name`
  entfallen bei landesweiten Tabellen.
- Parameter- und Fehlerpfade (Spec-`@guarantee SpeakingErrors`): unbekannte
  `tabelle_id`, unbekannte `region`, Region angegeben für landesweite Tabelle /
  fehlend für Gebietstabelle, HTTP-Fehler, „Seitenstruktur geändert — Register
  prüfen".
- Leere Suchtreffer: klarer, sprechender Hinweis, kein Fehler
  (`@guarantee EmptySearchIsHintNotError`).
- **AK:** Tool-Signaturen im README; Fehlerpfade als Unit-Tests abgedeckt.

### Phase 8 — Test-Vollständigkeit & Live-Smoke
- AK 6: Parser-Test gegen zr000101-Fixture (Titel, Zeiträume, Plausibilität:
  Bevölkerung Thüringen 31.12.2023 in der Größenordnung 2,1–2,2 Mio.).
- AK 5: Live-Smoke-Test `tabelle_abrufen("kr001302", "67")` liefert dieselben
  Werte wie der Fixture-Test (manuell oder als markierter Live-Test, per Default
  übersprungen).
- **AK:** AK 1–7 des Briefs vollständig erfüllt; `npm test` grün.

### Phase 9 — README & Abschluss
- README: Konfiguration, Start für LibreChat (stdio), Beispielaufrufe,
  Abschnitt „URL-Verifikation" (Ergebnis von Phase 1), Umgang mit den
  Endpunktklassen, bekannte Abweichungen/Sonderfälle.
- Allium-Loop-Abschluss: Spec-`open question`s leer, Tests grün,
  `/weed`-Gegenprobe (Spec ↔ Code). Wenn Allium-CLI inzwischen installiert:
  Strukturcheck der Spec und Obligationen-Vergleich (`allium plan`) nachziehen.
- **AK:** AK 7 erfüllt; SESSIONS.md fortgeschrieben; Arbeit committet.

## Testmatrix (Brief ↔ Plan)

| Brief-AK | Test | Phase |
|---|---|---|
| 1 — Fixture kr001302 | `parser.test.ts` (offline) | 2, 5 |
| 2 — erwartete Werte | `parser.test.ts` | 5 |
| 3 — Summenprobe | `parser.test.ts` | 5 |
| 4 — tabellen_suchen | `tools.test.ts` | 3 |
| 5 — Live-Smoke | Live-Test (manuell/markiert) | 8 |
| 6 — Fixture zr000101 | `parser.test.ts` | 2, 8 |
| 7 — URL-Verifikation im README | README-Abschnitt | 1, 9 |

## Verbindliche Regeln für die Umsetzung

- Nicht an Test-Erwartungen drehen, um sie grün zu bekommen — wenn ein Test
  falsch erscheint, Spec prüfen (/tend) und klären.
- Höchstens 1 Request/s gegen statistik.thueringen.de, auch bei manueller
  Verifikation (Phase 1).
- Kein LLM-Aufruf, kein Embedding, kein Datenbankserver im Server
  (`@guarantee DeterministicWithoutLlm`).
- Spätere Ausbaustufen (Register-Updater, PDF-Berichte, GENESIS-Zweitquelle)
  bewusst NICHT bauen.
