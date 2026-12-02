import { createHttpMcpServer } from "./http.js";

function configuredUrl(name: string, path: string): URL {
  const value = process.env[name];
  const url = value && URL.parse(value);
  const local = url && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!url || !(url.protocol === "https:" || (local && url.protocol === "http:"))
    || url.username || url.password || url.pathname !== path || url.search || url.hash) {
    throw new Error(`Set ${name} to an HTTPS URL with path "${path}". Loopback HTTP is allowed for local testing or the gateway mesh.`);
  }
  return url;
}

const gateway = configuredUrl("COWORK_API_URL", "/");
const issuer = configuredUrl("PUBLIC_API_BASE_URL", "/");
const resource = configuredUrl("MCP_RESOURCE_URL", "/mcp");
if (resource.origin !== issuer.origin) throw new Error("MCP_RESOURCE_URL must use the public gateway origin.");
const port = Number(process.env.PORT ?? "8080");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Set PORT to a valid TCP port.");
const server = createHttpMcpServer(gateway, issuer.origin, resource).listen(port, "0.0.0.0");
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => { server.close(); });
}
