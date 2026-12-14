// Register laden und durchsuchen — Regel SearchRegister / entity RegisterEntry.
import { readFileSync } from "node:fs";
import { config } from "./config.js";
import type { Endpoint, RegisterEntry, RegionBinding } from "./types.js";
import { ENDPOINT_ASP } from "./types.js";

export function loadRegister(path: string = config.registerPath): RegisterEntry[] {
  const raw = readFileSync(path, "utf8");
  const entries = JSON.parse(raw) as RegisterEntry[];
  if (!Array.isArray(entries)) throw new Error("register.json muss ein Array sein");
  for (const e of entries) validateEntry(e);
  return entries;
}

function validateEntry(e: RegisterEntry): void {
  const required: Array<keyof RegisterEntry> = [
    "tabelle_id",
    "endpunkt",
    "titel",
    "thema",
    "regionen",
    "tags",
    "url_muster",
    "zuletzt_geprueft",
    "status",
  ];
  for (const f of required) {
    if (e[f] === undefined) throw new Error(`Register-Eintrag ohne Feld "${f}": ${JSON.stringify(e)}`);
  }
  if (!Object.values(ENDPOINT_ASP).includes(e.endpunkt)) {
    throw new Error(`Unbekannter endpunkt "${e.endpunkt}" in ${e.tabelle_id}`);
  }
}

/** Endpunktklasse eines Eintrags (Enum Endpoint der Spec). */
export function endpointOf(e: RegisterEntry): Endpoint {
  return e.endpunkt === "portrait.asp" ? "portrait" : "tab_anzeige";
}

/** Eintrag case-insensitiv nach tabelle_id suchen (IDs sind auf der Site uneinheitlich groß-/kleingeschrieben). */
export function findEntry(entries: RegisterEntry[], tableId: string): RegisterEntry | undefined {
  const needle = tableId.toLowerCase();
  return entries.find((e) => e.tabelle_id.toLowerCase() === needle);
}

/** Regionen eines Eintrags als Liste (value RegionBinding). */
export function regionsOf(e: RegisterEntry): RegionBinding[] {
  if (!e.regionen) return [];
  return Object.entries(e.regionen).map(([key, name]) => ({ key, name }));
}

/** terms der Spec: Suchbegriffe an Whitespace zerlegen, deduplizieren, lowercase. */
export function splitTerms(q: string): string[] {
  return [...new Set(q.toLowerCase().split(/\s+/).map((t) => t.trim()).filter((t) => t.length > 0))];
}

/** Ein einzelner Suchbegriff gegen Titel, Thema und Tags (case-insensitiv, Wortbestandteile reichen). */
export function termMatches(e: RegisterEntry, term: string): boolean {
  return (
    e.titel.toLowerCase().includes(term) ||
    e.thema.toLowerCase().includes(term) ||
    e.tags.some((t) => t.toLowerCase().includes(term))
  );
}

/** Anzahl der auf die Tabelle passenden Begriffe (Relevanz-Ranking der Suche). */
export function matchCount(e: RegisterEntry, terms: string[]): number {
  return terms.reduce((n, t) => (termMatches(e, t) ? n + 1 : n), 0);
}

/**
 * matches_query der Spec: mehrere Suchbegriffe, leerzeichengetrennt,
 * ODER-verknüpft — der Suchraum wird erweitert, die semantische
 * Relevanzbewertung übernimmt der Agent. Leerer Suchbegriff: kein Treffer.
 */
export function matchesQuery(e: RegisterEntry, q: string): boolean {
  const terms = splitTerms(q);
  return terms.length > 0 && terms.some((t) => termMatches(e, t));
}

/** has_region der Spec: Regionsschlüssel oder Regionsname aus dem Register. */
export function hasRegion(e: RegisterEntry, region: string): boolean {
  return regionsOf(e).some((r) => r.key === region || r.name === region);
}

/** Regionsname zu einem Schlüssel/Name (region_name der Antwort). */
export function regionNameOf(e: RegisterEntry, region: string): string | undefined {
  return regionsOf(e).find((r) => r.key === region || r.name === region)?.name;
}
