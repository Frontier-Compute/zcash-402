/**
 * x402 payment negotiation.
 *
 * Sends an initial request to a resource URL. If the server returns
 * HTTP 402 Payment Required with x402 headers, extracts the payment
 * terms (amount, address, network, memo).
 *
 * Hardening: validates amount (finite, positive, above dust threshold)
 * and recipient address format before returning terms.
 */

import {
  assertValidAmount,
  assertValidZcashAddress,
  isDust,
  DUST_THRESHOLD_ZAT,
} from "../validation.js";

export interface PaymentTerms {
  amount_zat: number;
  recipient_address: string;
  network: string;
  memo: string;
  resource_url: string;
  payment_id: string;
}

export async function negotiatePayment(url: string): Promise<PaymentTerms> {
  const res = await fetch(url, { method: "GET" });

  if (res.status !== 402) {
    throw new Error(`expected 402 Payment Required, got ${res.status}`);
  }

  // x402 payment terms are in response headers or JSON body
  const contentType = res.headers.get("content-type") ?? "";

  let terms: PaymentTerms;

  if (contentType.includes("application/json")) {
    // Size-capped JSON parsing: prevents OOM from malicious resource servers
    const text = await res.text();
    if (text.length > 1_048_576) throw new Error("negotiate response too large");
    const body = JSON.parse(text) as Record<string, unknown>;
    terms = {
      amount_zat: Number(body.amount ?? body.amount_zat ?? 0),
      recipient_address: String(body.address ?? body.recipient ?? ""),
      network: String(body.network ?? "zcash"),
      memo: String(body.memo ?? ""),
      resource_url: url,
      payment_id: String(body.payment_id ?? body.id ?? crypto.randomUUID()),
    };
  } else {
    // fallback: read from x402 headers
    terms = {
      amount_zat: Number(res.headers.get("x-402-amount") ?? "0"),
      recipient_address: res.headers.get("x-402-address") ?? "",
      network: res.headers.get("x-402-network") ?? "zcash",
      memo: res.headers.get("x-402-memo") ?? "",
      resource_url: url,
      payment_id: res.headers.get("x-402-payment-id") ?? crypto.randomUUID(),
    };
  }

  // Validate amount: must be finite, positive, and above dust threshold
  assertValidAmount(terms.amount_zat, "amount_zat");
  if (isDust(terms.amount_zat)) {
    throw new Error(
      `payment amount ${terms.amount_zat} zat is below dust threshold (${DUST_THRESHOLD_ZAT} zat)`,
    );
  }

  // Validate recipient address format
  assertValidZcashAddress(terms.recipient_address);

  return terms;
}
