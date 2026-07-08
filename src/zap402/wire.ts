import { base64urlDecode, base64urlEncode } from "./canonical.js";
import type { Zap402PaymentEnvelope } from "./types.js";

export function encodePaymentEnvelope(envelope: Zap402PaymentEnvelope): string {
  return base64urlEncode(JSON.stringify(envelope));
}

export function decodePaymentEnvelope(headerValue: string): Zap402PaymentEnvelope {
  try {
    return JSON.parse(base64urlDecode(headerValue)) as Zap402PaymentEnvelope;
  } catch {
    return JSON.parse(headerValue) as Zap402PaymentEnvelope;
  }
}

export function encodePaymentResponse(envelope: Zap402PaymentEnvelope): string {
  return encodePaymentEnvelope(envelope);
}
