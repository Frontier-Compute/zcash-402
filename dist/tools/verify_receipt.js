import { z } from "zod";
import { assertValidLeafHash } from "../validation.js";
import { store } from "../store.js";
const VerifyReceiptInput = z.object({
    leaf_hash: z.string().describe("The ZAP1 attestation leaf hash from a prior payment receipt."),
});
export function registerVerifyReceiptTool(server) {
    server.tool("verify_receipt", "Verify a ZAP1 attestation receipt from a prior x402 payment. Returns the Merkle proof and anchor status.", VerifyReceiptInput.shape, async ({ leaf_hash }) => {
        try {
            // Input validation: leaf_hash must be 64 hex chars
            assertValidLeafHash(leaf_hash);
            // Dedup check: return cached verification if available
            const cached = store.findVerification(leaf_hash);
            if (cached) {
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify({
                                verified: cached.verified,
                                previously_verified: true,
                                leaf_hash,
                                proof: cached.proof,
                                protocol: "x402",
                            }, null, 2),
                        }],
                };
            }
            const apiUrl = process.env.ZAP1_API_URL ?? "https://api.frontiercompute.cash";
            const res = await fetch(`${apiUrl}/verify/${leaf_hash}/proof.json`);
            if (!res.ok) {
                return {
                    content: [{ type: "text", text: `verification failed: ${res.status} ${res.statusText}` }],
                    isError: true,
                };
            }
            const proof = await res.json();
            // Cache the verification result for dedup
            store.recordVerification({
                leaf_hash,
                verified: true,
                proof,
                timestamp: new Date().toISOString(),
            });
            return {
                content: [{
                        type: "text",
                        text: JSON.stringify({
                            verified: true,
                            previously_verified: false,
                            leaf_hash,
                            proof,
                            protocol: "x402",
                        }, null, 2),
                    }],
            };
        }
        catch (err) {
            return {
                content: [{ type: "text", text: `receipt verification failed: ${err}` }],
                isError: true,
            };
        }
    });
}
