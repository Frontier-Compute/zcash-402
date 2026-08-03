import { type ScanVerifyPolicy } from "./orchard_scan.js";
import { type Ed25519Signer } from "./signing_ed25519.js";
import type { Zap402Challenge, Zap402DisclosurePacket, Zap402KeyDirectory, Zap402OrchardEvidence, Zap402Receipt, Zap402VerificationResult } from "./types.js";
export interface BuildDisclosureInput {
    receipt: Zap402Receipt;
    challenge: Zap402Challenge;
    evidence: Zap402OrchardEvidence;
    k_ch: string;
    disclosed_at: string;
    merchantSigner: Ed25519Signer;
}
export declare function buildDisclosure(input: BuildDisclosureInput): Zap402DisclosurePacket;
export interface VerifyDisclosureOptions {
    now?: Date;
    policy?: ScanVerifyPolicy;
    /** Optional on-chain existence check for the note commitment (AR3-S8). */
    checkCmxOnChain?: (cmx: string) => Promise<boolean>;
}
/** Confirm a hash-only receipt maps to a real scanned payment, revealing one payment to the auditor. */
export declare function verifyDisclosure(packet: Zap402DisclosurePacket, dir: Zap402KeyDirectory, opts?: VerifyDisclosureOptions): Promise<Zap402VerificationResult>;
