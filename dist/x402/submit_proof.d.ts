/**
 * Submit x402 payment proof back to the resource server.
 *
 * After paying, sends the txid and attestation receipt to the
 * resource server to unlock access.
 *
 * Hardening: validates payment amount is within slippage tolerance
 * of negotiated terms before submitting proof.
 */
import type { PaymentTransaction } from "./construct_payment.js";
import type { AttestationReceipt } from "../attestation/attest_payment.js";
import type { PaymentTerms } from "./negotiate.js";
export interface AccessGrant {
    token: string;
    expires_at: string;
    resource_url: string;
}
export declare function submitProof(resourceUrl: string, tx: PaymentTransaction, receipt: AttestationReceipt, terms?: PaymentTerms): Promise<AccessGrant>;
