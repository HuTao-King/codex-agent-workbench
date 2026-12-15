import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { prepare, commit } from './workbench.mjs';

const html = await readFile(new URL('./public/index.html', import.meta.url));
const port = Number(process.env.PORT ?? 4388);
const host = '127.0.0.1';
const origin = `http://${host}:${port}`;
const runs = new Map();
let running = false;

function send(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function readRequirement(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 2048) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  const requirement = Buffer.concat(chunks).toString('utf8').trim();
  return requirement && requirement.length <= 300 ? requirement : null;
}

createServer(async (req, res) => {
  if (req.headers.host !== `${host}:${port}`) return send(res, 403, { error: '仅支持本机访问' });
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  }
  if (req.method !== 'POST' || req.headers.origin !== origin) return send(res, 403, { error: '请求来源无效' });

  const runPath = /^\/run\/(demo|regression|codex)$/.exec(req.url);
  if (runPath) {
    let requirement;
    if (runPath[1] === 'codex') {
      try {
        requirement = await readRequirement(req);
      } catch {
        return send(res, 400, { error: '无法读取需求' });
      }
      if (!requirement) return send(res, 400, { error: '请输入 1 至 300 字的需求' });
    }
    if (running) return send(res, 409, { error: '已有任务在运行' });
    if (runs.size >= 30) return send(res, 429, { error: '演示次数已满，请重启应用' });
    running = true;
    try {
      const run = await prepare(runPath[1], requirement);
      const id = randomUUID();
      runs.set(id, run);
      return send(res, 200, { id, ...run.result });
    } catch {
      return send(res, 502, { error: '运行失败。请检查 Git、Codex 登录或 SDK 安装。' });
    } finally {
      running = false;
    }
  }
  const commitPath = /^\/commit\/([a-f0-9-]+)$/.exec(req.url);
  const run = commitPath && runs.get(commitPath[1]);
  if (!run) return send(res, 404, { error: '任务不存在' });
  try {
    return send(res, 200, { commit: commit(run) });
  } catch {
    return send(res, 409, { error: '提交失败。请确认检查均已通过，且差异未变化。' });
  }
}).listen(port, host, () => console.log(origin));
