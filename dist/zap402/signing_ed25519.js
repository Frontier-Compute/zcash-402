import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, } from "node:crypto";
import { stableStringify } from "./canonical.js";
// PKCS8 DER prefix for an Ed25519 private key; the 32-byte seed is appended.
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
/** Derive a deterministic keypair from a 32-byte seed (fixtures, tests). */
export function ed25519FromSeed(seed) {
    if (seed.length !== 32)
        throw new Error("ed25519 seed must be exactly 32 bytes");
    const pkcs8 = Buffer.concat([PKCS8_ED25519_PREFIX, seed]);
    const privateKey = createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" });
    const publicKey = createPublicKey(privateKey);
    return { privateKey, publicKey };
}
export function exportPublicKey(publicKey) {
    return publicKey.export({ type: "spki", format: "der" }).toString("base64url");
}
export function importPublicKey(b64u) {
    return createPublicKey({ key: Buffer.from(b64u, "base64url"), format: "der", type: "spki" });
}
export function keyId(publicKey) {
    const der = publicKey.export({ type: "spki", format: "der" });
    return createHash("sha256").update(der).digest("hex").slice(0, 16);
}
/** Make a signer from a seed (deterministic) or from fresh randomness. */
export function makeSigner(source) {
    let privateKey;
    let publicKey;
    if (source?.seed) {
        ({ privateKey, publicKey } = ed25519FromSeed(source.seed));
    }
    else {
        const kp = generateKeyPairSync("ed25519");
        privateKey = kp.privateKey;
        publicKey = kp.publicKey;
    }
    return { privateKey, publicKey, publicKeyB64u: exportPublicKey(publicKey), keyId: keyId(publicKey) };
}
/** Sign the canonical serialization of a JSON value; returns base64url. */
export function signJsonEd25519(value, privateKey) {
    return sign(null, Buffer.from(stableStringify(value), "utf8"), privateKey).toString("base64url");
}
/** Verify a base64url signature over a JSON value with a public key or its base64url SPKI DER. */
export function verifyJsonEd25519(value, publicKey, signature) {
    let key;
    try {
        key = typeof publicKey === "string" ? importPublicKey(publicKey) : publicKey;
    }
    catch {
        return false;
    }
    try {
        const sig = Buffer.from(signature, "base64url");
        if (sig.length !== 64 || sig.toString("base64url") !== signature)
            return false;
        return verify(null, Buffer.from(stableStringify(value), "utf8"), key, sig);
    }
    catch {
        return false;
    }
}
