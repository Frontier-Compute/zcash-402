import type { Zap402Challenge, Zap402Receipt } from "./types.js";
export interface PayResult {
    status: number;
    body: unknown;
    challenge: Zap402Challenge;
    receipt: Zap402Receipt | null;
    payment_response: string | null;
}
/**
 * Drive the x402 flow: GET -> 402 signed challenge -> (caller pays out of band
 * via onPay) -> retry with X-PAYMENT. The caller's onPay performs the real
 * shielded send (or the fixture simulation).
 */
export declare function payZap402Resource(url: string, onPay: (challenge: Zap402Challenge) => void | Promise<void>): Promise<PayResult>;
