import type { OrchardScanBackend, WatchEntry, Zap402OrchardEvidence } from "./types.js";
export interface ZainoBackendConfig {
    endpoint?: string;
    ivk_handle?: string;
    /** per-receiver per-block trial-decrypt cap (AR3-S9 griefing). */
    trialDecryptCapPerBlock?: number;
}
/**
 * Live-node scan backend (the seam a funded, synced Zcash node fills). It runs
 * ONE coalesced scan per new block under the merchant IVK against the outstanding
 * watch set, caps per-receiver per-block trial-decrypts, and stops on the first
 * qualifying note. The IVK never leaves this backend (AR3-S7). It refuses to run
 * unless ZAP402_LIVE=1 and an endpoint + key handle are present, so nothing on
 * this machine ever claims live shielded settlement it cannot perform.
 */
export declare class ZainoScanBackend implements OrchardScanBackend {
    private readonly config;
    readonly kind: "zaino";
    constructor(config?: ZainoBackendConfig);
    registerWatch(_w: WatchEntry): Promise<void>;
    lookup(_challenge_hash: string): Promise<Zap402OrchardEvidence | null>;
    dropExpired(_now: string): Promise<void>;
}
export declare const ZAINO_SEAM_MESSAGE = "zaino backend not configured (live scan is a documented seam)";
