import { DedupStoreFullError } from "./dedup_store.js";
import { Zap402Facilitator, type Zap402FacilitatorOptions } from "./facilitator.js";
import type { Zap402Receipt } from "./types.js";
import { base64urlEncode } from "./canonical.js";

export type Zap402FetchHandler = (
  request: Request,
  ctx: Zap402FetchContext,
) => Response | Promise<Response>;

export interface Zap402FetchContext {
  receipt: Zap402Receipt;
}

export interface Zap402FetchGuardOptions extends Zap402FacilitatorOptions {
  /**
   * Header that carries the public receipt as base64url(JSON). Set false if the
   * handler writes the receipt into the response body or stores it elsewhere.
   */
  receiptHeader?: string | false;
}

export interface Zap402FetchGuard {
  facilitator: Zap402Facilitator;
  /** Protect a Fetch/Worker/Hono-style handler behind a ZAP-402 payment. */
  protect(handler: Zap402FetchHandler): (request: Request) => Promise<Response>;
}

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
  });
}

function receiptHeaderValue(receipt: Zap402Receipt): string {
  return base64urlEncode(JSON.stringify(receipt));
}

/**
 * Fetch-native guard for Cloudflare Workers, Hono, and other edge runtimes.
 *
 * One guard instance = one priced route. Unpaid requests receive the same x402
 * 402 challenge as the Node guard. Paid requests run the handler and receive:
 *   - x-payment-response: x402 settlement response
 *   - x-zap402-receipt: base64url(JSON public receipt), unless disabled
 */
export function createZap402FetchGuard(options: Zap402FetchGuardOptions = {}): Zap402FetchGuard {
  const { receiptHeader = "x-zap402-receipt", ...facilitatorOptions } = options;
  const facilitator = new Zap402Facilitator(facilitatorOptions);

  return {
    facilitator,
    protect(handler: Zap402FetchHandler): (request: Request) => Promise<Response> {
      return async (request: Request): Promise<Response> => {
        try {
          const payment = request.headers.get("x-payment");
          if (!payment) {
            const issued = await facilitator.issue();
            return jsonResponse(issued.status, issued.body, issued.headers);
          }

          const settled = await facilitator.settle(payment);
          if (!settled.ok) return jsonResponse(settled.status, settled.body);

          const response = await handler(request, { receipt: settled.receipt });
          const out = new Response(response.body, response);
          out.headers.set("x-payment-response", settled.settlementResponseB64);
          if (receiptHeader) out.headers.set(receiptHeader, receiptHeaderValue(settled.receipt));
          return out;
        } catch (err: unknown) {
          if (err instanceof DedupStoreFullError) return jsonResponse(503, { error: "busy" });
          return jsonResponse(500, { error: "internal" });
        }
      };
    },
  };
}
