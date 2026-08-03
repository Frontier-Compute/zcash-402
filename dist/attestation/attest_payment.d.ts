/**
 * Attest an x402 payment via the ZAP1 protocol.
 *
 * Creates a HOSTING_PAYMENT attestation event containing the
 * payment txid, resource URL, and amount. The attestation is
 * submitted to ZAP1 as a Merkle leaf. Anchor status is reported by the ZAP1 service and may be pending.
 */
import type { PaymentTransaction } from "../x402/construct_payment.js";
import type { PaymentTerms } from "../x402/negotiate.js";
export interface AttestationReceipt {
    leaf_hash: string;
    event_type: string;
    anchor_block: number;
    timestamp: string;
}
export declare function attestPayment(tx: PaymentTransaction, resourceUrl: string, terms: PaymentTerms): Promise<AttestationReceipt>;
