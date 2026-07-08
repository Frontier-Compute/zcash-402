import { randomKeyHex } from "./canonical.js";
import {
  decodeMemo512,
  decodeNote564,
  encodeNote564,
  fixtureAddress,
  type Note564,
} from "./orchard_scan.js";
import type {
  OrchardScanBackend,
  WatchEntry,
  Zap402OrchardEvidence,
  Zap402SettlementState,
} from "./types.js";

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

interface StoredNote {
  plaintext: Buffer;
  meta: FixtureNoteInput;
}

/**
 * Deterministic scan backend that represents exactly what a real IVK scan would
 * yield. It runs the real 564-byte note decode, the real strict memo decode, and
 * the real receiver recompute; only the network trial-decryption is pre-satisfied.
 * ZainoScanBackend (Milestone 5) is the live-node replacement behind an env gate.
 */
export class FixtureScanBackend implements OrchardScanBackend {
  readonly kind = "fixture" as const;
  private readonly notes = new Map<string, StoredNote>();
  private readonly watches = new Map<string, WatchEntry>();

  constructor(private readonly ivk_id: string) {}

  addNote(input: FixtureNoteInput): void {
    const plaintext = encodeStoredNote(input);
    this.notes.set(input.challenge_hash, { plaintext, meta: input });
  }

  async registerWatch(w: WatchEntry): Promise<void> {
    this.watches.set(w.challenge_hash, w);
  }

  async lookup(challenge_hash: string): Promise<Zap402OrchardEvidence | null> {
    const stored = this.notes.get(challenge_hash);
    if (!stored) return null;
    const note: Note564 = decodeNote564(stored.plaintext);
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

  async dropExpired(now: string): Promise<void> {
    const t = Date.parse(now);
    if (Number.isNaN(t)) return; // do not evict on an unparseable clock
    for (const [ch, w] of this.watches) {
      if (Date.parse(w.not_after) <= t) {
        this.watches.delete(ch);
        this.notes.delete(ch);
      }
    }
  }
}

function encodeStoredNote(input: FixtureNoteInput): Buffer {
  return encodeNote564({
    diversifier_hex: input.diversifier_hex,
    value_zat: input.value_zat,
    rseed_hex: input.rseed_hex ?? "00".repeat(32),
    memo512: input.memo512,
  });
}
