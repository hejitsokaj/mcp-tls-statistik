# AGENTS.md — Projektregeln tls-statistik (MCP-Server-Prototyp)

## Sprache

Antworten, Dokumentation und Commit-Messages auf Deutsch; Code-Bezeichner
und die englische Allium-Spec (`specs/tls-statistik.allium`) bleiben wie sie sind.

## Session-Handoff (SESSIONS.md — Pflicht)

- Zu Session-Beginn `SESSIONS.md` vollständig lesen — der Abschnitt „Aktueller
  Stand" ist die Quelle der Wahrheit.
- Zu Session-Ende bzw. nach jeder substanziellen Änderung: „Aktueller Stand"
  aktualisieren und einen datierten Eintrag **oben** im Protokoll ergänzen
  (Append-only). `SESSIONS.md` wird mit dem zugehörigen Code committet.

## Funktionsdokumentation (TOOLS.md — Pflicht)

- `TOOLS.md` dokumentiert alle Tools/Funktionen (Beschreibung, Input, Output,
  Besonderheiten).
- **Bei jeder Änderung an einem Tool/Funktion** (Signatur, Verhalten,
  Fehlerbehandlung) muss `TOOLS.md` im selben Commit mitgeändert werden.
  Verhaltensquelle ist die Spec `specs/tls-statistik.allium`; bei
  Verhaltensänderungen zuerst die Spec anpassen (/tend), dann Code, Tests
  und TOOLS.md.

## Allium-Loop

Spec (`specs/tls-statistik.allium`), Tests und Code werden per
gather → act → verify in Übereinstimmung gehalten: Verhaltensänderungen
beginnen in der Spec, danach Implementierung + Tests; keine Tests schwächen,
sondern die Spec korrigieren. Allium-CLI (v3.10.0) ist installiert — nach
jeder Spec-Änderung `allium check specs/tls-statistik.allium` ausführen und
Warnungen beheben; an Checkpoints zusätzlich `allium analyse` und
`allium plan` (Test-Obligations gegen die Tests prüfen).
