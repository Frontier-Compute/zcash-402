import { type Ed25519Signer } from "./signing_ed25519.js";
import type { Zap402Challenge, Zap402KeyDirectory, Zap402OrchardEvidence, Zap402Receipt, Zap402SettlementState, Zap402VerificationResult } from "./types.js";
export type BucketGranularity = "hour" | "day";
/** Digest over every non-signature field; welds the whole body under merchant_sig. */
export declare function receiptDigest(r: Zap402Receipt): string;
export declare function facilitatorPayload(r: Zap402Receipt): {
    tag: string;
    challenge_hash: string;
    evidence_hash: string;
    payment_ref_hash: string;
    settlement_state: Zap402SettlementState;
    facilitator_key_id: string;
};
export declare function merchantPayload(r: Zap402Receipt): {
    tag: string;
    merchant_key_id: string;
    facilitator_key_id: string;
    facilitator_sig: string;
    receipt_digest: string;
};
export interface CreateReceiptInput {
    challenge: Zap402Challenge;
    evidence: Zap402OrchardEvidence;
    settlement_state: Zap402SettlementState;
    ivk_id: string;
    k_ch: string;
    facilitatorSigner: Ed25519Signer;
    merchantSigner: Ed25519Signer;
    reorg_safe_depth?: number;
    bucketGranularity?: BucketGranularity;
}
export declare function createZap402Receipt(input: CreateReceiptInput): Zap402Receipt;
export interface VerifyReceiptOptions {
    now?: Date;
    challenge?: Zap402Challenge;
    /** true iff this verifier issued the given nonce (AR1-A4 cross-origin replay). */
    isSelfIssuedNonce?: (nonce: string) => boolean;
    /** true iff the challenge origin/resource belong to this verifier (AR1-A4). */
    ownsChallenge?: (challenge: Zap402Challenge) => boolean;
}
/** Third-party receipt_integrity verification against a key directory. */
export declare function verifyReceiptIntegrity(receipt: Zap402Receipt, dir: Zap402KeyDirectory, opts?: VerifyReceiptOptions): Zap402VerificationResult;
