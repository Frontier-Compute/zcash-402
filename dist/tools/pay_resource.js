import { z } from "zod";
import { negotiatePayment } from "../x402/negotiate.js";
import { constructPayment } from "../x402/construct_payment.js";
import { submitProof } from "../x402/submit_proof.js";
import { attestPayment } from "../attestation/attest_payment.js";
import { assertValidPaymentUrl } from "../validation.js";
import { store } from "../store.js";
const PayResourceInput = z.object({
    url: z.string().describe("The URL of the x402-gated HTTP resource to pay for."),
    max_zat: z.number().optional().describe("Maximum amount in zatoshis to pay. Rejects if the resource demands more."),
});
export function registerPayResourceTool(server) {
    server.tool("pay_resource", "Pay for an x402-gated HTTP resource using the configured shielded ZEC wallet/RPC path and submit a ZAP1 attestation receipt.", PayResourceInput.shape, async ({ url, max_zat }) => {
        try {
            // Input validation: URL must be HTTPS
            assertValidPaymentUrl(url);
            // Dedup check: return cached result if we already paid for this URL recently
            const prior = store.findByUrl(url);
            if (prior) {
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify({
                                status: "previously_paid",
                                url,
                                amount_zat: prior.amount_zat,
                                txid: prior.txid,
                                attestation_leaf: prior.leaf_hash,
                                // access_token omitted: prevents cross-caller token leakage in shared process
                            }, null, 2),
                        }],
                };
            }
            // Step 1: negotiate with the resource server
            // (negotiate.ts now validates amount > dust threshold and address format)
            const terms = await negotiatePayment(url);
            if (max_zat && terms.amount_zat > max_zat) {
                return {
                    content: [{ type: "text", text: `rejected: resource demands ${terms.amount_zat} zat, max is ${max_zat}` }],
                    isError: true,
                };
            }
            // Step 2: construct the shielded ZEC payment
            // (construct_payment.ts now validates txid format)
            const tx = await constructPayment(terms);
            // Step 3: attest the payment via ZAP1
            const receipt = await attestPayment(tx, url, terms);
            // Step 4: submit proof back to resource server (with slippage check)
            const access = await submitProof(url, tx, receipt, terms);
            // Record successful payment for dedup
            store.recordPayment({
                txid: tx.txid,
                url,
                amount_zat: terms.amount_zat,
                leaf_hash: receipt.leaf_hash,
                access_token: access.token,
                timestamp: new Date().toISOString(),
                protocol: "x402",
            });
            return {
                content: [{
                        type: "text",
                        text: JSON.stringify({
                            status: "paid",
                            url,
                            amount_zat: terms.amount_zat,
                            txid: tx.txid,
                            attestation_leaf: receipt.leaf_hash,
                            access_token: access.token,
                            protocol: "x402",
                        }, null, 2),
                    }],
            };
        }
        catch (err) {
            return {
                content: [{ type: "text", text: `payment failed: ${err}` }],
                isError: true,
            };
        }
    });
}
