# ZAP-402 Build Plan — P0 to obvious payment infra with native privacy

Owner: this build runs as an owned, iterated multi-loop effort. Goal: turn the
P0 mock prototype into an x402-interoperable shielded-payment receipt layer
whose privacy property is the thing no transparent rail can copy.

## The one-sentence claim
x402 makes machine payments HTTP-native. ZAP-402 makes an x402 payment
**verifiable by the merchant and auditable on request, without ever publishing
the payer's payment graph** — because settlement is a shielded Orchard note and
the public receipt is hash-only.

## The privacy slam-dunk (P1 settlement model)
1. Server issues a `402` challenge carrying `challenge_hash` and the recipient's
   Orchard receiver.
2. Payer sends shielded ZEC to that receiver with the note memo committing to
   `challenge_hash`.
3. Merchant scans incoming notes with its **incoming viewing key**, finds the
   note, and checks the binding predicate: memo commits to `challenge_hash`,
   note value satisfies `amount_policy`, receiver matches.
4. Facilitator + merchant sign a receipt whose **public body is hash-only**
   (no payer address, no txid, no memo plaintext, no viewing key).
5. Anyone with the facilitator/merchant public keys verifies receipt integrity.
   An auditor can be handed a selective-disclosure packet to confirm the
   hash-only receipt maps to a real scanned payment. A future ZK proof upgrades
   this to public-payment-proof.

Transparent x402 rails (USDC on an EVM L2) publish the payer, amount, and
counterparty on-chain. ZAP-402 publishes a hash. That gap is the product.

## Build targets (gaps in P0, each a task)
- **Asymmetric signing** — ed25519 replaces HMAC shared secrets so receipts are
  third-party-verifiable, not verifier-must-hold-the-secret.
- **Orchard settlement core** — `OrchardScanBackend` interface + binding
  predicate + `FixtureScanBackend` (real scan shape, deterministic) +
  `ZainoScanBackend` adapter seam (needs a funded live node; honestly gated).
- **Selective disclosure** — auditor packet + verifier (`auditor_disclosed_payment`).
- **x402 conformance** — 402 response + X-PAYMENT envelope aligned to the x402
  schema; `amount_policy` exact + min.
- **Privacy demonstration** — a falsifiable test that the public receipt leaks
  no payer identity while merchant + auditor verification still pass.

## The loops
1. **Design loop** (research + spar, multi-agent workflow): research x402
   conformance, Orchard recipient-scan evidence, and the privacy threat model;
   synthesize a locked design; three adversaries attack it; reconcile into a
   build checklist. Runs once up front, re-run if the design shifts.
2. **Build loop** (owned, tight): implement a module -> `tsc` -> smoke -> unit
   tests -> fix -> repeat until green. Never leave the tree red.
3. **Audit loop** (adversarial workflow): auditors attack the built code
   (forgery, replay, front-running, griefing, privacy leak, timing/amount
   correlation, signature confusion) -> fix -> re-audit until clean.
4. **Harden loop**: test-gap finder -> add property/negative/corpus tests ->
   repeat until coverage is honest.

Exit criteria for each loop: build loop exits green; audit loop exits when a
re-run surfaces no new HIGH/CRITICAL; harden loop exits when the negative
corpus covers every rejection branch.

## Honest boundary (binding, on every public surface)
P0 through this build is **fixture-settled**: the Orchard scan is represented by
deterministic fixtures, not a live node. `ZainoScanBackend` is the seam a funded
node fills. So we can say "runnable shielded x402 receipt profile with real
verification logic against scan evidence"; we may NOT say live shielded
settlement is running, "trustless", or present-tense "anchored" for an
unanchored receipt. The honesty gap is the credential.

## Deploy / iterate
Local: `npm run build && npm run zap402:smoke` plus the ZAP-402 test runner.
Nothing pushed, published, or deployed without explicit operator GO. Iteration
is local until then.
