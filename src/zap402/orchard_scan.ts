import { constantTimeEqualHex, sha256Hex } from "./canonical.js";
import { hashZap402Challenge, MEMO_LEN, MEMO_PREFIX, memoBind } from "./challenge.js";
import type { Zap402Challenge, Zap402OrchardEvidence, Zap402SettlementState } from "./types.js";

export const NOTE_PLAINTEXT_LEN = 564;
const HEX64 = /^[0-9a-f]{64}$/;

export interface Note564 {
  version: number;
  diversifier_hex: string;
  value_zat: number;
  rseed_hex: string;
  memo512: Buffer;
}

/** Encode an Orchard note plaintext: version(1) d(11) value(u64 LE) rseed(32) memo(512). */
export function encodeNote564(n: {
  version?: number;
  diversifier_hex: string;
  value_zat: number;
  rseed_hex: string;
  memo512: Buffer;
}): Buffer {
  if (Buffer.from(n.diversifier_hex, "hex").length !== 11) throw new Error("diversifier must be 11 bytes");
  if (Buffer.from(n.rseed_hex, "hex").length !== 32) throw new Error("rseed must be 32 bytes");
  if (n.memo512.length !== MEMO_LEN) throw new Error("memo must be 512 bytes");
  if (!Number.isSafeInteger(n.value_zat) || n.value_zat < 0) throw new Error("value out of range");
  const buf = Buffer.alloc(NOTE_PLAINTEXT_LEN, 0);
  buf.writeUInt8(n.version ?? 2, 0);
  Buffer.from(n.diversifier_hex, "hex").copy(buf, 1);
  buf.writeBigUInt64LE(BigInt(n.value_zat), 12);
  Buffer.from(n.rseed_hex, "hex").copy(buf, 20);
  n.memo512.copy(buf, 52);
  return buf;
}

export function decodeNote564(pt: Buffer): Note564 {
  if (pt.length !== NOTE_PLAINTEXT_LEN) throw new Error(`note plaintext must be ${NOTE_PLAINTEXT_LEN} bytes`);
  const value = pt.readBigUInt64LE(12);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("note value exceeds safe integer");
  return {
    version: pt.readUInt8(0),
    diversifier_hex: pt.subarray(1, 12).toString("hex"),
    value_zat: Number(value),
    rseed_hex: pt.subarray(20, 52).toString("hex"),
    memo512: Buffer.from(pt.subarray(52, 564)),
  };
}

/**
 * Strict memo decode: prefix at offset 0, exactly 64 lowercase hex, every
 * remaining byte NUL. Any deviation returns null (AR3-S10). Returns the 64-hex bind.
 */
export function decodeMemo512(memo: Buffer): string | null {
  if (memo.length !== MEMO_LEN) return null;
  if (memo.subarray(0, MEMO_PREFIX.length).toString("latin1") !== MEMO_PREFIX) return null;
  const bindStart = MEMO_PREFIX.length;
  const bindEnd = bindStart + 64;
  const bind = memo.subarray(bindStart, bindEnd).toString("latin1");
  if (!HEX64.test(bind)) return null;
  for (let i = bindEnd; i < MEMO_LEN; i += 1) {
    if (memo[i] !== 0) return null;
  }
  return bind;
}

/**
 * FIXTURE-DOMAIN stand-in for the real Orchard receiver derivation
 * (DiversifyHash(d) then pk_d = [ivk] g_d). ZainoScanBackend replaces this with
 * actual Pallas curve derivation against a real diversified address. Kept identical
 * on the produce (backend) and check (predicate is challenge-only) sides so the
 * receiver binding is enforced consistently.
 */
export function deriveFixtureReceiver(diversifier_hex: string, ivk_id: string): string {
  return sha256Hex(`zap402.fixture.receiver.v1|${ivk_id}|${diversifier_hex}`);
}

/**
 * Fixture Orchard address: like a real diversified address it reveals the
 * diversifier (payer needs it to build the note) and commits to the ivk-derived
 * receiver. Real addresses replace this with the actual Orchard unified-address
 * encoding. Format: "<diversifier_hex>.<receiver>".
 */
export function fixtureAddress(diversifier_hex: string, ivk_id: string): string {
  return `${diversifier_hex}.${deriveFixtureReceiver(diversifier_hex, ivk_id)}`;
}

/** Recover the diversifier a payer needs from a fixture address. */
export function diversifierFromFixtureAddress(address: string): string {
  const d = address.split(".")[0] ?? "";
  return d;
}

export interface ScanVerifyPolicy {
  min_conf: number;
  accept_seen: boolean;
  clock_skew_ms: number;
  reorg_safe_depth: number;
  dust_floor: number;
}

export const DEFAULT_SCAN_POLICY: ScanVerifyPolicy = {
  min_conf: 10,
  accept_seen: false,
  clock_skew_ms: 60_000,
  reorg_safe_depth: 100,
  dust_floor: 1,
};

export interface ScanVerifyResult {
  ok: boolean;
  settlement_state: Zap402SettlementState;
  errors: string[];
}

/** Fail-closed merchant verification predicate over (evidence, challenge, policy). */
export function verifyScanEvidence(
  evidence: Zap402OrchardEvidence,
  challenge: Zap402Challenge,
  policy: ScanVerifyPolicy = DEFAULT_SCAN_POLICY,
): ScanVerifyResult {
  const errors: string[] = [];
  const chHash = hashZap402Challenge(challenge);

  // 1. Shape
  if (evidence.type !== "zap1.x402.orchard_evidence") errors.push("evidence: wrong type");
  if (!Number.isSafeInteger(evidence.note_value_zat) || evidence.note_value_zat < 0) {
    errors.push("evidence: note value not a safe non-negative integer");
  }

  // 2. Challenge bind
  if (evidence.challenge_hash !== chHash) errors.push("evidence: challenge hash mismatch");

  // 3. Receiver match (recomputed by the backend, compared to challenge)
  if (evidence.recipient_receiver !== challenge.recipient_id) errors.push("evidence: receiver mismatch");

  // 4. Memo bind (strict decode; consistency + binding)
  let memo: Buffer | null = null;
  try {
    memo = Buffer.from(evidence.memo_raw_hex, "hex");
  } catch {
    memo = null;
  }
  const bind = memo ? decodeMemo512(memo) : null;
  if (!bind) {
    errors.push("evidence: memo malformed");
  } else {
    if (!constantTimeEqualHex(bind, evidence.memo_bind_hex)) errors.push("evidence: memo_bind_hex inconsistent");
    if (!constantTimeEqualHex(bind, memoBind(chHash))) errors.push("evidence: memo not bound to this challenge");
  }

  // 5. Amount vs policy
  if (evidence.note_value_zat < policy.dust_floor) errors.push("evidence: below dust floor");
  if (challenge.amount_policy === "exact") {
    if (evidence.note_value_zat !== challenge.amount_zat) errors.push("evidence: amount not exact");
  } else if (evidence.note_value_zat < challenge.amount_zat) {
    errors.push("evidence: amount below minimum");
  }

  // 6. Confirmation / state consistency
  const conf = evidence.confirmations;
  let derived: Zap402SettlementState = "seen";
  if (!Number.isSafeInteger(conf) || conf < 0) {
    errors.push("evidence: confirmations invalid");
  } else if (conf >= policy.min_conf) {
    derived = "confirmed";
  } else {
    // Every depth below min_conf is "seen" and gated by accept_seen (not just 0-conf).
    derived = "seen";
    if (!policy.accept_seen) errors.push("evidence: below min_conf, seen not accepted");
  }
  if (evidence.settlement_state === "confirmed" && conf < policy.min_conf) {
    errors.push("evidence: claims confirmed below min_conf");
  }

  // 7. Freshness (submission clock, not confirmation depth)
  const firstSeen = Date.parse(evidence.first_seen_at);
  const deadline = Date.parse(challenge.expires_at);
  if (Number.isNaN(firstSeen) || Number.isNaN(deadline)) {
    errors.push("evidence: unparseable timestamps");
  } else if (firstSeen > deadline + policy.clock_skew_ms) {
    errors.push("evidence: paid after challenge expiry");
  }

  return { ok: errors.length === 0, settlement_state: derived, errors };
}
