import { buildPaymentEnvelope } from "./pay.js";
import type { Zap402Challenge, Zap402SignedChallenge } from "./types.js";
import { encodePaymentEnvelope } from "./wire.js";

export interface Zap402FetchOptions {
  /** Perform the shielded payment for a challenge (real wallet send, or the fixture sim). */
  pay: (challenge: Zap402Challenge) => void | Promise<void>;
  /** Refuse to auto-pay above this many zatoshi (agent spend safety). */
  maxAmountZat?: number;
  /** Override fetch (tests / non-global-fetch runtimes). */
  fetchImpl?: typeof fetch;
}

interface X402Body {
  accepts?: { maxAmountRequired?: string; extra?: { challenge?: Zap402SignedChallenge } }[];
}

/**
 * A fetch-shaped wrapper that transparently handles ZAP-402: on a 402 it reads
 * the signed challenge, checks the price against a spend cap, pays via the
 * supplied callback, and retries with X-PAYMENT. The caller writes ordinary
 * fetch code and never sees the 402:
 *
 *   const f = createZap402Fetch({ pay, maxAmountZat: 100_000 });
 *   const data = await (await f("https://api.example/paid/report")).json();
 *
 * Non-402 responses and non-ZAP-402 402s are passed through untouched.
 */
export function createZap402Fetch(
  options: Zap402FetchOptions,
): (input: string, init?: RequestInit) => Promise<Response> {
  const doFetch = options.fetchImpl ?? fetch;
  return async (input: string, init?: RequestInit): Promise<Response> => {
    const first = await doFetch(input, init);
    if (first.status !== 402) return first;

    let body: X402Body;
    try {
      body = (await first.clone().json()) as X402Body;
    } catch {
      return first; // not JSON; not ours
    }
    const accept = body.accepts?.[0];
    const signed = accept?.extra?.challenge;
    if (!signed) return first; // a 402 that is not a ZAP-402 challenge

    const challenge = signed.challenge;
    if (accept?.maxAmountRequired !== String(challenge.amount_zat)) {
      throw new Error("zap402: amount mismatch between maxAmountRequired and embedded challenge");
    }
    if (options.maxAmountZat !== undefined && challenge.amount_zat > options.maxAmountZat) {
      throw new Error(`zap402: price ${challenge.amount_zat} exceeds spend cap ${options.maxAmountZat}`);
    }

    await options.pay(challenge);

    const headers = new Headers(init?.headers);
    headers.set("x-payment", encodePaymentEnvelope(buildPaymentEnvelope(challenge)));
    return doFetch(input, { ...init, headers });
  };
}
