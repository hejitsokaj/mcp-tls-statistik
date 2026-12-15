// Live-Smoke-Test (AK 5) — läuft NUR via `npm run test:live`, nie im Default-
// Testlauf. Spricht statistik.thueringen.de an (max. 1 Request/s, eigener UA).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TableCache } from "../../src/cache.js";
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
});
