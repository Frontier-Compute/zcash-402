import type { Zap402PaymentEnvelope } from "./types.js";
export declare function encodePaymentEnvelope(envelope: Zap402PaymentEnvelope): string;
export declare function decodePaymentEnvelope(headerValue: string): Zap402PaymentEnvelope;
export declare function encodePaymentResponse(envelope: Zap402PaymentEnvelope): string;
