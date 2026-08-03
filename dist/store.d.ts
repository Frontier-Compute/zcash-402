/**
 * In-memory deduplication store for x402 payments and verifications.
 *
 * Adapted from CipherPay's SQLite dedup pattern. This is the in-memory
 * version; upgrade to better-sqlite3 for persistence across restarts.
 */
export interface PaymentRecord {
    txid: string;
    url: string;
    amount_zat: number;
    leaf_hash: string;
    access_token: string;
    timestamp: string;
    protocol: string;
}
export interface VerificationRecord {
    leaf_hash: string;
    verified: boolean;
    proof: unknown;
    timestamp: string;
}
declare class PaymentStore {
    private payments;
    private verifications;
    /** Store a completed payment, keyed by txid. */
    recordPayment(record: PaymentRecord): void;
    /**
     * Look up a prior payment by resource URL (within TTL).
     * Returns a SAFE subset: txid, amount, leaf_hash, protocol.
     * Does NOT return access_token to prevent cross-caller token leakage.
     */
    findByUrl(url: string): Omit<PaymentRecord, "access_token"> | undefined;
    /** Look up a prior payment by txid. */
    findByTxid(txid: string): PaymentRecord | undefined;
    /** Store a verification result, keyed by leaf hash. */
    recordVerification(record: VerificationRecord): void;
    /** Look up a prior verification by leaf hash. */
    findVerification(leafHash: string): VerificationRecord | undefined;
}
/** Singleton store instance. */
export declare const store: PaymentStore;
export {};
