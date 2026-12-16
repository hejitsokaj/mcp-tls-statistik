// Domain-Typen — Abbild der Entitäten/Werte aus specs/tls-statistik.allium.
// Feldnamen folgen register.json (Brief), nicht der englischen Spec.

/** Enum Endpoint: portrait | tab_anzeige */
export type Endpoint = "portrait" | "tab_anzeige" | "portrait_zeitreihe";

/** Endpunkt-Klassen der TLS-Datenbank (verifiziert, siehe README "URL-Verifikation"). */
export const ENDPOINT_ASP: Record<Endpoint, string> = {
  portrait: "portrait.asp",
  tab_anzeige: "TabAnzeige.asp",
  portrait_zeitreihe: "Portrait-Zeitreihe.asp",
};

/** value RegionBinding: Gebietsschlüssel → Regionsname. */
export interface RegionBinding {
  key: string;
  name: string;
}

/** Wie die sachliche Ansicht eine Zeitwahl annimmt (enum Zeitmodus, empirisch
 *  aus den Options-Codes der Seiten abgeleitet — je Tabelle, nie je Präfix). */
export type Zeitmodus = "jahr" | "jahr_monat" | "jahr_vierteljahr" | "keine";

/** Zeitwahl einer Tabelle (value Zeitwahl): Quelle der Wahrheit ist die
 *  Optionsliste der Seite; der Default ist der dort markierte Eintrag. */
export interface Zeitwahl {
  modus: Zeitmodus;
  /** z. B. "2025||99" oder null (kein selected-Marker, z. B. Gesamtreihen). */
  default: string | null;
  /** Alle Options-Werte 1:1 aus der Seite (z. B. "2015||99", "2022||06"). */
  codes: string[];
}

/** register.json: ein Eintrag je Tabelle (entity RegisterEntry). */
export interface RegisterEntry {
  tabelle_id: string;
  endpunkt: "portrait.asp" | "TabAnzeige.asp" | "Portrait-Zeitreihe.asp";
  titel: string;
  thema: string;
  /** Regionalansicht (portrait.asp): gültige Regionen; null = keine. */
  regionen: Record<string, string> | null;
  tags: string[];
  url_muster: string;
  /** Der jeweils andere Endpunkt (TabAnzeige vs. Portrait-Zeitreihe), wenn
   * die Anreicherung zwischen beiden gewählt hat oder der Katalog die
   * Tabelle via PTZ verlinkt; sonst null (spec alternative_url_pattern). */
  url_muster_alternativ?: string | null;
  /** Handgepflegt (Status/Prüfdatum liegen außerhalb der Spec). */
  zuletzt_geprueft: string;
  status: "aktiv" | "inaktiv";
  /** Zeitwahl der sachlichen Ansicht (null = noch nicht gescannt). */
  zeitwahl?: Zeitwahl | null;
  /** Regionalansicht vorhanden (spec has_regional, empirisch geprüft;
   *  Neueinträge aus dem Katalog-Scan starten mit false, bis ein Portrait-Scan läuft). */
  hat_portrait: boolean;
  /** Regionalansicht mit Jahreswahl (spec regional_year_choice, Seitenparameter
   *  AnzeigeJahr, gegen portrait_jahre validiert); empirisch je Tabelle geprüft. */
  regional_jahrwahl: boolean;
  /** Jahre der Regionalansicht (Seiten-Marker ListeJahre); null = unbekannt. */
  portrait_jahre?: string[] | null;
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
  /** Markierte Zeitwahl der Seite als Wert 1:1 (z. B. "2025||se"); null ohne Marker. */
  zeitraum_wert: string | null;
  /** Anzeige-Label des Markers 1:1 (z. B. "Schuljahr 2024/2025"); null ohne Marker. */
  zeitraum_label: string | null;
}

/** Antwort von tabelle_abrufen (entity TableData), Pflichtfelder typ/status/quelle/abrufdatum/hinweise. */
export interface TableDataJson {
  tabelle_id: string;
  titel: string;
  typ: TableType;
  status: ParseStatus;
  region?: string;
  region_name?: string;
  /** Gelieferter Zeitraum der sachlichen Ansicht als Seiten-Label 1:1
   *  (spec selected_period); null bei Gesamtreihen/Regionalansicht. */
  zeitraum?: string;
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
  /** Portrait-Zeitreihe-URL, wenn der Katalog die Tabelle via PTZ verlinkt
   * (url_pattern ist die konstruierte TabAnzeige-URL als Default-Endpunkt);
   * sonst null (spec alternative_url_pattern). */
  alternative_url_pattern: string | null;
  regions: Record<string, string> | null;
}

/** Ergebnis des Katalog-Scans (value Catalogue). */
export interface Catalogue {
  sources: string[];
  table_ids: Set<string>;
  descriptors: TableDescriptor[];
  failedPages: string[]; // beim Scan nicht erreichbare Katalogseiten (Diagnose „verschwindender“ Einträge)
}
