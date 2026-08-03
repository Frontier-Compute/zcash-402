# ZAP-402 Outreach Pack

Use this only after the package import, demo, and verifier transcript are
green. Keep the ask narrow: one endpoint, one receipt, one verifier pass.

## Short Email / DM

```text
Subject: Pilot request: privacy receipts for one x402-paid endpoint

I'm looking for one real integrator to pilot ZAP-402 this week.

ZAP-402 is a receipt/audit layer for x402-paid HTTP requests. Your existing
payment flow can stay x402/Cloudflare/facilitator-driven; ZAP-402 adds a
portable hash-only receipt that verifies offline and can later become a ZAP1
proof.

The narrow pilot:
- protect or simulate one endpoint
- return `x-zap402-receipt`
- run `zap402-verify receipt.json keydir.json`

No wallet seed, no custody, no anchoring step, and no production env mutation
needed for the first pass.

Would you be open to a 30-minute integration attempt or a small PR against one
demo endpoint?
```

## GitHub Issue / PR Opener

```text
This is a small integration proposal for ZAP-402 receipts.

Problem: x402 can enforce payment, but downstream systems still need a portable
receipt for audit, reconciliation, agent budgets, or dispute review without
publishing payer identity, txid, memo plaintext, or exact amount.

Proposal: add an optional ZAP-402 receipt export for one paid route/tool call:

- response header: `x-zap402-receipt: <base64url JSON>`
- verifier: `zap402-verify receipt.json keydir.json`
- status: fixture/local settlement for this pilot; no wallet/anchor step

Success condition: a local/staging request returns a receipt and the verifier
prints `VERIFIED (receipt_integrity)`.
```

## Community Post

```text
Looking for one x402/paid-API builder to test ZAP-402.

ZAP-402 adds privacy-preserving receipts to paid HTTP requests:

- works with a Fetch/Worker-style guard
- returns a hash-only receipt
- verifies offline with a CLI
- can later become a ZAP1 inclusion proof

This is not a wallet, not custody, and not a replacement for x402 or
Cloudflare's gateway. It is the receipt/audit layer.

Ideal pilot: one paid API, dataset, MCP tool, or agent endpoint where an audit
receipt would be useful.
```

## Follow-Up

```text
Closing the loop. If ZAP-402 is not a fit, the useful answer is the blocker:

- unclear value
- install/import problem
- demo too hard to run
- verifier output unclear
- receipt fields do not match your audit need
- live settlement required before you can evaluate
- timing

If there is one endpoint where receipt export would help, I can keep the pilot
to that route only.
```

## Verifier Transcript Block

Replace with a real transcript from the demo or integrator environment.

```text
$ zap402-verify receipt.json keydir.json
VERIFIED (receipt_integrity)
```

## Do Not Say

- Do not say live shielded settlement is done unless the live scan backend is
  wired and verified.
- Do not say trustless payment proof; current payment truth is merchant
  verified or selectively disclosed.
- Do not say anchored unless the specific receipt hash is included in a ZAP1
  root anchored on Zcash.
- Do not offer to touch the integrator's wallet seed or production env.
