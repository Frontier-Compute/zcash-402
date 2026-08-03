import assert from "node:assert/strict";

import { merchantPayload, verifyReceiptIntegrity } from "../receipt.js";
import { makeSigner, signJsonEd25519 } from "../signing_ed25519.js";
import type { Zap402AmountPolicy } from "../types.js";
import { buildValidReceipt, WIDE } from "./fixtures.js";
import { test } from "./harness.js";

test("receipt round-trips create/verify against the directory", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const r = verifyReceiptIntegrity(receipt, dir);
  assert.ok(r.ok, r.errors.join(", "));
});

test("tampering expires_bucket fails integrity (AR1-A1)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const tampered = { ...receipt, expires_bucket: "2099-01-01T00:00:00.000Z" };
  assert.equal(verifyReceiptIntegrity(tampered, dir).ok, false);
});

test("changing merchant_key_id without re-signing fails (AR1-A2)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const tampered = { ...receipt, merchant_key_id: receipt.facilitator_key_id };
  assert.equal(verifyReceiptIntegrity(tampered, dir).ok, false);
});

test("flipping a body field (amount_policy) fails via receipt_digest (AR1-L2)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const flipped: Zap402AmountPolicy = receipt.amount_policy === "exact" ? "min" : "exact";
  assert.equal(verifyReceiptIntegrity({ ...receipt, amount_policy: flipped }, dir).ok, false);
});

test("altering settlement facts breaks both signatures (AR1-A3)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const tampered = { ...receipt, settlement_state: "seen" as const };
  assert.equal(verifyReceiptIntegrity(tampered, dir).ok, false);
});

test("a full evil-signed receipt with a non-directory key is rejected (AR1-A2/A6)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const evil = makeSigner({ seed: Buffer.alloc(32, 99) });
  const swapped = { ...receipt, merchant_key_id: evil.keyId };
  swapped.merchant_sig = signJsonEd25519(merchantPayload(swapped), evil.privateKey);
  assert.equal(verifyReceiptIntegrity(swapped, dir).ok, false);
});

test("directory key whose id does not match the receipt is rejected (AR1-A6)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const wrong = makeSigner({ seed: Buffer.alloc(32, 77) });
  const dir2 = { ...dir, [receipt.merchant_key_id]: { spki_b64u: wrong.publicKeyB64u, ...WIDE } };
  assert.equal(verifyReceiptIntegrity(receipt, dir2).ok, false);
});

test("revoked merchant key is rejected (AR3-S8)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const dir2 = { ...dir, [receipt.merchant_key_id]: { ...dir[receipt.merchant_key_id], revoked: true } };
  assert.equal(verifyReceiptIntegrity(receipt, dir2).ok, false);
});

test("receipt outliving key not_after is rejected (AR3-S8)", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const dir2 = { ...dir, [receipt.merchant_key_id]: { ...dir[receipt.merchant_key_id], not_after: "2000-01-02T00:00:00.000Z" } };
  assert.equal(verifyReceiptIntegrity(receipt, dir2).ok, false);
});

test("cross-origin replay: a foreign challenge is caught when ownership is asserted (AR1-A4)", async () => {
  const { receipt, dir, challenge } = await buildValidReceipt();
  const r = verifyReceiptIntegrity(receipt, dir, {
    challenge,
    ownsChallenge: () => false,
    isSelfIssuedNonce: () => false,
  });
  assert.equal(r.ok, false);
});
