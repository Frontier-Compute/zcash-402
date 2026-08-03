/**
 * Attest an x402 payment via the ZAP1 protocol.
 *
 * Creates a HOSTING_PAYMENT attestation event containing the
 * payment txid, resource URL, and amount. The attestation is
 * submitted to ZAP1 as a Merkle leaf. Anchor status is reported by the ZAP1 service and may be pending.
 */

import type { PaymentTransaction } from "../x402/construct_payment.js";
import type { PaymentTerms } from "../x402/negotiate.js";

export interface AttestationReceipt {
  leaf_hash: string;
  event_type: string;
  anchor_block: number;
  timestamp: string;
}

export async function attestPayment(
  tx: PaymentTransaction,
  resourceUrl: string,
  terms: PaymentTerms,
): Promise<AttestationReceipt> {
  const apiUrl = process.env.ZAP1_API_URL ?? "https://api.frontiercompute.cash";
  const apiKey = process.env.ZAP1_API_KEY ?? "";

  if (!apiKey) {
    throw new Error("ZAP1_API_KEY not configured");
  }

  const res = await fetch(`${apiUrl}/event`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      type: "HOSTING_PAYMENT",
      data: {
        txid: tx.txid,
        resource_url: resourceUrl,
        amount_zat: terms.amount_zat,
        recipient: terms.recipient_address,
        payment_id: terms.payment_id,
        network: "zcash",
        protocol: "x402",
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`attestation failed: ${res.status} ${res.statusText}`);
  }

  const data = await res.json() as {
    leaf_hash?: string;
    event_type?: string;
    anchor_block?: number;
    timestamp?: string;
  };

  return {
    leaf_hash: data.leaf_hash ?? "",
    event_type: data.event_type ?? "HOSTING_PAYMENT",
    anchor_block: data.anchor_block ?? 0,
    timestamp: data.timestamp ?? new Date().toISOString(),
  };
}
