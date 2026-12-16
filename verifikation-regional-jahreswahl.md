# Verifikation: Regionalansicht mit Jahreswahl (portrait.asp, AnzeigeJahr)

Datum: 2026-12-17 · Anlass: Nutzervorgabe Delta 3 (Hinweis-URL mit
`daten=monat&AnzeigeJahr=2024`) + Effizienz-Analyse (rollierendes
23-Monats-Fenster der Regionalansicht, SESSIONS 2026-12-17).

## Ausgangspunkt

Nutzer-URL:
`portrait.asp?TabelleID=KM000322&auswahl=krs&nr=67&Aevas2=Aevas2&daten=monat&AnzeigeJahr=2024&ersterAufruf=x`

Frage: Kann die Regionalansicht zeitlich gesteuert werden (Jahreswahl),
statt nur das rollierende Fenster (letzte ~23 Monate) zu liefern?

## Messreihen (jeweils mit HTTP-Schicht des Servers, Windows-1252, Parser)

### 1. KM000322 (km-Monatstabelle, ListeJahre 2021–2026, Region 67)

| Variante | URL-Parameter | Ergebnis |
|---|---|---|
| A Nutzer-URL komplett | `auswahl=krs&Aevas2=Aevas2&daten=monat&AnzeigeJahr=2024&ersterAufruf=x` | 24 Zeilen Jan 2023 – Dez 2024 (Vorjahr+Jahr) |
| B minimal | `nr=67&daten=monat&AnzeigeJahr=2024` | **12 Zeilen Jan 2024 – Dez 2024** |
| C | `AnzeigeJahr=2023` | **12 Zeilen Jan 2023 – Dez 2023** (Jan 2023 = 3 999, deckt sich mit sachlich 2023/01) |
| D | `daten=monat` ohne `AnzeigeJahr` | 23 Zeilen Jan 2025 – Nov 2026 (rollierendes Fenster) |
| E | `daten=jahr&AnzeigeJahr=2024` | identisch zu B — **`daten` steuert nichts** |
| F | `daten=quartal&AnzeigeJahr=2024` | identisch zu B |
| G | `AnzeigeJahr=2021` | 6 Zeilen Jul 2021 – Dez 2021 — Serie beginnt ehrlich mitten im Jahr |
| H Referenz | `nr=67&daten=jahr` (heutiger Server-Abruf) | 23 Zeilen Jan 2025 – Nov 2026 |
| I | `nr=63&AnzeigeJahr=2023` (Wartburgkreis) | 12 Zeilen Jan 2023 – Dez 2023 (Jan = 4 582, deckt sich mit sachlich) |

### 2. Andere Tabellenarten (jeweils Region 67, mit/ohne AnzeigeJahr)

| Tabelle | Art / ListeJahre | ohne AnzeigeJahr | mit AnzeigeJahr (aus LJ) | mit AnzeigeJahr (außerhalb LJ) |
|---|---|---|---|---|
| kr001302 | kr-Schuljahr, LJ 1995–2025 | **ok**, 31 Zeilen 1994/95–2024/25 | **nicht_unterstuetzt** (Layout ändert sich, keine Zeitreihe mehr) | — |
| kr000311 | kr-Jahresdurchschnitt, LJ 2021–2025 | nicht_unterstuetzt (Kreuztabelle) | nicht_unterstuetzt | Leerhülle (15 558 B) |
| kt000118 | kt-Thema, LJ 1998–2025 | nicht_unterstuetzt | nicht_unterstuetzt (identisch) | — |
| kz000121 | kz, LJ 0000 (pseudo) | nicht_unterstuetzt | **Leerhülle** (15 332 B) | Leerhülle |
| km000321 | km, LJ 2007–2021 | ok, 18 Zeilen Jan 2020–Jun 2021 | **ok, 12 Zeilen 2015** | Leerhülle (2023/2024 ∉ LJ) |
| km000451 | km, LJ 2019–2022 | — | **ok, 12 Zeilen 2020** | — |
| **km000662** | km, LJ nur 2026 | — | **nicht_unterstuetzt** (Ausnahme innerhalb km!) | — |
| kv000101 | kv-Quartal, LJ 1999–2026 | — | **ok, 4 Zeilen „1.–4. Vierteljahr 2024“**; 2010 ebenso | — |

Rohdaten/HTML: `C:/Users/nbe/AppData/Local/Temp/tls/delta3/` (Sonden 1–3).

## Befunde (empirisch gesichert)

1. **`AnzeigeJahr=J` filtert die Zeitreihe der Regionalansicht auf das
   Jahr J** — nachgewiesen für Monatstabellen (km) und Quartalstabellen (kv).
   `daten=…` ist dabei irrelevant (monat/jahr/quartal liefern identische
   Seiten); die minimale wirksame Variante ist
   `portrait.asp?TabelleID=…&nr=R&daten=jahr&AnzeigeJahr=J`.
2. **`ListeJahre` (Register: `portrait_jahre`) ist die Optionsliste für
   `AnzeigeJahr`.** Ein Jahr außerhalb ListeJahre liefert die bekannte
   exakte Leerhülle (15 558 B bzw. gs/kz: 15 332 B) — stiller
   Datenverlust, wenn unvalidiert abgerufen.
3. **Keine ausnahmslose Regel — auch hier pro Tabelle prüfen:**
   - kr001302 (Schuljahr): `AnzeigeJahr` zerstört die konfektionierbare
     Zeitreihe (nicht_unterstuetzt) — Jahreswahl dort unzulässig.
   - km000662: konfektioniert trotz gültigem AnzeigeJahr=2026 nicht
     (einzige km-Ausnahme der Stichprobe).
4. Werte sind konsistent zur sachlichen Ansicht (Jan 2023 Gotha 3 999,
   Wartburgkreis 4 582) — gleiche Datenquelle, keine Transformation.
5. Der Nutzer-URL zeigt mit `ersterAufruf=x` zusätzlich das Vorjahr (24
   Zeilen); für den Server ist das nicht nötig — minimale Variante reicht.

## Konsequenzen für Delta 3 (Vorschlag)

- `tabelle_abrufen` mit `region` + neuem Parameter `jahr`: Regionalansicht
  mit `AnzeigeJahr=J`, **validiert gegen `portrait_jahre`** (sprechender
  Fehler mit verfügbaren Jahren, nie still die Leerhülle).
- Nur anbieten, wo es empirisch konfektionierbar ist: neues Registerfeld je
  Tabelle (Scan im `register:anreichern`: ein Abruf mit
  AnzeigeJahr=<neuestes ListeJahr>, prüfen ob `parseTablePage` status ok),
  z. B. `regional_zeitwahl: "jahr" | "keine"`.
- Damit deckt der Anwendungsfall „Gotha & Wartburgkreis 2023 bis aktuell“
  monatlich ab: 2 Regionen × 2 Jahre (2023, 2024) via `region`+`jahr` plus
  rollierendes Fenster für 2025+ — **4 statt 26 Abrufen**.
