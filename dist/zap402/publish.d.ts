import type { Zap402Receipt } from "./types.js";
export declare class PublishGuardError extends Error {
    constructor(message: string);
}
/**
 * Only a terminal `confirmed` receipt may be exposed on a public surface. The
 * interim `seen` state, and the act/time of publishing, are the dominant
 * residual oracle (AR2-A1); publish on a fixed batched cadence so timing carries
 * no better than expires_bucket resolution.
 */
export declare function assertPublishable(receipt: Zap402Receipt): void;
export interface BatchPublisher {
    enqueue(receipt: Zap402Receipt): void;
    drain(): Zap402Receipt[];
}
/** Collects confirmed receipts for fixed-cadence batch release (timing de-correlation). */
export declare function createBatchPublisher(): BatchPublisher;
