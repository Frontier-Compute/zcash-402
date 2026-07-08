import type {
  OrchardScanBackend,
  WatchEntry,
  Zap402OrchardEvidence,
} from "./types.js";

const SEAM_MESSAGE = "zaino backend not configured (live scan is a documented seam)";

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
export class ZainoScanBackend implements OrchardScanBackend {
  readonly kind = "zaino" as const;

  constructor(private readonly config: ZainoBackendConfig = {}) {
    if (process.env.ZAP402_LIVE !== "1") throw new Error(SEAM_MESSAGE);
    if (!config.endpoint || !config.ivk_handle) throw new Error(SEAM_MESSAGE);
  }

  async registerWatch(_w: WatchEntry): Promise<void> {
    throw new Error(SEAM_MESSAGE);
  }

  async lookup(_challenge_hash: string): Promise<Zap402OrchardEvidence | null> {
    throw new Error(SEAM_MESSAGE);
  }

  async dropExpired(_now: string): Promise<void> {
    throw new Error(SEAM_MESSAGE);
  }
}

export const ZAINO_SEAM_MESSAGE = SEAM_MESSAGE;
