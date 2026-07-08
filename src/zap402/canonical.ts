import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entryValue]) => entryValue !== undefined)
    // Code-unit order (locale-independent, stable across ICU versions), per JCS.
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([key, entryValue]) => `${JSON.stringify(key)}:${stableStringify(entryValue)}`)
    .join(",")}}`;
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function hashJson(value: unknown): string {
  return sha256Hex(stableStringify(value));
}

export function base64urlEncode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

export function base64urlDecode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

/** Keyed hash: HMAC-SHA256 with a hex key, hex digest. Used for per-challenge keyed public fields. */
export function hmacHex(keyHex: string, msg: string): string {
  return createHmac("sha256", Buffer.from(keyHex, "hex")).update(msg, "utf8").digest("hex");
}

/** Fresh 32-byte CSPRNG secret as 64 lowercase hex. Used for k_ch and evidence_salt. */
export function randomKeyHex(): string {
  return randomBytes(32).toString("hex");
}

/** Length-checked constant-time comparison of two hex strings. */
export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

