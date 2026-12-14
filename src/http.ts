// HTTP-Schicht — contract TlsHttpSource:
// Rate-Limit (max. 1 Request/s), Timeout 10 s, genau 1 Retry, sprechender
// User-Agent, Dekodierung gemäß Zeichensatz der Seite (verifiziert: iso-8859-1
// deklariert, dekodiert wird mit Windows-1252 als sicherer Obermenge).
import { config } from "./config.js";
import type { HtmlPage } from "./types.js";

export type FetchResult = { ok: true; page: HtmlPage } | { ok: false; reason: string; httpStatus?: number };

/** Serialisiert alle Requests und erzählt minRequestIntervalMs zwischen zwei Requests. */
class RateLimiter {
  private queue: Promise<void> = Promise.resolve();
  private lastStart = 0;

  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const wait = this.lastStart + config.minRequestIntervalMs - Date.now();
      if (wait > 0) await sleep(wait);
      this.lastStart = Date.now();
      return task();
    });
    // Fehler dürfen die Queue nicht blockieren.
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}

const limiter = new RateLimiter();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decode(buf: ArrayBuffer, contentType: string | null): string {
  const match = /charset=([\w-]+)/i.exec(contentType ?? "");
  const charset = match ? match[1].toLowerCase() : "windows-1252";
  try {
    return new TextDecoder(charset).decode(buf);
  } catch {
    // Unbekannter Zeichensatzname: sicherer Fallback.
    return new TextDecoder("windows-1252").decode(buf);
  }
}

async function fetchOnce(url: string, timeoutMs: number): Promise<FetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": config.userAgent },
    });
    if (!res.ok) {
      return { ok: false, reason: `HTTP ${res.status} ${res.statusText}`.trim(), httpStatus: res.status };
    }
    const buf = await res.arrayBuffer();
    return { ok: true, page: { url, content: decode(buf, res.headers.get("content-type")) } };
  } catch (err) {
    const reason =
      err instanceof Error && err.name === "AbortError"
        ? `Timeout nach ${timeoutMs} ms`
        : `Netzwerkfehler: ${err instanceof Error ? err.message : String(err)}`;
    return { ok: false, reason };
  } finally {
    clearTimeout(timer);
  }
}

/** GET mit Timeout, genau einem Retry und Rate-Limit (contract TlsHttpSource). */
export async function fetchPage(url: string): Promise<FetchResult> {
  let last: FetchResult = { ok: false, reason: "nicht ausgeführt" };
  for (let attempt = 0; attempt <= config.retryAttempts; attempt++) {
    last = await limiter.schedule(() => fetchOnce(url, config.requestTimeoutMs));
    if (last.ok) return last;
    // 4xx (außer 429) sind deterministisch — Retry bringt nichts.
    if (last.httpStatus !== undefined && last.httpStatus < 500 && last.httpStatus !== 429) break;
  }
  return last;
}

/** Für Tests: synchrone Fixtures statt echtem HTTP. */
export type Transport = (url: string) => Promise<FetchResult>;
