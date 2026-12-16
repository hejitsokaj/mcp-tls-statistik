// Offline-Tests des Register-Updates — Regel RefreshRegister gegen gespeicherte
// Katalogseiten (Fixtures). Ein Live-Lauf erfolgt manuell via npm run register:update.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { commitMessageFor, scanCatalogues, updateRegister } from "../src/register-update.js";
import type { RegisterEntry } from "../src/types.js";
import type { FetchResult } from "../src/http.js";

const BASE = "https://statistik.thueringen.de/datenbank/";
const START = BASE + "default2.asp";
const RECENT = BASE + "NeuInDatenbank.asp";
const LEAF_01110 = BASE + "tabauswahl.asp?auswahl=01110&BEvas5=start";

function fixtureTransport(map: Record<string, string>) {
  return async (url: string): Promise<FetchResult> => {
    const file = map[url];
    if (!file) return { ok: false, reason: "HTTP 404 (kein Fixture)", httpStatus: 404 };
    const buf = readFileSync(new URL(`./fixtures/catalogue/${file}`, import.meta.url));
    return { ok: true, page: { url, content: new TextDecoder("windows-1252").decode(buf) } };
  };
}

const transport = fixtureTransport({
  [START]: "sachliche-suche.html",
  [RECENT]: "neu-in-datenbank.html",
  [LEAF_01110]: "tabauswahl-01110.html",
});

describe("scanCatalogues", () => {
  it("findet Tabellen auf Blatt- und Neuigkeiten-Seiten", async () => {
    // obligation: value-equality.TableDescriptor
    // obligation: entity-fields.TableDescriptor
    // obligation: value-equality.Catalogue
    // obligation: entity-fields.Catalogue
    const c = await scanCatalogues(transport);
    expect(c).not.toBeNull();
    const gs = c!.descriptors.find((d) => d.table_id === "gs110110");
    expect(gs).toBeDefined();
    expect(gs!.title).toBe("Bevölkerung am 15. Mai 2022");
    expect(gs!.endpoint).toBe("tab_anzeige");
    expect(gs!.url_pattern).toBe(BASE + "TabAnzeige.asp?tabelle=gs110110");
    expect(gs!.theme).toBe("Bevölkerung und Demografie (Ergebnisse Zensus 2022)");
    // Aus „Kürzlich bereitgestellte Daten“: kein Themenkontext, gleiche Klasse.
    const kr = c!.descriptors.find((d) => d.table_id === "KR000606");
    expect(kr).toBeDefined();
    expect(kr!.theme).toBeNull();
    // PTZ-verlinkte Tabellen (Portrait-Zeitreihe.asp) werden als Deskriptoren
    // aufgenommen (Delta 4b): url_pattern = TabAnzeige-Default (trägt das
    // Zeitwahl-Formular), die verlinkte PTZ-URL als Alternative für die
    // Endpunkt-Probe der Anreicherung.
    const zr = c!.descriptors.find((d) => d.table_id.toLowerCase() === "zr001402");
    expect(zr).toBeDefined();
    expect(zr!.endpoint).toBe("tab_anzeige");
    expect(zr!.title).toBe("Kostennachweis der Krankenhäuser");
    expect(zr!.url_pattern).toBe(BASE + "TabAnzeige.asp?tabelle=ZR001402");
    expect(zr!.alternative_url_pattern).toBe(BASE + "Portrait-Zeitreihe.asp?tabelle=ZR001402");
    expect(c!.table_ids.has("zr001402")).toBe(true);
    expect(c!.sources).toContain(START);
    expect(c!.sources).toContain(LEAF_01110);
  });

  it("nimmt PTZ-verlinkte Tabellen als neue Einträge auf (url_muster_alternativ hinterlegt)", async () => {
    // obligation: rule-success.RefreshRegister
    // obligation: entity-optional.RegisterEntry.alternative_url_pattern
    const c = (await scanCatalogues(transport))!;
    const r = updateRegister(registerEntries, c, "2026-12-14");
    const added = r.added.find((e) => e.tabelle_id.toLowerCase() === "zr001402");
    expect(added).toBeDefined();
    expect(added!.endpunkt).toBe("TabAnzeige.asp"); // Default-Endpunkt bis zur Probe
    expect(added!.url_muster).toBe(BASE + "TabAnzeige.asp?tabelle=ZR001402");
    expect(added!.url_muster_alternativ).toBe(BASE + "Portrait-Zeitreihe.asp?tabelle=ZR001402");
    expect(added!.zeitwahl).toBeUndefined(); // bis zur Anreicherung
  });

  it("gescheiterter Scan liefert null (Register bleibt unangetastet)", async () => {
    // obligation: rule-failure.RefreshRegister.1
    // obligation: surface-guarantee.RegisterMaintenance.SpeakingFailure
    const failing = fixtureTransport({});
    const c = await scanCatalogues(failing);
    expect(c).toBeNull();
  });
});

const registerEntries: RegisterEntry[] = [
  {
    tabelle_id: "kr001302",
    endpunkt: "portrait.asp",
    titel: "Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten",
    thema: "Bildung und Schule",
    regionen: { "67": "Landkreis Gotha", "90": "Thüringen" },
    tags: ["Schule", "Abschluss", "Bildung", "Absolventen"],
    url_muster: BASE + "portrait.asp?TabelleID=kr001302&nr={region}&daten=jahr",
    zuletzt_geprueft: "2026-12-13",
    status: "aktiv",
  },
  {
    tabelle_id: "KR000606",
    endpunkt: "TabAnzeige.asp",
    titel: "Alter Titel (handgepflegt)",
    thema: "Alter Thema",
    regionen: null,
    tags: ["Alttag"],
    url_muster: BASE + "TabAnzeige.asp?tabelle=KR000606",
    zuletzt_geprueft: "2026-12-13",
    status: "aktiv",
  },
];

describe("updateRegister (Regel RefreshRegister)", () => {
  it("prüft bestehende Einträge: Titel/Thema/Tags/zuletzt_geprueft aktualisieren, Endpunkt/URL/Regionen bleiben", async () => {
    // obligation: rule-success.RefreshRegister
    // obligation: entity-optional.RegisterEntry.last_verified
    // obligation: surface-actor.RegisterMaintenance
    // obligation: surface-exposure.RegisterMaintenance
    const c = (await scanCatalogues(transport))!;
    const r = updateRegister(registerEntries, c, "2026-12-14");
    const kr = r.entries.find((e) => e.tabelle_id === "KR000606")!;
    expect(kr.titel).toBe(c.descriptors.find((d) => d.table_id === "KR000606")!.title);
    expect(kr.thema).toBe("Alter Thema"); // Scan kennt keinen Themenkontext → bleibt
    expect(kr.tags).toEqual([]); // Scan liefert leere Tags → übernommen
    expect(kr.url_muster).toBe(BASE + "TabAnzeige.asp?tabelle=KR000606"); // handgepflegt bleibt
    expect(kr.endpunkt).toBe("TabAnzeige.asp");
    expect(kr.zuletzt_geprueft).toBe("2026-12-14");
    expect(r.checked.map((e) => e.tabelle_id)).toContain("KR000606");
  });

  it("ergänzt neue Einträge aus dem Katalog (endpunkt TabAnzeige, status aktiv)", async () => {
    // obligation: rule-success.RefreshRegister
    // obligation: surface-provides.RegisterMaintenance
    const c = (await scanCatalogues(transport))!;
    const r = updateRegister(registerEntries, c, "2026-12-14");
    const added = r.added.find((e) => e.tabelle_id === "gs110110");
    expect(added).toBeDefined();
    expect(added!.endpunkt).toBe("TabAnzeige.asp");
    expect(added!.status).toBe("aktiv");
    expect(added!.thema).toBe("Bevölkerung und Demografie (Ergebnisse Zensus 2022)");
    expect(added!.regionen).toBeNull();
    // Reihenfolge bestehender Einträge bleibt erhalten.
    expect(r.entries[0].tabelle_id).toBe("kr001302");
  });

  it("berichtet verschwundene Einträge, verändert sie aber nicht", async () => {
    // obligation: rule-success.RefreshRegister
    const c = (await scanCatalogues(transport))!;
    const r = updateRegister(registerEntries, c, "2026-12-14");
    expect(r.missing.map((e) => e.tabelle_id)).toContain("kr001302"); // nicht im Katalog-Fixture
    const missingEntry = r.entries.find((e) => e.tabelle_id === "kr001302")!;
    expect(missingEntry.zuletzt_geprueft).toBe("2026-12-13"); // unangetastet
    expect(missingEntry.titel).toBe("Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten");
  });
});

describe("Commit bei Änderungen (@guarantee ChangesAreCommitted)", () => {
  it("Commit-Message ist sprechend; unverändertes Register bleibt unangetastet", () => {
    // obligation: surface-guarantee.RegisterMaintenance.ChangesAreCommitted
    const msg = commitMessageFor(987, 3, 1, "2026-12-15");
    expect(msg).toContain("987 geprüft, 3 hinzugefügt, 1 verschwunden");
    expect(msg).toContain("Katalog-Scan 2026-12-15");
    expect(msg).toContain("Generated by Mistral Vibe.");
    // Unverändertes Register: CLI überspringt den Commit (before = after).
    const emptyCatalogue = { sources: [], table_ids: new Set<string>(), descriptors: [], failedPages: [] };
    const r = updateRegister([registerEntries[0]], emptyCatalogue, "2026-12-15");
    expect(JSON.stringify(r.entries, null, 2) + "\n").toBe(JSON.stringify([registerEntries[0]], null, 2) + "\n");
  });
});
