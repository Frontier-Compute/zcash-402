import { Zap402Facilitator, type Zap402FacilitatorOptions } from "./facilitator.js";
import type { Zap402Receipt } from "./types.js";
export type Zap402FetchHandler = (request: Request, ctx: Zap402FetchContext) => Response | Promise<Response>;
export interface Zap402FetchContext {
    receipt: Zap402Receipt;
}
export interface Zap402FetchGuardOptions extends Zap402FacilitatorOptions {
    /**
     * Header that carries the public receipt as base64url(JSON). Set false if the
     * handler writes the receipt into the response body or stores it elsewhere.
     */
    receiptHeader?: string | false;
}
export interface Zap402FetchGuard {
    facilitator: Zap402Facilitator;
    /** Protect a Fetch/Worker/Hono-style handler behind a ZAP-402 payment. */
    protect(handler: Zap402FetchHandler): (request: Request) => Promise<Response>;
}
/**
 * Fetch-native guard for Cloudflare Workers, Hono, and other edge runtimes.
 *
 * One guard instance = one priced route. Unpaid requests receive the same x402
 * 402 challenge as the Node guard. Paid requests run the handler and receive:
 *   - x-payment-response: x402 settlement response
 *   - x-zap402-receipt: base64url(JSON public receipt), unless disabled
 */
export declare function createZap402FetchGuard(options?: Zap402FetchGuardOptions): Zap402FetchGuard;
