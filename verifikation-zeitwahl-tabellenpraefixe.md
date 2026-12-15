# Verifikation: `&zeit=`-Konventionen der TabAnzeige.asp je Tabellen-Präfix

Stand: 2026-12-15 · Basis: `register.json` (987 Einträge), delta-spec-2,
Nutzer-Beobachtungen zu den Präfixen. **Status: Beobachtungen, keine Spec-Änderung.**

## Methodik (zum Nachprüfen)

Zwei unabhängige Verfahren, alle Requests mit `User-Agent: tls-statistik-mcp-prototyp/0.1`,
max. 1 Request/s, Pipes im URL-Parameter percent-kodiert (`||` → `%7C%7C`):

1. **Passiv (Seiten-Selbstauskunft):** Die Zeitwahl-Leiste jeder Seite listet
   ihre gültigen Werte selbst — als `<option value='JJJJ||CODE'>Label</option>`
   (im HTML teils innerhalb von `document.write(...)`-Strings und NOSCRIPT-
   Blöcken). Extrahiert wurden je Tabelle: alle `value`-Codes, das zugehörige
   Anzeige-Label und die `selected`-Voreinstellung. Stichproben: je Präfix
   2–3 Tabellen (bevorzugt IDs aus sample.csv), siehe Abschnitt „Belege".
2. **Aktiv (Probes):** Abruf von `TabAnzeige.asp?tabelle={id}&zeit={wert}`
   und Vergleich der Datentabelle gegen den Default-Abruf. Kategorien:
   - **WIRKT** — Tabelle mit anderen Werten/anderem Gebietsstand als der Default,
   - **KEINE ÄNDERUNG** — identische Tabelle (Default traf den Wert bereits),
   - **LEER (ohne Tabelle)** — Seite ohne `table_db`,
   - **LEER (ohne Datenzeilen)** — `table_db` mit Kopf, aber 0 Datenzeilen.

Alle abgerufenen Seiten liegen unter
`C:\Users\nbe\AppData\Local\Temp\tls\delta2\` (`{id}.html` = Default,
`{id}_{zeit}.html` = Variante), Zusammenfassungen in `phaseA.json`/`phaseB.json`/`fullscan.json`.
Jeder Befund unten nennt die URL-Form zum Nachvollzug.

## Zentraler Befund: Der Zeit-Code ist **pro Tabelle**, nicht pro Präfix

Die Seiten deklarieren ihre gültigen `zeit=`-Werte selbst. Präfix-Regeln
(„kr nimmt immer 99") stimmen nur als Häufigkeit, nicht als Gesetz — im
eigenen Präfix gibt es Ausnahmen:

| Präfix | Nutzer-Annahme | Verifiziert an | Befund |
|---|---|---|---|
| kr | `99`, selten `00`, `d1` bei Durchschnitt | kr000401, kr000618, kr001302 | `99` ✓ (2 Tabellen), **aber kr001302 (Schuljahrestabelle) nutzt `se`**; `00` auf kr000401 → LEER; `d1` in keiner Stichprobe gefunden |
| ld | „generell/universell, zeit wie kr" | ld000525, ld001882 | **gemischt**: ld001882 `99`, ld000525 nur `2010\|\|00` (einzige Wahl) |
| ge | „zeit wie kr" | ge001623, ge000103 | **gemischt und nicht wie kr**: ge001623 `00`, ge000103 `s1` (Stichtag 31.12.) |
| kt | „zeit wie kr" | kt000118, kt000103 | **nicht wie kr**: beide `s1` (Stichtag 31.12.), nicht `99` |
| gg | (nicht in Nutzerliste) | gg000501, gg000707 | **gemischt**: gg000501 `00`, gg000707 `s1` |
| km | `JJJ\|\|MM` | KM000322, km000321 | `JJJJ\|\|MM` ✓ (vierstelliges Jahr; „Jun 2021"-Labels) |
| mr | `JJJJ\|\|mm` | MR001931, MR000602 | ✓ (Monats-Reihe im Jahresraster) |
| mt | „zeit wie mr" | mt000618, MT000341 | ✓ `JJJJ\|\|mm` |
| vr | `JJJJ\|\|"vv"` | vr001601, VR000606 | ✓ `vv`; Sonderoption `9999\|\|99` = „Alle Vierteljahre" (vr001601) |
| vt | „Quartal und Thema" | VT000619, VT000611 | ✓ `JJJJ\|\|vv` (wie vr) |
| zr | „Zeitreihe jährlich" | zr000101, zr000802 | ✓ **keine Jahreswahl**: einziges Pseudo-Option `0000\|\|01`, Seite zeigt die ganze Reihe; `zeit=2015\|\|01` → LEER (ohne Tabelle) |
| zt | „Jahr und Thema" | zt000642, zt002204, ztw00232 | ✓ wie zr: Pseudo-Option `0000\|\|01`, ganze Reihe, keine Jahreswahl |

Nicht in der Nutzerliste geprüfte Präfixe (Stichproben): gt `99` ✓, nt gemischt
(nt010101 `99`, nt000420 nur `2018||z2`), lm gemischt (lm000401 `JJJJ||MM`
Monate, LM000412 `k0`–`k8` kumulierte Monate „Jan – {Monat} {JJJJ}"), kv/nm
`JJJJ||v1..v4` („1.–4. Vierteljahr"), gm `JJJJ||MM`, gs fixer Zensus-Stichtag
(`2022||sz`, Gebietsstand 15.5.2022, teils ohne Optionsliste), gz/kz/lz/lg
feste Pseudo-Optionen (`0000||06`, `0000||01`, `0000||02`, `0000||00`) ohne
Jahreswahl.

## Code-Katalog (decodiert aus den Options-Labels)

| Code | Bedeutung (Label-Beleg) | Aktive Probe |
|---|---|---|
| `99` | Jahr (`„2025"`); auf 99-Tabellen Gebietsstand = Jahresende/Vorjahr (kr000401 `2015\|\|99` → Gebietsstand 31.12.2014, Erfurt 293) | WIRKT |
| `00` | Jahr (`„2012"`), Gebietsstand 1.1. (ge001623 `2000\|\|00` → Gebietsstand 1.1.2000) | WIRKT auf 00-Tabellen; **LEER auf 99-Tabellen** (kr000401 `2015\|\|00`) |
| `se` | Schuljahr, **Jahr = Schuljahresende** (Label `'2023\|\|se' → „Schuljahr 2022/2023"`) | WIRKT: kr001302 `2023\|\|se` zeigt Gotha **1 261** = Schuljahr 2022/23 der validierten Portrait-Reihe (kein 1 231, das ist 2023/24!). Groß/Kleinschreibung egal (`se` = `SE`) |
| `s1`/`S1` | Stichtag 31.12. des Jahres (Labels `„31.12.2025"`), nicht Schuljahr! | WIRKT: ge000103 `2015\|\|s1` → Gebietsstand 31.12.2015; kt000118 `2010\|\|s1` → 31.12.2010 |
| `mm` | Monat innerhalb Jahresraster (Monatsreihe) | WIRKT: MR001931 `2020\|\|mm`, mt000618 `2000\|\|mm` |
| `MM` (01–12) | konkreter Monat (Labels `„Jun 2021"`) | WIRKT: KM000322 `2022\|\|06` → Gebietsstand 1.1.2022 (bestätigt delta-spec-2); km000321 `2008\|\|05` |
| `vv` | Vierteljahresraster | WIRKT: vr001601 `2000\|\|vv`, VT000619 `2015\|\|vv` |
| `v1`–`v4` | 1.–4. Vierteljahr (Labels `„2. Vierteljahr 2026"`) | WIRKT: kv000101 `2000\|\|v3`, nm001831 `2010\|\|v2` |
| `k0`–`k8` | kumulierte Monate „Jan – {Monat}" (LM000412: `k8` → „Jan - Sep 2026") | WIRKT: LM000412 `2008\|\|k4` |
| `z2` | tabellenspezifische Achse (nt000420 Insolvenz nach Eröffnungsjahr, Label `„*2009 **2018"`, einzige Option `2018\|\|z2`) | `2010\|\|z2` → LEER (Jahr außerhalb der Optionsliste) |
| `sz` | Zensus-Stichtag (gs110110/gs110210, Gebietsstand 15.5.2022) | fix, keine Auswahl |
| `0000\|\|XX` | **Pseudo-Code**: keine Zeitwahl, Seite zeigt die Gesamtreihe (zr, zt, lg, gz, kz, lz) | `0000\|\|01` = KEINE ÄNDERUNG; echtes Jahr (`2015\|\|01`) → LEER |
| `9999\|\|99` | Sonderansicht „Alle Vierteljahre" (alle 8 vr-Tabellen) | nicht aktiv geprüft |

Im Vollbestand (987 Tabellen) zusätzlich decodiert:

| Code | Bedeutung (Label-Beleg) | Tabellen |
|---|---|---|
| `d1` | **„Jahresdurchschnitt {JJJJ}"** — Nutzer-Beobachtung „d1 wenn Durchschnitt" bestätigt | 4 × kr (kr000310/311/320/321) |
| `sj` | Schuljahr, Jahr = **Anfangsjahr** (`'1995\|\|sj'` → „Schuljahr 1995/1996") — andere Konvention als `se`! | 2 × kr (kr001301/1303) |
| `gb` | tabellenspezifisch (gg002131: einziges `2024\|\|gb` → „2. GemBv") | 11 × gg |
| `ws` | Wintersemester (`'1992\|\|ws'` → „1992/1993", Jahr = Anfang) | 4 × nt |
| `s0`/`s2`/`s5`–`s9` | Stichtags-Datum-Varianten (z. B. kt001505: `s7` → „15.3.2006", `s8` → „1.3.2009") | 28+ Tabellen (kr/kt/gg/ge/ld/nt) |
| `t2`/`t3` | Stichtage „3. Mai"/„3. Nov" (ge000550: `'2014\|\|t2'` → „3. Mai 2014") | 3 ge + 2 kt |
| `z1`/`z2`/`z3` | Insolvenz-Eröffnungsjahr-Achse (ld000422: `'*2010 **2017'`; nt000420: `z2`) | 5 Tabellen (ld/nt) |
| `vl` | tabellenspezifisch (ld000512, kombiniert mit `00`) | 2 × ld |
| `k0`–`kb` | kumulierte Monate (auch 2 km-Tabellen neben LM) | 4 Tabellen (km/lm) |
| `0000\|\|02` | Pseudo-Code mit Bedeutung: kr300130 „Zeitreihe mit Prognosewerten" | 1 × kr |

Nicht wiedergefunden: **`bgph99`** — in keiner der 987 Optionslisten
enthalten (vermutlich nur in Archiv-URLs außerhalb der Zeitwahlleiste).
Die Codes **`d1`** und **`gb`** aus delta-spec-2 / Nutzerliste existieren
dagegen tatsächlich (s. u.).

## Fehlerbilder (für „kein stiller Rückfall", delta-spec-2 Ä3)

1. **Falscher Code für die Tabelle** (z. B. `99` auf 00-Tabelle, `00` auf
   99-Tabelle): kr000401 `2015||00` → Seite **ohne** `table_db` (LEER);
   gg000501 `1999||99` → `table_db` mit Kopf, **0 Datenzeilen**.
2. **Jahr ohne Code** (`zeit=2015`): LEER (kr000401). Der Code ist Pflicht.
3. **Jahr außerhalb der Optionsliste** (auch bei korrektem Code):
   gz000143 `2013||06`, kz000121 `2012||02`, nt000420 `2010||z2`,
   zr000101 `2015||01` → alles LEER.
   ⇒ Der Tool-Fehler sollte lauten: „gewählter Zeitraum nicht verfügbar"
   und die verfügbaren Zeiträume (aus der Optionsliste) nennen.

## Default-Zeitraum (jeweils `selected` in der Zeitwahlleiste)

Bestätigt für: kr000401 `2025||99`, kr000618 `2025||99`, kr001302 `2025||se`,
MR001931 `2026||mm`, VT000619 `2026||vv`, KM000322 `2026||11`, ge000103
`2025||s1`, gg000707 `2010||s1`, gg000501 `2020||00`, ge001623 `2012||00`,
gt000735 `2025||99`, lm000401 `2007||12`, mt000618 `2017||mm`, nm001831
`2021||v4`, LM000412 `2026||k8`, kv000101 `2026||v2`, ld001882 `2024||99`,
ld000525 `2010||00`, nt000420 `2018||z2` — jeweils der **neueste verfügbare
Zeitraum** (bei zr/zt/gs/gz/kz/lg/lz: keine Zeitwahl). Der Default ist also
maschinell aus `selected` extrahierbar — keine Datumsheuristik nötig.

## Korrekturen zu delta-spec-2

1. **„Jahresdaten: CODE=99, NICHT 00 ("00" liefert leere Seiten)"** — zu
   allgemein. `00` ist für etliche Tabellen (gg000501, ge001623, ld000525,
   lg…) der **reguläre Jahrescode** und funktioniert aktiv. Richtig ist:
   Codes sind pro Tabelle unterschiedlich; die Optionsliste der Seite ist
   die Quelle der Wahrheit.
2. **„Schuljahr-Tabellen (kr001302): Jahres-Codes scheitern … Offen: den
   korrekten Code ableiten"** — **gelöst**: Code `se`, Jahr = Schuljahresende
   (Label „Schuljahr 2022/2023" für `2023||se`), Kreuzcheck gegen die
   validierte Gotha-Reihe bestanden (1 261 = 2022/23). Der in delta-spec-2
   Punkt 2 erwähnte Code `s1` ist **kein** Schuljahr-, sondern ein
   Stichtags-31.12.-Code.
3. delta-spec-2 Punkt 1 („voreingestellt auf den letzten verfügbaren
   Zeitraum") — bestätigt, via `selected` maschinell ablesbar.

## Konsequenz für das Register-Design (Vorschlag, noch nicht umgesetzt)

- Nicht `zeitmodus` raten oder aus dem Präfix ableiten, sondern **je Tabelle
  die Zeitwahl-Daten aus der Seite extrahieren** und ins Register schreiben:
  `zeit_codes` (value→Label), `default_zeit` (selected), ggf. abgeleitet
  `zeitmodus` (jahr | monat_raster | monat_konkret | vierteljahr_raster |
  vierteljahr | kumulativ | schuljahr | stichtag | serie | fix).
- `register:update` ist der natürliche Ort: der Scan ruft ohnehin jede
  Tabelle ab; die Zeitwahl-Extraktion kostet keinen zusätzlichen Request.
- Präfixe bleiben nützlich als Dokumentation/Häufigkeit, nicht als Regel.
- Für `tabelle_abrufen`: Parameter `jahr`/`monat`/`vierteljahr` gegen die
  pro-Tabelle extrahierte Optionsliste validieren (verfügbare Werte in der
  Fehlermeldung), Default aus `selected` übernehmen und den gewählten
  Zeitraum immer ausweisen (Label als `zeitraum`).

## Vollscan-Ergebnis (alle 987 Register-Tabellen, 15.12.2026)

Ein passiver Scan über **alle 987 Register-Tabellen** (je 1 Request, 1 req/s,
0 Fehler, alle Seiten mit `table_db` und Datenzeilen) extrahierte je Tabelle
die Optionsliste, Labels, `selected` und den Gebietsstand. Rohdaten:
`verifikation-zeitwahl-fullscan.json` (im Repo; Zeitstempel 16:39).

**Gesamtverteilung der Code-Suffixe** (Anzahl Tabellen, die den Code anbieten):

| Suffix | Tabellen | Suffix | Tabellen | Suffix | Tabellen |
|---|---|---|---|---|---|
| `99` (Jahr) | 317 | `01`–`12` (konkreter Monat/Uncode) | 167/103/… | `00` (Jahr, Gebietsstand 1.1.) | 142 |
| `mm` (Monatsraster) | 70 | `s1` (Stichtag 31.12.) | 64 | `sz` (Zensus) | 29 |
| `s2`/`s5`–`s9` (Stichtage) | 34 | `v1`–`v4`/`v6`/`v7` (Vierteljahr) | ~40 | `vv` (Vierteljahresraster) | 13 |
| `gb` | 11 | `k0`–`kb` (kumulativ) | 4 | `d1` (Jahresdurchschnitt) | 4 |
| `ws` (Wintersemester) | 4 | `t2`/`t3` (Stichtage) | 5 | `se`/`sj` (Schuljahr, s. o.) | je 2 |
| `z1`–`z3` | 5 | `vl` | 2 | | |

**Struktur der Zeitwahl im Register-Bestand:**

- **901 Tabellen** haben genau **eine** Code-Familie, **86** mehrere
  (z. B. vr: `99`+`vv`+`9999||99`; ld000512: `00`+`vl`; ge000550: `t2`+`t3`).
- **222 Tabellen** (zr, zt, kz, gz, lz, lg u. a.) haben nur Pseudo-Optionen
  (`0000||XX`) — keine Jahreswahl, die Seite zeigt die Gesamtreihe.
- **765 Tabellen** haben eine echte Jahreswahl, **739** davon mit
  `selected`-Marker (Default = neuester verfügbarer Zeitraum, s. o.).
- Präfix-Häufigkeiten bestätigen die Stichproben: kr = 132×`99`, 63×`00`,
  36×`s1`-Familie, 4×`d1`, 2×`se`, 2×`sj` …; ld = 87×`99`, 51×`00`, …;
  ge/gg/kt ebenfalls gemischt. ⇒ **Kein Präfix hat einen einheitlichen Code.**

## Belege (Stichproben mit URLs zum Nachprüfen)

Alle: `https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle={id}`
bzw. `…&zeit={wert}` mit `%7C%7C` statt `||`.

| Tabelle | Abruf | Beobachtung |
|---|---|---|
| kr000401 | Default / `zeit=2015%7C%7C99` / `zeit=2015%7C%7C00` / `zeit=2015` | 26 Zeilen (2025, Gebietsstand 1.1.2025) / **WIRKT**: 27 Zeilen, Erfurt 293, Gebietsstand 31.12.2014 / LEER ohne Tabelle / LEER ohne Tabelle |
| kr000618 | `zeit=2010%7C%7C99` | WIRKT, Gebietsstand 31.12.2010 |
| kr001302 | `zeit=2023%7C%7Cse` (und `SE`) | WIRKT, Gotha 1 261 (129/176/578/378, Summenprobe 1 261) = Schuljahr 2022/23; identisch mit Portrait-Reihe |
| gg000501 | `zeit=1999%7C%7C00` / `zeit=1999%7C%7C99` | WIRKT, Gebietsstand 31.12.1999 / Struktur ohne Datenzeilen (0) |
| ge001623 | `zeit=2000%7C%7C00` | WIRKT, Gebietsstand 1.1.2000 (Wehnde-Zeile vorhanden) |
| ge000103 | `zeit=2015%7C%7Cs1` | WIRKT, Gebietsstand 31.12.2015 |
| kt000118 | `zeit=2010%7C%7Cs1` | WIRKT, Gebietsstand 31.12.2010 |
| ld001882 | `zeit=2012%7C%7C99` | WIRKT |
| ld000525 | Default / `zeit=2010%7C%7C00` | einzige Option `2010\|\|00`, KEINE ÄNDERUNG (Default = einzige Wahl) |
| zr000101 | `zeit=0000%7C%7C01` / `zeit=2015%7C%7C01` | KEINE ÄNDERUNG / LEER ohne Tabelle |
| zt000642 | `zeit=0000%7C%7C01` | KEINE ÄNDERUNG |
| KM000322 | `zeit=2022%7C%7C06` | WIRKT, Gebietsstand 1.1.2022 (bestätigt delta-spec-2) |
| km000321 | `zeit=2008%7C%7C05` | WIRKT (174 Optionen „Jan 2007"–„Jun 2021") |
| vr001601 | `zeit=2000%7C%7Cvv` | WIRKT; Optionsliste enthält `9999\|\|99` „Alle Vierteljahre" |
| VT000619 | `zeit=2015%7C%7Cvv` | WIRKT |
| MR001931 | `zeit=2020%7C%7Cmm` | WIRKT |
| mt000618 | `zeit=2000%7C%7Cmm` | WIRKT |
| kv000101 | `zeit=2000%7C%7Cv3` | WIRKT, Gebietsstand 1.1.2000 |
| nm001831 | `zeit=2010%7C%7Cv2` | WIRKT |
| LM000412 | `zeit=2008%7C%7Ck4` | WIRKT (Labels „Jan – {Monat}") |
| lm000401 | `zeit=2006%7C%7C03` | WIRKT |
| gz000143 | `zeit=2013%7C%7C06` | LEER ohne Tabelle (nur Pseudo `0000\|\|06` gültig) |
| kz000121 | `zeit=2012%7C%7C02` | LEER ohne Tabelle |
| nt000420 | `zeit=2010%7C%7Cz2` | LEER ohne Tabelle (einzige Option `2018\|\|z2`) |
| gs110110 | `zeit=2022%7C%7Csz` | KEINE ÄNDERUNG (fixer Zensusstichtag) |
| gt000735 | `zeit=2020%7C%7C99` | WIRKT, Gebietsstand 31.12.2020 |
| lg000001 | `zeit=0000%7C%7C00` | KEINE ÄNDERUNG |
