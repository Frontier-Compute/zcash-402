import { z } from "zod";
const CheckBalanceInput = z.object({
    address: z.string().optional().describe("Shielded address to check. Uses the default custody address if omitted."),
});
export function registerCheckBalanceTool(server) {
    server.tool("check_balance", "Check available shielded ZEC balance for x402 payments.", CheckBalanceInput.shape, async ({ address }) => {
        try {
            const rpcUrl = process.env.ZEBRA_RPC_URL ?? "http://127.0.0.1:8232";
            const targetAddress = address ?? process.env.ZEC_PAYMENT_ADDRESS ?? "";
            const res = await fetch(rpcUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    id: 1,
                    method: "z_getbalance",
                    params: [targetAddress],
                }),
            });
            const data = await res.json();
            if (data.error) {
                return {
                    content: [{ type: "text", text: `rpc error: ${data.error.message}` }],
                    isError: true,
                };
            }
            const balanceZat = Math.round((data.result ?? 0) * 1e8);
            return {
                content: [{
                        type: "text",
                        text: JSON.stringify({
                            address: targetAddress,
                            balance_zat: balanceZat,
                            balance_zec: (balanceZat / 1e8).toFixed(8),
                        }, null, 2),
                    }],
            };
        }
        catch (err) {
            return {
                content: [{ type: "text", text: `balance check failed: ${err}` }],
                isError: true,
            };
        }
    });
}
