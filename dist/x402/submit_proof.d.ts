/**
 * Submit x402 payment proof back to the resource server.
 *
 * After paying, sends the txid and attestation receipt to the
 * resource server to unlock access.
 */
import type { PaymentTransaction } from "./construct_payment.js";
import type { AttestationReceipt } from "../attestation/attest_payment.js";
export interface AccessGrant {
    token: string;
    expires_at: string;
    resource_url: string;
}
export declare function submitProof(resourceUrl: string, tx: PaymentTransaction, receipt: AttestationReceipt): Promise<AccessGrant>;
