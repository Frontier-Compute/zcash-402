import { base64urlDecode, base64urlEncode } from "./canonical.js";
export function encodePaymentEnvelope(envelope) {
    return base64urlEncode(JSON.stringify(envelope));
}
export function decodePaymentEnvelope(headerValue) {
    try {
        return JSON.parse(base64urlDecode(headerValue));
    }
    catch {
        return JSON.parse(headerValue);
    }
}
export function encodePaymentResponse(envelope) {
    return encodePaymentEnvelope(envelope);
}
