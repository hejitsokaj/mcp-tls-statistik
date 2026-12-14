// Live-Smoke-Test (AK 5) — läuft NUR via `npm run test:live`, nie im Default-
// Testlauf. Spricht statistik.thueringen.de an (max. 1 Request/s, eigener UA).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TableCache } from "../../src/cache.js";
import { loadRegister } from "../../src/register.js";
import { tabelleAbrufen } from "../../src/tools.js";

const registerPath = new URL("../../register.json", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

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
      const row2324 = r.daten.zeilen.find((z) => z.zeitraum === "2023/24");
      const row2425 = r.daten.zeilen.find((z) => z.zeitraum === "2024/25");
      expect(row2324).toBeDefined();
      expect(row2324!.werte["insgesamt"]).toBe(1231);
      expect(row2324!.werte["ohne Hauptschulabschluss"]).toBe(126);
      expect(row2324!.werte["mit Hauptschulabschluss"]).toBe(192);
      expect(row2324!.werte["mit Realschulabschluss1)"]).toBe(565);
      expect(row2324!.werte["mit allgemeiner Hochschulreife"]).toBe(348);
      expect(row2425!.werte["insgesamt"]).toBe(1287);
      expect(r.daten.quelle).toContain("portrait.asp?TabelleID=kr001302&nr=67");
      expect(r.daten.region_name).toBe("Landkreis Gotha");
    },
    120_000,
  );
});
