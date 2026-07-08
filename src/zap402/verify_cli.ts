#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { verifyReceiptIntegrity } from "./receipt.js";
import type { Zap402KeyDirectory, Zap402Receipt } from "./types.js";

/**
 * Standalone ZAP-402 receipt verifier. No server, no node, no network:
 *   zap402-verify <receipt.json> <keydir.json>
 * Prints the proof level reached and exits 0 (VERIFIED) or 1 (INVALID).
 */
export function runVerifyCli(argv: string[]): number {
  const [receiptPath, dirPath] = argv;
  if (!receiptPath || !dirPath) {
    process.stderr.write("usage: zap402-verify <receipt.json> <keydir.json>\n");
    return 2;
  }
  let receipt: Zap402Receipt;
  let dir: Zap402KeyDirectory;
  try {
    receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as Zap402Receipt;
    dir = JSON.parse(readFileSync(dirPath, "utf8")) as Zap402KeyDirectory;
  } catch (err: unknown) {
    process.stderr.write(`zap402-verify: cannot read input: ${String(err)}\n`);
    return 2;
  }
  const result = verifyReceiptIntegrity(receipt, dir);
  if (result.ok) {
    process.stdout.write(`VERIFIED (${result.level})\n`);
    return 0;
  }
  process.stdout.write(`INVALID: ${result.errors.join("; ")}\n`);
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(runVerifyCli(process.argv.slice(2)));
}
