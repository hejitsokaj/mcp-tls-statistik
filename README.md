# tls-statistik — MCP-Server-Prototyp (TLS-Datenbank)

MCP-Server (stdio), der einem LLM-Agenten (z. B. LibreChat) gezielten Zugriff
auf die Datentabellen des Thüringer Landesamts für Statistik
(statistik.thueringen.de) gibt. Zwei Werkzeuge — `tabellen_suchen`
(Register-Suche) und `tabelle_abrufen` (Live-Abruf mit ehrlicher Typ-/
Status-Klassifikation) — plus CLI-Befehle zur Registerpflege
(`register:update`, `register:anreichern`). Vollständig deterministisch:
kein LLM-Aufruf, kein Embedding, kein Datenbankserver.

## Setup

```bash
npm install
npm run build        # TypeScript kompilieren (dist/server.js)
npm test             # Offline-Tests (Fixtures, kein Host-Kontakt)
npm run test:live    # Live-Smoke gegen statistik.thueringen.de (bewusst separat)
```

## Start (MCP-Client, z. B. LibreChat)

```yaml
mcpServers:
  tls-statistik:
    command: node
    args: ["C:/Code/mcp-tls/dist/server.js"]
```

Ohne Build alternativ: `command: npx`, `args: ["tsx", "C:/Code/mcp-tls/src/server.ts"]`.

## Konfiguration (Env)

| Env | Bedeutung | Standard |
|---|---|---|
| `TLS_STATISTIK_CACHE_TTL_MS` | Cache-TTL | 24 h |
| `TLS_STATISTIK_REGISTER` | Pfad zu register.json | `register.json` |
| `TLS_STATISTIK_USER_CONTEXT` | Nutzerkennung (Cache-Schlüssel) | — (global) |
| `TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS` | Mindestabstand zwischen Requests | 250 ms |

Ohne `TLS_STATISTIK_USER_CONTEXT` cachet der Prototyp global — vor
Produktivbetrieb user-scoped stellen (siehe `src/cache.ts`).

## Dokumentation

- [`TOOLS.md`](TOOLS.md) — alle Tools/Befehle: Beschreibung, Input, Output, Besonderheiten
- [`specs/tls-statistik.allium`](specs/tls-statistik.allium) — Verhaltensspezifikation (Allium v3)
- [`PLAN.md`](PLAN.md) — Arbeitsprogramm, Phasen, Abnahmekriterien, Ausbaustufen
- [`SESSIONS.md`](SESSIONS.md) — aktueller Stand + Session-Protokoll (Append-only)
- `verifikation-*.md` — empirische Vorprüfungen: [URL-Endpunkte](verifikation-url-endpunkte.md),
  [Zeitwahl-Präfixe](verifikation-zeitwahl-tabellenpraefixe.md),
  [Portrait-Ansichten](verifikation-portrait-ansichten.md),
  [Portrait-Zeitreihe](verifikation-portrait-zeitreihe.md),
  [Regional-Jahreswahl](verifikation-regional-jahreswahl.md)
- [`evals/promptfoo/`](evals/promptfoo/README.md) — LLM-gesteuerte Evaluation der Werkzeugnutzung
