#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CoworkClient, CoworkError } from "./client.js";
import { createServer } from "./server.js";
import { SessionStore } from "./session.js";
import { login, parseLoginScope } from "./login.js";

async function main() {
  const configuredUrl = process.env.COWORK_API_URL;
  const agentToken = process.env.COWORK_AGENT_TOKEN;
  if (!configuredUrl) {
    throw new CoworkError("Set COWORK_API_URL to the cowork gateway origin.");
  }
  const url = URL.parse(configuredUrl);
  const local = url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!url || !(url.protocol === "https:" || (local && url.protocol === "http:"))
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new CoworkError("COWORK_API_URL must be an HTTPS gateway origin. Loopback HTTP is allowed for local testing.");
  }

  const scope = parseLoginScope(process.argv.slice(2));
  const sessions = new SessionStore(url);
  if (scope) {
    await login(url, sessions, scope);
    if (agentToken?.trim()) console.error("Unset COWORK_AGENT_TOKEN in your MCP host to use this browser session.");
    return;
  }
  const credential = agentToken?.trim() ? agentToken : (rejected?: string) => sessions.access(rejected);
  const server = createServer(new CoworkClient(url, credential));
  await server.connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  console.error(error instanceof CoworkError ? error.message : "Could not start cowork-mcp.");
  process.exitCode = 1;
});
