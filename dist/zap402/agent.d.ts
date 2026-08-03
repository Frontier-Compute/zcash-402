import type { Zap402Challenge } from "./types.js";
export interface Zap402FetchOptions {
    /** Perform the shielded payment for a challenge (real wallet send, or the fixture sim). */
    pay: (challenge: Zap402Challenge) => void | Promise<void>;
    /** Refuse to auto-pay above this many zatoshi (agent spend safety). */
    maxAmountZat?: number;
    /** Override fetch (tests / non-global-fetch runtimes). */
    fetchImpl?: typeof fetch;
}
/**
 * A fetch-shaped wrapper that transparently handles ZAP-402: on a 402 it reads
 * the signed challenge, checks the price against a spend cap, pays via the
 * supplied callback, and retries with X-PAYMENT. The caller writes ordinary
 * fetch code and never sees the 402:
 *
 *   const f = createZap402Fetch({ pay, maxAmountZat: 100_000 });
 *   const data = await (await f("https://api.example/paid/report")).json();
 *
 * Non-402 responses and non-ZAP-402 402s are passed through untouched.
 */
export declare function createZap402Fetch(options: Zap402FetchOptions): (input: string, init?: RequestInit) => Promise<Response>;
