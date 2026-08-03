# ZAP-402 Receipt Kit for Cloudflare/x402

Cloudflare's July 1, 2026 Monetization Gateway announcement makes the
adoption wedge clearer: x402 is moving from SDK demos into edge-controlled
monetization for web pages, APIs, datasets, and MCP tools.

ZAP-402 should not compete with that gateway. The product is the receipt and
audit layer around it.

## Pain Point

x402 can get an agent through a `402 Payment Required` flow. Cloudflare can
move payment verification and enforcement to the edge. But after the request
is allowed through, builders still need a receipt that is:

- portable across logs, invoices, agents, and auditors;
- verifiable offline without trusting the origin that served the resource;
- privacy-preserving, without publishing payer address, txid, memo plaintext,
  or exact amount;
- shaped for later ZAP1 inclusion and anchoring.

That is the ZAP-402 product: a receipt kit for paid agent requests.

## Product Surface

The package now exposes three adoption surfaces:

```ts
import {
  createZap402Guard,       // Node HTTP route guard
  createZap402FetchGuard,  // Fetch / Worker / Hono route guard
  createZap402Fetch,       // buyer-side paying fetch
  verifyReceiptIntegrity,  // offline verifier API
} from "@frontiercompute/zcash-402/zap402";
```

The Fetch guard is the Cloudflare-shaped entry point. It protects one priced
route and returns a public ZAP-402 receipt in `x-zap402-receipt` as
base64url(JSON), plus the ordinary x402 `x-payment-response`.

## Cloudflare Worker Shape

`wrangler.toml` needs Node compatibility because the current SDK uses Node
crypto and Buffer APIs:

```toml
compatibility_date = "2026-07-08"
compatibility_flags = [ "nodejs_compat" ]
```

Worker route:

```ts
import {
  createZap402FetchGuard,
  simulateShieldedPayment,
} from "@frontiercompute/zcash-402/zap402";

const guard = createZap402FetchGuard({
  amount_zat: 25_000,
  origin: "https://api.example",
  resource: "/paid/report",
});

const paidReport = guard.protect(async (_request, ctx) => {
  return Response.json({
    report: "paid report unlocked",
    receipt: ctx.receipt,
  });
});

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/paid/report") return paidReport(request);
    return Response.json({ ok: true });
  },
};
```

Buyer:

```ts
import { createZap402Fetch } from "@frontiercompute/zcash-402/zap402";

const f = createZap402Fetch({
  maxAmountZat: 100_000,
  pay: async (challenge) => {
    // Demo fixtures call simulateShieldedPayment(...).
    // Live integrations send shielded ZEC to challenge.recipient_id.
  },
});

const res = await f("https://api.example/paid/report");
const receiptHeader = res.headers.get("x-zap402-receipt");
```

Verifier:

```bash
zap402-verify receipt.json keydir.json
```

## How It Fits Cloudflare Monetization Gateway

Cloudflare Monetization Gateway is the edge enforcement layer:

```text
agent -> Cloudflare edge -> x402 payment verification -> origin/Worker
```

ZAP-402 is the receipt and audit layer:

```text
paid request -> ZAP-402 receipt -> offline verification -> optional ZAP1 leaf
```

Integration modes:

| Mode | Payment enforcement | ZAP-402 role |
|---|---|---|
| Today, standalone | `createZap402FetchGuard` or `createZap402Guard` | Issue challenge, verify fixture/live scan, return receipt |
| Cloudflare gateway | Cloudflare Monetization Gateway | Origin/Worker mints or attaches privacy receipt for the paid request |
| ZAP1 proof ladder | ZAP1 service | Commit receipt hash as a payment-receipt leaf and prove inclusion |

The current package implements the standalone path and the portable receipt
shape. The gateway-attached hook should wait for Cloudflare's public
Monetization Gateway API/headers so the integration matches the real edge
contract instead of guessing.

## Traction Path

The adoption target is not every payment developer. It is one team building a
paid API, dataset, or MCP tool that wants agent payments and proof-grade
receipts.

Achievable path:

1. Ship the Fetch guard and receipt header as the "Cloudflare-shaped" entry.
2. Publish a demo paid Worker/API with `/free`, `/paid/report`, and
   `/verify-receipt`.
3. Submit ZAP-402 to the x402 ecosystem as "privacy receipts and audit proofs
   for x402 payments."
4. Ask one Cloudflare Monetization Gateway waitlist/early-access builder to
   use ZAP-402 for receipt export.
5. Convert that receipt into a ZAP1 leaf once a real integrator exists.

## Boundaries

- The current payment backend is fixture-settled unless a live scan backend is
  explicitly configured.
- The Fetch guard stores issued challenges in process memory by default. A
  production Worker should use a Durable Object or other atomic store for
  challenge and replay state.
- `x-zap402-receipt` is a public, hash-only receipt. Disable it with
  `receiptHeader: false` if the application writes the receipt to a body,
  database, queue, or audit log instead.
- Cloudflare's gateway API is waitlist/early access as of the July 1, 2026
  announcement; no code here assumes private or undocumented gateway headers.

## Sources

- Cloudflare Monetization Gateway announcement:
  https://blog.cloudflare.com/monetization-gateway/
- Cloudflare Pay Per Crawl announcement:
  https://blog.cloudflare.com/introducing-pay-per-crawl/
- Cloudflare Workers Node.js compatibility:
  https://developers.cloudflare.com/workers/runtime-apis/nodejs/
- x402 project:
  https://x402.org/
