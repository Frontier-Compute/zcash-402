/**
 * Submit x402 payment proof back to the resource server.
 *
 * After paying, sends the txid and attestation receipt to the
 * resource server to unlock access.
 */

import type { PaymentTransaction } from "./construct_payment.js";
import type { AttestationReceipt } from "../attestation/attest_payment.js";

export interface AccessGrant {
  token: string;
  expires_at: string;
  resource_url: string;
}

export async function submitProof(
  resourceUrl: string,
  tx: PaymentTransaction,
  receipt: AttestationReceipt,
): Promise<AccessGrant> {
  const res = await fetch(resourceUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-402-Payment-Txid": tx.txid,
      "X-402-Payment-Network": "zcash",
      "X-402-Attestation": receipt.leaf_hash,
    },
    body: JSON.stringify({
      txid: tx.txid,
      amount_zat: tx.amount_zat,
      attestation_leaf: receipt.leaf_hash,
      attestation_anchor: receipt.anchor_block,
    }),
  });

  if (!res.ok) {
    throw new Error(`proof submission rejected: ${res.status} ${res.statusText}`);
  }

  const data = await res.json() as Record<string, unknown>;

  return {
    token: String(data.access_token ?? data.token ?? ""),
    expires_at: String(data.expires_at ?? ""),
    resource_url: resourceUrl,
  };
}
