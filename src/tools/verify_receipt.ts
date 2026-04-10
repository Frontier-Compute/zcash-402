import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const VerifyReceiptInput = z.object({
  leaf_hash: z.string().describe("The ZAP1 attestation leaf hash from a prior payment receipt."),
});

export function registerVerifyReceiptTool(server: McpServer): void {
  server.tool(
    "verify_receipt",
    "Verify a ZAP1 attestation receipt from a prior x402 payment. Returns the Merkle proof and anchor status.",
    VerifyReceiptInput.shape,
    async ({ leaf_hash }) => {
      try {
        const apiUrl = process.env.ZAP1_API_URL ?? "https://api.frontiercompute.cash";
        const res = await fetch(`${apiUrl}/verify/${leaf_hash}/proof.json`);

        if (!res.ok) {
          return {
            content: [{ type: "text" as const, text: `verification failed: ${res.status} ${res.statusText}` }],
            isError: true,
          };
        }

        const proof = await res.json();

        return {
          content: [{
            type: "text" as const,
            text: JSON.stringify({
              verified: true,
              leaf_hash,
              proof,
            }, null, 2),
          }],
        };
      } catch (err: unknown) {
        return {
          content: [{ type: "text" as const, text: `receipt verification failed: ${err}` }],
          isError: true,
        };
      }
    },
  );
}
