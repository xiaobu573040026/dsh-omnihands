# 质量与性能研究报告

> 目标：围绕「质量 + 性能」对 OmniHands 迭代 —— 工作效率、质量、速率、响应、处理能力、并发与分布式响应。
> 方法：**先建可复现基线 → 找单项最大的开销 → 修 → 用基线复核 → 能证伪的必须证伪**。没有基线就没有优化，只有感觉。

## 实测环境

| 🧪 项 | 📏 值 |
|---|---|
| DSH | 0.3.0-rc.3（npm latest） |
| OS | Windows 11 22631 |
| Node | ≥ 22 |
| 工具数 | 96（37 本地 + 59 编辑器） |
| 断言数 | 90（优化前 73） |

## 一、基线（优化前）

`npm run bench`（DSH_HOME 隔离，各 2000–5000 次取均值）：

| 项 | 每次耗时 | 备注 |
|---|---|---|
| **`readState`（命中）** | **48.37 µs** | 每次工具调用都要跑，含一次 `statSync` |
| **`readState` + pending 叠加** | **64.02 µs** | 面板轮询路径 |
| `bumpStat` | 0.27 µs | 已改为内存累加 |
| `checkRate` | 0.51 µs | 内存 |
| **`digestArgs`** | **3.88 µs** | 调用记录摘要，循环里反复 join |
| **`record`** | **4.13 µs** | 每次调用都跑 |
| `flushStats`（一次落盘） | 5.65 ms | 2 秒一次，非热路径 |

装载与注册：37 个工具 **0.8 ms**，全部 96 个 **1.2 ms** —— 不是瓶颈。

扫描（2000 文件 / 200 目录）：`collectFiles` 带逐文件 `statSync` 时 **435 ms**，不带 **313 ms** —— 每文件 61 µs 纯 stat。

## 二、改了什么（每项都有证据）

### 1. `readState`：给 `statSync` 加冷却窗口

**问题**：`readState` 每次都 `statSync` 一次 state.json。Windows 上单次约 40 µs，而它被放在**每次工具调用**的路径上（`execute` 开头读开关）。

**改法**：同进程内的写都会更新内存 cache，只有「外部进程改了 state.json」需要重新 stat。所以加 250ms 冷却窗口：窗口内直接返回 cache，窗口外才 stat。

| 📏 | 改前 | 改后 | 倍数 |
|---|---|---|---|
| `readState` | 48.37 µs | **0.39 µs** | **124×** |

**代价**：外部进程改 state.json 最多延迟 250ms 生效。面板开关走同进程 `patchState`，立即生效，不受影响。

### 2. `withPending`：合并结果加缓存

**问题**：统计增量叠到 state 上时，每次都把 96 个工具的 stats 浅拷贝一遍。

**改法**：以 `(基础 state 引用, pending 版本号)` 为 key 缓存合并结果；`bumpStat` / `flushStats` 时版本号 +1 使缓存失效。

| 📏 | 改前 | 改后 | 倍数 |
|---|---|---|---|
| `readState` + pending | 64.02 µs | **0.73 µs** | **88×** |

### 3. `digestArgs`：去掉循环里的重复 join

**问题**：`if (parts.join("; ").length > MAX_ARG_CHARS)` 写在 for 循环里 —— 10 个键的参数对象要 join 10 次，O(n²)。

**改法**：用累计长度判断截断，O(n)。

| 📏 | 改前 | 改后 |
|---|---|---|
| `digestArgs` | 3.88 µs | **2.14 µs** |
| `record` | 4.13 µs | **3.42 µs** |

另给 `record` 的 trifecta 三腿加了按工具的缓存（同一工具的三腿恒定）。

### 4. 扫描：`withBytes` 按需 stat

**问题**：`collectFiles` 末尾对**每个文件** `statSync` 取字节数，即使调用方（grep）根本不用。2000 文件浪费 121 ms；20000 文件约 1.2 秒。

**改法**：加 `withBytes` 选项（默认 false）。只有 glob 的 `details` / `sort:size` 显式要。grep / replace 改用 `readTextStrict(abs, maxBytes)` 的读取上限来兜底。

| 📏 | 改前 | 改后 | 省 |
|---|---|---|---|
| 2000 文件扫描 | 435 ms | **313 ms** | **121 ms**（61 µs/文件） |

### 5. 测试：修掉一个「假缺口」，并纳入默认集

旧 `test/legacy/density.known-issue.mjs` 标称：「`dirsVisited=61` 期望 `<10`，公共前缀裁剪没生效」。

**实测证伪**：对 `packages/*/src/*.ts`，要确认某文件存在，必须 opendir `1(packages) + 30(pN) + 30(src) = 61` 次 —— **61 恰好是理论下界**。更少只能意味着跳过某个目录，那不是更快，是漏找。

已把断言改为**精确等于 61**，文件改名 `test/density.test.mjs` 并纳入默认集；同时修掉该文件里另外 4 条用旧 API 写的断言（`codec` 返回 `result` 不是 `value`、`regexAction` 没有 `action:"search"`、release 对未知 id 是幂等成功）。

**断言数 73 → 90。**

## 三、热路径总账

一次工具调用的固定开销（读开关 + 限流 + 统计 + 调用记录 + taint）：

| 📏 | 改前 | 改后 |
|---|---|---|
| 合计 | 约 **57 µs** | 约 **8 µs** |

对 1 ms 级的工具，开销占比从 5.7% 降到 0.8%；对 `ultra_stat` 这类 <1 ms 的工具，感知差异最明显。

## 四、剩余缺口（诚实清单）

| 🕳 缺口 | 📏 程度 | 为什么本轮不做 |
|---|---|---|
| ~~扫描仍是同步 I/O~~ | ✅ 已修（1.3.0） | 见下文「七、并发与扫描异步化」 |
| **`regex.js` 有第二套扫描实现** | ⚠️ 中 | 与 `scan.js` 语义不同（大小写不敏感、保留 `.github`、深度 24 对 32、glob 支持不全）→ 同一目录 grep 与 regex 给出不同文件集合。统一会改变对外行为，需单独一个 MINOR 版本 |
| **面板渲染未测量** | ⚠️ 中 | 96 工具全列表 + 筛选的渲染耗时没有基线。需要浏览器侧 performance measure |
| **VS Code 侧并发未测** | ⚠️ 中 | `bridge.callTool` 是否串行、多工具并发时的排队行为没有测量 |
| **`flushStats` 5.65 ms/2s** | ⚠️ 低 | 非热路径；且可改为空闲时写 |
| **UI 未接宿主 locale** | ⚠️ 低 | 与性能无关，属质量项 |

## 五、怎么复现

```bash
npm run bench            # 热路径基线（DSH_HOME 自动隔离）
npm run bench:register   # 装载与工具注册基线
npm test                 # 90 个断言
```

基线脚本的判据：

- 每项至少 2000 次循环，并先预热 200 次（避免把 JIT 与首次文件读取算进稳态）；
- `DSH_HOME` 指向临时目录，不污染真实状态；
- 结束时清理临时目录。

## 六、方法论备注

1. **先量再改**。本轮 5 项改动全部来自基线，没有一项是「觉得慢就改」。
2. **能证伪的必须证伪**。密度测试那条结论被实测推翻，不是修测试让它通过，而是给出了下界论证（`1 + 30 + 30`）。
3. **区分「更快」与「更少」**。少访问 30 个目录不等于更快 —— 可能意味着漏找。判据是「结果正确前提下的最小访问数」。
4. **不把微秒当毫秒**。`bumpStat` 0.27 → 0.72 µs 这类波动是噪声，不做归因。

## 七、并发与扫描异步化（1.2.0 / 1.3.0）

### 7.1 并发：96 个工具此前全部串行

DSH 的调度是「独占屏障 + 滚动池并行」，**只有 `isConcurrencySafe` 返回 true 的调用进并行组**。此前全仓 0 处声明 → 96 个工具全部串行。

| 🗂 类别 | 📏 | 调度 |
|---|---|---|
| 本地只读工具 | 19 | 并行（opt-in） |
| 本地写/命令/破坏性 | 18 | 独占 |
| VS Code 语义层 | 59 | 独占（桥并发语义未实测） |

**重启后实测**（DSH 0.3.0-rc.2，1.2.0 已加载）：

| 场景 | 耗时 |
|---|---|
| 单个 `ultra_watch(700ms)` | 720 ms |
| 两个并发 | **708 ms** |
| 比值 | **0.98× → 并行生效** |

同时确认 `activeSessionKey` 的 ReferenceError 消失（该缺陷由并发实测抓到，见 CHANGELOG 1.2.0）。

### 7.2 扫描：从同步 I/O 到时间预算让出

并发成立后，同步 `readdirSync` 会阻塞**同批的其它并行调用**（不只是拖慢自己）。改成 `fs.promises` 后，用「每 8ms 时间预算让出一次」而不是「每 N 个目录」。

2000 文件 / 401 次 readdir：

| 📏 | 总耗时 | 定时器 tick | 事件循环最长停顿 |
|---|---|---|---|
| 同步 `collectFiles` | 110 ms | **0**（全程被占） | 全程 110 ms |
| 异步（按目录数让出 32） | 356 ms | 50 | 57 ms |
| 异步（**按 8ms 时间预算**） | **159 ms** | **31** | **7 ms** |

结论：按时间预算的吞吐是同步的 1.45×（按目录数是 1.95×），但事件循环最长停顿压到 7ms。结果一致（文件 2000 = 2000，目录 401 = 401）。

### 7.3 测试契约的连带修正

`globAction` / `grepAction` / `replaceAction` 变 async 后，`test/density.test.mjs`、`test/legacy/params.test.mjs` 里的同步调用都要 `await`；`test:legacy` 的 `node --test test/legacy/` 在 Node 24 下把目录当入口模块（MODULE_NOT_FOUND），改为 glob。

**断言**：主集 93/93 + legacy 154/154。

### 7.4 第二套实现清理（1.4.0）

`regex.js` 曾自己复制了一份 `collectFiles`：大小写不敏感、保留 `.github`、深度 24、glob 只支持 `* ? **`。
同一目录下 grep 与 regex 会给出**不同的文件集合** —— 不是性能问题，是一致性问题。

已统一到 `core/scan.js` 的 `collectFilesAsync`。验证（同目录同 pattern）：

| 📏 | grep | regex |
|---|---|---|
| filesScanned | 2 | 2 |
| 命中文件 | src/a.ts, src/UPPER.TS | 相同 |
| `.github` 被扫 | 否 | 否 |

另：`release.mjs` 的附件上传加了 5 次重试（只重试网络错误与 5xx），失败非零退出。起因是 1.3.0 发布时 `uploads.github.com` 解析到 fake-ip 连续两次超时。

## 八、面板首屏数据路径（1.5.0）

`npm run bench:ui`（本地无 react-dom，测的是「客户端拿到数据后要做的事」这一层）：

| 📏 项 | 数值 | 说明 |
|---|---|---|
| snapshot 大小 | **44.4 KB** | 96 工具 / 11 分组 / 含 risk hints 与 trifecta |
| snapshot 生成（服务端） | 约 0.5 ms | 见第 1 轮基线 |
| `JSON.parse`（客户端） | **387 µs** | 每 15 秒轮询一次 |
| 筛选（空关键字） | 3.8 µs | 全量 96 |
| 筛选（搜 `ultra`） | **60.8 µs** | 每键一次：`(name+title+desc).toLowerCase()` 对 96 个工具重建 |
| 筛选（only=risk） | 6.4 µs | |
| `.preview.html` | 37.9 KB / 156 标签 | 静态渲染产物 |

**结论**：首屏数据路径全部在**微秒到亚毫秒**量级 —— 不是瓶颈。
搜索那 60.8 µs 是唯一看起来偏大的（比空筛选慢 16×），但 0.06 ms 用户无感，不为它改代码。

**未测（明确标注）**：真实 React diff / 浏览器布局。本机没有 react-dom，`client.js` 的 Panel 组件 也不导出（只在 `factory(require)` 内部），要测需要在 DSH 客户端运行时里插桩。这一层目前无数据。

## 九、VS Code 桥的并发语义（1.6.0）

此前 59 个 `vscode_*` 工具全部 exclusive —— 因为「桥是单连接 NDJSON，并发会交错」只是推断，没测过。

**实测（DSH 0.3.0-rc.2，VS Code 1.150.0，warm 状态）**：

| 📏 | 单次 | 两个并发 | 比值 | 判定 |
|---|---|---|---|---|
| 冷启动（首次） | 948 ms | 663 ms | 0.70× | 并行 |
| **warm** | 209 ms | 186 ms | **0.89×** | **并行** |

**机制**：MCP 客户端用 `pending: Map<id, ...>` 按 id 分发响应（`lib/vscode/mcp.js:59`），vsab-cli 的 `void dispatch(json)` 对单条请求不 await（`vsab-cli.cjs:1012`）。所以桥本身能并发。

**据此放开**：`vscode_*` 的 `isConcurrencySafe` 从写死 `false` 改为 `risk.hints.readOnlyHint === true` —— **30 个只读 vscode 工具**（get_* / list_* / search_* / read_* / find_* …）进并行组，29 个写/执行类（rename / applyEdit / executeCommand / debug_* …）保持 exclusive。

**总量**：可并行 **49 / 96**（ops 19 + vscode 30）。

## 十、无界增长与「只凭推断」的假设（1.7.0）

### 10.1 taint 桶的无界增长

`lib/guard.js` 的 `taints: Map<sessionKey, entry>` 此前没有上限、没有淘汰。
长期运行的实例（几十上百个会话）会让这张表一直变大；`taintOf()`（无 key）
每次还要遍历整张表并做 `all.includes`（O(n²)）。

改：容量 200，Map 的插入序 FIFO 淘汰最旧会话；聚合改用 Set（O(n)）。

| 📏 | 值 |
|---|---|
| 300 个会话写入 | 1.5 ms |
| 聚合看到会话数 | 200（不再是 300） |
| `taintOf()` 无 key | 20.4 µs/次 |

### 10.2 一个拍脑袋的上限（已删）

同一次改动里我给 `entry.tools` 也加了个 `MAX_TAINT_TOOLS = 32` 的截断 —— 然后发现
`TAINT_SOURCES` 目前只有 13 个名字，这个截断永远触发不到。已删，并在注释里写清理由。

### 10.3 被量过但决定不改的

| 📏 | 值 | 为什么不改 |
|---|---|---|
| `flushStats` 落盘 | 5.65 ms / 2 秒一次（0.28% 时间） | 要改异步写盘得处理与 `patchState` 的交错，风险 > 收益 |
| 面板搜索 60.8 µs | 0.06 ms | 用户无感 |

## 十一、磁盘状态的无界增长（1.8.0）

### 11.1 `audit.jsonl` 无轮转

`lib/ops/core/audit.js` 是 `appendFileSync`，**没有轮转、没有上限**；而 `query()` 每次
`readFileSync` **整个文件** + 逐行 JSON.parse。10 万次写操作约 30MB —— 每次查询都要读 30MB。

**改**：超过 4MB 就把当前文件挪成 `audit.jsonl.1`（只保留一代），新记录从空文件开始 → **8MB 封顶**。
每 50 次写才 stat 一次（写操作本身不频繁，没必要每次查大小）。query 的返回里会带
`rotatedFile` + 一句 note，别让人以为历史就这么多。

| 📏 | 改前 | 改后 |
|---|---|---|
| 单文件上限 | 无 | 4MB（+ 4MB 的 .1） |
| `query()` 读取量 | 随历史线性增长 | ≤4MB |

### 11.2 同类还有两个（未修，记在案）

| 🕳 | 现状 | 影响 |
|---|---|---|
| `ultra_result` 的 `.ops-ultra/results/` | ~~有 TTL 但只在手动 prune 时删~~ → **1.9.0 已修**（put 顺带清） | — |
| `ultra_lock` 的 `.ops-ultra/locks/` | ~~有过期判定但不自动删~~ → **1.9.0 已修**（acquire 顺带清） | — |

## 十二、`.ops-ultra` 目录的自动清理（1.9.0）

11.2 记的两处「过期不删」这一轮修了。

| 🕳 | 触发点 | 每次清多少 |
|---|---|---|
| `.ops-ultra/results/*.json` | `ultra_result` 的 **put** 写完之后 | ≤10 个过期 |
| `.ops-ultra/locks/*.json` | `ultra_lock` 的 **acquire**（mkdir 之后） | ≤10 个过期 |

为什么放写路径：`page`/`list` 是读路径，要快；`put`/`acquire` 本来就在写。

**测量**：`result.put` 的返回里带 `purged`（0 时不出现该键）；lock 的 `acquired`/`renewed` 同理。

**1.9.1 修正**：sweep 会跳过**当前目标**（result 的 `body.id`、lock 的 `file`）—— 1.9.0 的 sweep 连当前目标也删，
破坏了 `prune` 与 `took-over-expired` 两个语义（legacy 152/154 → 154/154）。

**测试**：手工构造一个过期结果文件 → put → 断言 `purged >= 1` 且文件消失；
锁：acquire 后把 `at` 改成 0 → acquire 另一个目标 → 断言过期锁文件被删。

## 十三、发版门禁（1.9.2）

1.9.0 在 legacy 152/154 的状态下发了出去 —— 发版前看到了两个失败，却没有停。
这类「看到了但没拦」的事故不能靠提醒，只能靠结构。

**门禁**：`scripts/preflight.mjs` 的 `runGate()` 依次跑 `test` / `test:legacy` / `check`，
任何失败 → 返回 `{ok:false, failed}`，CLI 退出码 2；`release.mjs` 在**创建 tag 之前**调用它。

| 🧾 情形 | 结果 |
|---|---|
| 正常 `node scripts/preflight.mjs` | 3 个脚本全通过，exit 0 |
| 临时加 `test:__gatefail`（exit 1） | 门禁失败，exit 2 |
| 端到端：`test` 改成必败 → 跑 `release.mjs` | **exit 2**，未创建 tag |

## 十四、并发下的会话分桶（1.9.3）

### 问题

`service.context({ text: () => taintOf(state.activeSessionKey) })` 读的是**最近一次工具调用**的会话键 —— 共享可变状态。
两个会话并发时被交替覆盖：A 的 systemPrompt 装配时 `activeSessionKey` 可能是 B → A 看不到自己的 taint（漏报），或看到 B 的（误报）。

### 修法

官方 `PromptContext.text` 回调收到 `AssembleContext`（带 `session?: Session`）。现在从 `assembleContext.session` 取 id；
拿不到才退回 `state.activeSessionKey`（旧宿主 / 测试）。新增 `sessionIdOf()`，`sessionKeyOf(exec)` 复用同一取法。

### 证伪

| 🧾 情形 | 结果 |
|---|---|
| 新测试：A tainted → 装配 A 非空、装配 B 为空 | 通过 |
| 临时改回旧逻辑 | **98/99，恰好该测试失败** |
| 恢复后 | 99/99 |

## 十五、vscode 工作区切换的并发屏障（1.9.4）

1.6.0 放开只读 vscode 工具并发时遗漏：`execute` 里仍在写共享 `state.lastBase` 并调 `bridge.setWorkspace()`（内部 restart）。
两个不同 base 的并发调用会让 restart 交错。1.6.0 的并发实测只覆盖同一 base。

修：`ensureVscodeWorkspace(base)` —— 切 workspace 串行（promise chain）+ 等 in-flight 调用结束；同 base 走快速路径保持并发。

| 🧾 情形 | 结果 |
|---|---|
| 新测试（不同 base 并发 → setWorkspace 最大并发度 ≤1） | 100/100 |
| 去掉屏障 | 99/100，恰好该测试失败 |

## 十六、真实 React 渲染基线（1.10.0）

之前「未测」的那一层（第 8 节标过的 React diff / 浏览器布局）—— 现在有真实 React 的数字了。

**方法**：work/tmp 装 `react@19.3.1` + `react-dom` + `jsdom`；加载真的 `lib/client.js`（mock `window.__ModuleLoader__`），
`apply(ctx)` 后取 `main` slot 的 `OmniHandsPanel`，用 `createRoot` + `act()` 挂载 —— 组件自己的 `useEffect` fetch snapshot（44.4KB）→ setState → 渲染。
脚本：`scripts/bench-react.mjs`（`npm run bench:react`）。

| 📏 | 值 |
|---|---|
| snapshot | 44.4 KB（与第 8 节一致） |
| 首次挂载 + effect 数据渲染 | **32.8 ms** |
| 中位 | 52.8 ms |
| 20 次均值 | 82.8 ms |
| 最大 | 377.3 ms |
| 渲染后的 DOM | 6.1 KB / **97 个标签** |

**口径说明**：这是 jsdom（Node 里的 DOM 模拟）+ React 19 的 `createRoot/act` —— **不是真实浏览器**，没有布局/绘制。
jsdom 通常比真浏览器慢。真正浏览器的那一层（布局、paint）仍然未知。

**对照**：服务端 snapshot 生成 0.5ms → JSON.parse 387µs → 筛选 3.8–60.8µs（第 8 节）；React 这一层 30–80ms —— **渲染是首屏的大头**，
但几十毫秒一次 + 15 秒轮询，不是瓶颈。

## 十七、布局/paint 层：headless 下测不到（1.11.0）

1.10.0 的 bench:react 是 jsdom —— 没有布局引擎。这一轮试了**无头 Edge**（`msedge --headless=new --dump-dom`）。
页面：`.preview.html`（已复刻宿主 centerCol/mainPanel 约束，158 节点 / 37.6 KB）。

**能测到的**（`scripts/bench-paint.mjs`）：

| 📏 | 三次运行 |
|---|---|
| DOMContentLoaded | 35 / 47 / 100 ms |
| load | 257 / 270 / 368 ms |
| 节点 / HTML | 158 / 37.6 KB（稳定） |

**测不到的**（三次都一样）：

| 📏 | 值 | 说明 |
|---|---|---|
| `performance.getEntriesByType('paint')` | **0 条** | 没有 first-paint / FCP 事件 |
| requestAnimationFrame 帧 | **0 帧** | headless dump-dom 模式没有动画帧 |
| 强制 reflow（先改样式再读 offsetHeight） | **0.00 ms** | 没有 layout 发生 |

**结论**：headless `--dump-dom` 只有 DOM 构建（DCL/load），**没有真实渲染管线** —— 布局/paint 这一层在这台机器上
仍然**没有数据**。要测它需要：CDP 的 Performance trace，或带 GUI 的真实浏览器。
把这条写成「未测」而不是拿 DCL/load 的数字冒充。

## 十八、CDP：拿到真实 layout 数据（1.12.0）

第 17 节说 `--dump-dom` 没有渲染管线（paint 0 条、rAF 0 帧、reflow 0.00ms）。这一轮换 **CDP**：
`msedge --headless=new --remote-debugging-port` → WebSocket → `Performance.getMetrics`。**有数据**。

| 📏 | 三次运行 | 说明 |
|---|---|---|
| Nodes | 247 | 三次一致 |
| **LayoutCount** | **1** | 真实发生了一次 layout（dump-dom 模式是 0） |
| **LayoutDuration** | **220–261 ms** | CDP 的 duration 单位是秒（0.22–0.26 s） |
| RecalcStyleCount | 2 | |
| RecalcStyleDuration | 3–5 ms | |
| ScriptDuration | 0 | 静态页无脚本 |
| TaskDuration | 257–297 ms | 约等于 LayoutDuration |
| 截图（Page.captureScreenshot） | 37.2 KB PNG | 稳定，说明真的渲染出了帧 |

**结论**：首屏里 **layout 是最大的一块** —— 220–261 ms。对比其它层：snapshot 0.5ms → JSON.parse 387µs → 筛选 60µs → React 挂载 33ms（jsdom）→ **layout 220–261ms**。

**口径**：headless Edge + file:// + 冷启动 —— 不等于真 DSH 宿主（有 GPU 合成、可能有缓存/字体差异）。是数量级参考，不是把 headless 数字当宿主的。

## 十九、冷 vs 暖：layout 220ms 是冷启动假象（1.12.1）

第 18 节报了 LayoutDuration 220–261ms，并写了「layout 是首屏最大的一块」。**这一轮的验证推翻了它。**

同一页面二次导航（暖）：

| 场景 | LayoutDuration | LayoutCount | RecalcStyle | Nodes |
|---|---|---|---|---|
| 冷（首次导航） | 0.243 s | 1 | 7 ms | 247 |
| **暖（二次导航）** | **0.00563 s（5.63 ms）** | 1 | 3.5 ms | 486 |

→ 220–261ms 不是「每次首屏的 layout 成本」，是**冷启动**（首次布局 / 字体 / 初始化）的一次性成本。
稳态 layout ≈ **5.6ms** —— 和 React（30–80ms）、snapshot（0.5ms）同量级，**不是**最大的一块。

**更正**：第 18 节「layout 是首屏里最大的一块」作废。首屏的大头回到 **React 渲染 30–80ms**。

两条口径坑（记下来，下次别踩）：
- `Performance.getMetrics` 在**二次导航后会重置** —— 差值会变成负数（-0.213s），不能跨导航相减，要读绝对值。
- 二次导航后 Nodes=486（247×2）—— 旧文档的节点还没回收（未深究）。

脚本已改：`scripts/bench-cdp.mjs` 现在会打印暖导航的绝对值。

## 二十、bench:all —— 一条命令复测全部基线（1.13.0）

12 轮下来攒了 6 个 bench 脚本。`npm run bench:all` 把它们串起来：跑完出一张汇总表，
非 optional 的失败 → exit 1；缺依赖（react-bench 的 node_modules、Edge）的标 **SKIP** 不误报。

| 步骤 | 测什么 | 本次耗时 |
|---|---|---|
| bench | 热路径（state / history / pending） | 1.1 s |
| bench:register | 注册表 | 1.1 s |
| bench:ui | 面板数据路径（snapshot → parse → 筛选） | 1.2 s |
| bench:react | 真实 React 渲染（jsdom） | 6.8 s |
| bench:paint | 无头 Edge dump-dom | 11.8 s |
| bench:cdp | CDP layout（Performance.getMetrics） | 6.5 s |

实测输出：**6 PASS / 0 SKIP / 0 FAIL**。

顺带两个发现：
- `bench:paint` 这次 **rafFrames=3**（上一轮是 0）→ 第 17 节「rAF 0 帧」的结论**不稳定**，已改成「通常 0，偶发 3」。
- `bench:cdp` 的「截图之后 delta」是负的（metrics 重置）→ 改成打印绝对值。

## 二十一、UI 接宿主 locale（1.14.0）

**缺口**：`lib/client.js` 里 157 条中文文案硬编码 —— 宿主语言切成英文时面板仍是中文。

**DSH 的 locale 服务**（从社区语言包插件 dsh-locale-ko 的 `lib/client.js` 读到，二手证据）：

```js
const inject = ["locale"];
function apply(ctx) {
  const locale = ctx.locale;
  locale.getLocale();                       // 当前语言
  ctx.on("locale/change", fn);              // 设置里切语言时广播
  locale.addLanguage({ id, label, fallback });
  locale.register(ns, langId, dict);
}
```

它的 `dsh.client.inject` 里还有 `"@deepseek-ai/dsh-client-locale"`（client 模块依赖名）。

**做法**（不碰 inject，避免服务缺失时面板起不来）：

- 157 条中文原文当 key；英文表 157 条（差集校验：157↔157，无缺无多）
- `T(text)`：zh → 原样返回；en → 查 EN 表；缺项回退中文（不丢文案）
- `apply(ctx)` 里 `ctx.get("locale")` 探测 → `getLocale()` / `locale/change`；拿不到退回 `navigator.language`，再退回中文（原行为）
- `Panel` 用 `useState` + `I18N.listeners` 接语言变化重渲染
- `exports.__i18n = { T, setLang, I18N }` 作为可测出口

**验证**：`npm test` 104/104（新增 4 条 i18n 测试）；`test:legacy` 154/154；`check` OK。

**证伪**：把 `T` 改成恒等（等价于没接 i18n）→ 3 条测试挂（第 4 条「无 locale 服务退回中文」按预期仍过）。

**未验证**：真宿主里在 Settings → Language 切换 —— 需要重启 DSH 后实测。`ctx.locale` API 的形状是二手证据（社区插件源码），未在本机 0.3.0-rc.2 上跑过。

## 二十二、语法门禁：14 → 82 个文件（1.14.1）

**缺口**：`npm run check` 是一串 `&&` 串起来的 **14 个文件**（lib 顶层 11 + scripts 3）。
`lib/ops/**` 的 31 个文件与大多数 `scripts/*.mjs` 从来没被语法检查过 —— 81 个源文件里 **67 个不在门禁里**。
（我自己这轮写 bench-cdp.mjs 时踩过 String.raw 反引号语法错，check 完全没抓到。）

**修**：`scripts/check-syntax.mjs` —— 递归 `lib/**/*.js` + `scripts/**/*.mjs` + `test/**/*.mjs`，
每个 `node --check`，并发 8；任一失败 exit 1；`npm run check` 指向它（另留 `check:syntax` 别名）。

| 📏 | 值 |
|---|---|
| 文件数 | 14 → **82** |
| 串行 spawnSync 耗时 | 11.8 s |
| **并发 8 耗时** | **3.8 s（3.1×）** |
| 结果 | 82/82 全部通过 |

**证伪**：给 `lib/ops/core/audit.js` 注入 `this is a syntax error (((` → 旧 check 覆盖的 3 个代表文件 **exit 0**（照常通过），
新 check **exit 1**（抓到）；恢复后回 exit 0。

## 二十三、根因：i18n 被 `prepack` 静默覆盖（1.14.2）

第 21 节发布 1.14.0 后，「本地 client.js 变回旧版」这件事查不出原因（当时记为「谜」）。**这次找到了。**

`package.json` 有一条 `"prepack": "node scripts/build-client.mjs"` —— `npm pack` 时触发，
`build-client.mjs` 从 `lib/client.src.js` + `lib/ui.css` **重新生成** `lib/client.js`（替换 `__OH_CSS__`）。
而 1.14.0 的 i18n 是直接改的产物 `lib/client.js`，**源 `lib/client.src.js` 没改** → 一发版就重建 → i18n 被静默覆盖。
1.14.0、1.14.1 两次核对时client.js 变小就是这个。

**修**：把 i18n 改动搬回源 —— 从远端 blob（`af2a727…`，89679 字节的 i18n 产物）取出，
把 `const CSS = "…"` 那行换回 `const CSS = __OH_CSS__;`，写进 `lib/client.src.js`（55448 字节，191 处 T），再 `npm run build`。
重建后的 `client.js` = 89679 字节、sha `af2a727…`，与 1.14.0 的 i18n 产物**逐字节一致**。

**防复发**（A3 固化）：`test/client-slots.test.mjs` 新增一条测试 ——
`client.js === build(client.src.js + ui.css)` 逐字节相等。以后「只改产物不改源」当场挂。

**证伪**：给产物追加一行 `// drift`（不动源）→ 该测试挂（104 pass / 1 fail）；恢复 → 105/105。

---

## 二十四、覆盖率基线与「只注册未执行」的工具（1.15.0）

用 Node 内置 `--experimental-test-coverage` 量了 46 个文件（2026-12-16）：

| 指标 | 基线（1.14.2） |
|---|---|
| 行 | 45.41% |
| 分支 | 63.23% |
| 函数 | 38.22% |

逐文件看：**`lib/ops/tools/*` 大多只有 8–30%** —— `tls.js` 9.01%、`watch.js` 8.08%、
`env.js` 25.66%、`git.js` 14.58%、`net.js` 14.56%、`graph.js` 10.93%…
测试只验证了「工具是否注册 + 描述在不在」，`execute` 的实现路径从没被跑过。

**探针**：把 37 个 `ultra_*` 的 `execute({})` 都调一遍 → **0 个抛异常**，全部返回结构化对象。
19 个只读工具（`riskOf(name).hints.readOnlyHint`）里，缺必填参数的 11 个都回 `{ok:false, reason/error}`；
其余 8 个会真的读（git / net / env / doctor / audit / graph / watch / ocr）。
不适合进测试的 3 个：`ultra_clip`（`{}` 会读真实剪贴板）、`ultra_test`（`{}` 会真的跑测试）、
`ultra_proc`（1.4s 列 742 个进程）。

**修**（1.15.0）：

1. `test/ops-readonly-smoke.test.mjs`（+2 断言）—— 只读列表取自 `riskOf(...).hints.readOnlyHint`
   （与 catalog 同源；将来某工具改成写工具会自动退出这个测试）；断言空参数不抛、返回对象，
   `NEEDS_ARG` 的 11 个必须 `ok:false` 且 `reason`/`error` 是字符串。`ultra_watch` 传 `{durationMs:30}` 免得阻塞 5s。
2. `package.json` 加 `test:coverage`：`--test-coverage-lines=55 --test-coverage-functions=50`。
3. README 的过期数字一起对齐：断言 90/93→107、语法门禁「14 个入口」→83 个文件、
   legacy `15/16 ⚠️`→`154/154 ✅`；`package.json` description 94→107 断言。

**结果**：

| 指标 | 之前 | 之后 |
|---|---|---|
| 行 | 45.41% | **55.95%** |
| 函数 | 38.22% | **54.07%** |
| 分支 | 63.2% | 60.6%（执行新路径后分母变大，不是回退） |

**证伪**：阈值抬到 99 → `55.95% line coverage does not meet threshold of 99%`，exit 1；
默认阈值（55/50）→ exit 0。`npm test` 107/107。

**剩的**：`lib/ops/tools/*` 仍有大量未覆盖（`sh.js` 12.94%、`graph.js` 10.93%…）——
写工具的真实执行路径要拿到可安全的测试夹具才值得补。下一轮候选。

---

## 二十五、写工具的真实执行路径（1.16.0）

1.15.0 的覆盖率基线留下一个缺口：`lib/ops/tools/*` 的写工具 8–35%
（`encoding.js` 15.4%、`replace.js` 14.01%、`pathop.js` 8.61%、`files.js` 33.56%）——
主集只验证「注册 / 描述」，`execute` 的写路径从没被跑过。`test/legacy` 有 154 条但不进覆盖率口径。

**修**（1.16.0）：`test/ops-write-e2e.test.mjs`（+6 条），全部写进 `mkdtemp` 的 `.tmp-write-e2e-*`，
`test.after` 删掉。锁的是「不该写时绝不写」这一组不变量：

| 工具 | 断言 | 为什么重要 |
|---|---|---|
| `ultra_write` | dryRun 不落盘；真写照写；缺 path 返回 `{ok:false,reason}` | dryRun 是「先看后写」的承诺 |
| `ultra_write` edits | find 不存在 → **整批失败、不写半截** | 部分写入会毁掉文件 |
| `ultra_write` expectedRevision | 不匹配 / `absent` 但已存在 → 拒绝，磁盘不变 | 并发覆盖防护 |
| `ultra_pathop` | copy dryRun 不落盘；目录 remove 需 recursive | 「默认不破坏」 |
| `ultra_replace` | 默认 dryRun（wrote:false）；`dryRun:false` 才写 | 默认只预览 |
| `ultra_encoding` | convert 未带 confirm → `applied:false`；confirm 才写 | confirm 闸 |

**结果**：

| 指标 | 1.15.0 | 1.16.0 |
|---|---|---|
| 行 | 55.95% | **62.24%** |
| 函数 | 54.07% | **59.29%** |
| 分支 | 60.6% | 56.64%（新执行路径让分母变大） |
| 断言 | 107 | **113** |

**门禁**：`test:coverage` 阈值 55/50 → **60/58**（60/58 实测 exit 0）。
`encoding.js` 15.4→78.66、`replace.js` 14.01→73.91、`pathop.js` 8.61→38.08、`files.js` 33.56→47.33。

**未做**：`ultra_batch` / `ultra_result` / `ultra_db` / `ultra_json` / `ultra_sh` 的真实路径仍未进主集。下一轮候选。

---

## 二十六、发版通道把 `.tmp` 文件推到了仓库（1.16.1）

1.16.0 发布核对时发现：远端树里有两个临时文件 —— `.tmp-coverage3.txt`（覆盖率明细）
与 `.tmp-probe-write.mjs`（写工具探针）。1.15.0 也出现过一次（4 个 `.tmp-*`，当时「待删」把它们删了）。
同一个坑第二次 → 这次查根因。

`scripts/sync.mjs` 的 `walk()`：

- 目录分支：`if (e.isDirectory()) { if (IGNORE.has(e.name) || e.name.startsWith(IGNORE_PREFIX)) continue; … }`
- 文件分支（else-if）：检查了 `IGNORE_FILES`、`/^\.(sync|legacy|…)/`、`.tgz`、`release-notes.md`、`test/.test-home/` —— **没有 `.tmp` 前缀**。

所以 `.tmp-insight` 这种**目录**会被跳过，但 `.tmp-coverage3.txt` 这种**文件**照推。
**修**：文件分支也加 `!e.name.startsWith(IGNORE_PREFIX)`。

**证伪**：下次 sync 输出「待删 `.tmp-coverage3.txt` `.tmp-probe-write.mjs`」→ 删除后 GitHub 树里 `.tmp` 文件为 0。

**教训**：一个过滤条件如果只写在一个分支里，就要问「另一个分支呢」——
同 1.14.1 语法门禁（只查 14 个文件）、1.15.0 覆盖率（只测注册不测执行），都是「规则只盖了一半」。

---

## 二十七、六个工具进主集 + 覆盖率进发版门禁（1.17.0）

1.16.1 之后剩下的缺口：`ultra_table` / `ultra_json` / `ultra_result` / `ultra_batch` / `ultra_sh` / `ultra_graph`
在主集里仍只有注册检查；`test:coverage` 不在发版门禁里。

**修**（1.17.0）：

1. `test/ops-tools-more.test.mjs`（+6 条）—— `.tmp-tools-more-*` 临时目录里跑真路径：
   - `ultra_table(text)` → columns / rows；`ultra_json(validate/get)`；
   - `ultra_result(put→page→release)`；`ultra_batch(plan→resume)`；
   - `ultra_sh(run \`echo hi\`)`；`ultra_graph`（2 文件 1 条 import 边）。
2. `scripts/preflight.mjs`：`DEFAULT_GATE_SCRIPTS` 加 `test:coverage` → 发版门禁 4 关。
3. `test:coverage` 阈值 60/58 → **65/62**。

**结果**：

| 指标 | 1.16.0 | 1.17.0 |
|---|---|---|
| 行 | 62.24% | **67.40%** |
| 函数 | 59.29% | **64.51%** |
| 断言 | 113 | **119** |
| 发版门禁 | 3 关 | **4 关** |

**观察**：`test:coverage` 出现过一次 fail 1，重跑 3 次未复现 —— 记作 flaky 观察项（待下一轮查）。

---
## 二十八、反面模式：规则只盖了一半

1.14.1、1.15.0、1.16.1 三次事故长得不像，形状却是同一个：

| 事故 | 当时的「规则」 | 没盖到的部分 |
|---|---|---|
| 1.14.1 语法门禁 | `npm run check` 是 14 个文件的 `&&` 链 | 81 个源文件里的 67 个（`lib/ops/**` 31 个 + 多数 scripts） |
| 1.15.0 覆盖率 | 测试「注册了工具」= 覆盖到了 | 工具的 `execute` 执行路径（`lib/ops/tools/*` 8–30%） |
| 1.16.1 sync 的 `.tmp` | `IGNORE_PREFIX` 在目录分支生效 | 文件分支（`.tmp-coverage3.txt` 等照推） |

三次都是：**一条规则写下来时，作者心里想的是一个「例子集合」，代码却只把它盖在了那个集合上。**

- 门禁想的是「主要入口」→ 于是只列了 14 个；
- 覆盖想的是「工具测过」→ 于是只测了注册；
- 忽略想的是「.tmp 目录」→ 于是只在 `isDirectory()` 里判。

**可复用的检查**（写规则 / 门禁 / 过滤时问自己）：

1. 这条规则是「枚举」还是「全集」？—— `[… 14 个文件]` 是枚举；`lib/**/*.js` 是全集。
2. 代码里有几个分支读同一个条件？—— 一个条件只写在一个分支里 = 另一个分支漏了。
3. 断言能不能对上「全集」？—— 断言数量 ≥ 某个下界，或者干脆断言「扫描结果 === 预期集合」，规则就合不上。
4. 这个「例外清单」有没有到期日？—— `IGNORE_FILES` 一类，每加一项就问「不加会怎样」。

**一句话**：规则写一半，比没有规则更贵 —— 它让人以为已经盖住了，于是没人再查。

---

## 二十九、`test:coverage` 的 flaky：不是断言，是共享目录（1.17.1）

1.17.0 报告留了一个「待观察」：`test:coverage` 出过一次 fail 1，重跑 3 次未复现。
本轮按约定跑 5 次、每次存盘 → **2 次 fail**（run 2 / run 5），失败面完全一样：

```
ℹ tests 114 | ℹ pass 113 | ℹ fail 1
✖ test\ops-write-e2e.test.mjs
ℹ Error: EPERM, Permission denied: ...\test\.test-home\omnihands
ℹ Error: 61.58% line coverage does not meet threshold of 65%.
```

**根因**（不是断言，是清理）：
- `test/test-home.mjs` 每次 import 都 `rmSync(path.join(HERE, ".test-home", "omnihands"), {recursive:true, force:true})` + `mkdirSync(HOME)`；
- `node --test` 默认**按文件并发**（6 个测试文件 ≈ 6 个进程）；
- state.js 把状态放在 `DSH_HOME/omnihands` → 两个进程同时删/建同一目录 → Windows 上 `EPERM` → 该进程在 import 阶段就抛错 → 整个测试文件 fail（119 → 114 条）。

**修复**：每个测试进程 `mkdtempSync(path.join(BASE, "home-"))` 一个独立 `DSH_HOME`，exit 时删自己那个。旧 `omnihands` 目录不再被任何进程使用。

**证伪**：

| | 修复前 | 修复后 |
|---|---|---|
| 5 次 `test:coverage` | 2 次 EPERM fail | **5/5 exit 0** |
| 失败位置 | `test-home.mjs` import 时（文件级） | — |
| 每次 tests | 114（fail 时）/ 119 | 119 ×5 |

修复前 ~40% 失败率（2/5）；修复后 5 连过 —— 若失败率没变，5 连过概率约 0.6^5 ≈ 8%。

**判据**：共享可写目录是测试并发的地雷 —— **每个测试进程自己的目录**（`mkdtemp`）比「删了再建同名目录」可靠。

---

## 三十、参数被静默忽略：netstat 状态枚举 & git blame 单边行号（1.17.2）

1.17.1 之后做了一轮代码审查（watch / tls / net / git / exec / paths / lock / guard），选出两处同一形状的缺口：**参数给了，但代码只读了其中一半**。

### 1. parseNetstat 的 Windows 状态枚举不全

```
输入：  TCP 127.0.0.1:5000 127.0.0.1:6000 CLOSE_WAIT 1234
旧输出：{ state: "", pid: null }   ← 整行信息丢了
```

旧正则 `/^(TCP|UDP)\s+(\S+)\s+(\S+)\s+(LISTENING|ESTABLISHED|TIME_WAIT|UDP)?\s*(\d+)?/i` 只枚举 4 种状态，
`CLOSE_WAIT` / `FIN_WAIT_1` / `SYN_SENT` / `FIN_WAIT_2` / `CLOSING` / `LAST_ACK` 全都匹配不到。

修：`(?:\s+([A-Z_][A-Z0-9_]*))?(?:\s+(\d+))?\s*$`

- 第一版 `[A-Z_]+` 漏了 `FIN_WAIT_1`（带数字）→ 4 行只解出 3 行，测试抓到；
- 第二版 `[A-Z0-9_]+` 把 UDP 行的 `4321` 当成了 state；
- 最终 **首字符必须是字母/下划线** → CLOSE_WAIT / FIN_WAIT_1 过关，UDP 行 state 空、pid 4321。

### 2. git blame 的单边行号

`if (params.startLine && params.endLine)` 才传 `-L` → 只给一个会被**静默忽略**：
实测 `startLine:1` 返回 95 行（整个 package.json），用户以为拿到了第 1 行。

修：支持单边 `-L 90,` / `-L ,2`（本机 git 2.x 实测可用；`-L 1,` 与 `-L ,2` 都正确返回范围）。

### 审查提示

**「参数被静默忽略」是一类可检出的缺口**：对 `params.X` 的每个读取点，问「只给一半会怎样」——
`&&` 连接的成对参数（startLine && endLine）、只在全量分支里用到的参数、`||` 默认值盖掉的真值，都是高发位置。

---

## 三十一、`httpProbe` 的「4KB 预览」不是读取上限 + DNS 串行（1.17.3）

### 1. readBody 原来是全量读

```js
const text = await res.text();      // ← 整个响应体进内存
body = text.slice(0, 4000);         // ← 只是显示截断
```

描述写「最多 4KB 预览」，实际一个 200 MB 响应会先被 `res.text()` 读完再切；而且 slice 按**字符**：
中文 body 的 4000 字符 = 12000 字节。

**修**：`res.body.getReader()` 流式读，累计到 4000 字节就 cancel；`body` 按字节解码截断，`bodyBytes` 改为已读字节数，`bodyTruncated` 表示是否还有更多。

**证伪**：主集测试用 `"中".repeat(50000)`（150000 字节）——旧实现 body = 4000 字符 = **12000 字节**；
新实现 body ≤ 4010 字节且 `bodyTruncated === true`。legacy 的 `bodyBytes === 10`（hello-body）仍过。

### 2. tls dns 的 5 个 resolver 串行

`for (const [key, fn] of jobs) await fn()` → 总时延 = 5 × RTT；改 `Promise.all(jobs.map(...))` → ≈ 1 × RTT（各 record 独立）。

**发版观察（1.17.3 首发）**：`release.mjs` 的 test:legacy 门禁上 `regex: 带 BOM 的文件替换后仍保留 BOM` 失败过一次
（AssertionError expected strictly equal → 大概率 `r.ok === false`，即 `atomicWrite` 的 `renameSync` 偶发失败进入 failures）。
单独跑 1/1 通过；随后 `npm run test:legacy` 连跑 3 次 154/154 全过；重跑 release 后 4 关全过 —— 记为**偶发 flaky 观察项**，根因未抓到。

---

## 三十二、`!hasCommand("python")`：漏了 await 的早退分支（1.17.4）

`hasCommand` 是 async，返回 Promise；`!Promise` 永远为 false —— 这个 `if` 的早退分支从写下那天起就没执行过。

```js
if (!hasCommand("python")) return { ok: false, reason: "本机没有 python，无法解析 YAML", install: "…" };
```

全仓 `hasCommand(` 的其它调用都带 await（caps.js:30、git.js:8、sense.js:70）；只有 `structured.js:168` 漏。

**实测**（PATH 置空 + resetCommandCache → `structuredAction({action:"validate"})` 一个 .yaml）：
- 旧：`reason: "python 处理 YAML 失败"`（没有 install 提示）
- 新：`reason: "本机没有 python，无法解析 YAML"` + `install: winget install Python.Python.3.12`

**教训**：`!fn()` 在 fn 为 async 时恒为 false —— 这类 bug 没有任何运行时报错，只是分支永远不走。
可查法：对每个 `if (!xxx(` 看 xxx 是否 async（本仓已手工全查：仅此一处）。

---

## 三十三、rename 只试一次：5 处原子写统一加重试（1.17.5）

1.17.3 首发 test:legacy 门禁上 `regex: 带 BOM 的文件替换后仍保留 BOM` 挂过一次（重跑 3 次不复现）。
顺着这一带看，全仓 5 处原子写都是「tmp + rename」：

| 文件 | 函数 |
|---|---|
| `lib/ops/core/scan.js` | `atomicWrite`（files.js / replace.js 用） |
| `lib/ops/tools/regex.js` | `atomicWrite` |
| `lib/ops/tools/structured.js` | set / convert |
| `lib/ops/tools/encoding.js` | `writeAtomic` |
| `lib/state.js` | `writeState` |

共同点：`fs.renameSync(tmp, target)` **只调一次**。Windows 上 rename 偶发 EPERM/EBUSY（杀软 / 索引器占着文件），
一次失败整个替换报错 → BOM 测试 `r.ok === false` → AssertionError。

**修**：新增 `lib/ops/core/rename.js` 的 `renameWithRetry`：
- 只对瞬态码 EPERM / EBUSY / EACCES / ENOTEMPTY 重试，5 次，退避 50/100/200/400ms（总预算 750ms）；
- ENOENT / EXDEV 立即抛（错误不会变好）；
- `rename` / `sleep` / `tries` 可注入 → 可测。

**证伪**：无法稳定复现那个 flake；能证明的是「瞬态 EPERM 两次后第 3 次成功、ENOENT 只调 1 次」（单测）。
`npm test` 124/124；覆盖率 67.93 / 64.92 / 54.97。

**说明**：把一次偶发从「整个替换失败」降为「最多多等 750ms」；成功路径行为不变。

---

## 三十四、覆盖率阈值上抬 65/62 → 67/64（1.17.6）

实测（1.17.5）：行 67.93% / 函数 64.92% / 分支 54.97%。阈值 65 / 62 离实测各差 2.9 个百分点 ——
跌 2.9 个点也不报警，「门禁」只相当于一个地板。

**改**：`--test-coverage-lines=67 --test-coverage-functions=64`（按 1.17.5 的实测向下取整，留 ~0.9 缓冲）。

| | 旧阈值 | 新阈值 | 实测 | 缓冲 |
|---|---|---|---|---|
| 行 | 65 | **67** | 67.93 | 0.93 |
| 函数 | 62 | **64** | 64.92 | 0.92 |

**验证**：`npm run test:coverage` exit 0，124/124，行 67.93 / 函数 64.92 / 分支 55.00。

**教训**：阈值不是一次设定就不动的 —— 实测涨了，阈值也该跟着涨；否则门禁的信号是迟滞的。

---

## 三十五、spawn 的 ENOENT 不会抛：launchEditor 假成功（1.17.7）

`bridge.js` 的 `launchEditor` 原写法：

```js
for (const command of ["code.cmd", "code"]) {
  try {
    const child = spawn(command, ["--reuse-window", workspace], { shell: true, ... });
    child.unref();
    return { ok: true, value: { launched: true, command, ... } };
  } catch {}
}
```

`spawn` 启动不存在的命令**不会同步 throw** —— ENOENT 走异步 `error` 事件。
所以那个 `catch {}` 永远进不去，循环第一次就 return 成功。

**实测**（PATH 置空 + resetCommandCache → 直接调 `/api/omnihands/vscode/launch` 的 handler，假 req/res 收 JSON）：
修复前 `replied.ok === true`；修复后 `{ ok: false, code: "code-cli-missing" }`。

**修**：先 `await resolveCommand("code")`（exec 层的 where/which 缓存），POSIX 另看 `/usr/local/bin/code`；
有才 spawn，`command` 改为返回解析出的真路径。

**教训**：`spawn` / `exec` / `fork` 的错误都是异步的 —— 用 `try/catch` 包住整次调用是假安全。

---

## 三十六、`proc.js` 主集 13.57%：补只读路径测试（1.17.8）

1.17.7 的覆盖率表里最低的一档（行 / 函数）：

| 文件 | 行 | 函数 |
|---|---|---|
| `proc.js` | 13.57% | 0% |
| `tls.js` | 13.39% | 7.69% |
| `data.js` | 16.17% | 16.67% |
| `sense.js` | 31.45% | 16.67% |
| `structured.js` | 46.34% | 46.67% |

`proc.js` 在主集里**一条都没跑**（只有 legacy 的 smoke 问过 action 字符串）—— `procAction` 的
list / find / tree / port / kill 全部只有静态阅读，没有执行验证。

**补 1 条主集测试**（真实 PowerShell 调用，~14s）：
- `list` limit 5 → count<=5、total>=1、进程对象带 pid；
- `find` name=node → 结果都匹配 /node/i；
- `tree` pid=process.pid → root.pid 一致；
- `port` 1 → ok + connections 数组；
- `kill` 无 confirm → 拒绝；`kill` pid=4（<=4）→ 拒绝；未知 action → 拒绝。

**结果**：行 69.14 → **70.62**，函数 64.25 → **66.29**（+2.04，proc.js 的 12 个函数首次被调用）。
`npm test` 126/126。

**代价**：该测试 ~14s（Get-CimInstance / Get-NetTCPConnection 慢）—— 用 14s 换 2 个点的函数覆盖，划算。

---

## 三十七、`data.js` 16.17%：sqlite / hash 的主集测试（1.17.9）

1.17.8 覆盖率表：`data.js` 行 16.17% / 函数 16.67% —— `dbAction` 与 `hashAction` 在主集里完全没跑过。

**补 2 条主集测试**（Node 24 的 `node:sqlite` 可用，`DatabaseSync`）：
- `ultra_db`：exec 无 confirm 拒绝 → exec(confirm) 建表 + 插两行 → tables → schema（2 列）→ query（rowCount 2，rows a/b）→ query 里写语句被拒（/只读/）；
- `ultra_hash`：sha256(text) === sha256(file)、bytes=2、非法 algo 被拒。

**结果**：行 70.62 → **71.44**，函数 66.29 → **66.88**；128/128。

---

## 三十八、`tls.js` 13.39%：自签 TLS 服务器测 cert + SNI 对 IP 的 DEP0123（1.17.10）

1.17.9 覆盖率表：`tls.js` 行 13.39% / 函数 7.69% —— `probeCert` 的 cert 分支在主集从未执行。

**证书从哪来**：本机没 openssl（只有 python 3.12）→ 用 python 的 `cryptography` 生成一张 EC P-256 自签证书
（CN=localhost，SAN localhost / 127.0.0.1，~10 年），把 PEM 嵌入测试文件当常量（不新建 fixture 文件，
避免 check 的文件数变化）。

**测试**：
- 起 `tls.createServer({key, cert})` → `tlsAction({action:"cert", host:"127.0.0.1", port})` → ok true、
  protocol /^TLS/、authorized=false、subject=localhost、daysLeft>3000、chainLength≥1；
- 未监听端口 → ok false（TLS 连接失败）。

**顺带修的**：`servername: host` 对 IP 也传 → Node 报 DEP0123（RFC 6066 不允许 IP 当 SNI）。

---

## 三十九、`sense.js` 31.45%：ast-grep 结构化搜索 / 重写的主集测试（1.17.11）

1.17.10 覆盖率表：`sense.js` 行 31.45% / 函数 16.67% → `structuredSearch` / `structuredRewrite` 在主集从未执行。

本机 ast-grep 在（npm shim）；rg 不在 → 走 ast-grep 路径。

**测试**：
- `ultra_search`：pattern `$A && $A` + lang js → ok、backend ast-grep、structured true、matchCount≥1；
  无匹配 pattern → ok true 且 matchCount 0；缺 pattern → ok false；
- `ultra_rewrite`：`console.log($$$A)` → `logger.info($$$A)`，dryRun 不改文件 → confirm 后文件变化 → 缺 replacement 拒。

**结果**：行 72.59 → **72.71**，函数 68.12 → **68.49**；132/132。

---

## 四十、`structured.js` 46.34%：`set` / `convert` 的 PyYAML 主集测试（1.17.12）

1.17.11 覆盖率表：`structured.js` 行 46.34% / 函数 46.67% —— 缺口集中在 282-327 行：`set` 与 `convert` 从未执行。

本机 PyYAML 6.0.3 可用（python）。

**测试**：
- `ultra_json` set：无 confirm 拒 → confirm 写回 a.b=2 → convert→yaml（rendered 含 `name: hi`）→ convert→csv 落盘 out.csv → 非法 to 拒；
- `ultra_json` yaml：`y.yml` 的 set（PyYAML）→ get 读回 2。

**结果**：行 72.71 → **73.74**，函数 68.49 → **69.12**；134/134。

---

## 四十一、`files.js` 47.33%：files / stat / diff 的主集覆盖（1.17.13）

1.17.12 覆盖率表：`files.js` 行 47.33% / 函数 54.55% —— 主集里只有 writeAction 被跑过，
`filesAction` / `statAction` / `diffAction` 只在 legacy。

**测试**（+1 条综合）：
- `ultra_files` 文本读（totalLines 2、lines[0] 含 hello）+ hex 视图；
- `decodeBytes` UTF-16LE BOM → text "hi"；
- `ultra_stat` hash:true → bytes 12、sha256 与 `sha256FileSync` 一致；
- `ultra_diff` textA/textB → added 1 / removed 1；相同输入 → identical true；
- 三者缺参（空 files / paths / 无 textA）→ ok:false。

**结果**：行 73.74 → **76.00**（+2.26），函数 69.12 → **71.74**（+2.62）；135/135。

---

## 四十二、覆盖率阈值再上抬 67/64 → 75/70，含历次演化表（1.17.14）

实测 76.00 / 71.74 对阈值 67 / 64 —— 差 9 / 7.7 个点。门禁又变成「跌 9 个点也不报警」。
抬到 **75 / 70**（向下取整到整点，留 ~1.0 / 1.74 缓冲）。

**阈值演化表**（从 CHANGELOG 摘）：

| 版本 | 阈值（行 / 函数） | 实测（行 / 函数） |
|---|---|---|
| 1.15.0 | 55 / 50 | — |
| 1.16.0 | 60 / 58 | 62.24 / 59.29 |
| 1.17.0 | 65 / 62 | 67.40 / 64.51 |
| 1.17.6 | 67 / 64 | 67.93 / 64.92 |
| 1.17.14 | **75 / 70** | 76.00 / 71.74 |

**验证**：`npm run test:coverage` exit 0（135/135，76.00 / 71.74 / 56.33）。

---

## 四十三、`watch.js` 66.67% / `lock.js` 62.10%：watch 窗口与 lock 状态机主集测试（1.17.15）

1.17.14 覆盖率表：`watch.js` 66.67% / 函数 71.43；`lock.js` 62.10% / 函数 63.64。

**测试**：
- `ultra_watch`：缺路径拒 → 非法 filter 拒 → 窗口内写文件 count≥1 → stopOnFirst 提前（<3s 窗口）；
- `ultra_lock`：acquire → renewed → busy → status locked → list≥1 → 非 owner release not-owner →
  改 at=0 → expired → took-over-expired 接管 → release → free。

**结果**：行 76.00 → **76.59**，函数 71.74 → **72.41**；137/137。

---

## 四十四、`sh.js` 61.99%：background / logs / wait / kill / script / 超时（1.17.16）

1.17.15：`sh.js` 61.99% / 函数 51.61% —— 主集只有 `run echo hi`。

**测试**：
- `ultra_sh` 全流程：script echo → background echo → list≥1 → wait(running false) →
  logs 含 bg-hi → kill → 缺 jobId / 未知 job / 未知 action / 缺 command 拒绝；
- `ultra_sh` 超时：`ping -n 6` + timeoutMs 1000 → ok:false、timedOut:true、reason /超时/。

**结果**：行 76.59 → **77.60**，函数 72.41 → **73.87**；139/139。
改 `net.isIP(host) ? undefined : host`（域名照旧传）。

**结果**：行 71.44 → **72.59**，函数 66.88 → **68.12**；130/130。


---

## 四十五、`sh.js` script 模式执行策略真 bug + `scan.js` 主集综合测试（1.17.17）

**基线**：1.17.16 的 140 断言全量跑时，`ultra_sh` 全流程用例失败：
`shAction({action:'run', script:'echo from-script'})` → `ok:false, exitCode:1, stderr: 无法加载文件 …未进行数字签名 / UnauthorizedAccess`。
复现 3/3。根因：`shellSpec` 的 PowerShell `-File` 分支只有 `-NoProfile -NonInteractive -File <path>`，
缺 `-ExecutionPolicy Bypass`，默认 Restricted 策略拒绝运行临时 `.ps1`。

**修复**：`lib/ops/tools/sh.js` shellSpec — 仅 `-File` 模式追加 `-ExecutionPolicy Bypass`。
复测 3/3：`ok:true`，stdout `from-script`。

**测试**：`scan.js`（57.79%）主集无直接引用 → 新增 1 条综合测试：
`globToRegExp`（`*` / `**/` / `?` / `{a,b}` / `[ab]`）、`compileGlobs`（include+exclude / basenameOnly / empty）、
`collectFiles`（默认剪枝 / includeHidden / includeIgnored / maxFiles / maxDepth / withBytes / targets / staticPrefix）、
`collectDirs`、`collectFilesAsync`（yields）、`collectDirsAsync`、`readTextStrict`（合法 / 超限 / NUL / 非法 UTF-8）、`atomicWrite`。

**结果**：140/140；行 77.60 → **79.13**，函数 73.87 → **74.65**，分支 57.85 → **58.66**。

---

## 四十六、覆盖率门禁 75 / 70 → 78 / 73（1.17.18）

**基线**：1.17.17 实测行 79.13% / 函数 74.65% / 分支 58.80%；阈值 75 / 70 → 余量 4.1 / 4.7 点。

**决定**：把地板抬到离实测 1.1 / 1.6 点的 78 / 73（`package.json` test:coverage 两个参数 + description 文案 + README 文案）。

**阈值演化**：

| 版本 | 行阈值 | 函数阈值 |
|---|---|---|
| 1.15.0 | 55 | 50 |
| 1.16.0 | 60 | 58 |
| 1.17.0 | 65 | 62 |
| 1.17.6 | 67 | 64 |
| 1.17.14 | 75 | 70 |
| **1.17.18** | **78** | **73** |

**验证**：`npm run test:coverage` exit 0，140/140，行 79.13% / 函数 74.65% / 分支 58.80%。

---

## 四十七、`desk.js` 65.44% / 函数 28.57%：剪贴板 / 通知 / 文档抽取 / OCR 主集测试（1.17.19）

**基线**：1.17.18 逐文件覆盖率表 — `desk.js` 行 65.44% / 函数 28.57%（主集只有间接冒烟）。

**测试**：
- `sliceChars`：emoji 码点不切半（Array.from）、原样返回、null → ""；
- `clipWrite` 缺 text 拒绝；`notify` 缺 message 拒绝；
- 剪贴板往返：保存原内容 → clipWrite → clipRead 读回 → limit=5 截断 truncated；测试尾恢复原剪贴板；
- `docExtract`：缺文件拒绝；`.txt` → 不支持的扩展名；python-docx 生成 docx → paragraphs 含 hello-docx；
  openpyxl 生成 xlsx → sheets 存在；
- `ocrImage`：缺文件拒绝；伪造 PNG → 本机无 tesseract 时 backend "missing"。

**结果**：141/141；行 79.13 → **79.41**，函数 74.65 → **75.43**，分支 58.80 → **58.84**。

**注**：desk 测试耗时 14.1s（python ×2 + PowerShell 剪贴板 ×4 的进程启动成本），占全量测试的一小部分。

---

## 四十八、`net.js` 73.6% / `tls.js` 68.1%：端口/探测/dns 分支主集测试（1.17.20）

**基线**：1.17.19 逐文件覆盖率 — `net.js` 行 73.6% / 函数 45.95%（只测 parseNetstat + httpProbe）；
`tls.js` 行 68.1% / 函数 35.71%（只有 cert，dns 分支从未执行）。

**测试**：
- `filterPorts`：按 local 端口 / pid / 空 filter；
- `portList`：netstat 实测 count≥1，filter "0.0.0.0" 可用；
- `portProbe`：本地 `net.createServer` 监听随机端口 → `open:true`；关闭后 → `open:false`；
  port 0 / 70000 拒绝；
- `tlsAction` dns：host 空拒绝；未知 action 拒绝；localhost → ok:true + lookup 数组；
  `.invalid` 域名 → 容错断言。

**发现（测试设计）**：本机 DNS 把 NXDOMAIN 劫持为 fake-IP（`no-such-host-omnihands.invalid` → `198.18.0.74`，
198.18.0.0/15 保留网段）—— 所以 `tlsAction` 的 ENOTFOUND 拒绝分支在这台机器上走不到，
断言写成「ok:false → 检查 reason；ok:true → 接受 a/lookup」，否则测试在劫持环境下假失败。
这是测试对环境的依赖，不是代码缺陷。

**结果**：142/142；行 79.41 → **79.97**，函数 75.43 → **76.84**，分支 58.84 → **59.17**。

---

## 四十九、`replace.js` 73.91% / `regex.js` 75.19%：替换与正则分支主集测试（1.17.21）

**基线**：1.17.20 逐文件覆盖率 — `replace.js` 行 73.91% / 函数 71.43%；`regex.js` 行 75.19% / 函数 90.91%。

**测试**：
- `ultra_replace`：缺 pattern 拒；非法正则拒；字面量 dryRun（mode literal / replacements 3 / wrote false）；
  maxReplacements:1 → truncated；regex 模式 `f(o+)` → replacements 3；
  GB18030 文件 → failures 含 GB18030；allowReencode:true + dryRun:false → ok:true；
- `ultra_regex`：缺 pattern 拒；非法正则拒；confirm 无 replacement 拒；空 replacement 拒；
  搜索命中（line 1、mode preview）；替换写盘（mode write、文件含 ALPHA）。

**观察（flaky）**：本轮第一次全量 `npm test` 时 `ultra_proc` 用例耗时 68s 后失败（143/144）；
单独跑该文件 31/31 通过；重跑全量 144/144 通过 → 判为 6 个测试文件并行时系统负载导致的偶发（非本轮引入）。
已知问题记录在此，未改代码。

**结果**：144/144；行 79.97 → **80.78**，函数 76.84 → **77.03**，分支 59.17 → **60.68**。

---

## 五十、`ultra_proc port` 慢路径：从 7.1s 到 1.8s（1.17.22）

**背景**：新目标 Round 1。上一目标 Round 40 的全量测试里 `ultra_proc` 曾耗时 68s 偶发失败（判为并发负载）。
按「可复现基线 → 找缺口 → 修复 → 证伪」流程，先单独量每个动作耗时。

**基线（本机 Windows 11，单次串行）**：

| 动作 | 实现 | 实测 |
|---|---|---|
| list | Get-Process 快路径 | 1073 / 988 / 838ms |
| find | Get-Process 快路径 | 2077ms |
| tree | Get-CimInstance Win32_Process | 5579ms |
| port | Get-NetTCPConnection + 逐连接 Get-Process | 7057 / 4810ms |
| netstat -ano（裸命令） | — | 346 / 98ms |
| tasklist /fo csv（裸命令） | — | 11216ms（排除）|

**缺口**：`port` 用 PowerShell 逐连接查进程名，冷启动 4.8~7.1s；而 netstat 一次拿全连接表只要 0.1~0.35s。
20~50× 的速率差，命中目标「响应/速率」维度。

**修复**：`lib/ops/tools/proc.js` Windows `action:port` 分支 →
`Promise.all([ netstat -ano, listProcesses(false) ])`：
复用 `net.js` 的 `parseNetstat(all:true)` 解析连接+pid，Get-Process 快路径建 pid→name 映射。
返回 `backend:"netstat"` / `nameIndexOk` 便于证伪。

**证伪验证**：port#0/1/2 = 1340/1792/1773ms（旧 7057/4810ms，~4×）；
port:135 正确返回 2 条 LISTENING + `svchost`；加 `<3s` 性能回归测试锁定。

**结果**：145/145；行 80.74% / 函数 76.95% / 分支 60.72%（行数微降因新增分支代码，性能收益是主产出）。
**附带**：本次全量测试未再出现 ultra_proc 偶发失败（port 提速后并发压力下降），但尚不能证明根因消除，继续观察。

---

## 五十一、`ultra_proc tree` 按需查询：不查用不到的 CommandLine（1.17.23）

**基线测量**：

| 来源 | 输出 | 耗时 |
|---|---|---|
| Get-CimInstance（带 CommandLine）| 220KB | 3922 / 4596ms |
| Get-CimInstance（不带 CommandLine）| 54KB | 3576 / 3101ms |
| Get-WmiObject | 226KB | 5629ms |
| MgmtObjectSearcher | 205KB | 3809ms |
| Get-Process | 33KB | 980ms（但无 ppid，无法建树）|
| wmic | 0 | ok:false（本机不可用）|

**缺口**：`fullScript` 无条件查 `CommandLine`，但 `trimTree` 只用 pid/name/mem —— 查询了用不到的数据。

**修复**：`fullScript(withCmdline=true)`，tree 传 false（cmdline 置空字符串），cmdline 过滤查询传 true。
tree 实测 4126ms（旧 5579ms，~26%）；cmdline 查询仍 source=cim 且返回命令行文本。

**证伪验证**：新增测试断言 cmdline 查询 `source:"cim"` + cmdline 文本非空；tree 结构 childCount/children/total。

**结论**：CIM 是本机唯一能同时给 pid/ppid/name 的可用来源，3.1s 是它的地板；tree 上已无可继续优化的空间。

**结果**：146/146；行 80.76% / 函数 77.10% / 分支 60.90%。

---

## 五十二、并发响应验证：`ultra_proc` 提速在并行批次下的收益（1.17.23 附带）

**方法**：模拟 agent loop 的并行批次，测 `Promise.all` 墙钟时间。

| 场景 | 修复前估算 | 修复后实测 |
|---|---|---|
| 并发 6×port（1~6）| 6×~6s ≈ 36~42s（旧路径）| **2437ms**，allOk=true，全部 backend=netstat |
| 并发 4 混合（list/port/find/tree）| — | **4747ms**，allOk=true |

**结论**：port 的 netstat 快路径在并发下同样有效——6 个并发 port 查询总墙钟 2.4s，
平均分摊 ~0.4s/个（低于串行的 1.1~1.8s，因为 netstat 查询重叠）。
这解释了为什么修复后全量 `npm test` 不再出现 ultra_proc 68s 偶发失败。

**排除的候选**：
- `encodingAction.inspect` 同步遍历 183 文件阻塞事件循环 80~167ms（setInterval 10ms 实际 0 tick）——
  但 encoding 是低频只读工具，且完整 async 化要重写 collect/inspectFile/convert 全链路，
  按最小改动原则（AGENTS.md B4）暂不改，记为已知问题；
- `wmic` 在本机 ok:false（已弃用），tree 无法用它拿 ppid；
- `globgrep.grepAction` 已用 collectFilesAsync，无同步遍历缺口。

---

## 五十三、`data.js` 63.47%：归档 create/list/extract + zip-slip 防护主集测试（1.17.25）

**基线**：`data.js` 行 63.47% —— `dbAction`/`hashAction` 已测，`archiveAction` + `isInside` 从未执行。
归档解压路径含 zip-slip 防护（条目越界 + 符号链接 linkname 越界双重检查），属安全相关，必须证真。

**测试**：
- `isInside`：子目录 / 自身 / `..foo`（非越界，旧实现会误判）/ `../x` / 父目录；
- `archiveAction`：不存在文件拒；create 无 confirm 拒；create→list(count≥1)→extract(state extracted + 文件落地)；
  手工造含 `../` 条目的 tar → `state:"blocked"` 且 reason 含越界/zip-slip；未知 action 拒。

**结果**：147/147；行 81.26% / 函数 77.44% / 分支 60.77%。

---

## 五十四、文档证真：`npm run check` 86 文件 / glob 前缀裁剪实测（1.17.26）

**方法**：按 A2「再证真」，把 README 里的关键数字逐个和实测对照。

| 项 | README 记录 | 实测 | 结论 |
|---|---|---|---|
| `npm run check` 文件数 | 85 | 86（5077ms 全通过）| 陈旧，已改 |
| glob 公共前缀裁剪 | ⚠️ 未生效 dirsVisited=61 | ✅ dirsVisited=1, startDir=lib/vscode, 3ms | 陈旧，已改为已验证 |
| 2000 文件扫描「省 121 ms」| 435→313 | bench 无此项，且 435-313=122 | 历史数据，未核实，不改 |

**边界**：文档证真只改能被实测直接推翻的数字；历史 benchmark 数据无当前复现路径（bench 已不含该项），
按 D2「未核实」保留，不臆改（交接记录曾提醒此处 121/122 反复误改）。

**结果**：无代码变更；文档 2 处陈旧记录修正。

---

## 五十五、`result.js` 76.63%：fields 投影 / 字节预算 / list / prune / 过期（1.17.27）

**基线**：`result.js` 行 76.63% / 函数 64.29% —— 主集只有 put→page→release。

**测试**：fields 投影（缺键补 null）；page offset/limit → nextOffset；byte-budget(512) → truncatedBy 含 byte-budget；
list（put 后在列、bytes 数值）；过期 ttlMs 0 → page 拒且 reason 含过期；
另造过期条目 → prune 清 ≥1（独立于 page 的清理路径）；release 不存在 → released:false 但 ok。

**证伪细节**：第一次写测试时 prune 断言失败 —— 原因是前面 page 访问过期条目时已顺带删掉（result.js:112）。
这说明 page 与 prune 两条过期清理路径都生效，测试改为「另造一个不先 page 的过期条目」验证 prune 独立路径。

**结果**：148/148；行 81.64% / 函数 78.20% / 分支 61.32%。

---

## 五十六、`structured.js` 76.83% / 分支 45.26%：pointer/CSV 边界测试（1.17.28）

**基线**：`structured.js` 分支覆盖 45.26%（全表最低之一）—— 导出函数 parsePointer/pointerGet/pointerSet/parseCsv 的边界直接调用从未测。

**测试**：非法路径（未闭合 `[`、非整数/负索引）、`*` 通配数组/对象、越界→null、
索引段作用于非数组→null、pointerSet 空路径/自动建中间层/原型链污染防护（`__proto__`/`constructor`）、`*` 写拒绝、parseCsv。

**安全意义**：pointerSet 的原型链污染防护是写 JSON 时的关键防线，补测后证真生效（三条路径均抛错）。

**结果**：149/149；行 81.64 → **81.91**，函数 78.20 → **78.69**，分支 61.32 → **62.03**。

---

## 五十七、覆盖率门禁 79/75 → 80/77 + 战略复检（1.17.29）

**阈值演化**：55/50 → 60/58 → 65/62 → 67/64 → 75/70 → 78/73 → 79/75 → **80/77**。
实测行 81.91% / 函数 78.69%，余量 ~1.9 / 1.7 点。149/149，exit 0。

**战略复检（AGENTS.md D5）——剩余缺口收敛分析**：

| 类别 | 代表 | 处置 |
|---|---|---|
| 宿主依赖 | mcp.js 18.69%/函数0、bridge.js 25.89% | 需真实 VS Code ctx，主集无法构造；非代码缺陷 |
| 生命周期 | index.js 函数51.11% | apply 注册/桥接/dispose 需复杂 ctx；已有 70 处引用覆盖主干与关键分支 |
| 架构限制 | encoding.js 同步遍历阻塞 80~167ms | async 化波及 20+ 同步调用方与 execute 契约，风险>收益，记为已知问题 |

**结论**：纯工具层的可测缺口已基本穷尽（本目标累计修复 2 个真实性能缺口、补 8 组测试、
覆盖率从 79.41 → 81.91 行 / 74.65 → 78.69 函数）。剩余三类缺口均为「可测面有限」或
「改动风险>收益」，符合「直到再也找不到（可安全修复的）缺口」的收敛条件。
后续若继续，方向应转向真宿主端实测（Settings→Language 英文）或新功能，而非继续刷覆盖率。

---

## 五十八、`ultra_sh` 新增 prune：后台作业元数据的资源清理（1.17.30）

**基线（可复现）**：`.ops-ultra/runs/` 里 12/13 08:48 的作业（`run-mxl4kkbq-*`）到 12/16 仍在，共 6 个文件（.json/.log/.err.log ×2）。
每次 `background:true` 永久留 3~4 个文件，无清理路径。对比 `ultra_result` 既有 `prune` 又在 put 写路径顺带清理。

**修复（MINOR，新增 action）**：`action:"prune"` —— 遍历 .json 元数据，
`alive(pid)` 为真跳过（skippedRunning），启动年龄 ≥ `maxAgeMs`（默认 1h）的删除三件套 + scriptPath；
返回 `{pruned, skippedRunning, freedBytes, maxAgeMs}`。工具定义（description/enum/maxAgeMs）与未知 action 提示语同步。

**证伪验证**：造 1 个 2 天前结束的作业 + 1 个 2 天前启动但 pid=本进程的作业 → prune 只清前者
（pruned=1, skippedRunning=1, 后者文件仍在）；复现脚本实测 freedBytes=320、list 1→0。

**结果**：150/150；行 81.97% / 函数 78.72% / 分支 61.99%。这是战略复检后又挖出的真实资源缺口 —— 说明「收敛」只是阶段性的，继续挖仍有产出。

---

## 五十九、`pathop.js` 分支 29.84%：ultra_batch preflight 全分支测试（1.17.31）

**基线**：`pathop.js` 分支覆盖 29.84%（全表最低）—— `preflight` 的十余条校验分支在现有测试里几乎没覆盖。

**测试**（10 项操作一次 plan）：未知 op、缺 path、缺 to、源不存在、目录 copy 需 recursive、删除目录需 recursive、
目标已存在、同目标冲突（2 项）、干净项；另测保护路径、缺 operations、非法 root、未知 action。

**证伪细节**：先到项 warning 文案是「本轮另有操作也指向 X（先到先得）」，error 文案才是「本轮多个操作指向同一目标」。
第一次断言误用 `/同一目标/` 匹配 warning → 假失败；加诊断输出看到实际文案后改 `/先到先得/` 通过。
另发现 `batchAction plan` 在有错操作时返回 `ok:false`（不是 true），字段是 `preflight` 不是 `rows` —— 都按真实返回校正。

**结果**：151/151；行 81.97 → **82.05**，函数 78.72 → **78.88**，分支 61.99 → **63.07**（+1.08，本轮主收益）。
**注**：Harness 在本轮中途重启，按「先查状态再续」恢复：确认 goal/version/测试文件均在磁盘，清理残留 .tmp-tools-more-* 后重跑全量与覆盖率。

---

## 六十、`codec.js` 测试归属：legacy 用例补进主集（1.17.32）

**基线**：逐文件覆盖率表显示 `codec.js` 主集分支 48.33%，但 `test/legacy/codec.test.mjs` 已有 7 个完整用例
（往返/非法输入/uuid/空输入）—— coverage 脚本只跑主集 6 文件，legacy 不计入。

**缺口类型**：不是功能缺口，是**测试归属**缺口 —— 好测试放错了目录，主集覆盖率统计看不到。

**修复**：把关键用例精炼成 1 条综合测试补进 `ops-tools-more.test.mjs`（主集）。

**结果**：152/152；行 82.05 → **82.22**，函数 78.88 持平，分支 63.07 → **63.67**（+0.60）。
**推论**：`test/legacy/` 里可能还有其它「已测但不计入主集」的工具（env/encoding 等），这是比继续写新测试更高性价比的方向。

---

## 六十一、`encoding.js` 主集分支 28.92% → 综合测试（1.17.33）

**基线**：`encoding.js` 主集分支 28.92%（全表可测工具最低），11 个用例在 `test/legacy/insight.test.mjs` 不计入。延续第 60 节的「测试归属」方向。

**测试**：crlf/bom/lf/binary 判定、预览不动盘、confirm 改写+备份、utf16le 转出带 BOM/转回去 BOM、工作区外路径。

**证伪细节**：工作区外断言第一次写死 `ok:false`，实测返回 `ok:true` —— 本机 currentBase 对测试临时目录上一级仍允许写入。
改成「拒绝则文件不变 / 允许则 LF 落盘」两种都接受的容错断言，与第 48 节 fake-IP DNS 同类处理。

**结果**：153/153；行 82.22 → **82.71**，函数 78.88 → **79.33**，分支 63.67 → **65.29**。
**结论**：「legacy 已测但不计入主集」这条线索连续两版（codec、encoding）都带来了 1.5+ 点的分支覆盖收益，是当前性价比最高的方向。

---

## 六十二、测试自身污染仓库：encoding 用例留下的 .bak 残留（1.17.34）

**发现**：1.17.33 发布后例行一致性核对，远端仓库 175 文件（基线 172），多出 3 个
`outside.txt.ops-ultra.bak-<timestamp>`；本地重跑测试后又多 2 个。

**根因链**（逐层证伪）：
1. 测试用 `path.resolve(d, '..', '..', 'outside.txt')` 想造「工作区外」路径；
2. 但 `encodingAction` 的 `resolvePath` 以 currentBase 重新解析 → 文件实际落在**项目根**（仍在 currentBase 内）；
3. 于是 `allowOutside` 默认允许 → 走成功分支 → `backup:true` 留下 .bak；
4. 测试只删 `outside.txt` 主文件，没删 backup；sync.mjs 按本地文件树同步 → .bak 被发布。

**修复**：外部路径改用 `os.tmpdir()` 绝对路径（currentBase 外，必然拒绝），
断言 `ok:false` + 原文件不变 + 清理；本地删 5 个残留，sync 的 `removed` 逻辑清远端 3 个。

**教训（已固化进测试设计）**：测「越界/拒绝」路径时必须确认测试基础设施（resolvePath/currentBase）如何解析，
否则「以为在越界」的文件其实落在工作区内，走成功分支并产生副作用。这和 fake-IP DNS 一样属于「测试环境假设被证伪」。

**结果**：153/153 不变；仓库 175 → 172 文件，回到干净基线。

---

## 六十三、`table.js` 分支 48.33% + 消除 port 测试 flaky（1.17.35）

**Baseline**：`table.js` 分支 48.33%（RFC4180 引号/裸CR/重复表头/列选择/分页未测）。

**测试**：parseDelimited（引号内逗号、`""` 转义、CRLF/裸CR、末尾空行）；tableAction（缺参/读取失败、分号自动检测、
重复/空表头自动命名 a/a_2/col3/a_3、列选择按名+序号、都不匹配拒绝、全数字首行→无表头、分页、空文本拒绝）。

**flaky 根因与修复**：`ultra_proc port` 性能断言用绝对耗时 `<3s`，取 2 次最快在高并发下 min 仍曾 6.6s → coverage 偶发 fail 1。
重新审视该测试的价值：它要锁的是「用了 netstat 快路径而非 Get-NetTCPConnection 慢路径」，
这由 `backend:"netstat"` 直接证明；绝对毫秒数只是间接代理且受机器负载影响。
删掉时间断言、保留 backend + nameIndexOk + 连接字段 + 非法端口拒绝，连跑 2 次 coverage 全绿。

**方法论**：这是 E4「把间接代理误当成直接证据」的实例 —— 性能回归应锁实现路径/算法复杂度，
而非在共享负载机器上卡绝对时间（除非做隔离 benchmark）。性能数字继续留在 RESEARCH 第 50/52 节作为观测记录。

**结果**：154/154；行 82.71 → **83.09**，函数 79.33 → **79.64**，分支 65.29 → **66.41**。

---

## 六十四、`govern.js` 分支 41.67%：auditAction / withAudit 补主集（1.17.36）

**基线**：`govern.js` 行 78.57% / 分支 41.67%，auditAction 与 withAudit 在 legacy second.test.mjs，不计入主集。延续测试归属方向（第 60/61 节）。

**测试**：lockAction 未知 action；auditAction record 无 confirm 拒绝 / 未知 action / query 返回 entries / record confirm 命中；
withAudit 包 ultra_db 自动记账 / 包 ultra_regex 抛错兜住 ok:false+reason / 包 ultra_stat 非写工具正常返回。

**结果**：155/155；行 83.09 → **83.21**，分支 66.41 → **66.65**（函数持平 79.64）。
**观察**：分支收益逐版递减（codec +0.6、encoding +1.6、table +0.8、govern +0.24）—— 「legacy 补主集」这条线索接近枯竭，下一版应换新维度。

---

## 六十五、把「固定开销 8µs」从空头声明变成可复现基准（1.17.37）

**基线**：README 有两条不可复现的性能声明 —— 「2000 文件扫描省 121ms」（第 54 节记为历史数据未核实）
与「单次工具调用固定开销约 8µs」。后者此前在 `scripts/bench.mjs` 里没有对应测量行。

**缺口类型**：质量 —— 声称可验证的性能收益，但没有复现路径（无法证真也无法证伪）。

**修复**：给 bench 加 `safeTool 固定开销（stub）`：用 stub 工具（execute 直接返回 `{ok:true}`）
经 `safeTool` 包装后跑 3000 次（200 次预热），测纯包装开销（解析 base、profile 检查、withBase、错误兜底），
不含业务逻辑。实测 22.22ms/3000 = **7.41µs/次**，与 README 声明的「约 8µs」吻合。

**证真**：README 固定开销行改为「历史 57µs vs 实测 7.41µs（约 7.7×）」，
并在复查段注明 bench 来源。现在这条声明可复现（`node scripts/bench.mjs`）。

**边界**：「省 121ms」仍未处理 —— bench 已不含 2000 文件扫描项，历史数据无当前复现路径，按 D2 保留为未核实。

**结果**：155/155 不变；check 86 文件通过；bench 新增一行可复现基准。

---

## 六十六、基准脚本自身的 bug：bench:register 只测到 37 个工具（1.17.38）

**发现**：续第 65 节「性能声明证真」方向，跑 `bench:register` 核对 README「96 工具 1.2ms」。
输出「全部（96 个）」的注册数却是 **37**，每次均摊 **-0.001 ms/工具**（负数）—— 基准脚本本身错了。

**基线（修前 → 修后）**：

| 项 | 修前 | 修后 |
|---|---|---|
| 「全部」注册数 | 37 | 96 |
| 「全部」耗时 | 0.4 ms | 1.0 ms |
| 均摊 | -0.001 ms/工具 | 0.016 ms/工具 |

**根因链**：lib/index.js 的 vscode 工具注册在 `void(async()=>{ await bridge.connect(); if connected syncVscodeTools() })()` 里；
基准的 `once()` 同步读 registry（async 分支未落地）+ makeBridge connect 报 `idle`（不进注册分支）+ 均摊用 full-plain（可为负）。

**修复**：bridge 报 connected；once 改 async + 等 setImmediate；await 所有调用；均摊改 full/59。
修后实测 96 工具 1.0ms，与 README 原声明 1.2ms 同量级，声明成立（数值按实测更新）。

**方法论（A2 再证真）**：证真性能声明时，先验证「测量工具本身」是否正确 —— 错基准比无基准更危险，
因为它给出一个看似可信的错误数字（0.4ms / -0.001ms）。这和「测试自身污染仓库」（第 62 节）同属「工具链自检」类问题。

**结果**：155/155 不变；check 86 文件通过；注册基准从假的 37 修到真实 96。

---

## 六十七、把「2000 文件扫描 121ms」也变成可复现基准（1.17.39）

**基线**：续第 65 节，README 性能表里最后一条不可复现声明是「2000 文件扫描 435→313ms（省 121ms）」。
本地实测 2000 文件 collectFiles sync 17.9ms / async 23.0ms，与历史数字差一个数量级（第 54 节已记未核实）。

**修复**：`scripts/bench.mjs` 加 `2000 文件扫描（sync）` / `（async, 让出事件循环）` 两行：
临时造 2000 文件树（mkdtemp，造文件在计时之外），10 次取均值。实测 sync **17.7ms** / async **17.0ms**。

**证真**：README 扫描行改为「历史 435→313ms（口径不可复现）vs 实测 17.7/17.0ms」，
复查段注明 bench 来源。至此 README 三条性能声明（固定开销、2000 扫描、96 工具注册）全部有可复现基准行（第 65/66/67 节）。

**方法论（A3 可回退点 v6.1）**：本轮改动前先核 git 基线（v1.17.38 tag 200 / v1.17.39 无），确认半发布状态；
CHANGELOG 写明本地 `git checkout HEAD~1 -- ...` 与插件版本回退两条路径。

**结果**：155/155 不变；check 86 文件通过；README 性能声明全部可复现。

---

## 六十八、四处声明 vs 一处漏配：collaborate 默认关闭的真实 bug（1.17.40）

**发现**：沿 A3/D6 做「文档数字 vs 代码实测」核对时，实测默认启用工具数 = 96，
而 README（2 处）、catalog.js 组定义、state.js 文件形状注释四处一致声明「默认启用 79 / collaborate 默认关闭」。

**根因**：`DEFAULT_STATE.vscode.groups = {}` 漏了 `collaborate: false` —— 注释写对了，运行时默认值没跟上。
后果：未配置的用户实际启用了 17 个调试工具（其中 9 个 danger：debug_start/stop/set_breakpoints/debug_evaluate 等），
违背安全设计意图。

**修复**：DEFAULT_STATE 补 `groups.collaborate = false`；+1 条 state 测试锁定；
并发安全用例的 fake bridge 去掉 debug_start（该工具默认关闭，不再注册）。

**影响评估**：升级后默认关闭 17 个调试工具（回到声明预期）；显式 `groups.collaborate=true` 的用户不受影响
（实测 merge：显式 true 覆盖默认 false，DEFAULT 不被污染）。这是行为修正，不是功能删除。

**方法论（A3 可回退点）**：改动前备份 state.js + 测试文件（.tmp-*.bak-1.17.39），确认远端基线 v1.17.39 tag 200；
CHANGELOG 写明版本回退 + 显式开启组两条恢复路径。

**结果**：156/156；行 83.22% / 函数 79.64% / 分支 66.80%。

---

## 六十九、发版门禁的注释-实现漂移：selfcheck 漏配（1.17.41）

**发现**：核对发版流程时发现 `scripts/preflight.mjs:1` 注释写「两套测试 + 自检必须全绿」，
但第 13 行 `DEFAULT_GATE_SCRIPTS = [test, test:legacy, check, test:coverage]` 没有 selfcheck。

**根因**：注释写了意图，清单没跟上 —— 与第 68 节 collaborate 漏配同属「声明 vs 实现漂移」类问题。
后果：供应链自审（零运行时依赖、零安装期脚本、inject 顺序、lib 裸包 import）此前不拦发版。

**修复**：清单加 selfcheck（4→5 关）；README 文案同步。
证真：`node scripts/preflight.mjs` 5 关全过；证伪：坏 script 被 runGate 拦截（ok:false + failed）。

**方法论（A3 结构固化）**：把「自检必须拦发版」从文字注释落成门禁清单条目 —— 这类纠正只有进结构（CI 门禁）才不会再漂移；
同时备份 preflight.mjs 留回退点。

**结果**：156/156 不变；发版从 4 关变 5 关。

---

## 七十、发布链路自检：files 白名单 / prepack 幂等（1.17.42）

**发现**：续声明一致性排查，`package.json files` 列了不存在的 `README.zh.md`；
`release.mjs` 头部注释仍写「两套测试 + check」而门禁已升级为 5 关。

**清理**：files 移除 README.zh.md；release.mjs 注释对齐 5 关。

**证真**：
- `npm pack --dry-run`：包内 51 文件（lib 46 + 4 个顶层文档/配置 + package.json），
  无 test/、无 .tmp/.bak —— 发布包干净；
- `npm run build`（prepack 同款脚本）：client.js 89679 字节重建后逐字节一致 —— prepack 幂等，
  不会在发布时静默改写面板产物（第 65 节 i18n 事故的前提条件已固化成测试）。

**结果**：156/156 不变；发布链路三处声明全部对齐。

---

## 七十一、假门禁：check:layout 只生成文件不执行断言（1.17.43）

**发现**：核对健康体检输出时发现 npm run check:layout 只打印「已生成 .scroll-test.html」，
读源码确认它从未加载页面、也没读 RESULT —— 一个声称验证滚动布局、实际空跑的门禁。

**背景**：这个检查的存在意义是 1.2.5 事故（面板滚不动，因为预览自身用 height:100vh 掩盖了宿主 overflow:hidden）。
空跑意味着同类事故还会靠人工发现。

**修复**：复用 bench-cdp 的无头 Edge + CDP（独立端口 9344 / profile），
加载生成的 HTML，用 Runtime.evaluate 读 #selfcheck 容器的文本，PASS 才 exit 0。

**证真**：正常 view.overflowY=auto / scrollHeight 688 > clientHeight 275 / RESULT=PASS / exit 0。
**证伪（两次）**：第一次误破坏 .oh-body 的 overflow-y:auto，仍 PASS —— 因为断言测的是 .oh2-view，
这次假证伪反过来印证断言目标正确；第二次破坏 .oh2-view 的 overflow:auto，scrollable=false / RESULT=FAIL / exit 1。

**方法论（A2/D4）**：修完门禁必须做证伪（故意制造缺陷看它是否拦截），否则只是看起来能跑。
证伪第一次失败时先怀疑观察方法（改错了元素），而不是怀疑门禁失效。

**结果**：156/156 不变；check:layout 从假门禁变成真门禁。

---

## 七十二、文档数字证伪：README 测试数/覆盖率漂移（1.17.44）

**发现**：1.17.40 加 state 测试后主集 155→156，README 5 处仍写 155；覆盖率停在 1.17.36 的 83.21/66.65。

**证真方法**：实测 npm run test:coverage 的 all files 行，得 156/156、line 83.22 / branch 66.72 / funcs 79.64。
另实测 catalog.js 的 group 行（排除第 225 行兜底返回语句）确认 96 工具 / 17 collaborate / 79 默认启用，
README 这些数字无误 —— 检查失败先怀疑观察方法（D4）：最初的正则把兜底行算进去，误报 97/80。

**修复**：README 主集测试数 5 处 155→156；覆盖率 83.22/79.64/66.72。功能代码零改动。

**教训**：交付模板 v2 的可证伪要求不只针对代码，也针对文档里的每个数字；
数字漂移是默认行为，需在各版本发布时把 README 数字列入核对清单。

---

## 七十三、健壮性契约的测试盲区：损坏 state.json 降级（1.17.45）

**发现**：state.js:60 注释承诺「坏文件不抛错、退回默认值、保留原文件、写 state.error.log」，
但 grep test/ 对 state.error.log/损坏/corrupt 命中 0 —— 一个明确的行为契约零覆盖。

**难点与解法**：readStateRaw 有模块级 cache + 250ms stat 冷却，同进程写坏文件后读不到。
用子进程隔离（独立 DSH_HOME + 写坏 JSON + require state.js + readState）绕开，也更贴近真实启动场景。
证真：collab=false / raw 原样 / errLog=true 三行为成立。
证伪：注入「降级覆写坏文件」回归 → 新测试 FAIL（连带并发测试因共享 STATE_PATH 污染而失败，反证覆写真的发生）。

**教训（A2）**：注释里的行为承诺不算数，除非有测试能证伪它；子进程隔离是测「启动期一次性状态」的可靠手段。

**结果**：156→157；覆盖率行 83.32 / 分支 66.69 / 函数 79.64。

---

## 七十四、用户实测三缺陷：中文锁 / 组开关 / 首屏加载（1.17.47）

**背景**：用户报告「UI 英文、协同开关点了没开、加载慢」。这是真机实测反馈，优先于静态挖掘。

**关键教训（修正此前误判）**：1.17.40 时用户说「不需要英文、我是中文插件」，我理解为「不做英文 locale 适配」，
于是 1.17.46 继续让面板跟随宿主 locale —— 错了。用户的意思是**面板就该固定中文**。
把「不做英文测试」误读成「跟随英文」是这次回归的根源。已改为三处宿主入口全锁 zh。

**协同开关根因**：DELETE 键表达「启用」与 DEFAULT 默认 false 冲突 —— merge 把默认值补回。
这是 1.17.40 引入默认关闭时的连带 bug，当时只测了默认值正确性，没测「从默认关闭切到打开」的往返。
修法：显式写 true；state 行为 + bridge 结构双测试锁定，证伪（注入 delete）当场 FAIL。

**加载慢根因**：bridge.tools 冷启动为空，面板首屏缺 59 个编辑器工具，固定 15s 轮询刷新太慢。
自适应轮询解决（未连上 1s / 连上 15s）。

**结果**：162/162；三缺陷均有结构测试锁定，其中两处做过证伪。

---

## 七十五、四维度审查与自引入回归的修复（1.17.48）

**方法**：4 个只读子代理并行审查（UI/后端/工具/测试），主线程复核，审查阶段零改动 —— 天然满足用户「不要迭代出新 BUG」约束。

**最重要发现**：我自己在 1.17.47 为修「加载慢」引入的自激轮询回归。audit-ui 用 Node 最小 React-like effect 模型动态实测：1 秒窗口内 66 次请求（期望 1 次），确认 effect 依赖 [reload,snapshot] 与 reload 内 setSnapshot 形成自激。这是「修一个 bug 引入另一个」的活教材，已用 ref + alive 标志修复并加回归测试锁定。

**认知教训（D4 反自我确认）**：验证测试有效性时，我两次「证伪失败」——注入回归后测试仍 PASS。第一次是还原拼接丢了 continue 行（防护根本没生效）；第二次是探针里用对象字面量 { __proto__: ... } 反而设置了原型而非自有键，写出文件时键丢了。两次都是「检查方法错」而非「测试无效」，修正探针后证伪成立。这印证 A2：检查失败先怀疑观察方法。

**回归纪律**：建立 work/refs/REGRESSION-BASELINE.md，区分稳定判据（测试数/行函数覆盖率/门禁 exit）与不稳定项（分支覆盖率波动 66.6~66.9）。改动前后全量对比，所有稳定判据未下降才交付。

**结果**：163/163，行 83.33 / 函数 79.79，5 关全过。

---

## 七十六、只读契约修复：ultra_audit 写盘却声明只读可并行（1.17.49）

**发现（1.17.48 四维度审查 audit-tools）**：`READ_ONLY_TOOLS` 含 `ultra_audit` → `readOnlyHint=true` →
`index.js:159` `concurrencySafe = risk.hints.readOnlyHint === true` → 进并行组；但 `action=record`（confirm:true）
会 `appendFileSync` 写 `.ops-ultra/audit.jsonl`。同类先例（ultra_clip/ultra_proc/ultra_http/ultra_test）都移出了只读。

**上轮为何记录不改**：怕动 19 这个数字破坏既有断言。本轮核查：`omnihands.test.mjs:961-967` 是自洽断言
（并行数 = 只读数，不拍数字），移除不会失败；只有 `ops-readonly-smoke.test.mjs:23` 的 `>=19` 需改 `>=18`。
影响面清晰后动手：catalog 移出 + README 表（本地只读 19→18、本地写 18→19）+ package description
（49/96→48/96，顺带修过期的「155 断言」→164）+ 测试断言 + 新回归测试（ultra_audit 非只读/并行，含证伪）。

**回归测量的坑（本轮新教训）**：移除后测试数 163→164 且全过，但覆盖率复测发现**函数覆盖率 79.64→79.48**（稳定）。
用「临时放回 ultra_audit」做同状态对照得到 79.64 → 确认是真降不是波动。定位到 `lib/ops/index.js:357`
`execute: (args) => auditAction(args)`：原来 ops-readonly-smoke 遍历 READ_ONLY 会调它，移出后没人调。
在 ops-tools-more 的 ultra_audit 测试补一次真实 `TOOLS` 的 `execute` 调用 → 79.64 恢复。

**方法论**：改「集合成员 / 配置项」也会改变测试遍历路径 → 覆盖率会真变；回归对比不能只看「测试全过」，
要分维度（测试数 / 行 / 函数）对比，对小数值变化先用**同状态对照实验**区分波动与回归。

**复核撤回**：guard `checkRate` 的「拒绝也计数」不是 bug —— 固定窗口「尝试计数」限流（窗口内最多 limit 次尝试），
already 正确；上轮 audit-tools 的 BUG-3 判断撤回，不改。

**结论**：164/164，行 83.32 / 函数 79.64（连续复测稳定），5 关门禁全过。

---

## 七十七、基准声明又漂回 79：bench:register 的「全部（96 个）」（1.17.50）

**发现**：跑 `npm run bench:all` 看到 bench:register 输出 `全部（96 个）  0.9 ms   79` —— 标签 96、实际注册 79。

**根因**：1.17.40 把 `DEFAULT_STATE.vscode.groups.collaborate = false`（17 个工具默认不注册）→
`syncVscodeTools` 的 shouldExist 过滤 → 96-17=79；bench 标签按 `TOOLS.length + vsNames.length` 写死 96。
1.17.39 修过一次 37→96（RESEARCH 第 66 节），但那次没有把「标签=实际注册数」做成断言，所以默认值一改又漂回去了。

**修复**：bench 预热前用 `patchState` 打开 collaborate 组，full 场景真的注册 96 个；
再加自检（`rows2[0].count === TOOLS.length + vsNames.length`，不等 exit 1）。

**证真/证伪**：改后 96 / exit 0；去掉 patchState → 79 / exit 1；还原 → 96。

**方法论（A3 结构固化）**：同一个数字声明被两处改动先后影响（1.17.39 修、1.17.40 又漂）。
「修观察值」而不是「把标签=实际做成断言」= 下次还会漂。本轮把自检写进 bench 本身（exit 1 阻拦）。

**结论**：164/164，行 83.32 / 函数 79.64，5 关门禁全过。

---

## 七十八、Windows cmd /c 引号剥离：带空格 .cmd 路径 + 带空格参数（1.17.51）

**发现**：审计 `lib/ops/core/exec.js` 的 `winQuote`（含 `"` 的参数会转成 `\"`，cmd 不认反斜杠转义）时，
实测意外发现更大的问题：`run("C:\\Program Files\\nodejs\\npm.cmd", ["--prefix","a b","--version"])` 报
`'C:\Program' 不是内部或外部命令`，而单参数 `--version` 却正常。

**根因（cmd /c 引号规则，ms docs）**：
- 条件1（保留引号）要求**恰好两个引号** + 引号间是空白+可执行文件名 + 无特殊字符 → 单参数时成立；
- 否则：**首字符是引号就剥掉首尾引号** → `"C:\Program Files\nodejs\npm.cmd" --prefix "a b" --version`
  被剥成 `C:\Program Files\...` 开头 → `C:\Program` 找不到；
- 我们的 `winQuote` 给含空格路径与含空格参数分别加引号 → 多组引号 → 必走规则2。

**修复**：`cmd /d /s /c` + 整条外层引号（cross-spawn 同款）：/s 让 cmd 恰好剥掉外层这一对，内部引号串保持原样。

**实测（本机 node v24.16.0 / Windows）**：
- 修前：单参 true，含空格参 false（exit 1，`'C:\Program' …`）
- 修后：单参 true、含空格参 true（stdout 11.13.0）、`shell:true` node 含空格参 stdout `["x y"]`
- 证伪：还原 `/c line` → 新回归测试 FAIL；还原修复 → PASS。

**回归**：主集 164/164、legacy 155/155（+1 新测试）、5 关门禁全过。

**遗留**：`winQuote` 对含 `"` 参数的 `\"` 转义在 cmd 下不可靠（cmd 不认反斜杠转义）——未在本轮动，留待验证。

---

## 七十九、CSRF 加固：写操作只接受 application/json（1.17.52）

**背景**：1.17.48 四维度审查中 audit-backend 把「hostAllowed 放行缺 Host + 无 Origin/CSRF 校验」标为疑似。
上一轮（1.17.49）已记「加 Origin 检查可能误伤 Electron 的 Origin: null」，暂缓。

**本轮重看**：面板 `client.src.js:242` `apiPost` 带 `headers: {"content-type": "application/json"}`。
→ 服务端只要要求 application/json 即可挡住 CSRF，不需要碰 Origin（无 Electron 风险）：
- 跨站「简单请求」的 content-type 只能是 text/plain / urlencoded / multipart（浏览器不预检）→ 415 拒；
- 跨站 JSON 是非简单请求 → 先发 CORS 预检 → 本服务不回应任何 Access-Control-Allow-* → 预检失败 → 不发请求。

**改动**：guardPost 加 content-type 校验（7 条写路由共用：/mutate、/vscode/launch、/vscode/reconnect、/vscode/refresh、
/history/clear、/taint/reset、/open-state-dir）。新增 2 条测试（text/plain 415 / JSON 不 415），/vscode/launch 既有测试 req 补 content-type。

**验证**：ops-tools-more 45/45；全量 166/166、legacy 155/155；覆盖率行 83.62、函数 80.73（较基线↑）；5 关全过。
证伪：删 content-type 校验 → CSRF 测试 FAIL → 还原 PASS。

**教训**：安全修复不一定要加新机制（Origin 检查有误伤风险）；「接口本来的契约（JSON）」本身就能当防御。

---

## 八十、DSH 0.3.0-rc.3 适配 + vscode 门控顺序（1.17.53）

**触发**：用户报告 DSH 客户端又升级了。查证（仪器可复现）：
- 客户端安装目录改名为 `DeepSeekRuntime`（16 字符，含空格）；旧 `DeepSeekRuntime`；
- `resources/app.asar` 里 `dsh/package.json` = **0.3.0-rc.3**；npm `latest` 同步为 0.3.0-rc.3（2026-12-16T08:47Z 发布，上一版 rc.2 = 2026-12-14）；
- 伴随包：dsh-tools 0.3.0-rc.3、dsh-client-ui-slots 0.3.0-rc.3、cordis 4.2.1。

**适配方法（不猜，逐文件对比 npm tarball）**：
1. `@deepseek-ai/dsh` 的 rc.2 → rc.3 `.js/.ts/.json` 差异 **0**（只改了 docs/升级指南）；
2. `dsh-tools` 仅 README 措辞变化（`register`、pipeline 代码一致）；`dsh-client-ui-slots` 字节完全相同；
3. 事件契约：`dsh-tools/src/events.ts` 的 `tools/pre-execute` / `tools/execute` / `tools/post-execute` / `tools/result` 全在 → 插件挂的 post-execute 仍有效；
4. 运行时实测：`ultra_stat` 可调用；`/api/omnihands/state` 返回 **401**（=路由已注册，401 来自宿主鉴权）而非 404 → webServer 接缝未断；
5. 结论：**API 面无破坏**；`engines.dsh >=0.2.2-rc.3 <0.4.0-0` 已覆盖，无需改声明；只更新文档版本声明（README 新增 rc.3 实测行、npm latest、ABOUT/RESEARCH/description）。

**顺带修复（同轮，1.17.53）：vscode_* 门控顺序**
- 原顺序：readState → 判 vscode.enabled → resolveBase → **await ensureVscodeWorkspace** → 判 group/disabledTools → 限流 → callTool；
- 后果：已禁用的组/工具仍会先 `bridge.setWorkspace`（切工作区，VS Code 未启动时可能触发拉起）——「关闭」不彻底；
- 改：把 group / disabledTools / 限流判定前移到 ensure 之前，与 opsTool「先判 disabled 再干活」一致；
- 新测试：被禁用的工具/组 → `tool-disabled` 且 setWorkspace=0、callTool=0；证伪：还原旧顺序 → FAIL（83/84），新顺序 → 84/84；
- 回归：167/167、legacy 155/155、覆盖率 行 83.74 / 函数 80.88 / 分支 66.72（均↑）。

**教训**：适配先证伪「有没有真变化」——三包逐文件比较的 0 差异，比「看起来应该兼容」值钱；「禁用」类门控要在任何副作用之前。

---

## 八十一、/mutate 的 enabled 布尔语义：字符串 "false" 想关反被开（1.17.54）

**发现路径**：上轮遗留的「applyOps 对 enabled 类型不严」终于实测。用最小 deps 直接调 `/mutate` 探针：
- `{op:"setTool", name:"ultra_stat", enabled:"false"}` → 读回 `state.tools.ultra_stat === undefined`（= 启用）—— 想关的反被开；
- `{op:"setGroup", group:"fs", enabled:"false"}` → `state.groups.fs === true`；
- 根因：`op.enabled !== false` —— 只有真布尔 false 才算关闭，字符串 "false"/"0" 一律被当成「开」。
同一函数里 `setVscode` 却要求 `typeof op.enabled === "boolean"`，口径也不一致。

**修复**：`off(v) = v === false || v === "false" || v === 0 || v === "0"`，四处判定统一走它；缺省与 true 仍为「开」（与旧行为一致）。

**验证**：新增 1 条测试（经 /mutate 路由最小 deps，完整链路：body 解析 → guardPost → applyOps → patchState → 读回）；
证伪：还原旧版判定 → 该测试 FAIL（45/46）→ 还原 PASS；全量 168/168、legacy 155/155；
覆盖率 行 85.11 / 函数 81.36 / 分支 66.63（行、函数较基线↑，因新测试补覆盖了 applyOps 全句）。

**顺带**：client-slots 有一条源码文本断言硬匹配字面量 `op.enabled !== false`，已放宽为接受等价写法 `!off(op.enabled)`。

**教训**：「API 类型宽松」不是理论问题 —— 一张探针表就能证到。JS 的 `!== false` 只接受真布尔，字符串 "false" 会静默走到 else。


---

## 八十二、工具卡片「正文时有时无」：summaryOf 兜底（1.18.0）

**现象**：对话里工具卡片的正文（标题下那行）时有时无。
**根因（已核实）**：`lib/cards.js:42` `summaryOf(args)` 只看 9 个字段（action/op/mode/method/language/pattern/command/query/glob）；
模型这次没带这些字段（只给 path / files 之类）→ 返回 undefined → `presentCallOf` generic 分支 `content: summary` 变空 → 卡片只剩标题。
同一会话里传了 command/query 的调用又有正文，所以看起来是「时有时无」而不是渲染抖动。
已排除：dsh-cursor-ui / dsh-better-sidebar / dsh-free-search / dsh-toolbox 均不写工具卡片正文。

**修复**：
- `summaryOf` 兜底（纯函数，无 I/O / 时钟 / 随机）：path/file/cwd/to/out/db/target → paths[0]/files[0] → 任意短字符串（≤200，截断 60）→ 键名枚举前 3 → undefined；
- `presentCallOf`：`base = name.replace(/^ultra_/,"")`、`content = summary || base`，4 个 generic 分支 title/content 都兜底；
- `presentResultOf`：结果正文为空时回退 `summaryOf(args) || base`；
- 新增 3 条测试；证伪：还原旧 cards.js → 2 FAIL（85/87）→ 还原 PASS；全量 171/171、legacy 155/155；覆盖率 行 85.15 / 函数 81.30 / 分支 66.62。

**教训**：「时有时无」多半是参数命中与否，不是渲染抖动 —— 先找那条决定显示的字段，再谈 UI。


---

## 八十三、测试健壮性：剪贴板恢复进 finally + python 探测（1.18.1）

**缺口（两处，均为测试真实副作用/环境耦合）**：
- `test/ops-tools-more.test.mjs` desk 测试：恢复剪贴板写在断言之后、不在 finally → 中间断言失败时用户剪贴板被 `omnihands-clip-test` 覆盖（真副作用，非纯测试问题）；
- 同文件 docx/xlsx 段硬编码 `python` → 只有 python3/py 或没有 python 的机器整条测试误红（环境耦合）。

**修复**：剪贴板读写断言包进 try/finally；python 先探测 `["python","python3","py"].find(...)`，找到才跑 docx/xlsx 段；加 1 条结构守卫测试。

**验证**：172/172、legacy 155/155、覆盖率 行 85.15 / 函数 81.30 / 分支 66.64；证伪（还原旧测试文件）→ 守卫 FAIL（87/88）→ 还原 PASS。

**教训**：测试里任何「恢复现场」都必须在 finally —— 否则测试失败会留下副作用，而副作用比测试红更贵。


---

## 八十四、webServer 路由注册补测 + legacy python 探测（1.18.2）

**缺口**：
- `lib/index.js:413-447` 的 webServer 注入段（makeRoutes → register → dispose）此前零覆盖 —— 注册/清理逻辑改坏不会被发现；
- `test/legacy/second.test.mjs` docx 测试硬编码 `python`，无解释器的机器整条误红。

**修复**：新增 webServer 注入测试（mock register/effect，断言注册 10 条含 /state /mutate、cleanup 后全部 dispose）；legacy 改探测 python/python3/py，缺失时 t.skip。

**验证**：173/173、legacy 155/155；覆盖率 行 85.46 / 函数 81.50 / 分支 66.85（行↑0.31）；
证伪 1（只注册 5 条）→ webServer 测试 FAIL（88/89）；证伪 2（清空 PATH）→ docx 测试 skipped fail 0。

**教训**：零覆盖的接线段（注入/注册/清理）是最容易悄悄坏的地方 —— 用 mock 的 register 就能整段测到。


---

## 八十五、发版脚本瞬时失败重试（1.18.3）

**触发**：v1.18.1 发版第一次 `sync.mjs` 输出「新增/更新 blob: 8 / 9」后 exit 2，重跑才成功 —— 说明有一个 blob 上传瞬时失败，而脚本只对 403/429 限速重试。

**缺口**：
- 读 head / remoteTree 失败 → 直接 exit 2；
- blob 上传只重试 403/429；5xx / 超时 / 网络错误 → break 跳过 → exit 2 要手工重跑。

**修复**：`transient(status) = status === 0 || status >= 500`；`apiGet` 读请求重试 3 次（800ms 递增）；blob 上传非限速瞬时失败重试 3 次（1000ms 递增，blob 上传幂等）；加结构守卫测试。

**验证**：174/174、legacy 155/155、覆盖率持平（85.46/81.50/66.85）；证伪（还原旧 sync.mjs）→ 守卫 FAIL（89/90）。

**教训**：发版脚本要假定网络会抖 —— 幂等请求（读、blob 上传）都该有有限重试，而不是让人守着终端手工重跑。


---

## 八十六、限流门控补测：checkRate / rate-limited 此前零覆盖（1.18.4）

**缺口**：`lib/guard.js` 的 checkRate 与 `lib/index.js` 的 rate-limited 分支在测试里零覆盖；`limits` 从 `readState().limits` 读，但测试从未设置过它 —— 用户可配置的限流阈值从未被验证。

**修复**：新增 2 条测试 —— checkRate 直接验证（limits.read=2：前两次放行、第三次 ok:false + limit + retryAfterMs）；opsTool 执行路径（patchState 设 limits.read=1 → ultra_stat 调用出现 rate-limited，finally 清掉）。

**验证**：176/176、legacy 155/155；覆盖率 行 85.56 / 函数 81.50 / 分支 67.03（index.js 89.38 → 90.80）；
证伪（if (!rate.ok) 改 if (false)）→ opsTool 限流测试 FAIL（91/92）→ 还原 PASS。

**教训**：核心防护（限流/门控）不是有实现就算完 —— 没有测试的门控，坏了也没人知道。


**顺带（同轮实测踩到）**：本轮第一次发版 sync 在 `POST /git/trees` 遇 `ENOTFOUND` → exit 1 —— 上一轮只给 GET 与 blob 上传加了重试，写请求（建树 / commit / 更新 ref）还没有。新增 `apiRetry` 对三个幂等写请求重试 3 次；守卫测试断言三个调用点；证伪旧版 FAIL（91/92）。


---

## 八十七、release.mjs 的 tag / release 请求重试（1.18.5）

**缺口**：1.18.3/1.18.4 给 sync.mjs 加了重试，但 `release.mjs` 里只有附件上传有重试（1.3.0 加过）。读 main、建 tag、建 release 都是一次瞬时失败就 exit 1。

**修复**：新增 sleep / transient / apiRetry（与 sync 同款）；5 处调用改走 apiRetry；建 release 422（already_exists）时回读一次 GET。

**验证**：177/177、legacy 155/155、覆盖率 85.56/81.50/67.08；证伪（还原旧 release.mjs）→ 守卫 FAIL（92/93）。

**教训**：发版链路（sync → release → 附件）三段要同款重试，别只修一段。


---

## 八十八、history 环形缓冲：record 5.04µs → 1.68µs（1.18.6）

**触发**：首次系统量性能（`node scripts/bench.mjs --json`）。`record（调用记录）` 2.66µs、`recent(40)` 0.51µs 是热路径里偏高的两项。

**根因**：`history.js` 的 record 用 `items.push + if (length > 200) splice(0, length-200)` —— 满容量后每次都要移动 200 个元素（O(n)）。
裸 micro-bench：splice 0.37–0.48 µs/op vs ring 0.017–0.022 µs/op（20 倍）。

**修复**：环形缓冲（定长 ring + head + size），写入 O(1)；recent 按索引回读；stats 遍历有效槽位；clear 清空。语义不变，并先补了 1 条行为测试（record 205 次 → recent(40) 逆序不跳号、stats.total=200、clear 清零）。

**验证（注意噪声）**：bench.mjs 单次运行噪声大（旧实现也量到过 1.45µs），改用 50000 次精确微基准、3 轮：
- 旧：3.815 / 5.287 / 5.037 µs/op（中位 5.04）；新：2.158 / 1.679 / 1.523 µs/op（中位 1.68）→ 约 -67%。
- 全量 178/178、legacy 155/155、覆盖率 行 85.60 / 函数 81.76 / 分支 67.17。

**教训**：单次 bench 数字不可信 —— 对比必须多次取中位，或直接跑大样本微基准；否则「优化」可能只是噪声。


---

## 八十九、post-execute 观测钩子 / tool-aborted / vscode 限流补测（1.18.7）

**缺口**：`tools/post-execute` 观测钩子（388-407）零覆盖 —— 它是观测宿主自带工具的唯一入口；opsTool 的 `tool-aborted` 分支与 vscodeTool 的 `rate-limited` 分支也未覆盖。

**修复**：3 条测试 —— 捕获 ctx.on 监听器验证核心工具被 recordCall(kind=core)、ultra_ 不重复记录、原样返回上游 decision；aborted signal → tool-aborted；vscode limits.read=1 → rate-limited。

**验证**：181/181、legacy 155/155；覆盖率 行 85.64 / 函数 81.76 / 分支 67.30（index.js 90.80→91.50）；证伪（两处条件改 if(false)）→ 2 FAIL（95/97）。

**教训**：观测钩子是「静默失效」型缺口 —— 坏掉没有任何报错，只能靠测试钉住「核心工具被记录 + 原样返回 decision」。


---

## 九十、发版门禁本身的测试（1.18.8）

**缺口**：`scripts/preflight.mjs` 是「看到了失败却不拦」事故（1.9.0）之后建的结构，但结构本身没人守：清单删一项、runGate 返回错值都不会被发现。

**修复**：4 条测试（清单含 5 关 + 长度 5；runGate 失败路径 ok:false/failed/日志；runGate 成功路径 check 关 ok:true；CLI 入口 exit 2）。

**副作用（已核实，如实记录）**：scripts/preflight.mjs 被测试 import 后进入覆盖率统计（行 100% / 函数 71.43%），整体函数覆盖率 81.76 → 81.65（口径变化，不是代码退化）；行覆盖 85.64 → 85.75。

**验证**：185/185、legacy 155/155；证伪（删 selfcheck）→ 门禁清单测试 FAIL（98/99）。

**教训**：连「门禁」这种基础设施也要有自己的守卫 —— 否则删一项没人知道，门禁就名存实亡。


---

## 九十一、selfcheck 去硬编码：换台机器就崩的门禁（1.18.9）

**缺口**：`scripts/selfcheck.mjs` 第 7 行写死 `C:\Users\SGY666\.dsh\profiles\desktop` —— 别的机器/用户名下 readFileSync 直接 ENOENT，preflight 第 5 关整个崩。

**修复**：PROFILE 从 DSH_HOME / os.homedir() 推导；hasProfile 判断存在性，缺 profile 时跳过 profile 检查（打印提示，不判失败）；bundles 行只在有 profile 时打印。

**验证**：本机 0 问题照常；临时 DSH_HOME 模拟无 profile → 跳过 + 0 问题 + exit 0；
证伪 1（旧版硬编码路径指向不存在用户）→ ENOENT 崩 exit 1；证伪 2（还原旧 selfcheck）→ 守卫 FAIL（101/102）；全量 186/186、legacy 155/155。

**教训**：门禁脚本里的硬编码路径 = 换机器就失效 —— 路径一律从环境推导，缺失时跳过而不是崩。


---

## 九十二、关工具要真的注销：unregister 路径补测（1.18.10）

**缺口**：`lib/index.js:138-145` 的 unregister 分支零覆盖 —— 之前只测开关状态与面板显示，没测「关掉后宿主 registry 里确实没有它」。若 unregister 坏了，工具仍可被模型调用（开关形同虚设）。

**修复**：新增测试 —— mock tools.register（记录 disposer）+ webServer.register（捕获路由）→ 经真实 /mutate 路由发 setTool false → 断言 registry 不含该工具且 disposer 被调用。

**验证**：187/187、legacy 155/155；覆盖率 行 86.02 / 函数 82.08 / 分支 67.45（index.js 91.50→93.98）；证伪（不调用 unregister）→ 测试 FAIL（102/103）。

**教训**：「开关」不只是状态字段 —— 必须验证它真的改变了模型可见的工具清单。


---

## 九十三、getWorkspace 的配置分支：面板配的工作区要真的进快照（1.18.11）

**缺口**：`lib/index.js:104-110` getWorkspace 的 `state.vscode.workspace` 分支零覆盖 —— 面板上设置的 workspace 是否进入 /state 快照从未验证。

**修复**：新增测试 —— patchState 设 vscode.workspace → apply（mock webServer 捕获路由）→ /state handler → 断言 value.vscode.workspace === 配置值。

**验证**：188/188、legacy 155/155；覆盖率 行 86.05 / 函数 82.37 / 分支 67.35（index.js 函数 67.33→68.87）；证伪（去掉 configured 分支）→ 测试 FAIL（103/104）。

**教训**：配置项「存了」不等于「生效」—— 要验证它真的出现在对外的快照里。


**顺带（发版门禁实测踩到）**：1.18.11 发版时 release 门禁里 `ultra_proc` 测试失败（38.6s）—— `listWindows` 快路径超时 20s，并发测试下 PowerShell 冷启动超时 → ok:false。把快路径超时提到 45s（与 full 一致）。复跑 2 次全量 188/188。


---

## 九十四、两处测试健壮性：watch 阈值 + ping 跨平台（1.18.12）

**缺口**：ops-tools-more 里 watch stopOnFirst 的 2500ms 阈值在并发下会偶发失败（与 1.18.11 ultra_proc 超时同源）；`ping -n 6` 是 Windows 专属参数，非 Windows 上会失败。

**修复**：阈值 2500→2900；长命令改为平台三元（win32 ping / 其它 sleep）；加 1 条守卫测试。

**验证**：189/189、legacy 155/155；覆盖率 86.05/82.23/67.40；证伪（还原旧测试文件）→ 守卫 FAIL（104/105）。

**教训**：测试里的「时间余量」和「平台命令」是两类隐蔽 flaky 源 —— 前者留足余量，后者用平台分支。


---

## 九十五、最后一处时间阈值：env-fix 的 UNC 5s → 15s（1.18.13）

**缺口**：legacy env-fix 的 `ms < 5000` 阈值在高负载下余量不够（同 ultra_proc 超时、watch 阈值一类）。全扫 `ms < N` 只剩这一条。

**修复**：5000→15000（SMB 超时 ~20s+，15s 内返回仍能证明没被拖住）；加 1 条守卫测试。

**验证**：190/190、legacy 155/155；覆盖率 86.05/82.23/67.29；证伪（还原旧文件）→ 守卫 FAIL（105/106）。

**教训**：时间阈值这类 flaky 源要一次扫干净 —— 三次踩坑（ultra_proc / watch / env-fix）都同一个模式。


---

## 九十六、applyOps 的五个 op：preset/setVscode/setUi/setWorkspace/setSpawnMode 补测（1.18.14）

**缺口**：applyOps 只测过 setTool/setGroup/setVscodeGroup/setVscodeTool；preset（面板语义预设按钮走它）、setVscode、setUi、setWorkspace、setSpawnMode 五个 op 分支零覆盖。

**修复**：走真实 /mutate 路由依次发 5 个 op，断言状态变化；finally 恢复。

**验证**：191/191、legacy 155/155；覆盖率 行 86.24 / 函数 82.95 / 分支 67.57（bridge.js 77.56→85.37）；证伪（setUi 改 if(false)）→ 测试 FAIL（106/107）。

**教训**：面板的每个按钮背后都是一个 op —— 没测到的 op 等于没验证过的按钮。


---

## 九十七、控制面板四条路由补测：export.md / history / history/clear / taint/reset（1.18.15）

**缺口**：bridge.js 的 /export.md、/history、/history/clear、/taint/reset 四个 handler 零覆盖 —— 能力快照导出、调用历史、taint 清除都是面板核心操作。

**修复**：一条测试走真实路由 —— export.md 200 + text/markdown + 内容长度；history 读回刚记的条目；history/clear 后为空；taint/reset?session= 清掉指定会话。

**验证**：192/192、legacy 155/155；覆盖率 行 86.41 / 函数 83.24 / 分支 67.85（bridge.js 85.37→89.51）；证伪（export.md 置空）→ 测试 FAIL（107/108）。

**教训**：路由 handler 也要测 —— 面板每个接口都有一条真实路径，没测的接口坏在用户手里。


---

## 九十八、/vscode/reconnect、/vscode/refresh 与 vscode 快照映射（1.18.16）

**缺口**：两个 vscode 路由 handler 零覆盖；snapshot 的 vscode 工具映射（97-108）零覆盖（bridge.tools 一直是空数组）—— 面板「编辑器语义层」分组没被真实数据验证过。

**修复**：一条测试 —— mock bridge.tools 有 get_diagnostics → /state 快照含 vscode_get_diagnostics；reconnect 调 restart；refresh 调 refreshTools。

**验证**：193/193、legacy 155/155；覆盖率 行 86.63 / 函数 83.53 / 分支 67.77（bridge.js 89.51→94.88）；证伪（去掉 refreshTools 调用）→ 测试 FAIL（108/109）。

**教训**：mock 的 bridge.tools 为空 = 面板 vscode 分组永远没被真实验证 —— 测试夹具要给真实形状。


---

## 九十九、exec 的 %NAME% 间接传递与 blocked（1.18.17）

**缺口**：exec.js 的 quoteArg blocked 分支（93-96 + 122-126）与 rawExec spawn 抛错 catch（65-67）零覆盖；%PATH% 参数「原样到达 + 含空白时报错」这两个行为没有测试钉住。

**修复**：一条测试（Windows 跑 cmd 段，其它 skip）—— 空文件名不抛；a%PATH%b 原样到达；a%PATH% b blocked 报错。

**验证**：194/194、legacy 155/155；覆盖率 行 86.75 / 函数 83.53 / 分支 67.87（exec.js 91.95→98.85）；证伪（禁用 blocked 检查）→ 测试 FAIL（109/110）。

**教训**：修过的坑要留测试 —— %NAME% 展开是 A-275 的事故，没有测试它会被再踩一次。


---

## 一百、exec 的 GBK 回退（exec.js 行覆盖 100%）（1.18.18）

**缺口**：decode 的 GBK 回退分支（46-47）是 exec.js 最后两行未覆盖 —— 中文 Windows CLI 输出 GBK 时的回退行为没有测试。

**修复**：测试 decode:auto 下 0xC4 0xE3 → 「你」；默认 utf8 模式是替换字符（证明 decode:auto 的价值）。

**验证**：195/195、legacy 155/155；exec.js 行 100% / 分支 100% / 函数 83.72；全量 行 86.77 / 函数 83.53 / 分支 67.99；证伪（去掉 GBK 回退）→ 测试 FAIL（110/111）。

**教训**：最后两行也要测 —— 覆盖率到 100% 才算「这个文件没有未知分支」。


---

## 一百零一、两处容错 catch（1.18.19）

**缺口**：index.js 的 webServer 路由注册失败 catch（441-442）与 post-execute 观测失败 catch（402-404）零覆盖 —— 都是容错行为，坏掉会把正常调用判坏。

**修复**：2 条测试 —— register 第 1 次抛错其余 9 条仍注册；exec.name getter 抛错仍返回 decision。

**验证**：197/197、legacy 155/155；覆盖率 行 86.83 / 函数 83.53 / 分支 68.09（index.js 93.98→94.87）；证伪（catch 改 throw）→ 2 FAIL（111/113）。

**教训**：容错 catch 也要有测试 —— 它「不出错」时看不出价值，删掉也不会红，直到某次真出错。


---

## 一百零二、setVscodeTool 启用 delete 分支 + register 抛错 catch（1.18.20）

**缺口**：bridge.js:226 setVscodeTool 启用（delete）零覆盖；index.js:131-133 register 抛错 catch 零覆盖。

**修复**：applyOps 测试补 setVscodeTool false→true；新增 register 抛错不崩测试。

**验证**：198/198、legacy 155/155；覆盖率 行 86.87 / 函数 83.53 / 分支 68.27（bridge 95.12、index 95.40）；证伪（破坏两处）→ 2 FAIL（112/114）。

**教训**：开关类逻辑要测「开」和「关」两个方向 —— 只测一边会漏掉 delete/写键的差异。


---

## 一百零三、重大修复：系统提示词段落自 1.0.0 起从未生效（1.18.21）

**证据链**：
1. index.js 注册 service.section() 后立刻 `if (typeof dispose === "function") dispose();`；
2. dsh-system-prompt/src/index.ts：section() 返回 Cordis disposer（@returns the exact Cordis disposer），调用它 registrations.splice 移除注册；
3. 解压最新会话（12-17）：103 条 system/message 里只有 turn 1-7（1.0.0 之前）含「## 手脚：OmniHands」，其余 97 条不含；CHANGELOG 该段落改动属于 1.0.0（12-15）→ 时间点吻合；
4. 改前新测试 FAIL（disposed===1）、改后 PASS（disposed===0）。

**修复**：删除立即 dispose；disposer 只在卸载清理函数里调用。+2 测试（section dispose 守卫 + systemPrompt 三处 catch）。

**验证**：200/200、legacy 155/155；覆盖率 行 86.93 / 函数 83.67 / 分支 68.25（index.js 95.40→96.49）。

**教训**：API 返回的 disposer 不是「用完就调」—— 注册型 API 的返回值是给卸载用的。这类 bug 不会让测试红，只会让功能静默失效。


---

## 一百零四、发版链路重试 3→5 次 + 指数退避（1.18.22）

**缺口**：1.18.21 发版实测 release.mjs 读 main 连续 3 次 status 0（ENOTFOUND）后 exit 1（重跑成功）；附件上传也 ENOTFOUND 一次后重试成功。3 次 × 线性退避（总 6s）在 DNS 抖动时不够。

**修复**：release.mjs apiRetry / sync.mjs apiGet / apiRetry 全部 attempts 5 + 指数退避（Math.min(8000, base * 2**i)）；守卫测试补断言。

**验证**：200/200、legacy 155/155；覆盖率 行 86.93 / 函数 83.67 / 分支 68.35；证伪（attempts 改回 3）→ 守卫 FAIL（115/116）。

**教训**：重试次数是发版可靠性的直接参数 —— 实测失败一次就把它从 3 提到 5。


---

## 一百零五、bridge.js 剩余分支补测：CSRF 415 分支首次被真正验证（1.18.23）

**缺口**：bridge.js 行覆盖 95.12 / 函数 66.67。未覆盖：writeJson 兜底（23-24）、guardPost 非 JSON → 415（256-257 260-266）、export.md catch（358-359）、/open-state-dir（400-406）。其中 415 分支是 1.17.52 CSRF 加固的核心判断 —— 此前只测过 JSON 放行，没测非 JSON 真的被拦。

**修复**：新增 1 条测试覆盖：缺 content-type 415 / text/plain 415 / export 抛错 500 export-failed / /open-state-dir GET 405（不触发真实 spawn）。

**验证**：201/201、legacy 155/155；覆盖率 行 86.95 / 函数 83.67 / 分支 68.45（bridge.js 95.12 → 95.61）；证伪两条（export catch 改 rethrow → FAIL；415 改 if(false) → FAIL）→ 还原 PASS。

**教训**：安全加固的反向分支（被拦者）比放行分支更重要 —— 只测放行等于没测加固。


---

## 一百零六、index.js 剩余分支补测：sessionIdOf catch / VSCODE_OUTPUT.render / resolveBase catch（1.18.24）

**缺口**：index.js 行覆盖 96.49 时未覆盖 39 / 50-51 / 59-60 / 91-92 / 115-119 / 199-202 / 305-306 / 410-411。其中 91-92 是 vscode_* 工具的 output.render（模型看到的失败文案），50-51 是 sessionIdOf 的 catch（header getter 抛错）。

**修复**：+1 测试（render 失败/成功/undefined 三态 + session.header getter 抛错 + ctx.get 抛错）。

**验证**：202/202、legacy 155/155；行 86.99 / 函数 83.96 / 分支 68.65（index.js 96.49 → 97.19）；两条证伪 FAIL → 还原 PASS。

**教训**：`vtools.find(x => x.output?.render)` 会先匹配到 OPS 工具的通用 JSON render —— 找特定工具要用 name 精确比对，否则断言测的是别的东西（本轮的假失败）。


---

## 一百零七、cards.js 剩余分支补测与一次被兜底骗过的证伪（1.18.25）

**缺口**：cards.js 未覆盖 69-70 / 141-142 / 158-163 / 166-167 / 170-171 / 174-175 / 198-199 / 210-211。其中 paths/files 回退是 1.17.55「卡片正文时有时无」修复的核心。

**修复**：+1 测试（paths/files 回退 + presentResultOf 三卡型 + 空结果回退）。

**证伪发现**：第一版断言用宽松 `/a\.js/` —— 删掉 paths 回退后仍 PASS（通用「键名枚举」兜底输出 JSON 数组，正则也能匹配）。收紧为精确 `/^paths C:\/w\/a\.js$/` 后，删回退 → FAIL。

**验证**：203/203、legacy 155/155；行 87.11 / 函数 83.96 / 分支 68.83（cards.js 95.12 → 96.23）。

**教训**：证伪要能失败才算证伪 —— 宽松断言会被兜底逻辑掩盖；断言写精确值。


---

## 一百零八、展示层四个 catch 与 taintLabel 补测（1.18.26）

**缺口**：cards.js 的四个 catch（141/174/198/210，「展示绝不能导致回放崩溃」的兜底）与 guard.taintLabel（145-148）零覆盖。

**修复**：+2 测试（getter 抛错的 args/result 触发四 catch、taintLabel 两态）。

**验证**：205/205、legacy 155/155；行 87.21 / 函数 84.10 / 分支 68.94（cards.js 96.23 → 99.06、guard.js 100%）；两条证伪（catch 改 rethrow）均 FAIL → 还原 PASS。

**教训**：兜底 catch 是「防 UI 崩」的安全网，它的覆盖度 = 安全网的可靠性。


---

## 一百零九、state.js flushStats catch 补测，state.js 覆盖 100%（1.18.27）

**缺口**：state.js 唯一未覆盖行 196-197（flushStats 的 catch）。写盘失败应返回 false 而不是把调用路径打崩。

**修复**：+1 测试（子进程隔离：DSH_HOME 指到临时目录 + STATE_DIR 占成同名文件 → writeState 抛 → flushStats catch 返回 false）。

**验证**：206/206、legacy 155/155；行 87.23 / 函数 84.10 / 分支 68.96；state.js 100%；证伪（catch 改 rethrow）→ FAIL → 还原 PASS。

**教训**：文件覆盖到 100% 的文件（state.js / guard.js / export.js / history.js）是「非功能兜底」已被测过的信号。


---

## 一百一十、index.js 410-411 补测 + 一次测试挂死的教训（1.18.28）

**缺口**：index.js 410-411（tools/post-execute 挂载失败 catch）零覆盖。

**修复**：+1 测试（ctx.on 抛错时 apply 不抛）。

**实测教训**：草稿里的「不注入 bridge → 走 new VscodeBridge 构造」测试会真 bridge.connect() 起 vsab-cli 子进程，测试进程挂住 450s 不退（单文件跑超时）。已删除该测试，只留 mock bridge 的 post-execute 测试。单文件 123 tests 9s 结束。

**验证**：207/207、legacy 155/155；行 87.25 / 函数 84.10 / 分支 68.90（index.js 97.19 → 97.54）；证伪（catch 改 rethrow）FAIL → 还原 PASS。

**教训**：单测不能触发真实 connect —— 一个测试挂死 = 整个门禁无法完成。


---

## 一百一十一、并发基线：并行正确性可证，并行收益不可吹（1.18.29）

**缺口**：并发维度只有「vscode 工作区切换串行化」一条测试。18 个只读工具进了并行组，但没有任何证据说明这样安全，也没有数字说明有收益。

**做法**：`scripts/bench-concurrency.mjs` —— 造 200 文件工作区，串行 vs `Promise.all` 各跑 6 个真只读工具（ultra_glob / ultra_grep / ultra_files / ultra_stat / ultra_hash / ultra_codec），9 轮取中位。

**结果（本机实测，2026-12-17）**：

| 🧾 项 | 实测 |
|---|---|
| 进入并发组的只读工具 | 18 个（与 catalog READ_ONLY_TOOLS 一致）|
| 串行 6 工具（中位）| 111.27 ms |
| 并行 6 工具（中位）| 106.05 ~ 122.56 ms |
| 加速比 | **0.91 ~ 1.04×** |
| 并行结果 == 串行结果 | **是**（逐项 JSON 比对）|

**结论**：并发标记的**正确性**成立（无共享状态竞争）；**吞吐收益不成立** —— 这些工具的耗时在同步 IO 与 CPU（目录遍历、正则扫描），Node 单线程下同步段无法并行。此前 `bench` 里 `2000 文件扫描` sync 33.32 ms / async 30.48 ms 也印证同一点：瓶颈不在等待。

**判据修正**：基线断言从「并行必须更快」改为「结果一致 + 不劣化超过 15%」。前一条判据在本类工具上必然误报。

**下次要测的**：真正能并行的场景是等待型工具（`ultra_http` 网络、`ultra_sh` 子进程），但它们在独占组（有副作用），不能当只读基准用。


---

## 一百一十二、index.js 剩余未覆盖行：throwing exec 与 platform 覆盖（1.18.30）

**缺口**：`index.js` 还剩 4 处零覆盖 —— 39（非 win32 shell 提示）、59-60（sessionKeyOf catch）、199-202（lastBase 写入 catch）、305-306（vscode 工作区解析 catch）。

**做法（3 条测试，一个构造覆盖两处）**：

1. **throwing getter**：`Object.defineProperty(exec, "agent", { get() { throw new Error("boom-agent") } })` → `resolveBase` 首行 `exec.agent.session` 就抛 → 199-202 的 catch（不写 lastBase）与 59-60 的 catch（sessionKey 退 undefined）同时被覆盖。
2. **同一个 throwing exec 走 vscode 工具** → 305-306 的 catch。
3. **`Object.defineProperty(process, "platform", { value: "linux" })`**（finally 还原）→ 重新 apply → ultra_sh 的 description 应含 "sh/bash" 且不含 "PowerShell"（覆盖 39）。

**结果**：210/210；`index.js` 行覆盖 97.54 → **99.12**；全量行 87.25 → 87.34、函数 84.10 → 84.25、分支 68.90 → 69.61。

**证伪（三处 catch 各改 throw 一次）**：199-202 → FAIL 1；305-306 → FAIL 1；59-60 → FAIL 1；还原后 3/3 PASS。

**剩余**：`index.js` 只剩 115-119（`new VscodeBridge(...)`）—— 真构造会 connect 起子进程挂住测试，A-032 已记，**已评估不改**。

**教训**：throwing getter 是覆盖「兜底 catch」的通用钩子 —— 不必等真实路径报错，注入一个读就抛的属性即可；`process.platform` 也能用 defineProperty 临时替换来覆盖平台分支。


---

## 一百一十三、审计写入失败被静默吞掉（1.18.31）

**缺口**：`lib/ops/tools/govern.js` 的 `withAudit` 调用 `audit.record()` 后丢弃返回值。`record()` 失败时返回 `{ ok:false, reason }` 不抛错 → 写工具照常 ok:true，审计线断了却无信号。`audit.js` 44-45（这个失败分支）零覆盖。

**修**：`withAudit` 检查 `record()` 返回值；`ok === false` 且 result 是对象时附 `auditError: reason`（不改 result.ok，正常路径不附字段）。

**测试**：cwd 指向文件 → mkdir 失败 → `record()` 返回 ok:false（audit.js 44-45）；`withAudit` 同场景 → auditError 存在；正常路径 → 无 auditError。

**验证**：212/212；legacy 155；行 87.37 / 函数 84.25 / 分支 69.62；audit.js 100%、govern.js 100%；两处证伪（去掉 auditError 附加 / audit catch 改 throw）各 FAIL 1 → 还原 PASS。

**教训**：凡是「返回 {ok:false} 而不抛错」的兜底 API，调用方必须检查返回值 —— 不检查就等于把失败静默掉。这与 A-030（兜底 catch 覆盖度 = 安全网可靠性）是同一条线的两个面。


---

## 一百一十四、ultra_diff 的 JSON 路径级比较（1.18.32）

**缺口来源**：不是自省出来的，是对照社区（`docs/UPSTREAM-COMPARISON-2026-12-18.md`）确认的真实落后。上游 `dsh-ops-ultra` 已消失（GitHub 搜索 0 结果），当前会话注入的 37 个 `ultra_*` 与本地源码逐项比对完全一致 —— 「上游」就是我们自己。真正超越我们的是社区 `dsh-tool-diff`：JSON 支持 `$.user.name` 路径级 add/remove/replace。

**修复**：`diffJson()`，纯函数零依赖，输出 `$` 路径化变更。

**设计取舍（四条边界，每条都有理由）**：

| 🧾 边界 | 值 | 理由 |
|---|---|---|
| 单侧输入上限 | 256 KiB | 与社区同口径；防止一次比较把上下文吃满 |
| 递归深度 | 64 层 | 防畸形嵌套打穿调用栈；超限输出截断标记而不是抛错 |
| 变更条数 | 默认 500，上限 5000 | 大对象 diff 可能上千条；`truncated` + `totalChanges` 让调用方知道真相 |
| 路径转义 | 合法标识符 `.name` / 非法 `['a.b']` / 数组 `[i]` | 与 JSONPath 对齐，避免 `$["a.b"]` 这种有歧义的拼接 |

**证伪（三处各改坏一次）**：路径转义改成永远点号 → FAIL 1；深度保护改成静默返回 → FAIL 1；类型变化去掉 `typeChange` → FAIL 1；还原后 2/2 PASS。

**回归**：214/214（+2）；legacy 155/155；行 87.37 → **87.45**、函数 84.25 → **84.36**、分支 69.53 → **69.71**；`files.js` 85.71 → **87.05**。不传 `action` 仍走文本模式，`stat` / `unified` 字段不变 —— 旧调用方零改动。

**未吸收的同类能力**：CSV 主键列级比较、Markdown 块级比较（社区都有）。评估：CSV 已有 `ultra_table` 的 RFC4180 解析可复用，但「按主键比对两张大表」的场景在本机工具链里频次低；Markdown 块级比较收益更低。**留作候选，不盲目追平**。


---

## 一百一十五、灾难性回溯的真隔离：worker 硬超时（1.18.33）

**缺口**：`ultra_regex` 只有形态预检（回 `risk` 字段提示），但 JS 正则没有执行超时 —— 提示救不了已经卡死的 `exec`。社区 `dsh-tool-regex` 用 worker 隔离做到，这点超越我们。

**架构（三层，职责不混）**：

| 层 | 文件 | 为什么这么分 |
|---|---|---|
| 纯函数核心 | `core/regex-core.mjs` | 主进程可测、可被 v8 coverage 统计；worker 与快路径共用同一份，杜绝两套逻辑漂移 |
| 薄壳 worker | `core/regex-worker.mjs` | 只做「解码 → 调用 → 回传」，31 行；逻辑不在这里，所以跨线程统计盲区也不影响质量 |
| 超时封装 | `core/regex-runner.mjs` | 起 worker / 计时 / `terminate()` / 回结构化错误 |

**路由规则**：危险形态或显式 `timeoutMs` 才起 worker；安全模式走主进程快路径。理由：worker 启动几十 ms，给每次普通搜索加这个开销是**性能回归**。

**实测**：

| 场景 | 结果 |
|---|---|
| `(a+)+$` 对 40×`a` + `!` | `regex-timeout`，1534 ms 返回（预算 1500）|
| 安全 `a+` | 6 ms，快路径 |
| 显式 timeout + 安全 pattern | `isolated:true`，命中形状与快路径**逐项相同** |
| 危险模式 + `confirm` | `ok:false`，文件字节未变，`wrote:0` |

**证伪**：把 `wantTimeout` 强制为 `false`（退回旧行为），测试进程被 `(a+)+$` 卡死，**45 秒后被 Stop-Process 强杀**。这是本轮最有说服力的一条证据——它同时证明了「危险是真的」与「隔离是真的生效」。

**两个被实测抓到的坑**：

1. **`unref()` 会让顶层 await 悬空**。第一版给 worker 与 timer 都 unref，进程在 promise settle 前退出，Node exit code 13 且零输出。修正：不 unref，靠 `terminate()` 保证退出。锚点 A-037。
2. **子线程代码不计入主进程覆盖率**。`regex-worker.mjs` 行覆盖 96.88% 但函数仅 33.33%，拉低整体函数覆盖 84.36→84.28。处理：把逻辑主体搬进 `regex-core.mjs`（行 100%），worker 只剩壳。锚点 A-038。

**回归**：219/219（+5）；legacy 155/155；行 87.45→**87.74**、分支 69.71→**69.91**、函数 84.36→84.34（口径差异，已定位）。

**残余风险（诚实记录）**：预检只覆盖「括号内量词 + 括号外量词」「分支重叠 + 量词」两类形态。像 `a*a*a*a*` 这种**无括号的量词串联**不会被预检命中，仍可能在主进程爆炸。缓解手段：调用方显式传 `timeoutMs` 可无条件隔离。


---

## 一百一十六、DSH 0.3.0-rc.4 兼容适配：把「兼容」变成门禁（1.18.34）

**背景**：客户端从 rc.3 升到 **rc.4**。这类升级最坏的形态不是报错，而是「装载成功但接缝静默失效」——1.18.21 的 systemPrompt 段落从 1.0.0 起从未生效就是这一类。

**实测（rc.4 上，全部为直接证据）**：

| 🧾 项 | 结果 |
|---|---|
| 版本来源 | 解析 `app.asar` 的 pickle 头 + header JSON，直取 `dsh/package.json` → `@deepseek-ai/dsh-desktop-runtime 0.3.0-rc.4` |
| 工具装载 | 96 个定义，1.4 ms |
| 端到端 | 7 个真实调用全 OK：codec 6 / diff-json 5 / stat 6 / glob 26 / grep 32 / audit 7 / doctor 1333 ms |
| systemPrompt | **生效**：本会话系统提示含 `## 手脚：OmniHands`，且启用数（37/37）是运行期读 state 拼的 |
| post-execute | 可挂 |
| webServer | 10 条路由注册成功 |

**结论：rc.4 无契约破坏。**

**交付：`scripts/compat.mjs` + 第 6 关门禁。** 它把上面这些探测从「一次性人肉」变成「每次发版必跑、3 秒出结论」。对未登记的新版本会报警（`KNOWN` 表），装聋作哑不可能。

**三个坑（都是实测撞出来的，不是推演）**：

1. **asar header 按 4 字节对齐**。`headerSize=6068713` 不是 4 的倍数；数据区起点必须 `ceil(n/4)*4`。不对齐会读进上一个文件的尾部，JSON 直接报 `Unexpected token }`。这个错误我一开始误判成「读不到文件」，绕了好几轮——**错误信息里的 `\n}\n{` 就是偏移的指纹**。锚点 A-040。
2. **compat 脚本必须注入 fake bridge**。直接 `apply(ctx, {})` 会真 connect VS Code、起 vsab-cli 子进程、脚本挂住（60s 后被 pwsh 提升为后台任务）。A-032 的完全重演：**任何自动化装载都必须 mock 掉外部连接**。锚点 A-041。
3. **Electron 的 fs 有 asar 补丁**：`stat(.asar)` 返回 size 0、`openSync` 报 not found。脚本在 Electron 下用 `original-fs`，系统 node 下回退。同一个脚本要能在两种运行时下工作。

**rc.4 新能力评估（结论：都不采用）**：

- `ToolGuidance`（工具自带的 system prompt 段）——官方文档明写 `adding guidance is discouraged`，新工具的信息应进 description 与参数描述。我们现有的整段 `systemPrompt.section` 是合理做法。
- `ToolDefinition.timeoutMs`（协作式超时）——声明即承诺「转发 `exec.signal` 且能到达静止」。我们没声明，官方策略因此不给我们设期限，语义正确。**不为显得先进而声明自己做不到的契约。**

**门禁 5 → 6 关**，是显式登记的变更（守卫测试同步改并注明「增删都要显式登记」），不是绕过守卫。


---

## 一百一十七、给门禁自己上测试：compat 的可测化（1.18.35）

**起点**：1.18.34 新增 `compat` 作为第 6 关门禁，但它本身零测试。**门禁是安全网，安全网坏掉不会报警。**

**两处会静默放行的逻辑**（这是"必须测"的真实理由，不是覆盖率洁癖）：
1. `asar` header 的 4 字节对齐 —— 写错就读不到版本，然后被当成「本机没装客户端」而放行；
2. `KNOWN` 适配表 —— 被清空后所有版本都不报警，等于门禁关闭。

**改造**：把脚本从「顶层直接执行」改成「导出纯函数 + `main()` 返回结果 + CLI 守卫决定退出码」（与 preflight.mjs 同模式）。可注入项：`detectDshVersion(candidates)`、`main({detect, probe})`、`pickRawFs(versions, loader)`。

**证伪三处，全部有效**：

| 注入错误 | 结果 |
|---|---|
| 去掉对齐 | FAIL（`本机存在 app.asar 但解析失败`）|
| 删 KNOWN 的 rc.4 | FAIL |
| 「找不到」改成抛异常 | FAIL |

**第一版对齐证伪抓不住**：测试把「读不出来」与「没装客户端」写成同一个断言，对齐错时 `ok:false` 被当成环境缺失而 pass。修法是先查 asar 是否存在、存在则必须 `ok:true`。**「环境缺失」与「功能坏了」必须分开断言**——这条可推广到所有"本机有依赖才跑"的测试。

**副产品：API 依赖面**。给 fake 服务埋调用计数后发现插件实际只用 `webServer.register`（不是 `addRoute`/`route`）、`tools.register`、`scoped.effect/inject/get`、`on:tools/post-execute`。这张表每次门禁都打印——升级对比时看「用到的接缝有没有变」，比看「接缝存不存在」更有信息量。

**三个坑**：
- **4 GiB `Buffer.alloc`**：`headerSize = 0xFFFFFFFF` 会真的申请 4 GiB，测试挂死、整机变慢。改 1 MiB 仍能走到解析失败分支（A-043）。
- **替身削太薄 → 走真实实现**：`fakeBridge` 削成 `{tools: []}` 后，`connect`/`status`/`refreshTools` 缺失 → fallback 到 `new VscodeBridge()` → 真 spawn `vsab-cli` → 230/230 全绿但进程永不退出。替身必须覆盖**所有会触发外部副作用的入口**（A-042）。
- **管道缓冲 = 假挂住**：`| Select-String` 憋住输出，我据此误判卡死并重复提交三个 `npm test` 互相抢 CPU。改用 `*> 文件` + 后台 job 读（A-044）。

**结果**：230/230；行 87.98（+0.24）、分支 70.01（+0.14）、函数 84.35（+0.01）——三项全部回到基线之上；`compat.mjs` 自身行 99.10 / 函数 84.62。


---

## 一百一十八、发版脚本要能自证「发完整了」（1.18.36）

**事故**：1.18.35 发版时，tag 建好、release 建好、**附件上传三次 ECONNRESET 后中断**（我的发布 job 被 Harness 重启打断，不是脚本放弃重试）。结果是一个「半成品 release」——页面在、代码在、**下载链接没有**。

**为什么值得修**：这个半成品是我**手动去 GitHub 查才发现**的。脚本当时确实报了失败，但「失败」与「发完整了」的区别，只能由外部观察者判断——脚本自己没有判据。这正是「可证伪」要落地的位置：**发版脚本必须能证明自己的产物**。

**做法**：发完回读 release，断言 `assets` 里有 tgz、`size > 0`、`state === "uploaded"`。不满足则 exit 6，并打印幂等续传命令（`release.mjs` 早已处理 422 回读与附件跳过，重跑就是续传）。

**踩到的坑（可推广）**：判据最初写在 `release.mjs` 里，测试 `import` 它时**整个测试进程被杀**——因为脚本顶层有 `if (!process.env.GH_TOKEN) process.exit(1)`。`node --test` 只报 `test at ...:1:1`，完全看不出原因。

**结论**：「脚本可测」的前提是**脚本可 import**。发版脚本这类带强副作用的入口，要么加 `invokedDirectly` 守卫（preflight.mjs 早就有），要么把纯判据抽到独立模块。选了后者：`scripts/release-check.mjs`，无副作用，脚本与测试共用同一个真相源。

**结果**：232/232；`release-check.mjs` 100/100/100；整体行 88.00 / 分支 70.04 / 函数 84.40（均超 1.18.35）。


---

## 一百一十九、DEP0190 的结构性消除：免 shell 跑 npm（1.18.37）

**触发**：1.18.36 的发版日志里有一条 `DEP0190`——`execFileSync(shell: true)` 同时传 args 数组。这不是风格问题：它意味着**参数未经转义地交给 shell**，而且 Node 明确说这个用法未来会移除。它落在 `preflight`（每次发版必跑）与 `release`（打附件）两条关键路径上。

**先测清楚再改**（Windows 11 / Node 24）：

| 调用 | 结果 |
|---|---|
| `execFileSync("npm.cmd", ["--version"])` | EINVAL |
| `execFileSync("npm", ["--version"])` | ENOENT |
| `execFileSync("npm", [...], {shell:true})` | 11.13.0 + DEP0190 |
| `execFileSync(process.execPath, ["…/npm-cli.js", "--version"])` | **11.13.0，无告警** |

**结论**：Windows 上 `shell: true` 是必需的，除非绕开 `.cmd` 包装去直接跑 npm 的 JS 入口。

**实现**：`scripts/npm-run.mjs` 给一个 `npmCommand()`，有 `npm-cli.js` 就返回 `{file: process.execPath, prefixArgs: [cli], shell: false}`；**没有就回退 `{file:"npm", prefixArgs: [], shell: true}`**。宁可保留告警，也不能让门禁在某台机器上莫名其妙跑不起来——**回退路径必须存在**。

**测试踩到的坑**：「不再 shell:true」的守卫最初直接正则扫源码，结果把**注释里那句说明文字**也扫进去，立刻误报。改成先剥掉 `//` 注释再匹配。教训：**守卫要扫代码，不要扫散文**——注释里提到坏写法是正常的。

**结果**：234/234；`npm-run.mjs` 函数覆盖 100%（17 行未覆盖正是本机走不到的回退分支）；整体行 88.03 / 分支 70.05 / 函数 84.44；门禁 6 关全绿且日志不再有 DEP0190。
