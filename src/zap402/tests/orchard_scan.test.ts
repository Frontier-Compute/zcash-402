import assert from "node:assert/strict";

import { computeMemo512, createZap402Challenge, hashZap402Challenge, memoBind } from "../challenge.js";
import { FixtureScanBackend } from "../fixture_backend.js";
import {
  DEFAULT_SCAN_POLICY,
  decodeMemo512,
  fixtureAddress,
  verifyScanEvidence,
} from "../orchard_scan.js";
import type { Zap402AmountPolicy } from "../types.js";
import { test } from "./harness.js";

async function baseEvidence(amount_policy: Zap402AmountPolicy = "exact") {
  const ivk_id = "ivk-s";
  const backend = new FixtureScanBackend(ivk_id);
  const d = "0b".repeat(11);
  const recipient_id = fixtureAddress(d, ivk_id);
  const { challenge } = createZap402Challenge({
    origin: "http://m",
    method: "GET",
    resource: "/r",
    amount_zat: 1000,
    amount_policy,
    recipient_id,
    epoch_id: "e1",
  });
  const ch = hashZap402Challenge(challenge);
  backend.addNote({
    challenge_hash: ch,
    diversifier_hex: d,
    value_zat: 1000,
    memo512: computeMemo512(ch),
    txid: "a".repeat(64),
    action_index: 0,
    note_commitment_hex: "c".repeat(64),
    block_height: 100,
    block_hash: "b".repeat(64),
    confirmations: 12,
    first_seen_at: new Date().toISOString(),
    settlement_state: "confirmed",
  });
  const evidence = (await backend.lookup(ch))!;
  return { challenge, evidence, ch };
}

test("valid evidence settles as confirmed", async () => {
  const { challenge, evidence } = await baseEvidence();
  const r = verifyScanEvidence(evidence, challenge);
  assert.ok(r.ok, r.errors.join(", "));
  assert.equal(r.settlement_state, "confirmed");
});

test("receiver mismatch is rejected", async () => {
  const { challenge, evidence } = await baseEvidence();
  assert.equal(verifyScanEvidence({ ...evidence, recipient_receiver: "wrong" }, challenge).ok, false);
});

test("exact underpayment and overpayment are rejected", async () => {
  const { challenge, evidence } = await baseEvidence();
  assert.equal(verifyScanEvidence({ ...evidence, note_value_zat: 999 }, challenge).ok, false);
  assert.equal(verifyScanEvidence({ ...evidence, note_value_zat: 1001 }, challenge).ok, false);
});

test("min policy accepts overpayment, rejects underpayment", async () => {
  const { challenge, evidence } = await baseEvidence("min");
  assert.ok(verifyScanEvidence({ ...evidence, note_value_zat: 1001 }, challenge).ok);
  assert.equal(verifyScanEvidence({ ...evidence, note_value_zat: 999 }, challenge).ok, false);
});

test("below dust floor is rejected", async () => {
  const { challenge, evidence } = await baseEvidence();
  const r = verifyScanEvidence(evidence, challenge, { ...DEFAULT_SCAN_POLICY, dust_floor: 2000 });
  assert.equal(r.ok, false);
});

test("0-conf is rejected by default and accepted only when accept_seen", async () => {
  const { challenge, evidence } = await baseEvidence();
  const zero = { ...evidence, confirmations: 0, settlement_state: "seen" as const };
  assert.equal(verifyScanEvidence(zero, challenge).ok, false);
  const seen = verifyScanEvidence(zero, challenge, { ...DEFAULT_SCAN_POLICY, accept_seen: true });
  assert.ok(seen.ok);
  assert.equal(seen.settlement_state, "seen");
});

test("shallow confirmations (1..min_conf-1) are rejected unless accept_seen", async () => {
  const { challenge, evidence } = await baseEvidence();
  const shallow = { ...evidence, confirmations: 5, settlement_state: "seen" as const };
  assert.equal(verifyScanEvidence(shallow, challenge).ok, false);
  const permitted = verifyScanEvidence(shallow, challenge, { ...DEFAULT_SCAN_POLICY, accept_seen: true });
  assert.ok(permitted.ok);
  assert.equal(permitted.settlement_state, "seen");
});

test("evidence claiming confirmed below min_conf is rejected", async () => {
  const { challenge, evidence } = await baseEvidence();
  const bad = { ...evidence, confirmations: 0, settlement_state: "confirmed" as const };
  assert.equal(verifyScanEvidence(bad, challenge).ok, false);
});

test("payment first seen after expiry is rejected (freshness)", async () => {
  const { challenge, evidence } = await baseEvidence();
  const late = new Date(Date.parse(challenge.expires_at) + 10 * 60 * 1000).toISOString();
  assert.equal(verifyScanEvidence({ ...evidence, first_seen_at: late }, challenge).ok, false);
});

test("a memo bound to another challenge is rejected", async () => {
  const { challenge, evidence } = await baseEvidence();
  const other = computeMemo512("00".repeat(32));
  const bad = { ...evidence, memo_raw_hex: other.toString("hex"), memo_bind_hex: decodeMemo512(other) ?? "" };
  assert.equal(verifyScanEvidence(bad, challenge).ok, false);
});

test("a memo with trailing non-NUL garbage is rejected (AR3-S10)", async () => {
  const { challenge, evidence, ch } = await baseEvidence();
  const memo = computeMemo512(ch);
  memo[400] = 1;
  assert.equal(verifyScanEvidence({ ...evidence, memo_raw_hex: memo.toString("hex") }, challenge).ok, false);
});

test("decodeMemo512 accepts a well-formed memo and rejects malformed ones", () => {
  const ch = "aa".repeat(32);
  const good = computeMemo512(ch);
  assert.equal(decodeMemo512(good), memoBind(ch));
  assert.equal(decodeMemo512(Buffer.alloc(100)), null); // short
  const trailing = computeMemo512(ch);
  trailing[300] = 2;
  assert.equal(decodeMemo512(trailing), null);
  const internalNul = computeMemo512(ch);
  internalNul[20] = 0; // NUL inside the hex region
  assert.equal(decodeMemo512(internalNul), null);
});
