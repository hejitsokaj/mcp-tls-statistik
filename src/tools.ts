// Werkzeug-Logik für tabellen_suchen und tabelle_abrufen —
// Regeln SearchRegister, ServeFromCache und FetchLive aus specs/tls-statistik.allium.
import { fetchPage, type FetchResult } from "./http.js";
import { fullPageExtract, hatDatenzeilen, parseTablePage } from "./parser.js";
import { endpointOf, findEntry, hasRegion, matchCount, regionNameOf, regionsOf, splitTerms } from "./register.js";
import type { ParseStatus, RegisterEntry, TableDataJson, TableRow, TableType, Zeitmodus, Zeitwahl } from "./types.js";
import type { TableCache } from "./cache.js";
import { config } from "./config.js";

export interface SearchHitJson {
  tabelle_id: string;
  titel: string;
  verfuegbare_regionen: Record<string, string> | null;
  /** Regionalansicht (portrait.asp) verfügbar? (spec has_regional) */
  hat_regional: boolean;
  /** Regionalansicht mit Jahreswahl (spec regional_year_choice, AnzeigeJahr)? */
  regional_jahrwahl: boolean;
  /** Zeitmodus der sachlichen Ansicht (null = noch nicht gescannt). */
  zeitmodus: Zeitmodus | null;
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
    hat_regional: e.hat_portrait === true,
    regional_jahrwahl: e.regional_jahrwahl === true,
    zeitmodus: e.zeitwahl?.modus ?? null,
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
    "Die Daten einer Tabelle können mit dem Werkzeug tabelle_abrufen abgerufen werden (tabelle_id und für Gebietstabellen zusätzlich region angeben). Zeitliche Auflösung: Das TLS bietet dasselbe Thema oft als parallele Varianten — ID-Präfix mr/km = monatlich, vr/kv = vierteljährlich, zr/kr = jährlich. Wähle die Variante, die zur gefragten Auflösung passt; das Feld zeitmodus jedes Treffers nennt die zulässige Zeitwahl (jahr, jahr_monat, jahr_vierteljahr, keine).";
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

/**
 * nur_regionen (HonestRegionFilter): begrenzt die Zeilen einer sachlichen
 * Antwort auf die gewuenschten Regionen (Register-Schluessel oder -Namen).
 * Nur wo die Zeilen eine region-Dimension tragen; 0 Treffer sind ein
 * sprechender Fehler mit den Labels der Seite — nie ein stilles No-Op.
 */
function regionFilterAnwenden(
  entry: RegisterEntry,
  nurRegionen: string[] | undefined,
  daten: TableDataJson,
): AbrufenResult {
  if (nurRegionen === undefined || nurRegionen.length === 0) return { ok: true, daten };
  const zeilen = daten.zeilen;
  if (!zeilen) return { ok: true, daten }; // nicht_unterstuetzt: Extrakt bleibt unveraendert
  if (!zeilen.some((z) => z.dimensionen?.["region"] !== undefined)) {
    return {
      ok: false,
      fehler: `Tabelle ${entry.tabelle_id} (typ ${daten.typ}) hat keine Regionen-Dimension in ihren Zeilen — nur_regionen ist hier nicht verfügbar.`,
    };
  }
  const wanted = nurRegionen.map((r) => (regionNameOf(entry, r) ?? r).trim().toLowerCase());
  const gefiltert = zeilen.filter((z) => {
    const label = (z.dimensionen?.["region"] ?? "").trim().toLowerCase();
    if (label === "") return false;
    // Register-Name und Seiten-Label koennen sich in Praefixen unterscheiden
    // ("Landkreis Gotha" vs. "Gotha") — Match in beide Richtungen.
    return wanted.some((w) => label === w || label.includes(w) || w.includes(label));
  });
  if (gefiltert.length === 0) {
    const angebote = [...new Set(zeilen.map((z) => z.dimensionen["region"]))].slice(0, 15).join(", ");
    return {
      ok: false,
      fehler: `nur_regionen lieferte keine Zeilen für ${nurRegionen.map((r) => `„${r}“`).join(", ")} (Tabelle ${entry.tabelle_id}). Die Seite bietet die Regionen: ${angebote}.`,
    };
  }
  return { ok: true, daten: { ...daten, zeilen: gefiltert } };
}

export interface AbrufenOptions {
  entries: RegisterEntry[];
  cache: TableCache;
  tabelle_id: string;
  /** Region wählt die Regionalansicht (portrait.asp); ohne region: sachliche Ansicht. */
  region?: string;
  /** nur_regionen (sachliche Ansicht): Zeilen auf diese Regionen begrenzen
   *  (Schlüssel oder Namen). Sprechender Fehler bei region-Dimension fehlt
   *  oder 0 Treffern — nie ein stilles No-Op. */
  nurRegionen?: string[];
  /** Zeitwahl der sachlichen Ansicht (validiert gegen die Register-Zeitwahl). */
  jahr?: number;
  monat?: number;
  vierteljahr?: number;
  startjahr?: number;
  endjahr?: number;
  userContext?: string | null;
  raw?: boolean;
  fetch?: (url: string) => Promise<FetchResult>;
  now?: () => Date;
}

/** Suffix eines Zeitwahl-Codes ("2025||99" -> "99"). */
function zeitSuffix(code: string): string {
  const i = code.indexOf("||");
  return i >= 0 ? code.slice(i + 2) : code;
}

/** Jahre einer Suffix-Familie, aufsteigend und ohne Duplikate. */
function jahreMitSuffix(zw: Zeitwahl, suffix: string): string[] {
  const jahre = new Set<string>();
  for (const c of zw.codes) {
    const i = c.indexOf("||");
    if (i >= 0 && c.slice(i + 2).toLowerCase() === suffix.toLowerCase()) jahre.add(c.slice(0, i));
  }
  return [...jahre].sort();
}

/** Verfügbare Zeiträume kompakt je Suffix-Familie (für sprechende Fehler). */
function verfuegbareZeitraeume(entry: RegisterEntry): string {
  const zw = entry.zeitwahl;
  if (!zw || zw.codes.length === 0) return "unbekannt (Register ohne Zeitwahl-Daten)";
  const familien = new Map<string, string[]>();
  for (const c of zw.codes) {
    const i = c.indexOf("||");
    if (i < 0) continue;
    const jahr = c.slice(0, i);
    const sfx = c.slice(i + 2).toLowerCase();
    const list = familien.get(sfx) ?? [];
    list.push(jahr);
    familien.set(sfx, list);
  }
  return [...familien.entries()]
    .map(([sfx, jahre]) => {
      const sortiert = [...new Set(jahre)].sort();
      const v = sortiert.length <= 8 ? sortiert.join(", ") : `${sortiert[0]}–${sortiert.at(-1)} (${sortiert.length} Jahre)`;
      return `Code "${sfx}": ${v}`;
    })
    .join("; ");
}

/** Jahresliste kompakt als Spanne (für Hinweise). */
function jahresSpanne(jahre: string[]): string {
  const s = [...new Set(jahre)].sort();
  if (s.length === 0) return "unbekannt";
  if (s.length === 1) return s[0];
  return `${s[0]}–${s.at(-1)} (${s.length} Jahre)`;
}

/**
 * PeriodChoiceHint (@guarantee PeriodChoiceHint): Eine Antwort mit
 * Seiten-Default-Zeit (Aufruf ohne jahr/monat/vierteljahr) sagt das in
 * hinweise — mit den Parametern und verfügbaren Zeiträumen für eine andere
 * Wahl. Explizit gewählte Zeiten und Tabellen ohne Zeitwahl bekommen
 * keinen Hinweis (der Agent weiß, was er gewählt hat).
 */
export function periodChoiceHint(
  entry: RegisterEntry,
  opts: { regional: boolean; zeit: string | null },
): string | null {
  const { regional, zeit } = opts;
  if (zeit !== null) return null;
  if (regional) {
    if (entry.regional_jahrwahl !== true) return null;
    return `Hinweis: Diese Regionalansicht zeigt ohne jahr-Angabe nur das rollierende Standard-Fenster der Seite. Für ein bestimmtes Jahr rufe die Tabelle erneut mit region und jahr ab — verfügbar: ${jahresSpanne(entry.portrait_jahre ?? [])}.`;
  }
  const zw = entry.zeitwahl ?? null;
  if (!zw || zw.modus === "keine") return null;
  const params =
    zw.modus === "jahr" ? "jahr" : zw.modus === "jahr_monat" ? "jahr und monat" : "jahr und vierteljahr";
  const jahre = zw.codes.filter((c) => c.includes("||")).map((c) => c.slice(0, c.indexOf("||")));
  return `Hinweis: Diese Antwort zeigt den Standard-Zeitraum der Seite (Feld zeitraum). Andere Zeiträume sind über einen erneuten Abruf mit ${params} verfügbar — Jahre: ${jahresSpanne(jahre)}.`;
}

/** PeriodChoiceHint an eine servierte Antwort anfügen (Copy, nie im Cache). */
function withPeriodHint(
  entry: RegisterEntry,
  daten: TableDataJson,
  regional: boolean,
  zeit: string | null,
): TableDataJson {
  const hint = periodChoiceHint(entry, { regional, zeit });
  if (hint === null) return daten;
  return { ...daten, hinweise: [...daten.hinweise, hint] };
}

/**
 * chosen_view/zeitwahl_accepts: Auflösung von jahr/monat/vierteljahr gegen
 * die Register-Zeitwahl der Tabelle (Quelle der Wahrheit: Optionsliste der
 * Seite). null = Seiten-Default (neuester verfügbarer Zeitraum).
 */
function resolveZeitwahl(
  entry: RegisterEntry,
  p: { jahr?: number; monat?: number; vierteljahr?: number },
): { ok: true; zeit: string | null } | { ok: false; fehler: string } {
  const id = entry.tabelle_id;
  if (p.jahr === undefined && p.monat === undefined && p.vierteljahr === undefined) {
    return { ok: true, zeit: null };
  }
  const zw = entry.zeitwahl ?? null;
  if (!zw) {
    return {
      ok: false,
      fehler: `Für Tabelle ${id} liegen keine Zeitwahl-Daten im Register vor — bitte ohne jahr/monat/vierteljahr abrufen (liefert den Default-Zeitraum).`,
    };
  }
  if (zw.modus === "keine") {
    return {
      ok: false,
      fehler: `Die Tabelle ${id} bietet keine Zeitwahl (die Seite zeigt die Gesamtreihe) — bitte ohne jahr/monat/vierteljahr abrufen.`,
    };
  }
  if ((p.monat !== undefined || p.vierteljahr !== undefined) && p.jahr === undefined) {
    return { ok: false, fehler: "monat/vierteljahr erfordern zusätzlich die Angabe von jahr." };
  }
  const defaultSuffix = zw.default ? zeitSuffix(zw.default) : zw.codes[0] !== undefined ? zeitSuffix(zw.codes[0]) : null;

  if (zw.modus === "jahr") {
    if (p.monat !== undefined || p.vierteljahr !== undefined) {
      return {
        ok: false,
        fehler: `Die Tabelle ${id} wählt nur nach Jahr (Zeitmodus "jahr") — monat/vierteljahr sind hier nicht zulässig.`,
      };
    }
    const sfx = defaultSuffix;
    if (sfx === null) return { ok: false, fehler: `Die Tabelle ${id} hat keine auswertbare Zeitwahl.` };
    const zeit = `${p.jahr}||${sfx}`;
    if (!zw.codes.includes(zeit)) {
      return {
        ok: false,
        fehler: `Jahr ${p.jahr} ist für Tabelle ${id} nicht verfügbar. Verfügbar: ${jahreMitSuffix(zw, sfx).join(", ")}.`,
      };
    }
    return { ok: true, zeit };
  }

  if (zw.modus === "jahr_monat") {
    if (p.vierteljahr !== undefined) {
      return { ok: false, fehler: `Die Tabelle ${id} wählt nach Jahr und Monat (Zeitmodus "jahr_monat") — vierteljahr ist hier nicht zulässig.` };
    }
    if (p.monat === undefined) {
      return { ok: false, fehler: `Die Tabelle ${id} verlangt jahr und monat (Zeitmodus "jahr_monat").` };
    }
    if (p.monat < 1 || p.monat > 12) {
      return { ok: false, fehler: `monat muss zwischen 1 und 12 liegen (erhalten: ${p.monat}).` };
    }
    // Suffix-Familie: konkreter Monat (01–12) oder kumulativ "Januar bis Monat m" (k0–kb).
    const kumulativ = zw.codes.some((c) => /^k[0-9ab]$/i.test(zeitSuffix(c)));
    const sfx = kumulativ ? `k${"0123456789ab"[p.monat - 1]}` : String(p.monat).padStart(2, "0");
    const zeit = `${p.jahr}||${sfx}`;
    if (!zw.codes.includes(zeit)) {
      return {
        ok: false,
        fehler: `Zeitraum ${p.jahr}/${p.monat} ist für Tabelle ${id} nicht verfügbar. Verfügbar: ${verfuegbareZeitraeume(entry)}.`,
      };
    }
    return { ok: true, zeit };
  }

  // modus jahr_vierteljahr
  if (p.monat !== undefined) {
    return { ok: false, fehler: `Die Tabelle ${id} wählt nach Jahr und Vierteljahr (Zeitmodus "jahr_vierteljahr") — monat ist hier nicht zulässig.` };
  }
  if (p.vierteljahr === undefined) {
    return { ok: false, fehler: `Die Tabelle ${id} verlangt jahr und vierteljahr (Zeitmodus "jahr_vierteljahr").` };
  }
  if (p.vierteljahr < 1 || p.vierteljahr > 9) {
    return { ok: false, fehler: `vierteljahr muss zwischen 1 und 9 liegen (erhalten: ${p.vierteljahr}).` };
  }
  const zeit = `${p.jahr}||v${p.vierteljahr}`;
  if (!zw.codes.includes(zeit)) {
    return {
      ok: false,
      fehler: `Zeitraum ${p.jahr}/${p.vierteljahr}. Vierteljahr ist für Tabelle ${id} nicht verfügbar. Verfügbar: ${verfuegbareZeitraeume(entry)}.`,
    };
  }
  return { ok: true, zeit };
}

/** tabelle_abrufen (Regeln ServeFromCache und FetchLive). */
export async function tabelleAbrufen(opts: AbrufenOptions): Promise<AbrufenResult> {
  const {
    entries,
    cache,
    tabelle_id,
    region,
    nurRegionen,
    jahr,
    monat,
    vierteljahr,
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

  // Ansicht: region wählt die Regionalansicht (portrait.asp), sonst sachlich.
  // Eine angegebene, aber leere Region wird nicht stillschweigend verworfen
  // (FetchLive: view.region = null implies region = null).
  if (region !== undefined && region.trim() === "") {
    return {
      ok: false,
      fehler: `Region wurde angegeben, ist aber leer — bitte eine gültige Region (siehe tabellen_suchen) oder kein region-Argument übergeben.`,
    };
  }
  const regional = region !== undefined;

  // nur_regionen: nur in der sachlichen Ansicht (HonestRegionFilter).
  if (nurRegionen !== undefined && nurRegionen.length > 0) {
    if (regional) {
      return {
        ok: false,
        fehler: `nur_regionen ist nur in der sachlichen Ansicht (ohne region) möglich — mit region wird ohnehin genau eine Region geliefert.`,
      };
    }
    const unbekannt = nurRegionen.filter((r) => !hasRegion(entry, r) && !regionsOf(entry).some((x) => x.name.toLowerCase() === r.trim().toLowerCase()));
    if (unbekannt.length > 0) {
      return {
        ok: false,
        fehler: `Unbekannte Region(en) ${unbekannt.map((r) => `„${r}“`).join(", ")} für Tabelle ${entry.tabelle_id}. Bekannt laut Register: ${availableRegionsHint(entry)}.`,
      };
    }
  }
  if (regional) {
    if (entry.hat_portrait !== true) {
      return {
        ok: false,
        fehler: `Die Tabelle „${entry.titel}“ (${entry.tabelle_id}) hat keine Regionalansicht — bitte ohne region abrufen (sachliche Ansicht).`,
      };
    }
    if (!hasRegion(entry, region)) {
      return {
        ok: false,
        fehler: `Unbekannte Region „${region}“ für Tabelle ${entry.tabelle_id}. Verfügbare Regionen: ${availableRegionsHint(entry)}.`,
      };
    }
  }

  // Zeitwahl: sachliche Ansicht gegen die Register-Zeitwahl; Regionalansicht
  // gegen regional_jahrwahl/portrait_jahre (Seitenparameter AnzeigeJahr).
  let zeit: string | null;
  if (regional) {
    if (monat !== undefined || vierteljahr !== undefined) {
      return {
        ok: false,
        fehler: `Die Regionalansicht von Tabelle ${entry.tabelle_id} wählt nur nach Jahr — monat/vierteljahr sind hier nicht zulässig.`,
      };
    }
    if (jahr === undefined) {
      zeit = null; // rollierendes Standard-Fenster der Seite
    } else {
      if (entry.regional_jahrwahl !== true) {
        return {
          ok: false,
          fehler: `Die Regionalansicht von Tabelle ${entry.tabelle_id} bietet keine Jahreswahl (empirisch geprüft) — bitte ohne jahr abrufen (die Seite liefert ihr Standard-Fenster).`,
        };
      }
      const jahre = entry.portrait_jahre ?? [];
      if (!jahre.includes(String(jahr))) {
        return {
          ok: false,
          fehler: `Jahr ${jahr} ist für die Regionalansicht von Tabelle ${entry.tabelle_id} nicht verfügbar. Verfügbar: ${jahre.length > 0 ? jahre.join(", ") : "unbekannt"}.`,
        };
      }
      zeit = String(jahr);
    }
  } else {
    const zeitResult = resolveZeitwahl(entry, { jahr, monat, vierteljahr });
    if (!zeitResult.ok) return { ok: false, fehler: zeitResult.fehler };
    zeit = zeitResult.zeit;
  }

  const cacheRegion = regional ? region : null;

  // ServeFromCache: frischer Cache-Eintrag (Schlüssel aus Tabelle + Ansicht + Zeit + Nutzerkontext).
  const cached = cache.get(entry.tabelle_id, cacheRegion, zeit, userContext);
  if (cached && (!raw || cached.roh !== undefined)) {
    const zeilen = cached.zeilen ? filterZeilen(cached.zeilen, startjahr, endjahr) : cached.zeilen;
    return regionFilterAnwenden(
      entry,
      nurRegionen,
      withPeriodHint(entry, { ...cached, zeilen }, regional, zeit),
    );
  }

  // FetchLive: URL je Ansicht; sachlich mit gewählter Zeit (percent-kodiert).
  let url: string;
  if (regional) {
    url = `${config.baseUrl}portrait.asp?TabelleID=${encodeURIComponent(entry.tabelle_id)}&nr=${encodeURIComponent(region)}&daten=jahr`;
    if (zeit !== null) url += `&AnzeigeJahr=${encodeURIComponent(zeit)}`;
  } else {
    url = entry.url_muster;
    if (zeit !== null) {
      url += (url.includes("?") ? "&" : "?") + "zeit=" + encodeURIComponent(zeit);
    }
  }

  const res = await fetch(url);
  if (!res.ok) {
    return {
      ok: false,
      fehler: `Abruf der Seite fehlgeschlagen (${res.reason}; nach ${config.retryAttempts} Wiederholung(en)): ${url}`,
    };
  }

  const parsed = parseTablePage(res.page);
  // Kein stiller Rückfall (page_is_period_empty): Eine explizit gewählte Zeit,
  // die die Seite nicht bedient (Tabelle fehlt oder bleibt ohne Datenzeilen),
  // ist ein sprechender Fehler mit den verfügbaren Werten — nie der Default.
  // Eine Seite MIT Datenzeilen, die nur nicht konfektionierbar ist (z. B.
  // hierarchische Matrixkoepfe), ist KEIN period-empty-Fall: sie wird
  // ehrlich als nicht_unterstuetzt mit Extrakt geliefert (wie ohne Zeitwahl).
  if (zeit !== null && (!parsed || !hatDatenzeilen(res.page))) {
    const verfuegbar = regional
      ? `Jahre ${(entry.portrait_jahre ?? []).join(", ") || "unbekannt"}`
      : verfuegbareZeitraeume(entry);
    const was = regional ? `Jahreswahl „${zeit}“ (Regionalansicht)` : `Zeitwahl „${zeit}“`;
    return {
      ok: false,
      fehler: `${was} wird von Tabelle ${entry.tabelle_id} nicht geliefert (die Seite blieb ohne Daten). Verfügbar: ${verfuegbar}.`,
    };
  }
  if (!parsed) {
    // Echter Strukturbruch (Seite lädt, aber keine Tabelle auffindbar) — status fehler.
    const daten: TableDataJson = {
      tabelle_id: entry.tabelle_id,
      titel: entry.titel,
      typ: "unbekannt",
      status: "fehler",
      ...(regional ? { region: region!, region_name: regionNameOf(entry, region!) } : {}),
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
    ...(regional ? { region: region!, region_name: regionNameOf(entry, region!) } : {}),
    ...(parsed.status === "ok" ? { zeilen: toJsonZeilen(parsed.zeilen) } : { extrakt: parsed.extrakt ?? "" }),
    ...(!regional && parsed.zeitraum_label ? { zeitraum: parsed.zeitraum_label } : {}),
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
  cache.set(entry.tabelle_id, cacheRegion, zeit, userContext, daten);
  const datenFiltered: TableDataJson = {
    ...daten,
    ...(daten.zeilen ? { zeilen: filterZeilen(daten.zeilen, startjahr, endjahr) } : {}),
  };
  const final: TableDataJson =
    hinweisText === "" ? datenFiltered : { ...datenFiltered, hinweise: [...daten.hinweise, hinweisText] };
  return regionFilterAnwenden(entry, nurRegionen, withPeriodHint(entry, final, regional, zeit));
}
