// HTML-Parsing der TLS-Datentabellen — contract TablePageParser.
//
// Kernstück ist classify() (Ä1 der Delta-Spec): deterministische,
// geordnete Typerkennung, die nie rät. Konfektionierte Typen
// (zeitreihe, querschnitt, blocktabelle) liefern zeilen mit generischen
// dimensionen; matrix und unbekannt werden ehrlich mit status
// nicht_unterstuetzt und einem bereinigten Markdown-Extrakt geliefert —
// kein stiller Informationsverlust (Ä4, Ä6). null nur bei echtem
// Strukturbruch (Seite lädt, aber keine Tabellenstruktur auffindbar).
//
// Selektionsregel „Tabellen der Seite": <table class="table_db">;
// versteckte Zellen (class ~ 'keinDruck'/'javascriptB') werden überall
// übergangen; Skript-/Auswahlsteuerungen entfallen im Extrakt.
import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import type { Element } from "domhandler";
import type { HtmlPage, ParsedTable, TableRow, TableType } from "./types.js";

/* ------------------------------------------------------------------ */
/* Label-Hygiene (Ä5)                                                  */
/* ------------------------------------------------------------------ */

/** Silbentrenn-Artefakte rückgängig: „Auslands- gäste" → „Auslandsgäste" (nur Buchstaben, nie „5 - 10"). */
export function deHyphenate(label: string): string {
  return label.replace(/(\p{L})- (?=\p{L})/gu, "$1").replace(/(\p{L})\u00AD(?=\p{L})/gu, "$1");
}

/**
 * Zelltext: <br> wird zu Leerzeichen, versteckte Elemente (keinDruck,
 * javascriptB, script, noscript) entfallen, NBSP/Whitespace normalisiert.
 * Silbentrennung wird NICHT verändert — das macht cleanLabel nur bei
 * konfektionierten Labels und Dimensionswerten.
 */
function cellText($: CheerioAPI, cell: Element): string {
  const html = $(cell).clone().find("script, noscript, .keinDruck, .javascriptB").remove().end().html() ?? "";
  const text = cheerio.load(`<div>${html.replace(/<br\s*\/?>/gi, " ")}</div>`)("div").text();
  return text.replace(/\u00a0|\u202f/g, " ").replace(/\s+/g, " ").trim();
}

/** Konfektioniertes Label/Dimensionswert: Hygiene gemäß Ä5 (Trenn-Artefakte rückgängig, NBSP → Leerzeichen). */
function cleanLabel(raw: string): string {
  return deHyphenate(raw.replace(/\u00a0|\u202f/g, " ").replace(/\s+/g, " ").trim());
}

/** Zahlen: Tausenderpunkte/-läckchen (NBSP) entfernen; Dezimalkomma → Punkt. */
export function normalizeNumber(raw: string): { wert: number | null; gesperrt: boolean } {
  const t = raw.replace(/[\u00a0\u202f\u2009\s]/g, "").trim();
  if (t === "-" || t === "" || t === ".") return { wert: null, gesperrt: true };
  let s = t;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/\./g, "");
  const n = Number(s);
  if (Number.isFinite(n)) return { wert: n, gesperrt: false };
  // Unerwartete Zellinhalte (z. B. „X") werden wie gesperrte Werte geliefert.
  return { wert: null, gesperrt: true };
}

/** Zeitschlüssel: Jahr oder Schuljahr (auch mit Präfix „Schuljahr"). */
export function isTimeKey(raw: string): boolean {
  const t = raw.replace(/\u00a0/g, " ").trim().replace(/^Schuljahr\s+/i, "");
  return (
    /^\d{4}$/.test(t) ||
    /^\d{4}\/\d{2,4}$/.test(t) ||
    /^\d{1,2}\.\s*(Vierteljahr|Quartal|Halbjahr)\s+\d{4}$/.test(t) ||
    /^(Jan|Feb|Mär|Mrz|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)[a-zä]*\.?\s+\d{4}$/.test(t)
  );
}

/**
 * Summen-/Teilsummen-Label der Seite (spec SumRowsPreserved): Zeilen im
 * Zeilen-Layout (erste Spalte) bzw. Spalten im transponierten Layout (Kopf),
 * die klar als Summe markiert sind. Normierungs-Zeichen (&nbsp;) sind in
 * cellText bereits entfernt. Vorschnitten gegen die Klassifikation:
 * In Querschnitt-Tabellen (keine Zeitschlüssel) bleibt eine "Insgesamt"-
 * Zeile eine ganz normale Regionszeile.
 */
export function isSummenLabel(raw: string): boolean {
  return /^\s*(insgesamt|summe|zusammen|gesamt)\b/i.test(raw);
}

/**
 * Vollsdatum-Zelle (HonestClassification Regel 4-Guard): Kopfzellen wie
 * „3. Mai 2008“ / „3. Nov 2008“ / „03.05.2008“ sind Stichtags-Perioden,
 * aber keine isTimeKey-Zeitschlüssel. Eine erste Spalte mit Textwerten
 * (Merkmalen wie „Milchkühe“) darf deshalb nie als querschnitt-Region
 * gelesen werden (zr000501 via Portrait-Zeitreihe: Fehlkonfektion mit
 * region „Milchkühe“) — solche Seiten sind ehrlich unbekannt.
 */
export function isDateCell(raw: string): boolean {
  const t = raw.replace(/ /g, " ").trim();
  return (
    /^\d{1,2}\.\s*(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|jan|feb|mär|apr|jun|jul|aug|sep|okt|nov|dez)\.?\s*\d{4}$/i.test(t) ||
    /^\d{1,2}\.\s*\d{1,2}\.\s*\d{4}$/.test(t)
  );
}

/** Zeiträume normalisieren; Schuljahre wie „1994/95" bleiben String. */
export function normalizePeriod(raw: string): string {
  const t = raw.replace(/\u00a0/g, " ").trim().replace(/^Schuljahr\s+/i, "");
  const m = /^(\d{4})\s*\/\s*(\d{4})$/.exec(t);
  if (m) return `${m[1]}/${m[2].slice(2)}`;
  return t;
}

/** Zahlformat einer Kopfzelle (Ä1 Regel 1): Tausendertrenner-Zahl oder „X". */
function isNumberFormat(raw: string): boolean {
  const t = raw.replace(/\u00a0|\u202f/g, " ").trim();
  if (t === "X") return true;
  return /^\d{1,3}([. ]\d{3})+(,\d+)?$/.test(t);
}

function isHidden(cell: Element): boolean {
  const cls = cell.attribs?.["class"] ?? "";
  return cls.includes("keinDruck") || cls.includes("javascriptB");
}

/* ------------------------------------------------------------------ */
/* Strukturzerlegung                                                   */
/* ------------------------------------------------------------------ */

interface VisibleRow {
  cells: Element[];
}

function visibleRows($table: cheerio.Cheerio<Element>, $: CheerioAPI): VisibleRow[] {
  const rows: VisibleRow[] = [];
  $table.find("tr").each((_, tr) => {
    const cells: Element[] = [];
    $(tr).children("td,th").each((__, cell) => {
      if (!isHidden(cell as Element)) cells.push(cell as Element);
    });
    rows.push({ cells });
  });
  return rows;
}

/** thead (oder ersatzweise die Kopfzeilen) zu Spaltenbeschriftungen abflachen; Einheiten-Zeile ignorieren. */
function flattenHead($table: cheerio.Cheerio<Element>, $: CheerioAPI): { labels: string[]; headTrs: Set<Element> } | null {
  const headTrs = new Set<Element>($table.find("thead tr").toArray() as Element[]);
  let sourceRows: Element[];
  if (headTrs.size > 0) {
    sourceRows = [...headTrs];
  } else {
    // thead-lose Seiten (portrait): Kopfzeile = Zeile mit ≥2 Zeitschlüsseln.
    const all = $table.find("tr").toArray();
    const candidate = all.find((tr) => {
      return $(tr).children("td,th").filter((_, c) => !isHidden(c as Element) && isTimeKey(cellText($, c as Element))).length >= 2;
    });
    if (candidate) {
      sourceRows = [candidate as Element];
      headTrs.add(candidate as Element);
    } else {
      // thead-lose Seiten mit Hierarchiekopf und Zeitzeilen im Body (z. B.
      // mr000701 abgeschlossener Jahre): Alle mehrzelligen Zeilen VOR der
      // ersten Zeit-/Summenzeile sind Kopfzeilen (inkl. Einheitenzeile).
      // Einzellige Blocklabel-Zeilen bleiben im Body (Blocktabellen).
      const firstDataIdx = all.findIndex((tr) => {
        const cells = $(tr).children("td,th").filter((_, c) => !isHidden(c as Element));
        if (cells.length === 0) return false;
        const first = cellText($, cells[0] as Element);
        return isTimeKey(first) || isSummenLabel(first);
      });
      if (firstDataIdx <= 0) return null;
      sourceRows = all
        .slice(0, firstDataIdx)
        .filter((tr) => $(tr).children("td,th").filter((_, c) => !isHidden(c as Element)).length >= 2) as Element[];
      if (sourceRows.length === 0) return null;
      for (const tr of sourceRows) headTrs.add(tr);
    }
  }
  const occupied = new Map<string, string>();
  let maxCol = 0;
  sourceRows.forEach((tr, r) => {
    let c = 0;
    $(tr).children("th,td").each((_, cell) => {
      if (isHidden(cell as Element)) return;
      while (occupied.has(`${r},${c}`)) c++;
      const el = $(cell);
      const cs = Number(el.attr("colspan") ?? 1);
      const rs = Number(el.attr("rowspan") ?? 1);
      const text = cellText($, cell as Element);
      for (let i = 0; i < cs; i++) for (let j = 0; j < rs; j++) occupied.set(`${r + j},${c + i}`, text);
      c += cs;
      maxCol = Math.max(maxCol, c);
    });
  });
  const nRows = sourceRows.length;
  const textAt = (r: number, c: number): string | undefined => {
    const t = occupied.get(`${r},${c}`);
    return t && t.trim() ? t.trim() : undefined;
  };
  // Einheiten-Zeile: letzte Kopfzeile mit einheitlichem Text über allen Wertspalten.
  let lastLabelRow = nRows - 1;
  if (nRows >= 2) {
    const lastTexts = new Set<string>();
    let any = false;
    for (let c = 1; c < maxCol; c++) {
      const t = textAt(nRows - 1, c);
      if (t) {
        lastTexts.add(t);
        any = true;
      }
    }
    if (any && lastTexts.size === 1) lastLabelRow = nRows - 2;
  }
  const labels: string[] = [];
  for (let c = 0; c < maxCol; c++) {
    const parts: string[] = [];
    for (let r = 0; r <= lastLabelRow; r++) {
      const t = textAt(r, c);
      if (t && !parts.includes(t)) parts.push(t);
    }
    labels.push(parts.join(" "));
  }
  return { labels, headTrs };
}

interface BodyRow {
  tr: Element | null;
  cells: Element[];
  texts: string[];
}

interface TableStructure {
  labels: string[]; // Spaltenbeschriftungen (inkl. erster Spalte)
  headTrs: Set<Element>;
  headTimeCells: string[]; // Zeitschlüssel-Zellen in Kopfzeilen
  headValueCells: { text: string; isSum: boolean }[]; // Zeit- ODER Summen-Zellen, in Dokumentordnung (transponiert: Perioden + Summenspalten)
  headDateCells: number; // Vollsdatum-Zellen („3. Mai 2008“) — Regel-4-Guard (HonestClassification)
  headHasNumberFormat: boolean;
  blockLabelRows: { tr: Element | null; label: string }[];
  dataRows: BodyRow[]; // Zeilen mit Zahlen in Wertspalten
  allLabelableRows: BodyRow[]; // alles außer Kopfzeilen
}

function analyze($table: cheerio.Cheerio<Element>, $: CheerioAPI): TableStructure | null {
  const head = flattenHead($table, $);
  const rows = visibleRows($table, $);
  if (rows.length === 0) return null;

  const headTrs = head?.headTrs ?? new Set<Element>();
  const headTimeCells: string[] = [];
  const headValueCells: { text: string; isSum: boolean }[] = [];
  let headHasNumberFormat = false;
  let headDateCells = 0;
  for (const tr of headTrs) {
    $(tr).children("th,td").each((_, cell) => {
      if (isHidden(cell as Element)) return;
      const t = cellText($, cell as Element);
      if (isTimeKey(t)) headTimeCells.push(t);
      if (isTimeKey(t) || isSummenLabel(t)) headValueCells.push({ text: t, isSum: !isTimeKey(t) });
      if (isNumberFormat(t)) headHasNumberFormat = true;
      if (isDateCell(t)) headDateCells++;
    });
  }

  const blockLabelRows: { tr: Element | null; label: string }[] = [];
  const candidates: BodyRow[] = [];
  for (const row of rows) {
    const tr = rowTr(row);
    if (tr && headTrs.has(tr)) continue;
    if (row.cells.length === 0) continue;
    const texts = row.cells.map((c) => cellText($, c));
    candidates.push({ tr, cells: row.cells, texts });
  }

  const dataRows = candidates.filter((r) =>
    r.texts.slice(1).some((t) => t !== "" && /[0-9]/.test(t)),
  );
  // Blocklabel-Zeile: einzelne Zelle über die ganze Breite, ohne Zahlen.
  const blockLabelRowsFiltered = candidates.filter((r) => {
    if (r.cells.length !== 1) return false;
    const colspan = Number($(r.cells[0]).attr("colspan") ?? 1);
    const label = r.texts[0];
    return colspan >= 2 && label !== "" && !/\d/.test(label);
  });
  for (const r of blockLabelRowsFiltered) blockLabelRows.push({ tr: r.tr, label: cleanLabel(r.texts[0]) });

  return {
    labels: head?.labels ?? [],
    headTrs,
    headTimeCells,
    headValueCells,
    headHasNumberFormat,
    headDateCells,
    blockLabelRows,
    dataRows,
    allLabelableRows: candidates,
  };
}

function rowTr(row: VisibleRow): Element | null {
  // Zellen liegen unterhalb ihres tr; cheerio .parent() liefert das tr.
  const tr = row.cells[0]?.parent ?? null;
  return tr as Element | null;
}

/* ------------------------------------------------------------------ */
/* classify() — Ä1, geordnet, ohne Raten                               */
/* ------------------------------------------------------------------ */

export function classify(s: TableStructure): TableType {
  const col0Texts = s.dataRows.map((r) => r.texts[0] ?? "");
  const col0TimeKeys = col0Texts.filter((t) => isTimeKey(t));
  const col0Unique = new Set(col0Texts.map((t) => t)).size === col0Texts.length;

  // Regel 1: Zahlformate im Kopf oder zwei Zeit-Dimensionen (Kopf und erste Spalte) → matrix.
  if (s.headHasNumberFormat) return "matrix";
  if (s.headTimeCells.length >= 2 && col0TimeKeys.length >= 2) return "matrix";

  // Regel 2a: transponierte Zeitreihe — Kopf mit ≥2 Zeit-/Summenspalten (davon
  // ≥1 echter Zeitschlüssel), erste Spalte ohne Zeitschlüssel, Perioden eindeutig.
  // Summenspalten (spec SumRowsPreserved) brechen die Klassifikation nicht —
  // sie zählen als Perioden mit und werden mit Label 1:1 übernommen.
  const headPeriods = s.headValueCells.map((v) => (v.isSum ? cleanLabel(v.text) : normalizePeriod(v.text)));
  const headPeriodsUnique = new Set(headPeriods).size === headPeriods.length;
  if (
    s.headValueCells.length >= 2 &&
    s.headTimeCells.length >= 1 &&
    col0TimeKeys.length === 0 &&
    headPeriodsUnique
  ) {
    return "zeitreihe";
  }

  // Regel 2b: Zeitschlüssel in der ersten Spalte, eindeutig, keine Duplikate → zeitreihe.
  // Summenzeilen (spec SumRowsPreserved): klar markierte Summen-/Teilsummenzeilen
  // brechen die Klassifikation nicht — sie werden als Zeilen mit Label 1:1 übernommen.
  const col0Passable = col0Texts.filter((t) => isTimeKey(t) || isSummenLabel(t));
  if (
    col0Passable.length === col0Texts.length &&
    col0TimeKeys.length >= 1 &&
    col0Texts.length > 0 &&
    col0Unique
  ) {
    return "zeitreihe";
  }

  // Regel 3: Zeitschlüssel mit Duplikaten plus Blocklabel-Zeilen → blocktabelle.
  if (col0TimeKeys.length >= 2 && !col0Unique && s.blockLabelRows.length > 0) return "blocktabelle";

  // Regel 4: keine Zeitschlüssel, aber Textwerte (Regionen/Gemeinden) in der ersten Spalte, Kopf mit Merkmalen.
  // Guard (HonestClassification): Vollsdatum-Zellen im Kopf („3. Mai 2008“,
  // Stichtagsraster wie zr000501) sind Perioden, keine Merkmals-Spalten —
  // eine Region-Konfektion würde Dimensionen erfinden („region: Milchkühe“).
  const col0TextValues = col0Texts.filter((t) => /\p{L}/u.test(t));
  if (
    col0TimeKeys.length === 0 &&
    col0TextValues.length >= 2 &&
    col0TextValues.length === col0Texts.length &&
    s.labels.length >= 2 &&
    s.headDateCells < 2
  ) {
    return "querschnitt";
  }

  // Regel 5: sonst ehrlich unbekannt — auch Duplikat-Zeitschlüssel ohne Blocklabels (Ä6).
  return "unbekannt";
}

/* ------------------------------------------------------------------ */
/* Konfektionierung                                                    */
/* ------------------------------------------------------------------ */

function uniqueLabel(labels: Set<string>, base: string): string {
  if (!labels.has(base)) {
    labels.add(base);
    return base;
  }
  let i = 2;
  while (labels.has(`${base} (${i})`)) i++;
  const l = `${base} (${i})`;
  labels.add(l);
  return l;
}

function buildRowWerte(texts: string[], labels: string[]): TableRow["werte"] {
  const seen = new Set<string>();
  const werte: TableRow["werte"] = {};
  for (let i = 1; i < labels.length && i < texts.length; i++) {
    const label = uniqueLabel(seen, cleanLabel(labels[i]));
    werte[label] = normalizeNumber(texts[i]);
  }
  return werte;
}

function konfektioniereZeitreihe(s: TableStructure): TableRow[] | null {
  if (
    s.headValueCells.length >= 2 &&
    s.headTimeCells.length >= 1 &&
    s.dataRows.every((r) => !isTimeKey(r.texts[0] ?? ""))
  ) {
    // Transponiert (portrait): Spalten = Zeiträume, Zeilen = Merkmale.
    // Kopfzeile = die Zeile mit den Zeitschlüsseln (aus flattenHead ersatzweise erkannt).
    // Summenspalten (spec SumRowsPreserved) zählen als Perioden mit — verhindert
    // stilles Um-Eine-verschobene Ausrichtung und erhält die Summenspalte 1:1.
    const periods = s.headValueCells.map((v) => (v.isSum ? cleanLabel(v.text) : normalizePeriod(v.text)));
    const merkmale: { label: string; texts: string[] }[] = [];
    for (const r of s.allLabelableRows) {
      if (r.texts.length < periods.length + 2) continue;
      const merkmal = cleanLabel(r.texts[r.texts.length - periods.length - 2]);
      if (!merkmal) continue;
      // UnitsPreserved: transponierte Layouts (Regionalansicht) tragen die
      // Einheit in einer eigenen Zelle direkt hinter dem Merkmal. Sie wird
      // an das Label gehängt ("Männer Personen" vs. "Männer %"), damit
      // gleiche Merkmalsnamen mit unterschiedlicher Einheit sich nicht
      // überschreiben. Guard: Einheiten enthalten nie Ziffern und sind kurz.
      const einheitRaw = cleanLabel(r.texts[r.texts.length - periods.length - 1] ?? "");
      const einheit = einheitRaw !== "" && !/\d/.test(einheitRaw) && einheitRaw.length <= 24 ? einheitRaw : "";
      const label = einheit !== "" && einheit !== merkmal ? `${merkmal} ${einheit}` : merkmal;
      merkmale.push({ label, texts: r.texts.slice(-periods.length) });
    }
    if (merkmale.length === 0) return null;
    return periods.map((zeitraum, i) => {
      const werte: TableRow["werte"] = {};
      for (const m of merkmale) werte[m.label] = normalizeNumber(m.texts[i]);
      return { dimensionen: { zeitraum }, werte };
    });
  }
  // Zeilen-Layout: erste Spalte = Zeitschlüssel; Summenzeilen mit Label 1:1.
  const rows: TableRow[] = [];
  for (const r of s.dataRows) {
    const first = r.texts[0] ?? "";
    const isSum = !isTimeKey(first) && isSummenLabel(first);
    if (!isTimeKey(first) && !isSum) continue;
    const werte = buildRowWerte(r.texts, s.labels);
    if (Object.keys(werte).length === 0) continue;
    rows.push({
      dimensionen: { zeitraum: isSum ? cleanLabel(first) : normalizePeriod(first) },
      werte,
    });
  }
  return rows.length > 0 ? rows : null;
}

function konfektioniereBlocktabelle(s: TableStructure): TableRow[] | null {
  const blockByTr = new Map<Element, string>();
  for (const b of s.blockLabelRows) if (b.tr) blockByTr.set(b.tr, b.label);
  // Reihenfolge aller Zeilen beachten: Blocklabel gilt ab seiner Zeile.
  const orderedRows = [...s.allLabelableRows].filter((r) => r.tr !== null);
  let currentBlock: string | null = null;
  const rows: TableRow[] = [];
  for (const r of orderedRows) {
    const blockLabel = r.tr ? blockByTr.get(r.tr) : undefined;
    if (blockLabel !== undefined) {
      currentBlock = blockLabel;
      continue;
    }
    if (!isTimeKey(r.texts[0] ?? "")) continue;
    const werte = buildRowWerte(r.texts, s.labels);
    if (Object.keys(werte).length === 0) continue;
    const dimensionen: Record<string, string> = { zeitraum: normalizePeriod(r.texts[0]) };
    if (currentBlock !== null) dimensionen.block = currentBlock;
    rows.push({ dimensionen, werte });
  }
  return rows.length > 0 ? rows : null;
}

function konfektioniereQuerschnitt(s: TableStructure): TableRow[] | null {
  const rows: TableRow[] = [];
  for (const r of s.dataRows) {
    const region = cleanLabel(r.texts[0] ?? "");
    if (!region || /\d/.test(region)) continue; // Unter-Steuerzeilen ohne Regionsnamen überspringen
    const werte = buildRowWerte(r.texts, s.labels);
    if (Object.keys(werte).length === 0) continue;
    rows.push({ dimensionen: { region }, werte });
  }
  return rows.length > 0 ? rows : null;
}

/* ------------------------------------------------------------------ */
/* Extrakt (Ä4) — Worte 1:1, nur Seitentabellen, keine Navigation      */
/* ------------------------------------------------------------------ */

function markdownRows($table: cheerio.Cheerio<Element>, $: CheerioAPI): string[] {
  const out: string[] = [];
  let separatorPending = false;
  $table.find("tr").each((_, tr) => {
    const cells: Element[] = [];
    $(tr).children("td,th").each((__, cell) => {
      if (!isHidden(cell as Element)) cells.push(cell as Element);
    });
    if (cells.length === 0) return;
    const texts = cells.map((c) => cellText($, c));
    if (texts.every((t) => t === "")) return;
    // Blocklabel-Zeile: einzelne Zelle über die ganze Breite → Zwischenüberschrift.
    const colspan = Number($(cells[0]).attr("colspan") ?? 1);
    if (cells.length === 1 && colspan >= 2 && texts[0] !== "" && !/\d/.test(texts[0])) {
      out.push(`**${texts[0]}**`);
      separatorPending = false;
      return;
    }
    out.push(`| ${texts.join(" | ")} |`);
    if (!separatorPending) {
      out.push(`|${texts.map(() => " --- ").join("|")}|`);
      separatorPending = true;
    }
  });
  return out;
}

/** Bereinigter Extrakt der (ersten) Datentabelle der Seite. */
export function buildExtract($table: cheerio.Cheerio<Element>, $: CheerioAPI): string {
  return markdownRows($table, $).join("\n");
}

/** Vollständiger Seitenextrakt (raw): alle Tabellen der Seite. */
export function fullPageExtract(page: HtmlPage): string {
  const $ = cheerio.load(page.content);
  return $("table.table_db").toArray().map((t) => buildExtract($(t), $)).join("\n\n");
}

/* ------------------------------------------------------------------ */
/* parse_data_table                                                     */
/* ------------------------------------------------------------------ */

/** Fußnoten und Erläuterungsblöcke (class 'mini', <br>-getrennt) als hinweise. */
export function extractHinweise($: CheerioAPI): string[] {
  const hinweise: string[] = [];
  $("p.mini, div.mini").each((_, el) => {
    const html = $(el).html() ?? "";
    for (const part of html.split(/<br\s*\/?>/i)) {
      const text = cheerio.load(`<div>${part}</div>`)("div").text().replace(/\u00a0/g, " ").trim();
      if (text) hinweise.push(text);
    }
  });
  return hinweise;
}

/**
 * extractSelectedPeriod: der selected-Marker der Zeitwahlleiste (Invariante
 * PeriodMarker der Spec). Wert und Anzeige-Label kommen 1:1 aus der Seite;
 * die Options stehen teils in document.write-Strings, deshalb wird das Label
 * am Write-String-Rand gesäubert. Ohne Marker (Gesamtreihen, Regionalansicht):
 * null.
 */
/**
 * hatDatenzeilen (spec page_is_period_empty): true, wenn irgendeine
 * table_db der Seite mindestens eine Zeile mit einer Datenzelle (Ziffer
 * hinter der ersten Zelle) enthält. Leerhüllen (bekanntes exaktes
 * Byte-Bild ohne Werte) liefern false. Entscheidend für den Unterschied
 * zwischen "explizit gewählte Zeit, die die Quelle nicht bedient" (Fehler)
 * und "Seite mit Daten, aber nicht konfektionierbar" (ehrlicher Extrakt).
 */
export function hatDatenzeilen(page: HtmlPage): boolean {
  const $ = cheerio.load(page.content);
  for (const table of $("table.table_db").toArray()) {
    const zeilen = $(table).find("tr").toArray();
    const mitDaten = zeilen.some((tr) => {
      const cells = $(tr).children("td").toArray();
      return cells.length >= 2 && cells.slice(1).some((c) => /\d/.test($(c).text()));
    });
    if (mitDaten) return true;
  }
  return false;
}

export function extractSelectedPeriod(html: string): { value: string; label: string } | null {
  const muster = [
    /<option[^>]*value=["']([^"']*)["'][^>]*\bselected\b[^>]*>([\s\S]*?)<\/option>/gi,
    /<option[^>]*\bselected\b[^>]*value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi,
  ];
  for (const re of muster) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const value = m[1];
      if (!value.includes("||")) continue;
      // Label: bis zum Ende des document.write-Strings, Tags/Entities raus.
      let label = m[2].split('");')[0];
      label = label.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
      label = label.replace(/\s+/g, " ").trim();
      return { value, label };
    }
  }
  return null;
}

/**
 * parseTablePage: klassifiziert und konfektioniert oder liefert den ehrlichen
 * Extrakt. null nur bei echtem Strukturbruch (keine verwertbare Tabellenstruktur);
 * scheitert die Konfektionierung einer gefundenen Tabelle, ist das kein
 * Strukturbruch, sondern unbekannt + Extrakt (s. Spec, parse_data_table).
 */
export function parseTablePage(page: HtmlPage): ParsedTable | null {
  const $ = cheerio.load(page.content);
  const marker = extractSelectedPeriod(page.content);
  let fallback: ParsedTable | null = null;
  for (const table of $("table.table_db").toArray()) {
    const $table = $(table);
    const s = analyze($table, $);
    if (!s) continue;
    const typ = classify(s);
    const hinweise = extractHinweise($);
    if (typ === "zeitreihe") {
      const zeilen = konfektioniereZeitreihe(s);
      if (zeilen) return { typ, status: "ok", zeilen, extrakt: null, hinweise, zeitraum_wert: marker?.value ?? null, zeitraum_label: marker?.label ?? null };
    } else if (typ === "blocktabelle") {
      const zeilen = konfektioniereBlocktabelle(s);
      if (zeilen) return { typ, status: "ok", zeilen, extrakt: null, hinweise, zeitraum_wert: marker?.value ?? null, zeitraum_label: marker?.label ?? null };
    } else if (typ === "querschnitt") {
      const zeilen = konfektioniereQuerschnitt(s);
      if (zeilen) return { typ, status: "ok", zeilen, extrakt: null, hinweise, zeitraum_wert: marker?.value ?? null, zeitraum_label: marker?.label ?? null };
    }
    // matrix, unbekannt — oder gescheiterte Konfektionierung: ehrlicher
    // Extrakt, kein zeilen-Output, kein Strukturbruch.
    if (fallback === null) {
      const extrakt = buildExtract($table, $);
      if (extrakt !== "") {
        fallback = {
          typ: typ === "matrix" ? "matrix" : "unbekannt",
          status: "nicht_unterstuetzt",
          zeilen: [],
          extrakt,
          hinweise,
          zeitraum_wert: marker?.value ?? null,
          zeitraum_label: marker?.label ?? null,
        };
      }
    }
  }
  return fallback;
}
