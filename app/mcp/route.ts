import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createTwiggyServer } from "@/mcp/server";
import { bearer, verifyToken } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Stateless Streamable HTTP: each request gets a fresh server + transport, so it
// works on serverless (Netlify Functions). The bearer token decides the user.
async function handle(req: Request): Promise<Response> {
  const token = bearer(req);
  const userId = await verifyToken(token);
  if (!userId) {
    return Response.json(
      { jsonrpc: "2.0", error: { code: -32001, message: "Unauthorized: send 'Authorization: Bearer <token>'. Get one from POST /api/eval/token or /api/auth/login." }, id: null },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="twiggy"' } },
    );
  }
  const server = createTwiggyServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req, {
    authInfo: { token: token!, clientId: userId, scopes: ["order"], extra: { userId } },
  });
}

export { handle as GET, handle as POST, handle as DELETE };
