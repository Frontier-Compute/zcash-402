import { DedupStoreFullError } from "./dedup_store.js";
import { Zap402Facilitator } from "./facilitator.js";
function sendJson(res, status, body, headers = {}) {
    const payload = JSON.stringify(body, null, 2);
    res.writeHead(status, {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(payload).toString(),
        ...headers,
    });
    res.end(payload);
}
/**
 * Drop-in payment gate for any Node HTTP handler:
 *
 *   const guard = createZap402Guard({ amount_zat: 25_000, resource: "/paid/report" });
 *   http.createServer(guard.protect((req, res) => { res.end("the paid thing"); }));
 *
 * Unpaid requests get an x402 402 challenge; a verified payment runs the handler
 * with the receipt attached at req.zap402. One guard instance = one priced route.
 */
export function createZap402Guard(options = {}) {
    const facilitator = new Zap402Facilitator(options);
    return {
        facilitator,
        protect(handler) {
            return async (req, res) => {
                try {
                    const header = req.headers["x-payment"];
                    if (!header) {
                        const issued = await facilitator.issue();
                        sendJson(res, issued.status, issued.body, issued.headers);
                        return;
                    }
                    const headerValue = Array.isArray(header) ? header[0] : header;
                    const settled = await facilitator.settle(headerValue);
                    if (!settled.ok) {
                        sendJson(res, settled.status, settled.body);
                        return;
                    }
                    res.setHeader("x-payment-response", settled.settlementResponseB64);
                    req.zap402 = { receipt: settled.receipt };
                    await handler(req, res);
                }
                catch (err) {
                    if (err instanceof DedupStoreFullError)
                        sendJson(res, 503, { error: "busy" });
                    else
                        sendJson(res, 500, { error: "internal" });
                }
            };
        },
    };
}
