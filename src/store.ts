/**
 * In-memory deduplication store for x402 payments and verifications.
 *
 * Adapted from CipherPay's SQLite dedup pattern. This is the in-memory
 * version; upgrade to better-sqlite3 for persistence across restarts.
 */

export interface PaymentRecord {
  txid: string;
  url: string;
  amount_zat: number;
  leaf_hash: string;
  access_token: string;
  timestamp: string;
  protocol: string;
}

export interface VerificationRecord {
  leaf_hash: string;
  verified: boolean;
  proof: unknown;
  timestamp: string;
}

/** TTL for dedup entries (default: 1 hour). */
const DEDUP_TTL_MS = 60 * 60 * 1000;

class PaymentStore {
  private payments = new Map<string, PaymentRecord>();
  private verifications = new Map<string, VerificationRecord>();

  /** Store a completed payment, keyed by txid. */
  recordPayment(record: PaymentRecord): void {
    this.payments.set(record.txid, record);
  }

  /**
   * Look up a prior payment by resource URL (within TTL).
   * Returns a SAFE subset: txid, amount, leaf_hash, protocol.
   * Does NOT return access_token to prevent cross-caller token leakage.
   */
  findByUrl(url: string): Omit<PaymentRecord, "access_token"> | undefined {
    const cutoff = Date.now() - DEDUP_TTL_MS;
    for (const record of this.payments.values()) {
      if (
        record.url === url &&
        new Date(record.timestamp).getTime() > cutoff
      ) {
        const { access_token: _, ...safe } = record;
        return safe;
      }
    }
    return undefined;
  }

  /** Look up a prior payment by txid. */
  findByTxid(txid: string): PaymentRecord | undefined {
    return this.payments.get(txid);
  }

  /** Store a verification result, keyed by leaf hash. */
  recordVerification(record: VerificationRecord): void {
    this.verifications.set(record.leaf_hash, record);
  }

  /** Look up a prior verification by leaf hash. */
  findVerification(leafHash: string): VerificationRecord | undefined {
    return this.verifications.get(leafHash);
  }
}

/** Singleton store instance. */
export const store = new PaymentStore();
