import type { DedupStore } from "./types.js";
export declare class DedupStoreFullError extends Error {
    constructor(which: string);
}
/**
 * Bounded in-memory dedup store. TTL-swept and capacity-capped; adding beyond
 * capacity throws (fail closed, never silent — AR3-S2). cmx dedup is GLOBAL
 * across all challenges (a note settles at most one challenge, AR1-A5). A
 * Redis-backed impl for multi-instance is a documented deployment seam.
 */
export declare class InMemoryDedupStore implements DedupStore {
    private readonly maxEntries;
    private readonly nonces;
    private readonly cmxs;
    constructor(maxEntries?: number);
    private static sweep;
    private reserve;
    reserveNonce(nonce: string, ttlMs: number): Promise<boolean>;
    releaseNonce(nonce: string): Promise<void>;
    reserveCmx(cmx: string, ttlMs: number): Promise<boolean>;
    releaseCmx(cmx: string): Promise<void>;
}
