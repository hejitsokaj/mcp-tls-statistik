// Werkzeug-Tests — Abnahmekriterium 4 des Briefs plus Fehler- und Cache-Pfade.
// Festes Testregister (die zwei Seed-Einträge), unabhängig vom Live-Register,
// das der Update-Befehl verändert.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TableCache } from "../src/cache.js";
import { tabellenSuchen, tabelleAbrufen } from "../src/tools.js";
import type { FetchResult, } from "../src/http.js";
import type { HtmlPage, RegisterEntry } from "../src/types.js";

const entries: RegisterEntry[] = [
  {
    tabelle_id: "kr001302",
    endpunkt: "portrait.asp",
    titel: "Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten",
    thema: "Bildung und Schule",
    regionen: { "67": "Landkreis Gotha", "90": "Thüringen" },
    tags: ["Schule", "Abschluss", "Bildung", "Absolventen"],
    url_muster:
      "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr001302&nr={region}&daten=jahr",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
  },
  {
    tabelle_id: "zr000101",
    endpunkt: "TabAnzeige.asp",
    titel: "Bevölkerung und Einwohner je km² am 31.12.",
    thema: "Bevölkerung",
    regionen: null,
    tags: ["Bevölkerung", "Thüringen"],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zr000101",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
  },
  {
    tabelle_id: "kr000102",
    endpunkt: "TabAnzeige.asp",
    titel: "Bevölkerung nach Geschlecht und Kreisen",
    thema: "Bildung und Schule",
    regionen: { "90": "Thüringen" },
    tags: ["Bevölkerung", "Kreise"],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr000102",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
  },
];

const GOtha_URL = "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr001302&nr=67&daten=jahr";
const ZR_URL = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zr000101";

function fixtureTransport(map: Record<string, string>, calls?: { count: number }) {
  return async (url: string): Promise<FetchResult> => {
    calls && calls.count++;
    const file = map[url];
    if (!file) return { ok: false, reason: "HTTP 404 (kein Fixture)", httpStatus: 404 };
    const buf = readFileSync(new URL(`./fixtures/${file}`, import.meta.url));
    const page: HtmlPage = { url, content: new TextDecoder("windows-1252").decode(buf) };
    return { ok: true, page };
  };
}

describe("tabellen_suchen (AK 4)", () => {
  it('findet kr001302 für „Schule“', () => {
    const r = tabellenSuchen(entries, "Schule");
    expect(r.treffer.map((t) => t.tabelle_id)).toContain("kr001302");
    expect(r.treffer.find((t) => t.tabelle_id === "kr001302")!.verfuegbare_regionen).toEqual({
      "67": "Landkreis Gotha",
      "90": "Thüringen",
    });
  });

  it('findet zr000101 für „Bevölkerung“ (case-insensitiv, Wortbestandteile reichen)', () => {
    expect(tabellenSuchen(entries, "Bevölkerung").treffer.map((t) => t.tabelle_id)).toContain("zr000101");
    expect(tabellenSuchen(entries, "bevölk").treffer.map((t) => t.tabelle_id)).toContain("zr000101");
    expect(tabellenSuchen(entries, "ABSOLVENTEN").treffer.map((t) => t.tabelle_id)).toContain("kr001302");
  });

  it("unterstützt mehrere leerzeichengetrennte Suchbegriffe (ODER-verknüpft, gerankt)", () => {
    // ODER: ein Begriff genügt für einen Treffer — der Suchraum wird erweitert.
    const r = tabellenSuchen(entries, "Schule Absolventen");
    expect(r.treffer.map((t) => t.tabelle_id)).toContain("kr001302"); // beide Begriffe
    expect(r.treffer.map((t) => t.tabelle_id)).toContain("kr000102"); // nur „Schule" (Thema)
    // Ranking: mehr passende Begriffe zuerst (kr001302: 2, kr000102: 1).
    expect(r.treffer[0].tabelle_id).toBe("kr001302");
    // Feldübergreifend (Titel + Tags) und Whitespace-tolerant:
    expect(tabellenSuchen(entries, "  schule   absolventen  ").treffer[0].tabelle_id).toBe("kr001302");
    expect(tabellenSuchen(entries, "Bevölkerung Thüringen").treffer[0].tabelle_id).toBe("zr000101");
    // Ein einzelner Fantasietermin eliminiert die übrigen Treffer nicht (ODER):
    expect(tabellenSuchen(entries, "Schule Weltraum").treffer.map((t) => t.tabelle_id)).toContain("kr001302");
    // Begrenzung (Cap): beste Treffer zuerst, Hinweis nennt die Gesamtzahl.
    const begrenzt = tabellenSuchen(entries, "Schule Absolventen", undefined, 1);
    expect(begrenzt.treffer.map((t) => t.tabelle_id)).toEqual(["kr001302"]);
    expect(begrenzt.hinweis).toContain("begrenzt");
    expect(begrenzt.hinweis).toContain("insgesamt 2 Treffer");
    // Leerer Suchbegriff: kein Treffer, klarer Hinweis.
    const leer = tabellenSuchen(entries, "   ");
    expect(leer.treffer).toEqual([]);
    expect(leer.hinweis).toContain("Suchbegriffe");
  });

  it('filtert optional nach Region (Schlüssel oder Name)', () => {
    expect(tabellenSuchen(entries, "Schule", "67").treffer.map((t) => t.tabelle_id)).toEqual(["kr001302"]);
    expect(tabellenSuchen(entries, "Schule", "Landkreis Gotha").treffer.map((t) => t.tabelle_id)).toEqual(["kr001302"]);
    // Region filtert: landesweite Tabelle (zr000101) wird ausgeschlossen, kr000102 (90) bleibt.
    expect(tabellenSuchen(entries, "Bevölkerung", "90").treffer.map((t) => t.tabelle_id)).toEqual(["kr000102"]);
  });

  it("leere Treffer sind ein klarer Hinweis, kein Fehler", () => {
    const r = tabellenSuchen(entries, "Weltraumforschung");
    expect(r.treffer).toEqual([]);
    expect(r.hinweis).toContain("Keine Tabellen gefunden");
    expect(r.hinweis).toContain("Bildung und Schule");
  });

  it("weist auf tabelle_abrufen hin", () => {
    expect(tabellenSuchen(entries, "Schule").hinweis).toContain("tabelle_abrufen");
  });
});

describe("tabelle_abrufen", () => {
  let cache: TableCache;
  beforeEach(() => {
    cache = new TableCache();
  });

  it("live-Pfad gegen Fixture: Werte, Pflichtfelder quelle/abrufdatum/hinweise, region_name", async () => {
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      region: "67",
      fetch: fixtureTransport({ [GOtha_URL]: "kr001302_gotha.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.tabelle_id).toBe("kr001302");
    expect(r.daten.titel).toBe("Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten");
    expect(r.daten.region).toBe("67");
    expect(r.daten.region_name).toBe("Landkreis Gotha");
    expect(r.daten.quelle).toBe(GOtha_URL);
    expect(r.daten.abrufdatum).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    expect(r.daten.hinweise.length).toBeGreaterThan(0);
    const row = r.daten.zeilen.find((z) => z.zeitraum === "2023/24")!;
    expect(row.werte["insgesamt"]).toBe(1231);
    expect(row.gesperrt).toEqual([]);
  });

  it("landesweite Tabelle: kein region-Feld; tabelle_id case-insensitiv", async () => {
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "ZR000101",
      fetch: fixtureTransport({ [ZR_URL]: "zr000101_thueringen.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.region).toBeUndefined();
    expect(r.daten.region_name).toBeUndefined();
    expect(r.daten.zeilen.find((z) => z.zeitraum === "2023")!.werte["Bevölkerung insgesamt"]).toBe(2_114_870);
  });

  it("startjahr/endjahr filtern die Zeilen (Schuljahr zählt nach Startjahr)", async () => {
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      region: "67",
      startjahr: 2023,
      endjahr: 2023,
      fetch: fixtureTransport({ [GOtha_URL]: "kr001302_gotha.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.zeilen.map((z) => z.zeitraum)).toEqual(["2023/24"]);
  });

  it("Cache-Treffer ohne erneuten Abruf (Schlüssel inkl. Nutzerkontext)", async () => {
    const calls = { count: 0 };
    const fetch = fixtureTransport({ [GOtha_URL]: "kr001302_gotha.html" }, calls);
    const opts = { entries, cache, tabelle_id: "kr001302", region: "67", fetch };
    const r1 = await tabelleAbrufen({ ...opts });
    const r2 = await tabelleAbrufen({ ...opts });
    if (!r1.ok || !r2.ok) throw new Error("abruf gescheitert");
    expect(calls.count).toBe(1);
    expect(r2.daten.abrufdatum).toBe(r1.daten.abrufdatum); // Cache liefert die Original-Antwort
    // Anderer Nutzerkontext → anderer Cache-Schlüssel → neuer Abruf (user-scoped vorbereitet).
    await tabelleAbrufen({ ...opts, userContext: "user-b" });
    expect(calls.count).toBe(2);
  });

  it("Fehler: unbekannte tabelle_id", async () => {
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "xx999999", fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("Unbekannte tabelle_id");
  });

  it("Fehler: Region fehlt für Gebietstabelle", async () => {
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler).toContain("Gebietstabelle");
      expect(r.fehler).toContain("Landkreis Gotha");
    }
  });

  it("Fehler: unbekannte Region", async () => {
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      region: "99",
      fetch: fixtureTransport({}),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("Unbekannte Region");
  });

  it("Fehler: Region angegeben für landesweite Tabelle", async () => {
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "zr000101",
      region: "67",
      fetch: fixtureTransport({}),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("landesweit");
  });

  it("Fehler: HTTP-Fehler (nach Wiederholung)", async () => {
    const fetch = vi.fn(async (): Promise<FetchResult> => ({ ok: false, reason: "HTTP 500", httpStatus: 500 }));
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "zr000101", fetch });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("Abruf der Seite fehlgeschlagen");
  });

  it("Fehler: Seitenstruktur geändert (keine Datentabelle gefunden)", async () => {
    const fetch = async (): Promise<FetchResult> => ({
      ok: true,
      page: { url: ZR_URL, content: "<html><body><p>Wartungsarbeiten</p></body></html>" },
    });
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "zr000101", fetch });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler).toContain("Seitenstruktur");
      expect(r.fehler).toContain("Register prüfen");
    }
  });
});
