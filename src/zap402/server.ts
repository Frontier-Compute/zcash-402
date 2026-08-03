import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";

import { DedupStoreFullError } from "./dedup_store.js";
import { Zap402Facilitator, type Zap402FacilitatorOptions } from "./facilitator.js";
import type { Ed25519Signer } from "./signing_ed25519.js";
import type { OrchardScanBackend } from "./types.js";

export type Zap402ServerOptions = Zap402FacilitatorOptions;

export interface Zap402ServerContext {
  server: Server;
  facilitator: Zap402Facilitator;
  facilitatorSigner: Ed25519Signer;
  merchantSigner: Ed25519Signer;
  backend: OrchardScanBackend;
  ivk_id: string;
}

export interface StartedZap402Server extends Zap402ServerContext {
  url: string;
  close: () => Promise<void>;
}

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload).toString(),
    ...headers,
  });
  res.end(payload);
}

export function createZap402Server(options: Zap402ServerOptions = {}): { server: Server; ctx: Zap402ServerContext } {
  const facilitator = new Zap402Facilitator(options);
  const resource = facilitator.resource;

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void handle(req, res).catch((err: unknown) => {
      if (err instanceof DedupStoreFullError) json(res, 503, { error: "busy" });
      else json(res, 500, { error: "internal" });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== "GET" || req.url !== resource) {
      json(res, 404, { error: "not_found" });
      return;
    }
    const paymentHeader = req.headers["x-payment"];
    if (!paymentHeader) {
      const r = await facilitator.issue();
      json(res, r.status, r.body, r.headers);
      return;
    }
    const headerValue = Array.isArray(paymentHeader) ? paymentHeader[0]! : paymentHeader;
    const r = await facilitator.settle(headerValue);
    if (!r.ok) {
      json(res, r.status, r.body);
      return;
    }
    json(res, 200, {
      ok: true,
      resource: "paid demo unlocked",
      verification_level: "merchant_verified_payment",
      receipt: r.receipt,
    }, {
      "x-payment-response": r.settlementResponseB64,
    });
  }

  return {
    server,
    ctx: {
      server,
      facilitator,
      facilitatorSigner: facilitator.facilitatorSigner,
      merchantSigner: facilitator.merchantSigner,
      backend: facilitator.backend,
      ivk_id: facilitator.ivk_id,
    },
  };
}

export async function startZap402Server(options: Zap402ServerOptions = {}): Promise<StartedZap402Server> {
  const { server, ctx } = createZap402Server(options);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("server did not bind to a TCP address");
  const url = `http://127.0.0.1:${address.port}${options.resource ?? "/paid/demo"}`;
  return {
    ...ctx,
    url,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const started = await startZap402Server();
  process.stdout.write(`zap402 P1 server listening on ${started.url}\n`);
}
