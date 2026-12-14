// Domain-Typen — Abbild der Entitäten/Werte aus specs/tls-statistik.allium.
// Feldnamen folgen register.json (Brief), nicht der englischen Spec.

/** Enum Endpoint: portrait | tab_anzeige */
export type Endpoint = "portrait" | "tab_anzeige";

/** Endpunkt-Klassen der TLS-Datenbank (verifiziert, siehe README "URL-Verifikation"). */
export const ENDPOINT_ASP: Record<Endpoint, string> = {
  portrait: "portrait.asp",
  tab_anzeige: "TabAnzeige.asp",
};

/** value RegionBinding: Gebietsschlüssel → Regionsname. */
export interface RegionBinding {
  key: string;
  name: string;
}

/** register.json: ein Eintrag je Tabelle (entity RegisterEntry). */
export interface RegisterEntry {
  tabelle_id: string;
  endpunkt: "portrait.asp" | "TabAnzeige.asp";
  titel: string;
  thema: string;
  /** Schlüssel → Name; null = landesweite Tabelle ohne Gebietswahl. */
  regionen: Record<string, string> | null;
  tags: string[];
  url_muster: string;
  /** Handgepflegt (Status/Prüfdatum liegen außerhalb der Spec). */
  zuletzt_geprueft: string;
  status: "aktiv" | "inaktiv";
}

/** value HtmlPage */
export interface HtmlPage {
  url: string;
  content: string;
}

/** Enum TableType: Ergebnis von classify(); Mehrdeutigkeit wird nie geraten, sondern unbekannt geliefert. */
export type TableType = "zeitreihe" | "querschnitt" | "blocktabelle" | "matrix" | "unbekannt";

/** Enum ParseStatus: ok = konfektioniert; nicht_unterstuetzt = ehrlicher Extrakt; fehler = echter Strukturbruch. */
export type ParseStatus = "ok" | "nicht_unterstuetzt" | "fehler";

/** Wert einer Tabellenzelle (value Cell): "-" und "." = gesperrt (wert null). */
export interface CellValue {
  wert: number | null;
  gesperrt: boolean;
}

/** Zeile der Datentabelle (value Row): generische Dimensionen statt festem zeitraum. */
export interface TableRow {
  dimensionen: Record<string, string>;
  werte: Record<string, CellValue>;
}

/** value ParsedTable: Ergebnis des Parsers inkl. Typ und Status. */
export interface ParsedTable {
  typ: TableType;
  status: Exclude<ParseStatus, "fehler">; // fehler = parseTablePage null
  zeilen: TableRow[];
  extrakt: string | null;
  hinweise: string[];
}

/** Antwort von tabelle_abrufen (entity TableData), Pflichtfelder typ/status/quelle/abrufdatum/hinweise. */
export interface TableDataJson {
  tabelle_id: string;
  titel: string;
  typ: TableType;
  status: ParseStatus;
  region?: string;
  region_name?: string;
  zeilen?: Array<{ dimensionen: Record<string, string>; werte: Record<string, number | null>; gesperrt: string[] }>;
  extrakt?: string;
  roh?: string;
  hinweise: string[];
  quelle: string;
  abrufdatum: string;
}

/** Descriptor aus dem Katalog-Scan (value TableDescriptor). */
export interface TableDescriptor {
  table_id: string;
  endpoint: Endpoint;
  title: string;
  theme: string | null;
  tags: string[] | null;
  url_pattern: string;
  regions: Record<string, string> | null;
}

/** Ergebnis des Katalog-Scans (value Catalogue). */
export interface Catalogue {
  sources: string[];
  table_ids: Set<string>;
  descriptors: TableDescriptor[];
  skipped: string[]; // nur über nicht unterstützte Endpunkt-Klassen erreichbare Tabellen
  failedPages: string[]; // beim Scan nicht erreichbare Katalogseiten (Diagnose „verschwindender“ Einträge)
}
