#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createAuditServer, log } from './server.ts';

// Workspace root the tools may read; defaults to the current directory.
const root = process.env.MCP_AUDIT_ROOT ?? process.cwd();
const server = createAuditServer(root);
await server.connect(new StdioServerTransport());
log(`ready on stdio, root=${root}`);
