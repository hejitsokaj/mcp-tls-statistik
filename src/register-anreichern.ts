// Register-Anreicherung — empirische Zeitwahl- und Portrait-Daten je Tabelle
// (Delta 2, Phase E1). Quelle der Wahrheit sind die Seiten selbst:
// die Optionsliste der Zeitwahlleiste (Codes + selected) und die
// Datenzeilen der Portrait-Ansicht. Siehe verifikation-zeitwahl-tabellenpraefixe.md
// und verifikation-portrait-ansichten.md.
import { execSync } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { fetchPage } from "./http.js";
import { parseTablePage } from "./parser.js";
import { extractSelectedPeriod } from "./parser.js";
import { config } from "./config.js";
import type { RegisterEntry, Zeitmodus, Zeitwahl } from "./types.js";

/**
 * Empirisch gesicherte Regionalansichts-Regionen (Kreisportraits der
 * TLS-Datenbank, per Wertabgleich kr001302 gesichert — TLS-Nummerierung,
 * weicht von der AGS-Reihenfolge ab: 63 = Wartburgkreis, 67 = Gotha, …).
 * 96/97 (Aggregate) sind tabellenabhängig verfügbar und werden hier nicht
 * gesetzt; Gemeindeebene ist offen.
 */
export const KREIS_REGIONEN: Record<string, string> = {
  "51": "Stadt Erfurt",
  "52": "Stadt Gera",
  "53": "Stadt Jena",
  "54": "Stadt Suhl",
  "55": "Stadt Weimar",
  "56": "Stadt Eisenach",
  "61": "Eichsfeld",
  "62": "Nordhausen",
  "63": "Wartburgkreis",
  "64": "Unstrut-Hainich-Kreis",
  "65": "Kyffhäuserkreis",
  "66": "Schmalkalden-Meiningen",
  "67": "Gotha",
  "68": "Sömmerda",
  "69": "Hildburghausen",
  "70": "Ilm-Kreis",
  "71": "Weimarer Land",
  "72": "Sonneberg",
  "73": "Saalfeld-Rudolstadt",
  "74": "Saale-Holzland-Kreis",
  "75": "Saale-Orla-Kreis",
  "76": "Greiz",
  "77": "Altenburger Land",
  "90": "Thüringen",
};

/** Zeitwahl-Scan einer TabAnzeige-Seite (Optionsliste + selected). */
export interface ZeitwahlScan {
  codes: string[];
  selected: string | null;
}

/** Portrait-Scan einer portrait-Seite (Datenzeilen vorhanden? ListeJahre). */
export interface PortraitScan {
  hat_portrait: boolean;
  liste_jahre: string | null;
  /** Jahreswahl (AnzeigeJahr) konfektionierbar? Nur bei hat_portrait relevant. */
  jahrwahl: boolean;
}

/** Zeitmodus aus den Options-Codes ableiten (Spec, enum Zeitmodus). */
export function zeitmodusAusCodes(codes: string[], selected: string | null): Zeitmodus {
  const echte = codes.filter((c) => c.includes("||") && !c.startsWith("0000|"));
  if (echte.length === 0) return "keine";
  const suffix = suffixOf(selected ?? echte[0]).toLowerCase();
  if (/^k[0-9ab]$/.test(suffix)) return "jahr_monat"; // kumulativ: Januar bis Monat m
  if (/^(0[1-9]|1[0-2])$/.test(suffix)) return "jahr_monat";
  if (/^v[1-9]$/.test(suffix)) return "jahr_vierteljahr";
  return "jahr"; // 99, 00, se/sj, s1/s2/s5-s9, mm, vv, ws, t2/t3, z1-z3, gb, sz, d1 …
}

/**
 * Generischer Katalog-Linktext (Spec EnrichRegister-Guidance): Titel ohne
 * fachlichen Gehalt („Ergebnisse nach Kreisen", „Monatsdaten ab 1995", …)
 * machen die Tabelle für die Themensuche unsichtbar. Solche Titel werden
 * von der Anreicherung durch die Überschrift der Tabellen-Seite ersetzt;
 * aussagekräftige Katalogtitel bleiben unangetastet.
 */
export function istGenerischerTitel(titel: string): boolean {
  const t = titel.trim().toLowerCase();
  if (t === "ergebnisse" || t === "daten") return true;
  return (
    t.startsWith("ergebnisse nach") ||
    t.startsWith("ergebnisse der") ||
    t.startsWith("monatsdaten") ||
    t.startsWith("quartalsdaten") ||
    t.startsWith("jahresdaten") ||
    t.startsWith("daten zu")
  );
}

/** Überschrift (h1) der Tabellen-Seite, 1:1 aus der Seite — nie geraten. */
export function extrahiereSeitentitel(html: string): string | null {
  const ENTITIES: Record<string, string> = {
    auml: "ä", ouml: "ö", uuml: "ü", Auml: "Ä", Ouml: "Ö", Uuml: "Ü",
    szlig: "ß", nbsp: " ", quot: '"', amp: "&", lt: "<", gt: ">", hellip: "…",
  };
  const m = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (!m) return null;
  const titel = m[1]
    .replace(/<[^>]+>/g, " ")
    .replace(/&(\w+);/g, (_, e: string) => ENTITIES[e] ?? " ")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return titel === "" ? null : titel;
}

function suffixOf(code: string): string {
  const i = code.indexOf("||");
  return i >= 0 ? code.slice(i + 2) : "";
}

/** value Zeitwahl aus Scan-Daten; codes 1:1 aus der Seite. */
export function zeitwahlAusScan(scan: ZeitwahlScan): Zeitwahl {
  return {
    modus: zeitmodusAusCodes(scan.codes, scan.selected),
    default: scan.selected,
    codes: [...scan.codes].sort(),
  };
}

/** Jahre aus dem portrait-Seiten-Marker ListeJahre; null = unbekannt/pseudo. */
export function jahreAusListeJahre(listeJahre: string | null): string[] | null {
  if (!listeJahre || listeJahre.trim() === "" || listeJahre.trim() === "0000") return null;
  const jahre = listeJahre
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d{4}$/.test(s));
  return jahre.length > 0 ? jahre : null;
}

/* ------------------------------------------------------------------ */
/* Endpunkt-Wahl TabAnzeige vs. Portrait-Zeitreihe (Delta 4b)           */
/* ------------------------------------------------------------------ */

/**
 * Rang eines Endpunkt-Abrufs für die Wahl (spec HonestEndpointChoice).
 * status null: Abruf gescheitert oder Seite ohne findbare Tabelle.
 */
export interface EndpunktRang {
  status: "ok" | "nicht_unterstuetzt" | "fehler" | null;
  zeilen: number; // konfektionierte Zeilen (nur bei status ok aussagekräftig)
}

/** Rang-Score: ok schlägt nicht_unterstuetzt schlägt fehler/Abruffehler;
 *  unter zwei ok zählt die vollständigere Konfektion (mehr Zeilen). */
export function endpunktPunkte(r: EndpunktRang): number {
  if (r.status === "ok") return 1000 + r.zeilen;
  if (r.status === "nicht_unterstuetzt") return 1;
  return 0;
}

/** PTZ gewinnt nur bei strikt besserem Rang — Gleichstand/Gleichheit
 *  behält den TabAnzeige-Default (spezifikationsgemäß, nie Raterei). */
export function ptzIstBesser(tab: EndpunktRang, ptz: EndpunktRang): boolean {
  return endpunktPunkte(ptz) > endpunktPunkte(tab);
}

/**
 * waehleEndpunkt (rein): entscheidet je Tabelle zwischen TabAnzeige und
 * Portrait-Zeitreihe. Gedient wird vom PTZ-Endpunkt genau dann, wenn er
 * strikt besser konfektioniert (ok > nicht_unterstuetzt, mehr Zeilen);
 * Gleichstand oder zwei Fehlschläge dienen dem TabAnzeige-Default — auch
 * ein früherer PTZ-Sieg wird damit bei verschlechterter PTZ-Seite
 * zurückgenommen (spezifikationsgemäß, nie Raterei). Die nicht gewählte
 * URL bleibt jeweils in url_muster_alternativ für spätere Proben.
 * Einträge mit handgepflegtem portrait-Endpunkt werden nie umgewählt.
 * zeitwahl wird von der Anreicherung aus der gewählten Seite gescannt
 * (PTZ-Seiten tragen kein Zeitwahl-Formular: modus keine).
 */
export function waehleEndpunkt(entry: RegisterEntry, rangTabAnzeige: EndpunktRang, rangPtz: EndpunktRang): RegisterEntry {
  if (!entry.url_muster_alternativ) return entry;
  if (entry.endpunkt === "portrait.asp") return entry; // handgepflegte Regionalansicht
  const willPtz = ptzIstBesser(rangTabAnzeige, rangPtz);
  const istPtz = entry.endpunkt === "Portrait-Zeitreihe.asp";
  if (willPtz === istPtz) return entry; // bereits richtig gewählt
  if (willPtz) {
    return {
      ...entry,
      endpunkt: "Portrait-Zeitreihe.asp",
      url_muster: entry.url_muster_alternativ,
      url_muster_alternativ: entry.url_muster,
    };
  }
  return {
    ...entry,
    endpunkt: "TabAnzeige.asp",
    url_muster: entry.url_muster_alternativ,
    url_muster_alternativ: entry.url_muster,
  };
}

/** Rang einer abgerufenen Seite (null bei Abruffehler ohne parsebares Ergebnis). */
export function rangVon(html: string | null): EndpunktRang {
  if (html === null) return { status: null, zeilen: 0 };
  const parsed = parseTablePage({ url: "probe://", content: html });
  if (!parsed) return { status: null, zeilen: 0 };
  return { status: parsed.status, zeilen: parsed.zeilen?.length ?? 0 };
}

/**
 * anreichern: Scan-Ergebnisse in die Register-Einträge mergen (rein, ohne IO).
 * - zeitwahl: aus dem Zeitwahl-Scan (modus/default/codes).
 * - hat_portrait/portrait_jahre: aus dem Portrait-Scan.
 * - titel: Einträge mit generischem Katalog-Linktext (spec EnrichRegister-
 *   Guidance) bekommen die Überschrift der Tabellen-Seite (titelScans;
 *   1:1 aus der Seite, nie geraten). Aussagekräftige Titel bleiben.
 * - regionen: bei Portrait-Tabellen die empirische Kreis-Map (51–90), wenn
 *   der Eintrag noch keine hat.
 * Vorhandene Werte werden überschrieben (der Scan ist die neuere Quelle);
 * Einträge ohne Scan-Daten bleiben unangetastet.
 */
export function anreichern(
  entries: RegisterEntry[],
  zeitScans: Record<string, ZeitwahlScan | undefined>,
  portraitScans: Record<string, PortraitScan | undefined>,
  titelScans: Record<string, string | null | undefined> = {},
): { entries: RegisterEntry[]; angereichert: number } {
  let angereichert = 0;
  const out = entries.map((e) => {
    const zs = zeitScans[e.tabelle_id.toLowerCase()];
    const ps = portraitScans[e.tabelle_id.toLowerCase()];
    const ts = titelScans[e.tabelle_id.toLowerCase()];
    if (!zs && !ps && ts === undefined) return e;
    const neu: RegisterEntry = { ...e };
    if (zs) {
      neu.zeitwahl = zeitwahlAusScan(zs);
    }
    if (ps) {
      neu.hat_portrait = ps.hat_portrait;
      neu.regional_jahrwahl = ps.jahrwahl;
      neu.portrait_jahre = jahreAusListeJahre(ps.liste_jahre);
      if (ps.hat_portrait && !neu.regionen) {
        neu.regionen = { ...KREIS_REGIONEN };
      }
    }
    if (ts !== undefined && istGenerischerTitel(neu.titel) && ts) {
      neu.titel = ts;
    }
    angereichert++;
    return neu;
  });
  return { entries: out, angereichert };
}

/* ------------------------------------------------------------------ */
/* Seiten-Scan (extrahiert die Marker aus dem HTML)                     */
/* ------------------------------------------------------------------ */

/** Zeitwahl-Codes und selected aus dem Roh-HTML einer TabAnzeige-Seite. */
export function scanZeitwahl(html: string): ZeitwahlScan {
  const codes = new Set<string>();
  for (const m of html.matchAll(/value=['"](\d{4}(?:\/\d{2,4})?\|\|[^'"]*)['"]/g)) {
    codes.add(m[1]);
  }
  const marker = extractSelectedPeriod(html);
  return { codes: [...codes], selected: marker?.value ?? null };
}

/** Portrait-Marker aus dem Roh-HTML einer portrait-Seite: Datenzeilen + ListeJahre. */
export function scanPortrait(html: string): PortraitScan {
  const tabellen = html.match(/<table class=.table_db.*?<\/table>/gs) ?? [];
  let datenzeilen = 0;
  for (const t of tabellen) {
    for (const tr of t.match(/<tr.*?<\/tr>/gs) ?? []) {
      const zellen = (tr.match(/<t[d][^>]*>[\s\S]*?<\/t[d]>/gs) ?? []).slice(1);
      const text = zellen.map((z) => z.replace(/<[^>]+>/g, " ").replace(/\u00a0/g, " "));
      if (text.some((z) => /\d/.test(z))) datenzeilen++;
    }
  }
  const m = /name=['"]ListeJahre['"][^>]*value=['"]([^'"]*)['"]/.exec(html);
  return { hat_portrait: datenzeilen > 0, liste_jahre: m ? m[1] : null, jahrwahl: false };
}

/**
 * Jahreswahl-Probe (Delta 3): ruft die Regionalansicht mit
 * AnzeigeJahr=<neuestes ListeJahr> ab und prüft, ob die Seite konfektioniert
 * werden kann (status ok) und wirklich das gewählte Jahr zeigt (alle
 * zeitraum-Werte enthalten das Jahr — verhindert False Positive durch das
 * rollierende Standard-Fenster). Quelle der Wahrheit: die Seite selbst,
 * nie der Präfix (Ausnahmen existieren: kr001302, km000662).
 */
export async function probeJahreswahl(
  tabelleId: string,
  region: string,
  jahr: string,
): Promise<boolean> {
  const url = `${config.baseUrl}portrait.asp?TabelleID=${encodeURIComponent(tabelleId)}&nr=${encodeURIComponent(region)}&daten=jahr&AnzeigeJahr=${encodeURIComponent(jahr)}`;
  const res = await fetchPage(url);
  if (!res.ok) return false;
  const parsed = parseTablePage(res.page);
  if (!parsed || parsed.status !== "ok" || !parsed.zeilen || parsed.zeilen.length === 0) return false;
  return parsed.zeilen.every((z) => (z.dimensionen?.["zeitraum"] ?? "").includes(jahr));
}

/* ------------------------------------------------------------------ */
/* CLI: npm run register:anreichern (Live-Scan, max. 1 Request/s)        */
/* ------------------------------------------------------------------ */

async function main(): Promise<void> {
  console.error("Register-Anreicherung: Scan aller Tabellen (Zeitwahl + Portrait + Endpunkt-Probe, max. 1 Request/s) …");
  const before = readFileSync(config.registerPath, "utf8");
  const entries = JSON.parse(before) as RegisterEntry[];

  const pageOf = (r: Awaited<ReturnType<typeof fetchPage>>): string | null =>
    r.ok ? r.page.content : null;

  const zeitScans: Record<string, ZeitwahlScan> = {};
  const portraitScans: Record<string, PortraitScan> = {};
  const titelScans: Record<string, string | null> = {};
  const gewaehlteEintraege: RegisterEntry[] = [];
  let ptzGewechselt = 0;
  let n = 0;
  for (const e of entries) {
    n++;
    // Endpunkt-Probe (Delta 4b, spec HonestEndpointChoice): Einträge mit
    // Alternative werden auf beiden Endpunkten geprobht; der ehrlicher
    // konfektionierende gewinnt (ok > nicht_unterstuetzt, mehr Zeilen);
    // Gleichstand behält den TabAnzeige-Default. Die Zeitwahl wird von der
    // gewählten Seite gescannt (PTZ-Seiten haben kein Zeitwahl-Formular:
    // modus keine).
    let eintrag = e;
    let sachlichHtml: string | null = null;
    if (e.url_muster_alternativ) {
      const istPtz = e.endpunkt === "Portrait-Zeitreihe.asp";
      const resMuster = await fetchPage(e.url_muster);
      const resAlt = await fetchPage(e.url_muster_alternativ);
      const htmlTab = istPtz ? pageOf(resAlt) : pageOf(resMuster);
      const htmlPtz = istPtz ? pageOf(resMuster) : pageOf(resAlt);
      eintrag = waehleEndpunkt(e, rangVon(htmlTab), rangVon(htmlPtz));
      if (eintrag !== e) ptzGewechselt++;
      sachlichHtml = eintrag.endpunkt === "Portrait-Zeitreihe.asp" ? htmlPtz : htmlTab;
    } else {
      sachlichHtml = pageOf(await fetchPage(e.url_muster));
    }
    if (sachlichHtml !== null) {
      zeitScans[e.tabelle_id.toLowerCase()] = scanZeitwahl(sachlichHtml);
      // Titel-Anreicherung (spec EnrichRegister-Guidance): generische
      // Katalog-Linktexte („Ergebnisse nach Kreisen") durch die h1 der
      // Tabellen-Seite ersetzen — die Seite ist die Quelle der Wahrheit.
      if (istGenerischerTitel(e.titel)) {
        titelScans[e.tabelle_id.toLowerCase()] = extrahiereSeitentitel(sachlichHtml);
      }
    }
    gewaehlteEintraege.push(eintrag);
    const regional = await fetchPage(
      `${config.baseUrl}portrait.asp?TabelleID=${encodeURIComponent(e.tabelle_id)}&nr=90&daten=jahr`,
    );
    if (regional.ok) {
      const ps = scanPortrait(regional.page.content);
      const jahre = ps.hat_portrait ? jahreAusListeJahre(ps.liste_jahre) : null;
      // Jahreswahl-Probe: neuestes ListeJahr gegen Region 67 (Fallzahl klein halten).
      if (ps.hat_portrait && jahre && jahre.length > 0) {
        ps.jahrwahl = await probeJahreswahl(e.tabelle_id, "67", jahre.at(-1)!);
      }
      portraitScans[e.tabelle_id.toLowerCase()] = ps;
    }
    if (n % 50 === 0) console.error(`  … ${n}/${entries.length}`);
    // Kein zusaetzlicher Sleep: der RateLimiter der HTTP-Schicht haelt
    // config.minRequestIntervalMs zwischen allen Requests bereits ein
    // (frueher doppelter Takt aus der 1-Request/s-Aera).
  }

  const { entries: enriched, angereichert } = anreichern(gewaehlteEintraege, zeitScans, portraitScans, titelScans);
  const titelNeu = Object.values(titelScans).filter((t) => t !== null).length;
  const after = JSON.stringify(enriched, null, 2) + "\n";
  const changed = before !== after;
  console.error(`\nAnreicherung: ${angereichert}/${entries.length} Einträge, Änderungen: ${changed ? "ja" : "nein"}`);
  if (ptzGewechselt > 0) {
    console.error(`  Endpunktwechsel zu Portrait-Zeitreihe.asp: ${ptzGewechselt} Einträge`);
  }
  if (titelNeu > 0) {
    console.error(`  Titel aus Seiten-Überschrift angereichert: ${titelNeu} Einträge`);
  }

  if (!changed) {
    console.error("Keine Änderungen am Register — kein Commit.");
    return;
  }
  writeFileSync(`${config.registerPath}.tmp`, after, "utf8");
  renameSync(`${config.registerPath}.tmp`, config.registerPath);
  const message = [
    `Register-Anreicherung: ${angereichert} Einträge mit Zeitwahl/Portrait-Daten`,
    "",
    "Generated by Mistral Vibe.",
    "Co-Authored-By: Mistral Vibe <vibe@mistral.ai>",
  ].join("\n");
  execSync(`git add -- ${config.registerPath}`, { stdio: "inherit" });
  execSync("git commit -F -", { input: message, stdio: ["pipe", "inherit", "inherit"] });
  console.error("register.json angereichert und committet.");
}

import { pathToFileURL } from "node:url";
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("Register-Anreicherung fehlgeschlagen:", err);
    process.exit(1);
  });
}
