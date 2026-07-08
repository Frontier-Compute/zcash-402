// ZAP-402 P1 types. Every field is tagged PUBLIC (may appear in the shared
// receipt) or PRIVATE (evidence/disclosure only). No PUBLIC field carries a
// payer address, txid, memo plaintext, exact amount, or viewing-key material.

export type Zap402AmountPolicy = "exact" | "min"; // "tier" deferred
export type Zap402SettlementState = "seen" | "confirmed";
export type ScanBackendKind = "fixture" | "zaino";

/** Payer-visible challenge; carried inside a signed wrapper, never published as a receipt. */
export interface Zap402Challenge {
  type: "zap1.x402.challenge";
  version: "1";
  scheme: "zap1-zec-orchard";
  network: "zcash-mainnet";
  origin: string; // payer-visible cleartext
  method: string; // upper-case
  resource: string; // full URL, payer-visible
  resource_hash: string; // hmacHex(k_ch, "zap402.resource.v1|"+METHOD+" "+origin+resource)
  asset: "ZEC";
  rail: "zcash_orchard";
  amount_zat: number; // integer in [DUST_FLOOR, MAX_MONEY]
  amount_policy: Zap402AmountPolicy;
  recipient_id: string; // per-challenge diversified Orchard receiver
  nonce: string; // 16-byte CSPRNG hex (not a KDF input)
  expires_at: string; // exact ISO-8601 submission deadline
  epoch_id: string; // merchant signing-key epoch
}

/** Transport wrapper so any instance can verify a returned challenge without shared state. */
export interface Zap402SignedChallenge {
  challenge: Zap402Challenge;
  merchant_key_id: string;
  challenge_sig: string; // ed25519 over { tag:"zap402.chal.v1", challenge_hash, merchant_key_id }
}

/** PUBLIC receipt body — the only thing ever shared or published. */
export interface Zap402Receipt {
  type: "zap1.x402.payment_receipt";
  version: "1";
  challenge_hash: string;
  resource_hash: string; // keyed k_ch
  origin_hash: string; // keyed k_ch
  asset: "ZEC";
  rail: "zcash_orchard";
  amount_policy: Zap402AmountPolicy; // category only, never the amount
  settlement_state: Zap402SettlementState;
  payment_ref_hash: string; // keyed k_ch over the note commitment
  recipient_view_key_id: string; // keyed k_ch, per-challenge
  evidence_hash: string; // hashJson(evidence), includes evidence_salt
  expires_bucket: string; // ceiling of expires_at (hour default)
  revocable_until_depth: number; // depth below which "confirmed" is revocable
  nonce: string;
  epoch_id: string;
  facilitator_key_id: string; // ed25519 keyId; directory index
  merchant_key_id: string; // ed25519 keyId; directory index
  facilitator_sig: string; // ed25519 over facilitatorPayload
  merchant_sig: string; // ed25519 over merchantPayload (carries receipt_digest)
}

/** PRIVATE scan evidence — never published; committed to only via receipt.evidence_hash. */
export interface Zap402OrchardEvidence {
  type: "zap1.x402.orchard_evidence";
  version: "1";
  backend: ScanBackendKind;
  challenge_hash: string;
  note_value_zat: number; // safe integer >= 0
  recipient_receiver: string; // recomputed from (d, ivk); must == challenge.recipient_id
  diversifier_hex: string; // 11-byte d, 22 hex
  memo_raw_hex: string; // full 512-byte memo, 1024 hex
  memo_bind_hex: string; // extracted 64-hex bind
  txid: string;
  action_index: number;
  note_commitment_hex: string; // cmx: global dedup key + payment_ref_hash input
  block_height: number | null; // null => mempool
  block_hash: string | null;
  confirmations: number;
  first_seen_at: string; // mempool/broadcast time; the freshness clock
  settlement_state: Zap402SettlementState;
  ivk_id: string; // opaque fingerprint, never key bytes
  observed_at: string; // exact scan time
  evidence_salt: string; // 32-byte CSPRNG hex
}

/** PRIVATE selective-disclosure packet. Reverses exactly one receipt. */
export interface Zap402DisclosurePacket {
  type: "zap1.x402.disclosure";
  version: "1";
  receipt: Zap402Receipt;
  challenge: Zap402Challenge;
  evidence: Zap402OrchardEvidence;
  k_ch: string; // the stored per-challenge random secret (this receipt only)
  disclosed_at: string;
  disclosure_sig: string; // merchant ed25519 over the packet minus this field
}

/** X-PAYMENT wire envelope. The optional challenge echo is PRIVATE (never logged/published). */
export interface Zap402PaymentEnvelope {
  x402Version: 1;
  scheme: "zap1-zec-orchard";
  network: "zcash-mainnet";
  payload: {
    challenge_hash: string;
    // The payer references a paid challenge; the receipt is minted server-side
    // after the scan and returned in X-PAYMENT-RESPONSE, not carried here.
    receipt?: Zap402Receipt; // PUBLIC hash-only
    challenge?: Zap402Challenge; // PRIVATE echo for stateless verify
  };
}

/** X-PAYMENT-RESPONSE body. transaction/payer intentionally empty (shielded). */
export interface Zap402SettlementResponse {
  x402Version: 1;
  success: boolean;
  settlement_state: Zap402SettlementState;
  payment_ref_hash: string;
  transaction: ""; // never an anchor; shielded settlement exposes no txid
  payer: ""; // never a payer address
}

/** Key directory record. The published pubkey is authoritative; keyId is an index only. */
export interface Zap402KeyRecord {
  spki_b64u: string; // published ed25519 SPKI DER, base64url
  not_before: string;
  not_after: string; // receipts must satisfy expires_bucket <= not_after
  revoked?: boolean;
}

export type Zap402KeyDirectory = { [keyId: string]: Zap402KeyRecord };

export interface Zap402VerificationResult {
  ok: boolean;
  level: "receipt_integrity" | "merchant_verified_payment" | "auditor_disclosed_payment";
  errors: string[];
  receipt: Zap402Receipt;
}

/** A merchant's outstanding watch for an expected payment. */
export interface WatchEntry {
  challenge_hash: string;
  expected_receiver: string;
  ivk_id: string;
  amount_zat: number;
  amount_policy: Zap402AmountPolicy;
  min_conf: number;
  not_after: string;
}

/** Scan cost is O(chain activity), not O(request rate): lookup is a local index read. */
export interface OrchardScanBackend {
  readonly kind: ScanBackendKind;
  registerWatch(w: WatchEntry): Promise<void>;
  lookup(challenge_hash: string): Promise<Zap402OrchardEvidence | null>;
  dropExpired(now: string): Promise<void>;
}

/**
 * Replay/double-settle guard. Reserve is atomic insert-if-absent (returns false
 * if already present) so two concurrent settlements of one note/nonce cannot both
 * pass. cmx dedup is GLOBAL across all challenges. Release rolls back a
 * reservation when settlement does not complete, so honest retries still work.
 */
export interface DedupStore {
  reserveNonce(nonce: string, ttlMs: number): Promise<boolean>;
  releaseNonce(nonce: string): Promise<void>;
  reserveCmx(cmx: string, ttlMs: number): Promise<boolean>;
  releaseCmx(cmx: string): Promise<void>;
}
