import { execFileSync } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from './fixtures/tasks.mjs';
import { sourceFiles, writeSource, readSource, checkSource } from './source-task.mjs';

function git(dir, ...args) {
  return execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-C', dir, ...args], {
    encoding: 'utf8', timeout: 5000, env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
  }).trimEnd();
}

async function suggest(requirement, source, failedChecks = []) {
  const { Codex } = await import('@openai/codex-sdk');
  const cwd = await mkdtemp(join(tmpdir(), 'agent-model-'));
  const codex = new Codex({
    codexPathOverride: process.env.CODEX_BIN,
    config: { features: { memories: false, chronicle: false, shell_tool: false } },
  });
  const thread = codex.startThread({ workingDirectory: cwd, skipGitRepoCheck: true,
    sandboxMode: 'read-only', networkAccessEnabled: false, webSearchMode: 'disabled', approvalPolicy: 'never' });
  const { finalResponse } = await thread.run(
    [
      '为模拟 CRM 的两个源文件提出最小修改。使用中文写计划。仅使用下面的数据，不调用工具。',
      "predicate 是 users.filter 的表达式，只接受 true、false、user.status === 'active'、user.status !== 'inactive' 等同类比较。",
      "header 是 CSV 列数组，只接受 [] 或包含 name、status 的单引号数组，逗号后一个空格。",
      JSON.stringify({ requirement, source, failedChecks }),
    ].join('\n'),
    { signal: AbortSignal.timeout(45_000), outputSchema: {
      type: 'object', additionalProperties: false, required: ['plan', 'predicate', 'header'],
      properties: { plan: { type: 'string' }, predicate: { type: 'string' }, header: { type: 'string' } },
    } },
  );
  return JSON.parse(finalResponse);
}

export async function prepare(mode, requirement = request) {
  const dir = await mkdtemp(join(tmpdir(), 'agent-workbench-'));
  await writeSource(dir, { predicate: 'true', header: '[]' });
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.name', 'Agent Workbench');
  git(dir, 'config', 'user.email', 'workbench@example.invalid');
  git(dir, 'add', '--', ...sourceFiles);
  git(dir, 'commit', '-qm', 'chore: seed CSV export source');

  const source = await readSource(dir);
  let proposal = mode === 'codex' ? await suggest(requirement, source) : {
    plan: '修改 CSV 表头和用户筛选函数，再运行导出测试。',
    header: "['name', 'status']",
    predicate: mode === 'regression' ? "user.status !== 'inactive'" : "user.status === 'active'",
  };
  await writeSource(dir, proposal);
  let checks = checkSource(dir);
  if (mode === 'codex' && checks.some(check => !check.passed)) {
    const failedChecks = checks.filter(check => !check.passed).map(check => check.name);
    proposal = await suggest(requirement, await readSource(dir), failedChecks);
    await writeSource(dir, proposal);
    checks = checkSource(dir);
    proposal.plan = `首次验收未通过，已根据失败项重试一次。\n${proposal.plan}`;
  }
  return { dir, result: { plan: proposal.plan, checks, diff: git(dir, 'diff', 'HEAD', '--', ...sourceFiles), commit: null } };
}

export function commit({ dir, result }) {
  if (result.commit) return result.commit;
  if (!result.diff || result.checks.some(check => !check.passed) ||
      result.diff !== git(dir, 'diff', 'HEAD', '--', ...sourceFiles)) {
    throw new Error('当前改动无法提交');
  }
  git(dir, 'add', '--', ...sourceFiles);
  git(dir, 'commit', '-qm', 'feat: export active users with CSV headers', '--', ...sourceFiles);
  return result.commit = git(dir, 'rev-parse', 'HEAD');
}
