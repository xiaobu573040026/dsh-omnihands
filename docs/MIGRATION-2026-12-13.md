# 合并与发布记录 · 2026-12-13

## 做了什么

| 步骤 | 结果 |
|---|---|
| 合并两个插件的代码 | `dsh-ops-ultra` 的 37 个工具 + `dsh-vsab-bridge` 的 VS Code 语义层 → `dsh-omnihands` |
| 自实现 MCP 客户端 | `lib/vscode/mcp.js`（NDJSON JSON-RPC 2.0，约 200 行），不再依赖宿主 `@deepseek-ai/dsh-mcp-client` |
| 控制面板 | 左侧边栏单入口 + 主区域面板；shadcn/ui 设计语言；逐工具/逐组开关、真实清单、搜索、调用统计、VS Code 状态 |
| 状态与通道 | `~/.dsh/omnihands/state.json` + `/api/omnihands/*` |
| 卸载旧插件 | profile 的 `dependencies` 与 `bundles` 移除两项，`cordis.patch.yml` 删掉 `vsab-bridge` 行，两个 junction 用 `rmdir` 摘除（源目录未动） |
| 发布 | 新建 `xiaobu573040026/dsh-omnihands`，146 个文件 |
| 删旧仓库 | `dsh-ops-ultra` 与 `vscode-agent-bridge` 均已 404 |

## 验证

```
npm run check       语法检查 9 个入口           通过
npm test            合并后的 12 个断言          12/12
npm run test:legacy 原 OPS 的 15 个回归测试      15/15
npm run selfcheck   profile 接线（绑定/依赖/路由）0 问题
```

**MCP 通道实测**（连真实 `vsab-cli.cjs`）：`state=connected`、`serverInfo={name:"vscode-agent-bridge",version:"0.7.0"}`、`tools/list` 返回 54 个工具。

**远端一致性**：本地 146 文件 = 远端 146 文件，逐文件按 git blob sha1 比对，0 差异。

## 已知问题

| 项 | 说明 |
|---|---|
| `test/legacy/density.known-issue.mjs` | `glob` 的公共前缀裁剪未生效（`dirsVisited=61` vs 期望 `<10`）。**合并前既有**：在 `projects/ops-ultra` 原目录跑同一文件也 FAIL。只影响效率。 |
| `VSCODE_TOOL_META` 是手写表 | 扩展的 `tools/list` 不回 group，分组靠这张表。表过期不会丢工具（fallback 到 `sense`），但会分错组。 |
| 统计写放大 | 每次工具调用都写一次 `state.json`。工具调用本身有秒级以上成本，暂时可接受。 |
| VS Code 工作区靠推断 | 默认用最近一次工具调用的基准目录，没调用过就退回进程 cwd（那是 profile 目录，不对）。面板里可手动填。 |

## 未由本会话执行的操作

删除两个旧 GitHub 仓库 —— 在准备调用 `DELETE /repos/{owner}/{repo}` 之前复核，发现两者已返回 404（`/user/repos` 列表里也已消失）。本会话全程没有调用过仓库级 DELETE 接口（只对 `/contents/*` 用过 DELETE）。若需要再次删除同类仓库：

```bash
gh api -X DELETE /repos/xiaobu573040026/<repo>
```
