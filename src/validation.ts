/**
 * Shared validation constants and helpers for x402-zec hardening.
 *
 * Adapted from CipherPay's x402.rs verification patterns:
 * - slippage tolerance (0.5%)
 * - dust threshold (10,000 zat minimum)
 * - txid / hex format validation
 */

/** Accept payments within 0.5% of expected amount (handles fee rounding). */
export const SLIPPAGE_TOLERANCE = 0.995;

/** Minimum payment amount in zatoshis. Rejects dust-spam. */
export const DUST_THRESHOLD_ZAT = 10_000; // 0.0001 ZEC

/** Minimum dust as fraction of invoice (1%). */
export const DUST_FRACTION = 0.01;

const HEX_64_RE = /^[0-9a-f]{64}$/i;

/** Validate a 256-bit hex string (txid or leaf hash). */
export function isValidHex64(value: string): boolean {
  return HEX_64_RE.test(value);
}

/** Validate txid format. Throws on bad input. */
export function assertValidTxid(txid: string): void {
  if (!isValidHex64(txid)) {
    throw new Error(
      `invalid txid: must be exactly 64 hex characters, got ${txid.length} chars`,
    );
  }
}

/** Validate leaf hash format. Throws on bad input. */
export function assertValidLeafHash(hash: string): void {
  if (!isValidHex64(hash)) {
    throw new Error(
      `invalid leaf_hash: must be exactly 64 hex characters, got ${hash.length} chars`,
    );
  }
}

/** Validate that an amount is finite and positive. */
export function assertValidAmount(amount: number, label = "amount"): void {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`invalid ${label}: must be finite and positive, got ${amount}`);
  }
}

/** Check if an amount meets the dust threshold for a given invoice. */
export function isDust(amountZat: number, invoiceZat?: number): boolean {
  if (amountZat < DUST_THRESHOLD_ZAT) return true;
  if (invoiceZat && amountZat < invoiceZat * DUST_FRACTION) return true;
  return false;
}

/** Check if a payment amount is within slippage tolerance of the expected amount. */
export function isWithinSlippage(
  paidZat: number,
  expectedZat: number,
): boolean {
  return paidZat >= expectedZat * SLIPPAGE_TOLERANCE;
}

/**
 * Validate a Zcash shielded address (basic format check).
 * Accepts unified (u1...) and sapling (zs1...) addresses.
 */
export function assertValidZcashAddress(address: string): void {
  if (!address) {
    throw new Error("recipient address is empty");
  }
  const isUnified = address.startsWith("u1") && address.length >= 78;
  const isSapling = address.startsWith("zs1") && address.length >= 69;
  const isTransparent = address.startsWith("t1") && address.length >= 34;
  if (!isUnified && !isSapling && !isTransparent) {
    throw new Error(
      `invalid Zcash address format: must start with u1, zs1, or t1 -- got "${address.slice(0, 6)}..."`,
    );
  }
}

/** Maximum response body size for x402 endpoints (1MB). Prevents OOM from malicious servers. */
export const MAX_RESPONSE_BYTES = 1_048_576;

/** Fetch JSON with a response size cap. Throws if body exceeds MAX_RESPONSE_BYTES. */
export async function safeFetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, init);
  const text = await res.text();
  if (text.length > MAX_RESPONSE_BYTES) {
    throw new Error(`response body too large: ${text.length} bytes > ${MAX_RESPONSE_BYTES} cap`);
  }
  return JSON.parse(text);
}

/** Validate a resource URL for payment (must be HTTPS). */
export function assertValidPaymentUrl(url: string): void {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") {
      throw new Error(`x402 payment URLs must use HTTPS, got ${parsed.protocol}`);
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("HTTPS")) throw err;
    throw new Error(`invalid URL: ${url}`);
  }
}
