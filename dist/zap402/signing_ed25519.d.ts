import { type KeyObject } from "node:crypto";
export interface Ed25519Signer {
    privateKey: KeyObject;
    publicKey: KeyObject;
    /** base64url SPKI DER; safe to publish in a receipt or key directory. */
    publicKeyB64u: string;
    /** sha256(spki der) truncated to 16 hex chars; stable public key id. */
    keyId: string;
}
/** Derive a deterministic keypair from a 32-byte seed (fixtures, tests). */
export declare function ed25519FromSeed(seed: Buffer): {
    privateKey: KeyObject;
    publicKey: KeyObject;
};
export declare function exportPublicKey(publicKey: KeyObject): string;
export declare function importPublicKey(b64u: string): KeyObject;
export declare function keyId(publicKey: KeyObject): string;
/** Make a signer from a seed (deterministic) or from fresh randomness. */
export declare function makeSigner(source?: {
    seed?: Buffer;
}): Ed25519Signer;
/** Sign the canonical serialization of a JSON value; returns base64url. */
export declare function signJsonEd25519(value: unknown, privateKey: KeyObject): string;
/** Verify a base64url signature over a JSON value with a public key or its base64url SPKI DER. */
export declare function verifyJsonEd25519(value: unknown, publicKey: KeyObject | string, signature: string): boolean;
