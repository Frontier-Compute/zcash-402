import { createHmac, timingSafeEqual } from "node:crypto";

import { stableStringify } from "./canonical.js";

export function signJson(value: unknown, secret: string): string {
  return createHmac("sha256", secret)
    .update(stableStringify(value), "utf8")
    .digest("base64url");
}

export function verifyJsonSignature(value: unknown, secret: string, signature: string): boolean {
  const expected = Buffer.from(signJson(value, secret), "utf8");
  const actual = Buffer.from(signature, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

