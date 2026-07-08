import assert from "node:assert/strict";

import { buildDisclosure, verifyDisclosure } from "../disclosure.js";
import { buildValidReceipt } from "./fixtures.js";
import { test } from "./harness.js";

test("valid disclosure verifies as auditor_disclosed_payment", async () => {
  const { receipt, challenge, evidence, k_ch, mer, dir } = await buildValidReceipt();
  const packet = buildDisclosure({ receipt, challenge, evidence, k_ch, disclosed_at: new Date().toISOString(), merchantSigner: mer });
  const r = await verifyDisclosure(packet, dir);
  assert.ok(r.ok, r.errors.join(", "));
  assert.equal(r.level, "auditor_disclosed_payment");
});

test("a wrong k_ch fails disclosure", async () => {
  const { receipt, challenge, evidence, mer, dir } = await buildValidReceipt();
  const packet = buildDisclosure({ receipt, challenge, evidence, k_ch: "11".repeat(32), disclosed_at: new Date().toISOString(), merchantSigner: mer });
  assert.equal((await verifyDisclosure(packet, dir)).ok, false);
});

test("a tampered disclosure signature fails", async () => {
  const { receipt, challenge, evidence, k_ch, mer, dir } = await buildValidReceipt();
  const packet = buildDisclosure({ receipt, challenge, evidence, k_ch, disclosed_at: new Date().toISOString(), merchantSigner: mer });
  const sig = Buffer.from(packet.disclosure_sig, "base64url");
  sig[0] ^= 0x01;
  packet.disclosure_sig = sig.toString("base64url");
  assert.equal((await verifyDisclosure(packet, dir)).ok, false);
});

test("one receipt's k_ch does not verify another receipt (per-receipt scoping, AR3-S1)", async () => {
  const a = await buildValidReceipt();
  const b = await buildValidReceipt();
  const packet = buildDisclosure({
    receipt: b.receipt,
    challenge: b.challenge,
    evidence: b.evidence,
    k_ch: a.k_ch,
    disclosed_at: new Date().toISOString(),
    merchantSigner: b.mer,
  });
  assert.equal((await verifyDisclosure(packet, b.dir)).ok, false);
});
