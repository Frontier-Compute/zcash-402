export class DedupStoreFullError extends Error {
    constructor(which) {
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
export class InMemoryDedupStore {
    maxEntries;
    nonces = new Map();
    cmxs = new Map();
    constructor(maxEntries = 100_000) {
        this.maxEntries = maxEntries;
    }
    static sweep(map, now) {
        for (const [key, expiresAt] of map) {
            if (expiresAt <= now)
                map.delete(key);
        }
    }
    // Atomic insert-if-absent: no await between the has-check and the set, so two
    // concurrent reservations of the same key cannot both succeed.
    reserve(map, which, key, ttlMs) {
        InMemoryDedupStore.sweep(map, Date.now());
        if (map.has(key))
            return false;
        if (map.size >= this.maxEntries)
            throw new DedupStoreFullError(which);
        map.set(key, Date.now() + ttlMs);
        return true;
    }
    async reserveNonce(nonce, ttlMs) {
        return this.reserve(this.nonces, "nonce", nonce, ttlMs);
    }
    async releaseNonce(nonce) {
        this.nonces.delete(nonce);
    }
    async reserveCmx(cmx, ttlMs) {
        return this.reserve(this.cmxs, "cmx", cmx, ttlMs);
    }
    async releaseCmx(cmx) {
        this.cmxs.delete(cmx);
    }
}
