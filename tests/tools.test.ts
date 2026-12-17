// Werkzeug-Tests — Abnahmekriterium 4 des Briefs plus Fehler-, Zeitwahl- und Cache-Pfade.
// Festes Testregister, unabhängig vom Live-Register des Update-Befehls.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TableCache } from "../src/cache.js";
import { tabellenSuchen, tabelleAbrufen, periodChoiceHint } from "../src/tools.js";
import type { FetchResult, } from "../src/http.js";
import type { HtmlPage, RegisterEntry } from "../src/types.js";

const entries: RegisterEntry[] = [
  {
    tabelle_id: "kr001302",
    endpunkt: "TabAnzeige.asp",
    titel: "Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten",
    thema: "Bildung und Schule",
    regionen: { "67": "Landkreis Gotha", "90": "Thüringen" },
    tags: ["Schule", "Abschluss", "Bildung", "Absolventen"],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr001302",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    hat_portrait: true,
    regional_jahrwahl: false,
    portrait_jahre: ["2023", "2024", "2025"],
    zeitwahl: { modus: "jahr", default: "2025||se", codes: ["2023||se", "2024||se", "2025||se"] },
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
    regional_jahrwahl: false,
    zeitwahl: { modus: "keine", default: null, codes: ["0000||01"] },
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
    regional_jahrwahl: false,
    zeitwahl: { modus: "jahr", default: "2024||99", codes: ["2023||99", "2024||99"] },
  },
  {
    tabelle_id: "nt000420",
    endpunkt: "TabAnzeige.asp",
    titel: "Entwicklung beendeter Insolvenzverfahren nach Eröffnungsjahr",
    thema: "",
    regionen: null,
    tags: [],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=nt000420",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    regional_jahrwahl: false,
    zeitwahl: { modus: "jahr", default: "2018||z2", codes: ["2018||z2"] },
  },
  {
    tabelle_id: "zr001301",
    endpunkt: "Portrait-Zeitreihe.asp",
    titel: "Theater (Delta 4b: via Portrait-Zeitreihe gewählt)",
    thema: "Kultur",
    regionen: null,
    tags: ["Theater"],
    url_muster: "https://statistik.thueringen.de/datenbank/Portrait-Zeitreihe.asp?tabelle=zr001301",
    url_muster_alternativ: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zr001301",
    zuletzt_geprueft: "2026-12-18",
    status: "aktiv",
    regional_jahrwahl: false,
    zeitwahl: { modus: "keine", default: null, codes: [] },
  },
  {
    tabelle_id: "kr000618",
    endpunkt: "TabAnzeige.asp",
    titel: "Energie- und Wasserversorgung, Beschäftigte/Arbeitsstunden nach Kreisen",
    thema: "",
    regionen: null,
    tags: [],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr000618",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    regional_jahrwahl: false,
    zeitwahl: { modus: "jahr", default: "2024||99", codes: ["2023||99", "2024||99"] },
  },
  {
    tabelle_id: "KM000322",
    endpunkt: "TabAnzeige.asp",
    titel: "Monatsergebnisse im produzierenden Verarbeitenden Gewerbe",
    thema: "",
    regionen: { "67": "Gotha", "90": "Thüringen" },
    tags: [],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=KM000322",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    hat_portrait: true,
    regional_jahrwahl: true,
    portrait_jahre: ["2022", "2023", "2024", "2025", "2026"],
    zeitwahl: { modus: "jahr_monat", default: "2026||01", codes: ["2022||06", "2022||07", "2026||01"] },
  },
  {
    tabelle_id: "kr000401",
    endpunkt: "TabAnzeige.asp",
    titel: "Fläche je Kreis",
    thema: "",
    regionen: { "67": "Gotha", "90": "Thüringen" },
    tags: [],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr000401",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    hat_portrait: true,
    zeitwahl: { modus: "jahr", default: "2025||99", codes: ["2015||99", "2025||99"] },
  },
  {
    tabelle_id: "mr000701",
    endpunkt: "TabAnzeige.asp",
    titel: "Baugenehmigungen insgesamt",
    thema: "",
    regionen: null,
    tags: [],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=mr000701",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    regional_jahrwahl: false,
    zeitwahl: { modus: "jahr", default: "2026||mm", codes: ["2023||mm", "2026||mm"] },
  },
  {
    tabelle_id: "zr000102",
    endpunkt: "TabAnzeige.asp",
    titel: "Reihen-Dummy ohne Regions-Dimension",
    thema: "",
    regionen: { "90": "Thüringen" },
    tags: [],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zr000102",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    regional_jahrwahl: false,
    zeitwahl: { modus: "keine", default: null, codes: ["0000||01"] },
  },
  {
    tabelle_id: "gg000501",
    endpunkt: "TabAnzeige.asp",
    titel: "Gemeindestatistik (Beispiel)",
    thema: "",
    regionen: null,
    tags: [],
    url_muster: "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=gg000501",
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    regional_jahrwahl: false,
    zeitwahl: { modus: "jahr", default: "2024||99", codes: ["1999||99", "2024||99"] },
  },
];

const GOtha_URL = "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr001302&nr=67&daten=jahr";
const KR401_URL = "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr000401&nr=67&daten=jahr";
const KR_SACHLICH = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr001302";
const KR_SACHLICH_2023 = KR_SACHLICH + "&zeit=2023%7C%7Cse";
const KR_SACHLICH_2024 = KR_SACHLICH + "&zeit=2024%7C%7Cse";
const ZR_URL = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zr000101";
const KM_SACHLICH_2022_06 = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=KM000322&zeit=2022%7C%7C06";
const GG_SACHLICH_1999 = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=gg000501&zeit=1999%7C%7C99";
const KM_REGIONAL_2023 = "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=KM000322&nr=67&daten=jahr&AnzeigeJahr=2023";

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
    // obligation: rule-success.SearchRegister
    // obligation: surface-exposure.TableSearch
    const r = tabellenSuchen(entries, "Schule");
    expect(r.treffer.map((t) => t.tabelle_id)).toContain("kr001302");
    const hit = r.treffer.find((t) => t.tabelle_id === "kr001302")!;
    expect(hit.verfuegbare_regionen).toEqual({ "67": "Landkreis Gotha", "90": "Thüringen" });
    // obligation: surface-exposure.TableSearch (hat_regional: Regionalansicht verfügbar)
    expect(hit.hat_regional).toBe(true);
    expect(hit.zeitmodus).toBe("jahr");
  });

  it('findet zr000101 für „Bevölkerung“ (case-insensitiv, Wortbestandteile reichen)', () => {
    // obligation: surface-actor.TableSearch
    // obligation: rule-success.SearchRegister
    expect(tabellenSuchen(entries, "Bevölkerung").treffer.map((t) => t.tabelle_id)).toContain("zr000101");
    expect(tabellenSuchen(entries, "bevölk").treffer.map((t) => t.tabelle_id)).toContain("zr000101");
    expect(tabellenSuchen(entries, "ABSOLVENTEN").treffer.map((t) => t.tabelle_id)).toContain("kr001302");
  });

  it("liefert hat_regional und zeitmodus je Treffer (Regionen-Map ≠ Regionalansicht)", () => {
    // obligation: surface-exposure.TableSearch
    const r = tabellenSuchen(entries, "Bevölkerung");
    const zr = r.treffer.find((t) => t.tabelle_id === "zr000101")!;
    expect(zr.hat_regional).toBe(false); // regionen: null, kein portrait
    expect(zr.zeitmodus).toBe("keine");
    const km = tabellenSuchen(entries, "Gewerbe").treffer.find((t) => t.tabelle_id === "KM000322")!;
    expect(km.hat_regional).toBe(true);
    expect(km.zeitmodus).toBe("jahr_monat");
    // obligation: surface-exposure.TableSearch (regional_jahrwahl)
    expect(km.regional_jahrwahl).toBe(true);
    expect(zr.regional_jahrwahl).toBe(false);
  });

  it("unterstützt mehrere leerzeichengetrennte Suchbegriffe (ODER-verknüpft, gerankt)", () => {
    // obligation: rule-success.SearchRegister
    // obligation: surface-provides.TableSearch
    // ODER: ein Begriff genügt für einen Treffer — der Suchraum wird erweitert.
    const r = tabellenSuchen(entries, "Schule Absolventen");
    expect(r.treffer.map((t) => t.tabelle_id)).toContain("kr001302"); // beide Begriffe
    expect(r.treffer.map((t) => t.tabelle_id)).toContain("kr000102"); // nur „Schule“ (Thema)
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
    // obligation: entity-optional.SearchOutcome.region
    // obligation: rule-success.SearchRegister
    expect(tabellenSuchen(entries, "Schule", "67").treffer.map((t) => t.tabelle_id)).toEqual(["kr001302"]);
    expect(tabellenSuchen(entries, "Schule", "Landkreis Gotha").treffer.map((t) => t.tabelle_id)).toEqual(["kr001302"]);
    // Region filtert: landesweite Tabelle (zr000101) wird ausgeschlossen, kr000102 (90) bleibt.
    expect(tabellenSuchen(entries, "Bevölkerung", "90").treffer.map((t) => t.tabelle_id)).toEqual(["kr000102"]);
  });

  it("leere Treffer sind ein klarer Hinweis, kein Fehler", () => {
    // obligation: surface-guarantee.TableSearch.EmptySearchIsHintNotError
    // obligation: derived.SearchOutcome.is_empty
    const r = tabellenSuchen(entries, "Weltraumforschung");
    expect(r.treffer).toEqual([]);
    expect(r.hinweis).toContain("Keine Tabellen gefunden");
    expect(r.hinweis).toContain("Bildung und Schule");
  });

  it("weist auf tabelle_abrufen hin", () => {
    // obligation: surface-provides.TableSearch
    expect(tabellenSuchen(entries, "Schule").hinweis).toContain("tabelle_abrufen");
  });
});

describe("tabelle_abrufen", () => {
  let cache: TableCache;
  beforeEach(() => {
    cache = new TableCache();
  });

  it("Regionalansicht kr001302 (region=67): zeitreihe, region_name, keine Zeitwahl nötig", async () => {
    // obligation: rule-success.FetchLive
    // obligation: surface-exposure.ServedTable
    // obligation: surface-actor.ServedTable
    // obligation: surface-provides.ServedTable
    // obligation: surface-guarantee.ServedTable.EveryResponseCitesSource
    // obligation: contract-invariant.TablePageParser.NotesExtracted
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      region: "67",
      fetch: fixtureTransport({ [GOtha_URL]: "kr001302_gotha.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.typ).toBe("zeitreihe");
    expect(r.daten.status).toBe("ok");
    expect(r.daten.tabelle_id).toBe("kr001302");
    expect(r.daten.titel).toBe("Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten");
    expect(r.daten.region).toBe("67");
    expect(r.daten.region_name).toBe("Landkreis Gotha");
    expect(r.daten.quelle).toBe(GOtha_URL);
    expect(r.daten.abrufdatum).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
    expect(r.daten.hinweise.length).toBeGreaterThan(0);
    const row = r.daten.zeilen!.find((z) => z.dimensionen["zeitraum"] === "2023/24")!;
    // UnitsPreserved: Label traegt die Einheit der Seite
    expect(Object.keys(row.werte).find((k) => k.startsWith("insgesamt"))).toBe("insgesamt Personen");
    expect(row.werte["insgesamt Personen"]).toBe(1231);
    expect(row.gesperrt).toEqual([]);
    // obligation: entity-optional.TableData.selected_period (Regionalansicht: ganze Reihe, kein zeitraum-Feld)
    expect(r.daten.zeitraum).toBeUndefined();
  });

  it("sachliche Ansicht kr001302 (ohne region): querschnitt, Default-Zeitraum ehrlich genannt", async () => {
    // obligation: rule-success.FetchLive
    // obligation: entity-optional.TableData.region
    // obligation: entity-optional.TableData.region_name
    // obligation: surface-guarantee.ServedTable.HonestPeriod (zeitraum = markierter Default der Seite)
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      fetch: fixtureTransport({ [KR_SACHLICH]: "kr001302_sachlich_default.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.typ).toBe("querschnitt");
    expect(r.daten.status).toBe("ok");
    expect(r.daten.region).toBeUndefined();
    expect(r.daten.region_name).toBeUndefined();
    expect(r.daten.quelle).toBe(KR_SACHLICH);
    // obligation: entity-optional.TableData.selected_period (sachlich: zeitraum gesetzt)
    expect(r.daten.zeitraum).toBe("Schuljahr 2024/2025");
    const gotha = r.daten.zeilen!.find((z) => z.dimensionen["region"] === "Gotha")!;
    expect(gotha.werte["Absolventen/Abgänger aus allgemeinbildenden Schulen insgesamt"]).toBe(1287);
  });

  it("sachliche Ansicht mit jahr=2023 (Schuljahr-Code se): URL und zeitraum folgen der Wahl", async () => {
    // obligation: surface-provides.ServedTable (Parameter jahr)
    // obligation: surface-guarantee.ServedTable.HonestPeriod (zeitraum = gewählte Zeit, nicht Default)
    // obligation: rule-success.FetchLive
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      jahr: 2023,
      fetch: fixtureTransport({ [KR_SACHLICH_2023]: "kr001302_sachlich_2023_se.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.quelle).toBe(KR_SACHLICH_2023);
    expect(r.daten.zeitraum).toBe("Schuljahr 2022/2023");
    const gotha = r.daten.zeilen!.find((z) => z.dimensionen["region"] === "Gotha")!;
    expect(gotha.werte["Absolventen/Abgänger aus allgemeinbildenden Schulen insgesamt"]).toBe(1261);
  });

  it("Zeitmodus jahr_monat (KM000322, jahr=2022 monat=6): konkreter Monatscode", async () => {
    // obligation: surface-provides.ServedTable (Parameter monat)
    // obligation: surface-guarantee.ServedTable.HonestPeriod
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "KM000322",
      jahr: 2022,
      monat: 6,
      fetch: fixtureTransport({ [KM_SACHLICH_2022_06]: "km000322_sachlich_2022_06.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.quelle).toBe(KM_SACHLICH_2022_06);
    expect(r.daten.zeitraum).toBe("Jun 2022");
    expect(r.daten.zeilen!.find((z) => z.dimensionen["region"] === "Gotha")!.werte["Arbeitslose insgesamt Personen"]).toBe(3583);
  });

  it("Regionalansicht kr000401 (region=67): zeitreihe je Jahr", async () => {
    // obligation: rule-success.FetchLive
    // obligation: surface-provides.ServedTable
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr000401",
      region: "67",
      fetch: fixtureTransport({ [KR401_URL]: "kr000401_regional_gotha.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.typ).toBe("zeitreihe");
    expect(r.daten.status).toBe("ok");
    expect(r.daten.region_name).toBe("Gotha");
    expect(r.daten.quelle).toBe(KR401_URL);
    expect(r.daten.zeilen!.length).toBe(30);
  });

  it("landesweite Tabelle: kein region-Feld; tabelle_id case-insensitiv", async () => {
    // obligation: entity-optional.TableData.region
    // obligation: entity-optional.TableData.region_name
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "ZR000101",
      fetch: fixtureTransport({ [ZR_URL]: "zr000101_thueringen.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.region).toBeUndefined();
    expect(r.daten.region_name).toBeUndefined();
    expect(r.daten.typ).toBe("zeitreihe");
    // Gesamtreihe ohne Zeitwahl: kein zeitraum-Feld.
    expect(r.daten.zeitraum).toBeUndefined();
    expect(r.daten.zeilen!.find((z) => z.dimensionen["zeitraum"] === "2023")!.werte["Bevölkerung insgesamt"]).toBe(2_114_870);
  });

  it("matrix (nt000420): status nicht_unterstuetzt, ehrlicher Extrakt, Hinweis statt Fehler", async () => {
    // obligation: surface-guarantee.ServedTable.HonestTypes
    // obligation: contract-invariant.TablePageParser.ExtractVerbatim
    const NT_URL = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=nt000420";
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "nt000420",
      fetch: fixtureTransport({ [NT_URL]: "nt000420_matrix.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.typ).toBe("matrix");
    expect(r.daten.status).toBe("nicht_unterstuetzt");
    expect(r.daten.zeilen).toBeUndefined();
    expect(r.daten.extrakt).toContain("30 148");
    expect(r.daten.hinweise.some((h) => h.includes("Matrixstruktur erkannt"))).toBe(true);
    expect(r.daten.quelle).toBe(NT_URL);
  });

  it("querschnitt (kr000618): konfektioniert, kein Fehler mehr", async () => {
    // obligation: surface-guarantee.ServedTable.HonestTypes
    const KR_URL = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr000618";
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr000618",
      fetch: fixtureTransport({ [KR_URL]: "kr000618_querschnitt.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.typ).toBe("querschnitt");
    expect(r.daten.status).toBe("ok");
    const gothaR = r.daten.zeilen!.find((z) => z.dimensionen["region"].includes("Gotha"))!;
    expect(Object.entries(gothaR.werte).find(([k]) => k.includes("Betriebe"))![1]).toBe(9);
  });

  it("raw=true liefert zusätzlich den vollständigen Seitenextrakt", async () => {
    // obligation: entity-optional.TableData.raw_extract
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "zr000101",
      raw: true,
      fetch: fixtureTransport({ [ZR_URL]: "zr000101_thueringen.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.roh).toBeTruthy();
    expect(r.daten.roh).toContain("1950");
  });

  it("startjahr/endjahr filtern nur die zeitraum-Dimension (Schuljahr zählt nach Startjahr)", async () => {
    // obligation: surface-provides.ServedTable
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
    expect(r.daten.zeilen!.map((z) => z.dimensionen["zeitraum"])).toEqual(["2023/24"]);
  });

  it("Cache-Treffer ohne erneuten Abruf (Schlüssel inkl. Nutzerkontext)", async () => {
    // obligation: rule-success.ServeFromCache
    // obligation: rule-entity-creation.FetchLive.1
    // obligation: surface-guarantee.ServedTable.UserScopedCache
    // obligation: invariant.CacheKeyUniqueness
    // obligation: surface-guarantee.ServedTable.DeterministicWithoutLlm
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

  it("Cache trennt Zeitwahlen: Default und jahr=2024 sind getrennte Einträge", async () => {
    // obligation: invariant.CacheKeyUniqueness (zeit im Schlüssel)
    // obligation: rule-success.ServeFromCache
    const calls = { count: 0 };
    const fetch = fixtureTransport(
      {
        [KR_SACHLICH]: "kr001302_sachlich_default.html",
        [KR_SACHLICH_2024]: "kr001302_sachlich_2023_se.html",
      },
      calls,
    );
    const r1 = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", fetch });
    const r2 = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", jahr: 2024, fetch });
    const r3 = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", fetch });
    if (!r1.ok || !r2.ok || !r3.ok) throw new Error("abruf gescheitert");
    expect(calls.count).toBe(2); // Default und 2024 je einmal; zweiter Default aus dem Cache
    expect(r1.daten.zeitraum).toBe("Schuljahr 2024/2025");
    expect(r2.daten.quelle).toBe(KR_SACHLICH_2024);
    expect(r3.daten.quelle).toBe(KR_SACHLICH);
  });

  it("Fehler: unbekannte tabelle_id", async () => {
    // obligation: rule-failure.ServeFromCache.1
    // obligation: rule-failure.FetchLive.1
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "xx999999", fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("Unbekannte tabelle_id");
  });

  it("Fehler: Region angegeben, aber Tabelle ohne Regionalansicht", async () => {
    // obligation: rule-failure.FetchLive.3
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "zr000101",
      region: "67",
      fetch: fixtureTransport({}),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("keine Regionalansicht");
  });

  it("Fehler: unbekannte Region", async () => {
    // obligation: rule-failure.FetchLive.3
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      region: "99",
      fetch: fixtureTransport({}),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler).toContain("Unbekannte Region");
      expect(r.fehler).toContain("Landkreis Gotha");
    }
  });

  it("Fehler: leere Region wird nicht stillschweigend zur sachlichen Ansicht", async () => {
    // obligation: rule-failure.FetchLive.4 (view.region = null erfordert region = null)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", region: "  ", fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("Region wurde angegeben, ist aber leer");
  });

  it("Fehler: jahr ohne Zeitwahl (zr000101, Gesamtreihe)", async () => {
    // obligation: rule-failure.FetchLive.5 (zeitwahl_accepts)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "zr000101", jahr: 2015, fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("bietet keine Zeitwahl");
  });

  it("Fehler: jahr außerhalb der Optionsliste (kr001302, Jahr 2030)", async () => {
    // obligation: rule-failure.FetchLive.5 (zeitwahl_accepts)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", jahr: 2030, fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler).toContain("Jahr 2030 ist für Tabelle kr001302 nicht verfügbar");
      expect(r.fehler).toContain("2023, 2024, 2025");
    }
  });

  it("Fehler: monat im Zeitmodus jahr (kr001302)", async () => {
    // obligation: rule-failure.FetchLive.5 (zeitwahl_accepts)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      jahr: 2023,
      monat: 5,
      fetch: fixtureTransport({}),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain('nur nach Jahr (Zeitmodus "jahr")');
  });

  it("Fehler: monat ohne jahr", async () => {
    // obligation: rule-failure.FetchLive.5 (zeitwahl_accepts)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "KM000322", monat: 6, fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("monat/vierteljahr erfordern zusätzlich die Angabe von jahr");
  });

  it("Fehler: Register ohne Zeitwahl-Daten, aber jahr angefragt (nt000420-artig)", async () => {
    // obligation: rule-failure.FetchLive.5 (zeitwahl_accepts)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const ohneDaten = entries.map((e) =>
      e.tabelle_id === "kr000618" ? { ...e, zeitwahl: undefined } : e,
    );
    const r = await tabelleAbrufen({ entries: ohneDaten, cache, tabelle_id: "kr000618", jahr: 2023, fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("keine Zeitwahl-Daten im Register");
  });

  it("mr000701 jahr=2023: Zeitreihe MIT Jahressummenzeile (Insgesamt 2023) konfektioniert", async () => {
    // obligation: rule-success.FetchLive
    // obligation: contract-invariant.TablePageParser.SumRowsPreserved
    // obligation: surface-guarantee.ServedTable.HonestTypes
    const MR_URL = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=mr000701&zeit=2023%7C%7Cmm";
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "mr000701",
      jahr: 2023,
      fetch: fixtureTransport({ [MR_URL]: "mr000701_sachlich_2023_mm.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    // Abgeschlossenes Jahr: 12 Monatszeilen + „Insgesamt 2023"-Summenzeile.
    // Die Summenzeile darf die Klassifikation nicht kippen und wird als
    // eigene Zeile mit Label 1:1 uebernommen (SumRowsPreserved).
    expect(r.daten.typ).toBe("zeitreihe");
    expect(r.daten.status).toBe("ok");
    expect(r.daten.zeilen).toHaveLength(13);
    expect(r.daten.zeilen![0].dimensionen["zeitraum"]).toBe("Jan 2023");
    expect(r.daten.zeilen![0].werte["Gemeldete Baugenehmigungen insgesamt Anzahl"]).toBe(275);
    const summe = r.daten.zeilen!.at(-1)!;
    expect(summe.dimensionen["zeitraum"]).toBe("Insgesamt 2023");
    expect(summe.werte["Gemeldete Baugenehmigungen insgesamt Anzahl"]).toBe(3267);
    expect(r.daten.quelle).toBe(MR_URL);
  });

  it("explizite Zeit auf nicht konfektionierbarer Matrixseite (nt000420, jahr=2018): ehrlicher Extrakt statt Fehler", async () => {
    // obligation: rule-success.FetchLive
    // obligation: surface-guarantee.ServedTable.HonestTypes
    // obligation: contract-invariant.TablePageParser.ExtractVerbatim
    const NT_ZEIT_URL = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=nt000420&zeit=2018%7C%7Cz2";
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "nt000420",
      jahr: 2018,
      fetch: fixtureTransport({ [NT_ZEIT_URL]: "nt000420_matrix.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    // Seite hat Datenzeilen, aber eine Matrixstruktur -> nicht konfektionierbar
    // -> ehrlicher Extrakt, KEIN Fehler und KEIN stiller Rueckfall.
    expect(r.daten.typ).toBe("matrix");
    expect(r.daten.status).toBe("nicht_unterstuetzt");
    expect(r.daten.zeilen).toBeUndefined();
    expect(r.daten.extrakt).toContain("30 148");
    expect(r.daten.quelle).toBe(NT_ZEIT_URL);
  });

  it("Fehler: explizit gewählte Zeit, Seite bleibt ohne Daten — kein stiller Rückfall auf Default", async () => {
    // obligation: rule-failure.FetchLive.7 (page_is_period_empty)
    // obligation: surface-guarantee.ServedTable.NoSilentPeriodFallback
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "gg000501",
      jahr: 1999,
      fetch: fixtureTransport({ [GG_SACHLICH_1999]: "gg000501_sachlich_1999_99_leer.html" }),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler).toContain("wird von Tabelle gg000501 nicht geliefert");
      expect(r.fehler).toContain("blieb ohne Daten");
      expect(r.fehler).toContain('Code "99"');
    }
  });

  it("Regionalansicht mit jahr=2023 (KM000322, AnzeigeJahr): 12 Monatszeilen des Jahres", async () => {
    // obligation: rule-success.FetchLive
    // obligation: surface-provides.ServedTable (region + jahr)
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "KM000322",
      region: "67",
      jahr: 2023,
      fetch: fixtureTransport({ [KM_REGIONAL_2023]: "km000322_regional_2023.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.typ).toBe("zeitreihe");
    expect(r.daten.status).toBe("ok");
    expect(r.daten.quelle).toBe(KM_REGIONAL_2023);
    expect(r.daten.zeilen).toHaveLength(12);
    expect(r.daten.zeilen![0].dimensionen["zeitraum"]).toBe("Jan 2023");
    expect(r.daten.zeilen!.at(-1)!.dimensionen["zeitraum"]).toBe("Dez 2023");
    // UnitsPreserved ueber die Flaeche: Anzahl und Quote unterscheidbar
    expect(r.daten.zeilen![0].werte["insgesamt Personen"]).toBe(3999);
    expect(r.daten.zeilen![0].werte["M\u00e4nner Personen"]).toBe(2207);
    expect(r.daten.zeilen![0].werte["M\u00e4nner %"]).toBe(5.7);
    expect(r.daten.zeitraum).toBeUndefined(); // Regionalansicht: kein selected_period
  });

  it("Fehler: Regionalansicht mit jahr ausserhalb portrait_jahre (KM000322, 2030)", async () => {
    // obligation: rule-failure.FetchLive.9 (region + zeit erfordert regional_year_choice und Jahr in regional_years)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "KM000322", region: "67", jahr: 2030, fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler).toContain("Jahr 2030 ist f\u00fcr die Regionalansicht von Tabelle KM000322 nicht verf\u00fcgbar");
      expect(r.fehler).toContain("2023");
    }
  });

  it("Fehler: Regionalansicht ohne Jahreswahl (kr001302)", async () => {
    // obligation: rule-failure.FetchLive.9
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", region: "67", jahr: 2023, fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("keine Jahreswahl");
  });

  it("Fehler: monat in der Regionalansicht", async () => {
    // obligation: rule-failure.FetchLive.9
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "KM000322", region: "67", jahr: 2023, monat: 6, fetch: fixtureTransport({}) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("nur nach Jahr");
  });

  it("nur_regionen (sachlich): Antwort auf Gotha begrenzt (HonestRegionFilter)", async () => {
    // obligation: surface-guarantee.ServedTable.HonestRegionFilter
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      nurRegionen: ["67"],
      fetch: fixtureTransport({ [KR_SACHLICH]: "kr001302_sachlich_default.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.zeilen).toHaveLength(1);
    expect(r.daten.zeilen![0].dimensionen["region"]).toBe("Gotha");
    expect(r.daten.zeilen![0].werte["Absolventen/Abg\u00e4nger aus allgemeinbildenden Schulen insgesamt"]).toBe(1287);
  });

  it("Fehler: nur_regionen zusammen mit region", async () => {
    // obligation: surface-guarantee.ServedTable.HonestRegionFilter
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      region: "67",
      nurRegionen: ["67"],
      fetch: fixtureTransport({}),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("nur in der sachlichen Ansicht");
  });

  it("Fehler: nur_regionen mit unbekannter Region", async () => {
    // obligation: surface-guarantee.ServedTable.HonestRegionFilter
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      nurRegionen: ["99"],
      fetch: fixtureTransport({}),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("Unbekannte Region");
  });

  it("Fehler: nur_regionen ohne Regionen-Dimension (zr000102, zeitreihe)", async () => {
    // obligation: surface-guarantee.ServedTable.HonestRegionFilter
    const ZR2_URL = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=zr000102";
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "zr000102",
      nurRegionen: ["90"],
      fetch: fixtureTransport({ [ZR2_URL]: "zr000101_thueringen.html" }),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("keine Regionen-Dimension");
  });

  it("Fehler: HTTP-Fehler (nach Wiederholung)", async () => {
    // obligation: rule-failure.FetchLive.6 (page != null)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const fetch = vi.fn(async (): Promise<FetchResult> => ({ ok: false, reason: "HTTP 500", httpStatus: 500 }));
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "zr000101", fetch });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("Abruf der Seite fehlgeschlagen");
  });

  it("Fehler: echter Strukturbruch liefert status fehler (keine Tabelle auffindbar)", async () => {
    // obligation: rule-failure.FetchLive.8 (parsed != null)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const fetch = async (): Promise<FetchResult> => ({
      ok: true,
      page: { url: ZR_URL, content: "<html><body><p>Wartungsarbeiten</p></body></html>" },
    });
    const r = await tabelleAbrufen({ entries, cache, tabelle_id: "zr000101", fetch });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fehler).toContain("Seitenstruktur");
      expect(r.fehler).toContain("Register prüfen");
      expect(r.fehler).toContain('"status":"fehler"'); // JSON-Body mit typ/status
      expect(r.fehler).toContain('"typ":"unbekannt"');
    }
  });
});

describe("PeriodChoiceHint (@guarantee): Default-Zeitraum nennt seine Wahl-Alternativen", () => {
  let cache: TableCache;
  beforeEach(() => {
    cache = new TableCache();
  });

  it("sachliche Ansicht ohne jahr: Hinweis mit Parametern und Jahresspanne (Live-Pfad)", async () => {
    // obligation: surface-guarantee.ServedTable.PeriodChoiceHint
    // obligation: rule-success.FetchLive
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      fetch: fixtureTransport({ [KR_SACHLICH]: "kr001302_sachlich_default.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    const hint = r.daten.hinweise.find((h) => h.includes("Standard-Zeitraum"));
    expect(hint).toBeDefined();
    expect(hint).toContain("jahr");
    expect(hint).toContain("2023–2025 (3 Jahre)");
  });

  it("sachliche Ansicht mit explizitem jahr: kein Wahl-Hinweis (Agent hat schon gewählt)", async () => {
    // obligation: surface-guarantee.ServedTable.PeriodChoiceHint
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "kr001302",
      jahr: 2023,
      fetch: fixtureTransport({ [KR_SACHLICH_2023]: "kr001302_sachlich_2023_se.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.hinweise.some((h) => h.includes("Standard-Zeitraum"))).toBe(false);
  });

  it("Regionalansicht ohne jahr (Jahreswahl-Tabelle): Hinweis nennt rollierendes Fenster und Jahre", () => {
    // obligation: surface-guarantee.ServedTable.PeriodChoiceHint
    const km = entries.find((e) => e.tabelle_id === "KM000322")!;
    const hint = periodChoiceHint(km, { regional: true, zeit: null });
    expect(hint).not.toBeNull();
    expect(hint).toContain("rollierende");
    expect(hint).toContain("region und jahr");
    expect(hint).toContain("2022–2026 (5 Jahre)");
  });

  it("kein Hinweis ohne Wahlmöglichkeiten: Regionalansicht ohne Jahreswahl, Zeitmodus keine, explizite Zeit", () => {
    // obligation: surface-guarantee.ServedTable.PeriodChoiceHint
    const kr = entries.find((e) => e.tabelle_id === "kr001302")!; // hat_portrait, aber regional_jahrwahl: false
    expect(periodChoiceHint(kr, { regional: true, zeit: null })).toBeNull();
    const zr = entries.find((e) => e.tabelle_id === "zr000101")!; // Zeitmodus keine
    expect(periodChoiceHint(zr, { regional: false, zeit: null })).toBeNull();
    expect(periodChoiceHint(kr, { regional: false, zeit: "2023||se" })).toBeNull();
  });

  it("Cache-Pfad: Hinweis auch beim zweiten Abruf aus dem Cache (kein zweiter Live-Abruf)", async () => {
    // obligation: surface-guarantee.ServedTable.PeriodChoiceHint
    // obligation: rule-success.ServeFromCache
    const calls = { count: 0 };
    const transport = fixtureTransport({ [KR_SACHLICH]: "kr001302_sachlich_default.html" }, calls);
    const first = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", fetch: transport });
    if (!first.ok) throw new Error(first.fehler);
    expect(first.daten.hinweise.some((h) => h.includes("Standard-Zeitraum"))).toBe(true);
    const second = await tabelleAbrufen({ entries, cache, tabelle_id: "kr001302", fetch: transport });
    if (!second.ok) throw new Error(second.fehler);
    expect(second.daten.hinweise.some((h) => h.includes("Standard-Zeitraum"))).toBe(true);
    expect(calls.count).toBe(1);
  });
});

describe("Such-Hinweis: Zeitgranularitäts-Konventionen (SearchRegister-Guidance)", () => {
  it("Treffer-Hinweis nennt Präfix-Legende (mr/km, vr/kv, zr/kr) und zeitmodus", () => {
    // obligation: rule-success.SearchRegister
    const r = tabellenSuchen(entries, "Schule");
    expect(r.treffer.length).toBeGreaterThan(0);
    expect(r.hinweis).toContain("mr/km");
    expect(r.hinweis).toContain("vr/kv");
    expect(r.hinweis).toContain("zr/kr");
    expect(r.hinweis).toContain("zeitmodus");
  });
});

describe("Delta 4b: PTZ-Endpunkt (Portrait-Zeitreihe.asp) im Abruf", () => {
  const PTZ_URL = "https://statistik.thueringen.de/datenbank/Portrait-Zeitreihe.asp?tabelle=zr001301";
  let cache: TableCache;
  beforeEach(() => {
    cache = new TableCache();
  });

  it("tabelle_abrufen bedient einen PTZ-gewählten Eintrag: zeitreihe/ok, 30 Jahre 1994–2023", async () => {
    // obligation: rule-success.FetchLive
    // obligation: surface-guarantee.ServedTable.HonestTypes
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "zr001301",
      fetch: fixtureTransport({ [PTZ_URL]: "zr001301_ptz.html" }),
    });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.daten.typ).toBe("zeitreihe");
    expect(r.daten.status).toBe("ok");
    expect(r.daten.quelle).toBe(PTZ_URL);
    expect(r.daten.zeilen).toHaveLength(30);
    expect(r.daten.zeilen![0].dimensionen["zeitraum"]).toBe("1994");
    expect(r.daten.zeilen!.at(-1)!.dimensionen["zeitraum"]).toBe("2023");
  });

  it("PTZ-Eintrag (modus keine): jahr-Wahl wird ehrlich abgelehnt, kein stiller Abruf", async () => {
    // obligation: rule-failure.FetchLive.5 (zeitwahl_accepts, modus keine)
    // obligation: surface-guarantee.ServedTable.SpeakingErrors
    const calls: { count: number } = { count: 0 };
    const r = await tabelleAbrufen({
      entries,
      cache,
      tabelle_id: "zr001301",
      jahr: 2023,
      fetch: fixtureTransport({ [PTZ_URL]: "zr001301_ptz.html" }, calls),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler).toContain("bietet keine Zeitwahl");
    expect(calls.count).toBe(0); // Validierung schlägt vor dem Abruf fehl
  });
});
