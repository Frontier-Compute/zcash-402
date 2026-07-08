import { z } from "zod";
const ListPaymentsInput = z.object({
    limit: z.number().optional().default(10).describe("Maximum number of recent payments to return."),
    protocol: z.string().optional().describe("Filter by protocol type (e.g. 'x402', 'mpp'). Returns all if omitted."),
});
export function registerListPaymentsTool(server) {
    server.tool("list_payments", "List recent x402 payments with their ZAP1 attestation status. Supports protocol filtering.", ListPaymentsInput.shape, async ({ limit, protocol }) => {
        try {
            const apiUrl = process.env.ZAP1_API_URL ?? "https://api.frontiercompute.cash";
            let queryUrl = `${apiUrl}/events?type=HOSTING_PAYMENT&limit=${limit}`;
            if (protocol) {
                queryUrl += `&protocol=${encodeURIComponent(protocol)}`;
            }
            const res = await fetch(queryUrl);
            if (!res.ok) {
                return {
                    content: [{ type: "text", text: `list failed: ${res.status}` }],
                    isError: true,
                };
            }
            const events = await res.json();
            return {
                content: [{
                        type: "text",
                        text: JSON.stringify({
                            payments: events,
                            count: Array.isArray(events) ? events.length : 0,
                            protocol_filter: protocol ?? "all",
                        }, null, 2),
                    }],
            };
        }
        catch (err) {
            return {
                content: [{ type: "text", text: `list payments failed: ${err}` }],
                isError: true,
            };
        }
    });
}
