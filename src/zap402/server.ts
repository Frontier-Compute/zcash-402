import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";

import { createZap402Challenge, hashZap402Challenge, isChallengeExpired, signChallenge } from "./challenge.js";
import { DedupStoreFullError, InMemoryDedupStore } from "./dedup_store.js";
import { FixtureScanBackend } from "./fixture_backend.js";
import { DEFAULT_SCAN_POLICY, fixtureAddress, verifyScanEvidence, type ScanVerifyPolicy } from "./orchard_scan.js";
import { createZap402Receipt } from "./receipt.js";
import { makeSigner, type Ed25519Signer } from "./signing_ed25519.js";
import type {
  DedupStore,
  OrchardScanBackend,
  Zap402Challenge,
  Zap402SettlementResponse,
} from "./types.js";
import { decodePaymentEnvelope } from "./wire.js";

export interface Zap402ServerOptions {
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

export interface Zap402ServerContext {
  server: Server;
  facilitatorSigner: Ed25519Signer;
  merchantSigner: Ed25519Signer;
  backend: OrchardScanBackend;
  ivk_id: string;
}

export interface StartedZap402Server extends Zap402ServerContext {
  url: string;
  close: () => Promise<void>;
}

interface Issued {
  challenge: Zap402Challenge;
  k_ch: string;
}

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload).toString(),
    ...headers,
  });
  res.end(payload);
}

function b64uJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function createZap402Server(options: Zap402ServerOptions = {}): { server: Server; ctx: Zap402ServerContext } {
  const amount = options.amount_zat ?? 25_000;
  const amountPolicy = options.amount_policy ?? "exact";
  const origin = options.origin ?? "http://127.0.0.1";
  const resource = options.resource ?? "/paid/demo";
  const epoch_id = options.epoch_id ?? "epoch-1";
  const ivk_id = options.ivk_id ?? "demo-ivk-fixture";
  const facilitatorSigner = options.facilitatorSigner ?? makeSigner();
  const merchantSigner = options.merchantSigner ?? makeSigner();
  const backend = options.backend ?? new FixtureScanBackend(ivk_id);
  const dedup = options.dedup ?? new InMemoryDedupStore();
  const policy = options.policy ?? DEFAULT_SCAN_POLICY;
  const ttl = options.ttl_seconds ?? 300;
  const issued = new Map<string, Issued>();

  const maxIssued = options.max_issued ?? 10_000;

  function sweepIssued(): void {
    const now = Date.now();
    for (const [h, r] of issued) {
      if (Date.parse(r.challenge.expires_at) <= now) issued.delete(h);
    }
  }

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void handle(req, res).catch((err: unknown) => {
      if (err instanceof DedupStoreFullError) json(res, 503, { error: "busy" });
      else json(res, 500, { error: "internal" });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== "GET" || req.url !== resource) {
      json(res, 404, { error: "not_found" });
      return;
    }

    const paymentHeader = req.headers["x-payment"];
    if (!paymentHeader) {
      // Reclaim expired challenges/watches before growing the issued set (bounded).
      sweepIssued();
      await backend.dropExpired(new Date().toISOString());
      if (issued.size >= maxIssued) {
        json(res, 503, { error: "busy", detail: "too many outstanding challenges" });
        return;
      }
      // Issue a fresh per-challenge diversified receiver + random k_ch.
      const diversifier = randomBytes(11).toString("hex");
      const recipient_id = fixtureAddress(diversifier, ivk_id);
      const { challenge, k_ch } = createZap402Challenge({
        origin,
        method: "GET",
        resource,
        amount_zat: amount,
        amount_policy: amountPolicy,
        recipient_id,
        epoch_id,
        ttl_seconds: ttl,
      });
      const challenge_hash = hashZap402Challenge(challenge);
      issued.set(challenge_hash, { challenge, k_ch });
      await backend.registerWatch({
        challenge_hash,
        expected_receiver: recipient_id,
        ivk_id,
        amount_zat: amount,
        amount_policy: amountPolicy,
        min_conf: policy.min_conf,
        not_after: challenge.expires_at,
      });
      const signed = signChallenge(challenge, merchantSigner);
      const maxAmountRequired = String(challenge.amount_zat);
      if (maxAmountRequired !== String(amount)) throw new Error("amount invariant violated");
      json(res, 402, {
        x402Version: 1,
        accepts: [
          {
            scheme: "zap1-zec-orchard",
            network: "zcash-mainnet",
            maxAmountRequired,
            resource,
            payTo: recipient_id,
            asset: "ZEC",
            extra: { challenge: signed },
          },
        ],
      }, {
        "x-402-accept": "zap1-zec-orchard",
        "x-402-challenge": challenge_hash,
      });
      return;
    }

    const headerValue = Array.isArray(paymentHeader) ? paymentHeader[0]! : paymentHeader;
    let envelope;
    try {
      envelope = decodePaymentEnvelope(headerValue);
    } catch {
      json(res, 400, { error: "bad_x_payment" });
      return;
    }
    if (typeof envelope?.payload?.challenge_hash !== "string") {
      json(res, 400, { error: "bad_x_payment" });
      return;
    }

    const challengeHash = envelope.payload.challenge_hash;
    const record = issued.get(challengeHash);
    if (!record) {
      json(res, 402, { error: "unknown_or_stale_challenge", challenge_hash: challengeHash });
      return;
    }
    const { challenge, k_ch } = record;
    if (isChallengeExpired(challenge)) {
      issued.delete(challengeHash);
      json(res, 402, { error: "challenge_expired", challenge_hash: challengeHash });
      return;
    }

    // Reserve the nonce atomically before any await yields the event loop.
    if (!(await dedup.reserveNonce(challenge.nonce, ttl * 1000))) {
      json(res, 409, { error: "payment_replay", detail: "nonce already settled" });
      return;
    }

    const evidence = await backend.lookup(challengeHash);
    if (!evidence) {
      await dedup.releaseNonce(challenge.nonce); // allow a genuine retry once the note lands
      json(res, 402, { error: "payment_not_found", detail: "no matching note scanned yet" });
      return;
    }

    // Reserve the note commitment globally: one note settles at most one challenge.
    if (!(await dedup.reserveCmx(evidence.note_commitment_hex, ttl * 1000))) {
      await dedup.releaseNonce(challenge.nonce);
      json(res, 409, { error: "note_already_settled", detail: "global cmx dedup" });
      return;
    }

    const verdict = verifyScanEvidence(evidence, challenge, policy);
    if (!verdict.ok) {
      await dedup.releaseNonce(challenge.nonce);
      await dedup.releaseCmx(evidence.note_commitment_hex);
      json(res, 402, { error: "payment_invalid", errors: verdict.errors });
      return;
    }

    issued.delete(challengeHash); // settled; free the slot

    const receipt = createZap402Receipt({
      challenge,
      evidence,
      settlement_state: verdict.settlement_state,
      ivk_id,
      k_ch,
      facilitatorSigner,
      merchantSigner,
      reorg_safe_depth: policy.reorg_safe_depth,
    });

    const settlement: Zap402SettlementResponse = {
      x402Version: 1,
      success: true,
      settlement_state: receipt.settlement_state,
      payment_ref_hash: receipt.payment_ref_hash,
      transaction: "",
      payer: "",
    };

    json(res, 200, {
      ok: true,
      resource: "paid demo unlocked",
      verification_level: "merchant_verified_payment",
      receipt,
    }, {
      "x-payment-response": b64uJson(settlement),
    });
  }

  return { server, ctx: { server, facilitatorSigner, merchantSigner, backend, ivk_id } };
}

export async function startZap402Server(options: Zap402ServerOptions = {}): Promise<StartedZap402Server> {
  const { server, ctx } = createZap402Server(options);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("server did not bind to a TCP address");
  const url = `http://127.0.0.1:${address.port}${options.resource ?? "/paid/demo"}`;
  return {
    ...ctx,
    url,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const started = await startZap402Server();
  process.stdout.write(`zap402 P1 server listening on ${started.url}\n`);
}
