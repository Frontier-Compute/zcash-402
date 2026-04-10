/**
 * Construct a shielded ZEC payment for x402 terms.
 *
 * Uses the Zebra RPC to build and sign a shielded transaction.
 * In production, this integrates with zcash-ika for split-key MPC signing
 * so the agent never holds the full spending key.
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
