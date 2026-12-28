# @frontiercompute/zcash-402

Shielded x402 receipt tooling for Zcash machine payments.

This package has two surfaces:

- `@frontiercompute/zcash-402/zap402`: the ZAP-402 library profile: seller guard, buyer paying-fetch, hash-only receipts, selective disclosure, and offline verification.
- `zcash-402`: the root MCP server/bin for x402 payment workflows.

ZAP-402 is a profile of ZAP1: a machine-payment receipt is signed, independently verifiable, and shaped to become a ZAP1 leaf. The current build is fixture-settled. It does not claim live shielded settlement, trustless payment proof, or present-tense anchoring.

## Install

```bash
npm install @frontiercompute/zcash-402
```

## Library Quickstart

```ts
import {
  createZap402Guard,
  createZap402FetchGuard,
  createZap402Fetch,
  verifyReceiptIntegrity,
} from "@frontiercompute/zcash-402/zap402";
```

Seller, Node HTTP:

```ts
const guard = createZap402Guard({ amount_zat: 25_000, resource: "/paid/report" });
```

Seller, Fetch / Cloudflare Worker shape:

```ts
const guard = createZap402FetchGuard({ amount_zat: 25_000, resource: "/paid/report" });
const paidReport = guard.protect(async (_request, ctx) => {
  return Response.json({ report: "paid report unlocked", receipt: ctx.receipt });
});
```

Buyer:

```ts
const f = createZap402Fetch({
  pay: async (challenge) => {
    // Fixture: simulate a shielded payment.
    // Live: send shielded ZEC to challenge.recipient_id once the live scan backend is wired.
  },
  maxAmountZat: 100_000,
});
```

Verifier:

```bash
zap402-verify receipt.json keydir.json
```

See [docs/ZAP-402-QUICKSTART.md](docs/ZAP-402-QUICKSTART.md) for the full local seller/buyer/verifier flow, and [docs/ZAP-402-CLOUDFLARE.md](docs/ZAP-402-CLOUDFLARE.md) for the Cloudflare/x402 adoption wedge.

## Adoption Demo

A local Fetch / Cloudflare Worker-shaped demo is included at [examples/cloudflare-worker](examples/cloudflare-worker/README.md). It exposes `/free`, `/paid/report`, and `/verify-receipt`, writes `receipt.json` and `keydir.json`, and runs the verifier CLI.

```bash
npm run zap402:demo:cloudflare
```

## Recovering a paid order

What happens if the buyer misses the payment reply, then misses the report too? In this [offline example](examples/zpay-recovery/README.md), I kill both processes twice. The buyer signs a fresh challenge and gets the same report and signed receipt without paying again.

Run it from the repository root with Python 3.11+ and SQLite 3.37+.

```sh
python -m pip install cryptography==46.0.7
python -B examples/zpay-recovery/test_recovery.py
```

The tests simulate payment. I also ran a [separate Zcash Testnet purchase with ZPay](examples/zpay-recovery/TESTNET.md).

## What Is Live

- x402-style `402 Payment Required` challenge and `X-PAYMENT` retry.
- Hash-only `zap1.x402.payment_receipt` response.
- Ed25519 facilitator and merchant signatures.
- Offline receipt verification through `zap402-verify`.
- Selective auditor disclosure using the per-challenge secret.
- Replay, tamper, underpayment, and double-settle regression coverage.

## Boundaries

- Fixture-settled: the current scan backend uses deterministic fixtures behind the same verification predicate.
- `ZainoScanBackend` is the live-node seam and refuses to run without explicit live configuration.
- ZAP1 L3 anchoring is designed, not enabled by this package alone.
- Do not call this trustless, formally verified, live-settled, or anchored until those gates are actually met.

## Verify Locally

```bash
npm run build
npm run zap402:test
npm run zap402:smoke
npm pack --dry-run
```

The production stranger path is: pack/install the package, import `@frontiercompute/zcash-402/zap402`, and run `zap402-verify` against a receipt and key directory.

## MCP Server

The root `zcash-402` bin exposes MCP tools for x402 payment workflows. Those tools require live environment configuration such as `ZAP1_API_KEY`, `ZEC_PAYMENT_ADDRESS`, and a Zebra RPC endpoint. The ZAP-402 library quickstart does not require those live credentials.

## Source

- ZAP-402 spec: [docs/ZAP-402.md](docs/ZAP-402.md)
- Cloudflare/x402 product wedge: [docs/ZAP-402-CLOUDFLARE.md](docs/ZAP-402-CLOUDFLARE.md)
- Adoption loop: [docs/ZAP-402-ADOPTION.md](docs/ZAP-402-ADOPTION.md)
- Outreach pack: [docs/ZAP-402-OUTREACH.md](docs/ZAP-402-OUTREACH.md)
- ZAP1: https://github.com/Frontier-Compute/zap1
- Repository: https://github.com/Frontier-Compute/zcash-402

## License

MIT
