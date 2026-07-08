/**
 * x402 payment negotiation.
 *
 * Sends an initial request to a resource URL. If the server returns
 * HTTP 402 Payment Required with x402 headers, extracts the payment
 * terms (amount, address, network, memo).
 *
 * Hardening: validates amount (finite, positive, above dust threshold)
 * and recipient address format before returning terms.
 */
export interface PaymentTerms {
    amount_zat: number;
    recipient_address: string;
    network: string;
    memo: string;
    resource_url: string;
    payment_id: string;
}
export declare function negotiatePayment(url: string): Promise<PaymentTerms>;
