import { type Server } from "node:http";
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
export declare function createZap402Server(options?: Zap402ServerOptions): {
    server: Server;
    ctx: Zap402ServerContext;
};
export declare function startZap402Server(options?: Zap402ServerOptions): Promise<StartedZap402Server>;
