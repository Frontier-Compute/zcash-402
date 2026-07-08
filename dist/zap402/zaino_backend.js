const SEAM_MESSAGE = "zaino backend not configured (live scan is a documented seam)";
/**
 * Live-node scan backend (the seam a funded, synced Zcash node fills). It runs
 * ONE coalesced scan per new block under the merchant IVK against the outstanding
 * watch set, caps per-receiver per-block trial-decrypts, and stops on the first
 * qualifying note. The IVK never leaves this backend (AR3-S7). It refuses to run
 * unless ZAP402_LIVE=1 and an endpoint + key handle are present, so nothing on
 * this machine ever claims live shielded settlement it cannot perform.
 */
export class ZainoScanBackend {
    config;
    kind = "zaino";
    constructor(config = {}) {
        this.config = config;
        if (process.env.ZAP402_LIVE !== "1")
            throw new Error(SEAM_MESSAGE);
        if (!config.endpoint || !config.ivk_handle)
            throw new Error(SEAM_MESSAGE);
    }
    async registerWatch(_w) {
        throw new Error(SEAM_MESSAGE);
    }
    async lookup(_challenge_hash) {
        throw new Error(SEAM_MESSAGE);
    }
    async dropExpired(_now) {
        throw new Error(SEAM_MESSAGE);
    }
}
export const ZAINO_SEAM_MESSAGE = SEAM_MESSAGE;
