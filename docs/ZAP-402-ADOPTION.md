# ZAP-402 Adoption Loop

Status: local operating plan for reaching one real integrator.

Goal: one external builder uses ZAP-402 to protect or receipt a paid API,
dataset, MCP tool, or agent-facing resource and can verify the receipt without
asking Frontier Compute for help.

## Product

ZAP-402 Receipt Kit for x402 builders.

The narrow promise:

> Add a privacy-preserving receipt to an x402-paid request. Verify it offline.
> Optionally turn it into a ZAP1 inclusion proof later.

ZAP-402 does not sell itself as a wallet, a payment gateway, or a replacement
for Cloudflare Monetization Gateway. The gateway enforces payment; ZAP-402
exports portable proof-grade receipts.

## Ideal First Integrator

High-fit first users have all of these:

- They already expose an HTTP resource agents can call.
- They are considering x402, Cloudflare Monetization Gateway, or usage-based
  agent billing.
- They need an artifact for audit, refund disputes, agent budgets, invoices,
  provenance, or compliance.
- They are comfortable running a small TypeScript package and reading a JSON
  receipt.
- They do not need live Zcash settlement on day one; fixture/local receipt
  mechanics are acceptable for an integration spike.

Avoid as first users:

- Wallet teams needing live shielded settlement before trying anything.
- Teams asking for custody.
- Teams that only want a general protocol debate.
- Teams that will not run a demo or give integration feedback.

## Adoption Artifact Checklist

Before outbound:

- `@frontiercompute/zcash-402/zap402` import works from a fresh install.
- `createZap402FetchGuard` protects a Fetch/Worker route.
- Demo has `/free`, `/paid/report`, and `/verify-receipt`.
- Demo can be run locally without credentials.
- Receipt is available as JSON and as `x-zap402-receipt`.
- `zap402-verify receipt.json keydir.json` succeeds.
- README says exactly what is fixture-settled.
- No live-settlement, anchor, wallet, or trustless-payment claims.

## Scoreboard

Track each target as:

| Target | Fit | Contact | Sent | Reply | Demo Run | Integration | Blocker | Next |
|---|---|---|---|---|---|---|---|---|
| Cloudflare/x402 builder | high | TBD | no | no | no | no | demo URL/package | prepare |

Definitions:

- `Reply`: a human or maintainer responded.
- `Demo Run`: they ran the local demo or saw a live recording.
- `Integration`: their endpoint or sample app produced a ZAP-402 receipt.
- `Adopted`: they depend on the package, vendor the code, merge a PR, list the
  project, or publicly confirm they are using/testing it.

## Priority Targets

Do not spray generic crypto outreach. Work from highest-fit surfaces where the
receipt/audit pain is already visible.

| Pri | Target | Why it fits | First ask | Gate |
|---:|---|---|---|---|
| 1 | Cloudflare Monetization Gateway waitlist / Workers builders | Gateway is for pages, datasets, APIs, and MCP tools behind x402. | Review `x-zap402-receipt` as a privacy receipt export for paid Workers/API/MCP calls. | npm + Worker demo first. |
| 2 | x402 Foundation repo / receipt extension | Standards-adjacent home for receipt semantics. | Open an issue/PR proposing a privacy receipt profile with verifier demo. | npm + demo first. |
| 3 | x402 facilitators | Facilitators can normalize receipt export before every provider invents one. | Ask one facilitator to review a ZAP-402 envelope alongside `PAYMENT-RESPONSE`. | demo + verifier transcript. |
| 4 | Agentic Market | Discoverable x402 services need credible payment/audit badges. | Ask for a "ZAP-402 receipt verified" optional listing field. | one listed endpoint. |
| 5 | pay.sh provider catalog | Live agent-payable APIs/datasets/search/finance surfaces. | Add optional receipt passthrough/export in provider metadata or CLI output. | demo + CLI transcript. |
| 6 | Cloudflare Remote MCP / Agents | Paid MCP tool calls need receipts outside the MCP session. | Ask for feedback on a paid MCP receipt demo. | remote MCP demo. |
| 7 | QuickNode-style RPC endpoints | High-volume paid calls create reconciliation disputes. | Pilot receipts on one method/chain/price policy. | package + verifier. |
| 8 | Financial/data APIs such as Nansen/search/BigQuery catalog surfaces | Sensitive queries need audit trails without revealing intent. | Return hash-only receipts for query/result provenance. | demo + sample receipt. |

Targeting rule: outbound starts with targets 1-5. Targets 6-8 are second wave
unless a maintainer is already reachable.

## Daily Loop

1. Keep the demo green.
   - Run `npm run build`.
   - Run `npm run zap402:test`.
   - Run `npm run zap402:smoke`.
   - Run the demo's local verification command.

2. Improve the stranger path.
   - Remove one setup question a stranger would ask.
   - Turn it into code, docs, or a fixture.
   - Validate from a fresh temp install.

3. Contact five high-fit targets.
   - One x402 ecosystem target.
   - One Cloudflare/Workers/MCP target.
   - One paid API/dataset target.
   - One Zcash/privacy target.
   - One builder community or maintainer.

4. Convert feedback immediately.
   - If they ask a setup question twice, docs failed.
   - If they cannot run the demo, product failed.
   - If they need a missing integration hook, build the smallest hook.

5. Publish status.
   - Update the scoreboard.
   - Record what blocked adoption.
   - Keep public claims below the verified level.

## Outreach Sequence

Message 1: short ask.

```text
We're building ZAP-402: privacy-preserving receipts for x402-paid HTTP
requests. The payment flow can be x402/Cloudflare; ZAP-402 adds a portable
receipt that verifies offline and can later become a ZAP1 proof.

Would you be willing to run a 5-minute local demo against a paid API/Worker
shape and tell us where it breaks?
```

Message 2: concrete artifact.

```text
The demo has three routes:
- /free
- /paid/report
- /verify-receipt

The paid route returns x-payment-response plus x-zap402-receipt. The receipt
verifies with zap402-verify without trusting the server.
```

Message 3: integration offer.

```text
If useful, I can open a small PR that adds receipt export to one demo endpoint.
No live wallet, no custody, no anchor step. Just the receipt/audit layer.
```

## Pilot Evidence Template

```text
target:
maintainer:
contact surface:
endpoint/resource:
integration mode: Fetch guard | Cloudflare gateway-adjacent | Node guard | other
date:
package version/commit:
receipt file:
key directory:
verifier command:
verifier output:
permission to name publicly: yes | no | pending
blockers:
next owner/date:
```

## Public Gate Order

1. Push ZAP-402 branch.
2. Open PR with package surface, Fetch guard, demo, and docs.
3. Publish npm only after package dry-run and fresh consumer install pass.
4. Submit to x402 ecosystem with the demo link and honest status.
5. Contact Cloudflare Monetization Gateway / Workers / MCP builders.
6. Convert one target to a demo run or PR.
7. Only after real integrator feedback: wire ZAP1 leaf bridge for their receipt.

## Metrics

Leading metrics:

- Fresh install success.
- Demo run success.
- Number of high-fit targets contacted.
- Number of replies.
- Number of setup questions caused by missing docs.
- Number of third-party receipt verifications.

Success metric:

- One external endpoint, repo, demo, or maintainer uses ZAP-402 receipts.

Failure conditions:

- Three targets ask the same basic setup question: fix docs before more
  outreach.
- Two targets reject because live settlement is missing: stop pitching payment
  truth; pitch receipt integrity and audit export only.
- One target cannot install/import: packaging work takes priority.
- One target needs Cloudflare gateway-specific headers: wait for public
  gateway contract or get explicit integration details.

## Boundaries

- Do not use or request wallet seeds.
- Do not anchor ZAP1 roots as part of outreach.
- Do not mutate production env.
- Do not claim live shielded settlement until a live scan backend is wired and
  verified.
- Do not claim ZK payment proof; current disclosure is selective disclosure.
