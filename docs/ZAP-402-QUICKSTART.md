# ZAP-402 Quickstart

Add private, verifiable machine payments to an HTTP endpoint. Three pieces:
seller gate (Node or Fetch/Worker), buyer fetch, standalone verifier. All drop-in.

> P1 is fixture-settled: the scan runs deterministic fixtures behind an
> env-gated live-node seam. The HTTP / receipt / verification mechanics are
> real; live shielded settlement is wired at the ZainoScanBackend seam. No
> live-settlement claims until then.

```bash
npm install            # in this repo
npm run build
```

## 1. Seller: gate a route (drop-in middleware)

```ts
import { createServer } from "node:http";
import { createZap402Guard, type Zap402Request } from "@frontiercompute/zcash-402/zap402";

const guard = createZap402Guard({ amount_zat: 25_000, resource: "/paid/report" });

createServer(
  guard.protect((req, res) => {
    // Only runs after a verified payment. The receipt is on req.zap402.
    const receipt = (req as Zap402Request).zap402?.receipt;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ report: "the paid thing", receipt }));
  }),
).listen(8402);
```

Unpaid requests get an x402 `402` challenge (a per-payment shielded Orchard
receiver). A verified payment runs your handler and sets the standard
`X-PAYMENT-RESPONSE` settlement header. Return or store the ZAP-402 receipt from
`req.zap402.receipt`.

## 1b. Seller: gate a Fetch / Cloudflare Worker route

```ts
import { createZap402FetchGuard } from "@frontiercompute/zcash-402/zap402";

const guard = createZap402FetchGuard({ amount_zat: 25_000, resource: "/paid/report" });
const paidReport = guard.protect(async (_request, ctx) => {
  return Response.json({ report: "the paid thing", receipt: ctx.receipt });
});

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/paid/report") return paidReport(request);
    return Response.json({ ok: true });
  },
};
```

The Fetch guard returns the public hash-only receipt in `x-zap402-receipt` as
base64url(JSON) by default, and also passes it to the handler as `ctx.receipt`.
Set `receiptHeader: false` if your app writes the receipt to the response body,
a database, or an audit queue instead. Cloudflare Workers require
`compatibility_flags = [ "nodejs_compat" ]` for the current SDK.

## 2. Buyer: pay transparently (drop-in fetch)

```ts
import { createZap402Fetch } from "@frontiercompute/zcash-402/zap402";

const f = createZap402Fetch({
  pay: async (challenge) => {
    // Send `challenge.amount_zat` shielded ZEC to `challenge.recipient_id`.
    // Fixtures: simulateShieldedPayment(backend, challenge). Live: your wallet.
  },
  maxAmountZat: 100_000, // refuse to auto-pay above this
});

const res = await f("http://localhost:8402/paid/report"); // 402 handled transparently
const data = await res.json();
```

Your code never sees the 402. The wrapper reads the signed challenge, checks
the price against your spend cap, calls `pay`, and retries with `X-PAYMENT`.

## 3. Anyone: verify a receipt (no server, no node)

```bash
zap402-verify receipt.json keydir.json
# VERIFIED (receipt_integrity)   exit 0
# INVALID: <reason>              exit 1
```

`keydir.json` is the merchant/facilitator public-key directory
(`{ "<keyId>": { "spki_b64u", "not_before", "not_after" } }`). Verification is
offline and needs no trust in the server that issued the receipt. That is the
point: "is it ZAP-402 compatible?" is a question a third party can answer.

## End to end, locally

```bash
npm run zap402:smoke   # pay -> unlock -> verify -> no-double-settle
npm run zap402:test    # unit + regression + dev-surface tests
```

See `docs/ZAP-402.md` for the proof ladder, the receipt schema, and the honest
boundary.
