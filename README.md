# Codex Agent 工作台

输入「只导出启用的账号，CSV 首行写 name,status」，查看 Codex 提出的代码改动，再决定是否提交。示例在独立的临时 Git 仓库中运行。

**[源码版实测记录](verification.md#源代码修改版)** ｜ [早期配置版录屏](demo.webm) ｜ [运行演示](#运行演示)

## 谁来决定能否提交？

| 环节 | 负责的工作 |
| --- | --- |
| Codex SDK | 阅读模拟项目，提出表头和筛选条件的修改建议。 |
| 工作台 | 限制可写入的表达式，修改两个模块，独立检查表头与导出结果。 |
| 开发者 | 查看 Git 差异并确认提交。测试失败或差异与验收时不一致，工作台会拦截提交。 |

**试一个容易漏掉的情况**　待启用账号也必须被排除。只判断“状态不是停用”会误导出这类账号。筛选测试覆盖了这个边界。

## 运行演示

需要 Node.js 20+ 和 Git。

```sh
npm ci
npm test
npm start
```

打开 [http://127.0.0.1:4388](http://127.0.0.1:4388)。

1. 运行「本地示例」，查看实施计划、两项验收检查和 Git 差异。
2. 点击「确认并提交」，查看临时仓库里的提交号。
3. 运行「本地示例（测试失败）」，验证系统会拦住未通过验收的改动。
4. 已登录 Codex 时，可切换到「真实 Codex」，用自己的话描述这个 CSV 导出需求。该模式会将输入和模拟项目当前的源代码发给 Codex。请只输入演示数据。页面上的两项验收标准固定。需要指定本机 CLI 时，在启动前设置 `CODEX_BIN`。

## 实现范围

每个任务在独立的临时 Git 仓库中执行。

1. 应用将当前的表头和筛选模块交给只读的 Codex 会话。
2. Codex 返回实施计划，以及两个源文件中需要替换的表达式。
3. 应用验证表达式的语法范围，写入两个源文件并执行导出测试。若真实 Codex 的首次测试失败，应用传回失败项并重试一次。
4. 页面展示 Git 差异。所有测试通过，且差异和测试时一致，才允许人工提交到临时仓库。

当前示例只允许输出表头的数组和用于筛选用户的状态比较。系统不运行模型提供的命令。

## MCP 工具服务器

`mcp/server.mjs` 通过标准输入输出提供两个只读工具。`list_active_users` 返回模拟用户，`preview_export` 返回 CSV 预览。可在 MCP 客户端配置为使用 `node /绝对路径/codex-agent-workbench/mcp/server.mjs` 启动。在仓库根目录运行 `npm test` 会启动真实 MCP 服务器并验证调用。

## Codex Skills

- [代码审查与验证](skills/review-evidence/SKILL.md)
- [版本验收](skills/release-acceptance/SKILL.md)

技能保存在项目内，可按需复制到 Codex 技能目录。

## 相关项目

- [Codex PR Check](https://github.com/HuTao-King/codex-pr-check) 演示基于 Git 差异与测试结果的代码审查。
- [CRM 评价审核工作台](https://github.com/HuTao-King/crm-review-demo) 演示全栈业务和审核冲突处理。
