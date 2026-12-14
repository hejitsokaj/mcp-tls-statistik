// TTL-Cache — entity CacheEntry, Invariante CacheKeyUniqueness.
// Schlüssel aus URL-Bestandteilen (Tabelle + Region) plus Nutzerkontext.
import { config } from "./config.js";
import type { TableDataJson } from "./types.js";

// WICHTIG (Regel der Zielinfrastruktur): Zwischenspeicher müssen in Produktion
// strikt nutzerbezogen (user-scoped) sein, da Ergebnisse pro Nutzerkontext
// unterschiedlich sein können. Dieser Prototyp cachet OHNE übermittelte
// Nutzerkennung global — das MUSS vor Produktivbetrieb auf user-scoped
// umgestellt werden (Nutzerkennung in den Schlüssel, siehe key()).
export class TableCache {
  private entries = new Map<string, { payload: TableDataJson; storedAt: number }>();

  private static key(
    tableId: string,
    region: string | null | undefined,
    userContext: string | null | undefined,
  ): string {
    return `${tableId.toLowerCase()}|${region ?? ""}|${userContext ?? ""}`;
  }

  get(tableId: string, region: string | null | undefined, userContext: string | null | undefined): TableDataJson | undefined {
    const hit = this.entries.get(TableCache.key(tableId, region, userContext));
    if (!hit) return undefined;
    if (Date.now() - hit.storedAt > config.cacheTtlMs) {
      this.entries.delete(TableCache.key(tableId, region, userContext));
      return undefined;
    }
    return hit.payload;
  }

  set(tableId: string, region: string | null | undefined, userContext: string | null | undefined, payload: TableDataJson): void {
    this.entries.set(TableCache.key(tableId, region, userContext), { payload, storedAt: Date.now() });
  }
}
