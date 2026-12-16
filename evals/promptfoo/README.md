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
