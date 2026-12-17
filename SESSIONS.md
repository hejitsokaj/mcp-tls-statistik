# SESSIONS.md — tls-statistik (MCP-Server-Prototyp)

## Aktueller Stand

- Auftrag: Prototyp eines MCP-Servers „tls-statistik" (Register + Live-Abruf)
  für die Datentabellen des TLS auf statistik.thueringen.de — siehe
  `konzept-tls-mcp-prototyp-brief-für-vibe-code.md`.
- Referenz-Doku: Struktur/Phasen/Abnahmekriterien in `PLAN.md`; verhaltens-
  bezogene Spezifikation in `specs/tls-statistik.allium` (Allium v3);
  Setup/Konfiguration/Start in `README.md` (bewusst minimal), Funktionen
  in `TOOLS.md`, empirische Vorprüfungen in `verifikation-*.md`.
- Status: **Implementierung abgeschlossen (Plan-Phasen 0–9 + Delta D0–D6).**
  - TypeScript + `@modelcontextprotocol/sdk` (stdio), Werkzeuge
    `tabellen_suchen` (OR-Suche, gerankt) und `tabelle_abrufen` mit
    Typ-Erkennung (src/tools.ts, src/server.ts).
  - Register `register.json`: 987 Einträge; Pflege per
    `npm run register:update` (CLI-Scan der Katalogseiten, Diff, Auto-Commit).
  - HTTP-Schicht mit Timeout/Retry/Rate-Limit/Windows-1252-Dekodierung
    (src/http.ts); Parser mit ehrlicher Klassifizierung
    zeitreihe/querschnitt/blocktabelle/matrix/unbekannt (src/parser.ts);
    TTL-Cache, user-scoped vorbereitet (src/cache.ts).
  - Delta-Stichprobentest (D0–D6) umgesetzt und live akzeptiert:
    Live-Smoke grün, 20er-Stichprobe mit
    19 ok / 1 ehrlich nicht_unterstuetzt / 0 Fehler — alle drei
    Abnahmekriterien der Delta-Spec erfüllt (sample-abrufe.json).
  - /propagate erledigt: 74/74 Offline-Tests, alle 100 Test-Obligations
    aus `allium plan` per `// obligation: <id>`-Marker an Tests gebunden
    (Abdeckung maschinell prüfbar via grep + comm, s. Protokoll 2026-12-15).
  - URL-Verifikation abgeschlossen (dokumentiert in
    `verifikation-url-endpunkte.md`, ehemals README-Abschnitt):
    beide Endpunktklassen bestätigt, portrait.asp ohne Zusatzparameter,
    TabAnzeige ohne `||`; Abweichung: dritte Klasse Portrait-Zeitreihe.asp
    (übersprungen und berichtet); Katalog-Links in <NOSCRIPT>-Blöcken
    (Scan mit scriptingEnabled: false); Regionale Suche JS-basiert (nicht
    scrapebar); Encoding iso-8859-1 deklariert, dekodiert als Windows-1252.
- Getroffene Entscheidungen: TypeScript statt Python; Spec-Inhalte Englisch;
  Register-Update als CLI-Befehl mit Auto-Commit bei Änderungen.
- **Delta 2 „Zeitwahl & Ansichten" umgesetzt und live akzeptiert** (Spec
  /tend → Code → Tests → Live):
  - Register angereichert: je Tabelle `zeitwahl` (modus/default/codes aus
    der Optionsliste der Seite), `hat_portrait`, `portrait_jahre`
    (ListeJahre); Regionen-Maps nach TLS-Nummerierung (per Wertabgleich,
    nicht AGS). Neuer Befehl `npm run register:anreichern` (Live-Scan).
  - `tabelle_abrufen`: ohne `region` sachliche Ansicht (TabAnzeige) mit
    optionaler Zeitwahl `jahr`/`monat`/`vierteljahr` (validiert gegen die
    Register-Zeitwahl, sprechende Fehler, kein stiller Zeit-Rückfall);
    Antwort nennt `zeitraum` (Label 1:1); mit `region` Regionalansicht
    (portrait.asp, ganze Reihe). Cache-Schlüssel inkl. gewählter Zeit.
  - `tabellen_suchen`: Treffer um `hat_regional`/`zeitmodus` ergänzt.
  - Tests: 97 Offline-Tests grün, 111/111 Plan-Obligations per Marker
    abgedeckt, Live-Smoke grün; MCP-Live-Akzeptanz (16 Checks) grün
    (Default-Zeitraum, jahr-Wahl se-Code Gotha 1261, Regionalansicht
    1231/1287, Fehlerfälle, Schema, Such-Hit-Felder).
- Allium-CLI (v3.10.0) ist installiert; erster Strukturcheck (weed) erledigt:
  Spec validiert, ALP-30-Deklarationen nachgezogen (Set<…>-Kardinalitäten,
  RegisterEntry/CacheEntry statt Plural-Kollektionen). Verbleibende 3
  Warnungen sind naturgegeben (externe Akteure ohne governing Spec;
  Value `Catalogue` nur dokumentarisch).
- **Delta 4a „SumRowsPreserved" umgesetzt und live akzeptiert** (Spec /tend →
  Code → Tests → Live): Summen-/Teilsummenzeilen (Zeilen-Layout) und
  -spalten (transponiert) kippen die Klassifikation nicht, Label 1:1
  (mr000701-Altjahr jetzt zeitreihe/ok mit „Insgesamt 2023" = 3 267;
  119 Offline-Tests, 115/115 Obligations, Live-Smoke grün). Offen: Delta 4b
  (Portrait-Zeitreihe.asp-Integration) und Parser-Straffung zr000501 —
  vorgeschlagen, noch nicht beauftragt.
- **Delta 4b „Portrait-Zeitreihe.asp-Integration" umgesetzt und live
  akzeptiert** (Spec /tend → Code → Tests → Live-Registerläufe): dritte
  Endpunkt-Klasse `portrait_zeitreihe`; Parser-Guard gegen Vollsdatum-Kopf-
  zellen (zr000501-PTZ bleibt ehrlich unbekannt statt „region: Milchkühe");
  register:update nimmt PTZ-Tabellen auf (106 neue Einträge mit
  `url_muster_alternativ`), register:anreichern probt je Tabelle beide
  Endpunkte (HonestEndpointChoice) — 17/106 auf PTZ gewählt, 89 bleiben
  TabAnzeige-Default; Register jetzt 1 093 Einträge. 134 Offline-Tests,
  117/117 Obligations, Live-Smoke (zr001301 PTZ ok/30 Jahre, zr000501
  ehrlich) + Live-End-to-End über das echte Register grün. Siehe
  verifikation-portrait-zeitreihe.md (Addendum) und PLAN.md (G0–G4).
- **PromptFoo-Evaluation läuft** (`evals/promptfoo/`, 20 Tests, Tiefe-Analyse-
  Klasse): promptfoo 0.128 mit eigenem Agenten-Loop `agent.mjs` (exec-Provider;
  Mistral OpenAI-kompatibel ↔ MCP-Server stdio, max. 12 Runden, Grader
  openai:chat:mistral-small-latest gegen api.mistral.ai). Repeat-3-Läufe:
  mistral-large-latest 53/60 (88 %), deepseek-v4-1-flash-1017 (Mistral
  Cloud) 46/60 (77 %), mistral-small-latest 10/20 (agentisch zu schwach).
  Fail-Muster der DeepSeek-Läufe überwiegend deterministisch: Zeitwahl
  nicht genutzt, falsche mr/vr-Variante gewählt, Tabellen-ID nicht genannt
  → Server-Seite-Hebel, siehe unten „Server-Hebel aus der Evaluation“.
- **Server-Hebel aus der Evaluation umgesetzt** (Spec /tend → Code → Tests,
  @guarantee PeriodChoiceHint + SearchRegister-Guidance): `tabelle_abrufen`
  hängt Antworten mit Seiten-Default-Zeit einen Hinweis an `hinweise` an
  (sachlich: Parameter `jahr`[/`monat`/`vierteljahr`] + verfügbare
  Jahresspanne; regional bei `regional_jahrwahl`: rollierendes Fenster +
  verfügbare Jahre; nie im Cache-Payload gespeichert, auch im Cache-Pfad
  angefügt); `tabellen_suchen`-`hinweis` nennt die Zeitgranularitäts-Legende
  (mr/km monatlich, vr/kv vierteljährlich, zr/kr jährlich) und verweist auf
  `zeitmodus`; Tool-Beschreibungen in server.ts geschärft (u. a. UND→ODR-
  Fix im `thema`-Parameter, Default-Zeitraum-Semantik prominent). 144
  Offline-Tests, 118/118 Obligations.
- Hinweis: In diesem Repo besteht die Pflicht, SESSIONS.md zu Session-Beginn
  zu lesen und bei substanziellen Änderungen fortzuschreiben (Protokoll unten,
  Append-only).

## Protokoll

### 2026-12-18 — README auf das Absolute Minimum verschlankt; URL-Verifikation nach verifikation-url-endpunkte.md ausgelagert
- Nutzerauftrag: README so anpassen, dass nur die absolut minimalsten
  Informationen darin stehen (nach register:update + register:anreichern,
  die auto-committet durchliefen: 1 093 Einträge geprüft/angereichert;
  mr000802 trägt weiter den generischen Titel „Ergebnisse insgesamt").
- Neu: README nur noch Was-ist-das (2 Sätze), Setup, LibreChat-Start,
  Env-Tabelle (4 Variablen), Cache-Hinweis, Doku-Links (TOOLS.md, Spec,
  PLAN.md, SESSIONS.md, verifikation-*.md, evals/). Entfernt: Beispiel-
  aufrufe (in TOOLS.md), Register-/Befehlsdetails (in TOOLS.md + Spec),
  Regions-Nummerierung (in verifikation-portrait-ansichten.md), Tests- und
  Struktur-Abschnitte (npm test reicht), Ausbaustufen (in PLAN.md).
- Der URL-Verifikations-Block (Ergebnis der Vorprüfung 2026-12-14) ist
  unverändert in die neue Datei verifikation-url-endpunkte.md umgezogen —
  kein Informationsverlust. Aktive Verweise in „Aktueller Stand" umgebogen;
  historische Erwähnungen (Brief, Delta-Specs, PLAN-Protokoll) unverändert.

### 2026-12-18 — GT-Nachprüfung + Agenten-Zitierpflicht: mistral-large 60/60 (100 %), DeepSeek 47/60 — Restfails sind echte Modellfehler
- Nutzerauftrag: nt001801-GT nachprüfen, Agenten-Prompt um Tabellen-ID-
  Zitierpflicht ergänzen, Folge-Läufe.
- GT-Nachprüfung (live mit Server-Werkzeug): **nt001801-GT korrekt** —
  Default 2025 liefert „A-S Gesamtwirtschaft" 4.375 € (zeitraum 2025); die
  Frage war mehrdeutig („durchschnittliche Bruttomonatsverdienste"
  spiegelt die nm-Familie, Default 2021) → Frage präzisiert auf
  „Jahresdurchschnitt 2025" (Asserts unverändert: nt001801 + 4.375 + Ebene).
  **lm000805 liefert denselben Tourismuswert** (257.240 Ankünfte Dez 2023,
  live verifiziert) → mr000802-Regex um lm000805 erweitert (kein
  Schwächen: GT-Wert bleibt). kr001607-GT korrekt (30.570 €); DeepSeeks
  62.894 ist die Spalte „Steuerpflichtige" (Anzahl) — echter Modellfehler.
  vr001801-Frage bewusst unverändert (testet Variantenwahl).
- Harness: agent.mjs bekommt einen System-Prompt (Statistik-Assistent,
  deutsch, Pflicht: Tabellen-ID(s) + Zeitraum zitieren); README ergänzt.
- Ergebnis r2 (20 Tests × 3): **mistral-large-latest 60/60 (100 %), 0
  instabile Gruppen** (vorher 55/60); deepseek-v4-1-flash-1017 47/60 (78 %)
  mit verschobenem Profil: vr001801 0→3/3, nt001801 1→3/3, Zuzuege 2→3/3;
  neu/bleibend: kr001607 0/3 (Spaltenverwechslung), Tourismus 2/3
  (Übernachtungen- statt Ankünfte-Spalte), Viehbestand 1/3, Analyse-Klasse
  0/3 (Top-3-Prozente weichen ab, kr000102 nicht zitiert) — alles
  Modellfehler, keine Server-Defekte; die Server-Hebel sind für DeepSeek
  ausgereizt. Ergebnisse: ergebnisse-large-r2.json bzw.
  ergebnisse-deepseek-v4-1-flash-1017-r2.json (gitignored).
- Offen: mr000802 trägt noch den generischen Titel „Ergebnisse insgesamt"
  (Titel-Anreicherung hat ihn nicht erkannt) — Kandidat für die nächste
  register:anreichern-Iteration (Generika-Liste um solche Fälle erweitern).

### 2026-12-18 — Repeat-Läufe nach den Hebeln: mistral-large 55/60 (92 %), DeepSeek 47/60 (78 %) — Zielklasse eliminiert
- Nutzerauftrag: Beide Hebel umsetzen, dann Repeat-Lauf mit beiden Modellen.
- Ergebnis (je 20 Tests × 3, gegen den neuen Server mit PeriodChoiceHint,
  Granularitäts-Legende und geschärften Beschreibungen):
  - mistral-large-latest: **55/60 (91,7 %)**, vorher 53/60 (88 %) —
    kr001607 2/3→3/3, Bevölkerungsrückgang 1/3→3/3, Tourismus 0/3→1/3;
    Zuzuege Erfurt 3→2 (Rubrik verlangt Aufteilung m/w, nur Summe genannt),
    nt001801 3→2.
  - deepseek-v4-1-flash-1017: **47/60 (78,3 %)**, vorher 46/60 (77 %) —
    **Zeitbereich-Test 0/3→3/3** (exakt die Zielklasse „Zeitwahl nicht
    genutzt", Hebel 1 voll wirksam), kr001607 0/3→2/3; Analyse-Klasse teils
    -1 (Rauschen). Ergebnisse in ergebnisse-large-hebel.json bzw.
    ergebnisse-deepseek-v4-1-flash-1017-hebel.json (gitignored).
- Verbleibende Fail-Klassen (beobachtet in beiden Modellen, nächste Hebel):
  (a) falsche Tabellenvariante in Familien — Tourismus mr000802 wird durch
  lm000805/km000802 ersetzt, Verdienste nt001801 durch Quartalsdaten
  (3.516 € Q4-2021 statt GT 4.375 € 2025, in beiden Modellen identisch —
  GT für nt001801 nachprüfen!); (b) Tabellen-ID im Output nicht genannt bei
  assert-contains-Checks (zr000104, kr000511, kr000102) — Hebel wäre ein
  Agenten-Prompt-Zusatz „verwendete Tabellen-IDs zitieren" in agent.mjs;
  (c) Zuzuege Erfurt: rubric verlangt Aufteilung m/w — Antwort enthält nur
  die Summe (Antwortqualität, kein Server-Fehler).

### 2026-12-18 — Server-Hebel aus der PromptFoo-Evaluation umgesetzt (PeriodChoiceHint, Granularitäts-Legende, Beschreibungs-Schärfung)
- Nutzerauftrag: Beide Hebel (Zeitwahl-Hinweis, Suchranking/Beschreibung bei
  Zeitvarianten) umsetzen, alle Tool-Beschreibungen in server.ts prüfen und
  schärfen; danach Repeat-Läufe mit beiden Modellen. **Erledigt, siehe
  Eintrag oben (55/60 bzw. 47/60).**
- Spec (/tend): neues `@guarantee PeriodChoiceHint` auf ServedTable (Antwort
  mit Default-Zeit nennt in notes die Wahl-Parameter und verfügbaren
  Zeiträume; explizite Wahl und Tabellen ohne Wahl: kein Hinweis);
  SearchRegister-Guidance erweitert (hinweis nennt mr/km, vr/kv, zr/kr-
  Konventionen und `zeitmodus` als autoritative Angabe). allium check und
  analyse: 0 Findings; plan: 118 Obligations (neu:
  surface-guarantee.ServedTable.PeriodChoiceHint, per Marker abgedeckt).
- Code (src/tools.ts): `periodChoiceHint`/`withPeriodHint` — Live- und
  Cache-Pfad hängen den Hinweis je Antwort an (nie im Cache-Payload);
  `tabellenSuchen`-hinweis mit Granularitäts-Legende. src/server.ts:
  Beschreibungen geschärft, u. a. echten Bug behoben — `thema`-Parameter
  beschrieb noch „UND-verknüpft“, obwohl die Suche ODER ist.
- Tests: 6 neue (Live-Pfad-Hinweis, explizite Wahl ohne Hinweis, regional
  mit/ohne Jahreswahl, Zeitmodus keine, Cache-Pfad ohne Zweitabruf,
  Granularitäts-Legende) — 144 Offline-Tests grün, 118/118 Obligations.
  TOOLS.md im selben Commit aktualisiert. Open: Repeat-Läufe mit beiden
  Modellen gegen den neuen Server (ergebnis-offen).

### 2026-12-18 — Suite-Lauf deepseek-v4-1-flash-1017 (--repeat 3): 46/60 (77 %), Muster der Fails deterministisch
- Nutzerauftrag: Vergleichslauf mit dem auf Mistral Cloud gehosteten DeepSeek
  V4.1 Flash (Modell-ID `deepseek-v4-1-flash-1017`), `--repeat 3`, Ergebnis
  in `evals/promptfoo/ergebnisse-deepseek-v4-1-flash-1017.json` (gitignored).
- Ergebnis: **46/60 PASS (76,7 %), 14 Fail, 0 Errors**, Dauer 2m41s
  (Konkurrenz 4), Latenz Median 7 s / Max 23 s je Test. Grader-Kosten
  (mistral-small): 132k Tokens. Vergleich: mistral-large-latest 53/60
  (88 %), mistral-small-latest 10/20.
- Fail-Muster (wichtig: überwiegend **deterministisch**, 3/3 identisch, kein
  Zufallsrauschen): (a) *Zeitwahl nicht genutzt* — Zeitbereich-Test holte nur
  Default (ab 2025) statt Jahreswahl 2023/2024 über Regionalansicht (0/3);
  (b) *falsche Tabellenvariante gewählt* — nt001801-Wert 2024 statt 2025
  (1/3), vr001801 durch MR001801 (monatlich) ersetzt (0/3), kr001607-Wert
  62.894 statt 30.570 € (0/3, konsistent falsch); (c) *Tabellen-ID im Output
  nicht genannt* bei assert-contains-Checks (zr000104, kr000102, je 2/3).
- Lichtseiten: DeepSeek schlägt mistral-large bei „Tourismus mr000802“
  (2/3 vs. 0/3) und „Bevölkerungsrückgang Top 3“ (2/3 vs. 1/3); Robustheit-,
  Discovery- und Einheiten-Tests komplett grün.
- Einordnung: klar über mistral-small, unter mistral-large; Preis
  0,30/1,20 $/Mio (Peak). Die deterministischen Fehler (Zeitwahl-Hinweis im
  Tool-Output, Suchranking mr/km/vr-Varianten) sind Hebel für Server-Seite,
  nicht für das Modell — Kandidaten für nächste Suite-/Tool-Iteration.

### 2026-12-18 — Modellrecherche: DeepSeek V4.1 Flash ist auf Mistral Cloud gehostet
- Nutzerfrage: „Was ist mit deepseek v4.1 flash mistral hosted?" (Fortsetzung
  der Suche nach einem Qwen3.8-Flash-Next-Pendanten für den Statistik-Agenten).
- Ergebnis: Mistral Cloud hostet DeepSeek V4.1 Flash unter der Modell-ID
  `deepseek-v4-1-flash-1017` (docs.mistral.ai/models/deepseek-v4-flash-1017).
  DeepSeek V4.1 Flash (Release 14.12.2026): MoE 552B total, 8B aktiv (Input)/
  16B (Output), MIT-Lizenz; Peak-Preis 0,30/1,20 $/Mio In/Out (Off-Peak
  0,15/0,60 $; Cached Input 0,003–0,01 $). Artificial-Analysis-Intelligence-
  Index 41, Terminal-Bench 4.1: 61,1 — agentisch/intelligent deutlich über
  Qwen3.8-Flash-Next (AAII ~28, Toolathlon 73,5, 0,15/0,47 $), preislich
  etwas darüber.
- Konsequenz: Ein Suite-Lauf ist ohne Codeänderung möglich:
  `TLS_PF_MODEL=deepseek-v4-1-flash-1017 npx promptfoo eval` (Agent
  evals/promptfoo/agent.mjs ist modellagnostisch, läuft gegen api.mistral.ai,
  filtert Thinking-Blöcke). Noch nicht durchgeführt.

### 2026-12-18 — Provider-Label modellneutral; Modellfrage (Qwen3.8-Flash-Next-Pendant)
- Nutzerhinweis: Die promptfoo-Spalte nannte „Mistral Small" obwohl mistral-
  large lief — Ursache war das statische Provider-Label. Fix: Label jetzt
  komplett modellneutral („tls-statistik (Agenten-Loop)"); das Modell wird je
  Lauf über TLS_PF_MODEL gesetzt und (a) im stderr-Trace des Agenten
  ([trace] Modell: …), (b) im Ergebnis-Dateinamen dokumentiert (Konvention
  in evals/promptfoo/README.md). agent.mjs loggt das Modell jetzt mit.
- Recherche (Dez 2026): Mistral-Portfolio — mistral-small-latest (Small 4,
  ~0,10 $/Mio Output) ist preislich unter Qwen3.8-Flash-Next (0,15/0,47 $)
  und in unseren Läufen agentisch schwächer (10/20); mistral-medium-latest
  (Medium 3.5) ist der agentic-Default, aber teurer. Mistral Cloud hostet
  inzwischen Z.AI-GLM-Modelle (zai-glm-5-4: 1,40/4,40 $/Mio, 1M Kontext) —
  Flagship-Niveau, über Flash-Next. Ein exaktes Flash-Next-Pendant gibt es
  weder bei Mistral noch als Z.AI-auf-Mistral; empirische Abklärung über
  einen Suite-Lauf mit TLS_PF_MODEL empfohlen (Agent filtert Thinking bereits).

### 2026-12-18 — Repeat-Lauf (--repeat 3, mistral-large): 53/60, zwei Suite-Defekte gefunden und behoben
- Nutzerauftrag: Varianzquantifizierung mit --repeat 3 anstoßen.
- Ergebnis: 53/60 PASS (88 %), 0 Fehler, ~10 min; 16/20 Tests stabil 3/3.
  Register-Titel-Fix bestätigt: Bauhauptgewerbe 0/3 → 3/3. Echte
  Modellvarianz: Steuern 2/3 (falsche Spalte), Wanderungssaldo 2/3 (ID
  vergessen), Tourismus 2/3 (Quellenwahl).
- Zwei Suite-Defekte durch den Repeat sichtbar geworden (beide gefixt und
  per repeat-3-Verifikationslauf bestätigt): (1) Tourismus-Regex
  [MmKk][Rr]000802 konnte km000802 nie matchen (zweiter Buchstabe „m") —
  alle 3 korrekten Antworten (257 240 via km000802) falsch gewertet; jetzt
  [MmKk][MmRr]000802, Verifikation 2/3. (2) Analyse-Top-3-Frage ohne
  Zeitfenster, Rubrik aber 2014→2024 — Modell verglich legitim ab 1994
  (−26 %); Fenster gepinnt, Verifikation 3/3. Bereinigte Quote ~57/60
  (95 %).
- Provider-Label neutralisiert (Modell via TLS_PF_MODEL schaltbar).
- Fazit: --repeat 3 gegen ein starkes Modell ist das richtige Laufregime;
  Einzelhochläufe sind zu verrauscht für Aussagen über Einzelfälle.

### 2026-12-18 — Register-Titel-Anreicherung + PromptFoo-Analyseklasse „Tiefe" (20 Tests)
- Nutzerauftrag: nächster Schritt = Tiefe (analytische Mehrschritt-Fragen mit
  stärkerem Modell) + vorab der Register-Titelfix aus der Evaluation.
- **Titelfix (Spec-first):** EnrichRegister-Guidance erweitert (generische
  Katalog-Linktexte → h1 der Tabellen-Seite, nie geraten);
  register-anreichern um istGenerischerTitel/extrahiereSeitentitel/titelScans
  ergänzt; Bootstrap scripts/titel-anreicherung.mts ersetzt 73/75 generische
  Titel (Commit 8f5c3c9) — km000612 heißt jetzt „Bauhauptgewerbe - Monatsdaten
  nach Kreisen ab 2018 in Thüringen" und ist über die Themensuche
  auffindbar. 4 neue Tests, 138 Offline-Tests grün, 117/117 Obligations.
- **Analyseklasse (Tiefe):** 3 Mehrschritt-Tests (kr000102-Querschnitte
  2014/2024, Top-3-%-Rückgang, kr001302 Eichsfeld vs. Thüringen) mit per
  Live-Sonde berechneter Ground Truth (Unstrut-Hainich −9,0 % vor
  Saalfeld-Rudolstadt −8,7 % und Greiz −7,6 %; Schulabgänger ohne
  Hauptschulabschluss: Eichsfeld 46→77, Thüringen 1 118→2 270). Suite jetzt
  7 Prompts/20 Tests.
- **Ergebnisse:** mistral-large-latest 17/20 (Analyse: 2/3 — Bevölkerungs-
  übersicht und Schulabgängervergleich sauber; Top-3 scheitert am
  12-Runden-Budget: iteriert Einzelabrufe statt 2 Querschnitte —
  Effizienzbefund), mistral-small-latest 10/20 (findet kr000102 nicht,
  weicht ehrlich auf kr000108/109 mit 2011→2023 aus). Der
  Schulabgängervergleich gelang beiden Modellen.
- Doku: evals/promptfoo/README.md (Analyseklasse + Ergebnisse), TOOLS.md
  (Titel-Anreicherung).

### 2026-12-18 — PromptFoo-Evaluation aufgesetzt und erste volle Läufe (Mistral small/large)
- Nutzerauftrag: installiertes promptfoo für den MCP-Server durchlaufen lassen.
- **PromptFoo-Realität 0.128 (verifiziert gegen Source/Doku):** nativer
  mistral:-Provider unterstützt config.mcp nicht; openai:chat-Provider führt
  je Test nur EINE Tool-Runde aus (Tool-Ergebnis wird zur „Antwort");
  mistral-large-latest ist Reasoning (content = Thinking-Blöcke) und bricht
  llm-rubric-Grading; promptfoo-regex kennt keine (?i)-Flags (JS-RegExp ohne
  Flags); exec-Provider: cwd = Config-Verzeichnis, Prompt als argv[2];
  file://-Prompts bekommen Pfad-IDs — Test-Referenzen brauchen Mapping-Form
  mit expliziten IDs.
- Lösung: **exec-Provider `agent.mjs`** — eigener Agenten-Loop (MCP-SDK-Client
  ↔ dist/server.js, Mistral-API per fetch, Temperature 0, max. 12 Runden,
  Thinking-Blöcke gefiltert; Antwort stdout, Tool-Trace stderr). Grader:
  openai:chat:mistral-small-latest mit apiBaseUrl api.mistral.ai/v1. Key
  (Nutzer-Datei ~/.mistral_api_key, niemals im Repo) wird nur zur Laufzeit
  als OPENAI_API_KEY injiziert; ergebnisse*.json per .gitignore ausgenommen.
- Suite-Bereinigungen (kein Weakening): Zahl-Assertions regex statt icontains
  (deutsche Tausenderpunkte: 3.999 vs. 3999 — Antworten waren korrekt);
  Alternativtabellen mit identischem Ground Truth akzeptiert (kr000701/
  mr000701, km000802/mr000802, gg000106/kr000106, Viehbestand kt000501 ODER
  kr000511-2007 — Register hat sich seit Suitte-Bau erweitert).
- **Ergebnisse (je 17 Tests):** mistral-large-latest 13–14 PASS,
  mistral-small-latest 7–9 PASS; hohe Lauf-zu-Lauf-Varianz (Agentenpfade
  nicht deterministisch). **Server-Fazit: Fachlichkeit unauffällig** — alle
  Fehler sind Modellschicht (falsche Treffer-Wahl, Spaltenverwechslung,
  Strategieabbruch). Ehrlichkeitstests (2030-Fehler, Discovery, matrix-
  Extrakt, nt-Querschnitt, Viehbestand-Zeitraum) bestätigen Serververhalten.
- **Register-Befund:** km000612 hat generischen Titel „Ergebnisse nach
  Kreisen" → über „Bauhauptgewerbe" nicht auffindbar (nur über Thema
  „Baugewerbe"); beide Modelle fielen ehrlich auf KV000630 zurück.
  Verbesserungskandidat: Titel aus Katalogkontext anreichern.
- Doku: evals/promptfoo/README.md (Architektur, Setup, Ergebnisbericht),
  prompts/*.txt entfernt (Prompts jetzt inline mit IDs — file://-Pfad-IDs
  sind in promptfoo 0.128 nicht stabil referenzierbar).

### 2026-12-18 — Delta 4b umgesetzt: Portrait-Zeitreihe.asp-Integration (106 Tabellen, 17 PTZ-gewählt)
- Nutzerauftrag: Delta 4b (PTZ-Integration) mit /allium Spec-first durchführen.
- Spec (/tend): `enum Endpoint` +`portrait_zeitreihe` (Klasse C, Kommentar);
  TableDescriptor/RegisterEntry +`alternative_url_pattern` (JSON
  `url_muster_alternativ`); RefreshRegister: PTZ-Links erzeugen Deskriptoren
  (url_pattern = konstruierte TabAnzeige-URL als Default, PTZ-URL als
  Alternative) statt Überspringen; HonestClassification Regel 4: Vollsdatum-
  Kopfzellen blockieren querschnitt; RegisterMaintenance provides
  +`EnrichRegister`, neue `@guarantee HonestEndpointChoice`. `allium
  check`/`analyse`: 0 Findings; 117 Plan-Obligations (vorher 115).
- Parser: `isDateCell()` („3. Mai 2008“/„03.05.2008“) + `headDateCells`;
  Regel 4 greift nicht bei ≥2 Vollsdatum-Kopfzellen — zr000501 via PTZ bleibt
  ehrlich unbekannt/nicht_unterstuetzt mit Extrakt (vorher querschnitt/ok
  mit „region: Milchkühe", siehe Verifikations-Befund 1).
- register-update: PTZ-Branch erzeugt Deskriptoren (endpoint tab_anzeige,
  url_pattern TabAnzeige-Default, alternative_url_pattern PTZ-URL); Merge
  trägt fehlende Alternativen nach (auch bei bestehenden Einträgen);
  Catalogue ohne `skipped`; Bericht nennt PTZ-Neuaufnahmen.
- register-anreichern: Endpunkt-Probe je Eintrag mit Alternative — beide
  URLs abrufen + parsen, `waehleEndpunkt` (rein, idempotent,
  selbstkorrigierend): PTZ nur bei strikt besserem Rang (ok >
  nicht_unterstuetzt > fehler/Abruffehler; unter ok mehr Zeilen);
  Gleichstand → TabAnzeige-Default; portrait-Endpunkt-Einträge nie umgewählt;
  zeitwahl von der gewählten Seite (PTZ: modus keine).
- Tests (/propagate-Stil): parser.test.ts (Regel-4-Guard, zr000501/zr001301-
  PTZ-Fixtures — Roh-Dateien aus der Sonde waren UTF-8, nach CP1252
  re-codiert), register-anreichern.test.ts (Rang, Wahl, Idempotenz, modus
  keine), register-update.test.ts (PTZ-Deskriptor/Eintrag, kein skipped),
  tools.test.ts (PTZ-Abruf ok + jahr → sprechender Fehler), obligations.test
  (skipped entfernt). 134 Offline-Tests grün, 117/117 Obligations.
- Live: register:update — 106 PTZ-Tabellen aufgenommen (Commit 2475e15; 24
  „verschwunden" durch 5 Katalog-Timeouts, bleiben unangetastet);
  register:anreichern — 1093/1093, **17 Endpunktwechsel zu PTZ** (u. a.
  zr001301 Theater, zr001302 Museen, zr001401/02 Krankenhäuser, VGR zr0020xx,
  mr000101, vr00033x/vr001802; Commit 101b823); Live-Smoke neu: zr001301-PTZ
  live ok/30 Jahre 1994–2023, zr000501-PTZ live ehrlich unbekannt; Live-
  End-to-End tabelle_abrufen("zr001301") über echtes Register → PTZ-URL.
- Doku: TOOLS.md (PTZ-Endpunkt, Stichtags-Raster, update/anreichern),
  README (Scan-Grenzen, URL-Verifikation Abweichung C), PLAN.md (Delta 4b
  G0–G4), verifikation-portrait-zeitreihe.md (Addendum mit Live-Zahlen).
- Offen: PromptFoo-Erstlauf; die 24 „verschwunden“ gemeldeten Einträge bei
  nächster Gelegenheit gegenprüfen (Katalog-Timeouts, vermutlich
  Serverlast).

### 2026-12-18 — Delta 4a umgesetzt: SumRowsPreserved (Summenzeilen/-spalten) — mr000701-Altjahr konfektioniert
- Nutzervorgabe: Summen-/Teilsummenzeilen kommen in TLS-Tabellen regelmäßig
  vor; die Spec darf dort nicht restriktiv sein (Tabanzeige: Zeilen,
  Portrait: Spalten wertgebend, Parser flexibel).
- Spec: `@invariant SumRowsPreserved` im TablePageParser-Contract ergänzt
  (Summenzeilen/-spalten kippen die Klassifikation nicht, Label 1:1);
  `HonestClassification` Regel 2 verweist darauf. `allium check` 0 Findings.
- Code (src/parser.ts): `isSummenLabel()` (insgesamt|summe|zusammen|gesamt);
  `headValueCells` (Zeit- ODER Summenzellen) in `analyze()`; Klassifikation
  Regel 2b (Zeilen-Layout) akzeptiert Summenzeilen als passable col0-Einträge;
  Regel 2a (transponiert) zählt Summenspalten als Perioden mit (verhindert
  Verschiebe-Missalignment); `konfektioniereZeitreihe` übernimmt Summenzeilen
  mit Label 1:1 bzw. Summenspalten als Periode.
- **Stolperfalle (wieder bestätigt):** Der Regex-Fix scheiterte zweimal an
  Shell-/Python-Escaping — in der Datei stand `\\s` (doppelt) und statt `\b`
  ein echtes Backspace-Steuerzeichen (0x08). Sichtbar erst mit
  `sed -n '78p' | cat -A` (`^H`). Behoben mit Python-Skript via write_file
  und `chr()`-Bauten; verifiziert per cat -A. Merkregel für Regex-Patches:
  write_file + python -X utf8 + cat -A-Verifikation, nie bash-Heredoc.
- Tests: tools.test.ts — mr000701-Positivtest (zeitreihe/ok, 13 Zeilen,
  „Insgesamt 2023" = 3267) statt des alten Extrakt-Fallback-Tests
  (mr000701 ist jetzt konfektionierbar); Extrakt-Pfad bei expliziter Zeit
  neu abgedeckt via nt000420 jahr=2018 (matrix + Extrakt + quelle mit
  zeit-Parameter). parser.test.ts — Delta-4a-Block: Fixture mr000701,
  Summenzeile 1:1, synthetische transponierte Tabelle mit Insgesamt-Spalte.
  Live-Smoke ergänzt: mr000701 jahr=2023 gegen die echte Seite → grün.
  Offline 119/119, Obligations 115/115 (beide Richtungen, comm leer).
- PromptFoo: mr000701-Testfall umgebaut — erwartet jetzt die Jahressumme
  3 267 aus der Insgesamt-Zeile (Rubrik + icontains mr000701, single_fact);
  evals/README-Tabelle und Delta-4a-Korrekturhinweis aktualisiert.
- TOOLS.md: Verhalten bei typ=zeitreihe um Summenzeilen/-spalten ergänzt.
- Offen: Delta 4b/c aus der PTZ-Untersuchung (Portrait-Zeitreihe.asp-
  Integration, Parser-Straffung zr000501) — vorgeschlagen, noch nicht
  beauftragt; Delta-4a-Abschnitt in PLAN.md optional.

### 2026-12-18 — mr000701-Ursachenanalyse: NICHT jahresabhängiges Rendering — Summenzeile kippt Klassifikation
- Nutzerverständnisfrage: Warum ändert sich mr000701 je Jahreszahl? Empirische
  Antwort (Diff 2026 vs. 2023/2025, Kopf- und Datenzeilen): Die Quelle rendert
  **immer identisch** — derselbe 4-Zeilen-Hierarchiekopf (Gruppe→Subgruppe→
  Merkmal→Einheit, col/rowspan), dieselben 10 Spalten, dieselbe Zeitspalte.
  **Einziger Unterschied: abgeschlossene Jahre haben zusätzlich eine
  „Insgesamt {Jahr}"-Summenzeile am Ende** (2023: 18 tr = 12 Monate +
  Insgesamt; 2026 laufend: 14 tr = Jan–Sep ohne Summe).
- Klassifikationsregel zeitreihe (Regel 2b) verlangt EINDEUTIGE Zeitschlüssel
  in der ersten Spalte für ALLE Zeilen; die Insgesamt-Zeile verletzt das →
  ganze Tabelle fällt auf unbekannt (ehrlich, aber Info-Verlust über Extrakt
  nur). 2026 parst also NUR, weil das Jahr noch läuft!
- **Operationeller Hinweis: Im Januar 2027 kippt auch 2026 auf unbekannt** —
  die Konfektionierbarkeit des Defaults von mr-Tabellen ist vergänglich.
- Fix-Vorschlag (Delta-4-Punkt): genau EINE abschließende „Insgesamt"-Zeile
  tolerieren und als Zeile mit zeitraum-Label 1:1 konfektionieren („Insgesamt
  2023"); Spec: DimensionSchema-Regel um Summenzeilen-Blackbox erweitern.
  Alternativ Summenzeile in hinweise erwähnen. Noch nicht umgesetzt.
- Übrigens: Der 4-Zeilen-Hierarchiekopf wird vom flattenHead OHNE Einheiten-
  Probleme abgerollt (2026-Labels sauber) — der Kopf ist NICHT das Problem,
  nur die Summenzeile. (Korrigiert damit auch meine frühere Formulierung
  „hierarchischer Matrixkopf" als Ursache — er ist bei BEIDEN Jahren da.)

### 2026-12-18 — Nutzer-Widerspruch mr000701 bestätigt (Server-Bug gefixt) + Portrait-Zeitreihe-Sonden
- **mr000701-Korrektur:** Nutzerbeobachtung (zeit=1995||mm liefert Daten)
  hielt der Prüfung stand — meine Deutung "Optionsliste ohne Daten für
  Altjahre" war FALSCH. Altjahre liefern Daten, aber in hierarchischem
  Matrixkopf (4 Kopfzeilen) → Parser ehrlich unbekannt. Server-Bug: bei
  explizit gewählter Zeit verwarf die Impl den ehrlichen Extrakt und
  meldete fälschlich "Seite blieb ohne Daten" (Impl-Drift: spec
  page_is_period_empty = ohne Datenzeilen, nicht "nicht konfektionierbar").
  Fix: parser.ts +hatDatenzeilen(page) (Datenzeilen-Check), tools.ts nutzt
  es: Fehler nur bei echter Leere; nicht konfektionierbare Seiten MIT
  Daten liefern jetzt auch bei gewählter Zeit ehrlich nicht_unterstuetzt
  + Extrakt. Fixture mr000701_sachlich_2023_mm.html (Roh-Bytes), 2 neue
  Tests (40/40 tools+parser grün); PromptFoo-Suite + evals-README
  korrigiert (Testfall jetzt: Extrakt-Nutzung statt Fehler-Umgang).
- **Portrait-Zeitreihe.asp (109 IDs, Delta-4-Kandidat):** Erste Sonden
  (5 Tabellen, PTZ vs. TabAnzeige im Vergleich): gleiche Datenbestände,
  anderes Rendering je Endpunkt, PRO TABELLE unterschiedlich welcher
  besser konfektioniert (zr001301: nur PTZ ok/30 Zeilen, TAB matrix;
  zr000501: PTZ FALSCHE Konfektion "region: Milchkühe" — HonestTypes-Lücke
  der Querschnitt-Regel! — TAB ehrlich unbekannt; 3× gleich). Bericht:
  `verifikation-portrait-zeitreihe.md`. Plan: register:update erzeugt
  Einträge (Default TabAnzeige-URL), anreichern wählt pro Tabelle die
  ehrlich konfektionierende Variante; Parser-Straffung VOR Freischaltung.

### 2026-12-17 — PromptFoo-Suite: Themenstreuung (8 Themen, 10 neue Fälle)
- Nutzervorgabe: Suite bleibt im Projekt-Repo (Evaluation des MCP-Servers
  auf Fachlichkeit + Abfrageeffizienz); thematisch breiter streuen, weil
  statistik.thueringen.de dort große Unterschiede zeigt.
- Register-Analyse (Themen-/Strukturverteilung) + 16 Live-Proben zur
  Ground-Truth-Pinneung; 10 neue Tests über 8 Themen: Tourismus (mr000802,
  mm-Raster), Bauen/Wohnen (mr000701), Steuern (kr001607, dünnes Raster),
  Viehbestand (kr000511), Wanderungen (kr000106, km000612 jahrwahl),
  Verdienste (vr001801 vv-Index, nt001801 Querschnitt), Insolvenzen
  (nt000420 Matrix), Gesamtreihe (zr000104).
- **Fachliche Funde (live belegt):** (1) mr000701 — Optionsliste nennt
  1995–2026, aber nur das laufende Jahr liefert Daten; ältere Jahre bleiben
  leer (Server: ehrlicher Fehler; Quelle, nicht Server-Problem).
  (2) kr000511 Viehbestand endet Stichtag 2007 (neueste Daten alt!).
  (3) nt001801 ist ein sauberer Querschnitt — nt ist NICHT generell Matrix.
  Alle drei sind jetzt bewusste Prüffälle (Periodentransparenz,
  Fehlerumgang, HonestTypes).
- Assertions: IDs/Jahre deterministisch (icontains), Zahlen per llm-rubric
  (Modelle formatieren Zahlen um); je Test feste Prompt-Zuordnung
  (prompts-Schlüssel, kein Kreuzprodukt). Suite: 17 Tests, 6 Prompt-
  Vorlagen; Syntax-Hinweis zur installierten PromptFoo-Version bleibt.
- Offen: erster echter promptfoo eval-Lauf nach Installation; Tool-Call-
  Anzahl als harte Metrik; evtl. weitere Themen (Zensus, Gesundheit,
  Energie/Preise) nach Bedarf.

### 2026-12-17 — PromptFoo-Evaluationsgeruest (evals/promptfoo/) angelegt
- Nutzervorgabe: Evaluation an konkreten Beispielen mit PromptFoo (noch
  nicht aufgesetzt). Geruest: Provider = PromptFoo als MCP-Client
  (dist/server.js via stdio) + konfigurierbares LLM mit Tool-Zugriff;
  6 Szenario-Klassen (Single-Fact, Zeitbereich/Dashboard, Robustheit
  ungültiges Jahr, Regionalansicht-Effizienz, Einheiten, Discovery).
- Assertions: Fakten deterministisch aus verifizierten Werten (Gotha
  Jan 2023 = 3999/2207/5,7 %, Wartburg 4582, kr001302 = 1261) via
  icontains/javascript; Prozessqualität (Quelle, Zeitraum, Effizienz der
  Abrufstrategie, ehrlicher Umgang mit Fehlern) via llm-rubric.
- Volatilität: Assertions nur auf abgeschlossene Zeiträume (bis Dez 2024);
  fuer "aktuell" nur Strukturpruefung. Eval nicht waehrend
  register:anreichern laufen lassen (Register-Stand pinnen).
- Offen beim Aufsetzen: exakte MCP-Provider-Syntax gegen die installierte
  PromptFoo-Version verifizieren; Tool-Call-Anzahl als eigene Metrik
  (Transkript des MCP-Providers) statt nur llm-rubric; Modellvergleich
  (Effizienzklassen 2/6 als Diskriminator).

### 2026-12-17 — Delta 3 „Regionalansicht mit Jahreswahl, Region-Filter, Einheiten“ umgesetzt
- Nutzervorgabe: alle drei Bausteine aus der Effizienz-Analyse + URL-Hinweis
  (daten=monat&AnzeigeJahr=2024). Verifikation → `verifikation-regional-jahreswahl.md`.
- Spec (/tend, F1): regional_year_choice (Register), FetchTable +regions_only,
  FetchLive-requires .9 (regionale Jahreswahl), TableServed +regions_only,
  @guarantee HonestRegionFilter, @invariant UnitsPreserved, TableSearch
  exposes regional_year_choice. check/analyse: 0 Findings; 114 Obligations.
- Register (F2): `regional_jahrwahl` Pflichtfeld, Live-Probe aller 337
  Portrait-Tabellen (22 true: km 19/20, kv 3/3; Ausnahmen kr001302,
  km000662 — wieder keine Präfix-Regel). register:anreichern um
  probeJahreswahl erweitert (kuenftige Volllaefe); Bootstrap-Skript im Repo.
- Code (F3): region+jahr → portrait.asp?…&AnzeigeJahr=J (validiert gegen
  portrait_jahre, Cache inkl. Jahreswahl); nur_regionen-Filter (Fehler bei
  fehlender region-Dimension, 0 Treffern, Kombination mit region);
  parser: Merkmal+Einheit im transponierten Layout („Männer Personen" vs.
  „Männer %" — Anzahl und Quote überschreiben sich nicht mehr).
- Tests (F4): 112/112 offline grün, Obligation-Abdeckung 114/114;
  km000322_regional_2023-Fixture (Roh-Bytes — UTF-8-rekodierte
  Sonden-HTMLs sind unbrauchbar, nochmal roh geladen).
- Live (F5): MCP-Akzeptanz 20/20 Checks grün. Anwendungsfall jetzt:
  4 Abrufe (2 Kreise × 2023/2024, je 12 Monatszeilen, 37,4 KiB) statt ~26
  Abrufe/615 KiB; nur_regionen: kr000311 30,4 → 3,5 KiB (−89 %);
  Validierungsfehler 1–2 ms ohne HTTP. Live-Smoke grün.
- Doku (F6): TOOLS.md, README (Beispiele + Messwerte), PLAN.md (F0–F6).
- Offen: register:anreichern-Volllauf mit Jahreswahl-Probe noch nicht
  komplett durchlaufen (nur Bootstrap); Gemeindeebene weiterhin offen.

### 2026-12-17 — Verifikation: Regionalansicht mit Jahreswahl (AnzeigeJahr)
- Nutzervorgabe: Hinweis-URL mit daten=monat&AnzeigeJahr=2024. Empirisch
  geprueft (Sonden 1-3, Rohdaten in Temp/tls/delta3/): **AnzeigeJahr=J
  filtert die Portrait-Zeitreihe auf Jahr J** (km: 12 Monatszeilen, kv: 4
  Quartalszeilen; daten-Parameter irrelevant, minimale Variante
  portrait.asp?TabelleID=..&nr=R&daten=jahr&AnzeigeJahr=J).
- ListeJahre (= portrait_jahre im Register) ist die Optionsliste fuer
  AnzeigeJahr; ausserhalb → bekannte Leerhuelle (stiller Verlust ohne
  Validierung).
- **Ausnahmen (keine Praefix-Regel!):** kr001302 (Schuljahr) — AnzeigeJahr
  zerstoert die konfektionierbare Zeitreihe (nicht_unterstuetzt); km000662
  — nicht konfektionierbar trotz gueltigem Jahr. → pro Tabelle scannen.
- Werte konsistent zur sachlichen Ansicht (Jan 2023: Gotha 3999,
  Wartburgkreis 4582). Bericht:
  `verifikation-regional-jahreswahl.md`.
- Delta-3-Vorschlag: tabelle_abrufen region+jahr (AnzeigeJahr, validiert
  gegen portrait_jahre; Verfuegbarkeit pro Tabelle per register:anreichern
  scannen) + nur_regionen-Filter fuer Querschnitte (Payload-Hebel ~90 %).

### 2026-12-17 — Effizienz-Analyse MCP-Tools (Anwendungsfall Arbeitslosenstatistik Gotha/Wartburgkreis 2023 bis aktuell)
- Nutzer führte vorher register:anreichern + register:update live aus (987
  geprüft, 0 Diff; alle Einträge mit zeitwahl). Messung als Agent über
  dist/server.js (stdio): Suche → Kandidatenwahl → Abrufstrategien.
- Latenz exzellent: Suche 8 ms (lokal), Live-Abruf 240–510 ms, Cache-Treffer
  2 ms, Validierungsfehler 1–2 ms ohne HTTP (Validierung vor Abruf, gute
  Meldungen mit verfügbaren Jahren).
- **Flaschenhals ist der Payload, nicht die Ausführung:** sachliche Ansicht
  liefert immer ALLE 23 Regionen x 13–14 Spalten (26–31 KiB je Aufruf);
  Regionalansicht 13 KiB je Kreis. Monatlich komplett 2023–2026 waeren ~26
  Aufrufe/~640 KiB (~160k Tokens) — jahrlich (kr000311, 4 Aufrufe) 91 KiB.
- **Regionalansicht KM-Tabellen = rollierendes 23-Monats-Fenster**
  (Jan 2025–Nov 2026); startjahr filtert nur, erweitert das Fenster nicht —
  2023/2024 monatlich nur uber sachliche Monat Abrufe (Codes 01–12 je Jahr
  2021–2026 verfugbar). Empfehlung fur Agenten: hybrid (kr000311 jahrlich
  2023–2025 + regional aktuell) oder kumulativ-Codes (k…) als YTD.
- kr000311 jahr=2026 korrekt abgelehnt (Jahresdurchschnitt unvollstandig),
  sprechender Fehler — kein stiller Ruckfall.
- **Label-Fund (regional):** Portrait-Seiten haben zweizeilige Kopfe mit
  gemischten Einheiten; die Konfektionierung flattening verliert die
  Einheit — Spalte „Manner" ist faktisch die Quote (%), „insgesamt" die
  Anzahl. Sachlich ist eindeutig („... Personen"/"... %"). Beobachtung fur
  Delta 3: Einheiten-Kennzeichnung im regionalen View.
- Delta-3-Kandidaten aus der Analyse: Region-Filter (oder nur_regionen)
  fur Querschnitt-Tabellen (~90% Payload-Ersparnis bei 2/23 benotigten
  Regionen), Fenster-Info der Regionalansicht im Register/Treffer.

### 2026-12-17 — Request-Frequenz erhöht: 1 → 4 Requests/s (Env-tunbar)
- Nutzervorgabe: Register-Scans beschleunigen. Spec-first:
  `min_request_interval: 1.second` → `0.25.seconds`
  (specs/tls-statistik.allium); config.ts Default 250 ms mit Env-Override
  `TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS`.
- Wirkt global auf die HTTP-Schicht (MCP-Abruf, register:update,
  register:anreichern): voller Anreicherungs-Scrub 987 Tabellen × 2
  Requests nun ~8–10 min statt ~35–40 min.
- Verifiziert: allium check 0 Findings, 97/97 Offline-Tests, Obligation-
  Abdeckung 111/111 unverändert (config-default.min_request_interval),
  Live-Smoke grün. TOOLS.md/README-Rate-Angaben mitgeändert.

### 2026-12-16 — Delta 2 „Zeitwahl & Ansichten": Spec, Register, Code, Tests, Live-Akzeptanz
- Spec (/tend, E0): `Zeitwahl`/`Zeitmodus` (jahr|jahr_monat|jahr_vierteljahr|
  keine, Code-Katalog aus der Verifikation), RegisterEntry +zeitwahl/
  has_regional/regional_years, ParsedTable +selected_period(_label),
  TableData +selected_period, CacheEntry +zeit, FetchLive/Trigger mit
  year/month/quarter, chosen_view/zeitwahl_accepts/page_is_period_empty als
  Blackboxes, neue Garantien HonestPeriod + NoSilentPeriodFallback,
  Parser-Contract +PeriodMarker. `allium check`/`analyse`: 0 Findings.
- Register (E1): bootstrap aus den beiden Vollscan-JSONs
  (scripts/anreichern-bootstrap.mts) — 987 Einträge mit zeitwahl,
  hat_portrait (337 true), portrait_jahre; kr001302 auf TabAnzeige migriert,
  Regionen-Map mit TLS-Nummern (67 = Gotha etc.). Neuer CLI-Befehl
  `npm run register:anreichern` (src/register-anreichern.ts, Live-Scan
  sachlich + portrait, max. 1 Req/s, Auto-Commit).
- Code (E2): tools.ts neu (Ansichtwahl, resolveZeitwahl mit Code-Familien,
  sprechende Fehler, Regional-URL); parser.ts +extractSelectedPeriod;
  cache.ts Schlüssel +zeit; server.ts Schema +jahr/monat/vierteljahr;
  types.ts (hat_portrait Pflichtfeld, updateRegister setzt Neueinträge auf
  false); leere region → Fehler (kein stiller Rückfall, FetchLive.4).
- Tests (E4): cache (zeit im Schlüssel), tools (21 Fälle: Ansichten,
  Zeitmodi, Fehlerkatalog, Cache-Trennung), parser (Period-Marker),
  register-anreichern (neu: Zeitmodus-Ableitung, Scan-Marker, Merge),
  obligations (neue Felder/Optionals), smoke (region_name „Gotha").
  97/97 offline grün; Obligation-Abdeckung 111/111 (allium plan vs. grep;
  FetchLive-Nummerierung hat sich durch neue requires verschoben — Marker
  angepasst).
- Live (E6): Live-Smoke grün; MCP-Client-Akzeptanz gegen dist/server.js:
  16/16 Checks grün (sachlich Default mit zeitraum, jahr=2023 → Gotha 1261,
  jahr=2030 → sprechender Fehler, regional 67 → 1231/1287, hat_regional/
  zeitmodus im Suchtreffer, Schema-Check).
- Doku (E5): TOOLS.md (beide Tools + register:anreichern), README
  (Beispiele, Ansichten, TLS-Regionen-Nummerierung), PLAN.md Delta-2-Abschnitt.
- Offen: Gemeindeebene (ge/gg) für Regionalansicht nicht abgedeckt;
  96/97-Aggregate je Tabelle im register:anreichern-Lauf verifizieren;
  Live-Test des vollen register:anreichern-Scrubs (nur Bootstrap gelaufen).

### 2026-12-15 — Verifikation Portrait-Ansichten (regionales/thematisches Portrait)
- Portrait deep-probed: URL `portrait.asp?TabelleID={id}&nr={region}&daten=jahr`;
  `daten` praktisch konstant (ohne/jahr byte-identisch, monat/quartal/zeit
  ändern die Tabelle nicht — Korrektur zu delta-spec-2).
- Availability-Marker: `table_db` mit Datenzeilen; ohne Portrait exakte
  Leerhülle (15 558 Bytes; gs: 15 332). Stichproben: kr/kt/km/kz/kv mit
  Portrait, ld/ge/gg/zr/zt/mr/mt/vr/vt/nt/gt/lm/nm/gm/gs/lg/lz ohne.
- Formular-Marker der Arbeitsseiten extrahierbar: `ListeJahre` (Zeitachse,
  kz: '0000' als Pseudo!), `nr`, `tabelle` ({id}||), `mitWerte`, `datcsv`/
  `XLS` (Exporte), weitere (`auswahl`, `AnzeigeAuswahl`, `umsort`,
  `portraitArt`) nur dokumentieren.
- Regionen-Matrix: 51–77/90 immer; **96/97 tabellenabhängig** (kr/kz ja,
  kt000118/KM000322 nein — Erweiterung/Korrektur zu delta-spec-2);
  161–164 nie; Seiten nennen keine Regionsliste → pro Tabelle prüfen.
- Ziel (noch nicht umgesetzt): Register je Eintrag um hat_portrait,
  portrait_url_muster, portrait_regionen, portrait_jahre ergänzen;
  register:update kann hat_portrait + ListeJahre mit 1 Request je Tabelle
  erfassen. Bericht: `verifikation-portrait-ansichten.md`.
- Läuft: Portrait-Vollscan aller 987 Tabellen (nr=90) — Verteilung folgt.
- **Portrait-Vollscan abgeschlossen** (987/987, 0 Fehler): **337 Tabellen
  mit Portrait** (kr 259/266 — 7 Ausnahmen!, kt 26/26, kz 28/60, km 20/21,
  kv 3/3, ge 1/30 als Gegen-Ausnahme; alle übrigen Präfixe 0). Auch hier
  gilt: keine ausnahmslose Präfix-Regel, pro Tabelle prüfen. Rohdaten im
  Repo: `verifikation-portrait-fullscan.json`; Bericht ergänzt.

### 2026-12-15 — Verifikation &zeit=-Konventionen TabAnzeige.asp (delta-spec-2-Nachlese)
- Nutzerliste zu Präfix-Zeitcodes + delta-spec-2 geprüft: 48 passive
  Stichproben (2–3 je Präfix, Option-Werte/Labels/selected extrahiert) und
  32 aktive Probes (`zeit=`-Varianten gegen Default verglichen); alle
  Seiten lokal gesichert (Temp/tls/delta2/), Belege im Report.
- Zentraler Befund: **Zeit-Code ist pro Tabelle, nicht pro Präfix** (ld,
  ge, gg, kt gemischt); die Optionsliste der Seite ist die Quelle der
  Wahrheit. Korrekturen: kt/ge nutzen `s1` (Stichtag 31.12.), nicht `99`;
  `00` ist auf etlichen Tabellen regulär (gg/ge/ld) und nur auf
  99-Tabellen fehlerhaft; zr/zt haben Pseudo-Code `0000||01` (keine
  Jahreswahl, ganze Reihe).
- **Schuljahr-Rätsel gelöst**: Code `se`, Jahr = Schuljahresende (Label
  „Schuljahr 2022/2023" für 2023||se); Kreuzcheck kr001302 2023||se →
  Gotha 1 261 = 2022/23 der validierten Portrait-Reihe.
- Code-Katalog aus Labels decodiert: 99/00 (Jahr), se (Schuljahr), s1
  (Stichtag 31.12.), mm/MM (Monat), vv/v1–v4 (Vierteljahr), k0–k8
  (kumulativ), z2, sz (Zensus), 9999||99 („Alle Vierteljahre").
- Fehlerbilder präzisiert: falscher Code → Seite ohne table_db **oder**
  Kopf ohne Datenzeilen; Jahr ohne Code und Jahr außerhalb der
  Optionsliste → LEER. Default-Zeitraum stets via `selected` ablesbar.
- Bericht: `verifikation-zeitwahl-tabellenpraefixe.md` (Allium-Spec
  bewusst noch nicht geändert — Nutzerentscheidung offen).
- Läuft: passiver Vollscan aller 987 Register-Tabellen (Hintergrund,
  1 req/s), extrahiert je Tabelle Codes/Labels/selected/Gebietsstand →
  vollständige per-Tabelle-Codeverteilung als Register-Basis; Statistik
  folgt als Nachtrag.
- **Vollscan abgeschlossen** (987/987, 0 Fehler): `d1` (4 kr,
  „Jahresdurchschnitt") und `gb` (11 gg) existieren wirklich, `bgph99`
  nirgends; zweite Schuljahr-Konvention entdeckt: `sj` = Anfangsjahr
  (kr001301), `se` = Endjahr (kr001302); weitere Stichtag-Codes s0/s2/
  s5–s9, t2/t3, Wintersemester `ws`, Insolvenz-Codes z1–z3. 901 Tabellen
  mit einer Code-Familie, 86 mit mehreren, 222 ohne Jahreswahl
  (Pseudo 0000||XX), 739 mit selected-Default. Rohdaten im Repo:
  `verifikation-zeitwahl-fullscan.json`; Bericht entsprechend ergänzt.

### 2026-12-15 — /witness: Konvergenz unabhängig attestiert (PASS)
- Witness-Lauf gegen Ground Truth (kein Vertrauen in die Selbstauskunft):
  - tests-pass: frischer `vitest run` exit 0 (74/74), `npm run test:live`
    exit 0 (kr001302/67 mit Live-Fixture-Werten).
  - no-test-weakened: `git diff ea8cff0..HEAD -- tests/` — jede entfernte
    Assertion hat ein gleichwertiges/stärkeres Pendant in HEAD; die
    Schema-Änderung zeitraum→dimensionen ist spec-gestützt (Spec zuerst).
  - coverage: 100/100 Obligations benannt, 0 ungedeckt, 0 verwaist.
  - weed-verdict: `allium check` 0 Fehler/3 akzeptierte Warnungen,
    `allium analyse` 0 Findings.
  - open-questions: 0 offene Fragen in der Spec; nur die bekannte
    geparkte, nicht-blockende Vorgabe (Cache vor Produktion user-scoped).
  - live-acceptance: 20er-Stichprobe unabhängig wiederholt — 19 ok,
    1 nicht_unterstuetzt, 0 Fehler, Zeilenzahlen identisch zur
    protokollierten sample-abrufe.json.
  - red-before-green: inconclusive (kein Ledger geführt; im attestierten
    Lauf wurde kein neues Verhalten implementiert — nicht verletzt,
    künftig Ledger unter .allium-loop/ führen).
- Verdikt PASS, 0 Verletzungen; Record unter
  `.allium-loop/tls-statistik-delta.witness.json` (bewusst nicht in Git).
- Damit ist der Allium-Loop (Delta-Spec → Implementierung → Tests → weed →
  propagate → witness) konvergent und abgeschlossen.

### 2026-12-15 — /propagate: Test-Obligations an Tests gebunden (100/100), 19 neue Tests
- `allium plan` liefert 100 Test-Obligations; alle Bestands-Tests (parser,
  tools, register-update) per `// obligation: <id>`-Marker (Allium-Konvention)
  an ihre Obligations angebunden — Abdeckung jetzt maschinell prüfbar:
  `grep -rhoE 'obligation: [^ ]+' tests/ | cut -d' ' -f2 | sort -u` gegen
  `allium plan --format tsv | cut -f1`.
- Neue Testdateien für bisher ungedeckte Obligations:
  - tests/http.test.ts (7): contract TlsHttpSource offline gegen gestubbtes
    fetch — PoliteUserAgent, CharsetDecoded (Windows-1252-Bytes ohne
    Mojibake), TimeoutAndSingleRetry (500→Retry, 404→kein Retry, Timeout
    via Fake-Timer), RateLimited (≥ 1 s Abstand), fetch_page-Signatur.
  - tests/cache.test.ts (2): TTL (fresh verfällt nach 24 h),
    CacheKeyUniqueness (Region + Nutzerkontext im Schlüssel).
  - tests/obligations.test.ts (9): Typ-Level-Zeugen — value types (Felder +
    strukturelle Gleichheit), Enums, RegisterEntry/TableData/
    SearchOutcome/RegisterUpdateReport-Felder und -Optionals, Derived,
    Config-Defaults gegen den Spec-config-Block, UniqueTableId gegen das
    echte register.json, Determinismus der Suche.
- Kleiner Refactor für Testbarkeit (verhaltensneutral):
  `commitMessageFor()` aus der CLI-main extrahiert; neuer Test bezeugt
  ChangesAreCommitted (sprechende Message, unverändertes Register → kein
  Commit).
- Ergebnis: 74/74 Offline-Tests grün (6 Dateien), `tsc --noEmit` und Build
  OK, **100/100 Obligations durch Marker abgedeckt**, keine Marker ohne
  Spec-Bezug. Http-Tests laufen offline ohne Netzwerk (Rate-Limit mit
  echten Timern, ~8 s Gesamtlaufzeit).

### 2026-12-15 — Allium-CLI installiert: erster weed-Lauf (check/analyse/plan)
- CLI v3.10.0 genutzt: `allium check` → 11 Warnungen, 0 Fehler (Spec
  strukturell valide); `allium analyse` → 0 Findings (keine fehlenden
  Produzenten, toten Übergänge oder Deadlocks); `allium plan` → 100
  Test-Obligations ermittelt.
- ALP-30-Dekonstruktion nachgezogen: `hits: Set<SearchHit>`,
  `changes: Set<RegisterChange>`, `RegisterEntries`→`RegisterEntry`,
  `CacheEntries`→`CacheEntry` (6 Stellen). `allium diff` gegen HEAD:
  nur 2 × M (Invarianten, reine Ausdrucksumbenennung) — verhaltensneutral,
  55/55 Tests grün.
- Verbleibende 3 Warnungen bewusst akzeptiert: LlmAgent/Operator sind
  externe Akteure ohne governing Spec (Hint), Value `Catalogue` ist ohne
  typisiertes `let` nicht referenzierbar (Dokumentationswert).
- Spec↔Code-Abgleich (manuell): Kern-Obligationsgruppen sind durch die
  Fixture-/Unit-/Tools-Tests gedeckt (HonestClassification, NoSilent-
  Flattening, DimensionSchema, LabelHygiene, ExtractVerbatim, Number-
  Normalisation, LockedValuesNull, PeriodsPreserved, SpeakingErrors,
  HonestTypes, CharsetDecoded via Windows-1252-Fixtures). Die TlsHttpSource-
  Invarianten (RateLimited, TimeoutAndSingleRetry, PoliteUserAgent) sind
  nur live verifiziert (URL-Verifikation/Smoke), nicht offline getestet.
- Offen (Vorschlag für /propagate): Tests per `// obligation: <id>`-
  Kommentar an die 100 Obligations anbinden → maschinelle Coverage via
  allium plan/diff. AGENTS.md auf CLI-Nutzung umgestellt.

### 2026-12-14 — Delta D6: Live-Akzeptanzlauf, zwei Parser-Bugs gefunden und behoben
- Erster Akzeptanzlauf der 20er-Stichprobe gegen den umgebauten Server:
  17 ok / 1 nicht_unterstuetzt / 2 Fehler (VT000619, MR001931 mit
  „Seitenstruktur geändert“) → Kriterium 1 verletzt.
- Diagnose: Beide Seiten sind intakt (Daten stehen im HTML), aber
  `isTimeKey` kannte nur Jahre/Schuljahre — „1. Vierteljahr 2026“ und
  „Jan 2026“ wurden nicht als Zeitschlüssel erkannt → falsche
  Klassifizierung als querschnitt, scheiternde Konfektionierung und
  zu Unrecht Strukturbruch. Zweiter Bug: `parseTablePage` lieferte bei
  gescheiterter Konfektionierung `null` (Strukturbruch) statt ehrlichem
  Extrakt — Spec sagt aber: gefundene Tabelle + Fehlschlag ⇒ unbekannt.
- Fixes (spec-first): Spec `parse_data_table` + `HonestClassification`
  (Zeitschlüssel um Quartale/Monate erweitert, Konfektionierungs-Fehlschlag
  explizit kein Strukturbruch); `isTimeKey` um Vierteljahr/Quartal/Halbjahr
  und Monatsnamen erweitert; `parseTablePage` mit Fallback auf
  unbekannt/nicht_unterstuetzt + Extrakt.
- Neue Fixtures bytengenau: `vt000619_quartalsblocktabelle.html`,
  `mr001931_monatszeitreihe.html` + 6 neue Tests (Ä7.7/Ä7.8, isTimeKey-Unit,
  Fallback-Unit) → 55/55 grün, `tsc --noEmit` OK, Build OK.
- Offener Punkt aus D5 erledigt: `tests/live/smoke.test.ts` auf das neue
  dimensionen-Schema und flache werte-Zahlen umgestellt → `npm run
  test:live` wieder grün (kr001302/67 liefert die Fixture-Werte).
- Zweiter Akzeptanzlauf: **19 ok / 1 nicht_unterstuetzt (nt000420, matrix,
  ehrlich) / 0 Fehler** — alle drei Abnahmekriterien erfüllt
  (sample-abrufe.json aktualisiert). TOOLS.md (Zeitschlüssel-Formate,
  unbekannt-Fallback) und README (Beispiel auf dimensionen-Schema)
  nachgezogen.
- Offen: Tests benennen noch keine Test-Obligations per `obligation: <id>`
  -Kommentar (Allium-Konvention); maschinelle Coverage via allium plan
  damit noch nicht möglich (siehe Eintrag unten).

### 2026-12-14 — Sample-Test: 20 Tabellen per MCP live abgerufen
- Nutzer-Test: sample.csv (20 Tabellen-IDs) vollständig über den echten
  MCP-Pfad (Client → dist/server.js → tabelle_abrufen) abgerufen;
  Ergebnisse in `sample-abrufe.json` (unversioniert, Testartefakt).
- Ergebnis: 5/20 OK (zr000802, ztw00232, zt000642, nt000420, zt002204 —
  Zeitreihen), 15/20 Fehler „Seitenstruktur geändert".
- Diagnose (verifiziert an kr000618): die 15 sind **Querschnittstabellen**
  (Zeilen = Kreise/Gemeinden/Regionen, keine Zeitraumspalte) — der Parser
  ist laut Brief/Spec bewusst auf Zeitreihen beschränkt („Tabelle mit
  Zeitraumspalte"). Verhalten korrekt, aber Fehlermeldung für diesen Fall
  irreführend (Struktur hat sich nicht geändert).
- Offen (Nutzer-Entscheidung): Fehlermeldung für Querschnittstabellen
  präzisieren („keine Zeitreihe — nicht unterstützt") und/oder Parser um
  Querschnitts-Layout erweitern (Spec-Änderung); danach TOOLS.md.

### 2026-12-14 — Suche auf ODER-Semantik umgestellt + Verschwinden-Analyse
- Nutzer-Entscheidung: Mehrfach-Suche ODER-verknüpft (Suchraum erweitern,
  semantische Ranking übernimmt das LLM) statt UND. Klarstellung: bisher
  galt UND zwischen den Begriffen, ODER nur innerhalb eines Begriffs über
  die Felder (Titel/Thema/Tags) — kein Widerspruch, aber unerwünschtes
  Verhalten.
- Umgesetzt: Spec (matches_query mit .any, config max_search_hits = 100,
  Ranking/Cap im @guidance), tools.ts (Rankung nach Anzahl passender
  Begriffe, stabile Zweitordnung, Cap 100 mit Begrenzungshinweis, Env
  TLS_STATISTIK_MAX_SEARCH_HITS), server.ts-Beschreibung, Tests (34/34),
  TOOLS.md, README.
- Live-Neulauf register:update (nach der ODER-Umstellung): 206 Quellen,
  987 geprüft, 0 hinzugefügt, **0 verschwunden**, 5 Seiten mit Timeout
  (Tabelle= redundante Verlinkung). Die „19 Verschwindenen“ aus dem
  Nutzer-Lauf waren **transiente Scan-Artefakte**: im Neulauf sind alle
  wieder da; es waren Katalogseiten-Timeouts, keine echten Wegnahmen.
  Der Lauf aktualisierte die Themen von 84 Einträgen (Blatt-Themen statt
  Eltern-Themen) und committete automatisch (edaa14b) — der gefixte
  Auto-Commit-Pfad (git commit -F -) ist damit live verifiziert; ein
  weiterer Lauf ohne Änderung sollte „kein Commit“ ergeben (noch offen).
- TOOLS.md dokumentiert das Timeout-/Verschwinden-Phänomen; der Bericht
  listet nicht erreichbare Seiten einzeln.

### 2026-12-14 — Mehrfach-Suche + TOOLS.md (Live-Feedback)
- Nutzer-Beobachtung aus LibreChat-Live-Test: das LLM übergab mehrere
  Stichwörter als Suchparameter; die Tool-Beschreibung war zu ungenau und
  die Suche beherrschte nur Einzelbegriffe.
- `tabellen_suchen` unterstützt jetzt mehrere leerzeichengetrennte Begriffe
  (UND-verknüpft, wie die TLS-Suche selbst); jeder Begriff matcht in
  Titel/Thema/Tags, case-insensitiv, Wortbestandteile reichen. Leerer
  Suchbegriff = kein Treffer + Hinweis. Spec (matches_query mit terms-Black-
  Box), Tool-Beschreibung und Tests angepasst.
- `TOOLS.md` angelegt: alle Tools/Funktionen (tabellen_suchen,
  tabelle_abrufen, register:update) mit Beschreibung, Input, Output,
  Besonderheiten; Teil der Doku, bei Änderungen mitzupflegen.
- Pflicht in neuer Projekt-`AGENTS.md` verankert (SESSIONS- und TOOLS-Pflicht,
  Allium-Loop); README verlinkt TOOLS.md.
- Verifiziert: Offline-Tests grün (inkl. neuer Mehrfach-Suche-Tests).

### 2026-12-14 — LibreChat-Integration vorbereitet
- Fragen zur Einbindung beantwortet (Fork C:\Code\dashboard, v0.8.9-rc1):
  stdio-Server direkt in librechat.yaml konfigurierbar; SSRF-/Localhost-
  Sperre betrifft nur URL-basierte (sse/streamable-http) Server, nicht stdio.
- register.json-Pfad CWD-unabhängig gemacht (LibreChat spawnt stdio-Server
  mit eigenem Arbeitsverzeichnis), Commit ee64c55; verifiziert mit echtem
  MCP-Client aus dist/ unter fremdem CWD.

### 2026-12-14 — Spec und Plan erstellt
- Brief vollständig ausgewertet; Klärung mit Nutzer: TypeScript statt Python,
  Plan als Implementierungsplan, Spec-Inhalte Englisch.
- `specs/tls-statistik.allium` erstellt (Entitäten, Regeln, Contracts,
  Config, zwei Register-Defaults, Surfaces, Invarianten, open questions).
- Manuelle Validierung gegen Allium-Sprachreferenz (CLI fehlt); Sum-Typen
  zugunsten Optional-Feld `regions` vermieden, abgeleitete Werte einzeilig.
- `PLAN.md` erstellt: Phasen mit Abnahmekriterien, Testmatrix.

### 2026-12-14 — Register-Update als Befehl modelliert (/tend)
- Nutzer-Entscheidung: CLI-Befehl `npm run register:update`, automatischer
  Commit bei Änderungen. Spec erweitert um Trigger `UpdateRegister`, Regel
  `RefreshRegister`, Entitäten RegisterUpdateReport/RegisterChange, Werte
  TableDescriptor/Catalogue, Enum Endpoint, Feld last_verified, Surface
  RegisterMaintenance (Operator-CLI, PoliteScan/SpeakingFailure/
  ChangesAreCommitted); PLAN.md Phase 3 entsprechend erweitert.

### 2026-12-14 — Implementierung Phasen 0–9
- Phase 0: Setup (package.json, tsconfig, Vitest; SDK 1.32.2, zod 3.25,
  cheerio 1.2; Node 26).
- Phase 1: URL-Verifikation live (robots.txt Allow, default2/oertlich/
  NeuInDatenbank/tabauswahl-Blatt, portrait minimal-Params, Encoding-Bytes,
  Tabellenwerte verifiziert). Fixtures nach `tests/fixtures/` (bytengenau).
- Phasen 3–7: Implementierung (config, types, register, http, parser, cache,
  tools, server, register-update). Parser-Besonderheiten: transponiertes
  portrait-Layout (rowspan-Gruppierung → Label = vorletzte Zelle, Werte =
  letzte N Zellen), mehrzeiliger TabAnzeige-Kopf mit colspan/rowspan und
  Einheiten-Zeile, `<br>` in Labels → Leerzeichen, NBSP-Tausendertrenner.
- Bugs gefunden/behoben: NOSCRIPT-Katalog-Links (scriptingEnabled: false),
  main()-Entry-Guard gegen Import-Nebenwirkungen, theme null für
  NeuInDatenbank, table_ids case-insensitiv.
- Phase 8: Offline-Tests 33/33 grün (AK 1–4, 6: Werte, Summenprobe, Suche,
  Fehlerpfade, Cache, Updater offline); Live-Smoke (AK 5) grün.
- Phase 9: README mit URL-Verifikation, Konfiguration, LibreChat-Beispiel,
  Updater-Doku.
- Live-Lauf `npm run register:update` (2026-12-14): 206 Katalogseiten
  gescannt (12 nicht erreichbar), 985 Tabellen gefunden, 44 geprüft,
  941 hinzugefügt, 0 verschwunden, 110 über Portrait-Zeitreihe.asp
  übersprungen und berichtet; register.json danach 985 Einträge, beide
  Starteinträge geprüft (kr001302: Katalog-Titel/-Thema übernommen,
  handgepflegte portrait-URL und Regionen erhalten).
- Zwei Fehler beim Live-Lauf, beide behoben:
  1) Auto-Commit scheiterte, weil `git commit` ohne `-m`/`-F` einen Editor
     öffnet (notepad) — jetzt `git commit -F -` mit Message via stdin; der
     Register-Commit wurde manuell mit der exakt generierten Message
     nachgezogen.
  2) Vor dem Entry-Guard startete ein Debug-Import ungewollt main() mit
     echtem Live-Scan (alte Scan-Version, nur 2 Seiten) und erweiterte
     register.json zwischenzeitlich um 42 NeuInDatenbank-Einträge — der
     eigentliche Lauf fand diese 44 Einträge vor (daher „44 geprüft").
     Seit Entry-Gard gefixt; Achtung: dadurch liefen zeitweise zwei Scans
     parallel (je Prozess 1 req/s).
- Offen: Allium-CLI-Strukturcheck nach Installation; erneuter Live-Lauf von
  register:update zur Bestätigung „keine Änderungen — kein Commit"
  (idempotent, dauert ~30 min); Portrait-Zeitreihe-Endpunkt ggf. später.
- Nachbesserung nach dem Register-Lauf: Tools-Tests nutzen ein fixes
  Testregister (unabhängig vom Live-Register); Hinweistexte gekürzt
  (max. 8 Themen im Leertreffer-Hinweis, 5 Beispiele im
  tabelle_id-Fehler), damit die Antworten bei großem Register kompakt
  bleiben; `npm test` schließt tests/live/ nun aus.
