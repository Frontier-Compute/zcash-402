import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createZap402Fetch } from "../agent.js";
import { FixtureScanBackend } from "../fixture_backend.js";
import { createZap402Guard, type Zap402Request } from "../middleware.js";
import { simulateShieldedPayment } from "../pay.js";
import { verifyReceiptIntegrity } from "../receipt.js";
import { makeSigner } from "../signing_ed25519.js";
import type { Zap402KeyDirectory, Zap402Receipt } from "../types.js";
import { runVerifyCli } from "../verify_cli.js";
import { buildValidReceipt, WIDE } from "./fixtures.js";
import { test } from "./harness.js";

function listen(server: Server): Promise<string> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") throw new Error("no address");
      resolve(`http://127.0.0.1:${addr.port}/`);
    });
  });
}

test("seller middleware + buyer paying-fetch: a stranger pays and gets the resource", async () => {
  const ivk_id = "ivk-dx";
  const backend = new FixtureScanBackend(ivk_id);
  const fac = makeSigner({ seed: Buffer.alloc(32, 8) });
  const mer = makeSigner({ seed: Buffer.alloc(32, 9) });
  const dir: Zap402KeyDirectory = {
    [fac.keyId]: { spki_b64u: fac.publicKeyB64u, ...WIDE },
    [mer.keyId]: { spki_b64u: mer.publicKeyB64u, ...WIDE },
  };

  const guard = createZap402Guard({
    backend,
    facilitatorSigner: fac,
    merchantSigner: mer,
    ivk_id,
    amount_zat: 25_000,
    resource: "/",
  });

  const server = createServer(
    guard.protect((req, res) => {
      const receipt = (req as Zap402Request).zap402?.receipt;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ secret: "the paid thing", receipt }));
    }),
  );
  const url = await listen(server);

  try {
    const f = createZap402Fetch({
      pay: (challenge) => simulateShieldedPayment(backend, challenge, { confirmations: 12 }),
      maxAmountZat: 100_000,
    });
    const res = await f(url);
    assert.equal(res.status, 200, "paid request unlocks the handler");
    assert.ok(res.headers.get("x-payment-response"), "settlement header present");
    const data = (await res.json()) as { secret: string; receipt: Zap402Receipt };
    assert.equal(data.secret, "the paid thing");
    assert.ok(data.receipt, "handler saw the receipt on req.zap402");
    assert.ok(verifyReceiptIntegrity(data.receipt, dir).ok, "the served receipt verifies");
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test("paying-fetch refuses to pay above the spend cap", async () => {
  const ivk_id = "ivk-cap";
  const backend = new FixtureScanBackend(ivk_id);
  const guard = createZap402Guard({
    backend,
    facilitatorSigner: makeSigner({ seed: Buffer.alloc(32, 10) }),
    merchantSigner: makeSigner({ seed: Buffer.alloc(32, 11) }),
    ivk_id,
    amount_zat: 25_000,
    resource: "/",
  });
  const server = createServer(guard.protect((_req, res) => {
    res.end("unreachable");
  }));
  const url = await listen(server);
  try {
    const f = createZap402Fetch({
      pay: (challenge) => simulateShieldedPayment(backend, challenge, { confirmations: 12 }),
      maxAmountZat: 10, // below the 25_000 price
    });
    await assert.rejects(() => f(url), /exceeds spend cap/);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});

test("standalone verifier CLI returns 0 for a valid receipt and 1 for a tampered one", async () => {
  const { receipt, dir } = await buildValidReceipt();
  const tmp = mkdtempSync(join(tmpdir(), "zap402-cli-"));
  const receiptPath = join(tmp, "receipt.json");
  const dirPath = join(tmp, "keydir.json");
  writeFileSync(receiptPath, JSON.stringify(receipt), "utf8");
  writeFileSync(dirPath, JSON.stringify(dir), "utf8");
  assert.equal(runVerifyCli([receiptPath, dirPath]), 0);

  const tamperedPath = join(tmp, "tampered.json");
  writeFileSync(tamperedPath, JSON.stringify({ ...receipt, expires_bucket: "2099-01-01T00:00:00.000Z" }), "utf8");
  assert.equal(runVerifyCli([tamperedPath, dirPath]), 1);

  assert.equal(runVerifyCli([]), 2);
});

test("standalone verifier CLI build has a node shebang for package bin shims", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const cli = readFileSync(join(here, "..", "verify_cli.js"), "utf8");
  assert.ok(cli.startsWith("#!/usr/bin/env node"), "zap402-verify bin target must be node-executable after tsc");
});
