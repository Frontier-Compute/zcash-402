import { type ScanVerifyPolicy } from "./orchard_scan.js";
import { type Ed25519Signer } from "./signing_ed25519.js";
import type { DedupStore, OrchardScanBackend, Zap402Receipt } from "./types.js";
export interface Zap402FacilitatorOptions {
    amount_zat?: number;
    amount_policy?: "exact" | "min";
    origin?: string;
    resource?: string;
    epoch_id?: string;
    ivk_id?: string;
    facilitatorSigner?: Ed25519Signer;
    merchantSigner?: Ed25519Signer;
    backend?: OrchardScanBackend;
    dedup?: DedupStore;
    policy?: ScanVerifyPolicy;
    ttl_seconds?: number;
    max_issued?: number;
}
export interface IssueResult {
    status: 402 | 503;
    body: unknown;
    headers: Record<string, string>;
}
export type SettleResult = {
    ok: true;
    receipt: Zap402Receipt;
    settlementResponseB64: string;
} | {
    ok: false;
    status: number;
    body: unknown;
};
/**
 * The audited ZAP-402 verify/settle core, transport-free. The HTTP server and
 * the middleware both drive this one hardened path (issue -> settle); neither
 * re-implements the sequence the audit hardened.
 */
export declare class Zap402Facilitator {
    readonly facilitatorSigner: Ed25519Signer;
    readonly merchantSigner: Ed25519Signer;
    readonly backend: OrchardScanBackend;
    readonly ivk_id: string;
    readonly resource: string;
    private readonly amount;
    private readonly amountPolicy;
    private readonly origin;
    private readonly epoch_id;
    private readonly dedup;
    private readonly policy;
    private readonly ttl;
    private readonly maxIssued;
    private readonly issued;
    constructor(options?: Zap402FacilitatorOptions);
    private sweepIssued;
    /** Mint a fresh challenge and the x402-conformant 402 response body + headers. */
    issue(): Promise<IssueResult>;
    /**
     * Verify + settle an X-PAYMENT header value. On success returns the receipt
     * and the X-PAYMENT-RESPONSE header; the caller decides what resource to
     * serve. May throw DedupStoreFullError (caller -> 503).
     */
    settle(headerValue: string): Promise<SettleResult>;
}
