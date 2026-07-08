import type { FixtureScanBackend } from "./fixture_backend.js";
import type { Zap402Challenge, Zap402PaymentEnvelope, Zap402SettlementState } from "./types.js";
/**
 * Payer-built X-PAYMENT envelope referencing a paid challenge. Carries only the
 * challenge_hash: the server looks the challenge up from its own issued store, so
 * echoing the full challenge (exact amount + recipient) into an HTTP request
 * header would leak cleartext to proxies/logs with no reader.
 */
export declare function buildPaymentEnvelope(challenge: Zap402Challenge): Zap402PaymentEnvelope;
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
export declare function simulateShieldedPayment(backend: FixtureScanBackend, challenge: Zap402Challenge, opts?: SimulatePaymentOptions): void;
