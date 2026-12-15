import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { base, request, verify } from './fixtures/tasks.mjs';

const configText = config => JSON.stringify(config, null, 2) + '\n';

function git(dir, ...args) {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-C', dir, ...args], {
    encoding: 'utf8', timeout: 5000, env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
  }).trimEnd();
}

async function suggest(requirement) {
  const { Codex } = await import('@openai/codex-sdk');
  const cwd = await mkdtemp(join(tmpdir(), 'agent-model-'));
  const codex = new Codex({
    codexPathOverride: process.env.CODEX_BIN,
    config: { features: { memories: false, chronicle: false, shell_tool: false } },
  });
  const thread = codex.startThread({ workingDirectory: cwd, skipGitRepoCheck: true,
    sandboxMode: 'read-only', networkAccessEnabled: false, webSearchMode: 'disabled', approvalPolicy: 'never' });
  const { finalResponse } = await thread.run(
    `为模拟 CRM 提议最小配置修改，使用中文写计划。需求：${JSON.stringify(requirement)}\n当前配置：${configText(base)}\nincludeHeader 控制列名，activeOnly 控制仅导出启用用户。不要调用工具。`,
    { signal: AbortSignal.timeout(90_000), outputSchema: {
      type: 'object', additionalProperties: false, required: ['plan', 'includeHeader', 'activeOnly'],
      properties: { plan: { type: 'string' }, includeHeader: { type: 'boolean' }, activeOnly: { type: 'boolean' } },
    } },
  );
  return JSON.parse(finalResponse);
}

export async function prepare(mode, requirement = request) {
  const dir = await mkdtemp(join(tmpdir(), 'agent-workbench-'));
  const file = join(dir, 'export.json');
  await writeFile(file, configText(base));
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.name', 'Agent Workbench');
  git(dir, 'config', 'user.email', 'workbench@example.invalid');
  git(dir, 'add', '--', 'export.json');
  git(dir, 'commit', '-qm', 'chore: seed CSV export fixture');
  const proposal = mode === 'codex' ? await suggest(requirement) : {
    plan: '启用 CSV 列名，按需求筛选用户，验证输出内容。',
    includeHeader: true, activeOnly: mode !== 'regression',
  };
  const { plan, includeHeader, activeOnly } = proposal;
  if (typeof plan !== 'string' || typeof includeHeader !== 'boolean' || typeof activeOnly !== 'boolean') {
    throw new Error('返回的配置格式无效');
  }
  await writeFile(file, configText({ includeHeader, activeOnly }));
  const checks = verify(JSON.parse(await readFile(file, 'utf8')));
  return { dir, result: { plan, checks, diff: git(dir, 'diff', '--', 'export.json'), commit: null } };
}

export function commit({ dir, result }) {
  if (result.commit) return result.commit;
  if (!result.diff || result.checks.some(check => !check.passed) ||
      result.diff !== git(dir, 'diff', '--', 'export.json')) {
    throw new Error('当前改动无法提交');
  }
  git(dir, 'add', '--', 'export.json');
  git(dir, 'commit', '-qm', 'feat: export active users with CSV headers');
  return result.commit = git(dir, 'rev-parse', 'HEAD');
}
