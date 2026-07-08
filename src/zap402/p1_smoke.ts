import assert from "node:assert/strict";

import { payZap402Resource } from "./client.js";
import { FixtureScanBackend } from "./fixture_backend.js";
import { buildPaymentEnvelope, simulateShieldedPayment } from "./pay.js";
import { verifyReceiptIntegrity } from "./receipt.js";
import { makeSigner } from "./signing_ed25519.js";
import type { Zap402KeyDirectory } from "./types.js";
import { encodePaymentEnvelope } from "./wire.js";

const ivk_id = "demo-ivk-fixture";
const backend = new FixtureScanBackend(ivk_id);
const facilitatorSigner = makeSigner({ seed: Buffer.alloc(32, 1) });
const merchantSigner = makeSigner({ seed: Buffer.alloc(32, 2) });

const wide = { not_before: "2000-01-01T00:00:00.000Z", not_after: "2100-01-01T00:00:00.000Z" };
const dir: Zap402KeyDirectory = {
  [facilitatorSigner.keyId]: { spki_b64u: facilitatorSigner.publicKeyB64u, ...wide },
  [merchantSigner.keyId]: { spki_b64u: merchantSigner.publicKeyB64u, ...wide },
};

const started = await import("./server.js").then((m) =>
  m.startZap402Server({ backend, facilitatorSigner, merchantSigner, ivk_id, amount_zat: 25_000 }),
);

try {
  // 1. Happy path: exact + confirmed payment unlocks.
  const paid = await payZap402Resource(started.url, (challenge) => {
    simulateShieldedPayment(backend, challenge, { confirmations: 12 });
  });
  assert.equal(paid.status, 200, "valid payment unlocks the resource");
  assert.ok(paid.receipt, "receipt returned");
  assert.ok(paid.payment_response, "x-payment-response header present");

  // 2. Receipt is third-party verifiable against the published key directory.
  const integrity = verifyReceiptIntegrity(paid.receipt!, dir);
  assert.ok(integrity.ok, `receipt integrity failed: ${integrity.errors.join(", ")}`);
  assert.equal(paid.receipt!.settlement_state, "confirmed");

  // 3. Privacy: the public receipt leaks no payer identity.
  const receiptStr = JSON.stringify(paid.receipt);
  assert.ok(!receiptStr.includes(ivk_id), "receipt must not contain the ivk id");
  assert.ok(!/"txid"/.test(receiptStr), "receipt must not carry a txid");
  assert.ok(!/"payer"/.test(receiptStr), "receipt must not carry a payer");
  assert.ok(!receiptStr.includes(paid.challenge.recipient_id), "receipt must not carry the receiver address");

  // 4. Underpayment is rejected.
  const under = await payZap402Resource(started.url, (challenge) => {
    simulateShieldedPayment(backend, challenge, { value_zat: challenge.amount_zat - 1, confirmations: 12 });
  });
  assert.equal(under.status, 402, "underpayment rejected");

  // 5. Replay of the same X-PAYMENT is rejected (nonce dedup).
  const chalRes = await fetch(started.url);
  const chalBody = (await chalRes.json()) as { accepts: { extra: { challenge: { challenge: unknown } } }[] };
  const challenge = chalBody.accepts[0]!.extra.challenge.challenge as import("./types.js").Zap402Challenge;
  simulateShieldedPayment(backend, challenge, { confirmations: 12 });
  const env = encodePaymentEnvelope(buildPaymentEnvelope(challenge));
  const first = await fetch(started.url, { headers: { "x-payment": env } });
  assert.equal(first.status, 200, "first settle ok");
  const second = await fetch(started.url, { headers: { "x-payment": env } });
  assert.equal(second.status, 402, "a settled challenge is consumed and cannot be replayed");

  // 6. Concurrent double-settle: two identical retries, exactly one wins.
  const chalRes2 = await fetch(started.url);
  const chalBody2 = (await chalRes2.json()) as { accepts: { extra: { challenge: { challenge: unknown } } }[] };
  const challenge2 = chalBody2.accepts[0]!.extra.challenge.challenge as import("./types.js").Zap402Challenge;
  simulateShieldedPayment(backend, challenge2, { confirmations: 12 });
  const env2 = encodePaymentEnvelope(buildPaymentEnvelope(challenge2));
  const [r1, r2] = await Promise.all([
    fetch(started.url, { headers: { "x-payment": env2 } }),
    fetch(started.url, { headers: { "x-payment": env2 } }),
  ]);
  const winners = [r1.status, r2.status].filter((s) => s === 200).length;
  assert.equal(winners, 1, "exactly one concurrent settle wins (no double-settle)");
  assert.ok(r1.status >= 400 || r2.status >= 400, "the losing concurrent settle is rejected");

  process.stdout.write("zap402 P1 smoke passed\n");
} finally {
  await started.close();
}
