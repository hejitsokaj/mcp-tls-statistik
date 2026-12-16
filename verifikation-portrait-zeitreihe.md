# Verifikation: Portrait-Zeitreihe.asp (109 übersprungene Tabellen)

Datum: 2026-12-18 · Anlass: Nutzermeldung aus register:update — 109
Tabellen-IDs werden als „nicht unterstützter Endpunkt Portrait-Zeitreihe.asp"
übersprungen. Erste systematische Sonden (5 Tabellen, je PTZ + TabAnzeige
im Vergleich).

## URL-Schema

Katalog-Links: `Portrait-Zeitreihe.asp?tabelle={id}||` (dasselbe
`tabelle=`-Parameter-Schema wie TabAnzeige; `||`-Suffix für den Abruf
nicht erforderlich). Beispiel:
`https://statistik.thueringen.de/datenbank/Portrait-Zeitreihe.asp?tabelle=zr001301`

## Kernbefund: gleiche Tabellen, anderes Rendering je Endpunkt — und pro
Tabelle unterschiedlich, welcher Endpunkt besser konfektioniert

| Tabelle | Portrait-Zeitreihe.asp | TabAnzeige.asp | besser |
|---|---|---|---|
| zr001301 (Theater) | zeitreihe/ok, **30 Zeilen** 1994–2023 | matrix/nicht_unterstuetzt | **PTZ** |
| mr000321 (monatl. Bewohner) | zeitreihe/ok, 11 Zeilen | zeitreihe/ok, 11 Zeilen | gleich |
| zr000501 (Viehbestand Stichtage) | **querschnitt/ok — FALSCHE Konfektion** („region: Milchkühe", Spalten „Merkmal/Einheit") | unbekannt/nicht_unterstuetzt (ehrlich) | **TabAnzeige** |
| vr000101 (quartalsweise) | zeitreihe/ok, 2 Zeilen | zeitreihe/ok, 2 Zeilen | gleich |
| zr002013 (VGR Entgelt) | zeitreihe/ok, 35 Zeilen 1991–2025 | zeitreihe/ok, 35 Zeilen | gleich |

- Die Seiten sind NICHT byte-identisch (unterschiedliche Formular-/Layout-
  Fragmente), führen aber auf denselben Datenbestand.
- 4 von 5 Stichproben sind über **beide** Endpunkte abrufbar; die 109 IDs
  sind also keine Sackgasse — sie sind über TabAnzeige erreichbar, auch wenn
  der Katalog sie via PTZ verlinkt.

## Befund 1: PTZ zr000501 — Fehlklassifikation des Parsers (HonestTypes-Lücke)

zr000501 (Viehbestand, Stichtage als Spalten: „3. Mai 2008", „3. Nov 2008", …,
Zeilen = Merkmal + Einheit, unregelmäßige Rowspans) wird in der PTZ-Variante
als `querschnitt/ok` mit **unsinnigen Dimensionen** konfektioniert:
`dimensionen.region = "Milchkühe"`, Werte-Spalten „Merkmal"/„Einheit".
Das verletzt die Spec (`@invariant HonestClassification`: Mehrdeutigkeit
darf nie zu einer geratenen Konfektion führen). Die TabAnzeige-Variante
derselben Tabelle wird ehrlich als unbekannt geliefert. Ursache
(vermutlich): Regel 4 (Querschnitt) greift auf nicht-numerische erste
Spalte + bestimmte Kopf-Labels, ohne die Stichtags-Spalten im Kopf zu
erkennen. → Delta-4-Punkt: Querschnitt-Regel straffen (Zeitschlüssel im
Kopf → keine Region-Zeilen-Konfektion).

## Befund 2: Endpunkt-Wahl ist pro Tabelle zu treffen (bekanntes Prinzip)

Keine Präfix-/Endpunkt-Regel: zr001301 konfektioniert nur via PTZ, zr000501
nur via TabAnzeige (ehrlich), die übrigen über beide. Integration therefore
per Register-Eintrag mit **je Tabelle gewählter url_muster** (Probe), wie
bei regional_jahrwahl — nicht per Endpunkt-Klasse.

## Integrationsplan (Vorschlag, Delta 4)

1. register:update: PTZ-Links nicht mehr überspringen, sondern Deskriptoren
   mit url_muster = TabAnzeige-URL erzeugen (Default; die meisten
   konfektionieren dort, und das Zeitwahl-Formular existiert nur dort).
   Die PTZ-URL zusätzlich als Feld (z. B. `url_muster_alternativ`).
2. register:anreichern: je neuer Tabelle Probe beider Endpunkte; wählen,
   welche ehrlich konfektioniert (ok > nicht_unterstuetzt); bei beiden
   „ok" die konfektioniertere (mehr Zeilen bzw. längere Reihe).
3. Parser-Straffung (Befund 1) vor Freischaltung der 109 Tabellen,
   sonst drohen falsche Konfektionen (zr000501-Muster).
4. Umfang: 109 IDs (100 Unique — ZR002013/zr002013 u. a. doppelt
   unterschiedlich notiert); Katalogscan hat Titel/Thema vorliegen.

Rohdaten/HTML: `C:/Users/nbe/AppData/Local/Temp/tls/ptz/`.

## Addendum: Delta-4b-Umsetzung mit Live-Ergebnissen (2026-12-18)

Umsetzung nach obigem Integrationsplan (Spec `portrait_zeitreihe`,
`alternative_url_pattern`, `HonestEndpointChoice`; Parser-Guard gegen
Vollsdatum-Kopfzellen):

- **register:update:** 106 eindeutige PTZ-Tabellen aufgenommen (url_muster =
  TabAnzeige-Default, PTZ-URL in `url_muster_alternativ`); kein Überspringen
  mehr. Commit 2475e15. (24 weitere Einträge wurden als „verschwunden"
  berichtet — Ursache: 5 Katalogseiten mit 10-s-Timeout in diesem Lauf,
  Diagnose-Semantik, Einträge bleiben unverändert im Register.)
- **register:anreichern (Endpunkt-Probe):** 1093/1093 Einträge gescannt;
  **17 Tabellen auf Portrait-Zeitreihe.asp gewählt** (ok schlägt
  nicht_unterstuetzt, mehr Zeilen; Gleichstand → TabAnzeige-Default),
  u. a. zr001301 (Theater), zr001302 (Museen), zr001401/zr001402
  (Krankenhäuser), zr002007/zr002008/zr002032/zr002034 (VGR), mr000101,
  vr000332/vr000333/vr000337/vr001802. 89 Tabellen bleiben auf dem
  TabAnzeige-Default. Commit 101b823.
- **Befund 1 behoben:** zr000501 via PTZ bleibt ehrlich
  unbekannt/nicht_unterstuetzt mit Extrakt (vorher querschnitt/ok mit
  „region: Milchkühe"); Live-Smoke prüft beide Fälle gegen die echte Seite.
- **Live-End-to-End:** tabelle_abrufen("zr001301") über das echte Register
  → zeitreihe/ok, 30 Jahre (1994–2023), Quelle = PTZ-URL.
