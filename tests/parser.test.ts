// Fixture-Tests des Parsers — Abnahmekriterien 1, 2, 3 und 6 des Briefs.
// Der Test läuft offline gegen die gespeicherten Live-Seiten.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeNumber, normalizePeriod, parseTablePage } from "../src/parser.js";
import type { HtmlPage } from "../src/types.js";

export function loadFixture(name: string): HtmlPage {
  // Fixtures liegen bytengenau vor (deklariert iso-8859-1; dekodiert wird
  // mit Windows-1252 als sicherer Obermenge — siehe README „URL-Verifikation").
  const buf = readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
  return { url: "fixture://" + name, content: new TextDecoder("windows-1252").decode(buf) };
}

const gotha = parseTablePage(loadFixture("kr001302_gotha.html"));
expect(gotha).not.toBeNull();
const gothaRow = (zeitraum: string) => gotha!.zeilen.find((z) => z.zeitraum === zeitraum);

// Spaltenbeschriftungen 1:1 aus dem Kopf der Fixture (Merkmalsspalten,
// Gruppenüberschriften wie „Absolventen/…“ und „davon“ bleiben unberücksichtigt).
const L_INSG = "insgesamt";
const L_OHNE = "ohne Hauptschulabschluss";
const L_MIT = "mit Hauptschulabschluss";
const L_RSA = "mit Realschulabschluss1)";
const L_ABI = "mit allgemeiner Hochschulreife";

describe("parseTablePage: portrait.asp (transponiertes Layout)", () => {
  it("AK 1/2: erwartete Werte Schuljahr 2023/24 (Gotha)", () => {
    const row = gothaRow("2023/24");
    expect(row).toBeDefined();
    expect(row!.werte[L_INSG]!.wert).toBe(1231);
    expect(row!.werte[L_OHNE]!.wert).toBe(126);
    expect(row!.werte[L_MIT]!.wert).toBe(192);
    expect(row!.werte[L_RSA]!.wert).toBe(565);
    expect(row!.werte[L_ABI]!.wert).toBe(348);
  });

  it("AK 2: erwartete Werte Schuljahr 2024/25", () => {
    const row = gothaRow("2024/25");
    expect(row).toBeDefined();
    expect(row!.werte[L_INSG]!.wert).toBe(1287);
    expect(row!.werte[L_OHNE]!.wert).toBe(116);
    expect(row!.werte[L_MIT]!.wert).toBe(235);
    expect(row!.werte[L_RSA]!.wert).toBe(573);
    expect(row!.werte[L_ABI]!.wert).toBe(363);
  });

  it("AK 2: Stichproben älterer Schuljahre (2010/11: 877, 1997/98: 2135)", () => {
    expect(gothaRow("2010/11")!.werte[L_INSG]!.wert).toBe(877);
    expect(gothaRow("1997/98")!.werte[L_INSG]!.wert).toBe(2135);
  });

  it("AK 3: Summenprobe — Abschlussarten ergeben die Gesamtzahl", () => {
    for (const zeitraum of ["2023/24", "2024/25"]) {
      const w = gothaRow(zeitraum)!.werte;
      const summe = w[L_OHNE]!.wert! + w[L_MIT]!.wert! + w[L_RSA]!.wert! + w[L_ABI]!.wert!;
      expect(summe).toBe(w[L_INSG]!.wert);
    }
  });

  it("Zeiträume normalisieren: „Schuljahr 1994/1995“ → „1994/95“", () => {
    expect(gotha!.zeilen[0].zeitraum).toBe("1994/95");
    expect(gotha!.zeilen.at(-1)!.zeitraum).toBe("2024/25");
  });

  it("Fußnoten und Erläuterungen als hinweise (Stichtage, Zählweise-Änderung)", () => {
    expect(gotha!.hinweise.some((h) => h.includes("2024: Stichtag: 21. August 2024"))).toBe(true);
    expect(gotha!.hinweise.some((h) => h.includes("Änderung der Zählweise"))).toBe(true);
  });
});

const thue = parseTablePage(loadFixture("zr000101_thueringen.html"));
expect(thue).not.toBeNull();

describe("parseTablePage: TabAnzeige.asp (landesweit, anderes Layout)", () => {
  it("AK 6: Zeiträume 1950…2025 vorhanden", () => {
    const zeiträume = thue!.zeilen.map((z) => z.zeitraum);
    expect(zeiträume).toContain("1950");
    expect(zeiträume).toContain("2023");
    expect(zeiträume.at(-1)).toBe("2025");
  });

  it("AK 6: Bevölkerung Thüringen am 31.12.2023 in der Größenordnung 2,1–2,2 Mio", () => {
    const row = thue!.zeilen.find((z) => z.zeitraum === "2023")!;
    expect(row.werte["Bevölkerung insgesamt"]!.wert).toBe(2_114_870);
  });

  it("Spaltenbeschriftungen 1:1 aus dem (mehrzeiligen) Tabellenkopf", () => {
    const row = thue!.zeilen.find((z) => z.zeitraum === "2023")!;
    expect(Object.keys(row.werte)).toEqual([
      "Bevölkerung insgesamt",
      "Bevölkerung männlich",
      "Bevölkerung weiblich",
      "Einwohner je km² 1)",
    ]);
  });

  it("„.“ ist ein gesperrter Wert (1950, Einwohner je km²)", () => {
    const row = thue!.zeilen.find((z) => z.zeitraum === "1950")!;
    expect(row.werte["Einwohner je km² 1)"]).toEqual({ wert: null, gesperrt: true });
  });

  it("Zensus-Fußnoten als hinweise", () => {
    expect(thue!.hinweise.some((h) => h.includes("Zensus"))).toBe(true);
  });
});

describe("Normalisierungsregeln", () => {
  it("Tausenderpunkte, NBSP-Trenner und Dezimalkomma", () => {
    expect(normalizeNumber("1\u00a0231").wert).toBe(1231);
    expect(normalizeNumber("2.114.870").wert).toBe(2_114_870);
    expect(normalizeNumber("2.114.870,5").wert).toBe(2_114_870.5);
    expect(normalizeNumber("1234,56").wert).toBe(1234.56);
    expect(normalizeNumber("-")).toEqual({ wert: null, gesperrt: true });
    expect(normalizeNumber(".")).toEqual({ wert: null, gesperrt: true });
  });

  it("Zeiträume: Schuljahre bleiben Strings", () => {
    expect(normalizePeriod("Schuljahr 1994/1995")).toBe("1994/95");
    expect(normalizePeriod("2023/2024")).toBe("2023/24");
    expect(normalizePeriod("2023/24")).toBe("2023/24");
    expect(normalizePeriod("1950")).toBe("1950");
  });
});
