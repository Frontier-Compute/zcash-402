import { z } from "zod";
import { negotiatePayment } from "../x402/negotiate.js";
import { constructPayment } from "../x402/construct_payment.js";
import { submitProof } from "../x402/submit_proof.js";
import { attestPayment } from "../attestation/attest_payment.js";
const PayResourceInput = z.object({
    url: z.string().describe("The URL of the x402-gated HTTP resource to pay for."),
    max_zat: z.number().optional().describe("Maximum amount in zatoshis to pay. Rejects if the resource demands more."),
});
export function registerPayResourceTool(server) {
    server.tool("pay_resource", "Pay for an x402-gated HTTP resource using shielded ZEC. The payment is constructed via split-key MPC signing (Ika) and attested via ZAP1.", PayResourceInput.shape, async ({ url, max_zat }) => {
        try {
            // Step 1: negotiate with the resource server
            const terms = await negotiatePayment(url);
            if (max_zat && terms.amount_zat > max_zat) {
                return {
                    content: [{ type: "text", text: `rejected: resource demands ${terms.amount_zat} zat, max is ${max_zat}` }],
                    isError: true,
                };
            }
            // Step 2: construct the shielded ZEC payment
            const tx = await constructPayment(terms);
            // Step 3: attest the payment via ZAP1
            const receipt = await attestPayment(tx, url, terms);
            // Step 4: submit proof back to resource server
            const access = await submitProof(url, tx, receipt);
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
