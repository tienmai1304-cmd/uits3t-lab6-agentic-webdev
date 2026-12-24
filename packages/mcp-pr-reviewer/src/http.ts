import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { BodyTooLargeError, sendWebResponse, toWebRequest } from '@lab6/mcp-audit-server/node-http';
import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  originValidationResponse,
  SUPPORTED_PROTOCOL_VERSIONS,
} from '@modelcontextprotocol/server';
import { log } from './log.ts';
import { createReviewServer } from './server.ts';

const jsonError = (status: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message } }, { status, headers });

const isInitialize = (body: unknown) => typeof body === 'object' && body !== null && (body as { method?: unknown }).method === 'initialize';

/**
 * Stateless Streamable HTTP: `POST /mcp` and nothing else.
 *  - 403 for a foreign Origin or Host header (DNS rebinding), before the body is looked at
 *  - 405 for GET and DELETE: there are no sessions to resume or to end
 *  - 400 without a supported MCP-Protocol-Version. Only `initialize` may leave it out,
 *    because that request is what negotiates the version
 *  - unknown JSON-RPC methods get -32601 from the SDK
 */
export function createReviewHandler(inputDir: string): (request: Request) => Promise<Response> {
  const mcp = createMcpHandler(() => createReviewServer(inputDir), { onerror: (err) => log(err.message) });
  const origins = localhostAllowedOrigins();
  const hosts = localhostAllowedHostnames();
  return async (request) => {
    if (new URL(request.url).pathname !== '/mcp') return jsonError(404, 'Not found');
    const rejected = originValidationResponse(request, origins) ?? hostHeaderValidationResponse(request, hosts);
    if (rejected) return rejected;
    if (request.method !== 'POST') return jsonError(405, 'Only POST is supported', { Allow: 'POST' });

    const body: unknown = await request.json().catch(() => undefined);
    if (body === undefined) return jsonError(400, 'The body is not JSON');
    const version = request.headers.get('mcp-protocol-version');
    if (version === null ? !isInitialize(body) : !SUPPORTED_PROTOCOL_VERSIONS.includes(version)) {
      return jsonError(400, `MCP-Protocol-Version must be one of ${SUPPORTED_PROTOCOL_VERSIONS.join(', ')}`);
    }
    return mcp.fetch(request, { parsedBody: body });
  };
}

export interface RunningServer {
  url: URL;
  close(): Promise<void>;
}

/** Listens on the loopback interface only. Port 0 picks a free one. */
export async function startReviewServer(inputDir: string, port = 0): Promise<RunningServer> {
  const handle = createReviewHandler(inputDir);
  const server: Server = createServer(async (req, res) => {
    try {
      const { port: bound } = server.address() as AddressInfo;
      await sendWebResponse(res, await handle(await toWebRequest(req, `http://127.0.0.1:${bound}`)));
    } catch (err) {
      log((err as Error).message);
      if (!res.headersSent) res.writeHead(err instanceof BodyTooLargeError ? 413 : 500);
      res.end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    url: new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`),
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
