import { randomBytes } from "node:crypto";

import { hashJson, hmacHex, randomKeyHex, sha256Hex } from "./canonical.js";
import {
  importPublicKey,
  keyId,
  signJsonEd25519,
  verifyJsonEd25519,
  type Ed25519Signer,
} from "./signing_ed25519.js";
import type { Zap402Challenge, Zap402KeyDirectory, Zap402SignedChallenge } from "./types.js";

// Amount bounds. MAX_MONEY (2.1e15 zat) is below Number.MAX_SAFE_INTEGER.
export const DUST_FLOOR = 1;
export const MAX_MONEY = 2_100_000_000_000_000;

export const MEMO_PREFIX = "zap402.v1 ";
export const MEMO_LEN = 512;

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

export function createZap402Challenge(input: CreateChallengeInput): CreatedChallenge {
  if (!Number.isSafeInteger(input.amount_zat) || input.amount_zat < DUST_FLOOR || input.amount_zat > MAX_MONEY) {
    throw new Error(`amount_zat out of range [${DUST_FLOOR}, ${MAX_MONEY}]`);
  }
  const method = input.method.toUpperCase();
  const nonce = randomBytes(16).toString("hex");
  const k_ch = randomKeyHex();
  const resource_hash = hmacHex(k_ch, `zap402.resource.v1|${method} ${input.origin}${input.resource}`);
  const expires_at = new Date(Date.now() + (input.ttl_seconds ?? 300) * 1000).toISOString();
  const challenge: Zap402Challenge = {
    type: "zap1.x402.challenge",
    version: "1",
    scheme: "zap1-zec-orchard",
    network: "zcash-mainnet",
    origin: input.origin,
    method,
    resource: input.resource,
    resource_hash,
    asset: "ZEC",
    rail: "zcash_orchard",
    amount_zat: input.amount_zat,
    amount_policy: input.amount_policy ?? "exact",
    recipient_id: input.recipient_id,
    nonce,
    expires_at,
    epoch_id: input.epoch_id,
  };
  return { challenge, k_ch };
}

export function hashZap402Challenge(challenge: Zap402Challenge): string {
  return hashJson(challenge);
}

export function isChallengeExpired(challenge: Zap402Challenge, now = new Date()): boolean {
  return new Date(challenge.expires_at).getTime() <= now.getTime();
}

export function signChallenge(challenge: Zap402Challenge, merchant: Ed25519Signer): Zap402SignedChallenge {
  const challenge_hash = hashZap402Challenge(challenge);
  const challenge_sig = signJsonEd25519(
    { tag: "zap402.chal.v1", challenge_hash, merchant_key_id: merchant.keyId },
    merchant.privateKey,
  );
  return { challenge, merchant_key_id: merchant.keyId, challenge_sig };
}

export function verifySignedChallenge(sc: Zap402SignedChallenge, dir: Zap402KeyDirectory): boolean {
  const record = dir[sc.merchant_key_id];
  if (!record || record.revoked) return false;
  // keyId is an index only; the directory pubkey is authoritative (AR1-A6).
  let derivedId: string;
  try {
    derivedId = keyId(importPublicKey(record.spki_b64u));
  } catch {
    return false;
  }
  if (derivedId !== sc.merchant_key_id) return false;
  const challenge_hash = hashZap402Challenge(sc.challenge);
  return verifyJsonEd25519(
    { tag: "zap402.chal.v1", challenge_hash, merchant_key_id: sc.merchant_key_id },
    record.spki_b64u,
    sc.challenge_sig,
  );
}

/** Memo binding derivation (payer-computable, PUBLIC inputs only). */
export function memoBind(challenge_hash: string): string {
  return sha256Hex(`zap402.memo.bind.v1|${challenge_hash}`);
}

/** Build the 512-byte Orchard memo: prefix + bind, zero-padded. */
export function computeMemo512(challenge_hash: string): Buffer {
  const memo = Buffer.alloc(MEMO_LEN, 0);
  Buffer.from(MEMO_PREFIX + memoBind(challenge_hash), "utf8").copy(memo);
  return memo;
}
