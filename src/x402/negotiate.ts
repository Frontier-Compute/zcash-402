/**
 * x402 payment negotiation.
 *
 * Sends an initial request to a resource URL. If the server returns
 * HTTP 402 Payment Required with x402 headers, extracts the payment
 * terms (amount, address, network, memo).
 */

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

  if (contentType.includes("application/json")) {
    const body = await res.json() as Record<string, unknown>;
    return {
      amount_zat: Number(body.amount ?? body.amount_zat ?? 0),
      recipient_address: String(body.address ?? body.recipient ?? ""),
      network: String(body.network ?? "zcash"),
      memo: String(body.memo ?? ""),
      resource_url: url,
      payment_id: String(body.payment_id ?? body.id ?? crypto.randomUUID()),
    };
  }

  // fallback: read from x402 headers
  return {
    amount_zat: Number(res.headers.get("x-402-amount") ?? "0"),
    recipient_address: res.headers.get("x-402-address") ?? "",
    network: res.headers.get("x-402-network") ?? "zcash",
    memo: res.headers.get("x-402-memo") ?? "",
    resource_url: url,
    payment_id: res.headers.get("x-402-payment-id") ?? crypto.randomUUID(),
  };
}
