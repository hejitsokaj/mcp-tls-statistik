// Werkzeug-Logik für tabellen_suchen und tabelle_abrufen —
// Regeln SearchRegister, ServeFromCache und FetchLive aus specs/tls-statistik.allium.
import { fetchPage, type FetchResult } from "./http.js";
import { fullPageExtract, parseTablePage } from "./parser.js";
import { endpointOf, findEntry, hasRegion, matchCount, regionNameOf, regionsOf, splitTerms } from "./register.js";
import type { RegisterEntry, TableDataJson, TableRow, TableType, ParseStatus } from "./types.js";
import type { TableCache } from "./cache.js";
import { config } from "./config.js";

export interface SearchHitJson {
  tabelle_id: string;
  titel: string;
  verfuegbare_regionen: Record<string, string> | null;
  url_muster: string;
}

export interface SearchResultJson {
  treffer: SearchHitJson[];
  hinweis: string;
}

/** tabellen_suchen (Regel SearchRegister): ODER-Suche mit Relevanz-Ranking.
 *  Leere Treffer sind Hinweis, kein Fehler. */
export function tabellenSuchen(
  entries: RegisterEntry[],
  thema: string,
  region?: string,
  maxHits: number = config.maxSearchHits,
): SearchResultJson {
  const terms = splitTerms(thema);
  const scored = entries
    .filter((e) => region === undefined || hasRegion(e, region))
    .map((e) => ({ e, score: matchCount(e, terms) }))
    .filter((s) => s.score > 0);
  // Beste Treffer zuerst (mehr passende Begriffe = relevanter); bei
  // Gleichstand bleibt die Registerreihenfolge erhalten (stabiles Sortieren).
  scored.sort((a, b) => b.score - a.score);
  const capped = scored.slice(0, maxHits);
  const treffer = capped.map(({ e }) => ({
    tabelle_id: e.tabelle_id,
    titel: e.titel,
    verfuegbare_regionen: e.regionen,
    url_muster: e.url_muster,
  }));

  if (treffer.length === 0) {
    if (terms.length === 0) {
      return {
        treffer,
        hinweis: "Bitte einen oder mehrere Suchbegriffe angeben. Durchsucht werden Titel, Thema und Tags des Registers.",
      };
    }
    const themen = [...new Set(entries.map((e) => e.thema).filter((t) => t !== ""))];
    const kurzeThemen = themen.slice(0, 8).join(", ") + (themen.length > 8 ? " u. a." : "");
    return {
      treffer,
      hinweis: `Keine Tabellen gefunden für „${thema}“. Durchsucht werden Titel, Thema und Tags des Registers. Versuchen Sie andere Suchbegriffe${kurzeThemen !== "" ? ` oder stöbern Sie in den verfügbaren Themen: ${kurzeThemen}` : ""}.`,
    };
  }

  let hinweis =
    "Die Daten einer Tabelle können mit dem Werkzeug tabelle_abrufen abgerufen werden (tabelle_id und für Gebietstabellen zusätzlich region angeben).";
  if (scored.length > capped.length) {
    hinweis += ` Das Ergebnis wurde auf die ${capped.length} besten Treffer begrenzt (insgesamt ${scored.length} Treffer) — bitte bei Bedarf die Suche präzisieren.`;
  }
  return { treffer, hinweis };
}

function availableRegionsHint(e: RegisterEntry): string {
  const rs = regionsOf(e);
  return rs.length > 0 ? rs.map((r) => `${r.key} (${r.name})`).join(", ") : "keine";
}

function startYear(zeitraum: string): number | null {
  const m = /(\d{4})/.exec(zeitraum);
  return m ? Number(m[1]) : null;
}

/**
 * startjahr/endjahr filtern nur die zeitraum-Dimension; ein Schuljahr zählt
 * nach seinem Startjahr. Zeilen ohne zeitraum-Dimension (z. B. Querschnitt)
 * bleiben unverändert.
 */
export function filterZeilen<T extends { dimensionen?: Record<string, string> }>(
  zeilen: T[],
  startjahr?: number,
  endjahr?: number,
): T[] {
  return zeilen.filter((z) => {
    const zeitraum = z.dimensionen?.["zeitraum"];
    if (zeitraum === undefined) return true;
    const sy = startYear(zeitraum);
    if (sy === null) return true;
    if (startjahr !== undefined && sy < startjahr) return false;
    if (endjahr !== undefined && sy > endjahr) return false;
    return true;
  });
}

function toJsonZeilen(zeilen: TableRow[]): NonNullable<TableDataJson["zeilen"]> {
  return zeilen.map((z) => {
    const werte: Record<string, number | null> = {};
    const gesperrt: string[] = [];
    for (const [column, cell] of Object.entries(z.werte)) {
      werte[column] = cell.wert;
      if (cell.gesperrt) gesperrt.push(column);
    }
    return { dimensionen: z.dimensionen, werte, gesperrt };
  });
}

function localIsoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const absOff = Math.abs(off);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(Math.floor(absOff / 60))}:${pad(absOff % 60)}`
  );
}

export type AbrufenResult = { ok: true; daten: TableDataJson } | { ok: false; fehler: string };

export interface AbrufenOptions {
  entries: RegisterEntry[];
  cache: TableCache;
  tabelle_id: string;
  region?: string;
  startjahr?: number;
  endjahr?: number;
  userContext?: string | null;
  raw?: boolean;
  fetch?: (url: string) => Promise<FetchResult>;
  now?: () => Date;
}

/** tabelle_abrufen (Regeln ServeFromCache und FetchLive). */
export async function tabelleAbrufen(opts: AbrufenOptions): Promise<AbrufenResult> {
  const {
    entries,
    cache,
    tabelle_id,
    region,
    startjahr,
    endjahr,
    userContext = config.userContext,
    raw = false,
    fetch = fetchPage,
    now = () => new Date(),
  } = opts;

  const entry = findEntry(entries, tabelle_id);
  if (!entry) {
    const beispiele = entries
      .slice(0, 5)
      .map((e) => `${e.tabelle_id} (${e.titel})`)
      .join("; ");
    return {
      ok: false,
      fehler: `Unbekannte tabelle_id „${tabelle_id}“. Im Register sind ${entries.length} Tabellen, z. B.: ${beispiele}. Nutzen Sie tabellen_suchen, um passende Tabellen zu finden.`,
    };
  }

  const endpoint = endpointOf(entry);
  if (endpoint === "portrait") {
    if (region === undefined || region === "") {
      return {
        ok: false,
        fehler: `Die Tabelle „${entry.titel}“ ist eine Gebietstabelle — bitte eine Region angeben. Verfügbare Regionen: ${availableRegionsHint(entry)}.`,
      };
    }
    if (!hasRegion(entry, region)) {
      return {
        ok: false,
        fehler: `Unbekannte Region „${region}“ für Tabelle ${entry.tabelle_id}. Verfügbare Regionen: ${availableRegionsHint(entry)}.`,
      };
    }
  } else if (region !== undefined && region !== "") {
    return {
      ok: false,
      fehler: `Die Tabelle „${entry.titel}“ ist landesweit (Endpunkt ${entry.endpunkt}) — der Parameter region ist hier nicht zulässig.`,
    };
  }

  const cacheRegion = endpoint === "portrait" ? region : null;

  // ServeFromCache: frischer Cache-Eintrag (Schlüssel aus Tabelle + Region + Nutzerkontext).
  const cached = cache.get(entry.tabelle_id, cacheRegion, userContext);
  if (cached && (!raw || cached.roh !== undefined)) {
    const zeilen = cached.zeilen ? filterZeilen(cached.zeilen, startjahr, endjahr) : cached.zeilen;
    return { ok: true, daten: { ...cached, zeilen } };
  }

  // FetchLive: URL aus dem Muster bauen, GET mit Timeout und einem Retry, dann parsen.
  let url = entry.url_muster;
  if (endpoint === "portrait") {
    if (!url.includes("{region}")) {
      return {
        ok: false,
        fehler: `Register-Eintrag ${entry.tabelle_id} hat kein {region}-Platzhalter im URL-Muster — Register prüfen.`,
      };
    }
    url = url.replace("{region}", encodeURIComponent(region!));
  }

  const res = await fetch(url);
  if (!res.ok) {
    return {
      ok: false,
      fehler: `Abruf der Seite fehlgeschlagen (${res.reason}; nach ${config.retryAttempts} Wiederholung(en)): ${url}`,
    };
  }

  const parsed = parseTablePage(res.page);
  if (!parsed) {
    // Echter Strukturbruch (Seite lädt, aber keine Tabelle auffindbar) — status fehler.
    const daten: TableDataJson = {
      tabelle_id: entry.tabelle_id,
      titel: entry.titel,
      typ: "unbekannt",
      status: "fehler",
      ...(endpoint === "portrait" ? { region: region!, region_name: regionNameOf(entry, region!) } : {}),
      hinweise: [],
      quelle: url,
      abrufdatum: localIsoDate(now()),
    };
    const fehler = `Die Seitenstruktur von ${url} hat sich geändert — keine Datentabelle auffindbar. Bitte das Register prüfen (zuletzt geprüft: ${entry.zuletzt_geprueft}).`;
    return { ok: false, fehler: `${fehler}\n${JSON.stringify(daten)}` };
  }

  const daten: TableDataJson = {
    tabelle_id: entry.tabelle_id,
    titel: entry.titel,
    typ: parsed.typ,
    status: parsed.status,
    ...(endpoint === "portrait" ? { region: region!, region_name: regionNameOf(entry, region!) } : {}),
    ...(parsed.status === "ok" ? { zeilen: toJsonZeilen(parsed.zeilen) } : { extrakt: parsed.extrakt ?? "" }),
    ...(raw ? { roh: fullPageExtract(res.page) } : {}),
    hinweise: parsed.hinweise,
    quelle: url,
    abrufdatum: localIsoDate(now()),
  };

  let hinweisText = "";
  if (parsed.status === "nicht_unterstuetzt") {
    if (parsed.typ === "matrix") {
      hinweisText =
        "Hinweis: Matrixstruktur erkannt, wird nicht konfektioniert. Die Antwort enthält den bereinigten Extrakt.";
    } else {
      hinweisText = "Hinweis: Tabellentyp nicht erkannt. Die Antwort enthält den bereinigten Extrakt.";
    }
  }

  // Cache speichert immer die ungefilterte Gesamttabelle (nur geparste, keine Strukturbrüche).
  cache.set(entry.tabelle_id, cacheRegion, userContext, daten);
  const datenFiltered: TableDataJson = {
    ...daten,
    ...(daten.zeilen ? { zeilen: filterZeilen(daten.zeilen, startjahr, endjahr) } : {}),
  };
  return {
    ok: true,
    daten: hinweisText === "" ? datenFiltered : { ...datenFiltered, hinweise: [...daten.hinweise, hinweisText] },
  };
}
