import { buildPaymentEnvelope } from "./pay.js";
import { encodePaymentEnvelope } from "./wire.js";
/**
 * A fetch-shaped wrapper that transparently handles ZAP-402: on a 402 it reads
 * the signed challenge, checks the price against a spend cap, pays via the
 * supplied callback, and retries with X-PAYMENT. The caller writes ordinary
 * fetch code and never sees the 402:
 *
 *   const f = createZap402Fetch({ pay, maxAmountZat: 100_000 });
 *   const data = await (await f("https://api.example/paid/report")).json();
 *
 * Non-402 responses and non-ZAP-402 402s are passed through untouched.
 */
export function createZap402Fetch(options) {
    const doFetch = options.fetchImpl ?? fetch;
    return async (input, init) => {
        const first = await doFetch(input, init);
        if (first.status !== 402)
            return first;
        let body;
        try {
            body = (await first.clone().json());
        }
        catch {
            return first; // not JSON; not ours
        }
        const accept = body.accepts?.[0];
        const signed = accept?.extra?.challenge;
        if (!signed)
            return first; // a 402 that is not a ZAP-402 challenge
        const challenge = signed.challenge;
        if (accept?.maxAmountRequired !== String(challenge.amount_zat)) {
            throw new Error("zap402: amount mismatch between maxAmountRequired and embedded challenge");
        }
        if (options.maxAmountZat !== undefined && challenge.amount_zat > options.maxAmountZat) {
            throw new Error(`zap402: price ${challenge.amount_zat} exceeds spend cap ${options.maxAmountZat}`);
        }
        await options.pay(challenge);
        const headers = new Headers(init?.headers);
        headers.set("x-payment", encodePaymentEnvelope(buildPaymentEnvelope(challenge)));
        return doFetch(input, { ...init, headers });
    };
}
