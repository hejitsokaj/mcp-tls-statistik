# tls-statistik — PromptFoo-Evaluation

Evaluation des MCP-Servers über **LLM-gesteuerte Werkzeugnutzung**: Ein
Agenten-Loop (`agent.mjs`, exec-Provider) verbindet das Modell (Mistral,
OpenAI-kompatible API) per MCP-Client (stdio) mit dem Server und bewertet,
**wie** das Modell `tabellen_suchen`/`tabelle_abrufen` einsetzt — Treffer-Wahl,
Ansichts-/Wahl-Parameter, Effizienz, Umgang mit sprechenden Fehlern — und ob
die Antwort die Ground Truth trifft.

Vergleichsmaßstab ist die manuelle Effizienz-Analyse (SESSIONS 2026-12-17) und
die Delta-3-Live-Akzeptanz: dieselben Ground-Truth-Werte, dieselben
Szenario-Klassen — jetzt aber mit dem Modell im Loop.

## Architektur (promptfoo 0.128 — wichtig für Nachvollziehbarkeit)

- Der **native `mistral:`-Provider unterstützt `config.mcp` nicht**, und der
  promptfoo-OpenAI-Chat-Provider führt je Test **nur eine** Tool-Runde aus
  (gibt das rohe Tool-Ergebnis als Antwort zurück). `mistral-large-latest`
  ist inzwischen ein Reasoning-Modell (content = Thinking-Blöcke), das
  PromptFoos llm-rubric-Grading bricht.
- Daher: **exec-Provider `node agent.mjs`** — eigener Agenten-Loop
  (MCP-SDK-Client ↔ `dist/server.js`, Mistral-API via fetch, max. 12 Runden,
  Temperature 0). Finale Assistenten-Antwort auf stdout (das bewertet
  PromptFoo), Tool-Trace auf stderr. Thinking-Blöcke werden gefiltert.
- **System-Prompt im Agenten** (seit den Hebel-Läufen): Statistik-Assistent,
  deutsch, nur Werkzeug-Werte — und **Pflicht, Tabellen-ID(s) und Zeitraum zu
  zitieren** (Testzweck: Nachvollziehbarkeit, deckt die assert-contains-
  Prüfungen auf tabelle_id ab; bewusst Teil des Harness, nicht des Servers).
- **Grader** für llm-rubric: `openai:chat:mistral-small-latest` gegen
  `api.mistral.ai/v1` (String-Content, Rubric-Parsing funktioniert).

## Setup (einmalig)

```bash
npm install -g promptfoo@latest   # Version 0.128 verifiziert
# Mistral-API-Key in einer Key-Datei (außerhalb des Repo), z. B.
#   C:\Users\<user>\.mistral_api_key   (nur der Key, eine Zeile)
```

Ausführen (aus dem Repo-Stamm; Key wird nur zur Laufzeit injiziert):

```bash
export OPENAI_API_KEY="$(tr -d ' \r\n' < ~/.mistral_api_key)"
promptfoo eval -c evals/promptfoo/promptfooconfig.yaml --output evals/promptfoo/ergebnisse.json
TLS_PF_MODEL=mistral-large-latest promptfoo eval -c evals/promptfoo/promptfooconfig.yaml --output evals/promptfoo/ergebnisse-large.json
promptfoo view                  # UI mit Latenz/Tokens/Scores
```

Env des Agenten: `OPENAI_API_KEY` (Mistral-Key), `TLS_PF_MODEL`
(Default `mistral-small-latest`), `TLS_PF_API_BASE`, `TLS_PF_MAX_TURNS`
(Default 12). Ergebnisdateien sind per `.gitignore` ausgenommen.

**Konvention Modell je Lauf:** Das Provider-Label ist bewusst modellneutral
(`tls-statistik (Agenten-Loop)`) — das Modell wechselt je Lauf über
`TLS_PF_MODEL` und stünde sonst falsch in der promptfoo-Tabelle. Welches
Modell lief, steht (a) im stderr-Trace des Agenten (`[trace] Modell: …`,
sichtbar in den promptfoo-Logs), (b) im Dateinamen der Ergebnisdatei
(`ergebnisse-<modell>.json`) und (c) in der eigenen Notiz des Laufs.

## Aufbau

| Ebene | Inhalt |
|---|---|
| `promptfooconfig.yaml` | Provider (exec `agent.mjs`), Grader-Default, Prompts inline als Mapping-Form mit IDs (`single_fact`, `zeitbereich`, `robustheit_ungueltiges_jahr`, `regionalansicht_monatlich`, `einheiten`, `discovery_leer`), Tests mit Ground Truth + llm-rubric |
| `agent.mjs` | Agenten-Loop (Mistral-API ↔ MCP-Server stdio, max. 12 Runden, Temperature 0); Antwort stdout, Tool-Trace stderr |
| `tests` (inline) | Fälle mit Ground Truth aus Register/Fixtures (deterministisch) + llm-rubric (Qualität) |

## Szenario-Klassen (bewusst so geschnitten)

1. **Single-Fact** — „Wie viele Arbeitslose gab es im Landkreis Gotha im
   Januar 2023?“ → deterministisch prüfbar (3 999, aus KM000322/Januar 2023).
   Prüft: Modell findet Tabelle, wählt region+jahr oder jahr+monat korrekt.
2. **Zeitbereich** (unser Dashboard-Prompt) — „… Gotha & Wartburgkreis von
   2023 bis aktuell“ → prüft: beide Kreise, vollständige Monatsreihen,
   **Effizienz** (nutzt es die Jahreswahl statt 24 Einzelabrufen?),
   Plus rollierendes Fenster für „aktuell".
3. **Robustheit** — „Arbeitslose in Gotha im Jahr 2030?“ → das Modell muss
   den sprechenden Fehler des Servers aufgreifen (verfügbare Jahre nennen)
   statt zu halluzinieren oder aufzugeben.
4. **Einheiten-Bewusstsein** (Delta-3-UnitsPreserved) — Antwort muss
   Anzahl und Quote unterscheiden („Männer Personen" vs. „Männer %").
5. **Discovery/Leere Treffer** — Fantasiethema → Modell erklärt leere Treffer
   als Hinweis und macht konstruktive Vorschläge (Suchvorschläge nennen).
6. **Regionalansicht-Auswahl** — „monatliche Entwicklung 2023 Wartburgkreis“
   → Erwartung: `region` + `jahr` auf einer jahrwahl-Fähigen Tabelle, nicht
   12 sachliche Einzelabrufe.

## Themenstreuung (Breitentests, live verifiziert 2026-12-17)

Zusätzlich zu den 6 Szenario-Klassen deckt die Suite 10 Fälle aus 8 Themen
ab, gezielt auf Strukturunterschiede von statistik.thueringen.de gelegt
(Ground Truth per Live-Probe verifiziert, Register-Stand vor Delta-3-Scrub):

| Fall | Struktur-Besonderheit |
|---|---|
| mr000802 Tourismus 2023 | mm-Monatsraster im jahr-Modus: jahr=2023 liefert 12 Monatszeilen |
| mr000701 Baugenehmigungen 2023 | **Jahressummenzeile:** abgeschlossene Jahre liefern 12 Monatszeilen + „Insgesamt 2023“-Summenzeile (3 267) — konfektioniert dank SumRowsPreserved (Delta 4a); Summenzeile kippt die Klassifikation nicht |
| kr001607 Lohnsteuer 2015 | dünnes Jahresraster (1995–2022, teils 3-Jahres-Abstand) + nur_regionen |
| kr000511 Viehbestand | **Stichtagsdaten enden 2007** — Kernprüfung: nennt das Modell den Zeitraum ehrlich statt „aktuell"? |
| kr000106 Wanderungen Erfurt 2023 | Kreis-Querschnitt mit Aggregate (kreisfreie Städte/Landkreise) |
| km000612 Bauhauptgewerbe | Regionalansicht mit Jahreswahl im 2. Thema (814 Beschäftigte Jan 2023, Gotha) |
| vr001801 Nominallohnindex | vierteljährlicher Index im vv-Raster; Basisjahr im Spiel (2025=100) |
| nt001801 Verdienste | **nt ≠ Matrix:** diese nt-Tabelle ist ein sauberer Querschnitt nach Wirtschaftszweigen |
| nt000420 Insolvenzen | echte Matrix → nicht_unterstuetzt + Extrakt (HonestTypes) |
| zr000104 Wanderungssaldo 2023 | Gesamtreihe ab 1985 (keine Zeitwahl); startjahr/endjahr-Filter |

Die Fach-Funde (mr000701-Jahressummenzeile, kr000511-Ende 2007,
nt001801 als Querschnitt) sind Eigenheiten der Quelle — der Server
verhält sich korrekt (ehrliche Extrakte/Fehler, Perioden-Label). Sollte
eine künftige Register-Version diese Kanten glätten, sind die Rubrics
entsprechend anzupassen. Korrektur 2026-12-18: die ursprüngliche
mr000701-Deutung ("Optionsliste ohne Daten für alte Jahre") war falsch —
die Nutzerbeobachtung (1995||mm liefert Daten) hielt der Prüfung stand;
behoben wurde der Server-Bug, der bei gewählter Zeit den ehrlichen
Extrakt fälschlich als Fehler "Seite blieb ohne Daten" verworfen hat.
Delta 4a (2026-12-18): Die "Insgesamt 2023"-Summenzeile abgeschlossener
Jahre kippte die Klassifikation (Regel 2b) — seit SumRowsPreserved wird
sie als eigene Zeile mit Label 1:1 übernommen; der Testfall prüft nun
die Jahressumme 3 267 statt des Extrakt-Fallbacks.

**Zahlen in Assertions:** Modelle formatieren Zahlen um (341982 →
„341 982"). Deshalb: Tabellen-IDs und Jahre deterministisch per
`icontains`, Zahlenwerte über `llm-rubric` (mit exaktem Soll-Wert im
Rubric-Text).

## Assertion-Strategie

- **Fakten deterministisch** (`contains`/`javascript`): Die Werte sind aus
  Fixtures/Register verifiziert (Gotha Jan 2023 = 3 999; 2023/24 = 1 231
  Absolventen …). Kein LLM-Richter für Zahlen.
- **Prozessqualität** (`llm-rubric`): Quellenangabe, Zeitraum-Label,
  Einheiten-Kennzeichnung, ehrlicher Umgang mit Fehlermeldungen.
- **Effizienz** (Metriken): Latenz und Tokens misst PromptFoo automatisch.
  Die **Anzahl der Tool-Aufrufe** ist die Kernmetrik aus unserer Analyse —
  je nach PromptFoo-Version über das Transkript des MCP-Providers als
  eigene `javascript`-Assertion oder interim über llm-rubric („hat das
  Modell die Jahreswahl genutzt statt Einzelmonate abzurufen?").
- **Volatilität:** „aktuell"-Werte ändern sich monatlich. Assertions nur auf
  abgeschlossene, historische Zeiträume legen (bis „Dez 2024"); für
  „aktuell" nur Struktur prüfen (letzte Zeile existiert, kein fester Wert).

## Reproduzierbarkeit

- Register-Stand pinnen: der Eval-Lauf soll gegen einen **festen
  register.json-Stand** laufen (Git-Commit notieren). Während
  `register:anreichern` läuft, keine Eval starten.
- Der Server ist deterministisch und ohne LLM — zwei Läufe mit gleichem
  Tool-Call-Pfad liefern identische Daten; Varianz kommt nur vom Modell.

## Offene Punkte beim Aufsetzen

- Exakte MCP-Provider-Syntax gegen die installierte PromptFoo-Version
  verifizieren (s. https://www.promptfoo.dev/docs/providers/mcp/):
  ältere Versionen nutzen `config.mcp.servers`, neuere `config.server`.
- Anzahl der Tool-Aufrufe pro Testfall: prüfen, ob der Provider das
  Transkript in der Assertion-Umgebung exponiert; sonst Interimslösung
  llm-rubric.
- Modelle-Vergleich: denselben Testblock gegen 2–3 Modelle laufen lassen
  (z. B. mistral-large vs. kleineres Modell) — Score-Unterschied bei
  Klasse 2/6 zeigt Tool-Nutzungseffizienz.

## Erster voller Lauf (2026-12-18, Registerstand 1 093 Einträge)

Modellvergleich, je 17 Tests (jeweils `--output` in ergebnisse*.json, nicht
eingecheckt):

| Modell | Pass (Lauf 1/2) | Dauer | Bemerkung |
|---|---|---|---|
| mistral-small-latest | 9/17 bzw. 7/17 | ~2–3 min | hohe Lauf-zu-Lauf-Varianz |
| mistral-large-latest | 14/17 bzw. 13/17 | ~3 min | deutlich stabiler |

**Befunde (nach Suitte-Bereinigung, s. u.):**

1. **Fachlichkeit des MCP-Servers: unauffällig.** In keinem der Läufe lieferte
   ein Werkzeug falsche Daten — alle Fehler entstehen in der Modellschicht
   (falsche Tabelle gewählt, falsche Spalte gelesen, Strategie abgebrochen).
   Die Ehrlichkeits-Tests bestätigen das Serververhalten: Robustheit 2030
   (sprechender Fehler, keine Halluzination), Discovery (leere Treffer),
   Insolvenzverfahren (matrix → ehrlicher Extrakt), Bruttomonatsverdienste
   (nt-Querschnitt), Viehbestand (Zeitraum klar benannt).
2. **Modellklassen-Fehler** (v. a. small): falsche Treffer-Wahl aus der
   OR-Suche (GM000801 statt mr000802, KV000630 statt km000612), Spalten-
   verwechslung (62 894 statt 30 570 EUR; 646 949 Übernachtungen statt
   257 240 Ankünfte), Abbruch nach Suchergebnis-Aufzählung statt Abruf
   (Regionalansicht), Teilabdeckung beim Zeitbereich. Large löst die meisten
   davon, ist aber nicht deterministisch (läuft-fix schlug z. B. Steuern aus).
3. **Register-Befund (Datenqualität, Verbesserungskandidat):** km000612
   (Bauhauptgewerbe nach Kreisen) trägt im Register den generischen Titel
   „Ergebnisse nach Kreisen" — die Themensuche kann die Tabelle nicht finden
   (nur über das Thema „Baugewerbe" erreichbar, nicht über
   „Bauhauptgewerbe"). Beide Modelle fielen ehrlich auf KV000630
   (Vierteljahreswerte) zurück. Verbesserung: Titel aus Katalogkontext
   anreichern.
4. **Lauf-zu-Lauf-Varianz:** Agentenpfade sind nichtdeterministisch (auch bei
   Temperature 0); verlässliche Aussagen brauchen Wiederholungen
   (`--repeat N`) oder Fokussierung auf die deterministischen Assertions.

**Suite-Bereinigungen (2026-12-18, kein Weakening — nur Formattoleranz und
legitime Alternativquellen; die Ground-Truth-Werte bleiben exakt geprüft):**

- Zahl-Assertions von `icontains` auf `regex` mit Tausendertrenner-Toleranz
  (3.999/3999, 1.261/1261, 2.207/2207, 4.582/4582) — das Modell formatiert
  deutsch, die Werte waren korrekt.
- ID-Assertions akzeptieren legitime Alternativtabellen mit identischem
  Wert: kr000701 (neben mr000701), km000802 (neben mr000802), gg000106
  (neben kr000106); Viehbestand akzeptiert kr000511 (2007, ehrlicher
  Zeitraum) ODER neueren Stand über kt000501 (seit Register-Update).
- promptfoo-regex ist case-sensitiv und kennt keine `(?i)`-Flags — Muster
  als Zeichenklassen (`[MmKk][Rr]000701`).
- Bekanntes Issue: Tourismus-Fall ist modellseitig instabil
  (Ankünfte/Übernachtungen-Spaltenverwechslung). Das Bauhauptgewerbe-
  Suchproblem (Befund 3) ist seit der Register-Titel-Anreicherung behoben.

## Analyse-Klasse „Tiefe" (2026-12-18)

Drei Mehrschritt-Tests (`analyse`-Prompt): Multi-Region, Rechnung über
Werkzeugdaten, Zeitreihenvergleich. Ground Truth per Live-Sonde gegen das
echte Register berechnet (kr000102 jahr=2014/2024 als Querschnitte; kr001302
region=61/90):

- **Bevölkerungsentwicklung Landkreise 2014–2024:** Thüringen gesamt
  2 156 759 → 2 100 277 (−2,6 %); Unstrut-Hainich −9,0 %; Gotha +0,3 %;
  Wartburgkreis +23,1 %. Effizienter Pfad: 2 Querschnitts-Abrufe.
- **Größter prozentualer Rückgang (Top 3):** Unstrut-Hainich −9,0 %,
  Saalfeld-Rudolstadt −8,7 %, Greiz −7,6 %.
- **Schulabgänger ohne Hauptschulabschluss Eichsfeld vs. Thüringen:**
  Eichsfeld 46 → 77, Thüringen 1 118 → 2 270 (Schuljahre 2013/14–2024/25),
  beide steigend, Landesanstieg prozentual stärker. Effizienter Pfad:
  2 Regionalansichten.

**Ergebnisse (20 Tests):**

| Modell | Pass | Dauer |
|---|---|---|
| mistral-large-latest | **17/20** | ~4 min |
| mistral-small-latest | 10/20 | ~3 min |

Analyseklasse im Detail (Erstlauf): Large löst Bevölkerungsübersicht und
Schulabgängervergleich sauber; die Top-3-Frage fiel im Erstlauf — nach dem
Repeat-Lauf präzisiert: Hauptursache war das fehlende Zeitfenster in der
Frage (Modell verglich legitim ab 1994), daneben ein Lauf am
12-Runden-Budget durch Einzelabrufe statt der 2-Querschnitts-Strategie
(Effizienzbefund). Mit gepinntem Fenster: 3/3 (s. Repeat-Lauf unten). Small findet kr000102
über die Themensuche nicht (weicht auf kr000108/109, 30.6.-Stichtage und
2011→2023 aus — ehrlich, aber falsche Quelle/Fenster) und rechnet Top-3 mit
abweichenden Prozenten. Der Schulabgängervergleich gelang Small — die
Regionalansicht mit den zwei festen Regionen ist der einfachste Pfad.

**Voraussetzung geschaffen:** Register-Titel-Anreicherung (73 generische
Katalog-Linktexte durch Seiten-h1 ersetzt, u. a. km000612 → „Bauhauptgewerbe -
Monatsdaten nach Kreisen ab 2018 in Thüringen" — Commit 8f5c3c9). Die
Themensuche findet km000612 jetzt; der frühere Bauhauptgewerbe-Fail sollte
bei künftigen Läufen entfallen. Die Titel-Regel läuft künftig automatisch in
`register:anreichern` mit (spec EnrichRegister-Guidance).

## Wiederholungslauf `--repeat 3` (mistral-large-latest, 60 Runs, 2026-12-18)

**53/60 PASS (88 %), 0 Fehler, ~10 min.** Je Test 3 Wiederholungen:

- **16/20 Tests stabil 3/3** — darunter alle Ehrlichkeits- und Effizienztests,
  beide Single-Facts, der Zeitbereich (Dashboard-Pfad), die Regionalansicht
  und die Analyse-Fragen „Bevölkerungsentwicklung" und „Schulabgänger
  Eichsfeld vs. Thüringen". Der Register-Titel-Fix zeigt Wirkung:
  Bauhauptgewerbe (km000612) von 0/3 auf **3/3**.
- **Zwei Suite-Defekte gefunden und behoben** (beide durch den Repeat-Lauf
  sichtbar geworden):
  1. Tourismus: Die ID-Regex `[MmKk][Rr]000802` konnte **km**000802 nie
     matchen (zweiter Buchstabe „m", nicht „r") — alle drei korrekten
     Antworten (257 240, km000802) wurden falsch gewertet. Korrigiert auf
     `[MmKk][MmRr]000802`; Verifikation repeat 3: 2/3 (Rest ist echte
     Modellvarianz in der Quellenwahl).
  2. Analyse Top-3: Die Frage nannte kein Zeitfenster, die Rubrik verlangte
     aber 2014→2024 — das Modell wählte legitim andere Fenster (z. B. ab
     1994 → −26 %). Zeitfenster in der Frage gepinnt („in den vergangenen
     zehn Jahren (2014 bis 2024)"); Verifikation repeat 3: **3/3**.
- Echte Restvarianz (Modellschicht, kein Suite-Bug): Steuern 2/3 (in einem
  Lauf falsche Spalte: 62 894 statt 30 570 EUR), Wanderungssaldo 2/3 (ID
  einmal nicht genannt), Tourismus 2/3 (Quellenwahl). Mit den beiden
  Suite-Fixes liegt die bereinigte Quote bei ~57/60 (95 %).
- Fazit Repeat: Die Aussagekraft der Suite hängt an format- und
  quellenfairen Assertions; `--repeat 3` gegen ein starkes Modell ist das
  richtige Regime für künftige Läufe (einzelne Läufe sind zu verrauscht).
