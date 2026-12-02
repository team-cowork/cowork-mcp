import { createServer as createHttpServer, type ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { bearerToken, validateAccessToken } from "./auth.js";
import { CoworkClient } from "./client.js";
import { createServer } from "./server.js";

const mcpPath = "/mcp";
const metadataPath = `/.well-known/oauth-protected-resource${mcpPath}`;

function json(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));
}

export function createHttpMcpServer(gateway: URL, issuer: string, resource: URL, fetchRequest = fetch) {
  const metadataUrl = new URL(metadataPath, resource);
  const metadata = {
    resource: resource.href,
    authorization_servers: [issuer],
    scopes_supported: ["workspace:read", "chat:read", "chat:write"],
    bearer_methods_supported: ["header"],
  };

  return createHttpServer(async (request, response) => {
    if (request.url === "/health" && request.method === "GET") {
      response.writeHead(200).end();
      return;
    }
    if (request.url === metadataPath && request.method === "GET") {
      json(response, 200, metadata);
      return;
    }
    if (request.url !== mcpPath) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader("Cache-Control", "no-store");
    if (request.headers.origin !== undefined && request.headers.origin !== resource.origin) {
      json(response, 403, { error: "Origin not allowed." });
      return;
    }

    const authorization = request.headers.authorization;
    const token = bearerToken(authorization);
    const validation = token && await validateAccessToken(token, gateway, issuer, resource.href, fetchRequest);
    if (response.destroyed) return;
    if (validation === "unavailable") {
      json(response, 503, { error: "Cowork authentication is temporarily unavailable." });
      return;
    }
    if (!token || validation !== "valid") {
      const challenge = `Bearer resource_metadata="${metadataUrl.href}"`;
      response.setHeader("WWW-Authenticate", authorization === undefined ? challenge : `${challenge}, error="invalid_token"`);
      response.writeHead(401).end();
      return;
    }
    if (request.method !== "POST") {
      response.writeHead(405, { Allow: "POST" }).end();
      return;
    }

    const server = createServer(new CoworkClient(gateway, { accessToken: token }, fetchRequest));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    try {
      await server.connect(transport);
      response.once("close", () => { void server.close(); });
      await transport.handleRequest(request, response);
    } catch {
      await server.close();
      if (response.headersSent) response.destroy();
      else json(response, 500, { error: "Could not process the MCP request." });
    }
  });
}
