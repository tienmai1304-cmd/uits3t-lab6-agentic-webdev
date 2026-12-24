import { McpServer } from '@modelcontextprotocol/server';

/** Read-only tools over the files in `inputDir`. A fresh instance serves each request. */
export function createReviewServer(_inputDir: string): McpServer {
  return new McpServer({ name: 'mcp-pr-reviewer', version: '1.0.0' }, { capabilities: { tools: {} } });
}
