# 实测记录

- 自动测试验证正常改动能提交、回归改动会被拦住、MCP 客户端能发现和调用工具。
- 在真实 Codex 模式下，Codex 将 `includeHeader` 和 `activeOnly` 设为 `true`，两项验收都通过。
- 在 Chrome 上手动运行本地示例，页面显示 Git 差异和两项通过的检查。点击确认后，页面显示本地提交号。
