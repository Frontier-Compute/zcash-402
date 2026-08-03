import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import { constantTimeEqualHex, hmacHex, randomKeyHex } from "../canonical.js";
import { test } from "./harness.js";

test("hmacHex matches a known Node HMAC vector", () => {
  const key = "00".repeat(32);
  const expected = createHmac("sha256", Buffer.from(key, "hex")).update("hello", "utf8").digest("hex");
  assert.equal(hmacHex(key, "hello"), expected);
});

test("hmacHex diverges for different messages under the same key", () => {
  const k = randomKeyHex();
  assert.notEqual(hmacHex(k, "x"), hmacHex(k, "y"));
});

test("hmacHex diverges for different keys over the same message", () => {
  assert.notEqual(hmacHex(randomKeyHex(), "x"), hmacHex(randomKeyHex(), "x"));
});

test("randomKeyHex is 64 lowercase hex and unique across calls", () => {
  const a = randomKeyHex();
  const b = randomKeyHex();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
});

test("constantTimeEqualHex handles equal, unequal, and length-mismatch", () => {
  assert.equal(constantTimeEqualHex("abcd", "abcd"), true);
  assert.equal(constantTimeEqualHex("abcd", "abce"), false);
  assert.equal(constantTimeEqualHex("ab", "abcd"), false);
});
