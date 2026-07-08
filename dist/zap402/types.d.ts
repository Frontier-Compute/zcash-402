export type Zap402AmountPolicy = "exact" | "min";
export type Zap402SettlementState = "seen" | "confirmed";
export type ScanBackendKind = "fixture" | "zaino";
/** Payer-visible challenge; carried inside a signed wrapper, never published as a receipt. */
export interface Zap402Challenge {
    type: "zap1.x402.challenge";
    version: "1";
    scheme: "zap1-zec-orchard";
    network: "zcash-mainnet";
    origin: string;
    method: string;
    resource: string;
    resource_hash: string;
    asset: "ZEC";
    rail: "zcash_orchard";
    amount_zat: number;
    amount_policy: Zap402AmountPolicy;
    recipient_id: string;
    nonce: string;
    expires_at: string;
    epoch_id: string;
}
/** Transport wrapper so any instance can verify a returned challenge without shared state. */
export interface Zap402SignedChallenge {
    challenge: Zap402Challenge;
    merchant_key_id: string;
    challenge_sig: string;
}
/** PUBLIC receipt body — the only thing ever shared or published. */
export interface Zap402Receipt {
    type: "zap1.x402.payment_receipt";
    version: "1";
    challenge_hash: string;
    resource_hash: string;
    origin_hash: string;
    asset: "ZEC";
    rail: "zcash_orchard";
    amount_policy: Zap402AmountPolicy;
    settlement_state: Zap402SettlementState;
    payment_ref_hash: string;
    recipient_view_key_id: string;
    evidence_hash: string;
    expires_bucket: string;
    revocable_until_depth: number;
    nonce: string;
    epoch_id: string;
    facilitator_key_id: string;
    merchant_key_id: string;
    facilitator_sig: string;
    merchant_sig: string;
}
/** PRIVATE scan evidence — never published; committed to only via receipt.evidence_hash. */
export interface Zap402OrchardEvidence {
    type: "zap1.x402.orchard_evidence";
    version: "1";
    backend: ScanBackendKind;
    challenge_hash: string;
    note_value_zat: number;
    recipient_receiver: string;
    diversifier_hex: string;
    memo_raw_hex: string;
    memo_bind_hex: string;
    txid: string;
    action_index: number;
    note_commitment_hex: string;
    block_height: number | null;
    block_hash: string | null;
    confirmations: number;
    first_seen_at: string;
    settlement_state: Zap402SettlementState;
    ivk_id: string;
    observed_at: string;
    evidence_salt: string;
}
/** PRIVATE selective-disclosure packet. Reverses exactly one receipt. */
export interface Zap402DisclosurePacket {
    type: "zap1.x402.disclosure";
    version: "1";
    receipt: Zap402Receipt;
    challenge: Zap402Challenge;
    evidence: Zap402OrchardEvidence;
    k_ch: string;
    disclosed_at: string;
    disclosure_sig: string;
}
/** X-PAYMENT wire envelope. The optional challenge echo is PRIVATE (never logged/published). */
export interface Zap402PaymentEnvelope {
    x402Version: 1;
    scheme: "zap1-zec-orchard";
    network: "zcash-mainnet";
    payload: {
        challenge_hash: string;
        receipt?: Zap402Receipt;
        challenge?: Zap402Challenge;
    };
}
/** X-PAYMENT-RESPONSE body. transaction/payer intentionally empty (shielded). */
export interface Zap402SettlementResponse {
    x402Version: 1;
    success: boolean;
    settlement_state: Zap402SettlementState;
    payment_ref_hash: string;
    transaction: "";
    payer: "";
}
/** Key directory record. The published pubkey is authoritative; keyId is an index only. */
export interface Zap402KeyRecord {
    spki_b64u: string;
    not_before: string;
    not_after: string;
    revoked?: boolean;
}
export type Zap402KeyDirectory = {
    [keyId: string]: Zap402KeyRecord;
};
export interface Zap402VerificationResult {
    ok: boolean;
    level: "receipt_integrity" | "merchant_verified_payment" | "auditor_disclosed_payment";
    errors: string[];
    receipt: Zap402Receipt;
}
/** A merchant's outstanding watch for an expected payment. */
export interface WatchEntry {
    challenge_hash: string;
    expected_receiver: string;
    ivk_id: string;
    amount_zat: number;
    amount_policy: Zap402AmountPolicy;
    min_conf: number;
    not_after: string;
}
/** Scan cost is O(chain activity), not O(request rate): lookup is a local index read. */
export interface OrchardScanBackend {
    readonly kind: ScanBackendKind;
    registerWatch(w: WatchEntry): Promise<void>;
    lookup(challenge_hash: string): Promise<Zap402OrchardEvidence | null>;
    dropExpired(now: string): Promise<void>;
}
/**
 * Replay/double-settle guard. Reserve is atomic insert-if-absent (returns false
 * if already present) so two concurrent settlements of one note/nonce cannot both
 * pass. cmx dedup is GLOBAL across all challenges. Release rolls back a
 * reservation when settlement does not complete, so honest retries still work.
 */
export interface DedupStore {
    reserveNonce(nonce: string, ttlMs: number): Promise<boolean>;
    releaseNonce(nonce: string): Promise<void>;
    reserveCmx(cmx: string, ttlMs: number): Promise<boolean>;
    releaseCmx(cmx: string): Promise<void>;
}
