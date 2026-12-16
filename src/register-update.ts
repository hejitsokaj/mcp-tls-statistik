#!/usr/bin/env node
// CLI: npm run register:update — Regel RefreshRegister / Surface RegisterMaintenance.
// Scannt die Katalogseiten der TLS-Datenbank (sachliche Suche: Themenbereiche-
// Hierarchie; „Kürzlich bereitgestellte Daten“), gleicht das Register ab und
// schreibt register.json — bei Änderungen automatisch mit sprechendem Commit.
//
// Bekannte Grenzen (README „URL-Verifikation“): Die Regionale Suche füllt ihre
// Tabellenlisten per JavaScript und ist statisch nicht scrapebar. Über
// Portrait-Zeitreihe.asp verlinkte Tabellen werden seit Delta 4b aufgenommen:
// url_muster ist die konstruierte TabAnzeige-URL (Default-Endpunkt mit
// Zeitwahl-Formular), die PTZ-URL liegt in url_muster_alternativ für die
// Endpunkt-Probe der Anreicherung (EnrichRegister, HonestEndpointChoice).
// Regionen/Tags neu gefundener Einträge sind aus dem Katalog nicht
// extrahierbar und bleiben leer (handgepflegtes Register).
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import * as cheerio from "cheerio";
import { config } from "./config.js";
import { fetchPage, type FetchResult } from "./http.js";
import type { Catalogue, RegisterEntry, TableDescriptor } from "./types.js";

const BASE = config.baseUrl;
const START_PAGE = new URL("default2.asp", BASE).href;
const RECENT_PAGE = new URL("NeuInDatenbank.asp", BASE).href;

function absolutize(href: string): string {
  return new URL(href, BASE).href;
}

/** Query-Parameter „tabelle“ einer Katalog-Tabellen-URL, ohne „||“-Reste. */
function tabelleParam(href: string): string | null {
  const m = /tabelle=([^&'"]*)/i.exec(href);
  if (!m) return null;
  return decodeURIComponent(m[1].replace(/\|+$/, "").trim());
}

/** Abrufbare URL ohne „||“-Suffix (verifiziert: für den Abruf nicht erforderlich). */
function tabelleUrl(href: string): string {
  return absolutize(href.replace(/\|+$/, ""));
}

interface PageScan {
  tabauswahl: string[];
  descriptors: TableDescriptor[];
}

function scanPage(html: string, theme: string | null): PageScan {
  // scriptingEnabled: false — die Katalog-Navigation liegt in <NOSCRIPT>-
  // Fallbacks; nur so parst der Parser diese Blöcke als HTML.
  const $ = cheerio.load(html, { scriptingEnabled: false });
  const out: PageScan = { tabauswahl: [], descriptors: [] };
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    if (/^tabauswahl\.asp\?/i.test(href)) {
      out.tabauswahl.push(absolutize(href));
    } else if (/^TabAnzeige\.asp\?/i.test(href)) {
      const tableId = tabelleParam(href);
      const title = $(a).text().replace(/\u00a0/g, " ").trim();
      if (tableId && title) {
        out.descriptors.push({
          table_id: tableId,
          endpoint: "tab_anzeige",
          title,
          theme,
          tags: [],
          url_pattern: tabelleUrl(href),
          alternative_url_pattern: null,
          regions: null,
        });
      }
    } else if (/^Portrait-Zeitreihe\.asp\?/i.test(href)) {
      // PTZ-Links (Spec RefreshRegister): gleiche Tabelle, anderer Endpunkt.
      // Default-Serving-URL ist die konstruierte TabAnzeige-URL (trägt das
      // Zeitwahl-Formular); die verlinkte PTZ-URL wird als Alternative für
      // die Endpunkt-Probe der Anreicherung hinterlegt (EnrichRegister).
      const tableId = tabelleParam(href);
      const title = $(a).text().replace(/\u00a0/g, " ").trim();
      if (tableId && title) {
        out.descriptors.push({
          table_id: tableId,
          endpoint: "tab_anzeige",
          title,
          theme,
          tags: [],
          url_pattern: `${BASE}TabAnzeige.asp?tabelle=${encodeURIComponent(tableId)}`,
          alternative_url_pattern: tabelleUrl(href),
          regions: null,
        });
      }
    }
  });
  return out;
}

export type ScanLogger = (message: string) => void;

/** scan_catalogues: Katalog-Walk — null bei gescheitertem Scan (Register bleibt unangetastet). */
export async function scanCatalogues(
  fetch: (url: string) => Promise<FetchResult> = fetchPage,
  log: ScanLogger = () => {},
): Promise<Catalogue | null> {
  const sources: string[] = [];
  const descriptors = new Map<string, TableDescriptor>(); // key: table_id lowercase
  const failedPages: string[] = [];

  const queue: string[] = [START_PAGE, RECENT_PAGE];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const url = queue.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);
    const res = await fetch(url);
    if (!res.ok) {
      failedPages.push(`${url} (${res.reason})`);
      // Nur die Einstiegsseiten sind zwingend — ohne sie gilt der Scan als gescheitert.
      if (url === START_PAGE || url === RECENT_PAGE) return null;
      continue;
    }
    sources.push(url);
    // Die h1 der Einstiegsseiten ist kein Themenkontext (z. B. „Kürzlich
    // bereitgestellte Daten“); nur Blattseiten der Themenhierarchie liefern eines.
    const isLeaf = url !== START_PAGE && url !== RECENT_PAGE;
    const $page = cheerio.load(res.page.content, { scriptingEnabled: false });
    const theme = isLeaf ? ($page("h1").first().text() || "").replace(/\u00a0/g, " ").trim() || null : null;
    const scan = scanPage(res.page.content, theme);
    for (const t of scan.tabauswahl) if (!visited.has(t)) queue.push(t);
    for (const d of scan.descriptors) {
      const key = d.table_id.toLowerCase();
      const known = descriptors.get(key);
      if (!known) {
        descriptors.set(key, d);
      } else if (d.alternative_url_pattern && !known.alternative_url_pattern) {
        // Dieselbe Tabelle taucht teils über beide Endpunkt-Links im Katalog
        // auf: die Alternative wird nachgetragen, der erste Deskriptor bleibt.
        known.alternative_url_pattern = d.alternative_url_pattern;
      }
    }
    log(`Katalogseite ${visited.size} gescannt: ${url}`);
  }

  // table_ids case-insensitiv (IDs sind auf der Site uneinheitlich groß-/kleingeschrieben).
  const table_ids = new Set<string>([...descriptors.keys()]);
  const ptzCount = [...descriptors.values()].filter((d) => d.alternative_url_pattern !== null).length;
  log(
    `Scan abgeschlossen: ${descriptors.size} Tabellen gefunden, davon ${ptzCount} mit Portrait-Zeitreihe-Alternative, ${failedPages.length} Seiten nicht erreichbar.`,
  );
  for (const f of failedPages) log(`  nicht erreichbar: ${f}`);
  return { sources, table_ids, descriptors: [...descriptors.values()], failedPages };
}

export interface UpdateResult {
  /** Neuer Registerinhalt (bestehende behalten Position, neue hinten). */
  entries: RegisterEntry[];
  checked: RegisterEntry[];
  added: RegisterEntry[];
  missing: RegisterEntry[];
}

/**
 * Commit-Message des Register-Updates (@guarantee ChangesAreCommitted):
 * sprechend mit den Zahlen des Berichts; wird nur bei Änderungen verwendet.
 */
export function commitMessageFor(
  checked: number,
  added: number,
  missing: number,
  today: string,
): string {
  return [
    `Register-Update: ${checked} geprüft, ${added} hinzugefügt, ${missing} verschwunden (Katalog-Scan ${today})`,
    "",
    "Generated by Mistral Vibe.",
    "Co-Authored-By: Mistral Vibe <vibe@mistral.ai>",
  ].join("\n");
}

/**
 * Diff gegen das Register (Regel RefreshRegister): bestehende Einträge werden
 * geprüft — nur Titel/Thema/Tags/zuletzt_geprueft werden aktualisiert und nur,
 * wo der Scan einen Wert kennt; der handgepflegte Endpunkt und das URL-Muster
 * (z. B. gebietsabhängige portrait-URLs) bleiben erhalten. Neue Einträge
 * werden ergänzt; verschwundene bleiben unverändert und werden nur berichtet
 * (Entfernen bleibt eine manuelle Entscheidung).
 */
export function updateRegister(entries: RegisterEntry[], catalogue: Catalogue, today: string): UpdateResult {
  const checked: RegisterEntry[] = [];
  const added: RegisterEntry[] = [];
  const byId = new Map(catalogue.descriptors.map((d) => [d.table_id.toLowerCase(), d] as const));

  const updatedEntries = entries.map((e) => {
    const d = byId.get(e.tabelle_id.toLowerCase());
    if (!d) return e;
    const copy: RegisterEntry = { ...e };
    copy.titel = d.title;
    if (d.theme !== null && d.theme !== "") copy.thema = d.theme;
    if (d.tags !== null) copy.tags = [...d.tags];
    // Alternative nur nachtragen, wo der Scan eine kennt und der Eintrag
    // noch keine hat — die Endpunkt-Probe der Anreicherung entscheidet.
    if (d.alternative_url_pattern && !copy.url_muster_alternativ) {
      copy.url_muster_alternativ = d.alternative_url_pattern;
    }
    copy.zuletzt_geprueft = today;
    checked.push(copy);
    return copy;
  });

  const existingIds = new Set(entries.map((e) => e.tabelle_id.toLowerCase()));
  for (const d of catalogue.descriptors) {
    if (existingIds.has(d.table_id.toLowerCase())) continue;
    const entry: RegisterEntry = {
      tabelle_id: d.table_id,
      endpunkt: "TabAnzeige.asp",
      titel: d.title,
      thema: d.theme ?? "",
      regionen: d.regions,
      tags: d.tags ?? [],
      url_muster: d.url_pattern,
      url_muster_alternativ: d.alternative_url_pattern,
      zuletzt_geprueft: today,
      status: "aktiv",
      hat_portrait: false, // bis ein Portrait-Scan die Regionalansicht bestätigt
      regional_jahrwahl: false, // bis ein Portrait-Scan die Jahreswahl bestätigt
    };
    updatedEntries.push(entry);
    added.push(entry);
  }

  const missing = updatedEntries.filter((e) => !catalogue.table_ids.has(e.tabelle_id.toLowerCase()));
  return { entries: updatedEntries, checked, added, missing };
}

async function main(): Promise<void> {
  const log: ScanLogger = (m) => console.error(m);
  console.error("Register-Update: Scan der TLS-Katalogseiten (max. 1 Request/s) …");
  const catalogue = await scanCatalogues(fetchPage, log);
  if (!catalogue) {
    console.error("Scan gescheitert (Einstiegsseiten nicht erreichbar) — register.json bleibt unangetastet.");
    process.exit(1);
  }

  const registerPath = config.registerPath;
  const before = readFileSync(registerPath, "utf8");
  const entries = JSON.parse(before) as RegisterEntry[];
  const today = new Date().toISOString().slice(0, 10);

  const { updatedEntries, checked, added, missing } = (() => {
    const r = updateRegister(entries, catalogue, today);
    return { updatedEntries: r.entries, checked: r.checked, added: r.added, missing: r.missing };
  })();
  const after = JSON.stringify(updatedEntries, null, 2) + "\n";
  const changed = before !== after;

  // Bericht (entity RegisterUpdateReport).
  console.error(`\nRegister-Update vom ${today}`);
  console.error(`  Quellen:      ${catalogue.sources.length} Katalogseiten`);
  console.error(`  Geprüft:      ${checked.length}`);
  console.error(
    `  Hinzugefügt:  ${added.length}${added.length > 0 ? " — " + added.slice(0, 10).map((e) => e.tabelle_id).join(", ") + (added.length > 10 ? " …" : "") : ""}`,
  );
  console.error(
    `  Verschwunden: ${missing.length}${missing.length > 0 ? " — " + missing.map((e) => e.tabelle_id).join(", ") + " (bleiben im Register, manuell prüfen)" : ""}`,
  );
  const ptzNeu = added.filter((e) => e.url_muster_alternativ).length;
  console.error(
    `  Mit PTZ-Alternative (Portrait-Zeitreihe.asp): ${ptzNeu} neue Einträge — Endpunkt-Probe via register:anreichern`,
  );

  if (!changed) {
    console.error("Keine Änderungen am Register — kein Commit.");
    return;
  }

  // Atomar schreiben (tmp + rename).
  writeFileSync(`${registerPath}.tmp`, after, "utf8");
  renameSync(`${registerPath}.tmp`, registerPath);

  // Automatischer Commit bei Änderungen (@guarantee ChangesAreCommitted).
  const message = commitMessageFor(checked.length, added.length, missing.length, today);
  execSync(`git add -- ${registerPath}`, { stdio: "inherit" });
  // Commit-Message via stdin (-F -), damit kein Editor geöffnet wird.
  execSync("git commit -F -", { input: message, stdio: ["pipe", "inherit", "inherit"] });
  console.error("register.json geändert und committet.");
}

// Entry-Guard: main() nur bei direktem CLI-Aufruf, nicht beim Import (Tests).
import { pathToFileURL } from "node:url";
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("Register-Update fehlgeschlagen:", err);
    process.exit(1);
  });
}
