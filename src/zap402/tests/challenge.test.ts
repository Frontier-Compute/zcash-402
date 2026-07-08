import assert from "node:assert/strict";

import { createZap402Challenge, signChallenge, verifySignedChallenge } from "../challenge.js";
import { makeSigner } from "../signing_ed25519.js";
import type { Zap402KeyDirectory } from "../types.js";
import { WIDE } from "./fixtures.js";
import { test } from "./harness.js";

function baseInput() {
  return {
    origin: "http://merchant.example",
    method: "GET",
    resource: "/paid/x",
    amount_zat: 1000,
    recipient_id: "addr.receiver",
    epoch_id: "epoch-1",
  };
}

test("signed challenge verifies against the directory", () => {
  const mer = makeSigner({ seed: Buffer.alloc(32, 5) });
  const { challenge } = createZap402Challenge(baseInput());
  const sc = signChallenge(challenge, mer);
  const dir: Zap402KeyDirectory = { [mer.keyId]: { spki_b64u: mer.publicKeyB64u, ...WIDE } };
  assert.ok(verifySignedChallenge(sc, dir));
});

test("tampering a signed challenge invalidates it", () => {
  const mer = makeSigner({ seed: Buffer.alloc(32, 5) });
  const { challenge } = createZap402Challenge(baseInput());
  const sc = signChallenge(challenge, mer);
  const dir: Zap402KeyDirectory = { [mer.keyId]: { spki_b64u: mer.publicKeyB64u, ...WIDE } };
  const tampered = { ...sc, challenge: { ...sc.challenge, amount_zat: 1 } };
  assert.equal(verifySignedChallenge(tampered, dir), false);
});

test("k_ch is fresh per challenge and resource_hash differs for the same URL", () => {
  const a = createZap402Challenge(baseInput());
  const b = createZap402Challenge(baseInput());
  assert.match(a.k_ch, /^[0-9a-f]{64}$/);
  assert.notEqual(a.k_ch, b.k_ch);
  assert.notEqual(a.challenge.resource_hash, b.challenge.resource_hash);
  assert.notEqual(a.challenge.nonce, b.challenge.nonce);
});

test("amount below the dust floor is rejected at challenge creation", () => {
  assert.throws(() => createZap402Challenge({ ...baseInput(), amount_zat: 0 }));
});

test("non-integer amount is rejected at challenge creation", () => {
  assert.throws(() => createZap402Challenge({ ...baseInput(), amount_zat: 1.5 }));
});
