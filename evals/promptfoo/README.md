# tls-statistik — PromptFoo-Evaluation (Gerüst)

Evaluation des MCP-Servers über **LLM-gesteuerte Werkzeugnutzung**: PromptFoo
agiert als MCP-Client (Provider `mcp`), exponiert `tabellen_suchen` /
`tabelle_abrufen` einem konfigurierten Modell und bewertet, **wie** das Modell
die Tools einsetzt — nicht nur, was es am Ende antwortet.

Vergleichsmaßstab ist die manuelle Effizienz-Analyse (SESSIONS 2026-12-17) und
die Delta-3-Live-Akzeptanz: dieselben Ground-Truth-Werte, dieselben
Szenario-Klassen — jetzt aber mit dem Modell im Loop.

## Setup (einmalig)

```bash
npm install -g promptfoo@latest   # oder devDependency
export PROMPTFOO_API_KEY=...      # falls Cloud-Features genutzt werden
# Modell-Zugang je Provider (z. B. MISTRAL_API_KEY / OPENAI_API_KEY)
```

Ausführen (aus dem Repo-Stamm):

```bash
npx promptfoo eval -c evals/promptfoo/promptfooconfig.yaml
npx promptfoo view                  # UI mit Latenz/Tokens/Scores
```

## Aufbau

| Ebene | Inhalt |
|---|---|
| `promptfooconfig.yaml` | Provider (MCP-Server + Modell), Assertions-Defaults, Metriken |
| `prompts/*.txt` | Aufgabentypen mit `{{variablen}}` (Single-Fact, Zeitbereich, Vergleich, Robustheit, Einheiten, Discovery) |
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
