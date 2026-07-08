/**
 * Construct a shielded ZEC payment for x402 terms.
 *
 * Uses the configured Zebra RPC wallet path to build and submit a shielded transaction.
 * Split-key custody is a separate integration layer; this module does not claim it.
 *
 * Hardening: validates txid format (64 hex chars) after construction.
 */
import type { PaymentTerms } from "./negotiate.js";
export interface PaymentTransaction {
    txid: string;
    raw_hex: string;
    amount_zat: number;
    recipient: string;
    memo: string;
}
export declare function constructPayment(terms: PaymentTerms): Promise<PaymentTransaction>;
