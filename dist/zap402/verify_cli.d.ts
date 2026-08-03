#!/usr/bin/env node
/**
 * Standalone ZAP-402 receipt verifier. No server, no node, no network:
 *   zap402-verify <receipt.json> <keydir.json>
 * Prints the proof level reached and exits 0 (VERIFIED) or 1 (INVALID).
 */
export declare function runVerifyCli(argv: string[]): number;
