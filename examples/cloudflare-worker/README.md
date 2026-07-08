# ZAP-402 Cloudflare Worker Adoption Demo

This is a local, offline adoption demo for a Cloudflare/FETCH-style paid API.
It uses the package's ZAP-402 Fetch guard surface:

- `GET /free` returns public JSON with no payment.
- `GET /paid/report` is protected by `createZap402FetchGuard`.
- `POST /verify-receipt` verifies a public receipt offline with `verifyReceiptIntegrity`.

The payment is fixture-settled with `simulateShieldedPayment`. It does not
deploy a Worker, contact Zcash infrastructure, use credentials, mutate wallet
state, or read/write environment variables.

## Files

- `worker.mjs` - Worker-shaped Fetch handler and local fixture payment hook.
- `local-demo.mjs` - in-process buyer flow using `createZap402Fetch`.
- `wrangler.toml` - reference Worker config showing `nodejs_compat`.

## Run Locally

From the repository root:

```sh
npm run build
node --check examples/cloudflare-worker/worker.mjs
node --check examples/cloudflare-worker/local-demo.mjs
node examples/cloudflare-worker/local-demo.mjs
# or: npm run zap402:demo:cloudflare
```

The demo prints five steps:

1. `GET /free` returns `200`.
2. `GET /paid/report` without payment returns `402` and a ZAP-402 challenge.
3. `createZap402Fetch` fixture-settles the challenge, retries with `X-PAYMENT`,
   and receives `200`, `x-payment-response`, and `x-zap402-receipt`.
4. `POST /verify-receipt` verifies the returned receipt offline.
5. The demo writes `examples/cloudflare-worker/out/receipt.json` and
   `examples/cloudflare-worker/out/keydir.json`, then runs the verifier CLI.

Expected verifier output:

```text
VERIFIED (receipt_integrity)
```

## Manual Shape

The Worker route is ordinary Fetch code:

```js
const paidReport = guard.protect(async (_request, ctx) => {
  return Response.json({
    report: "paid report unlocked",
    receipt: ctx.receipt,
  });
});

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/free") return Response.json({ ok: true });
    if (url.pathname === "/paid/report") return paidReport(request);
    if (url.pathname === "/verify-receipt") return verifyReceiptRequest(request);
    return Response.json({ error: "not_found" }, { status: 404 });
  },
};
```

The local buyer uses the package's paying fetch wrapper:

```js
const payingFetch = createZap402Fetch({
  fetchImpl: workerFetch,
  maxAmountZat: 100_000,
  pay: payFixtureChallenge,
});

const paid = await payingFetch("https://zap402-worker.local/paid/report");
const receiptHeader = paid.headers.get("x-zap402-receipt");
```

`wrangler.toml` is included only to show the Cloudflare compatibility settings
needed by the current package build. This demo is intended to run locally.
