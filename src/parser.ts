// HTML-Parsing der TLS-Datentabellen — contract TablePageParser.
//
// Selektionsregel „Datentabelle" (gegen die Fixtures entwickelt):
//   Die Datentabelle ist das <table class="table_db">, dessen Zeilen bzw.
//   Spalten Zeitraum-Zellen enthalten (Jahr, "Schuljahr YYYY/YYYY", YYYY).
//   Versteckte Zellen (class ~ 'keinDruck' oder 'javascriptB') werden
//   übergangen. Zwei Layouts (beide verifiziert, siehe README):
//     - portrait.asp:   transponiert — Spalten = Zeiträume, Zeilen = Merkmale.
//     - TabAnzeige.asp: Zeilen = Zeiträume, Kopf = Merkmale (mehrzeilig mit
//                       colspan/rowspan; eine abschließende Einheiten-Zeile
//                       (einheitlicher Text über allen Wertspalten) wird nicht
//                       Teil der Spaltenbeschriftung).
// Spaltenbeschriftungen werden 1:1 aus dem Tabellenkopf übernommen.
import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import type { Element } from "domhandler";
import type { CellValue, HtmlPage, ParsedTable, TableRow } from "./types.js";

/** Tausendertrennzeichen (NBSP, schmales NBSP, schmales Leerzeichen, Punkt) entfernen; Dezimalkomma → Punkt. */
export function normalizeNumber(raw: string): CellValue {
  const t = raw.replace(/[\u00a0\u202f\u2009\s]/g, "").trim();
  if (t === "-" || t === "") return { wert: null, gesperrt: true };
  if (t === ".") return { wert: null, gesperrt: true };
  let s = t;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/\./g, "");
  const n = Number(s);
  if (Number.isFinite(n)) return { wert: n, gesperrt: false };
  // Unerwartete Zellinhalte werden wie gesperrte Werte geliefert (dokumentiert).
  return { wert: null, gesperrt: true };
}

/** Zeiträume normalisieren; Schuljahre wie "1994/95" bleiben String. */
export function normalizePeriod(raw: string): string {
  const t = raw.replace(/\u00a0/g, " ").trim().replace(/^Schuljahr\s+/i, "");
  const m = /^(\d{4})\s*\/\s*(\d{4})$/.exec(t);
  if (m) return `${m[1]}/${m[2].slice(2)}`;
  return t;
}

function periodLike(raw: string): boolean {
  const t = raw.replace(/\u00a0/g, " ").trim();
  return (
    /^\d{4}$/.test(t) ||
    /^\d{4}\/\d{2,4}$/.test(t) ||
    /^Schuljahr\s+\d{4}\/\d{2,4}$/i.test(t)
  );
}

function isHidden(cell: Element): boolean {
  const cls = cell.attribs?.["class"] ?? "";
  return cls.includes("keinDruck") || cls.includes("javascriptB");
}

function cellText($: CheerioAPI, cell: Element): string {
  // <br> in Beschriftungen wird zu Leerzeichen („Einwohner<br>je km²“),
  // sonst wäre das Label zusammengewachsen; Whitespaces normalisieren.
  const html = ($(cell).html() ?? "").replace(/<br\s*\/?>/gi, " ");
  const text = cheerio.load(`<div>${html}</div>`)("div").text();
  return text.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

interface VisibleRow {
  cells: Element[];
}

function visibleRows($table: cheerio.Cheerio<Element>, $: CheerioAPI): VisibleRow[] {
  const rows: VisibleRow[] = [];
  $table.find("tr").each((_, tr) => {
    const cells: Element[] = [];
    $(tr).children("td,th").each((__, cell) => {
      if (!isHidden(cell)) cells.push(cell);
    });
    rows.push({ cells });
  });
  return rows;
}

/** Transponiertes Layout (portrait.asp): Spalten = Zeiträume, Zeilen = Merkmale.
 *  Die Merkmalsspalte ist gruppiert (rowspan-Überschriften wie „Absolventen/…“,
 *  „davon“), daher liegt das eigentliche Label als vorletzte Zelle vor den
 *  Werten; die Werte sind immer die letzten N Zellen (N = Anzahl Zeiträume). */
function parseTransposed(rows: VisibleRow[], $: CheerioAPI): ParsedTable | null {
  const header = rows.find((r) => r.cells.filter((c) => periodLike(cellText($, c))).length >= 2);
  if (!header) return null;
  const periods = header.cells.filter((c) => periodLike(cellText($, c))).map((c) => normalizePeriod(cellText($, c)));
  const n = periods.length;
  const merkmale: Array<{ label: string; values: string[] }> = [];
  for (const row of rows) {
    if (row === header) continue;
    if (row.cells.length < n + 2) continue; // Titel-/Hinweiszeile o.ä.
    const label = cellText($, row.cells[row.cells.length - n - 2]);
    if (!label) continue;
    const values = row.cells.slice(-n).map((c) => cellText($, c));
    merkmale.push({ label, values });
  }
  if (merkmale.length === 0) return null;
  const zeilen: TableRow[] = periods.map((zeitraum, i) => {
    const werte: TableRow["werte"] = {};
    for (const m of merkmale) werte[m.label] = normalizeNumber(m.values[i]);
    return { zeitraum, werte };
  });
  return { zeilen, hinweise: [] };
}

/** thead zu Spaltenbeschriftungen abflachen (colspan/rowspan auflösen, Einheiten-Zeile ignorieren). */
function flattenHead($table: cheerio.Cheerio<Element>, $: CheerioAPI): string[] | null {
  const headRows = $table.find("thead tr").toArray() as Element[];
  if (headRows.length === 0) return null;
  const occupied = new Map<string, string>();
  let maxCol = 0;
  headRows.forEach((tr, r) => {
    let c = 0;
    $(tr).children("th,td").each((__, cell) => {
      if (isHidden(cell as Element)) return;
      while (occupied.has(`${r},${c}`)) c++;
      const el = $(cell);
      const cs = Number(el.attr("colspan") ?? 1);
      const rs = Number(el.attr("rowspan") ?? 1);
      const text = cellText($, cell as Element);
      for (let i = 0; i < cs; i++) {
        for (let j = 0; j < rs; j++) {
          occupied.set(`${r + j},${c + i}`, text);
        }
      }
      c += cs;
      maxCol = Math.max(maxCol, c);
    });
  });
  const nRows = headRows.length;
  const textAt = (r: number, c: number): string | undefined => {
    const t = occupied.get(`${r},${c}`);
    return t && t.trim() ? t.trim() : undefined;
  };
  // Einheiten-Zeile: letzte Kopfzeile mit einheitlichem Text über allen Wertspalten (Spalten 1..n).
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
  return labels;
}

/** Zeilen-Layout (TabAnzeige.asp): Zeilen = Zeiträume. */
function parseRowPeriods($table: cheerio.Cheerio<Element>, $: CheerioAPI): ParsedTable | null {
  const labels = flattenHead($table, $);
  if (!labels || labels.length < 2) return null;
  const valueLabels = labels.slice(1);
  const headTrs = new Set($table.find("thead tr").toArray());
  const zeilen: TableRow[] = [];
  $table.find("tbody tr, tr").each((_, tr) => {
    if (headTrs.has(tr)) return;
    const cells: Element[] = [];
    $(tr).children("td,th").each((__, cell) => {
      if (!isHidden(cell as Element)) cells.push(cell as Element);
    });
    if (cells.length === 0 || cells.length !== labels.length) return;
    const zeitraum = normalizePeriod(cellText($, cells[0]));
    if (!periodLike(cellText($, cells[0]))) return;
    const werte: TableRow["werte"] = {};
    for (let i = 1; i < cells.length; i++) {
      werte[valueLabels[i - 1]] = normalizeNumber(cellText($, cells[i]));
    }
    zeilen.push({ zeitraum, werte });
  });
  if (zeilen.length === 0) return null;
  return { zeilen, hinweise: [] };
}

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

/** parse_data_table: liefert null, wenn keine Datentabelle gefunden wurde (Seitenstruktur geändert). */
export function parseTablePage(page: HtmlPage): ParsedTable | null {
  const $ = cheerio.load(page.content);
  for (const table of $("table.table_db").toArray()) {
    const $table = $(table);
    const rows = visibleRows($table, $);
    const parsed = parseTransposed(rows, $) ?? parseRowPeriods($table, $);
    if (parsed && parsed.zeilen.length > 0) {
      return { zeilen: parsed.zeilen, hinweise: extractHinweise($) };
    }
  }
  return null;
}
