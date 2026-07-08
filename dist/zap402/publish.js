export class PublishGuardError extends Error {
    constructor(message) {
        super(message);
        this.name = "PublishGuardError";
    }
}
/**
 * Only a terminal `confirmed` receipt may be exposed on a public surface. The
 * interim `seen` state, and the act/time of publishing, are the dominant
 * residual oracle (AR2-A1); publish on a fixed batched cadence so timing carries
 * no better than expires_bucket resolution.
 */
export function assertPublishable(receipt) {
    if (receipt.settlement_state !== "confirmed") {
        throw new PublishGuardError("refusing to publish a non-confirmed (seen) receipt");
    }
}
/** Collects confirmed receipts for fixed-cadence batch release (timing de-correlation). */
export function createBatchPublisher() {
    const queue = [];
    return {
        enqueue(receipt) {
            assertPublishable(receipt);
            queue.push(receipt);
        },
        drain() {
            return queue.splice(0, queue.length);
        },
    };
}
