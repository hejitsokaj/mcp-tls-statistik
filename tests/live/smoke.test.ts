// Live-Smoke-Test (AK 5) — läuft NUR via `npm run test:live`, nie im Default-
// Testlauf. Spricht statistik.thueringen.de an (max. 1 Request/s, eigener UA).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TableCache } from "../../src/cache.js";
import { fetchPage } from "../../src/http.js";
import { parseTablePage } from "../../src/parser.js";
import { loadRegister } from "../../src/register.js";
import { tabelleAbrufen } from "../../src/tools.js";
import type { TableDataJson } from "../../src/types.js";

const registerPath = new URL("../../register.json", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

type JsonZeile = { dimensionen: Record<string, string>; werte: Record<string, number | null>; gesperrt: string[] };

/** Wert der Zeile zur Spalte, deren Label den Suchtext enthält (robust gegen Kopf-Detailabflachung). */
function wert(row: JsonZeile, sub: string): number | null | undefined {
  const key = Object.keys(row.werte).find((k) => k.includes(sub));
  return key === undefined ? undefined : row.werte[key];
}

describe("Live-Smoke gegen statistik.thueringen.de", () => {
  it(
    "AK 5: tabelle_abrufen(kr001302, 67) liefert dieselben Werte wie der Fixture-Test",
    async () => {
      const r = await tabelleAbrufen({
        entries: loadRegister(registerPath),
        cache: new TableCache(),
        tabelle_id: "kr001302",
        region: "67",
      });
      if (!r.ok) throw new Error(r.fehler);
      const daten = r.daten as TableDataJson;
      expect(daten.typ).toBe("zeitreihe");
      expect(daten.status).toBe("ok");
      const zeilen = daten.zeilen as JsonZeile[];
      const row2324 = zeilen.find((z) => z.dimensionen["zeitraum"] === "2023/24");
      const row2425 = zeilen.find((z) => z.dimensionen["zeitraum"] === "2024/25");
      expect(row2324).toBeDefined();
      expect(row2425).toBeDefined();
      expect(wert(row2324!, "insgesamt")).toBe(1231);
      expect(wert(row2324!, "ohne Hauptschulabschluss")).toBe(126);
      expect(wert(row2324!, "mit Hauptschulabschluss")).toBe(192);
      expect(wert(row2324!, "mit Realschulabschluss")).toBe(565);
      expect(wert(row2324!, "mit allgemeiner Hochschulreife")).toBe(348);
      expect(wert(row2425!, "insgesamt")).toBe(1287);
      expect(daten.quelle).toContain("portrait.asp?TabelleID=kr001302&nr=67");
      expect(daten.region_name).toBe("Gotha"); // TLS-Nummerierung (67 = Landkreis Gotha)
    },
    120_000,
  );

  it("Delta 4a: tabelle_abrufen(mr000701, jahr=2023) liefert Zeitreihe mit Jahressummenzeile", async () => {
    // Live-Nachweis SumRowsPreserved: Abgeschlossenes Jahr hat eine
    // „Insgesamt 2023“-Summenzeile, die die Konfektionierung nicht kippen darf.
    const r = await tabelleAbrufen({
      entries: loadRegister(registerPath),
      cache: new TableCache(),
      tabelle_id: "mr000701",
      jahr: 2023,
    });
    if (!r.ok) throw new Error(r.fehler);
    const daten = r.daten as TableDataJson;
    expect(daten.typ).toBe("zeitreihe");
    expect(daten.status).toBe("ok");
    const zeilen = daten.zeilen as JsonZeile[];
    expect(zeilen).toHaveLength(13); // 12 Monate + Insgesamt 2023
    expect(zeilen[0].dimensionen["zeitraum"]).toBe("Jan 2023");
    const summe = zeilen.find((z) => z.dimensionen["zeitraum"] === "Insgesamt 2023");
    expect(summe).toBeDefined();
    expect(wert(summe!, "insgesamt Anzahl")).toBe(3267);
    expect(daten.quelle).toContain("tabelle=mr000701&zeit=2023%7C%7Cmm");
  }, 120_000);

  it("Delta 4b: Portrait-Zeitreihe-Endpunkt live — zr001301 konfektioniert (30 Jahre), zr000501 ehrlich unbekannt", async () => {
    // Live-Nachweis der Endpunkt-Klasse portrait_zeitreihe (Regel-4-Guard und
    // PTZ-Konfektion gegen die echte Quelle; Rangfolge siehe
    // verifikation-portrait-zeitreihe.md).
    const base = "https://statistik.thueringen.de/datenbank/Portrait-Zeitreihe.asp?tabelle=";
    const gut = await fetchPage(base + "zr001301");
    if (!gut.ok) throw new Error("PTZ zr001301 nicht erreichbar: " + gut.reason);
    const pGut = parseTablePage(gut.page);
    expect(pGut!.typ).toBe("zeitreihe");
    expect(pGut!.status).toBe("ok");
    expect(pGut!.zeilen).toHaveLength(30);
    expect(pGut!.zeilen![0].dimensionen["zeitraum"]).toBe("1994");

    const schlecht = await fetchPage(base + "zr000501");
    if (!schlecht.ok) throw new Error("PTZ zr000501 nicht erreichbar: " + schlecht.reason);
    const pSchlecht = parseTablePage(schlecht.page);
    // Stichtags-Raster: ehrlich unbekannt, KEINE querschnitt-Fehlkonfektion.
    expect(pSchlecht!.typ).toBe("unbekannt");
    expect(pSchlecht!.status).toBe("nicht_unterstuetzt");
    expect(JSON.stringify(pSchlecht!.zeilen)).not.toContain("Milchkühe");
  }, 120_000);
});
