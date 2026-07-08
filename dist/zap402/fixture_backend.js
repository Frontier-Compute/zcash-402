import { randomKeyHex } from "./canonical.js";
import { decodeMemo512, decodeNote564, encodeNote564, fixtureAddress, } from "./orchard_scan.js";
/**
 * Deterministic scan backend that represents exactly what a real IVK scan would
 * yield. It runs the real 564-byte note decode, the real strict memo decode, and
 * the real receiver recompute; only the network trial-decryption is pre-satisfied.
 * ZainoScanBackend (Milestone 5) is the live-node replacement behind an env gate.
 */
export class FixtureScanBackend {
    ivk_id;
    kind = "fixture";
    notes = new Map();
    watches = new Map();
    constructor(ivk_id) {
        this.ivk_id = ivk_id;
    }
    addNote(input) {
        const plaintext = encodeStoredNote(input);
        this.notes.set(input.challenge_hash, { plaintext, meta: input });
    }
    async registerWatch(w) {
        this.watches.set(w.challenge_hash, w);
    }
    async lookup(challenge_hash) {
        const stored = this.notes.get(challenge_hash);
        if (!stored)
            return null;
        const note = decodeNote564(stored.plaintext);
        const recipient_receiver = fixtureAddress(note.diversifier_hex, this.ivk_id);
        const bind = decodeMemo512(note.memo512);
        return {
            type: "zap1.x402.orchard_evidence",
            version: "1",
            backend: this.kind,
            challenge_hash,
            note_value_zat: note.value_zat,
            recipient_receiver,
            diversifier_hex: note.diversifier_hex,
            memo_raw_hex: note.memo512.toString("hex"),
            memo_bind_hex: bind ?? "",
            txid: stored.meta.txid,
            action_index: stored.meta.action_index,
            note_commitment_hex: stored.meta.note_commitment_hex,
            block_height: stored.meta.block_height,
            block_hash: stored.meta.block_hash,
            confirmations: stored.meta.confirmations,
            first_seen_at: stored.meta.first_seen_at,
            settlement_state: stored.meta.settlement_state,
            ivk_id: this.ivk_id,
            observed_at: new Date().toISOString(),
            evidence_salt: randomKeyHex(),
        };
    }
    async dropExpired(now) {
        const t = Date.parse(now);
        if (Number.isNaN(t))
            return; // do not evict on an unparseable clock
        for (const [ch, w] of this.watches) {
            if (Date.parse(w.not_after) <= t) {
                this.watches.delete(ch);
                this.notes.delete(ch);
            }
        }
    }
}
function encodeStoredNote(input) {
    return encodeNote564({
        diversifier_hex: input.diversifier_hex,
        value_zat: input.value_zat,
        rseed_hex: input.rseed_hex ?? "00".repeat(32),
        memo512: input.memo512,
    });
}
