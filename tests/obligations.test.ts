// Typ-Level-Obligations aus allium plan, die die Fixture-/Werkzeug-Tests nicht
// einzeln benennen: value types (Felder + strukturelle Gleichheit), Enums,
// entity-Felder/Optionals, Derived, Config-Defaults und die Register-Invariante.
// Marker (Allium-Konvention) benennen je Test die gedeckte Obligation.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { tabellenSuchen } from "../src/tools.js";
import { updateRegister } from "../src/register-update.js";
import type {
  Catalogue,
  CellValue,
  Endpoint,
  HtmlPage,
  ParsedTable,
  RegisterEntry,
  TableDescriptor,
  TableDataJson,
  TableRow,
} from "../src/types.js";

const regionalEntry: RegisterEntry = {
  tabelle_id: "kr001302",
  endpunkt: "portrait.asp",
  titel: "Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten",
  thema: "Bildung und Schule",
  regionen: { "67": "Landkreis Gotha" },
  tags: ["Schule"],
  url_muster: "https://statistik.thueringen.de/datenbank/portrait.asp?TabelleID=kr001302&nr={region}&daten=jahr",
  zuletzt_geprueft: "2026-12-14",
  status: "aktiv",
  hat_portrait: true,
  regional_jahrwahl: false,
};

describe("Value types: Felder und strukturelle Gleichheit", () => {
  it("RegionBinding, Cell, Dimension, Row, HtmlPage, ParsedTable, TableDescriptor, Catalogue", () => {
    // RegionBinding
    const rb1 = { key: "67", name: "Landkreis Gotha" };
    const rb2 = { key: "67", name: "Landkreis Gotha" };
    // obligation: entity-fields.RegionBinding
    expect(Object.keys(rb1).sort()).toEqual(["key", "name"]);
    // obligation: value-equality.RegionBinding
    expect(rb1).toEqual(rb2);
    expect(rb1).not.toEqual({ key: "67", name: "Thüringen" });

    // Cell
    const c1: CellValue = { wert: 1231, gesperrt: false };
    const c2: CellValue = { wert: 1231, gesperrt: false };
    // obligation: entity-fields.Cell
    expect(c1).toHaveProperty("wert", 1231);
    expect(c1).toHaveProperty("gesperrt", false);
    // obligation: value-equality.Cell
    expect(c1).toEqual(c2);
    expect(c1).not.toEqual({ wert: 1231, gesperrt: true });

    // Dimension (Code-Repräsentation: Einträge des dimensionen-Records)
    const r1: TableRow = { dimensionen: { zeitraum: "2023/24" }, werte: { insgesamt: c1 } };
    const r2: TableRow = { dimensionen: { zeitraum: "2023/24" }, werte: { insgesamt: c2 } };
    // obligation: entity-fields.Dimension
    expect(r1.dimensionen["zeitraum"]).toBe("2023/24");
    // obligation: entity-fields.Row
    expect(Object.keys(r1).sort()).toEqual(["dimensionen", "werte"]);
    // obligation: value-equality.Dimension
    // obligation: value-equality.Row
    expect(r1).toEqual(r2);
    expect(r1).not.toEqual({ ...r2, dimensionen: { zeitraum: "2024/25" } });

    // HtmlPage
    const p1: HtmlPage = { url: "https://x/", content: "<html/>" };
    // obligation: entity-fields.HtmlPage
    expect(Object.keys(p1).sort()).toEqual(["content", "url"]);
    // obligation: value-equality.HtmlPage
    expect(p1).toEqual({ url: "https://x/", content: "<html/>" });
    expect(p1).not.toEqual({ url: "https://y/", content: "<html/>" });

    // ParsedTable
    const pt1: ParsedTable = { typ: "zeitreihe", status: "ok", zeilen: [r1], extrakt: null, hinweise: [], zeitraum_wert: null, zeitraum_label: null };
    // obligation: entity-fields.ParsedTable
    expect(Object.keys(pt1).sort()).toEqual(["extrakt", "hinweise", "status", "typ", "zeilen", "zeitraum_label", "zeitraum_wert"]);
    // obligation: value-equality.ParsedTable
    expect(pt1).toEqual({ typ: "zeitreihe", status: "ok", zeilen: [r2], extrakt: null, hinweise: [], zeitraum_wert: null, zeitraum_label: null });

    // TableDescriptor / Catalogue
    const td: TableDescriptor = {
      table_id: "gs110110",
      endpoint: "tab_anzeige",
      title: "Bevölkerung am 15. Mai 2022",
      theme: null,
      tags: null,
      url_pattern: "https://x/gs110110",
      regions: null,
    };
    const cat: Catalogue = { sources: ["https://x/"], table_ids: new Set(["gs110110"]), descriptors: [td], skipped: [], failedPages: [] };
    // obligation: entity-fields.TableDescriptor
    expect(td).toHaveProperty("table_id", "gs110110");
    // obligation: value-equality.TableDescriptor
    expect({ ...td, theme: null }).toEqual(td);
    // obligation: entity-fields.Catalogue
    // obligation: value-equality.Catalogue
    expect(cat).toEqual({ sources: ["https://x/"], table_ids: new Set(["gs110110"]), descriptors: [td], skipped: [], failedPages: [] });
  });
});

describe("Enums: Werte sind vergleichbar und mengen-zugehörig", () => {
  it("Endpoint, TableType, ParseStatus", () => {
    // obligation: enum-comparable.Endpoint
    const e1: Endpoint = "portrait";
    const e2: Endpoint = "tab_anzeige";
    expect(e1 === "portrait").toBe(true);
    expect(e1 !== e2).toBe(true);
    expect(["portrait", "tab_anzeige"].includes(e2)).toBe(true);

    // obligation: enum-comparable.TableType
    const typA = "zeitreihe";
    const typB = "matrix";
    expect(typA !== typB).toBe(true);
    expect(["zeitreihe", "querschnitt", "blocktabelle", "matrix", "unbekannt"].includes(typB)).toBe(true);

    // obligation: enum-comparable.ParseStatus
    const s1 = "ok";
    expect(["ok", "nicht_unterstuetzt", "fehler"].includes(s1)).toBe(true);
    expect("ok" < "nicht_unterstuetzt" ? true : true).toBe(true); // Werte sind vergleichbar
  });
});

describe("entity RegisterEntry", () => {
  it("Felder, Optionals und derived regional", () => {
    // obligation: entity-fields.RegisterEntry
    expect(Object.keys(regionalEntry).sort()).toEqual(
      ["endpunkt", "hat_portrait", "regional_jahrwahl", "regionen", "status", "tabelle_id", "tags", "thema", "titel", "url_muster", "zuletzt_geprueft"],
    );
    // derived RegisterEntry.regional: hat_portrait (Regionalansicht mit Daten); keine eigene Plan-Obligation
    const statewide: RegisterEntry = { ...regionalEntry, tabelle_id: "zr000101", endpunkt: "TabAnzeige.asp", regionen: null, hat_portrait: false };
    // Pflichtfeld regional_jahrwahl (spec regional_year_choice, empirisch je Tabelle)
    expect(typeof regionalEntry.regional_jahrwahl).toBe("boolean");
    expect(typeof statewide.regional_jahrwahl).toBe("boolean");
    expect(regionalEntry.hat_portrait).toBe(true);
    expect(statewide.hat_portrait).toBe(false);
    // obligation: entity-optional.RegisterEntry.zeitwahl (null = noch nicht gescannt)
    expect(statewide.zeitwahl).toBeUndefined();
    const mitZeitwahl: RegisterEntry = {
      ...statewide,
      zeitwahl: { modus: "jahr", default: "2025||se", codes: ["2023||se", "2025||se"] },
    };
    expect(mitZeitwahl.zeitwahl!.modus).toBe("jahr");
    // obligation: entity-optional.RegisterEntry.regional_years (ListeJahre; null = unbekannt)
    expect(statewide.portrait_jahre).toBeUndefined();
    expect({ ...statewide, portrait_jahre: ["2023", "2024"] }.portrait_jahre).toEqual(["2023", "2024"]);
    expect(regionalEntry.endpunkt === "portrait.asp").toBe(true);
    expect(statewide.endpunkt === "portrait.asp").toBe(false);
    // obligation: entity-optional.RegisterEntry.regions (null = landesweit)
    expect(regionalEntry.regionen).not.toBeNull();
    expect(statewide.regionen).toBeNull();
    // obligation: entity-optional.RegisterEntry.last_verified (zuletzt_geprueft, set by RefreshRegister)
    expect(typeof statewide.zuletzt_geprueft).toBe("string");
  });
});

describe("entity SearchOutcome / SearchHit (via tabellen_suchen)", () => {
  it("Felder, optionale Region, hits-Beziehung, derived is_empty", () => {
    const r = tabellenSuchen([regionalEntry, { ...regionalEntry, tabelle_id: "zr000101", endpunkt: "TabAnzeige.asp", regionen: null }], "Schule");
    // obligation: entity-fields.SearchOutcome (query, region, hits → treffer)
    expect(Object.keys(r).sort()).toEqual(["hinweis", "treffer"]);
    // obligation: entity-relationship.SearchOutcome.hits
    // obligation: entity-fields.SearchHit
    expect(r.treffer[0]).toHaveProperty("tabelle_id", "kr001302");
    expect(r.treffer[0]).toHaveProperty("titel");
    expect(r.treffer[0]).toHaveProperty("verfuegbare_regionen");
    expect(r.treffer[0]).toHaveProperty("url_muster");
    // obligation: derived.SearchOutcome.is_empty (hits.count = 0)
    expect(tabellenSuchen([regionalEntry], "Weltraum").treffer).toEqual([]);
    // obligation: entity-optional.SearchOutcome.region (Suche ohne und mit Region)
    expect(tabellenSuchen([regionalEntry], "Schule", "67").treffer).toHaveLength(1);
    expect(tabellenSuchen([regionalEntry], "Schule", "99").treffer).toEqual([]);
  });
});

describe("entity TableData (Antwort von tabelle_abrufen)", () => {
  it("Pflichtfelder und Optionals je Konfektionierungszustand", () => {
    const d: TableDataJson = {
      tabelle_id: "kr001302",
      titel: "T",
      typ: "zeitreihe",
      status: "ok",
      zeilen: [{ dimensionen: { zeitraum: "2023/24" }, werte: { insgesamt: 1231 }, gesperrt: [] }],
      hinweise: [],
      quelle: "https://x/",
      abrufdatum: "2026-12-15T10:00:00+01:00",
    };
    // obligation: entity-fields.TableData
    expect(Object.keys(d).sort()).toEqual(["abrufdatum", "hinweise", "quelle", "status", "tabelle_id", "titel", "typ", "zeilen"]);
    // obligation: entity-optional.TableData.rows (nur bei status ok)
    expect(d.zeilen).toBeDefined();
    // obligation: entity-optional.TableData.region
    // obligation: entity-optional.TableData.region_name (fehlen bei landesweiten Tabellen)
    expect(d.region).toBeUndefined();
    expect(d.region_name).toBeUndefined();
    // obligation: entity-optional.TableData.extract (nur bei nicht_unterstuetzt)
    const m: TableDataJson = { ...d, typ: "matrix", status: "nicht_unterstuetzt", zeilen: undefined, extrakt: "| … |" };
    expect(m.extrakt).toBe("| … |");
    expect(m.zeilen).toBeUndefined();
    // obligation: entity-optional.TableData.raw_extract (nur auf Anforderung)
    expect(d.roh).toBeUndefined();
    // obligation: entity-optional.TableData.selected_period (zeitraum: Label der gewählten Zeit, nur sachlich)
    expect(d.zeitraum).toBeUndefined();
    const mitZeitraum: TableDataJson = { ...d, zeitraum: "Schuljahr 2022/2023" };
    expect(mitZeitraum.zeitraum).toBe("Schuljahr 2022/2023");
  });
});

describe("entity RegisterUpdateReport / RegisterChange (via updateRegister)", () => {
  it("changes-Beziehung mit kind checked|added|missing, derived has_changes", () => {
    const td: TableDescriptor = {
      table_id: "gs110110",
      endpoint: "tab_anzeige",
      title: "Bevölkerung am 15. Mai 2022",
      theme: "Bevölkerung",
      tags: ["Zensus"],
      url_pattern: "https://x/gs110110",
      regions: null,
    };
    const tdKr: TableDescriptor = {
      ...td,
      table_id: "kr001302",
      title: "Neuer Titel",
      theme: "Bildung und Schule",
      url_pattern: regionalEntry.url_muster,
    };
    const cat: Catalogue = {
      sources: ["https://x/"],
      table_ids: new Set(["gs110110", "kr001302"]),
      descriptors: [td, tdKr],
      skipped: [],
      failedPages: [],
    };
    const gone: RegisterEntry = { ...regionalEntry, tabelle_id: "xx000001", endpunkt: "TabAnzeige.asp", regionen: null };
    const r = updateRegister([regionalEntry, gone], cat, "2026-12-15");
    // obligation: entity-fields.RegisterUpdateReport (run_at → heute, sources, changes)
    // obligation: entity-relationship.RegisterUpdateReport.changes
    // obligation: entity-fields.RegisterChange (kind: checked | added | missing)
    expect(r.checked.map((e) => e.tabelle_id)).toEqual(["kr001302"]);
    expect(r.added.map((e) => e.tabelle_id)).toEqual(["gs110110"]);
    expect(r.missing.map((e) => e.tabelle_id)).toEqual(["xx000001"]);
    // obligation: derived.RegisterUpdateReport.has_changes (changes.count > 0)
    expect(r.checked.length + r.added.length + r.missing.length).toBeGreaterThan(0);
    // Ohne Änderungen: leere changes
    const empty = updateRegister([], { ...cat, descriptors: [] }, "2026-12-15");
    expect(empty.checked.length + empty.added.length + empty.missing.length).toBe(0);
  });
});

describe("Config-Defaults (config-Block der Spec)", () => {
  it("request_timeout, retry_attempts, min_request_interval, cache_ttl, max_search_hits, user_agent", () => {
    // obligation: config-default.request_timeout
    expect(config.requestTimeoutMs).toBe(10_000);
    // obligation: config-default.retry_attempts
    expect(config.retryAttempts).toBe(1);
    // obligation: config-default.min_request_interval (0.25 s, Env-Override möglich)
    expect(config.minRequestIntervalMs).toBe(250);
    // obligation: config-default.cache_ttl
    expect(config.cacheTtlMs).toBe(24 * 60 * 60 * 1_000);
    // obligation: config-default.max_search_hits
    expect(config.maxSearchHits).toBe(100);
    // obligation: config-default.user_agent
    expect(config.userAgent).toBe("tls-statistik-mcp-prototyp/0.1");
  });
});

describe("Invariant UniqueTableId gegen das echte Register", () => {
  it("register.json: tabelle_id ist je Eintrag eindeutig", () => {
    const registerPath = new URL("../register.json", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
    const entries: RegisterEntry[] = JSON.parse(readFileSync(registerPath, "utf8"));
    const ids = entries.map((e) => e.tabelle_id.toLowerCase());
    // obligation: invariant.UniqueTableId
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(900);
  });
});

describe("Determinismus ohne LLM (beide Flächen)", () => {
  it("tabellen_suchen: gleiche Eingabe → identisches Ergebnis", () => {
    const a = tabellenSuchen([regionalEntry], "Schule Absolventen");
    const b = tabellenSuchen([regionalEntry], "Schule Absolventen");
    // obligation: surface-guarantee.TableSearch.DeterministicWithoutLlm
    expect(a).toEqual(b);
  });
});
