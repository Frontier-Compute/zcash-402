import type { IncomingMessage, ServerResponse } from "node:http";
import { Zap402Facilitator, type Zap402FacilitatorOptions } from "./facilitator.js";
import type { Zap402Receipt } from "./types.js";
export type NodeHandler = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
/** The wrapped handler sees the verified receipt on req.zap402 once payment settles. */
export interface Zap402Request extends IncomingMessage {
    zap402?: {
        receipt: Zap402Receipt;
    };
}
export interface Zap402Guard {
    facilitator: Zap402Facilitator;
    /** Wrap an existing handler so it only runs after a verified ZAP-402 payment. */
    protect(handler: NodeHandler): NodeHandler;
}
/**
 * Drop-in payment gate for any Node HTTP handler:
 *
 *   const guard = createZap402Guard({ amount_zat: 25_000, resource: "/paid/report" });
 *   http.createServer(guard.protect((req, res) => { res.end("the paid thing"); }));
 *
 * Unpaid requests get an x402 402 challenge; a verified payment runs the handler
 * with the receipt attached at req.zap402. One guard instance = one priced route.
 */
export declare function createZap402Guard(options?: Zap402FacilitatorOptions): Zap402Guard;
