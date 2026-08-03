import assert from "node:assert/strict";

import {
  ed25519FromSeed,
  exportPublicKey,
  keyId,
  makeSigner,
  signJsonEd25519,
  verifyJsonEd25519,
} from "../signing_ed25519.js";
import { test } from "./harness.js";

test("ed25519 sign/verify roundtrip is canonical (key order independent)", () => {
  const s = makeSigner();
  const sig = signJsonEd25519({ a: 1, b: "x" }, s.privateKey);
  assert.ok(verifyJsonEd25519({ b: "x", a: 1 }, s.publicKey, sig));
});

test("ed25519 verifies via exported/imported public key string", () => {
  const s = makeSigner();
  const sig = signJsonEd25519({ v: 42 }, s.privateKey);
  assert.ok(verifyJsonEd25519({ v: 42 }, s.publicKeyB64u, sig));
});

test("ed25519 rejects a tampered payload", () => {
  const s = makeSigner();
  const sig = signJsonEd25519({ amount: 100 }, s.privateKey);
  assert.equal(verifyJsonEd25519({ amount: 101 }, s.publicKey, sig), false);
});

test("ed25519 rejects a signature from a different signer", () => {
  const a = makeSigner();
  const b = makeSigner();
  const sig = signJsonEd25519({ x: 1 }, a.privateKey);
  assert.equal(verifyJsonEd25519({ x: 1 }, b.publicKey, sig), false);
});

test("ed25519 verify tolerates malformed signature/key input", () => {
  const s = makeSigner();
  assert.equal(verifyJsonEd25519({ x: 1 }, s.publicKey, "not-a-sig"), false);
  assert.equal(verifyJsonEd25519({ x: 1 }, "not-a-key", "AAAA"), false);
});

test("ed25519 rejects a non-canonical base64url encoding of a valid signature", () => {
  // A valid signature re-encoded as standard base64 (+/=) decodes to the same
  // 64 bytes but is not the canonical base64url form. It must be rejected before
  // crypto verification, or a tampered-but-equivalent encoding would verify.
  const s = makeSigner({ seed: Buffer.alloc(32, 5) });
  const value = { x: 1 };
  const sig = signJsonEd25519(value, s.privateKey);
  assert.ok(verifyJsonEd25519(value, s.publicKey, sig), "canonical signature verifies");
  const raw = Buffer.from(sig, "base64url");
  assert.equal(raw.length, 64);
  const nonCanonical = raw.toString("base64");
  assert.notEqual(nonCanonical, sig);
  assert.equal(verifyJsonEd25519(value, s.publicKey, nonCanonical), false);
});

test("ed25519 is deterministic from a seed", () => {
  const seed = Buffer.alloc(32, 7);
  const k1 = ed25519FromSeed(seed);
  const k2 = ed25519FromSeed(seed);
  assert.equal(exportPublicKey(k1.publicKey), exportPublicKey(k2.publicKey));
  assert.equal(keyId(k1.publicKey), keyId(k2.publicKey));
});

test("ed25519 keyId is 16 hex chars and stable", () => {
  const s = makeSigner({ seed: Buffer.alloc(32, 3) });
  assert.match(s.keyId, /^[0-9a-f]{16}$/);
});

test("ed25519 rejects a wrong-length seed", () => {
  assert.throws(() => ed25519FromSeed(Buffer.alloc(16, 1)));
});
