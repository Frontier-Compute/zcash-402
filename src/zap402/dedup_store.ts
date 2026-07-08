import type { DedupStore } from "./types.js";

export class DedupStoreFullError extends Error {
  constructor(which: string) {
    super(`dedup store full (${which}); failing closed`);
    this.name = "DedupStoreFullError";
  }
}

/**
 * Bounded in-memory dedup store. TTL-swept and capacity-capped; adding beyond
 * capacity throws (fail closed, never silent — AR3-S2). cmx dedup is GLOBAL
 * across all challenges (a note settles at most one challenge, AR1-A5). A
 * Redis-backed impl for multi-instance is a documented deployment seam.
 */
export class InMemoryDedupStore implements DedupStore {
  private readonly nonces = new Map<string, number>();
  private readonly cmxs = new Map<string, number>();

  constructor(private readonly maxEntries = 100_000) {}

  private static sweep(map: Map<string, number>, now: number): void {
    for (const [key, expiresAt] of map) {
      if (expiresAt <= now) map.delete(key);
    }
  }

  // Atomic insert-if-absent: no await between the has-check and the set, so two
  // concurrent reservations of the same key cannot both succeed.
  private reserve(map: Map<string, number>, which: string, key: string, ttlMs: number): boolean {
    InMemoryDedupStore.sweep(map, Date.now());
    if (map.has(key)) return false;
    if (map.size >= this.maxEntries) throw new DedupStoreFullError(which);
    map.set(key, Date.now() + ttlMs);
    return true;
  }

  async reserveNonce(nonce: string, ttlMs: number): Promise<boolean> {
    return this.reserve(this.nonces, "nonce", nonce, ttlMs);
  }

  async releaseNonce(nonce: string): Promise<void> {
    this.nonces.delete(nonce);
  }

  async reserveCmx(cmx: string, ttlMs: number): Promise<boolean> {
    return this.reserve(this.cmxs, "cmx", cmx, ttlMs);
  }

  async releaseCmx(cmx: string): Promise<void> {
    this.cmxs.delete(cmx);
  }
}
