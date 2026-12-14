# Delta-Spec: Änderungen am MCP-Server "tls-statistik"

## Kontext: Befunde des Stichprobentests (20 Tabellen, 14.12.2026)

- 15/20 Querschnittstabellen scheiterten mit der irreführenden Meldung "Seitenstruktur geändert". Die Struktur ist intakt, der Parser unterstützt nur Zeitreihen.
- Von den 5 als "ok" gemeldeten Abrufen waren nur 2 sauber (zr000802, ztw00232).
- zt000642: 4 Planungsregionen-Blöcke (Nord-, Mittel-, Ost-, Südwestthüringen, je 18 Jahre) wurden still zu 72 Zeilen ohne Regionsbezug verflacht. Werte korrekt, Kontext verloren.
- zt002204: 3 Messorte-Blöcke (Erfurt: Bergstraße, Jena: Dammstraße, Suhl: Friedrich-König-Straße, je 23 Jahre) wurden still zu 69 Zeilen ohne Messortbezug verflacht.
- nt000420: Matrixstruktur (Eröffnungsjahr × eröffnet/beendet × Anzahl/Quote) wurde falsch gelesen; Datenwerte stehen als Spaltenbeschriftungen im Output ("30 148", "3 967", "X"). Status "ok" trotz unbrauchbarem Inhalt: die gefährlichste Fehlerklasse.
- Nebenbefund: Labels enthalten Silbentrenn-Artefakte ("Auslands- gäste", "Beschäf- tigte") und Zahlen enthalten geschützte Leerzeichen; breite Tabellen blähen das zeilenweise JSON auf (ztw00232: 125.000 Zeichen JSON vs. 20.000 Zeichen Tabellenextrakt, Faktor 6).

Ziel: kein stiller Informationsverlust mehr. Alles, was nicht sicher konfektioniert werden kann, wird ehrlich als Extrakt geliefert. Alle Änderungen sind deterministisch, kein LLM im Pfad.

## Ä1: Typ-Erkennung mit Pflichtfeldern `typ` und `status`

Neue Funktion `classify()` im Parser. Jede Antwort von `tabelle_abrufen` enthält verbindlich:

```json
{ "typ": "zeitreihe | querschnitt | blocktabelle | matrix | unbekannt", "status": "ok | nicht_unterstuetzt | fehler" }
```

Erkennungsregeln (deterministisch, in dieser Reihenfolge):

1. Kopfzeile enthält Zellen mit Zahlformaten (Tausenderpunkte, "X") → `matrix`.
2. Erste Spalte der Datenzeilen ist ein Zeitschlüssel (Jahr oder Schuljahr), Schlüssel eindeutig → `zeitreihe`.
3. Zeitschlüssel mit Duplikaten/Sequenz-Rücksprüngen, und es existieren Blocklabel-Zeilen (Zellenzeile ohne Zahlen in den Wertspalten) → `blocktabelle`. Blocklabel 1:1 aus der Seite übernehmen.
4. Erste Spalte enthält Regions- oder Gemeindenamen, keine Zeitschlüssel, Kopfzeile enthält Merkmale → `querschnitt`.
5. Sonst → `unbekannt`.

Bei Mehrdeutigkeit niemals raten, sondern `unbekannt` liefern.

## Ä2: Fehlermeldungen präzisieren

- Querschnitt: "Diese Tabelle ist eine Querschnittstabelle (Zeilen = Regionen, keine Zeitraumspalte)." Nach Ä3 wird sie konfektioniert ausgeliefert, nicht als Fehler.
- Matrix: "Matrixstruktur erkannt, wird nicht konfektioniert. Antwort enthält den bereinigten Extrakt."
- Unbekannt: "Tabellentyp nicht erkannt. Antwort enthält den bereinigten Extrakt."
- "Seitenstruktur geändert" nur noch bei echtem Strukturbruch (Seite lädt, aber keine Tabelle auffindbar).

## Ä3: Generalisiertes Antwortschema: `dimensionen` statt implizitem `zeitraum`

`zeilen` bekommen ein `dimensionen`-Objekt statt des festen `zeitraum`-Feldes. Breaking Change fürs Antwortformat; TOOLS.md, Tests und Fixture-Erwartungen entsprechend anpassen.

```json
// zeitreihe (bisher kr001302, zr000802)
{ "dimensionen": { "zeitraum": "2023/24" }, "werte": { "...": 1231 }, "gesperrt": [] }

// querschnitt (neu, z. B. kr000618)
{ "dimensionen": { "region": "Gotha" }, "werte": { "Betriebe": 9, "Beschäftigte": 441 }, "gesperrt": [] }

// blocktabelle (neu, z. B. zt000642, zt002204)
{ "dimensionen": { "block": "Nordthüringen", "zeitraum": "2008" }, "werte": { "...": 283 }, "gesperrt": [] }
```

- Dimensionsnamen (`zeitraum`, `region`, `block`) sind generisch; die Werte stehen 1:1 aus der Seite. Wenn die Seite einen aussagekräftigeren Blocktitel trägt, diesen verwenden.
- `startjahr`/`endjahr` filtern weiterhin nur auf die `zeitraum`-Dimension.
- `quelle`, `abrufdatum` und `hinweise` bleiben Pflichtfelder in jeder Antwort, auch im Extrakt-Fall (Ä4).

## Ä4: Extrakt-Fallback für `matrix` und `unbekannt`

Antwort mit `status: "nicht_unterstuetzt"` und einem Feld `extrakt`:

```json
{
  "tabelle_id": "nt000420",
  "typ": "matrix",
  "status": "nicht_unterstuetzt",
  "extrakt": "| Gegenstand der Nachweisung | Eröffnete Insolvenzverfahren | Beendet im Jahr |\n| ... |",
  "hinweise": ["1 Deckungsquote im engeren Sinne: ..."],
  "quelle": "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=nt000420",
  "abrufdatum": "2026-12-14T13:00:00+01:00"
}
```

Extrakt-Regeln:

- Nur die Tabellen der Seite, nicht die Navigation; Barrierefreiheits- und Menütexte entfernen.
- Blocklabel-Zeilen als Zwischenüberschriften im Extrakt behalten (`**Nordthüringen**`).
- Kopfzeilen als Markdown-Tabellenkopf; gesperrte Werte unverändert als Zeichen der Seite ("-").
- Kodierung korrekt dekodieren (besteht), Silbentrennung im Extrakt NICHT verändern (nur bei konfektionierten Labels, Ä5).
- Optionaler Parameter `raw` (bool, Standard false) am Tool: liefert zusätzlich den vollständigen Seitenextrakt. Für Debugging und Nachvollziehbarkeit, im normalen Betrieb teuer.

## Ä5: Label-Hygiene bei konfektionierten Werten/Dimensionen

- Silbentrennung in Kopfzeilen und Beschriftungen rückgängig machen: Trennstrich gefolgt von Leerzeichen → zusammenziehen ("Auslands- gäste" → "Auslandsgäste", "Beschäf- tigte" → "Beschäftigte", "Stick- stoff- dioxid" → "Stickstoffdioxid").
- Geschützte Leerzeichen (NBSP, schmales Leerzeichen) in Zahlen entfernen, in Labels durch normale Leerzeichen ersetzen.
- Fußnotenmarker in Labels (z. B. "Mittelwert1)") beibehalten, aber prüfen, dass sie nicht versehentlich in die Zahlparse laufen.

## Ä6: Validierungen im Tool gegen stillen Verlust

- Duplikatprüfung: `zeitraum`-Schlüssel dürfen pro Block/Dimensionskombination nur einmal vorkommen. Duplikate ohne erkanntes Blocklabel → hart `unbekannt` statt stiller Verflachung.
- Kopfzeilenprüfung: enthält die Kopfzeile Zellen mit Zahlformaten → `matrix`, niemals als `zeitreihe` ausgeben.
- Beide Prüfungen als eigene Unit-Tests (Ä7).

## Ä7: Neue Fixtures und Tests (einmalig live speichern)

1. `tests/fixtures/zt000642_planungsregionen.html` aus `https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zt000642`
   Erwartung: `typ=blocktabelle`, 4 Blöcke × 18 Jahre = 72 Zeilen, Blocklabels "Nordthüringen", "Mittelthüringen", "Ostthüringen", "Südwestthüringen"; Nordthüringen 2008: Betriebe 283, Beschäftigte 23 451, Entgelte 558 013, Umsatz 3 812 038.
2. `tests/fixtures/zt002204_messorte.html` aus `https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zt002204`
   Erwartung: `typ=blocktabelle`, 3 Blöcke × 23 Jahre = 69 Zeilen, Blocklabels "Erfurt: Bergstraße", "Jena: Dammstraße", "Suhl: Friedrich-König-Straße"; Erfurt 2002: Benzol 3,2, Ruß 4,5, NO2 47, PM10 42, Überschreitungen 111.
3. `tests/fixtures/nt000420_matrix.html` aus `https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=nt000420`
   Erwartung: `typ=matrix`, `status=nicht_unterstuetzt`, KEIN `zeilen`-Output mit Werten als Keys; `extrakt` enthält "30 148" und "3 967"; `hinweise` enthält die Deckungsquoten-Fußnote.
4. `tests/fixtures/kr000618_querschnitt.html` aus `https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr000618`
   Erwartung: `typ=querschnitt`, Zeilen je Region mit `dimensionen.region` aus der Zeilenbeschriftung; Gotha: Betriebe 9, Beschäftigte 441; Thüringen (Summenzeile): Betriebe 140, Beschäftigte 8 331.
5. Bestehende Fixture-Tests (kr001302, zr000101) auf das `dimensionen`-Schema umstellen; Werte und Summenprobe unverändert.
6. Regression ztw00232 (breite Tabelle): 102 Zeilen, erste Zeile 1991 "unter 5" = 89, letzte Zeile 2024 "unter 5" = 294; prüfen, dass Labels keine Trenn-Artefakte mehr enthalten.

## Ä8: TOOLS.md und README aktualisieren

- Antwortformat mit `typ`, `status`, `dimensionen`, `extrakt` dokumentieren, mit je einem Beispiel für zeitreihe, querschnitt, blocktabelle und nicht_unterstuetzt.
- Die vier Typen mit Erkennungsregel und Grenzen kurz beschreiben, inklusive Hinweis, dass `unbekannt` bewusst ehrlich liefert statt zu raten.
- `raw`-Parameter dokumentieren.

## Optional (nur bei Restkapazität): Kompaktformat für breite Tabellen

Bei Tabellen mit vielen Spalten bläht das zeilenweise JSON mit ausgeschriebenen Keys auf (ztw00232: Faktor 6). Wenn gewünscht: zusätzliches Antwortfeld `spalten` (Array der Labels in fester Reihenfolge) und `zeilen_compakt` (Arrays von Werten in gleicher Reihenfolge), statt `werte`-Objekte. Nur für `zeitreihe`/`blocktabelle` mit mehr als 10 Werten pro Zeile. Nicht Teil der Abnahme.

## Nicht im Scope dieser Änderungen

- Weitere Tabellentypen (Mehrfachtabellen pro Seite, Auswahlsteuerungen wie das "ändern"-Formular bei nt000420).
- Registerpflege oder nächtlicher Updater.
- Caching-Verhalten (bleibt wie ist, weiterhin user-scoped-Kommentar beachten).

## Umsetzungsreihenfolge und Abnahme

1. Ä1 + Ä6 (Erkennung und Prüfungen): die stillen Fehler müssen zuerst unmöglich werden.
2. Ä2 (ehrliche Meldungen) und Ä3 (`dimensionen`-Schema inklusive Umbau der bestehenden Tests).
3. Ä4 (Extrakt-Fallback) und Ä5 (Label-Hygiene).
4. Ä7 (Fixtures aus der Stichprobe) als Abnahmetests, dann Ä8 (Doku).

Abnahme ist erreicht, wenn alle sechs Fixture-Tests aus Ä7 grün sind und eine Wiederholung der 20er-Stichprobe gegen den geänderten Server folgendes Bild liefert: keine Meldung "Seitenstruktur geändert" mehr bei intakten Querschnitten, keine Antwort mit `typ=zeitreihe`, die Duplikate im Zeitschlüssel enthält, und keine Antwort mit Zahlwerten als Keys in `werte`.