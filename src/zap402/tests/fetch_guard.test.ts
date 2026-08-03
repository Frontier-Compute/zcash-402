import assert from "node:assert/strict";

import { createZap402Fetch } from "../agent.js";
import { createZap402FetchGuard } from "../fetch_guard.js";
import { FixtureScanBackend } from "../fixture_backend.js";
import { simulateShieldedPayment } from "../pay.js";
import { verifyReceiptIntegrity } from "../receipt.js";
import { makeSigner } from "../signing_ed25519.js";
import type { Zap402KeyDirectory, Zap402Receipt } from "../types.js";
import { base64urlDecode } from "../canonical.js";
import { WIDE } from "./fixtures.js";
import { test } from "./harness.js";

test("fetch guard protects a Worker-style route and returns a verifiable receipt header", async () => {
  const ivk_id = "ivk-worker";
  const backend = new FixtureScanBackend(ivk_id);
  const fac = makeSigner({ seed: Buffer.alloc(32, 18) });
  const mer = makeSigner({ seed: Buffer.alloc(32, 19) });
  const dir: Zap402KeyDirectory = {
    [fac.keyId]: { spki_b64u: fac.publicKeyB64u, ...WIDE },
    [mer.keyId]: { spki_b64u: mer.publicKeyB64u, ...WIDE },
  };

  const guard = createZap402FetchGuard({
    backend,
    facilitatorSigner: fac,
    merchantSigner: mer,
    ivk_id,
    amount_zat: 25_000,
    origin: "https://api.example",
    resource: "/paid/report",
  });

  const route = guard.protect(async (_request, ctx) => {
    assert.ok(ctx.receipt, "handler receives the receipt");
    return Response.json({ report: "paid report unlocked" });
  });

  const url = "https://api.example/paid/report";
  const unpaid = await route(new Request(url));
  assert.equal(unpaid.status, 402, "unpaid Worker request gets x402 challenge");
  assert.equal(unpaid.headers.get("x-402-accept"), "zap1-zec-orchard");

  const f = createZap402Fetch({
    fetchImpl: (input, init) => route(new Request(input, init)),
    pay: (challenge) => simulateShieldedPayment(backend, challenge, { confirmations: 12 }),
    maxAmountZat: 100_000,
  });

  const paid = await f(url);
  assert.equal(paid.status, 200, "paid Worker request unlocks");
  assert.ok(paid.headers.get("x-payment-response"), "x402 settlement response is present");

  const receiptHeader = paid.headers.get("x-zap402-receipt");
  assert.ok(receiptHeader, "public ZAP-402 receipt header is present");
  const receipt = JSON.parse(base64urlDecode(receiptHeader!)) as Zap402Receipt;
  assert.ok(verifyReceiptIntegrity(receipt, dir).ok, "receipt header verifies offline");

  const body = (await paid.json()) as { report: string };
  assert.equal(body.report, "paid report unlocked");
});

test("fetch guard lets the handler own receipt delivery when the receipt header is disabled", async () => {
  const ivk_id = "ivk-worker-no-header";
  const backend = new FixtureScanBackend(ivk_id);
  const guard = createZap402FetchGuard({
    backend,
    facilitatorSigner: makeSigner({ seed: Buffer.alloc(32, 20) }),
    merchantSigner: makeSigner({ seed: Buffer.alloc(32, 21) }),
    ivk_id,
    receiptHeader: false,
  });

  const route = guard.protect(async (_request, ctx) => Response.json({ receipt: ctx.receipt }));
  const url = "https://api.example/paid/demo";
  const f = createZap402Fetch({
    fetchImpl: (input, init) => route(new Request(input, init)),
    pay: (challenge) => simulateShieldedPayment(backend, challenge, { confirmations: 12 }),
  });

  const paid = await f(url);
  assert.equal(paid.status, 200);
  assert.equal(paid.headers.get("x-zap402-receipt"), null);
  const body = (await paid.json()) as { receipt?: Zap402Receipt };
  assert.ok(body.receipt, "handler can write the receipt into the body");
});
