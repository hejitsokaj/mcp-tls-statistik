// Fixture-Tests des Parsers — Delta-Spec Ä7 (Stichprobentest 2026-12-14):
// Typerkennung (Ä1), dimensionen-Schema (Ä3), Extrakt-Fallback (Ä4),
// Label-Hygiene (Ä5), Prüfungen gegen stillen Verlust (Ä6).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deHyphenate, extractSelectedPeriod, hatDatenzeilen, isDateCell, isTimeKey, normalizeNumber, normalizePeriod, parseTablePage } from "../src/parser.js";
import type { HtmlPage, ParsedTable, TableRow } from "../src/types.js";

export function loadFixture(name: string): HtmlPage {
  // Fixtures liegen bytengenau vor (deklariert iso-8859-1; dekodiert wird
  // mit Windows-1252 als sicherer Obermenge — siehe README „URL-Verifikation").
  const buf = readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
  return { url: "fixture://" + name, content: new TextDecoder("windows-1252").decode(buf) };
}

/** Wert der Zeile zur Spalte, deren Label den Suchtext enthält (robust gegen Kopf-Detailabflachung). */
function wert(row: { werte: Record<string, { wert: number | null; gesperrt: boolean }> }, sub: string): number | null {
  const key = Object.keys(row.werte).find((k) => k.includes(sub));
  return key === undefined ? undefined : row.werte[key].wert;
}

function parse(name: string): ParsedTable {
  const parsed = parseTablePage(loadFixture(name));
  expect(parsed, `Parser lieferte null für ${name}`).not.toBeNull();
  return parsed!;
}

const gotha = parse("kr001302_gotha.html");
const gothaRow = (zeitraum: string) =>
  gotha.zeilen.find((z: TableRow) => z.dimensionen["zeitraum"] === zeitraum);

describe("Ä3/Ä7.5: kr001302 — zeitreihe, transponiert (portrait.asp)", () => {
  it("typ zeitreihe, status ok, dimensionen.zeitraum statt festem Feld", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-signature.TablePageParser.parse_data_table
    // obligation: entity-fields.ParsedTable
    expect(gotha.typ).toBe("zeitreihe");
    expect(gotha.status).toBe("ok");
    expect(gotha.zeilen).toHaveLength(31);
    expect(gotha.zeilen[0].dimensionen).toEqual({ zeitraum: "1994/95" });
    expect(gotha.zeilen.at(-1)!.dimensionen).toEqual({ zeitraum: "2024/25" });
  });

  it("AK 2: erwartete Werte 2023/24 und 2024/25 (Spaltenbeschriftungen aus dem Kopf)", () => {
    // obligation: contract-invariant.TablePageParser.ColumnsVerbatim
    // obligation: contract-invariant.TablePageParser.DimensionSchema
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    const r2324 = gothaRow("2023/24")!;
    expect(wert(r2324, "insgesamt")).toBe(1231);
    expect(wert(r2324, "ohne Hauptschulabschluss")).toBe(126);
    expect(wert(r2324, "mit Hauptschulabschluss")).toBe(192);
    expect(wert(r2324, "mit Realschulabschluss1)")).toBe(565);
    expect(wert(r2324, "mit allgemeiner Hochschulreife")).toBe(348);
    const r2425 = gothaRow("2024/25")!;
    expect(wert(r2425, "insgesamt")).toBe(1287);
    expect(wert(r2425, "ohne Hauptschulabschluss")).toBe(116);
    expect(wert(r2425, "mit Hauptschulabschluss")).toBe(235);
    expect(wert(r2425, "mit Realschulabschluss1)")).toBe(573);
    expect(wert(r2425, "mit allgemeiner Hochschulreife")).toBe(363);
    expect(wert(gothaRow("2010/11")!, "insgesamt")).toBe(877);
    expect(wert(gothaRow("1997/98")!, "insgesamt")).toBe(2135);
  });

  it("AK 3: Summenprobe je Schuljahr", () => {
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    for (const zeitraum of ["2023/24", "2024/25"]) {
      const w = gothaRow(zeitraum)!;
      const summe = wert(w, "ohne Hauptschulabschluss")! + wert(w, "mit Hauptschulabschluss")! +
        wert(w, "mit Realschulabschluss1)")! + wert(w, "mit allgemeiner Hochschulreife")!;
      expect(summe).toBe(wert(w, "insgesamt"));
    }
  });

  it("Fußnoten und Erläuterungen als hinweise", () => {
    // obligation: contract-invariant.TablePageParser.NotesExtracted
    expect(gotha.hinweise.some((h) => h.includes("2024: Stichtag: 21. August 2024"))).toBe(true);
    expect(gotha.hinweise.some((h) => h.includes("Änderung der Zählweise"))).toBe(true);
  });
});

const thue = parse("zr000101_thueringen.html");

describe("Ä3/Ä7.5: zr000101 — zeitreihe, Zeilen = Zeiträume", () => {
  it("dimensionen.zeitraum 1950…2025, Kopfbeschriftungen 1:1", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-invariant.TablePageParser.PeriodsPreserved
    expect(thue.typ).toBe("zeitreihe");
    expect(thue.zeilen.map((z) => z.dimensionen["zeitraum"])).toContain("1950");
    expect(thue.zeilen.map((z) => z.dimensionen["zeitraum"])).toContain("2023");
    expect(thue.zeilen.at(-1)!.dimensionen["zeitraum"]).toBe("2025");
    const r2023 = thue.zeilen.find((z) => z.dimensionen["zeitraum"] === "2023")!;
    expect(Object.keys(r2023.werte)).toEqual([
      "Bevölkerung insgesamt",
      "Bevölkerung männlich",
      "Bevölkerung weiblich",
      "Einwohner je km² 1)",
    ]);
    expect(wert(r2023, "Bevölkerung insgesamt")).toBe(2_114_870);
  });

  it("„.“ ist ein gesperrter Wert (1950, Einwohner je km²)", () => {
    // obligation: contract-invariant.TablePageParser.LockedValuesNull
    const r1950 = thue.zeilen.find((z) => z.dimensionen["zeitraum"] === "1950")!;
    const key = Object.keys(r1950.werte).find((k) => k.includes("Einwohner je km²"))!;
    expect(r1950.werte[key]).toEqual({ wert: null, gesperrt: true });
  });
});

const planungsregionen = parse("zt000642_planungsregionen.html");

describe("Ä7.1: zt000642 — blocktabelle (Planungsregionen)", () => {
  it("typ blocktabelle, 4 Blöcke × 18 Jahre = 72 Zeilen, Blocklabels 1:1", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-invariant.TablePageParser.DimensionSchema
    expect(planungsregionen.typ).toBe("blocktabelle");
    expect(planungsregionen.status).toBe("ok");
    expect(planungsregionen.zeilen).toHaveLength(72);
    const bloecke = [...new Set(planungsregionen.zeilen.map((z) => z.dimensionen["block"]))];
    expect(bloecke).toEqual(["Nordthüringen", "Mittelthüringen", "Ostthüringen", "Südwestthüringen"]);
  });

  it("Nordthüringen 2008: Betriebe 283, Beschäftigte 23 451, Entgelte 558 013, Umsatz 3 812 038", () => {
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    // obligation: contract-invariant.TablePageParser.ColumnsVerbatim
    const row = planungsregionen.zeilen.find(
      (z) => z.dimensionen["block"] === "Nordthüringen" && z.dimensionen["zeitraum"] === "2008",
    )!;
    expect(row).toBeDefined();
    expect(wert(row, "Betriebe")).toBe(283);
    expect(wert(row, "Beschäftigte")).toBe(23_451);
    expect(wert(row, "Entgelte")).toBe(558_013);
    expect(wert(row, "Umsatz insgesamt")).toBe(3_812_038);
  });

  it("Label-Hygiene: keine Silbentrenn-Artefakte in den Spalten („Beschäftigte“ nicht „Beschäf- tigte“)", () => {
    // obligation: contract-invariant.TablePageParser.LabelHygiene
    const keys = Object.keys(planungsregionen.zeilen[0].werte);
    expect(keys.some((k) => k.includes("Beschäftigte"))).toBe(true);
    expect(keys.some((k) => /\p{L}- \p{L}/u.test(k))).toBe(false);
  });
});

const messorte = parse("zt002204_messorte.html");

describe("Ä7.2: zt002204 — blocktabelle (Messorte)", () => {
  it("typ blocktabelle, 3 Blöcke × 23 Jahre = 69 Zeilen, Blocklabels 1:1", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    expect(messorte.typ).toBe("blocktabelle");
    expect(messorte.zeilen).toHaveLength(69);
    const bloecke = [...new Set(messorte.zeilen.map((z) => z.dimensionen["block"]))];
    expect(bloecke).toEqual(["Erfurt: Bergstraße", "Jena: Dammstraße", "Suhl: Friedrich-König-Straße"]);
  });

  it("Erfurt 2002: Benzol 3,2; Ruß 4,5; Stickstoffdioxid 47; PM10-Mittelwert 42; Überschreitungen 111", () => {
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    // obligation: contract-invariant.TablePageParser.ColumnsVerbatim
    const row = messorte.zeilen.find(
      (z) => z.dimensionen["block"] === "Erfurt: Bergstraße" && z.dimensionen["zeitraum"] === "2002",
    )!;
    expect(row).toBeDefined();
    expect(wert(row, "Benzol")).toBe(3.2);
    expect(wert(row, "Ruß")).toBe(4.5);
    expect(wert(row, "Stickstoffdioxid")).toBe(47);
    expect(wert(row, "Feinstaub (PM10) Mittelwert")).toBe(42);
    expect(wert(row, "Überschreit")).toBe(111);
  });

  it("Label-Hygiene: „Stickstoffdioxid“ und „Feinstaub“ ohne Trenn-Artefakte", () => {
    // obligation: contract-invariant.TablePageParser.LabelHygiene
    const keys = Object.keys(messorte.zeilen[0].werte);
    expect(keys.some((k) => k.includes("Stickstoffdioxid"))).toBe(true);
    expect(keys.some((k) => k.includes("Feinstaub"))).toBe(true);
    expect(keys.some((k) => /\p{L}- \p{L}/u.test(k))).toBe(false);
  });
});

const matrix = parse("nt000420_matrix.html");

describe("Ä7.3: nt000420 — matrix, ehrlicher Extrakt statt stiller Verflachung", () => {
  it("typ matrix, status nicht_unterstuetzt, keine Zeilen mit Zahlwerten als Keys", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-invariant.TablePageParser.NoSilentFlattening
    expect(matrix.typ).toBe("matrix");
    expect(matrix.status).toBe("nicht_unterstuetzt");
    expect(matrix.zeilen).toEqual([]);
    expect(matrix.extrakt).toBeTruthy();
    expect(matrix.extrakt).toContain("30 148");
    expect(matrix.extrakt).toContain("3 967");
  });

  it("Deckungsquoten-Fußnote als hinweis", () => {
    // obligation: contract-invariant.TablePageParser.NotesExtracted
    expect(matrix.hinweise.some((h) => h.includes("Deckungsquote"))).toBe(true);
  });

  it("Extrakt enthält Blocklabel als Zwischenüberschrift", () => {
    // obligation: contract-invariant.TablePageParser.ExtractVerbatim
    // obligation: contract-invariant.TablePageParser.OnlyTheDataTable
    expect(matrix.extrakt).toContain("**Anzahl**");
  });
});

const querschnitt = parse("kr000618_querschnitt.html");

describe("Ä7.4: kr000618 — querschnitt (Zeilen = Regionen)", () => {
  it("typ querschnitt, dimensionen.region aus der Zeilenbeschriftung", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-invariant.TablePageParser.DimensionSchema
    expect(querschnitt.typ).toBe("querschnitt");
    expect(querschnitt.status).toBe("ok");
    const regionen = querschnitt.zeilen.map((z) => z.dimensionen["region"]);
    expect(regionen.some((r) => r.includes("Gotha"))).toBe(true);
    expect(regionen.some((r) => r.includes("Thüringen"))).toBe(true);
  });

  it("Gotha: Betriebe 9, Beschäftigte 441; Thüringen (Summenzeile): Betriebe 140, Beschäftigte 8 331", () => {
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    // obligation: contract-invariant.TablePageParser.ColumnsVerbatim
    const gothaR = querschnitt.zeilen.find((z) => z.dimensionen["region"].includes("Gotha"))!;
    expect(wert(gothaR, "Betriebe")).toBe(9);
    expect(wert(gothaR, "Beschäftigte")).toBe(441);
    const thueR = querschnitt.zeilen.find((z) => z.dimensionen["region"].includes("Thüringen"))!;
    expect(wert(thueR, "Betriebe")).toBe(140);
    expect(wert(thueR, "Beschäftigte")).toBe(8_331);
  });
});

const regression = parse("ztw00232.html");

const quartalsbloecke = parse("vt000619_quartalsblocktabelle.html");
const monatsreihe = parse("mr001931_monatszeitreihe.html");

describe("Ä7.6: ztw00232 — Regression breite Blocktabelle", () => {
  it("102 Zeilen, Block-Dimensionen erhalten (kein stiller Kontextverlust)", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-invariant.TablePageParser.DimensionSchema
    expect(regression.typ).toBe("blocktabelle");
    expect(regression.zeilen).toHaveLength(102);
    expect(regression.zeilen[0].dimensionen["zeitraum"]).toBe("1991");
    expect(regression.zeilen.at(-1)!.dimensionen["zeitraum"]).toBe("2024");
    expect(new Set(regression.zeilen.map((z) => z.dimensionen["block"])).size).toBeGreaterThan(1);
  });

  it("erste Zeile 1991 „unter 5“ = 89; letzte Zeile 2024 „unter 5“ = 294", () => {
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    expect(wert(regression.zeilen[0], "unter 5")).toBe(89);
    expect(wert(regression.zeilen.at(-1)!, "unter 5")).toBe(294);
  });

  it("Labels ohne Trenn-Artefakte", () => {
    // obligation: contract-invariant.TablePageParser.LabelHygiene
    expect(Object.keys(regression.zeilen[0].werte).some((k) => /\p{L}- \p{L}/u.test(k))).toBe(false);
  });
});

describe("Ä7.7: vt000619 — Quartals-Blocktabelle (Zeitschlüssel „1. Vierteljahr 2026“)", () => {
  it("typ blocktabelle, status ok — keine Strukturbruch-Meldung auf intakter Seite", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    expect(quartalsbloecke.typ).toBe("blocktabelle");
    expect(quartalsbloecke.status).toBe("ok");
    expect(quartalsbloecke.zeilen).toHaveLength(6);
  });

  it("Dimensionen zeitraum + block, Werte aus der Seite", () => {
    // obligation: contract-invariant.TablePageParser.DimensionSchema
    expect(quartalsbloecke.zeilen[0].dimensionen).toEqual({
      zeitraum: "1. Vierteljahr 2026",
      block: "Bauinstallation",
    });
    expect(quartalsbloecke.zeilen[3].dimensionen).toEqual({
      zeitraum: "1. Vierteljahr 2026",
      block: "sonstiger Ausbau",
    });
    expect(wert(quartalsbloecke.zeilen[0], "Betriebe Anzahl")).toBe(183);
    expect(wert(quartalsbloecke.zeilen[0], "Beschäftigte Personen")).toBe(7745);
    expect(wert(quartalsbloecke.zeilen[0], "Entgelte je Beschäftigten")).toBe(10056);
    expect(wert(quartalsbloecke.zeilen[5], "Betriebe Anzahl")).toBe(61);
  });
});

describe("Ä7.8: mr001931 — Monatszeitreihe (Zeitschlüssel „Jan 2026“)", () => {
  it("typ zeitreihe, status ok — 11 Monate Jan–Nov 2026, eindeutige Zeitschlüssel", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    expect(monatsreihe.typ).toBe("zeitreihe");
    expect(monatsreihe.status).toBe("ok");
    expect(monatsreihe.zeilen).toHaveLength(11);
    expect(monatsreihe.zeilen[0].dimensionen).toEqual({ zeitraum: "Jan 2026" });
    expect(monatsreihe.zeilen.at(-1)!.dimensionen).toEqual({ zeitraum: "Nov 2026" });
    const zeitraeume = monatsreihe.zeilen.map((z) => z.dimensionen["zeitraum"]);
    expect(new Set(zeitraeume).size).toBe(11);
  });

  it("AK 2: Jahresteuerung Januar (Gesamtindex 2,1; Nahrungsmittel 1,5; Alkohol 2,7)", () => {
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    // obligation: contract-invariant.TablePageParser.ColumnsVerbatim
    expect(wert(monatsreihe.zeilen[0], "Gesamt")).toBe(2.1);
    expect(wert(monatsreihe.zeilen[0], "Nahrungs")).toBe(1.5);
    expect(wert(monatsreihe.zeilen[0], "Alkoholische")).toBe(2.7);
    expect(wert(monatsreihe.zeilen[2], "Gesamt")).toBe(2.7);
  });
});

describe("Ä6: Prüfungen gegen stillen Verlust (Unit)", () => {
  it("Kopfzeile mit Zahlformaten ergibt nie zeitreihe (matrix)", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-invariant.TablePageParser.NoSilentFlattening
    // nt000420: Jahre in Kopf UND erster Spalte (zwei Zeit-Dimensionen) → matrix.
    expect(matrix.typ).toBe("matrix");
  });

  it("Duplikat-Zeitschlüssel ohne Blocklabels würden unbekannt liefern", () => {
    // obligation: contract-invariant.TablePageParser.NoSilentFlattening
    // Nachbau einer Blocktabelle ohne Blocklabel-Zeilen: hart unbekannt.
    const html = `<table class='table_db'><thead><tr><th>Jahr</th><th>A</th><th>B</th></tr></thead>
      <tbody>
      <tr><td>2020</td><td>1</td><td>2</td></tr>
      <tr><td>2021</td><td>3</td><td>4</td></tr>
      <tr><td>2020</td><td>5</td><td>6</td></tr>
      </tbody></table>`;
    const parsed = parseTablePage({ url: "test", content: html });
    expect(parsed!.typ).toBe("unbekannt");
    expect(parsed!.status).toBe("nicht_unterstuetzt");
    expect(parsed!.extrakt).toContain("2020");
  });

  it("Gescheiterte Konfektionierung ist kein Strukturbruch: unbekannt + Extrakt statt null", () => {
    // obligation: contract-signature.TablePageParser.parse_data_table
    // Transponierter Kopf (2 Zeitschlüssel) → Regel 2a zeitreihe, aber die
    // Merkmalszeile ist zu schmal für das Layout → Konfektionierung scheitert.
    // Spec parse_data_table: gefundene Tabelle + gescheiterte Konfektionierung
    // ⇒ unbekannt/nicht_unterstuetzt mit Extrakt, nie null.
    const html = `<table class='table_db'><thead><tr><th>Merkmal</th><th>2020</th><th>2021</th></tr></thead>
      <tbody>
      <tr><td>X</td><td>5</td></tr>
      </tbody></table>`;
    const parsed = parseTablePage({ url: "test", content: html });
    expect(parsed, "Konfektionierungs-Fehlschlag darf nie null liefern").not.toBeNull();
    expect(parsed!.typ).toBe("unbekannt");
    expect(parsed!.status).toBe("nicht_unterstuetzt");
    expect(parsed!.extrakt).toContain("2020");
  });

  it("Zeitschlüssel-Formate: Jahre, Schuljahre, Quartale, Monate (Vierteljahr/Monat)", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    expect(isTimeKey("2024")).toBe(true);
    expect(isTimeKey("Schuljahr 1994/1995")).toBe(true);
    expect(isTimeKey("1. Vierteljahr 2026")).toBe(true);
    expect(isTimeKey("2.\u00a0Vierteljahr 2026")).toBe(true);
    expect(isTimeKey("1. Quartal 2025")).toBe(true);
    expect(isTimeKey("1. Halbjahr 2026")).toBe(true);
    expect(isTimeKey("Jan 2026")).toBe(true);
    expect(isTimeKey("Januar 2026")).toBe(true);
    expect(isTimeKey("Mär 2026")).toBe(true);
    expect(isTimeKey("März 2026")).toBe(true);
    expect(isTimeKey("Nov 2026")).toBe(true);
    // Keine Zeitschlüssel:
    expect(isTimeKey("Gotha")).toBe(false);
    expect(isTimeKey("Bauinstallation")).toBe(false);
    expect(isTimeKey("Ende des Vierteljahres")).toBe(false);
    expect(isTimeKey("Januar")).toBe(false);
  });
});

describe("Normalisierungsregeln", () => {
  it("Zahlen: Tausender, NBSP, Dezimalkomma, gesperrte Werte", () => {
    // obligation: contract-invariant.TablePageParser.NumberNormalisation
    // obligation: contract-invariant.TablePageParser.LockedValuesNull
    // obligation: value-equality.Cell
    // obligation: entity-fields.Cell
    expect(normalizeNumber("1\u00a0231").wert).toBe(1231);
    expect(normalizeNumber("2.114.870").wert).toBe(2_114_870);
    expect(normalizeNumber("2.114.870,5").wert).toBe(2_114_870.5);
    expect(normalizeNumber("1234,56").wert).toBe(1234.56);
    expect(normalizeNumber("3,2").wert).toBe(3.2);
    expect(normalizeNumber("-")).toEqual({ wert: null, gesperrt: true });
    expect(normalizeNumber(".")).toEqual({ wert: null, gesperrt: true });
    expect(normalizeNumber("X")).toEqual({ wert: null, gesperrt: true });
  });

  it("Zeiträume: Schuljahre bleiben Strings", () => {
    // obligation: contract-invariant.TablePageParser.PeriodsPreserved
    expect(normalizePeriod("Schuljahr 1994/1995")).toBe("1994/95");
    expect(normalizePeriod("2023/2024")).toBe("2023/24");
    expect(normalizePeriod("2023/24")).toBe("2023/24");
    expect(normalizePeriod("1950")).toBe("1950");
  });

  it("Label-Hygiene (Ä5): Silbentrennung nur bei Buchstaben rückgängig machen", () => {
    // obligation: contract-invariant.TablePageParser.LabelHygiene
    expect(deHyphenate("Auslands- gäste")).toBe("Auslandsgäste");
    expect(deHyphenate("Beschäf- tigte")).toBe("Beschäftigte");
    expect(deHyphenate("Stick- stoff- dioxid")).toBe("Stickstoffdioxid");
    expect(deHyphenate("5 - 10")).toBe("5 - 10"); // Zahlbereiche bleiben
    expect(deHyphenate("Saale-Orla-Kreis")).toBe("Saale-Orla-Kreis"); // echte Bindestriche bleiben
  });
});

describe("Delta 2: Zeitwahl-Marker (selected) der TabAnzeige-Seiten", () => {
  it("extractSelectedPeriod: markierter Zeitwert und Label 1:1 (kr001302 Default und gewählt)", () => {
    // obligation: contract-invariant.TablePageParser.PeriodMarker
    const def = extractSelectedPeriod(loadFixture("kr001302_sachlich_default.html").content)!;
    expect(def.value).toBe("2025||se");
    expect(def.label).toBe("Schuljahr 2024/2025");
    const gew = extractSelectedPeriod(loadFixture("kr001302_sachlich_2023_se.html").content)!;
    expect(gew.value).toBe("2023||se");
    expect(gew.label).toBe("Schuljahr 2022/2023");
    // Monat und Vierteljahr-Label:
    const monat = extractSelectedPeriod(loadFixture("km000322_sachlich_2022_06.html").content)!;
    expect(monat.value).toBe("2022||06");
    expect(monat.label).toBe("Jun 2022");
  });

  it("extractSelectedPeriod: ohne Marker null (Gesamtreihe, Regionalansicht)", () => {
    // obligation: contract-invariant.TablePageParser.PeriodMarker
    expect(extractSelectedPeriod(loadFixture("zr000101_thueringen.html").content)).toBeNull();
    expect(extractSelectedPeriod(loadFixture("kr001302_gotha.html").content)).toBeNull();
  });

  it("parseTablePage: zeitraum_wert/zeitraum_label aus dem Marker (ParsedTable)", () => {
    // obligation: entity-fields.ParsedTable
    const p = parse("kr001302_sachlich_2023_se.html");
    expect(p.zeitraum_wert).toBe("2023||se");
    expect(p.zeitraum_label).toBe("Schuljahr 2022/2023");
    const reihe = parse("zr000101_thueringen.html");
    expect(reihe.zeitraum_wert).toBeNull();
    expect(reihe.zeitraum_label).toBeNull();
  });
});

describe("Delta 3: UnitsPreserved — Einheiten im transponierten Layout (Regionalansicht)", () => {
  it("km000322_regional_2023: Anzahl und Quote mit gleichem Merkmal bleiben getrennt", () => {
    // obligation: contract-invariant.TablePageParser.UnitsPreserved
    const p = parse("km000322_regional_2023.html");
    expect(p.typ).toBe("zeitreihe");
    expect(p.status).toBe("ok");
    const jan = p.zeilen.find((z: TableRow) => z.dimensionen["zeitraum"] === "Jan 2023")!;
    expect(jan.werte["insgesamt Personen"]!.wert).toBe(3999);
    expect(jan.werte["Männer Personen"]!.wert).toBe(2207);
    expect(jan.werte["Männer %"]!.wert).toBe(5.7);
    // Beide Einheiten existieren nebeneinander — nichts wurde ueberschrieben:
    expect(Object.keys(jan.werte).filter((k) => k.startsWith("Männer"))).toEqual(["Männer Personen", "Männer %"]);
  });

  it("kr001302_gotha: Schuljahr-Zeitreihe mit Einheiten-Suffix", () => {
    // obligation: contract-invariant.TablePageParser.UnitsPreserved
    const keys = Object.keys(gotha.zeilen[0].werte);
    expect(keys).toContain("insgesamt Personen");
    expect(keys.some((k) => k.startsWith("mit Realschulabschluss1)"))).toBe(true);
  });

  it("kr000401_regional_gotha: Einheit Anzahl wird uebernommen", () => {
    // obligation: contract-invariant.TablePageParser.UnitsPreserved
    const p = parse("kr000401_regional_gotha.html");
    expect(Object.keys(p.zeilen[0].werte)[0]).toBe("insgesamt Anzahl");
  });
});

describe("Delta-Korrektur: hatDatenzeilen (page_is_period_empty-Blackbox)", () => {
  it("Seiten MIT Datenzeilen: mr000701-Altjahr (hierarchischer Matrixkopf) und kr001302", () => {
    // page_is_period_empty (rule-failure.FetchLive.7-Grundlage): nur echte
    // Leeren ohne Datenzeilen sind period-empty.
    expect(hatDatenzeilen(loadFixture("mr000701_sachlich_2023_mm.html"))).toBe(true);
    expect(hatDatenzeilen(loadFixture("kr001302_sachlich_default.html"))).toBe(true);
  });

  it("Leerhuelle ohne Datenzeilen: gg000501", () => {
    expect(hatDatenzeilen(loadFixture("gg000501_sachlich_1999_99_leer.html"))).toBe(false);
  });
});

const mrSum = parse("mr000701_sachlich_2023_mm.html");

describe("Delta 4a: SumRowsPreserved — Summenzeilen/-spalten brechen Konfektionierung nicht", () => {
  it("mr000701-Altjahr: „Insgesamt 2023“-Zeile kippt Klassifikation nicht — zeitreihe/ok mit 13 Zeilen", () => {
    // obligation: contract-invariant.TablePageParser.SumRowsPreserved
    // obligation: contract-invariant.TablePageParser.HonestClassification
    expect(mrSum.typ).toBe("zeitreihe");
    expect(mrSum.status).toBe("ok");
    expect(mrSum.zeilen).toHaveLength(13);
    expect(mrSum.zeilen![0].dimensionen["zeitraum"]).toBe("Jan 2023");
    expect(mrSum.zeilen![0].werte["Gemeldete Baugenehmigungen insgesamt Anzahl"].wert).toBe(275);
  });

  it("mr000701: Summenzeile wird mit Label 1:1 uebernommen („Insgesamt 2023“ = 3267)", () => {
    // obligation: contract-invariant.TablePageParser.SumRowsPreserved
    const summe = mrSum.zeilen!.at(-1)!;
    expect(summe.dimensionen["zeitraum"]).toBe("Insgesamt 2023");
    expect(summe.werte["Gemeldete Baugenehmigungen insgesamt Anzahl"].wert).toBe(3267);
  });

  it("transponiert: „Insgesamt“-Spalte zaehlt als Periode mit — kein Verschbiebe-Missalignment", () => {
    // obligation: contract-invariant.TablePageParser.SumRowsPreserved
    const html = `<table class='table_db'><thead><tr><th>Merkmal</th><th>2023</th><th>Insgesamt</th></tr></thead>
      <tbody>
      <tr><td>Baugenehmigungen</td><td>Anzahl</td><td>275</td><td>3267</td></tr>
      </tbody></table>`;
    const parsed = parseTablePage({ url: "test", content: html });
    expect(parsed!.typ).toBe("zeitreihe");
    expect(parsed!.status).toBe("ok");
    expect(parsed!.zeilen).toHaveLength(2);
    // Werte bleiben Spalten-richtig ausgerichtet: 2023->275, Insgesamt->3267.
    expect(parsed!.zeilen![0].dimensionen["zeitraum"]).toBe("2023");
    expect(wert(parsed!.zeilen![0], "Baugenehmigungen")).toBe(275);
    expect(parsed!.zeilen![1].dimensionen["zeitraum"]).toBe("Insgesamt");
    expect(wert(parsed!.zeilen![1], "Baugenehmigungen")).toBe(3267);
  });
});

describe("Delta 4b: Regel-4-Guard — Vollsdatum-Kopf verhindert Querschnitt-Fehlkonfektion", () => {
  it("isDateCell erkennt Vollsdokumente, aber keine Jahre, Monate oder Regionen", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    expect(isDateCell("3. Mai 2008")).toBe(true);
    expect(isDateCell("3. Nov 2008")).toBe(true);
    expect(isDateCell("03.05.2008")).toBe(true);
    expect(isDateCell("2023")).toBe(false);
    expect(isDateCell("Jan 2026")).toBe(false);
    expect(isDateCell("Gotha")).toBe(false);
    expect(isDateCell("Merkmal")).toBe(false);
  });

  it("zr000501 via Portrait-Zeitreihe: Stichtags-Spalten sind Perioden — ehrlich unbekannt statt region \"Milchkühe\"", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    // obligation: contract-invariant.TablePageParser.NoSilentFlattening
    const p = parse("zr000501_ptz.html");
    // Vor Delta 4b konfektionierte diese Seite falsch als querschnitt/ok mit
    // dimensionen.region = "Milchkühe" und Merkmal/Einheit als Wertspalten.
    expect(p.typ).toBe("unbekannt");
    expect(p.status).toBe("nicht_unterstuetzt");
    expect(p.zeilen).toEqual([]);
    // Der ehrliche Extrakt bleibt 1:1 erhalten (ExtractVerbatim).
    expect(p.extrakt).toContain("Milchkühe");
    expect(p.extrakt).toContain("3. Mai 2008");
  });

  it("zr001301 via Portrait-Zeitreihe: transponierte Zeitreihe konfektioniert (1994–2023, 30 Zeilen)", () => {
    // obligation: contract-invariant.TablePageParser.HonestClassification
    const p = parse("zr001301_ptz.html");
    expect(p.typ).toBe("zeitreihe");
    expect(p.status).toBe("ok");
    expect(p.zeilen).toHaveLength(30);
    expect(p.zeilen![0].dimensionen["zeitraum"]).toBe("1994");
    expect(p.zeilen!.at(-1)!.dimensionen["zeitraum"]).toBe("2023");
  });
});
