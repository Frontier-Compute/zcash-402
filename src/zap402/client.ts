import { buildPaymentEnvelope } from "./pay.js";
import type { Zap402Challenge, Zap402Receipt, Zap402SignedChallenge } from "./types.js";
import { encodePaymentEnvelope } from "./wire.js";

export interface PayResult {
  status: number;
  body: unknown;
  challenge: Zap402Challenge;
  receipt: Zap402Receipt | null;
  payment_response: string | null;
}

/**
 * Drive the x402 flow: GET -> 402 signed challenge -> (caller pays out of band
 * via onPay) -> retry with X-PAYMENT. The caller's onPay performs the real
 * shielded send (or the fixture simulation).
 */
export async function payZap402Resource(
  url: string,
  onPay: (challenge: Zap402Challenge) => void | Promise<void>,
): Promise<PayResult> {
  const initial = await fetch(url, { method: "GET" });
  if (initial.status !== 402) throw new Error(`expected 402 Payment Required, got ${initial.status}`);
  const body = (await initial.json()) as {
    accepts?: { maxAmountRequired?: string; extra?: { challenge?: Zap402SignedChallenge } }[];
  };
  const accept = body.accepts?.[0];
  const signed = accept?.extra?.challenge;
  if (!signed) throw new Error("402 response missing signed challenge");
  const challenge = signed.challenge;
  // AR3-S6: the embedded challenge is the sole source of truth for the amount.
  if (accept?.maxAmountRequired !== String(challenge.amount_zat)) {
    throw new Error("amount mismatch between maxAmountRequired and embedded challenge");
  }
  await onPay(challenge);
  const paid = await fetch(url, {
    method: "GET",
    headers: { "x-payment": encodePaymentEnvelope(buildPaymentEnvelope(challenge)) },
  });
  const text = await paid.text();
  const parsed = JSON.parse(text) as { receipt?: Zap402Receipt };
  return {
    status: paid.status,
    body: parsed,
    challenge,
    receipt: parsed.receipt ?? null,
    payment_response: paid.headers.get("x-payment-response"),
  };
}
