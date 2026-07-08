import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
  type KeyObject,
} from "node:crypto";

import { stableStringify } from "./canonical.js";

// PKCS8 DER prefix for an Ed25519 private key; the 32-byte seed is appended.
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

export interface Ed25519Signer {
  privateKey: KeyObject;
  publicKey: KeyObject;
  /** base64url SPKI DER; safe to publish in a receipt or key directory. */
  publicKeyB64u: string;
  /** sha256(spki der) truncated to 16 hex chars; stable public key id. */
  keyId: string;
}

/** Derive a deterministic keypair from a 32-byte seed (fixtures, tests). */
export function ed25519FromSeed(seed: Buffer): { privateKey: KeyObject; publicKey: KeyObject } {
  if (seed.length !== 32) throw new Error("ed25519 seed must be exactly 32 bytes");
  const pkcs8 = Buffer.concat([PKCS8_ED25519_PREFIX, seed]);
  const privateKey = createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" });
  const publicKey = createPublicKey(privateKey);
  return { privateKey, publicKey };
}

export function exportPublicKey(publicKey: KeyObject): string {
  return publicKey.export({ type: "spki", format: "der" }).toString("base64url");
}

export function importPublicKey(b64u: string): KeyObject {
  return createPublicKey({ key: Buffer.from(b64u, "base64url"), format: "der", type: "spki" });
}

export function keyId(publicKey: KeyObject): string {
  const der = publicKey.export({ type: "spki", format: "der" });
  return createHash("sha256").update(der).digest("hex").slice(0, 16);
}

/** Make a signer from a seed (deterministic) or from fresh randomness. */
export function makeSigner(source?: { seed?: Buffer }): Ed25519Signer {
  let privateKey: KeyObject;
  let publicKey: KeyObject;
  if (source?.seed) {
    ({ privateKey, publicKey } = ed25519FromSeed(source.seed));
  } else {
    const kp = generateKeyPairSync("ed25519");
    privateKey = kp.privateKey;
    publicKey = kp.publicKey;
  }
  return { privateKey, publicKey, publicKeyB64u: exportPublicKey(publicKey), keyId: keyId(publicKey) };
}

/** Sign the canonical serialization of a JSON value; returns base64url. */
export function signJsonEd25519(value: unknown, privateKey: KeyObject): string {
  return sign(null, Buffer.from(stableStringify(value), "utf8"), privateKey).toString("base64url");
}

/** Verify a base64url signature over a JSON value with a public key or its base64url SPKI DER. */
export function verifyJsonEd25519(value: unknown, publicKey: KeyObject | string, signature: string): boolean {
  let key: KeyObject;
  try {
    key = typeof publicKey === "string" ? importPublicKey(publicKey) : publicKey;
  } catch {
    return false;
  }
  try {
    const sig = Buffer.from(signature, "base64url");
    if (sig.length !== 64 || sig.toString("base64url") !== signature) return false;
    return verify(null, Buffer.from(stableStringify(value), "utf8"), key, sig);
  } catch {
    return false;
  }
}
