/**
 * Shared validation constants and helpers for x402-zec hardening.
 *
 * Adapted from CipherPay's x402.rs verification patterns:
 * - slippage tolerance (0.5%)
 * - dust threshold (10,000 zat minimum)
 * - txid / hex format validation
 */
/** Accept payments within 0.5% of expected amount (handles fee rounding). */
export declare const SLIPPAGE_TOLERANCE = 0.995;
/** Minimum payment amount in zatoshis. Rejects dust-spam. */
export declare const DUST_THRESHOLD_ZAT = 10000;
/** Minimum dust as fraction of invoice (1%). */
export declare const DUST_FRACTION = 0.01;
/** Validate a 256-bit hex string (txid or leaf hash). */
export declare function isValidHex64(value: string): boolean;
/** Validate txid format. Throws on bad input. */
export declare function assertValidTxid(txid: string): void;
/** Validate leaf hash format. Throws on bad input. */
export declare function assertValidLeafHash(hash: string): void;
/** Validate that an amount is finite and positive. */
export declare function assertValidAmount(amount: number, label?: string): void;
/** Check if an amount meets the dust threshold for a given invoice. */
export declare function isDust(amountZat: number, invoiceZat?: number): boolean;
/** Check if a payment amount is within slippage tolerance of the expected amount. */
export declare function isWithinSlippage(paidZat: number, expectedZat: number): boolean;
/**
 * Validate a Zcash shielded address (basic format check).
 * Accepts unified (u1...) and sapling (zs1...) addresses.
 */
export declare function assertValidZcashAddress(address: string): void;
/** Maximum response body size for x402 endpoints (1MB). Prevents OOM from malicious servers. */
export declare const MAX_RESPONSE_BYTES = 1048576;
/** Fetch JSON with a response size cap. Throws if body exceeds MAX_RESPONSE_BYTES. */
export declare function safeFetchJson(url: string, init?: RequestInit): Promise<unknown>;
/** Validate a resource URL for payment (must be HTTPS). */
export declare function assertValidPaymentUrl(url: string): void;
