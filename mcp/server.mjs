import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { users, renderCsv } from '../fixtures/tasks.mjs';

const server = new McpServer({ name: 'crm-demo-tools', version: '1.0.0' });
const content = value => ({ content: [{ type: 'text', text: value }] });
const annotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

server.registerTool('list_active_users', {
  description: 'List active users from the synthetic CRM fixture.',
  annotations,
}, async () => content(JSON.stringify(users.filter(user => user.status === 'active'))));

server.registerTool('preview_export', {
  description: 'Preview the active user export as CSV with column headers.',
  annotations,
}, async () => content(renderCsv({ includeHeader: true, activeOnly: true })));

await server.connect(new StdioServerTransport());
