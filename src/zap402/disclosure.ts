import { hashJson, hmacHex } from "./canonical.js";
import { hashZap402Challenge } from "./challenge.js";
import { verifyScanEvidence, type ScanVerifyPolicy } from "./orchard_scan.js";
import { verifyReceiptIntegrity } from "./receipt.js";
import { importPublicKey, keyId, signJsonEd25519, verifyJsonEd25519, type Ed25519Signer } from "./signing_ed25519.js";
import type {
  Zap402Challenge,
  Zap402DisclosurePacket,
  Zap402KeyDirectory,
  Zap402OrchardEvidence,
  Zap402Receipt,
  Zap402VerificationResult,
} from "./types.js";

function disclosureBody(p: Omit<Zap402DisclosurePacket, "disclosure_sig">) {
  return {
    tag: "zap402.disc.v1",
    type: p.type,
    version: p.version,
    receipt: p.receipt,
    challenge: p.challenge,
    evidence: p.evidence,
    k_ch: p.k_ch,
    disclosed_at: p.disclosed_at,
  };
}

export interface BuildDisclosureInput {
  receipt: Zap402Receipt;
  challenge: Zap402Challenge;
  evidence: Zap402OrchardEvidence;
  k_ch: string;
  disclosed_at: string;
  merchantSigner: Ed25519Signer;
}

export function buildDisclosure(input: BuildDisclosureInput): Zap402DisclosurePacket {
  const base = {
    type: "zap1.x402.disclosure" as const,
    version: "1" as const,
    receipt: input.receipt,
    challenge: input.challenge,
    evidence: input.evidence,
    k_ch: input.k_ch,
    disclosed_at: input.disclosed_at,
  };
  const disclosure_sig = signJsonEd25519(disclosureBody(base), input.merchantSigner.privateKey);
  return { ...base, disclosure_sig };
}

export interface VerifyDisclosureOptions {
  now?: Date;
  policy?: ScanVerifyPolicy;
  /** Optional on-chain existence check for the note commitment (AR3-S8). */
  checkCmxOnChain?: (cmx: string) => Promise<boolean>;
}

/** Confirm a hash-only receipt maps to a real scanned payment, revealing one payment to the auditor. */
export async function verifyDisclosure(
  packet: Zap402DisclosurePacket,
  dir: Zap402KeyDirectory,
  opts: VerifyDisclosureOptions = {},
): Promise<Zap402VerificationResult> {
  const errors: string[] = [];
  const { receipt, challenge, evidence, k_ch } = packet;

  // 1. Disclosure signature (merchant key from the receipt).
  const merRecord = dir[receipt.merchant_key_id];
  if (!merRecord) {
    errors.push("disclosure: merchant key not in directory");
  } else {
    let derived = "";
    try {
      derived = keyId(importPublicKey(merRecord.spki_b64u));
    } catch {
      errors.push("disclosure: merchant key unparseable");
    }
    if (derived && derived !== receipt.merchant_key_id) errors.push("disclosure: merchant key id mismatch");
    const { disclosure_sig: _s, ...body } = packet;
    void _s;
    if (!verifyJsonEd25519(disclosureBody(body), merRecord.spki_b64u, packet.disclosure_sig)) {
      errors.push("disclosure: signature invalid");
    }
  }

  // 2. The disclosed k_ch reproduces every keyed PUBLIC field.
  const rh = hmacHex(k_ch, `zap402.resource.v1|${challenge.method} ${challenge.origin}${challenge.resource}`);
  if (rh !== receipt.resource_hash) errors.push("disclosure: resource_hash does not derive from k_ch");
  if (hmacHex(k_ch, `zap402.origin.v1|${challenge.origin}`) !== receipt.origin_hash) {
    errors.push("disclosure: origin_hash does not derive from k_ch");
  }
  if (hmacHex(k_ch, `zap402.ivkid.v1|${evidence.ivk_id}`) !== receipt.recipient_view_key_id) {
    errors.push("disclosure: recipient_view_key_id does not derive from k_ch");
  }
  if (hmacHex(k_ch, `zap402.payref.v1|${evidence.note_commitment_hex}`) !== receipt.payment_ref_hash) {
    errors.push("disclosure: payment_ref_hash does not derive from k_ch");
  }

  // 3. Commitments.
  if (hashJson(evidence) !== receipt.evidence_hash) errors.push("disclosure: evidence_hash mismatch");
  if (hashZap402Challenge(challenge) !== receipt.challenge_hash) errors.push("disclosure: challenge_hash mismatch");

  // 4. Merchant scan predicate.
  const scan = verifyScanEvidence(evidence, challenge, opts.policy);
  if (!scan.ok) errors.push(...scan.errors.map((e) => `disclosure/scan: ${e}`));

  // 5. Receipt integrity.
  const integrity = verifyReceiptIntegrity(receipt, dir, { now: opts.now });
  if (!integrity.ok) errors.push(...integrity.errors.map((e) => `disclosure/integrity: ${e}`));

  // Optional on-chain existence.
  if (opts.checkCmxOnChain) {
    const exists = await opts.checkCmxOnChain(evidence.note_commitment_hex);
    if (!exists) errors.push("disclosure: note commitment not found on chain");
  }

  return { ok: errors.length === 0, level: "auditor_disclosed_payment", errors, receipt };
}
