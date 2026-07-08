import { randomBytes } from "node:crypto";

import { createZap402Challenge, hashZap402Challenge, isChallengeExpired, signChallenge } from "./challenge.js";
import { InMemoryDedupStore } from "./dedup_store.js";
import { FixtureScanBackend } from "./fixture_backend.js";
import { DEFAULT_SCAN_POLICY, fixtureAddress, verifyScanEvidence, type ScanVerifyPolicy } from "./orchard_scan.js";
import { createZap402Receipt } from "./receipt.js";
import { makeSigner, type Ed25519Signer } from "./signing_ed25519.js";
import type {
  DedupStore,
  OrchardScanBackend,
  Zap402Challenge,
  Zap402Receipt,
  Zap402SettlementResponse,
} from "./types.js";
import { decodePaymentEnvelope } from "./wire.js";

export interface Zap402FacilitatorOptions {
  amount_zat?: number;
  amount_policy?: "exact" | "min";
  origin?: string;
  resource?: string;
  epoch_id?: string;
  ivk_id?: string;
  facilitatorSigner?: Ed25519Signer;
  merchantSigner?: Ed25519Signer;
  backend?: OrchardScanBackend;
  dedup?: DedupStore;
  policy?: ScanVerifyPolicy;
  ttl_seconds?: number;
  max_issued?: number;
}

export interface IssueResult {
  status: 402 | 503;
  body: unknown;
  headers: Record<string, string>;
}

export type SettleResult =
  | { ok: true; receipt: Zap402Receipt; settlementResponseB64: string }
  | { ok: false; status: number; body: unknown };

function b64uJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

interface Issued {
  challenge: Zap402Challenge;
  k_ch: string;
}

/**
 * The audited ZAP-402 verify/settle core, transport-free. The HTTP server and
 * the middleware both drive this one hardened path (issue -> settle); neither
 * re-implements the sequence the audit hardened.
 */
export class Zap402Facilitator {
  readonly facilitatorSigner: Ed25519Signer;
  readonly merchantSigner: Ed25519Signer;
  readonly backend: OrchardScanBackend;
  readonly ivk_id: string;
  readonly resource: string;

  private readonly amount: number;
  private readonly amountPolicy: "exact" | "min";
  private readonly origin: string;
  private readonly epoch_id: string;
  private readonly dedup: DedupStore;
  private readonly policy: ScanVerifyPolicy;
  private readonly ttl: number;
  private readonly maxIssued: number;
  private readonly issued = new Map<string, Issued>();

  constructor(options: Zap402FacilitatorOptions = {}) {
    this.amount = options.amount_zat ?? 25_000;
    this.amountPolicy = options.amount_policy ?? "exact";
    this.origin = options.origin ?? "http://127.0.0.1";
    this.resource = options.resource ?? "/paid/demo";
    this.epoch_id = options.epoch_id ?? "epoch-1";
    this.ivk_id = options.ivk_id ?? "demo-ivk-fixture";
    this.facilitatorSigner = options.facilitatorSigner ?? makeSigner();
    this.merchantSigner = options.merchantSigner ?? makeSigner();
    this.backend = options.backend ?? new FixtureScanBackend(this.ivk_id);
    this.dedup = options.dedup ?? new InMemoryDedupStore();
    this.policy = options.policy ?? DEFAULT_SCAN_POLICY;
    this.ttl = options.ttl_seconds ?? 300;
    this.maxIssued = options.max_issued ?? 10_000;
  }

  private sweepIssued(): void {
    const now = Date.now();
    for (const [h, r] of this.issued) {
      if (Date.parse(r.challenge.expires_at) <= now) this.issued.delete(h);
    }
  }

  /** Mint a fresh challenge and the x402-conformant 402 response body + headers. */
  async issue(): Promise<IssueResult> {
    this.sweepIssued();
    await this.backend.dropExpired(new Date().toISOString());
    if (this.issued.size >= this.maxIssued) {
      return { status: 503, body: { error: "busy", detail: "too many outstanding challenges" }, headers: {} };
    }
    const diversifier = randomBytes(11).toString("hex");
    const recipient_id = fixtureAddress(diversifier, this.ivk_id);
    const { challenge, k_ch } = createZap402Challenge({
      origin: this.origin,
      method: "GET",
      resource: this.resource,
      amount_zat: this.amount,
      amount_policy: this.amountPolicy,
      recipient_id,
      epoch_id: this.epoch_id,
      ttl_seconds: this.ttl,
    });
    const challenge_hash = hashZap402Challenge(challenge);
    this.issued.set(challenge_hash, { challenge, k_ch });
    await this.backend.registerWatch({
      challenge_hash,
      expected_receiver: recipient_id,
      ivk_id: this.ivk_id,
      amount_zat: this.amount,
      amount_policy: this.amountPolicy,
      min_conf: this.policy.min_conf,
      not_after: challenge.expires_at,
    });
    const signed = signChallenge(challenge, this.merchantSigner);
    const maxAmountRequired = String(challenge.amount_zat);
    return {
      status: 402,
      body: {
        x402Version: 1,
        accepts: [
          {
            scheme: "zap1-zec-orchard",
            network: "zcash-mainnet",
            maxAmountRequired,
            resource: this.resource,
            payTo: recipient_id,
            asset: "ZEC",
            extra: { challenge: signed },
          },
        ],
      },
      headers: { "x-402-accept": "zap1-zec-orchard", "x-402-challenge": challenge_hash },
    };
  }

  /**
   * Verify + settle an X-PAYMENT header value. On success returns the receipt
   * and the X-PAYMENT-RESPONSE header; the caller decides what resource to
   * serve. May throw DedupStoreFullError (caller -> 503).
   */
  async settle(headerValue: string): Promise<SettleResult> {
    let envelope;
    try {
      envelope = decodePaymentEnvelope(headerValue);
    } catch {
      return { ok: false, status: 400, body: { error: "bad_x_payment" } };
    }
    if (typeof envelope?.payload?.challenge_hash !== "string") {
      return { ok: false, status: 400, body: { error: "bad_x_payment" } };
    }

    const challengeHash = envelope.payload.challenge_hash;
    const record = this.issued.get(challengeHash);
    if (!record) {
      return { ok: false, status: 402, body: { error: "unknown_or_stale_challenge", challenge_hash: challengeHash } };
    }
    const { challenge, k_ch } = record;
    if (isChallengeExpired(challenge)) {
      this.issued.delete(challengeHash);
      return { ok: false, status: 402, body: { error: "challenge_expired", challenge_hash: challengeHash } };
    }

    if (!(await this.dedup.reserveNonce(challenge.nonce, this.ttl * 1000))) {
      return { ok: false, status: 409, body: { error: "payment_replay", detail: "nonce already settled" } };
    }

    const evidence = await this.backend.lookup(challengeHash);
    if (!evidence) {
      await this.dedup.releaseNonce(challenge.nonce);
      return { ok: false, status: 402, body: { error: "payment_not_found", detail: "no matching note scanned yet" } };
    }

    if (!(await this.dedup.reserveCmx(evidence.note_commitment_hex, this.ttl * 1000))) {
      await this.dedup.releaseNonce(challenge.nonce);
      return { ok: false, status: 409, body: { error: "note_already_settled", detail: "global cmx dedup" } };
    }

    const verdict = verifyScanEvidence(evidence, challenge, this.policy);
    if (!verdict.ok) {
      await this.dedup.releaseNonce(challenge.nonce);
      await this.dedup.releaseCmx(evidence.note_commitment_hex);
      return { ok: false, status: 402, body: { error: "payment_invalid", errors: verdict.errors } };
    }

    this.issued.delete(challengeHash);

    const receipt = createZap402Receipt({
      challenge,
      evidence,
      settlement_state: verdict.settlement_state,
      ivk_id: this.ivk_id,
      k_ch,
      facilitatorSigner: this.facilitatorSigner,
      merchantSigner: this.merchantSigner,
      reorg_safe_depth: this.policy.reorg_safe_depth,
    });

    const settlement: Zap402SettlementResponse = {
      x402Version: 1,
      success: true,
      settlement_state: receipt.settlement_state,
      payment_ref_hash: receipt.payment_ref_hash,
      transaction: "",
      payer: "",
    };

    return { ok: true, receipt, settlementResponseB64: b64uJson(settlement) };
  }
}
