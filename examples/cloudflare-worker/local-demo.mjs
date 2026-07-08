import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createZap402Fetch } from "@frontiercompute/zcash-402/zap402";

import worker, { decodeReceiptHeader, keyDirectory, payFixtureChallenge } from "./worker.mjs";

const ORIGIN = "https://zap402-worker.local";
const DEMO_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(DEMO_DIR, "..", "..");
const OUT_DIR = join(DEMO_DIR, "out");

async function main() {
  const free = await workerFetch(`${ORIGIN}/free`);
  printStep("GET /free", free.status, await free.json());

  const unpaid = await workerFetch(`${ORIGIN}/paid/report`);
  const unpaidBody = await unpaid.json();
  printStep("GET /paid/report without X-PAYMENT", unpaid.status, {
    accept: unpaid.headers.get("x-402-accept"),
    challenge: unpaidBody.accepts?.[0]?.extra?.challenge?.challenge,
  });

  const payingFetch = createZap402Fetch({
    fetchImpl: workerFetch,
    maxAmountZat: 100_000,
    pay: payFixtureChallenge,
  });

  const paid = await payingFetch(`${ORIGIN}/paid/report`);
  const receiptHeader = paid.headers.get("x-zap402-receipt");
  if (!receiptHeader) throw new Error("paid response missing x-zap402-receipt");
  const receipt = decodeReceiptHeader(receiptHeader);

  printStep("GET /paid/report with createZap402Fetch", paid.status, {
    paymentResponse: paid.headers.get("x-payment-response"),
    receiptHeader,
    body: await paid.json(),
  });

  const verify = await workerFetch(`${ORIGIN}/verify-receipt`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ receipt }),
  });
  printStep("POST /verify-receipt", verify.status, await verify.json());

  runVerifierCli(receipt);
}

async function workerFetch(input, init) {
  const request = input instanceof Request ? input : new Request(input, init);
  return worker.fetch(request);
}

function runVerifierCli(receipt) {
  mkdirSync(OUT_DIR, { recursive: true });
  const receiptPath = join(OUT_DIR, "receipt.json");
  const keydirPath = join(OUT_DIR, "keydir.json");
  writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, "utf8");
  writeFileSync(keydirPath, `${JSON.stringify(keyDirectory, null, 2)}\n`, "utf8");

  const cliPath = join(REPO_ROOT, "dist", "zap402", "verify_cli.js");
  const result = spawnSync(process.execPath, [cliPath, receiptPath, keydirPath], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });

  printStep("zap402-verify receipt.json keydir.json", result.status ?? 1, {
    command: `node ${cliPath} ${receiptPath} ${keydirPath}`,
    receiptPath,
    keydirPath,
    stdout: result.stdout.trim(),
    stderr: result.stderr.trim(),
  });

  if (result.status !== 0) {
    throw new Error(`zap402 verifier failed with status ${result.status}`);
  }
}

function printStep(label, status, body) {
  console.log(`\n${label}`);
  console.log(`status: ${status}`);
  console.log(JSON.stringify(body, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});