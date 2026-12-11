import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import {
  localhostAllowedOrigins,
  originValidationResponse,
  WebStandardStreamableHTTPServerTransport,
} from '@modelcontextprotocol/server';
import { createAuditServer, log } from './server.ts';

const MAX_BODY = 1024 * 1024;

async function toWebRequest(req: IncomingMessage, base: string): Promise<Request> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new Error('Body too large');
    chunks.push(chunk as Buffer);
  }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  return new Request(new URL(req.url ?? '/', base), {
    method: req.method ?? 'GET',
    headers,
    ...(hasBody ? { body: Buffer.concat(chunks) } : {}),
  });
}

async function sendWebResponse(res: ServerResponse, response: Response): Promise<void> {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) for await (const chunk of response.body) res.write(chunk);
  res.end();
}

/**
 * Streamable HTTP transport, stateless (one server per request).
 * Security: listens on 127.0.0.1 only and rejects foreign Origin headers with
 * HTTP 403 to block DNS-rebinding attacks from malicious web pages.
 */
export function startHttpServer(root: string, port = 3333, host = '127.0.0.1'): Promise<Server> {
  const base = `http://${host}:${port}`;
  const allowed = localhostAllowedOrigins();
  const httpServer = createServer(async (req, res) => {
    try {
      const request = await toWebRequest(req, base);
      if (new URL(request.url).pathname !== '/mcp') {
        res.writeHead(404).end();
        return;
      }
      const rejected = originValidationResponse(request, allowed);
      if (rejected) {
        log(`403 origin rejected: ${request.headers.get('origin')}`);
        await sendWebResponse(res, rejected);
        return;
      }
      const server = createAuditServer(root);
      const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      await server.connect(transport);
      await sendWebResponse(res, await transport.handleRequest(request));
      await server.close();
    } catch (err) {
      log('http error', err);
      if (!res.headersSent) res.writeHead(400).end();
    }
  });
  return new Promise((resolve) => httpServer.listen(port, host, () => resolve(httpServer)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.env.MCP_AUDIT_ROOT ?? process.cwd();
  const port = Number(process.env.MCP_AUDIT_PORT ?? 3333);
  await startHttpServer(root, port);
  log(`Streamable HTTP on http://127.0.0.1:${port}/mcp root=${root}`);
}
