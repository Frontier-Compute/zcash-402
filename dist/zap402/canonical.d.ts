export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | {
    [key: string]: JsonValue;
};
export declare function stableStringify(value: unknown): string;
export declare function sha256Hex(value: string): string;
export declare function hashJson(value: unknown): string;
export declare function base64urlEncode(value: string): string;
export declare function base64urlDecode(value: string): string;
/** Keyed hash: HMAC-SHA256 with a hex key, hex digest. Used for per-challenge keyed public fields. */
export declare function hmacHex(keyHex: string, msg: string): string;
/** Fresh 32-byte CSPRNG secret as 64 lowercase hex. Used for k_ch and evidence_salt. */
export declare function randomKeyHex(): string;
/** Length-checked constant-time comparison of two hex strings. */
export declare function constantTimeEqualHex(a: string, b: string): boolean;
