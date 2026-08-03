import type { OrchardScanBackend, WatchEntry, Zap402OrchardEvidence, Zap402SettlementState } from "./types.js";
export interface FixtureNoteInput {
    challenge_hash: string;
    diversifier_hex: string;
    value_zat: number;
    memo512: Buffer;
    txid: string;
    action_index: number;
    note_commitment_hex: string;
    block_height: number | null;
    block_hash: string | null;
    confirmations: number;
    first_seen_at: string;
    settlement_state: Zap402SettlementState;
    rseed_hex?: string;
}
/**
 * Deterministic scan backend that represents exactly what a real IVK scan would
 * yield. It runs the real 564-byte note decode, the real strict memo decode, and
 * the real receiver recompute; only the network trial-decryption is pre-satisfied.
 * ZainoScanBackend (Milestone 5) is the live-node replacement behind an env gate.
 */
export declare class FixtureScanBackend implements OrchardScanBackend {
    private readonly ivk_id;
    readonly kind: "fixture";
    private readonly notes;
    private readonly watches;
    constructor(ivk_id: string);
    addNote(input: FixtureNoteInput): void;
    registerWatch(w: WatchEntry): Promise<void>;
    lookup(challenge_hash: string): Promise<Zap402OrchardEvidence | null>;
    dropExpired(now: string): Promise<void>;
}
