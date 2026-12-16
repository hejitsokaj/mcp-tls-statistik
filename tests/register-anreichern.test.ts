// Tests der Register-Anreicherung (Delta 2, Phase E1) —
// Zeitmodus-Ableitung aus Seiten-Codes (enum Zeitmodus, value Zeitwahl),
// Portrait-Scan-Marker, Merge in die Register-Einträge.
// Quelle der Wahrheit: Optionsliste/selected der Seite bzw. Datenzeilen der
// Portrait-Ansicht (siehe verifikation-zeitwahl-tabellenpraefixe.md,
// verifikation-portrait-ansichten.md).
import { readFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/http.js", () => ({ fetchPage: vi.fn() }));
import { fetchPage } from "../src/http.js";
import {
  KREIS_REGIONEN,
  anreichern,
  endpunktPunkte,
  extrahiereSeitentitel,
  istGenerischerTitel,
  probeJahreswahl,
  jahreAusListeJahre,
  ptzIstBesser,
  rangVon,
  scanPortrait,
  scanZeitwahl,
  waehleEndpunkt,
  zeitmodusAusCodes,
  zeitwahlAusScan,
  type PortraitScan,
  type ZeitwahlScan,
} from "../src/register-anreichern.js";
import type { RegisterEntry } from "../src/types.js";

function entry(id: string, extra: Partial<RegisterEntry> = {}): RegisterEntry {
  return {
    tabelle_id: id,
    endpunkt: "TabAnzeige.asp",
    titel: `Titel ${id}`,
    thema: "",
    regionen: null,
    tags: [],
    url_muster: `https://x/TabAnzeige.asp?tabelle=${id}`,
    zuletzt_geprueft: "2026-12-14",
    status: "aktiv",
    hat_portrait: false,
    regional_jahrwahl: false,
    ...extra,
  };
}

describe("zeitmodusAusCodes (enum Zeitmodus, je Tabelle aus den Seiten-Codes)", () => {
  it("Suffix-Familien → modus (99/00/se/sj/s1/mm/vv → jahr; 01–12/k0–kb → jahr_monat; v1–v9 → jahr_vierteljahr)", () => {
    // obligation: enum-comparable.Zeitmodus
    expect(zeitmodusAusCodes(["2023||99", "2024||99"], "2024||99")).toBe("jahr");
    expect(zeitmodusAusCodes(["2015||00"], null)).toBe("jahr");
    expect(zeitmodusAusCodes(["2023||se", "2024||se"], "2024||se")).toBe("jahr");
    expect(zeitmodusAusCodes(["2011||sj"], "2011||sj")).toBe("jahr");
    expect(zeitmodusAusCodes(["2021||s1"], null)).toBe("jahr"); // Stichtag 31.12.
    expect(zeitmodusAusCodes(["2025||mm", "2024||mm"], "2025||mm")).toBe("jahr"); // Raster jahr-only
    expect(zeitmodusAusCodes(["2025||vv"], null)).toBe("jahr");
    expect(zeitmodusAusCodes(["2022||06", "2022||07"], "2022||07")).toBe("jahr_monat");
    expect(zeitmodusAusCodes(["2022||k0", "2022||k5"], "2022||k5")).toBe("jahr_monat"); // kumulativ Jan–Monat
    expect(zeitmodusAusCodes(["2023||v1", "2023||v2"], "2023||v2")).toBe("jahr_vierteljahr");
    // Pseudo-Codes 0000||xx (keine echte Zeitwahl, z. B. Gesamtreihen):
    expect(zeitmodusAusCodes(["0000||01"], "0000||01")).toBe("keine");
    expect(zeitmodusAusCodes(["0000||se"], null)).toBe("keine");
  });
});

describe("zeitwahlAusScan (value Zeitwahl)", () => {
  it("modus/default/codes aus dem Scan; codes sortiert und 1:1", () => {
    // obligation: entity-fields.Zeitwahl
    const scan: ZeitwahlScan = { codes: ["2025||se", "2023||se", "2024||se"], selected: "2025||se" };
    const zw = zeitwahlAusScan(scan);
    expect(zw.modus).toBe("jahr");
    expect(zw.default).toBe("2025||se");
    expect(zw.codes).toEqual(["2023||se", "2024||se", "2025||se"]);
    // obligation: value-equality.Zeitwahl (Wertsemantik: gleiche Scan-Daten → gleiches value)
    expect(zeitwahlAusScan({ codes: ["2024||se", "2023||se", "2025||se"], selected: "2025||se" })).toEqual(zw);
    expect(zeitwahlAusScan({ codes: ["2023||se"], selected: null })).not.toEqual(zw);
  });
});

describe("jahreAusListeJahre (Portrait-Marker)", () => {
  it("Jahresliste, Pseudo-Wert 0000 und Müll → null", () => {
    expect(jahreAusListeJahre("2001, 2002 ,2003")).toEqual(["2001", "2002", "2003"]);
    expect(jahreAusListeJahre("0000")).toBeNull();
    expect(jahreAusListeJahre("")).toBeNull();
    expect(jahreAusListeJahre(null)).toBeNull();
    expect(jahreAusListeJahre("x, 2020, 9")).toEqual(["2020"]);
    expect(jahreAusListeJahre("nur-muell")).toBeNull();
  });
});

describe("scanZeitwahl / scanPortrait (HTML-Marker-Extraktion)", () => {
  it("scanZeitwahl: Options-Codes + selected aus einer echten TabAnzeige-Seite", () => {
    const html = new TextDecoder("windows-1252").decode(
      readFileSync(new URL("./fixtures/kr001302_sachlich_default.html", import.meta.url)),
    );
    const scan = scanZeitwahl(html);
    expect(scan.codes).toContain("2025||se");
    expect(scan.codes).toContain("2023||se");
    expect(scan.selected).toBe("2025||se");
    expect(zeitmodusAusCodes(scan.codes, scan.selected)).toBe("jahr");
  });

  it("scanPortrait: Datenzeilen vorhanden → hat_portrait; ListeJahre wird übernommen", () => {
    const html = new TextDecoder("windows-1252").decode(
      readFileSync(new URL("./fixtures/kr000401_regional_gotha.html", import.meta.url)),
    );
    const scan: PortraitScan = scanPortrait(html);
    expect(scan.hat_portrait).toBe(true);
    expect(scan.liste_jahre).not.toBeNull();
    expect(jahreAusListeJahre(scan.liste_jahre)!.length).toBeGreaterThan(0);
  });

  it("scanPortrait: Leerhülle ohne Datenzeilen → hat_portrait false", () => {
    const leer = "<html><body><table class='table_db'><tr><td>Kopf</td></tr></table>" +
      "<input name='ListeJahre' value='1999'></body></html>";
    expect(scanPortrait(leer).hat_portrait).toBe(false);
  });
});

describe("anreichern (Merge in die Register-Einträge, rein)", () => {
  it("zeitwahl/hat_portrait/portrait_jahre aus Scans; Regionen-Map nur bei Portrait ohne eigene Regionen", () => {
    const basis = [
      entry("kr001302", { regionen: { "67": "Landkreis Gotha" } }),
      entry("km000322"), // Portrait ohne eigene regionen → Kreis-Map
      entry("zr000101"), // nur Zeitwahl-Scan (keine Regionalansicht)
      entry("nt000420"), // gar nicht gescannt → unangetastet
    ];
    const zeitScans: Record<string, ZeitwahlScan | undefined> = {
      "kr001302": { codes: ["2023||se", "2025||se"], selected: "2025||se" },
      "zr000101": { codes: ["0000||01"], selected: null },
    };
    const portraitScans: Record<string, PortraitScan | undefined> = {
      "kr001302": { hat_portrait: true, liste_jahre: "2001, 2002", jahrwahl: false },
      "km000322": { hat_portrait: true, liste_jahre: "0000", jahrwahl: true },
    };
    const { entries: out, angereichert } = anreichern(basis, zeitScans, portraitScans);

    expect(angereichert).toBe(3); // nt000420 ohne Scan zählt nicht
    // kr001302: bestehende Regionen bleiben, Zeitwahl + Portrait gesetzt.
    // obligation: entity-optional.RegisterEntry.zeitwahl
    expect(out[0].zeitwahl).toEqual({ modus: "jahr", default: "2025||se", codes: ["2023||se", "2025||se"] });
    expect(out[0].hat_portrait).toBe(true);
    expect(out[0].regional_jahrwahl).toBe(false);
    // obligation: entity-optional.RegisterEntry.regional_years (ListeJahre; 0000 → null/unbekannt)
    expect(out[0].portrait_jahre).toEqual(["2001", "2002"]);
    expect(out[0].regionen).toEqual({ "67": "Landkreis Gotha" }); // nicht überschrieben
    // km000322: Kreis-Map wird ergänzt (TLS-Nummerierung, empirisch).
    expect(out[1].hat_portrait).toBe(true);
    expect(out[1].regional_jahrwahl).toBe(true);
    expect(out[1].regionen).toEqual(KREIS_REGIONEN);
    expect(out[1].portrait_jahre).toBeNull(); // ListeJahre 0000 → unbekannt
    expect(KREIS_REGIONEN["67"]).toBe("Gotha"); // TLS-Nummerierung, nicht AGS
    expect(KREIS_REGIONEN["63"]).toBe("Wartburgkreis");
    // zr000101: nur Zeitwahl (modus keine), keine Regionalansicht, keine Regionen.
    expect(out[2].zeitwahl!.modus).toBe("keine");
    expect(out[2].hat_portrait).toBe(false);
    expect(out[2].regionen).toBeNull();
    expect(out[2].regional_jahrwahl).toBe(false);
    // nt000420: ohne Scan unverändert (identisches Objekt).
    expect(out[3]).toBe(basis[3]);
  });
});

describe("probeJahreswahl (Delta 3, Live-Logik mit gemocktem fetchPage)", () => {
  const fixture = () =>
    ({ url: "x", content: new TextDecoder("windows-1252").decode(readFileSync(new URL("./fixtures/km000322_regional_2023.html", import.meta.url))) });

  beforeEach(() => {
    vi.mocked(fetchPage).mockReset();
  });

  it("konfektionierbar und wirklich das gewaehlte Jahr → true", async () => {
    vi.mocked(fetchPage).mockResolvedValue({ ok: true, page: fixture() });
    expect(await probeJahreswahl("KM000322", "67", "2023")).toBe(true);
  });

  it("Seite zeigt ein anderes Jahr (rollierendes Fenster) → false", async () => {
    vi.mocked(fetchPage).mockResolvedValue({ ok: true, page: fixture() });
    expect(await probeJahreswahl("KM000322", "67", "2024")).toBe(false);
  });

  it("nicht konfektionierbar (Status nicht ok) → false", async () => {
    vi.mocked(fetchPage).mockResolvedValue({
      ok: true,
      page: { url: "x", content: "<html><body><p>Wartung</p></body></html>" },
    });
    expect(await probeJahreswahl("KM000322", "67", "2023")).toBe(false);
  });

  it("HTTP-Fehler → false", async () => {
    vi.mocked(fetchPage).mockResolvedValue({ ok: false, reason: "HTTP 500", httpStatus: 500 });
    expect(await probeJahreswahl("KM000322", "67", "2023")).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* Delta 4b: Endpunkt-Wahl TabAnzeige vs. Portrait-Zeitreihe          */
/* (surface-guarantee RegisterMaintenance.HonestEndpointChoice)       */
/* ------------------------------------------------------------------ */

describe("Delta 4b: Endpunkt-Wahl (HonestEndpointChoice)", () => {
  const TAB_URL = "https://x/TabAnzeige.asp?tabelle=zr001301";
  const PTZ_URL = "https://x/Portrait-Zeitreihe.asp?tabelle=zr001301";
  const basis = (extra: Partial<RegisterEntry> = {}): RegisterEntry =>
    entry("zr001301", {
      url_muster: TAB_URL,
      url_muster_alternativ: PTZ_URL,
      ...extra,
    });

  it("PTZ konfektioniert ehrlicher: ok schlägt nicht_unterstuetzt (zr001301-Muster)", () => {
    // obligation: surface-guarantee.RegisterMaintenance.HonestEndpointChoice
    expect(ptzIstBesser({ status: "nicht_unterstuetzt", zeilen: 0 }, { status: "ok", zeilen: 30 })).toBe(true);
  });

  it("Gleichstand behält den TabAnzeige-Default (zr000501: beide ehrlich nicht_unterstuetzt)", () => {
    // obligation: surface-guarantee.RegisterMaintenance.HonestEndpointChoice
    expect(ptzIstBesser({ status: "nicht_unterstuetzt", zeilen: 0 }, { status: "nicht_unterstuetzt", zeilen: 0 })).toBe(false);
    expect(ptzIstBesser({ status: "ok", zeilen: 35 }, { status: "ok", zeilen: 35 })).toBe(false);
  });

  it("unter zwei ok gewinnt die vollständigere Konfektion (mehr Zeilen)", () => {
    // obligation: surface-guarantee.RegisterMaintenance.HonestEndpointChoice
    expect(ptzIstBesser({ status: "ok", zeilen: 11 }, { status: "ok", zeilen: 35 })).toBe(true);
    expect(ptzIstBesser({ status: "ok", zeilen: 35 }, { status: "ok", zeilen: 11 })).toBe(false);
  });

  it("Abruffehler/Strukturbruch zählt schlechter als nicht_unterstuetzt", () => {
    expect(ptzIstBesser({ status: "nicht_unterstuetzt", zeilen: 0 }, { status: null, zeilen: 0 })).toBe(false);
    expect(ptzIstBesser({ status: "nicht_unterstuetzt", zeilen: 0 }, { status: "fehler", zeilen: 0 })).toBe(false);
  });

  it("waehleEndpunkt: PTZ-Sieg tauscht URLs 1:1 (endpunkt Portrait-Zeitreihe.asp)", () => {
    // obligation: surface-guarantee.RegisterMaintenance.HonestEndpointChoice
    const e = basis();
    const swapped = waehleEndpunkt(e, { status: "nicht_unterstuetzt", zeilen: 0 }, { status: "ok", zeilen: 30 });
    expect(swapped).not.toBe(e);
    expect(swapped.endpunkt).toBe("Portrait-Zeitreihe.asp");
    expect(swapped.url_muster).toBe(PTZ_URL);
    expect(swapped.url_muster_alternativ).toBe(TAB_URL);
    expect(swapped.tabelle_id).toBe("zr001301"); // Rest unverändert
  });

  it("waehleEndpunkt ist idempotent und selbstkorrigierend (Gleichstand → zurück auf Default)", () => {
    // obligation: surface-guarantee.RegisterMaintenance.HonestEndpointChoice
    const aufPtz = basis({ endpunkt: "Portrait-Zeitreihe.asp", url_muster: PTZ_URL, url_muster_alternativ: TAB_URL });
    // Nochmals PTZ besser: bleibt unverändert (keine Rotation).
    expect(waehleEndpunkt(aufPtz, { status: "nicht_unterstuetzt", zeilen: 0 }, { status: "ok", zeilen: 30 })).toBe(aufPtz);
    // PTZ verschlechtert (Gleichstand): zurück auf den TabAnzeige-Default.
    const zurueck = waehleEndpunkt(aufPtz, { status: "nicht_unterstuetzt", zeilen: 0 }, { status: "nicht_unterstuetzt", zeilen: 0 });
    expect(zurueck.endpunkt).toBe("TabAnzeige.asp");
    expect(zurueck.url_muster).toBe(TAB_URL);
    expect(zurueck.url_muster_alternativ).toBe(PTZ_URL);
  });

  it("handgepflegte portrait-Einträge und Einträge ohne Alternative werden nie umgewählt", () => {
    const portrait = basis({ endpunkt: "portrait.asp", url_muster: "https://x/portrait.asp?TabelleID=zr001301&nr={region}" });
    expect(waehleEndpunkt(portrait, { status: "nicht_unterstuetzt", zeilen: 0 }, { status: "ok", zeilen: 30 })).toBe(portrait);
    const ohneAlt = entry("zr001301");
    expect(waehleEndpunkt(ohneAlt, { status: "nicht_unterstuetzt", zeilen: 0 }, { status: "ok", zeilen: 30 })).toBe(ohneAlt);
  });

  it("rangVon: PTZ-Fixture zr001301 → ok/30 Zeilen; Abruffehler → status null", () => {
    // obligation: surface-guarantee.RegisterMaintenance.HonestEndpointChoice
    const buf = readFileSync(new URL("./fixtures/zr001301_ptz.html", import.meta.url));
    const html = new TextDecoder("windows-1252").decode(buf);
    expect(rangVon(html)).toEqual({ status: "ok", zeilen: 30 });
    expect(rangVon(null)).toEqual({ status: null, zeilen: 0 });
  });

  it("PTZ-Seiten tragen kein Zeitwahl-Formular: zeitwahl aus PTZ-Seite wird modus keine", () => {
    // obligation: surface-guarantee.RegisterMaintenance.HonestEndpointChoice
    const buf = readFileSync(new URL("./fixtures/zr001301_ptz.html", import.meta.url));
    const html = new TextDecoder("windows-1252").decode(buf);
    const zw = zeitwahlAusScan(scanZeitwahl(html));
    expect(zw.modus).toBe("keine");
    expect(zw.default).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* Titel-Anreicherung (Spec EnrichRegister-Guidance): generische        */
/* Katalog-Linktexte -> h1 der Tabellen-Seite                          */
/* ------------------------------------------------------------------ */

describe("Titel-Anreicherung: generische Katalog-Linktexte", () => {
  it("istGenerischerTitel erkennt Linktexte ohne fachlichen Gehalt", () => {
    // obligation: entity-fields.RegisterEntry (title: generisch -> anzureichern)
    expect(istGenerischerTitel("Ergebnisse nach Kreisen")).toBe(true);
    expect(istGenerischerTitel("Monatsdaten ab 1995")).toBe(true);
    expect(istGenerischerTitel("Ergebnisse nach Wirtschaftszweigen (WZ 2008)")).toBe(true);
    expect(istGenerischerTitel("Ergebnisse")).toBe(true);
    expect(istGenerischerTitel("Baugenehmigungen insgesamt")).toBe(false);
    expect(istGenerischerTitel("Arbeitslose und Arbeitslosenquote - Monatsdaten nach Kreisen ab 07/2021")).toBe(false);
    expect(istGenerischerTitel("Verbraucherpreisindex Basis 2020 = 100 Index Wohnungsmieten")).toBe(false);
  });

  it("extrahiereSeitentitel: h1 der Seite 1:1 (Entitäten dekodiert)", () => {
    // obligation: entity-fields.RegisterEntry
    const buf = readFileSync(new URL("./fixtures/mr000701_sachlich_2023_mm.html", import.meta.url));
    const html = new TextDecoder("windows-1252").decode(buf);
    expect(extrahiereSeitentitel(html)).toBe("Baugenehmigungen insgesamt - Monatsdaten ab 1995 in Thüringen");
    expect(extrahiereSeitentitel("<html><body><p>ohne h1</p></body></html>")).toBeNull();
    // HTML-Entitaeten (TLS nutzt &uuml;):
    expect(extrahiereSeitentitel("<h1>Th&uuml;ringer <b>Wanderungen</b></h1>")).toBe("Thüringer Wanderungen");
  });

  it("anreichern ersetzt nur generische Titel; aussagekräftige bleiben", () => {
    // obligation: entity-fields.RegisterEntry (EnrichRegister-Titel-Regel)
    const generisch = entry("km000612", { titel: "Ergebnisse nach Kreisen" });
    const klar = entry("kr001302", { titel: "Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten" });
    const r = anreichern(
      [generisch, klar],
      {},
      {},
      {
        "km000612": "Bauhauptgewerbe - Monatsdaten nach Kreisen ab 1995",
        "kr001302": "Sollte NICHT ueberschrieben werden",
      },
    );
    expect(r.entries[0].titel).toBe("Bauhauptgewerbe - Monatsdaten nach Kreisen ab 1995");
    expect(r.entries[1].titel).toBe("Absolvierende/Abgehende allgemeinbildender Schulen nach Abschlussarten");
  });

  it("anreichern lässt Einträge ohne Titel-Scan unangetastet (null = kein h1)", () => {
    const e = entry("km000612", { titel: "Ergebnisse nach Kreisen" });
    const r = anreichern([e], {}, {}, { "km000612": null });
    expect(r.entries[0].titel).toBe("Ergebnisse nach Kreisen");
  });
});
