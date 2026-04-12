/**
 * Construct a shielded ZEC payment for x402 terms.
 *
 * Uses the Zebra RPC to build and sign a shielded transaction.
 * In production, this integrates with zcash-ika for split-key MPC signing
 * so the agent never holds the full spending key.
 *
 * Hardening: validates txid format (64 hex chars) after construction.
 */

import type { PaymentTerms } from "./negotiate.js";
import { assertValidTxid } from "../validation.js";

export interface PaymentTransaction {
  txid: string;
  raw_hex: string;
  amount_zat: number;
  recipient: string;
  memo: string;
}

export async function constructPayment(terms: PaymentTerms): Promise<PaymentTransaction> {
  const rpcUrl = process.env.ZEBRA_RPC_URL ?? "http://127.0.0.1:8232";
  const fromAddress = process.env.ZEC_PAYMENT_ADDRESS ?? "";

  if (!fromAddress) {
    throw new Error("ZEC_PAYMENT_ADDRESS not configured");
  }

  const amountZec = (terms.amount_zat / 1e8).toFixed(8);

  // Build the z_sendmany operation
  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "z_sendmany",
      params: [
        fromAddress,
        [{
          address: terms.recipient_address,
          amount: Number(amountZec),
          memo: Buffer.from(
            `x402:${terms.payment_id}:${terms.resource_url}`,
          ).toString("hex"),
        }],
        1, // minconf
        null, // fee (default)
        "AllowRevealedAmounts", // privacy policy
      ],
    }),
  });

  const data = await res.json() as { result?: string; error?: { message: string } };

  if (data.error) {
    throw new Error(`z_sendmany failed: ${data.error.message}`);
  }

  const opid = data.result;

  // Poll for operation completion
  const txid = await pollOperation(rpcUrl, opid as string);

  // Validate txid format before returning
  assertValidTxid(txid);

  return {
    txid,
    raw_hex: "", // populated after broadcast
    amount_zat: terms.amount_zat,
    recipient: terms.recipient_address,
    memo: `x402:${terms.payment_id}`,
  };
}

async function pollOperation(rpcUrl: string, opid: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2000));

    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "z_getoperationstatus",
        params: [[opid]],
      }),
    });

    const data = await res.json() as { result?: Array<{ status: string; result?: { txid: string }; error?: { message: string } }> };
    const op = data.result?.[0];

    if (op?.status === "success" && op.result?.txid) {
      return op.result.txid;
    }
    if (op?.status === "failed") {
      throw new Error(`operation failed: ${op.error?.message ?? "unknown"}`);
    }
  }

  throw new Error("operation timed out after 120s");
}
