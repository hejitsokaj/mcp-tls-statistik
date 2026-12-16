// Zentrale Konfiguration — entspricht dem config-Block in specs/tls-statistik.allium.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Projektwurzel (src/ bzw. dist/ liegt eine Ebene darunter). Der MCP-Client
// (z. B. LibreChat) startet den Server mit eigenem Arbeitsverzeichnis —
// register.json wird deshalb CWD-unabhängig aufgelöst.
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const config = {
  /** Sprechender User-Agent (config.user_agent). */
  userAgent: "tls-statistik-mcp-prototyp/0.1",
  /** Timeout pro Request (config.request_timeout). */
  requestTimeoutMs: 10_000,
  /** Genau ein Wiederholungsversuch bei Fehlschlag (config.retry_attempts). */
  retryAttempts: 1,
  /** Höchstens vier Requests pro Sekunde gegen den Host (config.min_request_interval),
   *  Env-Override für Operatorscans: TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS (in ms). */
  minRequestIntervalMs: Number(process.env.TLS_STATISTIK_MIN_REQUEST_INTERVAL_MS ?? 250),
  /** Cache-TTL (config.cache_ttl, Standard 24 h, konfigurierbar via Env). */
  cacheTtlMs: Number(process.env.TLS_STATISTIK_CACHE_TTL_MS ?? 24 * 60 * 60 * 1_000),
  /** Maximale Anzahl Suchtreffer (config.max_search_hits), Env-Override möglich. */
  maxSearchHits: Number(process.env.TLS_STATISTIK_MAX_SEARCH_HITS ?? 100),
  /** Basis-URL der TLS-Datenbank. */
  baseUrl: "https://statistik.thueringen.de/datenbank/",
  /** Pfad zum Tabellenregister (absolut relativ zur Projektwurzel). */
  registerPath: process.env.TLS_STATISTIK_REGISTER ?? resolve(projectRoot, "register.json"),
  /**
   * Nutzerkontext des MCP-Clients (transport-level, kein Agenten-Argument).
   * Geht in den Cache-Schlüssel ein, wenn gesetzt.
   */
  userContext: process.env.TLS_STATISTIK_USER_CONTEXT ?? null,
} as const;
