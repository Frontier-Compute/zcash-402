import { type Ed25519Signer } from "./signing_ed25519.js";
import type { Zap402Challenge, Zap402KeyDirectory, Zap402SignedChallenge } from "./types.js";
export declare const DUST_FLOOR = 1;
export declare const MAX_MONEY = 2100000000000000;
export declare const MEMO_PREFIX = "zap402.v1 ";
export declare const MEMO_LEN = 512;
export interface CreateChallengeInput {
    origin: string;
    method: string;
    resource: string;
    amount_zat: number;
    recipient_id: string;
    epoch_id: string;
    amount_policy?: "exact" | "min";
    ttl_seconds?: number;
}
export interface CreatedChallenge {
    challenge: Zap402Challenge;
    /** Per-challenge random secret. Caller persists it keyed by nonce; never published. */
    k_ch: string;
}
export declare function createZap402Challenge(input: CreateChallengeInput): CreatedChallenge;
export declare function hashZap402Challenge(challenge: Zap402Challenge): string;
export declare function isChallengeExpired(challenge: Zap402Challenge, now?: Date): boolean;
export declare function signChallenge(challenge: Zap402Challenge, merchant: Ed25519Signer): Zap402SignedChallenge;
export declare function verifySignedChallenge(sc: Zap402SignedChallenge, dir: Zap402KeyDirectory): boolean;
/** Memo binding derivation (payer-computable, PUBLIC inputs only). */
export declare function memoBind(challenge_hash: string): string;
/** Build the 512-byte Orchard memo: prefix + bind, zero-padded. */
export declare function computeMemo512(challenge_hash: string): Buffer;
