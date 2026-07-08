import { computeMemo512, createZap402Challenge, hashZap402Challenge } from "../challenge.js";
import { FixtureScanBackend } from "../fixture_backend.js";
import { fixtureAddress } from "../orchard_scan.js";
import { createZap402Receipt } from "../receipt.js";
import { makeSigner } from "../signing_ed25519.js";
import type { Zap402AmountPolicy, Zap402KeyDirectory } from "../types.js";

export const WIDE = { not_before: "2000-01-01T00:00:00.000Z", not_after: "2100-01-01T00:00:00.000Z" };

export interface BuildOver {
  amount_zat?: number;
  value_zat?: number;
  confirmations?: number;
  amount_policy?: Zap402AmountPolicy;
}

export async function buildValidReceipt(over: BuildOver = {}) {
  const ivk_id = "ivk-test";
  const backend = new FixtureScanBackend(ivk_id);
  const fac = makeSigner({ seed: Buffer.alloc(32, 11) });
  const mer = makeSigner({ seed: Buffer.alloc(32, 22) });
  const d = "0a".repeat(11);
  const recipient_id = fixtureAddress(d, ivk_id);
  const amount_zat = over.amount_zat ?? 1000;
  const { challenge, k_ch } = createZap402Challenge({
    origin: "http://merchant.example",
    method: "GET",
    resource: "/paid/x",
    amount_zat,
    amount_policy: over.amount_policy ?? "exact",
    recipient_id,
    epoch_id: "epoch-1",
  });
  const ch = hashZap402Challenge(challenge);
  const confirmations = over.confirmations ?? 12;
  const settlement_state = confirmations >= 10 ? "confirmed" : "seen";
  backend.addNote({
    challenge_hash: ch,
    diversifier_hex: d,
    value_zat: over.value_zat ?? amount_zat,
    memo512: computeMemo512(ch),
    txid: "ab".repeat(32),
    action_index: 0,
    note_commitment_hex: "cd".repeat(32),
    block_height: 3_400_000,
    block_hash: "ef".repeat(32),
    confirmations,
    first_seen_at: new Date().toISOString(),
    settlement_state,
  });
  const evidence = (await backend.lookup(ch))!;
  const receipt = createZap402Receipt({
    challenge,
    evidence,
    settlement_state,
    ivk_id,
    k_ch,
    facilitatorSigner: fac,
    merchantSigner: mer,
    reorg_safe_depth: 100,
  });
  const dir: Zap402KeyDirectory = {
    [fac.keyId]: { spki_b64u: fac.publicKeyB64u, ...WIDE },
    [mer.keyId]: { spki_b64u: mer.publicKeyB64u, ...WIDE },
  };
  return { ivk_id, backend, fac, mer, d, recipient_id, challenge, ch, k_ch, evidence, receipt, dir };
}
