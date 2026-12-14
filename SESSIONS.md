# SESSIONS.md — tls-statistik (MCP-Server-Prototyp)

## Aktueller Stand

- Auftrag: Prototyp eines MCP-Servers „tls-statistik" (Register + Live-Abruf)
  für die Datentabellen des TLS auf statistik.thueringen.de — siehe
  `konzept-tls-mcp-prototyp-brief-für-vibe-code.md`.
- Referenz-Doku: Struktur/Phasen/Abnahmekriterien in `PLAN.md`;
  verhaltensbezogene Spezifikation in `specs/tls-statistik.allium` (Allium v3).
- Status: **Spec und Plan erstellt, Implementierung noch nicht begonnen.**
- Getroffene Entscheidungen: TypeScript + `@modelcontextprotocol/sdk` (stdio);
  Spec-Inhalte Englisch; Plan = Implementierungsplan.
- Allium-CLI ist nicht installiert; Spec wurde manuell gegen die Allium-
  Sprachreferenz validiert. Nach Installation: `allium`-Strukturcheck nachziehen.
- Offene Punkte: Phase 1 (URL-Verifikation) beantwortet die vier
  `open question`s in der Spec; danach Spec per /tend aktualisieren.
- Hinweis: In diesem Repo besteht die Pflicht, SESSIONS.md zu Session-Beginn zu
  lesen und bei substanziellen Änderungen fortzuschreiben (Protokoll unten,
  Append-only).

## Protokoll

### 2026-12-14 — Spec und Plan erstellt
- Brief vollständig ausgewertet; Klärung mit Nutzer: TypeScript statt Python,
  Plan als Implementierungsplan, Spec-Inhalte Englisch.
- `specs/tls-statistik.allium` erstellt (Entitäten RegisterEntry/SearchOutcome/
  SearchHit/TableData/CacheEntry, Regeln SearchRegister/ServeFromCache/
  FetchLive, Contracts TlsHttpSource/TablePageParser, Config, zwei Register-
  Defaults kr001302 + zr000101, Surfaces TableSearch/ServedTable, Invariante
  CacheKeyUniqueness, 4 open questions).
- Manuelle Validierung gegen Allium-Sprachreferenz (CLI fehlt); Sum-Typen
  zugunsten Optional-Feld `regions` vermieden, abgeleitete Werte einzeilig.
- `PLAN.md` erstellt: 10 Phasen (0–9) mit Abnahmekriterien, Testmatrix zu den
  7 Abnahmekriterien des Briefs, Spec-Mapping auf Module.
- Offen: Implementierung (Phase 0 ff.), URL-Verifikation, Fixtures, README.
