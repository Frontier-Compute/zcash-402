import { randomBytes } from "node:crypto";

import { computeMemo512, hashZap402Challenge } from "./challenge.js";
import type { FixtureScanBackend } from "./fixture_backend.js";
import { diversifierFromFixtureAddress } from "./orchard_scan.js";
import type { Zap402Challenge, Zap402PaymentEnvelope, Zap402SettlementState } from "./types.js";

/**
 * Payer-built X-PAYMENT envelope referencing a paid challenge. Carries only the
 * challenge_hash: the server looks the challenge up from its own issued store, so
 * echoing the full challenge (exact amount + recipient) into an HTTP request
 * header would leak cleartext to proxies/logs with no reader.
 */
export function buildPaymentEnvelope(challenge: Zap402Challenge): Zap402PaymentEnvelope {
  return {
    x402Version: 1,
    scheme: "zap1-zec-orchard",
    network: "zcash-mainnet",
    payload: { challenge_hash: hashZap402Challenge(challenge) },
  };
}

export interface SimulatePaymentOptions {
  value_zat?: number;
  confirmations?: number;
  block_height?: number | null;
  first_seen_at?: string;
  settlement_state?: Zap402SettlementState;
  memo512?: Buffer;
  note_commitment_hex?: string;
}

/**
 * Fixture stand-in for a real shielded wallet send: registers the note the
 * merchant's IVK scan will find. A real payer uses a Zcash wallet and the note
 * never enters this process; this exists only to drive the fixture backend.
 */
export function simulateShieldedPayment(
  backend: FixtureScanBackend,
  challenge: Zap402Challenge,
  opts: SimulatePaymentOptions = {},
): void {
  const challenge_hash = hashZap402Challenge(challenge);
  const diversifier_hex = diversifierFromFixtureAddress(challenge.recipient_id);
  const confirmations = opts.confirmations ?? 12;
  backend.addNote({
    challenge_hash,
    diversifier_hex,
    value_zat: opts.value_zat ?? challenge.amount_zat,
    memo512: opts.memo512 ?? computeMemo512(challenge_hash),
    txid: randomBytes(32).toString("hex"),
    action_index: 0,
    note_commitment_hex: opts.note_commitment_hex ?? randomBytes(32).toString("hex"),
    block_height: opts.block_height ?? 3_400_000,
    block_hash: randomBytes(32).toString("hex"),
    confirmations,
    first_seen_at: opts.first_seen_at ?? new Date().toISOString(),
    settlement_state: opts.settlement_state ?? (confirmations >= 10 ? "confirmed" : "seen"),
  });
}
