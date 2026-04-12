/**
 * Submit x402 payment proof back to the resource server.
 *
 * After paying, sends the txid and attestation receipt to the
 * resource server to unlock access.
 *
 * Hardening: validates payment amount is within slippage tolerance
 * of negotiated terms before submitting proof.
 */

import type { PaymentTransaction } from "./construct_payment.js";
import type { AttestationReceipt } from "../attestation/attest_payment.js";
import type { PaymentTerms } from "./negotiate.js";
import { isWithinSlippage, SLIPPAGE_TOLERANCE } from "../validation.js";

export interface AccessGrant {
  token: string;
  expires_at: string;
  resource_url: string;
}

export async function submitProof(
  resourceUrl: string,
  tx: PaymentTransaction,
  receipt: AttestationReceipt,
  terms?: PaymentTerms,
): Promise<AccessGrant> {
  // Slippage check: verify payment amount is within tolerance of negotiated terms
  if (terms && !isWithinSlippage(tx.amount_zat, terms.amount_zat)) {
    throw new Error(
      `payment amount ${tx.amount_zat} zat is below slippage tolerance ` +
      `(${(SLIPPAGE_TOLERANCE * 100).toFixed(1)}%) of expected ${terms.amount_zat} zat`,
    );
  }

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

  // Size-capped JSON parsing: prevents OOM from malicious resource servers
  const text = await res.text();
  if (text.length > 1_048_576) throw new Error("proof response too large");
  const data = JSON.parse(text) as Record<string, unknown>;

  return {
    token: String(data.access_token ?? data.token ?? ""),
    expires_at: String(data.expires_at ?? ""),
    resource_url: resourceUrl,
  };
}
