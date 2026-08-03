import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { DedupStoreFullError } from "./dedup_store.js";
import { Zap402Facilitator } from "./facilitator.js";
function json(res, status, body, headers = {}) {
    const payload = JSON.stringify(body, null, 2);
    res.writeHead(status, {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(payload).toString(),
        ...headers,
    });
    res.end(payload);
}
export function createZap402Server(options = {}) {
    const facilitator = new Zap402Facilitator(options);
    const resource = facilitator.resource;
    const server = createServer((req, res) => {
        void handle(req, res).catch((err) => {
            if (err instanceof DedupStoreFullError)
                json(res, 503, { error: "busy" });
            else
                json(res, 500, { error: "internal" });
        });
    });
    async function handle(req, res) {
        if (req.method !== "GET" || req.url !== resource) {
            json(res, 404, { error: "not_found" });
            return;
        }
        const paymentHeader = req.headers["x-payment"];
        if (!paymentHeader) {
            const r = await facilitator.issue();
            json(res, r.status, r.body, r.headers);
            return;
        }
        const headerValue = Array.isArray(paymentHeader) ? paymentHeader[0] : paymentHeader;
        const r = await facilitator.settle(headerValue);
        if (!r.ok) {
            json(res, r.status, r.body);
            return;
        }
        json(res, 200, {
            ok: true,
            resource: "paid demo unlocked",
            verification_level: "merchant_verified_payment",
            receipt: r.receipt,
        }, {
            "x-payment-response": r.settlementResponseB64,
        });
    }
    return {
        server,
        ctx: {
            server,
            facilitator,
            facilitatorSigner: facilitator.facilitatorSigner,
            merchantSigner: facilitator.merchantSigner,
            backend: facilitator.backend,
            ivk_id: facilitator.ivk_id,
        },
    };
}
export async function startZap402Server(options = {}) {
    const { server, ctx } = createZap402Server(options);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string")
        throw new Error("server did not bind to a TCP address");
    const url = `http://127.0.0.1:${address.port}${options.resource ?? "/paid/demo"}`;
    return {
        ...ctx,
        url,
        close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
    };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const started = await startZap402Server();
    process.stdout.write(`zap402 P1 server listening on ${started.url}\n`);
}
