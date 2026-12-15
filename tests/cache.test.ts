// Cache-Tests — entity CacheEntry, derived fresh, invariant CacheKeyUniqueness.
// Obligations aus allium plan:
//   derived.CacheEntry.fresh / rule-failure.ServeFromCache.2 (fresh-Check)
//   invariant.CacheKeyUniqueness
//   entity-fields.CacheEntry, entity-optional.CacheEntry.region,
//   entity-optional.CacheEntry.user_context, entity-optional.CacheEntry.zeit
import { afterEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { TableCache } from "../src/cache.js";
import type { TableDataJson } from "../src/types.js";

function payload(tabelleId: string): TableDataJson {
  return {
    tabelle_id: tabelleId,
    titel: `Titel ${tabelleId}`,
    typ: "zeitreihe",
    status: "ok",
    hinweise: [],
    quelle: "https://x/" + tabelleId,
    abrufdatum: "2026-12-15T10:00:00+01:00",
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("TableCache (entity CacheEntry)", () => {
  it("TTL: Eintrag ist frisch und wird geliefert; nach Ablauf verfallen (derived fresh)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T10:00:00Z"));
    const cache = new TableCache();
    cache.set("kr001302", "67", null, null, payload("kr001302"));
    // obligation: derived.CacheEntry.fresh
    expect(cache.get("kr001302", "67", null, null)).toBeDefined();
    vi.setSystemTime(new Date("2026-12-16T09:00:00Z")); // 23 h — noch frisch
    expect(cache.get("kr001302", "67", null, null)).toBeDefined();
    vi.setSystemTime(new Date("2026-12-16T10:00:01Z")); // TTL + 1 s — verfallen
    // obligation: rule-failure.ServeFromCache.2 (requires cached.fresh scheitert)
    // obligation: rule-failure.FetchLive.2 (verfallener Cache → Live-Abruf)
    expect(cache.get("kr001302", "67", null, null)).toBeUndefined();
    expect(config.cacheTtlMs).toBe(24 * 60 * 60 * 1000);
  });

  it("Schlüssel enthalten Region, Zeit und Nutzerkontext: getrennte Einträge (CacheKeyUniqueness)", () => {
    const cache = new TableCache();
    cache.set("kr001302", "67", null, null, payload("kr001302"));
    cache.set("kr001302", "90", null, null, payload("kr001302"));
    cache.set("kr001302", "67", null, "user-b", payload("kr001302"));
    // obligation: invariant.CacheKeyUniqueness
    expect(cache.get("kr001302", "67", null, null)!.quelle).toBe("https://x/kr001302");
    expect(cache.get("kr001302", "90", null, null)).toBeDefined();
    expect(cache.get("kr001302", "67", null, "user-b")).toBeDefined();
    expect(cache.get("kr001302", "67", null, "user-c")).toBeUndefined();
    // obligation: entity-fields.CacheEntry (payload bleibt vollständig erhalten)
    expect(cache.get("kr001302", "90", null, null)!.tabelle_id).toBe("kr001302");
    // obligation: entity-optional.CacheEntry.region (null = landesweit)
    cache.set("zr000101", null, null, null, payload("zr000101"));
    expect(cache.get("zr000101", null, null, null)).toBeDefined();
    // obligation: entity-optional.CacheEntry.user_context (null = globaler Cache)
    expect(cache.get("zr000101", null, null, undefined)).toBeDefined();
  });

  it("Zeit ist Teil des Schlüssels: gleiche Tabelle/Region, andere Zeit → getrennte Einträge (CacheKeyUniqueness)", () => {
    const cache = new TableCache();
    cache.set("kr001302", "67", null, null, { ...payload("kr001302"), titel: "Default" });
    cache.set("kr001302", "67", "2023||se", null, { ...payload("kr001302"), titel: "2023" });
    cache.set("kr001302", "67", "2024||se", null, { ...payload("kr001302"), titel: "2024" });
    // obligation: invariant.CacheKeyUniqueness (zeit im Schlüssel)
    // obligation: entity-optional.CacheEntry.zeit (null = Default-Zeit)
    expect(cache.get("kr001302", "67", null, null)!.titel).toBe("Default");
    expect(cache.get("kr001302", "67", "2023||se", null)!.titel).toBe("2023");
    expect(cache.get("kr001302", "67", "2024||se", null)!.titel).toBe("2024");
    expect(cache.get("kr001302", "67", "2022||se", null)).toBeUndefined();
  });
});
