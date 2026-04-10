#!/usr/bin/env node

import process from "node:process";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { registerPayResourceTool } from "./tools/pay_resource.js";
import { registerCheckBalanceTool } from "./tools/check_balance.js";
import { registerVerifyReceiptTool } from "./tools/verify_receipt.js";
import { registerListPaymentsTool } from "./tools/list_payments.js";

const server = new McpServer({
  name: "zcash-402",
  version: "0.1.0",
});

registerPayResourceTool(server);
registerCheckBalanceTool(server);
registerVerifyReceiptTool(server);
registerListPaymentsTool(server);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("zcash-402 server running on stdio (4 tools)\n");
}

main().catch((err: unknown) => {
  process.stderr.write(`fatal: ${err}\n`);
  process.exit(1);
});
