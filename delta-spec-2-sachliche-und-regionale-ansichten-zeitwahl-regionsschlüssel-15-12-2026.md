# Delta-Spec 2: Ansichten, Zeitwahl und Regionsschlüssel

## Kontext: verifizierte Struktur der TLS-Datenbank (Stichproben vom 15.12.2026)

Alle Punkte per Stichprobe gegen die Live-Seite geprüft:

1. **Sachliche Ansicht:** `TabAnzeige.asp?tabelle={id}` liefert Regionen als Zeilen, Merkmale als Spalten, voreingestellt auf den letzten verfügbaren Zeitraum. Verifiziert: kr001302 zeigt Gotha 1 287 (Schuljahr 2024/25), kr000401 zeigt Stadt Erfurt 301 (Jahr 2025).
2. **Zeitwahl in der sachlichen Ansicht** per URL-Parameter `&zeit=JJJJ%7C%7CCODE` (Pipes percent-kodiert):
   - Jahresdaten: `CODE=99`, NICHT "00" ("00" liefert leere Seiten). Verifiziert: kr000401 mit `zeit=2015||99` zeigt Stadt Erfurt 293 und Gebietsstand 31.12.2014.
   - Monatsdaten: `CODE=MM`. Verifiziert: KM000322 mit `zeit=2022||06` liefert Gebietsstand 1.1.2022 und andere Werte als der Default.
   - Schuljahr-Tabellen (kr001302): Jahres-Codes scheitern (leere Seite). Offen: die Linkziele des Zeitwahlfeldes im Roh-HTML extrahieren und den korrekten Code ableiten (Stichproben ergaben weitere Codes in echten URLs: `s1`, `gb`, `99`, `bgph99`; Bedeutung teils unbekannt).
3. **Regionale Ansicht:** `portrait.asp?TabelleID={id}&nr={region}&daten=jahr` (Parameter `auswahl=extra` nicht nötig, `daten=jahr` erforderlich): Zeitreihe mit Jahren als Spalten, Merkmalen als Zeilen. Verifiziert: kr000401 mit nr=67 (Gotha) und nr=90 (Thüringen), jeweils 1995 bis 2025.
4. **Nicht jede Tabelle hat eine regionale Ansicht.** Verifiziert: MR001931 (Verbraucherpreisindex, regionenunabhängig) liefert in portrait eine leere Seite. Verfügbarkeit pro Tabelle prüfen und im Register vermerken.
5. **Regionsnummern:** Kreise und kreisfreie Städte 51 bis 77 und Land 90 funktionieren in der Regionalansicht. Die Planungsregionen 161 bis 164 in portrait getestet: leere Seite, dort NICHT verfügbar. In der sachlichen Ansicht erscheinen abhängig von der Tabelle Aggregatzeilen (verifiziert an kr000401: "Thüringen", "kreisfreie Städte", "Landkreise", "außerhalb Thüringens)"; bei Planungsregionen-Tabellen entsprechend 161 bis 164).
6. **`auswahlnr`** ist ein generischer Auswahlparameter mit tabellenabhängiger Bedeutung (verifiziert: KT000118 mit `auswahlnr=52` wählt Stadt Gera; in Archiv-URLs mit 6-stelliger Periode wie `auswahlnr=202412`). Im Prototyp nur dokumentieren, nicht implementieren.
7. Korrektur zur Vorlage des Registers: der Landkreis Nr. 72 heißt **Sonneberg** (nicht "Sonnerberg").

## Ä1: Register-Schema erweitern

Pro Eintrag zusätzlich:

```json
{
  "tabelle_id": "kr000401",
  "sachlich_url": "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr000401",
  "regional_url_muster": "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr000401&nr={region}&daten=jahr",
  "hat_regional": true,
  "zeitmodus": "jahr"
}
```

- `zeitmodus`: `jahr` (zeit=JJJJ||99) | `monat` (zeit=JJJJ||MM) | `schuljahr` (offen, siehe Punkt 2 oben) | `keine`.
- Altes Feld `url_muster` wird zu `sachlich_url` migriert (alle 986 TabAnzeige-Einträge).
- Einmaliger Register-Läuf (Prototyp: Teilmenge, z. B. 50 Tabellen): testen, ob die Regionalansicht existiert (GET portrait mit `nr=90&daten=jahr`, Kriterium: Tabelle mit Werten enthalten), `hat_regional` und `zuletzt_geprueft` setzen. Höflich bleiben: max. 1 Request/s.

## Ä2: Regionsschlüssel-Datei `regionen.json`

Statische Datei im Repo, Seed nach TLS-Nummerierung (Namen 1:1 vom TLS, Schreibweise ohne Nummernpräfix):

| nr | name | ebene |
|---|---|---|
| 51, 52, 53, 54, 55, 56 | Stadt Erfurt, Stadt Gera, Stadt Jena, Stadt Suhl, Stadt Weimar, Stadt Eisenach | kreisfreie_stadt |
| 61 bis 77 | Eichsfeld, Nordhausen, Unstrut-Hainich-Kreis, Kyffhäuserkreis, Gotha, Sömmerda, Ilm-Kreis, Weimarer Land, Saalfeld-Rudolstadt, Saale-Holzland-Kreis, Saale-Orla-Kreis, Greiz, Altenburger Land, Wartburgkreis, Schmalkalden-Meiningen, Hildburghausen, Sonneberg | landkreis |
| 90 | Thüringen | land |
| 96, 97 | kreisfreie Städte, Landkreise | aggregat |
| 161 bis 164 | Nordthüringen, Mittelthüringen, Ostthüringen, Südwestthüringen | planungsregion (nur sachliche Ansicht, in portrait nicht verfügbar) |

Die Zuordnung nr zu Name einmal gegen die Kreisportraits-Seite des TLS verifizieren. Bei Bedarf später um Gemeindeebene (fünfstellige Schlüssel) erweitern.

## Ä3: `tabelle_abrufen` um Ansicht und Zeitwahl erweitern

Neue Parameter:

- `ansicht`: `sachlich` (Default) | `regional`.
- `sachlich`: optional `jahr` (bei `zeitmodus=jahr`), optional `jahr` und `monat` (bei `zeitmodus=monat`). URL: `&zeit=JJJJ%7C%7C99` bzw. `&zeit=JJJJ%7C%7CMM`.
- `regional`: `region` (Nummer aus `regionen.json` oder Register; Pflicht, Fehler mit der Liste gültiger Nummern, wenn ungültig).

Verhalten:

- **Zeitraum immer ausweisen:** Jede Antwort enthält `dimensionen.zeitraum` bzw. ein Feld `zeitraum` mit dem tatsächlich gelieferten Zeitraum, auch wenn der Aufruf ohne `jahr` den Default (letzter verfügbarer Zeitraum) nutzt. Das behebt den bisherigen stillen Jahresverlust (kr000401 lieferte 2025er Daten ohne Jahresangabe). Den Default-Zeitraum aus der Seite bestimmen (markierter Eintrag der Zeitwahlleiste) und ausweisen.
- **Kein stiller Rückfall:** Wenn `jahr`/`monat` gesetzt sind, die Seite aber leer bleibt (bekanntes Fehlerbild bei falschen Codes), einen klaren Fehler liefern ("Zeitwahl nicht möglich, Zeitmodus prüfen"), nicht den Default.
- `startjahr`/`endjahr` bleiben nur für die regionale Ansicht (Zeitreihe) relevant; in der sachlichen Ansicht ohne Wirkung, dann Fehler oder ignorieren mit Hinweis.
- Schuljahr-Tabellen: `zeitmodus=schuljahr` im Register führt im Prototyp dazu, dass `jahr` nicht akzeptiert wird (Hinweis auf offene Zeitwahl); Default-Abruf funktioniert und weist den Zeitraum aus.

## Ä4: Zeilen mit ausschließlich gesperrten Werten behalten (aus dem Abgleich vom 14.12.2026)

Zeilen, deren Werte sämtlich "-" sind, nicht mehr verwerfen, sondern mit `werte` als null und gefüllter `gesperrt`-Liste ausliefern. Beleg: gg000501 verlor mindestens neun Gemeinden (u. a. Wehnde, Wiesenthal), weil nur "-" als Wert stand.

## Ä5: Typ-Erkennung mit Ansichts-Kontext

- sachlich + jahr/monat: `querschnitt`, Zeilen mit `dimensionen: {region, zeitraum}`.
- regional: `zeitreihe` (Jahre als `dimensionen.zeitraum`, Merkmale als `werte`-Keys), bei Bedarf `blocktabelle`.
- `typ`- und `status`-Felder bleiben Pflicht.

## Ä6: Fixtures und Abnahmetests (einmalig live speichern)

1. `kr000401_sachlich_default.html`: Erfurt 301, `zeitraum` ausgewiesen als "2025".
2. `kr000401_sachlich_2015.html` (`zeit=2015||99`): Erfurt 293, `zeitraum` "2015".
3. `kr000401_regional_gotha.html` (nr=67): Zeitreihe 1995 bis 2025.
4. `kr000401_regional_thueringen.html` (nr=90): Zeitreihe 1995 bis 2025.
5. `kr001302_sachlich_default.html`: Gotha 1 287 (Schuljahr 2024/25), `zeitraum` entsprechend ausgewiesen.
6. `kr001302_regional_gotha.html`: Kreuzprüfung gegen die validierte Reihe: 2023/24 = 1 231 (126/192/565/348), 2024/25 = 1 287 (116/235/573/363). Konsistenz zwischen sachlicher und regionaler Ansicht prüfen: gleiche Werte für dasselbe Schuljahr.
7. `KM000322_sachlich_202206.html` (`zeit=2022||06`): Gebietsstand 1.1.2022, `zeitraum` "06/2022".
8. `MR001931_regional.html`: sauberer Fehler "keine Regionalansicht verfügbar".
9. `gg000501_sachlich.html`: Zeile Wiesenthal vorhanden, alle Werte null, `gesperrt` gefüllt.
10. Schuljahr-Zeitwahl (kr001302): Linkziele des Zeitwahl-Feldes aus dem Roh-HTML extrahieren, Ergebnis im README dokumentieren. Wenn auflösbar: Abruf für 2023/24 mit Gotha 1 231 als Test, sonst als offener Punkt mit klarer Fehlermeldung im Tool.

## Ä7: TOOLS.md und README

- Beide Ansichten mit URL-Mustern und je einem Beispiel dokumentieren.
- `regionen.json` mit den drei Ebenen und der Einschränkung Planungsregionen (nur sachlich) dokumentieren.
- Zeit-Codes: `99` (Jahresdaten), `MM` (Monatsdaten), weitere beobachtete Codes (`s1`, `gb`, `bgph99`) als nicht implementiert benennen; `00` explizit als fehlerhaft dokumentieren.
- `auswahlnr` als beobachteten, nicht implementierten Parameter dokumentieren.

## Umsetzungsreihenfolge

1. Ä3 + Ä2 (Zeitwahl mit `99`/`MM`, Zeitraum-Ausweisung, regionen.json): behebt den stillen Kontextverlust aus dem Abgleich.
2. Ä4 (Null-Zeilen behalten): kleiner Fix mit Test 9.
3. Ä1 (Register-Läuf): Teilmenge im Prototyp, vollständiger Lauf später über den nächtlichen Updater.
4. Ä6 (Fixtures) als Abnahme, dann Ä7 (Doku).

Abnahme: alle Tests aus Ä6 grün, insbesondere Test 1/2 (Jahreswahl verändert Werte und wird ausgewiesen), Test 6 (Konsistenz zwischen den Ansichten gegen die validierte Gotha-Reihe) und Test 9 (keine still weggeworfenen Zeilen).