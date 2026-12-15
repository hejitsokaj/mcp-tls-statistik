// Einmaliger Bootstrap (Delta 2, Phase E1): reichert register.json offline aus
// den beiden empirischen Vollscans an — verifikation-zeitwahl-fullscan.json
// (Optionslisten/selected je TabAnzeige-Seite) und
// verifikation-portrait-fullscan.json (Portrait-Verfügbarkeit/ListeJahre).
// Für künftige Aktualisierungen: `npm run register:anreichern` (Live-Scan).
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { anreichern, KREIS_REGIONEN, type PortraitScan, type ZeitwahlScan } from "../src/register-anreichern.js";
import type { RegisterEntry } from "../src/types.js";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const zeitScan: Record<string, any> = JSON.parse(readFileSync(`${ROOT}verifikation-zeitwahl-fullscan.json`, "utf8"));
const portraitScan: Record<string, any> = JSON.parse(readFileSync(`${ROOT}verifikation-portrait-fullscan.json`, "utf8"));
const entries: RegisterEntry[] = JSON.parse(readFileSync(`${ROOT}register.json`, "utf8"));

// Migration: kr001302 war als portrait-Eintrag geführt; sachliche Ansicht ist
// jetzt die Basis-URL, die Regionalansicht läuft über region/hat_portrait.
// Die Regionen-Map wurde für kr001302 vollständig empirisch verifiziert
// (51–77, 90, 96, 97 — Wertabgleich gegen die sachliche Kreisansicht).
const kr = entries.find((e) => e.tabelle_id.toLowerCase() === "kr001302");
if (kr) {
  kr.endpunkt = "TabAnzeige.asp";
  kr.url_muster = "https://statistik.thueringen.de/datenbank/TabAnzeige.asp?tabelle=kr001302";
  kr.regionen = null; // unten mit der vollständigen empirischen Map setzen
}

const zeitScans: Record<string, ZeitwahlScan> = {};
for (const [tid, v] of Object.entries(zeitScan)) {
  if (!Array.isArray(v.codes)) continue;
  zeitScans[tid.toLowerCase()] = {
    codes: v.codes,
    selected: Array.isArray(v.selected) && v.selected.length > 0 ? v.selected[0] : null,
  };
}

const portraitScans: Record<string, PortraitScan> = {};
for (const [tid, v] of Object.entries(portraitScan)) {
  if (typeof v.hat_portrait !== "boolean") continue;
  portraitScans[tid.toLowerCase()] = {
    hat_portrait: v.hat_portrait,
    liste_jahre: typeof v.liste_jahre === "string" ? v.liste_jahre : null,
  };
}

const { entries: enriched, angereichert } = anreichern(entries, zeitScans, portraitScans);

// kr001302: Regionen vollständig empirisch verifiziert — vollständige Map
// inklusive der Aggregate 96/97 (für diese Tabelle bestätigt).
const krOut = enriched.find((e) => e.tabelle_id.toLowerCase() === "kr001302");
if (krOut) krOut.regionen = { ...KREIS_REGIONEN, "96": "kreisfreie Städte", "97": "Landkreise" };

const mitZeit = enriched.filter((e) => e.zeitwahl).length;
const mitPortrait = enriched.filter((e) => e.hat_portrait).length;
const mitRegionen = enriched.filter((e) => e.hat_portrait && e.regionen && Object.keys(e.regionen).length > 0).length;
console.log(`Angereichert: ${angereichert}, mit Zeitwahl: ${mitZeit}, mit Portrait: ${mitPortrait}, davon mit Regionen-Map: ${mitRegionen}`);

writeFileSync(`${ROOT}register.json.tmp`, JSON.stringify(enriched, null, 2) + "\n", "utf8");
renameSync(`${ROOT}register.json.tmp`, `${ROOT}register.json`);
console.log("register.json aktualisiert.");
