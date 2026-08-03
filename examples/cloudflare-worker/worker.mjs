import {
  FixtureScanBackend,
  base64urlDecode,
  createZap402FetchGuard,
  makeSigner,
  simulateShieldedPayment,
  verifyReceiptIntegrity,
} from "@frontiercompute/zcash-402/zap402";

const ORIGIN = "https://zap402-worker.local";
const PAID_RESOURCE = "/paid/report";
const IVK_ID = "demo-worker-fixture-ivk";
const KEY_VALIDITY = {
  not_before: "2026-01-01T00:00:00.000Z",
  not_after: "2100-01-01T00:00:00.000Z",
};

const backend = new FixtureScanBackend(IVK_ID);
const facilitatorSigner = makeSigner({ seed: Buffer.alloc(32, 42) });
const merchantSigner = makeSigner({ seed: Buffer.alloc(32, 43) });

export const keyDirectory = {
  [facilitatorSigner.keyId]: {
    spki_b64u: facilitatorSigner.publicKeyB64u,
    ...KEY_VALIDITY,
  },
  [merchantSigner.keyId]: {
    spki_b64u: merchantSigner.publicKeyB64u,
    ...KEY_VALIDITY,
  },
};

const guard = createZap402FetchGuard({
  backend,
  facilitatorSigner,
  merchantSigner,
  ivk_id: IVK_ID,
  amount_zat: 25_000,
  amount_policy: "exact",
  origin: ORIGIN,
  resource: PAID_RESOURCE,
});

const paidReport = guard.protect(async (_request, ctx) => {
  return json({
    ok: true,
    route: PAID_RESOURCE,
    product: "paid report",
    report: {
      title: "Fixture-settled API revenue report",
      rows: [
        { segment: "agents", requests: 128, paid_zat: 3_200_000 },
        { segment: "dashboards", requests: 32, paid_zat: 800_000 },
      ],
    },
    receipt: {
      settlement_state: ctx.receipt.settlement_state,
      challenge_hash: ctx.receipt.challenge_hash,
      payment_ref_hash: ctx.receipt.payment_ref_hash,
      facilitator_key_id: ctx.receipt.facilitator_key_id,
      merchant_key_id: ctx.receipt.merchant_key_id,
    },
  });
});

export function payFixtureChallenge(challenge) {
  simulateShieldedPayment(backend, challenge, {
    confirmations: 12,
    first_seen_at: "2026-07-08T00:00:00.000Z",
  });
}

export function decodeReceiptHeader(receiptHeader) {
  return JSON.parse(base64urlDecode(receiptHeader));
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (url.pathname === "/free" && request.method === "GET") {
      return json({
        ok: true,
        route: "/free",
        message: "This endpoint is free and does not issue a payment challenge.",
      });
    }

    if (url.pathname === PAID_RESOURCE && request.method === "GET") {
      return paidReport(request);
    }

    if (url.pathname === "/verify-receipt" && request.method === "POST") {
      return verifyReceiptRequest(request);
    }

    return json(
      {
        ok: false,
        error: "not_found",
        routes: ["GET /free", "GET /paid/report", "POST /verify-receipt"],
      },
      { status: 404 },
    );
  },
};

async function verifyReceiptRequest(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const receipt = parseReceiptInput(body);
  if (!receipt) {
    return json(
      {
        ok: false,
        error: "missing_receipt",
        detail: "POST { \"receipt\": { ... } } or { \"receipt_b64u\": \"...\" }",
      },
      { status: 400 },
    );
  }

  const verification = verifyReceiptIntegrity(receipt, keyDirectory);
  return json({
    ok: verification.ok,
    level: verification.level,
    errors: verification.errors,
    receipt: {
      settlement_state: receipt.settlement_state,
      challenge_hash: receipt.challenge_hash,
      payment_ref_hash: receipt.payment_ref_hash,
      facilitator_key_id: receipt.facilitator_key_id,
      merchant_key_id: receipt.merchant_key_id,
    },
  });
}

function parseReceiptInput(body) {
  if (body && typeof body === "object" && body.receipt && typeof body.receipt === "object") {
    return body.receipt;
  }
  if (body && typeof body === "object" && typeof body.receipt_b64u === "string") {
    try {
      return decodeReceiptHeader(body.receipt_b64u);
    } catch {
      return null;
    }
  }
  return null;
}

function json(body, init = {}) {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(body, null, 2), {
    ...init,
    headers,
  });
}
