import assert from "node:assert/strict";

import { assertPublishable, PublishGuardError } from "../publish.js";
import { ZAINO_SEAM_MESSAGE, ZainoScanBackend } from "../zaino_backend.js";
import { buildValidReceipt } from "./fixtures.js";
import { test } from "./harness.js";

test("unconfigured zaino backend throws the exact seam message", () => {
  delete process.env.ZAP402_LIVE;
  assert.throws(
    () => new ZainoScanBackend(),
    (e: unknown) => e instanceof Error && e.message === ZAINO_SEAM_MESSAGE,
  );
});

test("zaino backend refuses without endpoint even when ZAP402_LIVE=1", () => {
  process.env.ZAP402_LIVE = "1";
  try {
    assert.throws(
      () => new ZainoScanBackend(),
      (e: unknown) => e instanceof Error && e.message === ZAINO_SEAM_MESSAGE,
    );
  } finally {
    delete process.env.ZAP402_LIVE;
  }
});

test("assertPublishable rejects seen and accepts confirmed", async () => {
  const { receipt } = await buildValidReceipt({ confirmations: 12 });
  assertPublishable(receipt);
  const seen = { ...receipt, settlement_state: "seen" as const };
  assert.throws(() => assertPublishable(seen), PublishGuardError);
});
