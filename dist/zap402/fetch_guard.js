import { DedupStoreFullError } from "./dedup_store.js";
import { Zap402Facilitator } from "./facilitator.js";
import { base64urlEncode } from "./canonical.js";
function jsonResponse(status, body, headers = {}) {
    return new Response(JSON.stringify(body, null, 2), {
        status,
        headers: {
            "content-type": "application/json",
            ...headers,
        },
    });
}
function receiptHeaderValue(receipt) {
    return base64urlEncode(JSON.stringify(receipt));
}
/**
 * Fetch-native guard for Cloudflare Workers, Hono, and other edge runtimes.
 *
 * One guard instance = one priced route. Unpaid requests receive the same x402
 * 402 challenge as the Node guard. Paid requests run the handler and receive:
 *   - x-payment-response: x402 settlement response
 *   - x-zap402-receipt: base64url(JSON public receipt), unless disabled
 */
export function createZap402FetchGuard(options = {}) {
    const { receiptHeader = "x-zap402-receipt", ...facilitatorOptions } = options;
    const facilitator = new Zap402Facilitator(facilitatorOptions);
    return {
        facilitator,
        protect(handler) {
            return async (request) => {
                try {
                    const payment = request.headers.get("x-payment");
                    if (!payment) {
                        const issued = await facilitator.issue();
                        return jsonResponse(issued.status, issued.body, issued.headers);
                    }
                    const settled = await facilitator.settle(payment);
                    if (!settled.ok)
                        return jsonResponse(settled.status, settled.body);
                    const response = await handler(request, { receipt: settled.receipt });
                    const out = new Response(response.body, response);
                    out.headers.set("x-payment-response", settled.settlementResponseB64);
                    if (receiptHeader)
                        out.headers.set(receiptHeader, receiptHeaderValue(settled.receipt));
                    return out;
                }
                catch (err) {
                    if (err instanceof DedupStoreFullError)
                        return jsonResponse(503, { error: "busy" });
                    return jsonResponse(500, { error: "internal" });
                }
            };
        },
    };
}
