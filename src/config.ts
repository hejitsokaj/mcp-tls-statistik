// Zentrale Konfiguration — entspricht dem config-Block in specs/tls-statistik.allium.
export const config = {
  /** Sprechender User-Agent (config.user_agent). */
  userAgent: "tls-statistik-mcp-prototyp/0.1",
  /** Timeout pro Request (config.request_timeout). */
  requestTimeoutMs: 10_000,
  /** Genau ein Wiederholungsversuch bei Fehlschlag (config.retry_attempts). */
  retryAttempts: 1,
  /** Höchstens ein Request pro Sekunde gegen den Host (config.min_request_interval). */
  minRequestIntervalMs: 1_000,
  /** Cache-TTL (config.cache_ttl, Standard 24 h, konfigurierbar via Env). */
  cacheTtlMs: Number(process.env.TLS_STATISTIK_CACHE_TTL_MS ?? 24 * 60 * 60 * 1_000),
  /** Basis-URL der TLS-Datenbank. */
  baseUrl: "https://statistik.thueringen.de/datenbank/",
  /** Pfad zum Tabellenregister. */
  registerPath: process.env.TLS_STATISTIK_REGISTER ?? "register.json",
  /**
   * Nutzerkontext des MCP-Clients (transport-level, kein Agenten-Argument).
   * Geht in den Cache-Schlüssel ein, wenn gesetzt.
   */
  userContext: process.env.TLS_STATISTIK_USER_CONTEXT ?? null,
} as const;
