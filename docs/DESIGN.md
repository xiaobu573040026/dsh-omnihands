# 设计说明

这份文档解释「为什么是这个形状」，不解释「怎么用」。用法看 [README](../README.md)。

---

## 1. 为什么合并成一个插件

合并前的状态：

```
dsh-ops-ultra      37 个 ultra_* 工具            纯 Node，无需编辑器
dsh-vsab-bridge    0 个工具（空壳包）            只是个 patch 载体
                   └─ @deepseek-ai/dsh-mcp-client  宿主内置 MCP 客户端
                       └─ vsab-cli.cjs             扩展自带的 MCP 前端
                           └─ 命名管道 → VS Code 扩展（LSP / 调试器 / 终端）
```

从能力上看这是两套完整的东西。但它们对**使用者**（模型和人）的语义是同一个：都是"手和脚"，
区别只是借不借编辑器。拆开带来的实际损失：

1. **没有统一开关**。想把 `ultra_pathop`（删除）关掉、把 `vscode_debug_start` 打开，
   得改两处配置、两个插件页、两种机制（一个是工具表，一个是 MCP 分组）。
2. **工具清单不可见**。模型看不到自己有什么；人也看不到。`dsh-vsab-bridge` 尤其严重 ——
   它的工具名由宿主的 MCP 客户端生成（`mcp__vscode__*`），插件自己拿不到。
3. **VS Code 侧完全失控**。VS Code 关掉后，MCP 客户端启动失败，工具从工具表消失；
   要等 VS Code 起来 + 整棵插件树重载才能恢复。

---

## 2. 为什么自己实现 MCP 客户端

这是合并里最关键的一个决定。三条理由，按重要性排序：

### 2.1 工具名与清单的控制权

宿主的 `@deepseek-ai/dsh-mcp-client` 会把远端工具注册成 `mcp__<server>__<tool>`，
注册完就归它管。想按组开关，只能整台服务器开关（禁用那条 patch 行），粒度粗到没法用。

自己实现之后，工具以 `vscode_<原名>` 注册进同一个工具表，和 `ultra_*` 平级：
统一门控、统一统计、统一列表、统一 UI。

### 2.2 冷启动与重连

`vsab-cli.cjs` 的设计是「`tools/list` 由 CLI 自己离线回答，真正需要编辑器时才拉起」。
宿主的 MCP 客户端在插件装载时就要求服务器可用，失败就整个服务器不可见，
这正好把 CLI 的这个优点吃掉了。

自己的客户端可以：装载时连一次拿清单（VS Code 没开也能拿到 54 个工具名），
第一次 `tools/call` 时才触发冷启动，进程退出后按指数退避重连。

### 2.3 依赖面

合并前装了 3 个包（ops-ultra + vsab-bridge + 宿主的 mcp-client 行）。
合并后 1 个包，且 `vsab-cli.cjs` 随包分发。少一层，就少一处"版本对不上"。

代价：约 200 行协议代码（`lib/vscode/mcp.js`）。协议本身很简单 ——
NDJSON 一行一个 JSON，没有 LSP 的 `Content-Length` 头。这个坑 vsab 自己也踩过
（见 `src/cli.ts` 里 `writeFrame` 的注释）。

---

## 3. 为什么开关状态不走 DSH settings

DSH 的 `settings` 服务改的是**组成配置**。一次 `settings.mutate` 会重挂整棵插件树 ——
为了关掉一个工具而重启所有插件，代价与收益完全不成比例。

所以开关状态自己落盘到 `~/.dsh/omnihands/state.json`，改完立刻调 `syncAll()`：
注册/注销对应的工具，运行期生效，零重载。

代价：这份状态不在 DSH 的配置体系里，`dsh plugin` 的命令看不到它。
用面板里的「打开状态目录」按钮兜底。

---

## 4. 门控语义：组 > 工具

```
工具是否启用 =
      state.tools[name] !== false
   && state.groups[group] !== false
```

组关闭**优先于**单工具开启。这样「关掉一整组」不会破坏用户对单个工具的选择：
重新打开组时，之前被单独关掉的工具仍然是关的。

三态组开关（全开 / 部分开 / 全关）在 UI 上显示为中间态。

---

## 5. 为什么工具名不统一改前缀

合并的是**插件**，不是**字符串**。

`ultra_write`、`vscode_replace_symbol_body` 这些名字出现在：
- 历史会话记录里
- `AGENTS.md` 的 G 部分路由表
- 锚点文档、时间线、README
- 其他插件与脚本

改名的收益是"看起来更统一"，成本是所有旧引用失效、所有路由规则要重写。
判据：名字是契约，契约不该为了美观而破坏。

---

## 6. UI 设计语言

参考 **shadcn/ui**（neutral base）。选它的理由不是"好看"，是它把三件事做对了：

1. **CSS 变量 token**（`--oh-bg` / `--oh-border` / `--oh-radius` / ...）。深色模式只换一组变量值，
   组件代码零改动。这对运行期加载的单文件 client 模块尤其重要 —— 没有构建链可以跑 PostCSS。
2. **`:focus-visible` 环**而不是 `:focus`。鼠标点击不出环，键盘导航出环。
3. **克制的圆角与阴影**（0.5rem / 单层）。工具面板是长时间盯着看的东西，装饰越少越好。

布局密度参考 Linear / Vercel 的侧栏：分组卡片 + 行内开关 + 三态指示。
没有引入 Tailwind（运行期没有构建链），也没有引入任何组件库 ——
面板只用了 `useState` / `useEffect` / `useMemo` / `useCallback` / `useRef`，
不依赖 React 版本特性。

---

## 7. 安全边界

| 面 | 措施 |
| --- | --- |
| HTTP 桥 | 只接受 loopback / `*.localhost` 的 Host；写操作只接受 POST；请求体上限 256 KiB |
| 写工具 | OPS 的写工具沿用原逻辑：基准目录解析到 DSH profile 目录时直接拒绝（避免改到插件自身） |
| 状态文件 | 原子写（temp + rename）+ `.bak`；解析失败不覆盖原文件，只记 `state.error.log` |
| 调试组 | `collaborate` 默认关闭 —— 它会启动调试会话、改断点，属于"人盯着才安全"的一类 |
| 工具关闭 | 关闭后返回 `code: tool-disabled`，明确告知模型"去面板里打开"，而不是静默失败 |

---

## 8. 已知取舍

1. **VSCODE_TOOL_META 是手写表**。vsab 的 `tools/list` 不回 group，分组信息在扩展内部。
   表过期不会丢工具（查不到就 fallback 到 `sense`），但会分错组。
   权威来源是 `vscode-extension/src/tools/*.ts` 的注册顺序。
2. **统计不持久化精度**。每次调用都写一次 `state.json`，高频调用下写放大明显。
   目前是可接受的（工具调用本来就有秒级以上的成本）；如果变成问题，再改成内存计数 + 定时 flush。
3. **VS Code 工作区靠推断**。默认用最近一次工具调用解析出的基准目录；
   没调用过就退回进程 cwd（那是 DSH profile 目录，不对）。面板里可以手动填。
4. **preset 的 id 保留 `ops-ultra-ptc`**。它会出现在 UI 里（显示名是 `OmniHands (PTC)`），
   但 id 不能改 —— profile 的 `agentPresetRegistry.selectedDefault` 指着它。

---

## 9. 明确不做：参数级权限规则

调研到 `dsh-permission-rules`（0.8.11）已经把这件事做透了：`tools/pre-execute` waterfall 上一条有序规则链，`match: {tools, params, paths, agent}` + `allow/deny/ask`，含 dry-run、热重载、网络策略与审计台账。

再实现一遍的收益是零，代价是两套规则会打架（谁先裁决？）。所以我们只做**语义层**的预设：按 `readOnlyHint` / `openWorldHint` 一键收敛，用户不需要记住工具名。两者是叠加关系——预设先把高危面砍掉，规则引擎再在剩下的面上做细粒度裁决。

判据：重复造轮子只有在「别人做错了」或「耦合成本高于重写」时才成立；这里两条都不成立。

## 10. 已知的、选择不修的问题

| 项 | 为什么不修 |
|---|---|
| 结果可能重复进上下文（`structuredContent` + text 双份） | DSH 的工具契约是 `output.schema`（校验）+ `output.render`（给人读），实测只有 render 进上下文。MCP 的"双份"问题来自同时返回两个字段，我们没返回两个。 |
| `outputSchema` 仍是宽泛对象 | 模型读的是 render 文本，schema 只用于宿主校验。细化 37 个 schema 的收益是理论上的，成本是几十处改动 + 一致维护。 |
| 无 `icons` | DSH 工具契约里没有该字段，加不了。 |
| 无 `execution.taskSupport` | 同上，DSH 无对应字段；长任务已由 `ultra_sh` 的后台作业覆盖。 |

---

## 11. 为什么挂 tools/post-execute 而不是自己实现拦截

DSH 官方《工具执行流水线》（`docs/tool-execution-pipeline.zh.md`）把调用链写死了：

```
tools/pre-execute 瀑布（钩子、权限、沙箱）
  → 单调守卫（deny or abstain）
  → ctx.approval 一次性提示
  → tools/execute 瀑布（超时、重试、指标，环绕分发）
  → 工具体
  → tools/post-execute 瀑布（accept / block / replace / add context）
  → finalizeContent
  → tools/result（冻结的权威结果）
```

三个可用的接入点，各自职责不同：

| 接缝 | 用途 | 我们 | 别人 |
|---|---|---|---|
| `tools/pre-execute` | 裁决（allow/deny/ask） | 不碰 | `dsh-permission-rules` 在这 |
| `tools/post-execute` | 观测与结果整形 | **我们挂这里** | `spill-policy` 也在这 |
| `tools/result` | 只读通知（冻结结果） | 不碰 | — |

选 post-execute 的理由：我们想回答的是「这个会话刚才发生了什么」，不是「该不该允许」。裁决需要和审批、沙箱、规则引擎协调，那是一个独立的职责；观测只需要一个观察位。

代价：post-execute 拿到的 `result` 已经是上游裁决后的产物，**没有参数**（`exec` 上有 `name`/`callId`/`parent`，不保证有 args）。所以核心工具的调用记录只到「谁、成没成」，没有参数摘要 —— 这是刻意的：读别人的参数要重新实现一遍解析，收益不抵风险。

---

## 12. 官方规范里我们没跟的三条，以及为什么

读完官方《工具编写参考》(docs/cookbook/adding-a-tool.zh.md) 后逐条对照：

| 官方要求 | 我们的做法 | 判定 |
|---|---|---|
| 预期失败抛 `HarnessError` 子类带稳定 code，只有抛出的错误保留 `error.name/code` | 返回 `{ok:false, code, reason}` 的值 | **保持**：模型读 `output.render` 拿到的是可行动文案；抛异常会让 PTC 侧变成 ToolCallError，模型反而读不到 reason。代价是 `await tools.ultra_x()` 会成功 resolve 一个失败值 —— 已在每个返回值里带 `ok` 供程序判断。 |
| 长任务用 `ctx.jobs.start({kind,label,owner,run})`，由运行时提供 id、会话围栏、控制工具、owner cleanup | `ultra_sh` 自己管 child_process 后台作业 | **不迁**：迁过去就要依赖宿主的 jobs 服务，破坏"零运行时依赖"这条可证明的卖点；且 DSH 的 `tool-jobs` 管宿主作业、我们的作业由自己管，两套互不干扰。代价是缺会话围栏 —— 进程退出时孤儿作业靠 ops 自己的清理逻辑兜。 |
| `exec.signal` 必须遵守，深度取消进行中的工作 | 只在执行前检查 `signal.aborted`，不把 signal 透传给子进程 | **部分跟**：深度取消要改 37 个工具的执行体（子进程、文件读写、网络请求各自接 signal），改动面大、回归风险高。先兜住"已取消还启动"这一层，其余记在这里。 |

## 13. 卡片投影为什么值得单独一层

没有 `presentCall` / `presentResult` 的工具，在对话里是"标题 = 工具名 + 原始 args 当输入"的通用卡片。91 个工具全是这个样子。

补上之后：`ultra_sh` 是终端卡片（标题就是命令）、`ultra_write` 是 diff 卡片、搜索/读取/网络各自带 `kind` 图标，并且 `locations` 让编辑器能跟随跳转。

官方对这两个方法有硬性规则，我们逐条守：
1. **纯函数** —— 实时流式与会话回放都调用，不做 I/O、不读会话状态、不用时钟/随机数；
2. **UI 格式不进模型结果** —— 卡片只管展示，模型看的是 `output.render`；
3. **出错只能退化** —— `presentCallOf` 里每个分支都包在 try/catch，异常返回 `undefined`，宿主回退通用卡片，绝不让回放崩掉。
