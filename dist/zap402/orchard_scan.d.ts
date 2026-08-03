import type { Zap402Challenge, Zap402OrchardEvidence, Zap402SettlementState } from "./types.js";
export declare const NOTE_PLAINTEXT_LEN = 564;
export interface Note564 {
    version: number;
    diversifier_hex: string;
    value_zat: number;
    rseed_hex: string;
    memo512: Buffer;
}
/** Encode an Orchard note plaintext: version(1) d(11) value(u64 LE) rseed(32) memo(512). */
export declare function encodeNote564(n: {
    version?: number;
    diversifier_hex: string;
    value_zat: number;
    rseed_hex: string;
    memo512: Buffer;
}): Buffer;
export declare function decodeNote564(pt: Buffer): Note564;
/**
 * Strict memo decode: prefix at offset 0, exactly 64 lowercase hex, every
 * remaining byte NUL. Any deviation returns null (AR3-S10). Returns the 64-hex bind.
 */
export declare function decodeMemo512(memo: Buffer): string | null;
/**
 * FIXTURE-DOMAIN stand-in for the real Orchard receiver derivation
 * (DiversifyHash(d) then pk_d = [ivk] g_d). ZainoScanBackend replaces this with
 * actual Pallas curve derivation against a real diversified address. Kept identical
 * on the produce (backend) and check (predicate is challenge-only) sides so the
 * receiver binding is enforced consistently.
 */
export declare function deriveFixtureReceiver(diversifier_hex: string, ivk_id: string): string;
/**
 * Fixture Orchard address: like a real diversified address it reveals the
 * diversifier (payer needs it to build the note) and commits to the ivk-derived
 * receiver. Real addresses replace this with the actual Orchard unified-address
 * encoding. Format: "<diversifier_hex>.<receiver>".
 */
export declare function fixtureAddress(diversifier_hex: string, ivk_id: string): string;
/** Recover the diversifier a payer needs from a fixture address. */
export declare function diversifierFromFixtureAddress(address: string): string;
export interface ScanVerifyPolicy {
    min_conf: number;
    accept_seen: boolean;
    clock_skew_ms: number;
    reorg_safe_depth: number;
    dust_floor: number;
}
export declare const DEFAULT_SCAN_POLICY: ScanVerifyPolicy;
export interface ScanVerifyResult {
    ok: boolean;
    settlement_state: Zap402SettlementState;
    errors: string[];
}
/** Fail-closed merchant verification predicate over (evidence, challenge, policy). */
export declare function verifyScanEvidence(evidence: Zap402OrchardEvidence, challenge: Zap402Challenge, policy?: ScanVerifyPolicy): ScanVerifyResult;
