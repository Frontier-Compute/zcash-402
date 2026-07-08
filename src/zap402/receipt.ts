import { hashJson, hmacHex } from "./canonical.js";
import { hashZap402Challenge } from "./challenge.js";
import {
  importPublicKey,
  keyId,
  signJsonEd25519,
  verifyJsonEd25519,
  type Ed25519Signer,
} from "./signing_ed25519.js";
import type {
  Zap402Challenge,
  Zap402KeyDirectory,
  Zap402KeyRecord,
  Zap402OrchardEvidence,
  Zap402Receipt,
  Zap402SettlementState,
  Zap402VerificationResult,
} from "./types.js";

export type BucketGranularity = "hour" | "day";

/** Digest over every non-signature field; welds the whole body under merchant_sig. */
export function receiptDigest(r: Zap402Receipt): string {
  const { facilitator_sig: _f, merchant_sig: _m, ...core } = r;
  void _f;
  void _m;
  return hashJson(core);
}

export function facilitatorPayload(r: Zap402Receipt) {
  return {
    tag: "zap402.fac.v1",
    challenge_hash: r.challenge_hash,
    evidence_hash: r.evidence_hash,
    payment_ref_hash: r.payment_ref_hash,
    settlement_state: r.settlement_state,
    facilitator_key_id: r.facilitator_key_id,
  };
}

export function merchantPayload(r: Zap402Receipt) {
  return {
    tag: "zap402.mer.v1",
    merchant_key_id: r.merchant_key_id,
    facilitator_key_id: r.facilitator_key_id,
    facilitator_sig: r.facilitator_sig,
    receipt_digest: receiptDigest(r),
  };
}

function ceilBucket(iso: string, granularity: BucketGranularity): string {
  const t = new Date(iso).getTime();
  const unit = granularity === "day" ? 86_400_000 : 3_600_000;
  return new Date(Math.ceil(t / unit) * unit).toISOString();
}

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

export function createZap402Receipt(input: CreateReceiptInput): Zap402Receipt {
  const { challenge, evidence, k_ch } = input;
  const receipt: Zap402Receipt = {
    type: "zap1.x402.payment_receipt",
    version: "1",
    challenge_hash: hashZap402Challenge(challenge),
    resource_hash: challenge.resource_hash,
    origin_hash: hmacHex(k_ch, `zap402.origin.v1|${challenge.origin}`),
    asset: "ZEC",
    rail: "zcash_orchard",
    amount_policy: challenge.amount_policy,
    settlement_state: input.settlement_state,
    payment_ref_hash: hmacHex(k_ch, `zap402.payref.v1|${evidence.note_commitment_hex}`),
    recipient_view_key_id: hmacHex(k_ch, `zap402.ivkid.v1|${input.ivk_id}`),
    evidence_hash: hashJson(evidence),
    expires_bucket: ceilBucket(challenge.expires_at, input.bucketGranularity ?? "hour"),
    revocable_until_depth: input.reorg_safe_depth ?? 100,
    nonce: challenge.nonce,
    epoch_id: challenge.epoch_id,
    facilitator_key_id: input.facilitatorSigner.keyId,
    merchant_key_id: input.merchantSigner.keyId,
    facilitator_sig: "",
    merchant_sig: "",
  };
  receipt.facilitator_sig = signJsonEd25519(facilitatorPayload(receipt), input.facilitatorSigner.privateKey);
  receipt.merchant_sig = signJsonEd25519(merchantPayload(receipt), input.merchantSigner.privateKey);
  return receipt;
}

export interface VerifyReceiptOptions {
  now?: Date;
  challenge?: Zap402Challenge;
  /** true iff this verifier issued the given nonce (AR1-A4 cross-origin replay). */
  isSelfIssuedNonce?: (nonce: string) => boolean;
  /** true iff the challenge origin/resource belong to this verifier (AR1-A4). */
  ownsChallenge?: (challenge: Zap402Challenge) => boolean;
}

function resolveKey(
  dir: Zap402KeyDirectory,
  id: string,
  role: string,
  now: Date,
  expiresBucket: string,
  errors: string[],
): Zap402KeyRecord | null {
  const record = dir[id];
  if (!record) {
    errors.push(`${role}: key id not in directory`);
    return null;
  }
  if (record.revoked) errors.push(`${role}: key revoked`);
  let derived: string;
  try {
    derived = keyId(importPublicKey(record.spki_b64u));
  } catch {
    errors.push(`${role}: directory key unparseable`);
    return null;
  }
  if (derived !== id) {
    errors.push(`${role}: directory key does not match key id`);
    return null;
  }
  const nb = Date.parse(record.not_before);
  const na = Date.parse(record.not_after);
  if (Number.isNaN(nb) || Number.isNaN(na)) {
    // Fail closed: a malformed validity window must not silently disable the check.
    errors.push(`${role}: key validity dates unparseable`);
    return null;
  }
  if (now.getTime() < nb) errors.push(`${role}: key not yet valid`);
  if (Date.parse(expiresBucket) > na) errors.push(`${role}: receipt outlives key validity`);
  return record;
}

/** Third-party receipt_integrity verification against a key directory. */
export function verifyReceiptIntegrity(
  receipt: Zap402Receipt,
  dir: Zap402KeyDirectory,
  opts: VerifyReceiptOptions = {},
): Zap402VerificationResult {
  const errors: string[] = [];
  const now = opts.now ?? new Date();

  const facRecord = resolveKey(dir, receipt.facilitator_key_id, "facilitator", now, receipt.expires_bucket, errors);
  const merRecord = resolveKey(dir, receipt.merchant_key_id, "merchant", now, receipt.expires_bucket, errors);

  if (facRecord && !verifyJsonEd25519(facilitatorPayload(receipt), facRecord.spki_b64u, receipt.facilitator_sig)) {
    errors.push("facilitator signature invalid");
  }
  if (merRecord && !verifyJsonEd25519(merchantPayload(receipt), merRecord.spki_b64u, receipt.merchant_sig)) {
    errors.push("merchant signature invalid");
  }

  if (Date.parse(receipt.expires_bucket) <= now.getTime()) errors.push("receipt expired");

  if (opts.challenge) {
    const c = opts.challenge;
    if (receipt.challenge_hash !== hashZap402Challenge(c)) errors.push("challenge hash mismatch");
    if (receipt.resource_hash !== c.resource_hash) errors.push("resource hash mismatch");
    if (receipt.nonce !== c.nonce) errors.push("nonce mismatch");
    if (receipt.epoch_id !== c.epoch_id) errors.push("epoch mismatch");
    if (opts.ownsChallenge && !opts.ownsChallenge(c)) errors.push("challenge not owned by this verifier");
    if (opts.isSelfIssuedNonce && !opts.isSelfIssuedNonce(c.nonce)) errors.push("nonce not self-issued");
  }

  return { ok: errors.length === 0, level: "receipt_integrity", errors, receipt };
}
