import assert from 'node:assert/strict';
import test from 'node:test';
import { prepare, commit } from './workbench.mjs';

test('通过的改动可手动提交，重复操作返回同一提交', async () => {
  const run = await prepare('demo');
  assert.ok(run.result.checks.every(check => check.passed));
  assert.match(run.result.diff, /diff --git a\/csv-header\.mjs/);
  assert.match(run.result.diff, /diff --git a\/select-users\.mjs/);
  assert.match(run.result.diff, /\+.*user\.status === 'active'/);
  assert.equal(run.result.commit, null);
  const hash = commit(run);
  assert.match(hash, /^[a-f0-9]{40}$/);
  assert.equal(commit(run), hash);
});

test('回归任务无法提交', async () => {
  const run = await prepare('regression');
  assert.deepEqual(run.result.checks.map(check => check.passed), [true, false]);
  assert.throws(() => commit(run), /无法提交/);
});

test('MCP 客户端可发现并调用只读工具', async () => {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const transport = new StdioClientTransport({ command: process.execPath, args: ['mcp/server.mjs'] });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 2);
    assert.ok(tools.every(tool => tool.annotations.readOnlyHint));
    const result = await client.callTool({ name: 'preview_export', arguments: {} });
    assert.equal(result.content[0].text, 'name,status\n林小晴,active\n吴天,active\n');
  } finally {
    await client.close();
  }
});
