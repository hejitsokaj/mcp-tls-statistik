// Offline-Tests der HTTP-Schicht — contract TlsHttpSource gegen gestubbtes
// globales fetch (kein Netzwerk). Obligations aus allium plan:
//   contract-invariant.TlsHttpSource.PoliteUserAgent
//   contract-invariant.TlsHttpSource.CharsetDecoded
//   contract-invariant.TlsHttpSource.TimeoutAndSingleRetry
//   contract-invariant.TlsHttpSource.RateLimited
//   contract-signature.TlsHttpSource.fetch_page
//   surface-guarantee.RegisterMaintenance.PoliteScan (Scan nutzt dieselbe Schicht)
import { afterEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { fetchPage } from "../src/http.js";

/** fetch-Stub: liefert einen HTTP-Status mit optionalem Body/Content-Type. */
function httpStub(opts: { status?: number; body?: Uint8Array; contentType?: string; calls?: { count: number; times?: number[]; headers?: Record<string, string>[] } }) {
  return vi.fn(async (_url: string, init?: RequestInit) => {
    opts.calls && opts.calls.count++;
    opts.calls?.times?.push(Date.now());
    init && opts.calls?.headers?.push(init.headers as Record<string, string>);
    const status = opts.status ?? 200;
    if (status >= 400) return { ok: false, status, statusText: "Test", headers: new Map() };
    return {
      ok: true,
      status,
      statusText: "OK",
      headers: new Map([["content-type", opts.contentType ?? "text/html"]]),
      arrayBuffer: async () => (opts.body ?? new Uint8Array()).buffer,
    };
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("contract TlsHttpSource", () => {
  it("fetch_page: sprechender User-Agent auf jedem Request (PoliteUserAgent)", async () => {
    const calls: { count: number; headers: Record<string, string>[] } = { count: 0, headers: [] };
    vi.stubGlobal("fetch", httpStub({ calls }));
    const r = await fetchPage("https://statistik.thueringen.de/datenbank/test.asp");
    expect(r.ok).toBe(true);
    // obligation: contract-signature.TlsHttpSource.fetch_page
    // obligation: contract-invariant.TlsHttpSource.PoliteUserAgent
    // obligation: surface-guarantee.RegisterMaintenance.PoliteScan
    expect(calls.headers[0]["User-Agent"]).toBe(config.userAgent);
    expect(config.userAgent).toMatch(/^tls-statistik-mcp-prototyp\//);
  });

  it("Zeichensatz-Dekodierung: Windows-1252-Bytes kommen ohne Mojibake an (CharsetDecoded)", async () => {
    // „Thüringen – Bevölkerung“ in Windows-1252: ä=A4, ü=FC, –=96, ö=F6
    const bytes = Uint8Array.from([
      0x54, 0x68, 0xfc, 0x72, 0x69, 0x6e, 0x67, 0x65, 0x6e, 0x20, 0x96, 0x20, 0x42, 0x65, 0x76, 0xf6, 0x6c, 0x6b,
      0x65, 0x72, 0x75, 0x6e, 0x67,
    ]);
    vi.stubGlobal("fetch", httpStub({ body: bytes, contentType: "text/html; charset=iso-8859-1" }));
    const r = await fetchPage("https://x/");
    expect(r.ok).toBe(true);
    // obligation: contract-invariant.TlsHttpSource.CharsetDecoded
    if (r.ok) expect(r.page.content).toBe("Thüringen – Bevölkerung");
  });

  it("HTTP 500: genau ein Retry, danach Erfolg (TimeoutAndSingleRetry)", async () => {
    let n = 0;
    const calls = { count: 0 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        n++;
        calls.count = n;
        return n === 1
          ? { ok: false, status: 500, statusText: "Server Error", headers: new Map() }
          : { ok: true, status: 200, statusText: "OK", headers: new Map([["content-type", "text/html"]]), arrayBuffer: async () => new Uint8Array().buffer };
      }),
    );
    const r = await fetchPage("https://x/");
    // obligation: contract-invariant.TlsHttpSource.TimeoutAndSingleRetry
    expect(calls.count).toBe(2); // erster Versuch + genau 1 Retry
    expect(r.ok).toBe(true);
  });

  it("bleibender HTTP 500: genau 1 Retry, dann fehler mit sprechendem Grund", async () => {
    const calls = { count: 0 };
    vi.stubGlobal("fetch", httpStub({ status: 500, calls }));
    const r = await fetchPage("https://x/");
    expect(calls.count).toBe(2);
    // obligation: contract-invariant.TlsHttpSource.TimeoutAndSingleRetry
    if (!r.ok) expect(r.reason).toContain("HTTP 500");
  });

  it("HTTP 404: deterministisch, kein Retry", async () => {
    const calls = { count: 0 };
    vi.stubGlobal("fetch", httpStub({ status: 404, calls }));
    const r = await fetchPage("https://x/");
    // obligation: contract-invariant.TlsHttpSource.TimeoutAndSingleRetry
    expect(calls.count).toBe(1); // 4xx wird nicht wiederholt
    expect(r.ok).toBe(false);
  });

  it("höchstens ein Request pro Sekunde (RateLimited)", async () => {
    const calls: { count: number; times: number[] } = { count: 0, times: [] };
    vi.stubGlobal("fetch", httpStub({ calls }));
    await fetchPage("https://x/1");
    await fetchPage("https://x/2");
    // obligation: contract-invariant.TlsHttpSource.RateLimited
    expect(calls.count).toBe(2);
    expect(calls.times[1] - calls.times[0]).toBeGreaterThanOrEqual(config.minRequestIntervalMs - 50);
  });

  it("hängender Request: Timeout nach config.request_timeout, dann genau 1 Retry", async () => {
    const realNow = Date.now();
    vi.useFakeTimers();
    vi.setSystemTime(realNow);
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        calls++;
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      }),
    );
    const p = fetchPage("https://x/");
    await vi.advanceTimersByTimeAsync(config.requestTimeoutMs); // Timeout 1. Versuch
    await vi.advanceTimersByTimeAsync(config.minRequestIntervalMs); // Rate-Limit-Pause
    await vi.advanceTimersByTimeAsync(config.requestTimeoutMs); // Timeout 2. Versuch
    const r = await p;
    // obligation: contract-invariant.TlsHttpSource.TimeoutAndSingleRetry
    expect(calls).toBe(2);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain("Timeout");
  });
});
