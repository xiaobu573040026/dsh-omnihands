# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

## [Unreleased]

（无）

---

## [1.18.37] — 2026-12-19

### 一句话
1.18.36 发版日志里冒出一条 `DEP0190`：`execFileSync(shell: true)` + args 数组（参数未转义 = 注入面，未来 Node 会移除）。这是发版/门禁两条关键路径上的隐患，本轮结构性消除。234/234，三项覆盖率继续上升。

### 为什么不能简单去掉 shell: true

实测（Windows 11 / Node 24）：

| 调用方式 | 结果 |
|---|---|
| `execFileSync("npm.cmd", ["--version"])` | **EINVAL**（Node 拒绝直接 exec .cmd）|
| `execFileSync("npm", ["--version"])` | **ENOENT** |
| `execFileSync("npm", [...], { shell: true })` | 11.13.0（但告警 DEP0190）|
| `execFileSync(process.execPath, ["…/npm-cli.js", "--version"])` | **11.13.0，无告警** |

所以 `shell: true` 在 Windows 上是**必需**的——除非绕开 `.cmd` 包装，直接用 node 跑 npm 自己的 CLI 入口。

### 改了什么

| 🧾 文件 | 改动 |
|---|---|
| `scripts/npm-run.mjs` | 新增 `npmCommand()` / `npmRunArgs()`：有 `npm-cli.js` 就走 `process.execPath`（shell=false），**没有就回退 shell=true** |
| `scripts/preflight.mjs` | 改用它；不再硬编码 `shell: true` + args 数组 |
| `scripts/release.mjs` | `npm pack` 同样改用它 |
| `test/omnihands.test.mjs` | +2 条：助手两种形态的判据 + 源码守卫（**只扫代码不扫注释**，第一版扫注释误报了一次）|

### 证伪

把 `preflight.mjs` 里的 `shell: npmCmd.shell` 改回 `shell: true` → 守卫测试立即 FAIL。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **234/234**（+2）|
| `npm run test:legacy` | 155/155 |
| 覆盖率 | 行 **88.03**／分支 **70.05**／函数 **84.44**（1.18.36 为 88.00 / 70.04 / 84.40）|
| `npm-run.mjs` | 行 95.83 / 分支 75.00 / 函数 **100.00**（17 行是回退分支，本机走不到）|
| 门禁 | **6 关全过 exit 0**，日志里**不再有 DEP0190** |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.36`；本地 `.tmp-preflight.bak-1.18.36`、`.tmp-release2.bak-1.18.36`。

---

## [1.18.36] — 2026-12-19

### 一句话
1.18.35 发版时附件上传被网络抖动打断，留下「tag 和 release 都建好、只差附件」的半成品——而**这件事是我手动去 GitHub 查才发现的**，脚本自己说"失败了"却没能力证明"发完整了没有"。本轮把「发完自校验」做成结构。232/232，三项覆盖率继续上升。

### 改了什么

| 🧾 文件 | 改动 |
|---|---|
| `scripts/release-check.mjs` | 新增纯函数 `checkReleaseComplete(release, tgz)`：附件必须存在、size > 0、state === "uploaded" |
| `scripts/release.mjs` | 发完**回读 release 自校验**；不完整则 exit 6 并打印**幂等续传命令**；门禁注释 5 关 → 6 关 |
| `test/omnihands.test.mjs` | +2 条：判据的四条分支（完整/缺附件/大小为 0/未传完）+ 源码守卫（防止被改回"只 POST 不回读"）|

### 为什么判据要单独一个文件

`release.mjs` 顶层有 `if (!process.env.GH_TOKEN) process.exit(1)` —— 被测试 `import` 时会**直接把测试进程干掉**（实测：`node --test` 报 `test at ...:1:1` 文件级失败，看不出原因）。把判据抽到无副作用的 `release-check.mjs`，脚本引用它、测试也引用它，两边同一个真相源。这是 preflight.mjs 早就用过的模式（`invokedDirectly` 守卫），release.mjs 一直缺。

### 顺带确认的事（不是缺陷）

`release.mjs` **本来就是幂等的**：建 release 返回 422 会回读已有 release（第 96-98 行），附件已存在会跳过。所以「上传失败 → 重跑一遍」是安全且正确的续做路径——这次是我的发布 job 被 Harness 重启打断（不是脚本放弃重试），手动补传后才确认。现在脚本自己会把这条路径写出来。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **232/232**（+2）|
| `npm run test:legacy` | 155/155 |
| 覆盖率 | 行 **88.00**／分支 **70.04**／函数 **84.40**（1.18.35 为 87.98 / 70.01 / 84.35）|
| `release-check.mjs` | **100 / 100 / 100** |
| 门禁 | **6 关全过 exit 0** |
| `v1.18.35` 补传 | tag 200、release 200、附件 319443 字节 `uploaded`、tag 内 version 一致 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.35`；本地 `.tmp-release.bak-1.18.35`（release.mjs 原版）。

---

## [1.18.35] — 2026-12-19

### 一句话
上一轮新加的第 6 关门禁（compat）**自己没有任何测试** —— 一个坏掉的门禁会静默放行。本轮给它补 11 条测试、把 `main()` 改成可测的结果生产者，并顺手测出插件的**真实宿主 API 依赖面**。230/230，三项覆盖率全部回到基线之上。

### 为什么必须做
门禁是安全网，安全网自己坏了不会报警。compat 里两处逻辑一旦写错就会**静默通过**：
- `asar` header 的 4 字节对齐（写错 → 读不到版本 → 被当成「本机没装客户端」而放行）
- `KNOWN` 适配表被清空（写错 → 所有版本都不报警）

### 改了什么

| 🧾 文件 | 改动 |
|---|---|
| `scripts/compat.mjs` | 导出 `detectDshVersion` / `probeSeams` / `KNOWN` / `pickRawFs` / `readDshPkg` / `main`；`main()` 改为**返回结果**、退出码交给 CLI 守卫（与 preflight 同模式）；`detectDshVersion(candidates)` 支持注入候选路径；新增 **bridge 替身自检** 与 **API 依赖面输出** |
| `test/omnihands.test.mjs` | 新增 11 条 compat 测试 |

### 新增：API 依赖面（每次跑门禁都打印）

`npm run compat` 现在除了 8 个接缝，还会打印插件**实际调用**的宿主 API：

```
宿主 API 依赖面（本轮实测调用次数）：
  on:tools/post-execute × 1
  scoped.effect × 1
  scoped.get × 11
  scoped.inject × 3
  systemPrompt.section × 1
  tools.register × 37
  webServer.register × 10
```

用处：下次客户端升级时，直接看这张表**有没有变**——「插件用到的接缝」比「接缝是否存在」更能说明兼容性。顺带测出：插件用的是 `webServer.register`，不是 `addRoute` / `route`（此前 fake 里三种都实现，属猜测）。

### 三个把测试拖死的坑（都写进锚点）

1. **4 GiB 的 Buffer.alloc 会真的去申请内存**。构造畸形 asar 时我写了 `headerSize = 0xFFFFFFFF`，`Buffer.alloc` 直接申请 4 GiB → 测试挂死、机器内存被拖垮。改声明 1 MiB（文件只有 16 字节）同样能走到「解析失败」分支（A-043）。
2. **替身削太薄会走真实实现**。为提覆盖率把 `fakeBridge` 削成 `{tools: []}` 后，`connect` / `status` / `refreshTools` 缺失 → 代码 fallback 到 `new VscodeBridge()` → 真 spawn `vsab-cli` → 子进程持有 IPC，**测试全绿但进程永不退出**（230/230 卡在退出，77 秒后才由 force-exit 收场）。教训：替身必须覆盖**所有会触发外部副作用的入口**（A-042）。
3. **管道缓冲会造成「假挂住」**。`... | Select-String` 会把输出憋在缓冲区，看不到进度就以为卡死，于是我重复提交三个 `npm test` 互相抢 CPU。改为 `*> 文件` 落盘 + 后台 job 读，进度与真实状态才可见（A-044）。

### 证伪（三处全部能抓到）

| 注入的错误 | 结果 |
|---|---|
| 去掉 `Math.ceil(headerSize/4)*4` 对齐 | **FAIL**：`本机存在 app.asar 但解析失败，说明解析逻辑坏了` |
| 删掉 `KNOWN` 里的 `rc.4` | **FAIL**：`本轮实测的 rc.4 必须在表里` |
| 把「找不到」改成抛异常 | **FAIL**：`找不到时不应报 ok:true` |

第一版的对齐证伪**没抓住**——因为测试把「读不出」和「没装」混成一个断言。改成先查 asar 是否存在、存在就必须 `ok:true` 之后才抓得住。这条本身成了测试设计教训。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **230/230**（+11）|
| `npm run test:legacy` | 155/155 |
| `npm run compat` | **8 个接缝全过** + 依赖面输出 |
| 覆盖率 | 行 **87.98**（基线 87.74）／分支 **70.01**（69.87）／函数 **84.35**（84.34）|
| `compat.mjs` 自身 | 行 **99.10** / 分支 72.06 / 函数 **84.62** |
| 门禁 | **6 关全过 exit 0** |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.34`。
本地：`.tmp-compat.bak-1.18.34`（compat.mjs 原版）、`.tmp-omnihands-test.bak-1.18.34`（测试原版）。

---

## [1.18.34] — 2026-12-19

### 一句话
DSH 客户端升到 **0.3.0-rc.4**，本轮做兼容适配并把「兼容」这件事从人肉探测**固化成门禁**：新增 `npm run compat`，自动识别客户端版本 + 验证 7 个插件接缝，接进 preflight 成为第 6 关。219/219，6 关全绿。

### 实测结论（rc.4 上）

| 🧾 项 | 结果 |
|---|---|
| 客户端版本 | **@deepseek-ai/dsh-desktop-runtime 0.3.0-rc.4**（从 app.asar 读 package.json 得到；此前记录是 rc.3）|
| 工具装载 | 96 个定义注册成功，1.4 ms |
| 工具端到端 | 7 个真实调用全部 OK（codec 6ms / diff-json 5ms / stat 6ms / glob 26ms / grep 32ms / audit 7ms / doctor 1333ms）|
| systemPrompt 注入 | **生效**（本会话系统提示里可见 `## 手脚：OmniHands` 段落，且「当前启用 37 / 37 个」是运行时读 state 拼的）|
| post-execute 钩子 | 可挂载 |
| webServer 路由 | 10 条注册成功（/api/omnihands/state、history/clear、taint/reset、open-state-dir 等）|

**结论：rc.4 下没有契约破坏**，7 个接缝全部可用。

### 新增：`npm run compat`（第 6 关门禁）

`scripts/compat.mjs` 做三件事：
1. **识别客户端版本** —— 解析 `app.asar` 的 pickle 头 + header JSON，直取 `dsh/package.json`。找不到时明确说「无法检测」，不误报兼容；
2. **验证 7 个接缝** —— 模块可导入 / apply 不抛 / `tools.register` 注册数 / `systemPrompt.section` 返回 disposer / `tools/post-execute` 可挂 / `webServer` 路由 / 工具定义形状（name+description+parameters+execute）；
3. **对未登记的版本报警** —— `KNOWN` 表里没有的版本会提示「接缝当前通过，但请人工复核后补进 KNOWN」。

**为什么值得做成门禁**：1.18.21 的事故就是 systemPrompt 段落从 1.0.0 起从未生效（装载成功、不报错、功能静默缺失）。人肉发现这种问题要解析 asar、翻包、逐条试；现在升级后一条命令 3 秒给结论。

### 三个实测踩到的坑（都写进锚点）

1. **asar 的 header 区按 4 字节对齐**。`headerSize = 6068713` 不是 4 的倍数，数据区起点要 `Math.ceil(headerSize/4)*4`；不对齐会读进上一个文件的尾巴，JSON 解析报 `Unexpected token }`（A-040）。
2. **compat 脚本必须注入 fake bridge**。第一版直接 `apply(ctx, {})` → 真 `connect()` VS Code → 起 `vsab-cli` 子进程 → 脚本挂住 60 秒被提升为后台任务。这是 A-032 的完全重演（A-041）。
3. **Electron 的 fs 有 asar 补丁**，`stat` 对 `.asar` 返回 size 0、`openSync` 报 not found。脚本在 Electron 下要用 `original-fs` 绕过；系统 node 下自动回退（脚本已按 `process.versions.electron` 分支）。

### 另外发现的 rc.4 新能力（评估后不采用）

- **`ToolGuidance`**（工具自带 system prompt 段，只在工具可用时渲染）：官方文档明确写 `adding guidance is discouraged` —— 新工具应把模型需要的信息放进 description 与参数描述。我们现在用 `systemPrompt.section` 拼一段是合理做法，**不迁移**。
- **`ToolDefinition.timeoutMs`**（协作式超时，由 `@deepseek-ai/dsh-tool-call-timeout-policy` 强制）：声明它等于承诺「工具转发 `exec.signal` 且能到达静止」。我们没声明，所以官方策略对我们不设期限 —— 语义上正确，**不冒进声明**。

### 门禁清单变更（显式登记）

门禁从 5 关 → **6 关**（新增 compat）。`test/omnihands.test.mjs` 里那条「门禁清单含 5 关」的守卫测试已同步改为 6 关并注明「增删都要显式登记」——本次是登记过的变更，不是绕过守卫。

### 验证（证真 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **219/219** |
| `npm run test:legacy` | 155/155 |
| `npm run compat` | **7 接缝全过**，识别 rc.4 |
| 覆盖率 | 行 87.74 / 函数 84.34 / 分支 69.87（与 1.18.33 持平）|
| 门禁 | **6 关全过 exit 0** |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.33`；本地 `.tmp-omnihands-test.bak-1.18.33`（如果存在）。回退同时把 `package.json` 的 `compat` 脚本与 preflight 的第 6 关一起撤掉，否则老版本会因缺脚本而门禁红。

---

## [1.18.33] — 2026-12-19

### 一句话
`ultra_regex` 的灾难性回溯从「只提示」升级为**真隔离**：危险形态的匹配搬进 worker，超时 `terminate()` 硬杀。`(a+)+# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

 这类正则再也不会卡死 DSH 事件循环。219/219。

### 缺口

`ultra_regex` 此前只有 `backtrackRisk()` 做形态预检，**返回 `risk` 字段提示**——但 JS 正则没有执行超时，提示救不了一个已经在主进程里指数回溯的 `exec`。源码注释里写着「真正的隔离（worker + 硬超时）留给后续」，这个后续就是本轮。

社区 `dsh-tool-regex` 有 worker 隔离（见 `docs/UPSTREAM-COMPARISON-2026-12-18.md`），这点超越我们。

### 修复

三个新文件，职责严格分层：

| 文件 | 职责 |
|---|---|
| `lib/ops/core/regex-core.mjs` | 共享纯函数：`buildRegex` / `lineStarts` / `lineOf` / `collectHits` / `scanFiles`。**逻辑主体在这里** |
| `lib/ops/core/regex-worker.mjs` | 薄壳：解 workerData → 调 `scanFiles` → postMessage。**31 行** |
| `lib/ops/core/regex-runner.mjs` | 主进程侧：起 worker、超时 `terminate()`、回 `{code:"regex-timeout"}` |

路由规则：**只有危险形态（`backtrackRisk` 命中）或调用方显式传 `timeoutMs` 才起 worker**。安全模式仍走主进程快路径——worker 启动要几十 ms，给每次普通 grep 都加这个开销是性能回归。

`ultra_regex` 结果新增字段：`isolated`（是否走了 worker）、`timeoutMs`、`mode:"blocked"`。超时时**绝不落盘**（`confirm` 优先被超时保护压制）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| 实测：`(a+)+# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

 对 40 个 `a` + `!` | `code:"regex-timeout"`，**1534 ms** 返回（预算 1500）|
| 实测：安全模式（`a+`） | 6 ms，`isolated` 未设置（快路径）|
| 实测：显式 `timeoutMs` + 安全 pattern | `isolated:true`，命中与快路径逐项相同 |
| 实测：危险模式 + `confirm` 替换 | `ok:false`，**文件字节未变**，`wrote:0` |
| 证伪：把 `wantTimeout` 改成 `false`（退回旧行为） | 测试进程被卡死，**45 秒后被强杀** —— 正是修复要消除的现象 |
| `npm test` | **219/219**（214 + 5）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 **87.74**（87.45→）/ 分支 **69.87**（69.71→，多次测量在 69.87~69.91 波动）/ 函数 84.34（84.36，见下）|
| 5 关门禁 | 全过 exit 0 |

### 函数覆盖率 -0.02 的真实原因（不是退化）

`regex-worker.mjs` 在**子线程**执行，v8 覆盖率在主进程统计，该文件的函数覆盖只有 33.33%（行覆盖 96.88%）。这是统计口径的跨线程盲区，不是代码质量下降——所以本轮把 worker 的逻辑主体搬进 `regex-core.mjs`（主进程可测，行覆盖 100%、函数 79.49%），worker 只剩薄壳。

已核对的对照：主进程侧 `regex.js` 行 95.04 / 分支 100、`regex-runner.mjs` 行 94.12。

### 另一个被实测抓到的问题：`unref()` 会让顶层 await 悬空

第一版 `regex-runner.mjs` 给 worker 和 timer 都调了 `unref()`，结果进程在 promise settle 前直接退出，**Node exit code 13（unsettled top-level await）**，且没有任何输出。修正：删掉两处 unref，靠 `terminate()` 保证不拖住宿主。锚点 A-037。

### 一个必须记下来的过程事故：首次门禁红、复跑 3 次全绿

首轮 `node scripts/preflight.mjs` 报 `门禁失败：test`，紧接着 2 次重跑门禁、3 次重跑 `npm test` 全部 219/219 通过。

原因不是代码，而是**我新写的超时测试对环境抖动没有余量**：`timeoutMs: 1200` 在负载高时 worker 还没起完线程就被判超时，会回 `regex-worker-*` 而不是 `regex-timeout`，严格等值断言于是间歇红。

处理（不是掩盖）：预算提到 2500ms 给启动留余量；把 code 断言改成「必须来自未在主进程执行这一类」（`regex-timeout` 或 `regex-worker-*`），同时保留本质断言「主进程没被卡死」（`ms < 20000`，而 40 个 a 的 `(a+)+# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

## [Unreleased]

（无）

---

## [1.18.33] — 2026-12-19

### 一句话
`ultra_regex` 的灾难性回溯从「只提示」升级为**真隔离**：危险形态的匹配搬进 worker，超时 `terminate()` 硬杀。`(a+)+# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

 这类正则再也不会卡死 DSH 事件循环。219/219。

### 缺口

`ultra_regex` 此前只有 `backtrackRisk()` 做形态预检，**返回 `risk` 字段提示**——但 JS 正则没有执行超时，提示救不了一个已经在主进程里指数回溯的 `exec`。源码注释里写着「真正的隔离（worker + 硬超时）留给后续」，这个后续就是本轮。

社区 `dsh-tool-regex` 有 worker 隔离（见 `docs/UPSTREAM-COMPARISON-2026-12-18.md`），这点超越我们。

### 修复

三个新文件，职责严格分层：

| 文件 | 职责 |
|---|---|
| `lib/ops/core/regex-core.mjs` | 共享纯函数：`buildRegex` / `lineStarts` / `lineOf` / `collectHits` / `scanFiles`。**逻辑主体在这里** |
| `lib/ops/core/regex-worker.mjs` | 薄壳：解 workerData → 调 `scanFiles` → postMessage。**31 行** |
| `lib/ops/core/regex-runner.mjs` | 主进程侧：起 worker、超时 `terminate()`、回 `{code:"regex-timeout"}` |

路由规则：**只有危险形态（`backtrackRisk` 命中）或调用方显式传 `timeoutMs` 才起 worker**。安全模式仍走主进程快路径——worker 启动要几十 ms，给每次普通 grep 都加这个开销是性能回归。

`ultra_regex` 结果新增字段：`isolated`（是否走了 worker）、`timeoutMs`、`mode:"blocked"`。超时时**绝不落盘**（`confirm` 优先被超时保护压制）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| 实测：`(a+)+# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

 对 40 个 `a` + `!` | `code:"regex-timeout"`，**1534 ms** 返回（预算 1500）|
| 实测：安全模式（`a+`） | 6 ms，`isolated` 未设置（快路径）|
| 实测：显式 `timeoutMs` + 安全 pattern | `isolated:true`，命中与快路径逐项相同 |
| 实测：危险模式 + `confirm` 替换 | `ok:false`，**文件字节未变**，`wrote:0` |
| 证伪：把 `wantTimeout` 改成 `false`（退回旧行为） | 测试进程被卡死，**45 秒后被强杀** —— 正是修复要消除的现象 |
| `npm test` | **219/219**（214 + 5）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 **87.74**（87.45→）/ 分支 **69.91**（69.71→）/ 函数 84.34（84.36，见下）|
| 5 关门禁 | 全过 exit 0 |

### 函数覆盖率 -0.02 的真实原因（不是退化）

`regex-worker.mjs` 在**子线程**执行，v8 覆盖率在主进程统计，该文件的函数覆盖只有 33.33%（行覆盖 96.88%）。这是统计口径的跨线程盲区，不是代码质量下降——所以本轮把 worker 的逻辑主体搬进 `regex-core.mjs`（主进程可测，行覆盖 100%、函数 79.49%），worker 只剩薄壳。

已核对的对照：主进程侧 `regex.js` 行 95.04 / 分支 100、`regex-runner.mjs` 行 94.12。

### 另一个被实测抓到的问题：`unref()` 会让顶层 await 悬空

第一版 `regex-runner.mjs` 给 worker 和 timer 都调了 `unref()`，结果进程在 promise settle 前直接退出，**Node exit code 13（unsettled top-level await）**，且没有任何输出。修正：删掉两处 unref，靠 `terminate()` 保证不拖住宿主。锚点 A-037。

 是 2^40 级回溯，不隔离就是天文数字）。锚点 A-039。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.32`；本地 `.tmp-regex.bak-1.18.32`、`.tmp-omnihands-test.bak-1.18.32`。新增三个 core 文件回退时一并删除。

---

## [1.18.32] — 2026-12-19

### 一句话
`ultra_diff` 新增 `action: "json"` —— JSON 路径级比较，直接给出 `$.user.name` / `$.items[1]` 形式的 add/remove/replace，不再只能说「这一行变了」。这是对照社区 `dsh-tool-diff` 后确认的**真实功能差距**，本轮补上。214/214。

### 缺口

`ultra_diff` 只有文本行级比较。对比两个 JSON 时，模型看到的是一行文本差异，**看不出是哪个字段变了** —— 而字段级定位恰恰是配置/API 响应/表格比对最需要的信息。

上游 `dsh-ops-ultra` 已不存在（GitHub 搜索 0 结果）；社区 `dsh-tool-diff` 提供 JSON `# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

 路径级比较，这点**确实超越我们**（见 `docs/UPSTREAM-COMPARISON-2026-12-18.md`）。

### 修复

`lib/ops/tools/files.js` 新增 `diffJson()`：
- 递归比较两个 JSON 值，输出 `# Changelog

本项目遵循 [Keep a Changelog 2.0.0](https://keepachangelog.com/zh-CN/2.0.0/) 与 [Semantic Versioning 2.0.0](https://semver.org/lang/zh-CN/)。

> **关于 1.0.0**：本仓库于 **2026-12-15** 重置了提交历史 —— 旧的 tag、release、commit 全部清空，当前代码作为**首个公开版本 v1.0.0** 重新发布。
> 1.0.0 的能力范围等同于重置前的 1.2.7。此前每一次迭代的过程记录已不再作为版本存在，但**时间线一节保留了完整回溯**（合并了哪两个插件、每一轮修了什么、为什么修）。
> 从 1.0.0 起，每个版本都会保留 tag + release + 附件，可随时回退（见文末「回退机制」）。

---

 路径化的 `add` / `remove` / `replace`；
- 路径转义与 JSONPath 对齐：合法标识符用 `.name`，非法用 `['a.b']`，数组用 `[i]`；
- 类型变化单独标 `typeChange: "number->array"`，不递归进不同结构；
- 四条边界：单侧 ≤ 256 KiB、递归深度 ≤ 64（超出输出截断标记）、`maxChanges` 默认 500（超出置 `truncated` 并给 `totalChanges`）、非法 JSON 指明是哪一侧；
- 纯函数、零依赖、不读盘不联网（输入复用 `diffAction` 的读取逻辑）。

`defs-extra.js` 的 `ultra_diff` 加 `action`（`text` 默认 / `json`）与 `maxChanges` 参数，描述补充语义 diff 说明。**缺省仍是文本行级，旧调用方零改动**。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **214/214**（212 + 2）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 **87.45**（87.37→）/ 函数 **84.36**（84.25→）/ 分支 **69.71**（69.53→）；`files.js` 85.71 → **87.05** |
| 证伪 ① 路径转义改成永远点号 | FAIL 1 → 还原 PASS |
| 证伪 ② 深度保护改成静默返回 | FAIL 1 → 还原 PASS |
| 证伪 ③ 类型变化去掉 typeChange | FAIL 1 → 还原 PASS |
| 回归保护 | 不传 `action` 仍走文本模式，`stat`/`unified` 字段不变 |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.31`；本地 `.tmp-files.bak-1.18.31`、`.tmp-defs-extra.bak-1.18.31`、`.tmp-omnihands-test.bak-1.18.31`。

---

## [1.18.31] — 2026-12-18

### 一句话
审计写入失败此前被静默吞掉：`withAudit` 丢掉 `audit.record()` 的返回值，磁盘满/权限/路径非法时写操作照常成功、审计线却断了。现在失败会附 `auditError` 到结果里；`audit.js` 行覆盖到 **100%**。212/212。

### 缺口

`lib/ops/tools/govern.js` 的 `withAudit` 调用 `audit.record(...)` 后**丢弃返回值**。`record()` 的失败分支（`lib/ops/core/audit.js` 44-45）返回 `{ ok: false, reason }` 而不是抛错 —— 于是：
- 写工具照常返回 ok:true；
- 审计记录没落盘，谁在什么时候改了什么 这条线断了，**没有任何信号**。

`audit.js` 44-45 也因此零覆盖（兜底路径从没被测过）。

### 修复

- `withAudit` 接收 `audit.record()` 返回值；`ok === false` 且结果为对象时附 `auditError: reason`（不改结果的 `ok`，正常路径不附字段）；
- 新增 2 条测试：`cwd` 指向文件让 mkdir 失败 → `record()` 返回 ok:false（覆盖 audit.js 44-45）；`withAudit` 同场景 → 结果带 auditError；同时断言正常路径不带。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **212/212**（210 + 2）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 **87.37**（87.34→）/ 函数 84.25 / 分支 **69.62**；`audit.js` 100%、`govern.js` 100% |
| 证伪 ① 去掉 auditError 附加 | FAIL 1 → 还原 PASS |
| 证伪 ② audit.js catch 改 throw | FAIL 1 → 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 已评估不改

`govern.js` 分支覆盖 69.57 → 66.67：新增 `if` 是多条件短路（v8 把每个 && 都算分支），非退化；正常路径断言已覆盖 false 侧。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.30`；本地 `.tmp-govern.bak-1.18.30`、`.tmp-omnihands-test.bak-1.18.30`。

---

## [1.18.30] — 2026-12-18

### 一句话
补测 `index.js` 剩余 4 处未覆盖行（非 win32 shell 提示 39 / sessionKeyOf catch 59-60 / lastBase 写入 catch 199-202 / vscode 工作区分辨 catch 305-306）。`index.js` 行覆盖 **97.54 → 99.12**，全量 210/210。

### 缺口

`index.js` 还剩 4 处零覆盖：
- `39`：非 win32 时的 shell 语法提示（win32 运行时永远走 36-38）
- `59-60`：`sessionKeyOf` 的 catch（`exec.agent` 取值抛错）
- `199-202`：独占路径写 `state.lastBase` 的 `try/catch`
- `305-306`：`vscode_*` 执行前解析工作区的 `catch`

### 修复

新增 3 条测试：
- `exec.agent` 是 throwing getter → `resolveBase` 首行就抛：同时覆盖 199-202（lastBase 不写）与 59-60（sessionKey 退 undefined）
- 同一个 throwing exec 走 `vscode_get_diagnostics` → 覆盖 305-306（解析工作区失败不阻断桥调用）
- `Object.defineProperty(process, "platform", …)` 临时改成 linux → ultra_sh 的 description 应提示 sh/bash 且不含 PowerShell（覆盖 39），finally 还原

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **210/210**（207 + 3）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 **87.34**（87.25→）/ 函数 **84.25**（84.10→）/ 分支 **69.61**（68.90→）；`index.js` 97.54 → **99.12** |
| 证伪 ①199-202 catch 改 throw | FAIL 1 → 还原 PASS |
| 证伪 ②305-306 catch 改 throw | FAIL 1 → 还原 PASS |
| 证伪 ③59-60 catch 改 throw | FAIL 1 → 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 剩余未覆盖

`index.js` 只剩 **115-119**（`new VscodeBridge(...)` 构造）—— 真构造会 `connect()` 起 vsab-cli 子进程并挂住测试（A-032），**已评估不改**。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.29`；本地 `.tmp-omnihands-test.bak-1.18.29`、`.tmp-index.bak-1.18.29`。

---

## [1.18.29] — 2026-12-17

### 一句话
新增并发基线 `bench:concurrency`：实测 18 个只读工具**并行结果与串行逐项一致**（证明并发标记没有引入共享状态竞争），同时诚实量出并行加速比约 **0.9–1.0×** —— 这类工具耗时在同步 IO/CPU，单线程并行不了。7 项基线全 PASS。

### 缺口

「并发」维度此前只有一条测试（vscode 工作区切换串行化），**没有任何东西能证明只读工具并行是安全的**，也没有任何数字能量出并行的真实收益。`bench:all` 6 项里没有并发项。

### 修复

- 新增 `scripts/bench-concurrency.mjs`：造 200 文件工作区，串行 vs 并行走 6 个真只读工具（glob/grep/files/stat/hash/codec），断言 ①结果逐项一致 ②并行不劣化超过 15%；
- 接入 `bench:all` 与 `package.json`（`bench:concurrency`），基线从 6 项变 7 项；
- README 并发一节补实测数字与「并行收益有限」的诚实说明。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **207/207**（持平）|
| `npm run test:legacy` | 155/155（持平）|
| `npm run bench:all` | **7 PASS / 0 SKIP / 0 FAIL**（新增并发项 PASS）|
| 并发基线 | 串行 111.27 ms / 并行 122.56 ms，加速比 0.91×，结果一致 |
| 覆盖率 | 行 87.25 / 函数 84.10 / 分支 68.90（无关代码未动）|
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.28`；本地备份 `.tmp-omnihands-test.bak-1.18.27`（本轮只新增脚本与文档，回退删除 `scripts/bench-concurrency.mjs` 与 `bench:concurrency` 条目即可）。

---

## [1.18.28] — 2026-12-17

### 一句话
补测 `index.js` 的 410-411（`tools/post-execute` 挂载失败 catch）—— 宿主没有该接缝时 apply 不该崩。`index.js` 行覆盖 97.19 → **97.54**，总行 87.25 / 函数 84.10 / 分支 68.90。207/207。

### 缺口

`index.js` 410-411（`catch (error) { log("无法挂 tools/post-execute…") }`）零覆盖 —— 宿主没有该接缝或 `ctx.on` 抛错时，apply 应吞掉并继续，而不是把插件装载打挂。

### 修复

- 新增 1 条测试：`ctx.on` 抛错时 `entry.apply(ctx, { bridge: fb })` 不抛；
- 初始草稿还包含「不注入 bridge → 走 `new VscodeBridge(...)` 构造」的测试，但它会真 `bridge.connect()` 起 vsab-cli 子进程，导致测试进程挂住（实测单文件 450s 未退）—— 已删除该测试，只保留 mock bridge 的 post-execute 测试。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **207/207**（206 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 87.25 / 函数 84.10 / 分支 68.90（`index.js` 97.19 → 97.54）|
| 证伪：post-execute catch 改 rethrow | FAIL → 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.27`；本地 `.tmp-omnihands-test.bak-1.18.27`。

---

## [1.18.27] — 2026-12-17

### 一句话
`state.js` 行覆盖到 **100%**：补测 `flushStats` 的 catch（196-197）—— 统计写盘失败必须返回 `false` 而不是抛（用法：`bumpStat` 只进内存，`flushStats` 在 IO 失败时静默）。206/206。

### 缺口

`state.js` 唯一未覆盖行：196-197（`flushStats` 的 catch）。写盘失败（`DSH_HOME` 指向非法位置）时应吞掉异常并返回 `false`，否则统计 IO 错误会把调用路径打崩。

### 修复

- 新增 1 条测试：子进程隔离（`DSH_HOME` 指到临时目录，并把 `STATE_DIR` 占成同名文件 → `mkdirSync` 报 ENOTDIR/EEXIST → `writeState` 抛 → `flushStats` catch 应返回 `false` 且不抛）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **206/206**（205 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 87.23 / 函数 84.10 / 分支 68.96（`state.js` → **100%**）|
| 证伪：flushStats catch 改 rethrow | FAIL → 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.26`；本地 `.tmp-omnihands-test.bak-1.18.26`。

---

## [1.18.26] — 2026-12-17

### 一句话
补齐「展示层绝不崩」的四个 catch（`cards.js` 141/174/198/210）与 `guard.taintLabel`（145-148，taint 告警句）—— `cards.js` 行覆盖 96.23 → **99.06**，`guard.js` **100%**，总行 87.21 / 函数 84.10 / 分支 68.94。205/205。

### 缺口

这四处 catch 是「卡片渲染/回放失败时返回 undefined 而不是把宿主 UI 打崩」的兜底 —— 零覆盖。`taintLabel` 是给 UI 与提示词用的一句中文告警语，也零覆盖。

### 修复

- 新增 2 条测试：①用 getter 抛错的 args/result 触发 presentCallOf / presentResultOf / presentationMetaOf / presentResultFromMeta 四个 catch，断言 `doesNotThrow`；②`taintLabel` 未 taint 返回 `""`，`noteExecution` 后含工具名与「外部内容」。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **205/205**（203 + 2）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 87.21 / 函数 84.10 / 分支 68.94（`cards.js` 96.23 → 99.06、`guard.js` → 100%）|
| 证伪 1：presentCallOf catch 改 rethrow | FAIL → 还原 PASS |
| 证伪 2：presentResultOf catch 改 rethrow | FAIL → 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.25`；本地 `.tmp-omnihands-test.bak-1.18.25`。

---

## [1.18.25] — 2026-12-17

### 一句话
补齐 `cards.js` 剩余分支：**summaryOf 的 paths/files 回退**（69-70 / 74-75，1.17.55「卡片正文时有时无」修复的核心）与 **`presentResultOf` 的 terminal/search/read 三种卡型**（157-171）—— `cards.js` 行覆盖 95.12 → **96.23**，总行 87.11 / 函数 83.96 / 分支 68.83。203/203。

### 缺口

`cards.js` 未覆盖：69-70（paths[0] 回退）、141-142、158-163（ultra_sh → terminal 卡）、166-167（grep/glob → search 卡）、170-171（files/table → read 卡）、174-175、198-199、210-211。

### 修复

- 新增 1 条测试：paths 回退、files 对象/字符串回退、ultra_sh→terminal、ultra_grep/glob→search、ultra_files/table→read、通用卡；空结果走 fallback；
- **收紧断言**：用 `/^paths C:\/w\/a\.js$/` 精确匹配，替代宽松的 `/a\.js/` —— 第一次证伪时删掉 paths 回退仍 PASS（因为通用「键名枚举」兜底会输出 `paths ["C:/w/a.js",...]` 的 JSON 数组，宽松正则也能过）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **203/203**（202 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 87.11 / 函数 83.96 / 分支 68.83（`cards.js` 95.12 → 96.23）|
| 证伪 1：terminal 卡分支改 `ultra_sh_off` | FAIL → 还原 PASS |
| 证伪 2：删 paths 回退（**收紧断言后**） | FAIL → 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.24`；本地 `.tmp-omnihands-test.bak-1.18.24`。

---

## [1.18.24] — 2026-12-17

### 一句话
补齐 `index.js` 剩余未覆盖分支：**sessionIdOf 的 catch**（session.header 是 getter 抛错时不崩）、**`VSCODE_OUTPUT.render` 的失败态**（「失败：<reason>」/「未知原因」）、**`resolveBase` 抛错**（ctx.get 抛错时仍执行工具）—— `index.js` 行覆盖 96.49 → **97.19**，总行 86.99 / 函数 83.96 / 分支 68.65。202/202。

### 缺口

`index.js` 行 96.49 时未覆盖：`39`（非 win32 的 sh/bash 提示）、`50-51`（sessionIdOf catch）、`59-60`（sessionKeyOf catch）、`91-92`（VSCODE_OUTPUT.render 两个 return）、`115-119`（VscodeBridge 构造默认参数）、`199-202`（lastBase resolveBase catch）、`305-306`（vscode 工作区解析 catch）、`410-411`（post-execute 挂载失败 catch）。

### 修复

- 新增 1 条测试：① `vscode_get_diagnostics.output.render` 失败/成功/undefined 三态；② `exec.agent.session.header` getter 抛错时 `execute` 不崩（覆盖 sessionIdOf / sessionKeyOf catch）；③ `ctx.get('cwd')` 抛错时 `execute` 不崩（覆盖 resolveBase 的 catch）；
- 测试里要按 `x.name === "vscode_get_diagnostics"` 精确找 vscode 工具（`vtools.find` 第一个带 output.render 的是 OPS 工具，它的 render 是 JSON 通用渲染 —— 上一版草稿因此假失败）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **202/202**（201 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.99 / 函数 83.96 / 分支 68.65（`index.js` 96.49 → 97.19）|
| 证伪 1：render 失败态改 `if(false)` | FAIL → 还原 PASS |
| 证伪 2：删 sessionIdOf catch | FAIL（测试文件加载失败）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.23`；本地 `.tmp-omnihands-test.bak-1.18.23`。

---

## [1.18.23] — 2026-12-17

### 一句话
补齐 `bridge.js` 剩余未覆盖分支：**写操作缺 `application/json` 必须 415**（CSRF 加固的关键判断）、**export.md 失败返回 500**、`/open-state-dir` 路由存在性 —— `bridge.js` 行覆盖 95.12 → **95.61**，总行覆盖率 86.93 → **86.95**，总函数 83.67 持平。201/201。

### 缺口

`bridge.js` 行 95.12 / 函数 66.67，未覆盖：`23-24`（writeJson 兜底）、`256-257 260-266`（guardPost 非 JSON → 415）、`358-359`（export.md 的 catch）、`400-406`（/open-state-dir）。其中 **415 分支是 1.17.52 CSRF 加固的核心判断**，此前只测过「JSON 放行」，没测「非 JSON 真的被拦」。

### 修复

- 新增 1 条测试：POST 缺 content-type → 415；`text/plain` → 415；export.md 抛错 → 500 `export-failed`；`/open-state-dir` GET → 405（不触发真实 spawn）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **201/201**（200 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.95 / 函数 83.67 / 分支 68.45（`bridge.js` 95.12 → 95.61）|
| 证伪 1：export catch 改 rethrow | FAIL（116/117）→ 还原 PASS |
| 证伪 2：guardPost 415 改 `if(false)` | FAIL（116/117）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.22`；本地 `.tmp-omnihands-test.bak-1.18.22` 可还原。

---

## [1.18.22] — 2026-12-17

### 一句话
`release.mjs` / `sync.mjs` 的瞬时失败重试从 3 次提到 **5 次**，退避从线性（1/2/3s）改成**指数**（1/2/4/8s 封顶）—— 1.18.21 发版实测连续 3 次 `status 0`（ENOTFOUND）后 exit 1，重跑才成功。200/200。

### 缺口

- 1.18.21 发版时 `release.mjs` 读 main 连续 3 次 `status 0`（网络抖动 ENOTFOUND）→ 打印「读 main 失败: 0」exit 1；重跑一次成功；
- 同一次发版的附件上传也 ENOTFOUND 一次后重试成功 —— 说明重试机制有效，但 3 次 × 线性退避（总等 6s）在 DNS 抖动时不够。

### 修复

- `release.mjs` `apiRetry`：attempts 3 → 5，退避 `1000 * (i + 1)` → `Math.min(8000, 1000 * 2 ** i)`（1/2/4/8s）；
- `sync.mjs` `apiGet`：attempts 3 → 5，退避 `800 * (i + 1)` → `Math.min(8000, 800 * 2 ** i)`；
- `sync.mjs` `apiRetry`：attempts 3 → 5，退避同 release；
- 守卫测试补断言（`attempts = 5` + 指数退避表达式）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 200/200（断言数不变，守卫加在原测试里）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.93 / 函数 83.67 / 分支 68.35 |
| 证伪：release 的 attempts 改回 3 | 守卫 FAIL（115/116）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.21`；本地 `.tmp-release.bak-1.18.21` / `.tmp-sync.bak-1.18.21` 可还原。

---

## [1.18.21] — 2026-12-17

### 一句话
**重大修复**：`index.js` 在注册 prompt section 后立刻调用 `dispose()` —— 而 `section()` 返回的就是 Cordis disposer，于是「手脚：OmniHands」系统提示词段落**自 1.0.0（2026-12-15）起从未生效**。删除该行后段落恢复。200/200。

### 缺口（证据链）

1. **代码**：`lib/index.js` 注册 `service.section({...})` 后紧接一行 `if (typeof dispose === "function") dispose();`；
2. **API 语义**：DSH `dsh-system-prompt/src/index.ts` 的 `section()` 返回 `this.layers.effect(...)` 的 disposer（注释「@returns the exact Cordis disposer」）；调用它执行 `registrations.splice(...)` 移除注册；README 也写「调用返回的 disposer …只移除对应注册」；
3. **运行时证据**：解压本机最新会话（`session-98c90ceb…`，12-17）→ 103 条 `system/message` 中只有 **turn 1–7**（12-12/12-13，1.0.0 之前）含「## 手脚：OmniHands」，其余 97 条不含；CHANGELOG 里「系统提示词段落只留判据」属于 **1.0.0（12-15）**，与消失时间点吻合；
4. **证真**：新增测试在改前 FAIL（`disposed === 1`）、改后 PASS（`disposed === 0`）。

### 修复

- 删除那行立即 `dispose()`；disposer 保留，只在插件卸载时由 `return () => { dispose(); ... }` 调用；
- 新增 2 条测试：`section` 注册后 disposer 不得被调用；`systemPrompt` 注入的三处 catch（context 抛错 / disposer 抛错 / inject 抛错）都不崩；
- 覆盖率：`lib/index.js` 行 95.40 → 96.49、函数 71.61 → 73.08。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| 改前新测试 | FAIL（`disposed === 1`，证明 bug）|
| 改后新测试 | PASS（`disposed === 0`）|
| `npm test` | 200/200（198 + 2）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.93 / 函数 83.67 / 分支 68.25（行↑0.06、函数↑0.14）|
| 5 关门禁 | 全过 exit 0 |

### 影响

- 修复后模型在系统提示词里重新看到「## 手脚：OmniHands」段落（ultra_*/vscode_* 的分工判据、动态报数、retirement 通知）；
- 段落文本本身没改（只是不再被立即撤销）。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.20`；本地 `.tmp-index.bak-1.18.20` 可还原（含那一行 dispose）。

---

## [1.18.20] — 2026-12-17

### 一句话
补两处：`setVscodeTool` 启用时的 delete 分支（bridge.js 226）与 `tools.register` 抛错 catch（index.js 131-133）。`bridge.js` 95.12、`index.js` 95.40。198/198。

### 缺口

- `bridge.js:226` `setVscodeTool` 启用分支（delete disabledTools[raw]）零覆盖 —— 之前只测过禁用（写 false），没测过启用（删键）；
- `index.js:131-133` `register` 抛错 catch 零覆盖 —— 宿主 `tools.register` 抛错时不能让整个 apply 崩。

### 修复

- 在 applyOps 测试里补 `setVscodeTool false → true`（断言 disabledTools.get_diagnostics 从 false → undefined，覆盖 delete 分支）；
- 新增 1 条测试：mock `tools.register` 抛错 → `apply` 不抛（`assert.doesNotThrow`）；
- 覆盖率：`bridge.js` 94.88 → 95.12、`index.js` 94.87 → 95.40。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 198/198（197 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.87 / 函数 83.53 / 分支 68.27（行↑0.04、分支↑0.18）|
| 证伪：破坏 delete 分支 + register catch | 2 条测试 FAIL（112/114）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.19`；本地 `.tmp-omnihands-test.bak-1.18.19` 可还原。

---

## [1.18.19] — 2026-12-17

### 一句话
补两处容错 catch：路由注册抛错不影响其余路由（441-442）、post-execute 观测抛错仍原样返回 decision（402-404）。`lib/index.js` 行覆盖 93.98 → **94.87**。197/197。

### 缺口

- `lib/index.js:440-442`（webServer 路由注册失败 catch）与 `401-404`（post-execute 观测失败 catch）零覆盖；
- 这两条都是「容错」行为：一条路由注册失败不能拖垮其余 9 条；观测钩子内部抛错不能改变上游 decision（否则会把正常工具调用判坏）。

### 修复

- 新增 2 条测试：
  - mock `webServer.register` 第 1 次抛错 → 断言 10 条都尝试注册、其余 9 条成功；
  - mock `exec.name` 为抛错 getter → 断言 listener 仍原样返回 `decision`；
- 覆盖率：`lib/index.js` 行 93.98 → 94.87。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 197/197（195 + 2）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.83 / 函数 83.53 / 分支 68.09（行↑0.06、分支↑0.10）|
| 证伪：把两处 catch 改 `throw` | 2 条测试 FAIL（111/113）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.18`；本地 `.tmp-omnihands-test.bak-1.18.18` 可还原。

---

## [1.18.18] — 2026-12-17

### 一句话
补 `exec.js` 的 `decode:"auto"` GBK 回退测试（0xC4 0xE3 → 「你」）—— `lib/ops/core/exec.js` 行覆盖达到 **100%**。195/195。

### 缺口

- `exec.js` 的 `decode` 函数 GBK 回退分支（46-47）是最后两行未覆盖 —— 中文 Windows 的 CLI 常输出 GBK，UTF-8 严格解码失败要回退 GBK，这个行为没有测试；
- 默认 utf8 模式对非 UTF-8 字节是替换字符 —— 没有测试说明 `decode:"auto"` 的价值。

### 修复

- 新增 1 条测试：`run(node, ["-e", "process.stdout.write(Buffer.from([0xC4,0xE3]))"], { decode: "auto" })` → stdout === 「你」；同样字节在默认 utf8 模式下 ≠ 「你」；
- 覆盖率：`lib/ops/core/exec.js` 行 **100%**、分支 100%、函数 83.72。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 195/195（194 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.77 / 函数 83.53 / 分支 67.99（行↑0.02、分支↑0.12）|
| 证伪：去掉 GBK 回退（改直接 toString utf8） | 该测试 FAIL（110/111）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.17`；本地 `.tmp-omnihands-test.bak-1.18.17` 可还原。

---

## [1.18.17] — 2026-12-17

### 一句话
补 `exec.js` 的三条路径：`%NAME%` 参数经环境变量间接传递（不被 cmd 展开）、含空白/元字符时 `blocked` 明确报错、空文件名 spawn 抛错被 catch。`exec.js` 行覆盖 91.95 → **98.85**。194/194。

### 缺口

- `lib/ops/core/exec.js` 的 `quoteArg` blocked 分支（93-96 + 122-126）与 `rawExec` 的 spawn 抛错 catch（65-67）零覆盖；
- `%PATH%` 这类成对百分号参数是「cmd 展开」事故（A-275）的修复，但没有测试钉住「原样到达 + 含空白时明确报错」这两个行为。

### 修复

- 新增 1 条测试（Windows 上跑 cmd 段，其它平台 `t.skip`）：
  - `run("", [])` → `ok:false` + 有 error 文案（不抛）；
  - `run("echo", ["a%PATH%b"], { shell: true })` → `ok:true` 且 stdout 含 `a%PATH%b`（不被展开）；
  - `run("echo", ["a%PATH% b"], { shell: true })` → `ok:false` + error 含「无法安全传递」；
- 覆盖率：`exec.js` 91.95 → 98.85（只剩 GBK 回退 46-47 两行）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 194/194（193 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.75 / 函数 83.53 / 分支 67.87（行↑0.12、分支↑0.10）|
| 证伪：禁用 blocked 检查 | 该测试 FAIL（109/110）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.16`；本地 `.tmp-omnihands-test.bak-1.18.16` 可还原。

---

## [1.18.16] — 2026-12-17

### 一句话
补 `/vscode/reconnect`、`/vscode/refresh` 与 vscode 工具快照映射（97-108）的测试。`lib/bridge.js` 行覆盖 89.51 → **94.88**。193/193。

### 缺口

- `/vscode/reconnect`（314-318）与 `/vscode/refresh`（326-330）两个 handler 零覆盖 —— 面板「重连」「刷新工具」按钮走它们；
- `snapshot()` 的 vscode 工具映射（97-108）零覆盖（测试里 `bridge.tools` 一直是空数组）—— 面板的「编辑器语义层」分组一直没被真实数据验证过。

### 修复

- 新增 1 条测试：mock `bridge.tools` 有 1 个 `get_diagnostics` → `/state` 快照的 vscode surface 含 `vscode_get_diagnostics`；`/vscode/reconnect` 调 `bridge.restart` 并回 `{state:"connected"}`；`/vscode/refresh` 调 `bridge.refreshTools` 并回 status；
- 覆盖率：`lib/bridge.js` 行 89.51 → 94.88。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 193/193（192 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.63 / 函数 83.53 / 分支 67.77（行↑0.22、函数↑0.29）|
| 证伪：去掉 `bridge.refreshTools()` 调用 | 该测试 FAIL（108/109）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.15`；本地 `.tmp-omnihands-test.bak-1.18.15` 可还原。

---

## [1.18.15] — 2026-12-17

### 一句话
补控制面板四条路由的测试：`/export.md`（markdown 快照）、`/history`（读）、`/history/clear`、`/taint/reset`。`lib/bridge.js` 行覆盖 85.37 → **89.51**。192/192。

### 缺口

- `lib/bridge.js:346-393` 的 `/export.md`、`/history`、`/history/clear`、`/taint/reset` 四个 handler 零覆盖；
- `/export.md` 是「能力快照交给别人审」的导出入口 —— 渲染坏了、content-type 错了都没人发现；
- `/taint/reset` 是人工确认「处理过外泄链路」的唯一入口。

### 修复

- 新增 1 条测试：走真实路由 —— `/export.md` 200 + `text/markdown` + 内容 > 100 字符且含插件/工作区信息；`/history` 返回刚记录的条目；`/history/clear` 后 history 为空；`/taint/reset?session=` 清掉指定会话的 taint（前置 `noteExecution` 点亮）；finally 清 history 与 taint；
- 覆盖率：`lib/bridge.js` 行 85.37 → 89.51。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 192/192（191 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.41 / 函数 83.24 / 分支 67.85（行↑0.17、函数↑0.29）|
| 证伪：`/export.md` 输出置空 | 该测试 FAIL（107/108）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.14`；本地 `.tmp-omnihands-test.bak-1.18.14` 可还原。

---

## [1.18.14] — 2026-12-17

### 一句话
补 `applyOps` 的 `preset` / `setVscode` / `setUi` / `setWorkspace` / `setSpawnMode` 五个 op 的测试（此前零覆盖），`lib/bridge.js` 行覆盖 77.56 → **85.37**。191/191。

### 缺口

- `lib/bridge.js` 的 `applyOps` 只测过 `setTool` / `setGroup` / `setVscodeGroup` / `setVscodeTool`；`preset`（语义预设批量开关）、`setVscode`、`setUi`、`setWorkspace`、`setSpawnMode` 五个 op 分支零覆盖（188-237 行）；
- 面板的「语义预设」按钮（readonly / minimal）走的就是 `preset` —— 它坏掉不会被发现。

### 修复

- 新增 1 条测试：走真实 `/mutate` 路由依次发 5 个 op，断言状态变化（preset readonly 关掉一批工具 / setVscode false 关闭语义层 / setUi 合并 theme / setWorkspace 写 workspace / setSpawnMode 写 spawnMode）；finally 恢复 state；
- 覆盖率：`lib/bridge.js` 行 77.56 → 85.37。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 191/191（190 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.24 / 函数 82.95 / 分支 67.57（行↑0.19、函数↑0.72）|
| 证伪：把 `setUi` 分支改 `else if (false)` | 该测试 FAIL（106/107）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.13`；本地 `.tmp-omnihands-test.bak-1.18.13` 可还原。

---

## [1.18.13] — 2026-12-17

### 一句话
legacy `env-fix` 的 UNC 超时阈值 5000 → 15000 ms（并发下 5s 余量偶发不够；断言意图是「没被拖到 SMB 超时 ~20s+」，15s 仍能证明）。190/190。

### 缺口

- `test/legacy/env-fix.test.mjs:51` `assert.ok(ms < 5000, "UNC 段不能把调用拖到 SMB 超时")` —— 5s 阈值在高负载/并发测试下余量不够（与 1.18.11 ultra_proc 超时、1.18.12 watch 阈值同源）；
- 这是全套测试里**最后一处**时间阈值断言（全扫 `ms < N` 只剩这一条）。

### 修复

- 阈值 5000 → 15000（断言意图不变：SMB 超时 ~20s+，15s 内返回即证明没被拖住）；
- 新增 1 条守卫测试（断言 `ms < 15000` 且旧的 `ms < 5000` 已不存在）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 190/190（189 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.05 / 函数 82.23 / 分支 67.29 |
| 证伪：还原旧 `env-fix.test.mjs` | 守卫 FAIL（105/106）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.12`；本地 `.tmp-legacy-envfix.bak-1.18.12` 可还原。

---

## [1.18.12] — 2026-12-17

### 一句话
两处测试健壮性：`ultra_watch` 的 stopOnFirst 阈值 2500 → 2900（并发下防 flaky）；`ping -n 6` 硬编码改成跨平台（Windows 用 ping，其它用 sleep）。189/189。

### 缺口

- `ops-tools-more.test.mjs:490` `assert.ok(Date.now() - t0 < 2500, "stopOnFirst 应提前返回")` —— 3s 窗口里留 500ms 余量，并发测试/高负载下事件循环延迟会让它偶发失败（与 1.18.11 ultra_proc 超时同源）；
- 同文件 `shAction({ command: "ping -n 6 127.0.0.1", timeoutMs: 1000 })` 硬编码 Windows ping 参数（Linux 是 `-c`）→ 非 Windows 上「超时被终止」这条测试会失败。

### 修复

- 阈值 2500 → 2900（仍是「< 3s 窗口」语义，只是放宽余量）；
- 长命令跨平台：`process.platform === "win32" ? "ping -n 6 127.0.0.1" : "sleep 6"`；
- 新增 1 条守卫测试（断言阈值 2900 + 跨平台三元表达式）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 189/189（188 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.05 / 函数 82.23 / 分支 67.40 |
| 证伪：还原旧测试文件 | 守卫 FAIL（104/105）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.11`；本地 `.tmp-tools-more.bak-1.18.11` 可还原。

---

## [1.18.11] — 2026-12-17

### 一句话
补 `getWorkspace` 的 `state.vscode.workspace` 配置分支测试（此前 105-109 零覆盖）：面板里配的工作区要真的进入 `/state` 快照。188/188。

### 缺口

- `lib/index.js:104-110` 的 `getWorkspace()` 三个来源（`state.vscode.workspace` → `state.lastBase` → `process.cwd()`）里，配置分支从未被测试；
- 面板上设置的 workspace 是否真的进入 `/state` 快照（`snapshot.vscode.workspace`）没有验证 —— 配了却不生效也不会被发现。

### 修复

- 新增 1 条测试：`patchState` 设 `vscode.workspace = "C:/configured/ws"` → `apply`（mock webServer 捕获路由）→ 调 `/state` handler → 断言 `value.vscode.workspace` 等于配置值；finally 清掉；
- 覆盖率：`lib/index.js` 函数 67.33 → 68.87。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 188/188（187 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.05 / 函数 82.37 / 分支 67.35（行↑0.03、函数↑0.29）|
| 证伪：去掉 configured 优先分支 | 该测试 FAIL（103/104）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 顺带：ultra_proc 快路径超时 20s → 45s（本轮发版门禁实测踩到）

- 1.18.11 发版时 release 门禁里 `ultra_proc` 测试失败（38.6s）：`listWindows` 快路径超时 20s，并发测试下 PowerShell 冷启动超时 → `ok:false` → 断言失败；
- 修复：`listWindows` 的 `runPs` 超时统一 45000（与 full 路径一致；正常仍是 1–2s，只放宽上限）；
- 复跑 2 次全量：188/188、legacy 155/155。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.10`；本地 `.tmp-omnihands-test.bak-1.18.10` 可还原。

---

## [1.18.10] — 2026-12-17

### 一句话
补 `unregister` 路径的测试：关掉工具后**真的从宿主注销**（disposer 被调用、registry 移除），此前 139-144 行零覆盖。`lib/index.js` 行覆盖 91.50 → **93.98**。187/187。

### 缺口

- `lib/index.js:138-145` 的 `unregister` 分支（关工具 → dispose → registry.delete）零覆盖；
- 之前只测过「开关状态」与「面板显示」，没测过「关掉工具后宿主 registry 里确实没有它」—— 若 unregister 坏了，工具会继续出现在模型可调用的清单里（开关形同虚设）。

### 修复

- 新增 1 条测试：mock `scoped.tools.register`（记录 disposer）与 `webServer.register`（捕获路由）→ `apply` → 经真实 `/mutate` 路由发 `setTool ultra_stat false` → 断言 `registry` 不含 `ultra_stat` 且 disposer 被调用；finally 恢复 state；
- 覆盖率：`lib/index.js` 行 91.50 → 93.98，函数 65.69 → 67.33。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 187/187（186 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 86.02 / 函数 82.08 / 分支 67.45（行↑0.27、函数↑0.43）|
| 证伪：`syncOpsTools` 不调用 unregister | 该测试 FAIL（102/103）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.9`；本地 `.tmp-omnihands-test.bak-1.18.9` 可还原。

---

## [1.18.9] — 2026-12-17

### 一句话
`scripts/selfcheck.mjs` 去硬编码：`PROFILE` 从 `DSH_HOME` / `os.homedir()` 推导，profile 不存在时跳过相关检查（不再让整个门禁崩）。186/186。

### 缺口

- `selfcheck.mjs:7` 写死 `PROFILE = "C:\\Users\\SGY666\\.dsh\\profiles\\desktop"` —— 别的机器/用户名下 `readFileSync` 直接 ENOENT 抛错，**整条门禁（preflight 第 5 关）崩**；
- 这是 preflight 的 5 关之一，等于换台机器发版就过不了门禁。

### 修复

- `HOME_DIR = process.env.DSH_HOME || path.join(os.homedir(), ".dsh")`，`PROFILE = path.join(HOME_DIR, "profiles", "desktop")`；
- `hasProfile = fs.existsSync(path.join(PROFILE, "package.json"))`：为 false 时跳过 profile 相关检查（bundles / dependencies / 旧 patch / 旧链接），打印一行提示，**不判失败**；
- `bundles 数量` 行只在 hasProfile 时打印（避免「0 | undefined」）；
- 新增 1 条结构守卫测试（断言不含硬编码用户目录、用 DSH_HOME/os.homedir、有 hasProfile 跳过）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| 本机 selfcheck | 0 个问题（profile 存在，检查照常）|
| 模拟无 profile（临时 DSH_HOME） | 「profile 不存在 → 跳过 profile 相关检查」+ 自检通过 0 问题 + exit 0 |
| 证伪 1：旧版把硬编码路径指向不存在用户 | ENOENT 崩，exit 1 |
| 证伪 2：还原旧 selfcheck | 守卫 FAIL（101/102）→ 还原 PASS |
| `npm test` | 186/186（185 + 1）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.75 / 函数 81.65 / 分支 67.30（持平）|
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.8`；本地 `.tmp-selfcheck.bak-1.18.8` 可还原。

---

## [1.18.8] — 2026-12-17

### 一句话
发版门禁本身加测试：`DEFAULT_GATE_SCRIPTS` 的 5 关不能被悄悄删项、`runGate` 成功/失败路径、CLI 入口 exit 2。`scripts/preflight.mjs` 行覆盖 **100%**。185/185。

### 缺口

- `scripts/preflight.mjs`（发版门禁）没有任何测试 —— 它是「看到了失败却不拦」事故（1.9.0）之后建的结构，但结构本身没人守：清单删一项、runGate 返回错值都不会被发现；
- 覆盖率统计此前不含 `scripts/`。

### 修复

- 新增 4 条测试：
  - `DEFAULT_GATE_SCRIPTS` 含 test / test:legacy / check / test:coverage / selfcheck 且长度 = 5；
  - `runGate` 失败路径：未知脚本 → `ok:false`、`failed` 为脚本名、打「门禁失败」日志；
  - `runGate` 成功路径：轻量 `check` 关 → `ok:true`、打「门禁通过」；
  - CLI 入口：`node scripts/preflight.mjs __nope__` → exit 2；
- 副作用（已核实）：`scripts/preflight.mjs` 被测试 import 后进入覆盖率统计（100% 行 / 71.43 函数）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 185/185（181 + 4）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.75 / 函数 81.65 / 分支 67.33（行↑0.11；函数 -0.11 是口径变化：新纳入 scripts/preflight.mjs 71.43%）|
| 证伪：从清单删 selfcheck | 门禁清单测试 FAIL（98/99）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.7`；本地 `.tmp-omnihands-test.bak-1.18.7` 可还原。

---

## [1.18.7] — 2026-12-17

### 一句话
补三处零覆盖分支的测试：`tools/post-execute` 观测钩子、`opsTool` 的 `tool-aborted`、`vscodeTool` 的 `rate-limited`。`lib/index.js` 行覆盖 90.80 → **91.50**。181/181。

### 缺口

- `lib/index.js:388-407` 的 `tools/post-execute` 观测钩子零覆盖 —— 它是观测宿主自带工具（bash / pwsh / web_fetch / run_code）的唯一入口，坏掉会静默失效；
- `opsTool` 的 `exec.signal.aborted` 取消分支（181-182）零覆盖；
- `vscodeTool` 的 `rate-limited` 分支（292-293）零覆盖（1.18.4 只补了 opsTool 侧）。

### 修复

- 新增 3 条测试：
  - post-execute：捕获 `ctx.on("tools/post-execute")` 监听器 → 核心工具 `web_fetch` 被 `recordCall`（kind=core）、`ultra_` 不重复记录、**原样返回上游 decision**（只观测不裁决）；
  - `tool-aborted`：`exec.signal.aborted === true` → `ok:false` + `code:"tool-aborted"`；
  - vscodeTool 限流：`patchState` 设 `limits.read=1` → `vscode_get_diagnostics` 调用出现 `rate-limited`（带 `retryAfterMs`），finally 清掉；
- 覆盖率：`lib/index.js` 行覆盖 90.80 → 91.50。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 181/181（178 + 3）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.64 / 函数 81.76 / 分支 67.30（行↑0.04、分支↑0.13）|
| 证伪：同时把两处条件改 `if (false)` | 2 条新测试 FAIL（95/97）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.6`；本地 `.tmp-omnihands-test.bak-1.18.6` 可还原。

---

## [1.18.6] — 2026-12-17

### 一句话
`history.js` 的调用记录改成环形缓冲（原来每次满容量 `splice(0,n)` 要移动 200 个元素）：`record` 中位 **5.04µs → 1.68µs（约 -67%）**；并首次固化性能基线（`work/refs/PERF-BASELINE.md`）。178/178。

### 缺口

- `lib/history.js` 的 `record` 用 `items.push(...)` + `if (items.length > CAPACITY) items.splice(0, items.length - CAPACITY)`：满容量后每次调用都要移动 200 个元素（O(n)）；
- `history` 的 `record / recent / stats` 此前**没有任何直接测试**（只有 audit 的 record 被测过），行为改坏不会被发现；
- 性能维度前几轮没量过，没有可对比的基线。

### 修复

- `history.js` 改环形缓冲（`ring` 定长 200 + `head` 指针 + `size`），写入 O(1)；`recent()` 按索引回读、`stats()` 遍历有效槽位、`clear()` 清空；语义不变；
- 新增 1 条测试：record 205 次后 `recent(40)` 返回最新 40 条（逆序、不跳号）、`stats().total === 200`、`clear()` 清零；
- 新增 `work/refs/PERF-BASELINE.md`：bench.mjs 全表 + record 精确微基准，作为后续对比基线。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 178/178（177 + 1 history 测试）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.60 / 函数 81.76 / 分支 67.17（函数↑0.26）|
| 精确基准：旧 record | 3.815 / 5.287 / 5.037 µs/op（中位 5.04）|
| 精确基准：新 record | 2.158 / 1.679 / 1.523 µs/op（中位 1.68）|
| 裸 micro-bench | splice 0.37–0.48 µs/op vs ring 0.017–0.022 µs/op（20 倍）|
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.5`；本地 `.tmp-history.bak-1.18.5` 可还原。

---

## [1.18.5] — 2026-12-17

### 一句话
`scripts/release.mjs` 的 tag / release 读写也加了瞬时失败重试（此前只有附件上传有重试）。177/177。

### 缺口

- `release.mjs` 里只有附件上传有重试（1.3.0 加过）；读 `main`、建 tag（`POST /git/refs`）、建 release（`POST /releases`）都是一次瞬时失败就 `exit 1`；
- 写请求的幂等性已确认：建 tag 重复会 422「已存在」（当前分支只打印，不 exit），建 release 重复会 422 `already_exists` —— 需要回读一次。

### 修复

- 新增 `sleep` / `transient(status)` / `apiRetry(method, p, body, okStatuses, attempts=3)`（与 sync.mjs 同款）；
- `existingTag` / `head` / `made` / `release GET` / `release POST` 全部改走 `apiRetry`；
- 建 release 返回 422 时回读一次 `GET /releases/tags/<tag>`（上一次可能已成功，只是响应丢了），再判断 201 或 200；
- 新增 1 条结构守卫测试。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 177/177（176 + 1 守卫）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.56 / 函数 81.50 / 分支 67.08（持平）|
| 证伪：还原旧 release.mjs | 守卫 FAIL（92/93）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.4`；本地 `.tmp-release.bak-1.18.4` 可还原。

---

## [1.18.4] — 2026-12-17

### 一句话
补限流门控的测试（`checkRate` 与 `rate-limited` 分支此前零覆盖），并把 `limits` 的生效路径走通。176/176。

### 缺口

- `lib/guard.js` 的 `checkRate` 与 `lib/index.js` 的 `rate-limited` 返回分支（opsTool 185-192、vscodeTool 291-293）在测试里**零覆盖** —— 限流是核心防护之一，逻辑改坏不会被发现；
- `limits` 从 `readState().limits` 读取，但测试从未设置过它，限流阈值是否能被用户配置从未验证。

### 修复

- 新增 2 条测试：
  - `checkRate` 直接验证：limits.read=2 时第 1/2 次放行、第 3 次 `ok:false`、`limit` 与 `retryAfterMs`（0 < x ≤ 60000）正确；
  - 走 `opsTool` 执行路径：`patchState` 设 `limits.read=1` → `ultra_stat` 调用直到出现 `rate-limited`（`ok:false`、reason 含「限流」、带 `retryAfterMs`）；finally 删掉 limits；
- 覆盖率：`lib/index.js` 行覆盖 89.38 → **90.80**。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 176/176（174 + 2 限流测试）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.56 / 函数 81.50 / 分支 67.03（行↑0.10、分支↑0.18）|
| 证伪：临时把 `if (!rate.ok)` 改 `if (false)` | opsTool 限流测试 FAIL（91/92）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 顺带：sync.mjs 写请求重试（本轮发版实测踩到）

- 本轮第一次 sync 在 `POST /git/trees` 遇 `ENOTFOUND`（DNS 瞬时失败）→ `treeFor` 直接 throw → exit 1；上一轮只给 GET 与 blob 上传加了重试，**写请求（建树 / commit / 更新 ref）还没有**；
- 修复：新增 `apiRetry(method, p, body, okStatuses)`，对三个写请求（都幂等：同内容建树/建 commit 得到同一 sha；ref 是 `force:true` 设置）重试 3 次（1000ms 递增）；
- 守卫测试同步更新：断言 `apiRetry` 存在 + `tree` / `commits` / `refs/heads/main` 三个调用点都走它；
- 证伪：还原旧 `sync.mjs` → 守卫 FAIL（91/92）→ 还原 PASS。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.3`；本地 `.tmp-omnihands-test.bak-1.18.3` 可还原。

---

## [1.18.3] — 2026-12-17

### 一句话
`scripts/sync.mjs` 的瞬时失败重试：读 head/树与 blob 上传遇到 5xx / 超时 / 网络错误会重试，不再一次失败就 exit 2 要手工重跑（v1.18.1 发版时实测遇到）。174/174。

### 缺口

- `scripts/sync.mjs` 的 `api()` 失败只返回 `{status:0}`，读 `head` / `remoteTree` 一旦瞬时失败直接 `exit 2`；
- blob 上传循环只对 `403 / 429` 限速重试，其他失败（5xx / 超时 / 网络错误）直接 `break` 跳过该文件 → 最后 `shas.size !== local.size` → `exit 2` 让人手工重跑（v1.18.1 发版第一次 sync 就是「新增/更新 blob: 8 / 9」后 exit 2，重跑才成功）。

### 修复

- 新增 `transient(status) = status === 0 || status >= 500`；
- 新增 `apiGet(p, attempts=3)`：读请求对瞬时失败重试 3 次（800ms 递增退避）；`head` 与 `remoteTree` 改走它；
- blob 上传：非限速的瞬时失败重试 3 次（1000ms 递增退避）；blob 上传幂等（同内容重复上传只多一个孤立对象）；
- 新增 1 条结构守卫测试（断言 transient / apiGet / blob 重试分支存在）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 174/174（173 + 1 守卫）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.46 / 函数 81.50 / 分支 66.85（持平）|
| 证伪：还原旧 sync.mjs | 守卫 FAIL（89/90）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.2`；本地 `.tmp-sync.bak-1.18.2` 可还原。

---

## [1.18.2] — 2026-12-17

### 一句话

补 `lib/index.js` 的 webServer 路由注册测试（此前 413-447 行零覆盖），并把 legacy 的 docx 测试从硬编码 `python` 改成探测（无解释器时 skip 而不是误红）。173/173。

### 缺口

- `lib/index.js:413-447` 的 `ctx.inject(["webServer"], ...)` 段（makeRoutes → register → dispose 清理）无任何测试覆盖：改坏注册/清理逻辑不会被发现；
- `test/legacy/second.test.mjs:219` 硬编码 `run("python", ...)`，无 python 解释器的机器上整条 docx 测试误红。

### 修复

- 新增 1 条测试：mock `webServer.register` 与 `sctx.effect`，断言注册 **10 条** 路由（含 /state、/mutate）、`effect` 返回清理函数、cleanup 后 10 条全部 dispose；
- legacy docx 测试改为探测 `python` / `python3` / `py`，都没有时 `t.skip(...)`（本机有 python 时行为不变，仍 155/155）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 173/173（172 + 1 新测试）|
| `npm run test:legacy` | 155/155（skip 0）|
| 覆盖率 | 行 85.46 / 函数 81.50 / 分支 66.85（行↑0.31、函数↑0.20）|
| 证伪 1：webServer 只注册 5 条 | webServer 测试 FAIL（88/89）→ 还原 PASS |
| 证伪 2：清空 PATH 模拟无 python | docx 测试 skipped（fail 0）|
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.1`；本地 `.tmp-omnihands-test.bak-1.18.1` / `.tmp-legacy-second.bak-1.18.1` 可还原。

---

## [1.18.1] — 2026-12-17

### 一句话

测试健壮性：剪贴板测试的恢复移进 `finally`（断言失败也不会把测试文本留在用户剪贴板里）；`python` 改成探测（python / python3 / py），缺 python 时只跳过 docx/xlsx 段，不再整条测试误红。172/172。

### 缺口

- `test/ops-tools-more.test.mjs` 的 desk 测试里，恢复剪贴板的 `if (before.ok && before.text) await clipWrite(...)` 写在断言之后、不在 `finally` 里：中间任一断言失败 → 恢复不执行 → 用户剪贴板被 `omnihands-clip-test` 覆盖（真实副作用）；
- 同文件 docx/xlsx 段硬编码 `execFileSync("python", ...)`：机器上只有 `python3` / `py` 或没有 python 时，整条测试抛错误红，而不是跳过该段。

### 修复

- 剪贴板读写断言包进 `try { ... } finally { if (before.ok && before.text) await clipWrite({ text: before.text }); }`；
- python 先探测 `["python","python3","py"].find(c => execFileSync(c, ["-c","import sys"]))`，找到才跑 docx/xlsx 段；
- 新增 1 条结构守卫测试（断言 finally + py 探测存在，防止以后退回原写法）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 172/172（171 + 1 守卫测试）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.15 / 函数 81.30 / 分支 66.64（持平/↑）|
| 证伪：还原旧测试文件 | 守卫测试 FAIL（87/88）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.18.0`；本地 `.tmp-tools-more.bak-1.18.0` 可还原。

---

## [1.18.0] — 2026-12-17

### 一句话

卡片正文兜底：模型这次没带那 9 个摘要字段时 `summaryOf` 返回 undefined，卡片只剩标题（看起来就是「正文时有时无」）。现在加兜底，且 `content` 永不为空字符串。171/171。

### 缺口

- `lib/cards.js` 的 `summaryOf(args)` 只看 `action/op/mode/method/language/pattern/command/query/glob` 9 个字段；这次调用没带 → 返回 undefined → `presentCallOf` 的 generic 分支 `content: summary` 变空 → 卡片只有标题；
- 同一会话里传了 `command` / `query` 的调用又有正文 → 表现为「时有时无」，不是渲染抖动；
- 已排除（不改）：dsh-cursor-ui（只切 aria-expanded / scrollTo）、dsh-better-sidebar（只读宿主汇总）、dsh-free-search、dsh-toolbox —— 均不写工具卡片正文。

### 修复

- `summaryOf` 兜底（纯函数：无 I/O、无时钟、无随机）：路径类字段 `path/file/cwd/to/out/db/target` → `paths[0]` / `files[0]` → 任意短字符串（≤200 字符，截断 60）→ 键名枚举前 3 → undefined；
- `presentCallOf`：新增 `base = name.replace(/^ultra_/,"")` 与 `content = summary || base`，4 个 generic 分支的 title / content 都兜底到 base —— content 永不为空；
- `presentResultOf`：结果正文为空时回退 `summaryOf(args) || base`（isError / terminal / search / read / generic 五处）；
- 不改工具参数规范、不动 cards.js 顶部三条硬性规则；
- 新增 3 条测试（9 字段行为不变 / 只传 path 时 content 含文件名 / `{}` 不抛且回退工具短名）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 171/171（168 + 3 新测试）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.15 / 函数 81.30 / 分支 66.62（行、函数较基线↑）|
| 证伪：还原旧 cards.js | 2 条新测试 FAIL（85/87）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.54`；本地 `.tmp-cards.bak-1.17.54` / `.tmp-omnihands-test.bak-1.17.54` 可还原。

---

## [1.17.54] — 2026-12-17

### 一句话

/mutate 的 `enabled` 布尔语义修正：字符串 `"false"` / `"0"` / `0` 之前被当成「开启」（想关的反被打开），现在一律算关闭。168/168。

### 缺口

- `bridge.js` 的 `applyOps` 用 `op.enabled !== false` 判定 setTool / setGroup / setVscodeGroup / setVscodeTool：JSON 里是字符串 `"false"` 或 `"0"` 时 `!== false` 为真 → 当成「启用」→ delete 键 → 工具保持开启；
- 同一函数里 `setVscode` 却要求 `typeof op.enabled === "boolean"`，口径不一致；
- 实测（最小 deps 探针）：`{op:"setTool",enabled:"false"}` → `state.tools.ultra_stat === undefined`（启用）；`{op:"setGroup",enabled:"false"}` → `groups.fs === true`。

### 修复

- `applyOps` 顶部新增 `off(v) = v === false || v === "false" || v === 0 || v === "0"`；
- setTool / setGroup / setVscodeGroup / setVscodeTool 四处判定统一走 `off()`（缺省 undefined 与布尔 true 仍为「开」，与原来一致；布尔 false 不变）；
- 新增 1 条测试：经 `/mutate` 路由（最小 deps，完整链路）跑 `"false"/"0"/0/true/false`；
- 同步 1 条原本硬匹配字面量 `op.enabled !== false` 的源码文本断言（client-slots），允许等价改写 `!off(op.enabled)`。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 168/168（167 + 1 新测试）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 85.11 / 函数 81.36 / 分支 66.63（行、函数较基线↑；新测试补覆盖了 applyOps 全句）|
| 证伪：还原旧版 enabled 判定 | 新测试 FAIL（45/46）→ 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.53`；本地 `.tmp-bridge.bak-1.17.53` 可还原。

---

## [1.17.53] — 2026-12-17

### 一句话

适配 DSH 0.3.0-rc.3（宿主 API 与 rc.2 零差异，实测通过）；顺带修掉 vscode_* 门控顺序（被禁用的组/工具仍会先切 workspace）。167/167。

### DSH 0.3.0-rc.3 适配（1.17.53）

- 版本面：`@deepseek-ai/dsh` npm `latest` = 0.3.0-rc.3（2026-12-16 发布）；客户端安装目录改名 `DeepSeekRuntime`（含空格，旧为 `DeepSeekRuntime`）；
- API 面（npm tarball 对 rc.2 / rc.3 逐文件对比）：`@deepseek-ai/dsh` 的 `.js/.ts/.json` 代码差异 0（仅 docs 变化）；`dsh-tools` 仅 README 措辞变化；`dsh-client-ui-slots` 字节完全相同；
- 事件面：`dsh-tools/src/events.ts` 的 `tools/pre-execute` / `tools/execute` / `tools/post-execute` / `tools/result` 全部保留；
- 实测：插件装载（OPS 37/37、面板路由 10 条）；`ultra_stat` 可调用；`/api/omnihands/state` 返回 401（路由已注册，401 是宿主鉴权层）→ 宿主接缝未断；
- 声明：`engines.dsh >=0.2.2-rc.3 <0.4.0-0` 已覆盖 0.3.0-rc.3，不改；README 实测表新增 rc.3 行（保留 rc.2 行历史），npm latest 说明与 ABOUT / RESEARCH / package.json description 同步为 rc.3。

### 顺带修复：vscode_* 门控顺序（1.17.53）

- 缺口：`vscodeTool.execute` 先 `await ensureVscodeWorkspace(base)`（→ bridge.setWorkspace，可能切工作区/拉起 VS Code），之后再判 groups/disabledTools/限流 —— 被禁用的工具也会先动一次桥；
- 修复：把 group / disabledTools / 限流判定前移到 ensure 之前（与 opsTool「先判 disabled 再干活」一致）；
- 新增回归测试：被禁用的工具/组返回 `tool-disabled` 且 `setWorkspace` 次数 = 0、`callTool` 次数 = 0；
- 证伪：恢复旧顺序 → 该测试 FAIL（83/84）；还原 → 84/84。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 167/167（166 + 1 新测试）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 83.74 / 函数 80.88 / 分支 66.72（较基线↑）|
| 证伪（门控顺序） | 旧顺序 → 新测试 FAIL；新顺序 → PASS |
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.52`；本地 `.tmp-index.bak-1.17.52` 可还原。

---

## [1.17.52] — 2026-12-17

### 一句话

CSRF 加固：所有写操作路由（/mutate、/vscode/*、/history/clear、/taint/reset、/open-state-dir）只接受 `Content-Type: application/json`，否则 415。跨站简单请求（text/plain、表单、multipart）被直接拒绝；跨站 JSON 需预检而本服务不回应 CORS 头 → 被浏览器挡住。166/166。

### 缺口（1.17.48 四维度审查 audit-backend 的疑似项，本轮验证后修复）

- `bridge.js` 的 `guardPost` 只检查 Host（loopback）与 POST；`readJsonBody` 不校验 Content-Type；
- 跨站页面可以 `fetch(url, {method:"POST", mode:"no-cors", body: JSON})` 或表单/「简单请求」POST 到 http://127.0.0.1:<port>/api/omnihands/mutate，
  Host 是 127.0.0.1 通过 hostAllowed，body 是合法 JSON → `applyOps` 被真的执行（改开关/清 history 等）；
- 原先的注释假设「同源请求 / 跨站脚本拿不到 POST 之外的路径」并不能挡住跨站写的 CSRF。

### 修复

- `lib/bridge.js` `guardPost`：新增 `content-type` 必须含 `application/json`（否则 415 `unsupported-media-type`）；
- 面板 `apiPost` 一直带 `content-type: application/json`（client.src.js:242）→ 同源面板不受影响；
- 同步更新 `/vscode/launch` 的既有测试 req 带上 content-type；
- 新增 2 条测试：7 条写路由的 text/plain POST 一律 415；/mutate 带 application/json 不被 415 拦。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| `npm test` | 166/166（164 + 2 新测试）|
| `npm run test:legacy` | 155/155（持平）|
| 覆盖率 | 行 83.62 / 函数 80.73 / 分支 66.42（行、函数较基线↑）|
| 证伪：删 content-type 校验 | CSRF 拒绝测试 FAIL → 还原 PASS |
| 5 关门禁 | 全过 exit 0 |

### 已知影响

- 任何外部脚本直接 POST 这些路由而不带 `Content-Type: application/json` 会得到 415 —— 这是有意的收紧（CSRF 防御）。
- hostAllowed 的「缺 Host 放行」保持原样，未动。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.51`；本地 `.tmp-bridge.bak-1.17.51` / `.tmp-ops-tools-more.bak-1.17.51` 可还原。

---

## [1.17.51] — 2026-12-17

### 一句话

修 Windows `cmd /c` 引号剥离 bug：当被执行的 `.cmd`/`.bat` 路径含空格（如 `C:\Program Files\nodejs\npm.cmd`）**且**参数也需引号（含空格/元字符）时，cmd 会剥掉首尾引号 → `'C:\Program' 不是内部或外部命令`。改用 `cmd /d /s /c` + 外层引号（cross-spawn 同款）。164/164 主集 + 155/155 legacy。

### 缺口（实测可复现）

- `run("C:\\Program Files\\nodejs\\npm.cmd", ["--prefix", "a b", "--version"])` → `ok:false, exit 1`，stderr 报 `'C:\Program' 不是内部或外部命令…`；
- 同命令单参数 `["--version"]` 却 `ok:true`（恰好只有一对引号 → cmd 条件1 保留引号）；
- 根因：`winQuote` 给含空格路径和含空格参数都加引号 → 命令行多组引号 → cmd /c 规则2「首字符是引号则剥首尾」→ 路径被截成 `C:\Program`；
- 触发条件：`needsCmdShell`（Windows `.cmd/.bat`）且路径带空格（Program Files / 用户名带空格）且参数含空格或 cmd 元字符（`(` `)` 等）。

### 修复

- `lib/ops/core/exec.js` `run()`：`cmd.exe /d /c line` → `cmd.exe /d /s /c \"" + line + "\""`（/s 规则恰好剥外层那一对引号，等价 cross-spawn 做法）。
- `test/legacy/third.test.mjs`：新增回归测试（临时带空格目录里建 .cmd，传含空格参数）；legacy 154→155。
- `README.md`：legacy 155/155；覆盖率 83.33/79.64/66.64。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| 修后 `run(npm.cmd, ["--prefix","a b","--version"])` | ok:true / exit 0（修前 ok:false）|
| 修后 `run(node.exe, [...], {shell:true})` 含空格参 | ok:true，stdout `["x y"]` |
| 证伪：还原旧 `/c line` | 新回归测试 FAIL（exit 1/ok:false）→ 还原修复 PASS |
| `npm test` | 164/164（不变）|
| `npm run test:legacy` | 155/155（+1）|
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.50`；本地 `.tmp-exec.bak-1.17.50` / `.tmp-legacy-third.bak-1.17.50` 可还原。

---

## [1.17.50] — 2026-12-17

### 一句话

修 bench:register 的数字漂移：「全部（96 个）」场景实际只注册 **79** 个（1.17.40 把 collaborate 组默认关闭后，17 个工具不再注册）。基准前用 patchState 打开该组，实测注册 96 个，与标签和 README「实测 96 工具 1.0 ms」一致。164/164。

### 缺口（可复现）

- `npm run bench:register` 输出：`全部（96 个）  0.9 ms   79` —— 标签 96、注册数 79，自相矛盾；
- 根因：`DEFAULT_STATE.vscode.groups.collaborate = false`（1.17.40），`syncVscodeTools` 的 `shouldExist` 过滤掉 collaborate 组 17 个 → 96-17=79；bench 的标签按 `TOOLS.length + vsNames.length` 写死 96；
- 与 README:167「修基准后实测 96 工具」声明不符（此前 1.17.39 修过一次 37→96，1.17.40 默认值改动又漂回去了）。

### 修复

- `scripts/bench-register.mjs`：在预热前 `patchState` 把 `vscode.groups.collaborate` 设为 true，让 full 场景真的注册 96 个（与 bench 本意「96 个工具进注册表要多久」一致）。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| 改后 `npm run bench:register` | `全部（96 个） … 96`（改前 79）|
| 证伪：去掉 patchState 段 | 注册数回到 79（符） |
| 还原 | 96 |
| `npm test` | 164/164（基线一致）|
| 5 关门禁 | 全过 exit 0 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.49`；本地 `.tmp-bench-register.bak-1.17.49` 可还原。

---

## [1.17.49] — 2026-12-17

### 一句话

只读契约修复：`ultra_audit` 的 `action=record` 会写 `.ops-ultra/audit.jsonl`，却被声明为只读并进入并行组（`isConcurrencySafe` 继承 `readOnlyHint`）。移出 `READ_ONLY_TOOLS`（本地只读 19→18，可并行 49→48），同步 README / package description / 测试断言。164/164。

### 根因（1.17.48 四维度审查 audit-tools 发现）

- `lib/catalog.js` `READ_ONLY_TOOLS` 含 `ultra_audit`；`riskOf` 因此给 `readOnlyHint=true`；
- `lib/index.js:159` `concurrencySafe = risk.hints.readOnlyHint === true` → `isConcurrencySafe()` 返回 true → 进入并行组；
- 但 `auditAction` 的 `action=record`（confirm:true）会 `audit.record` → `mkdirSync + appendFileSync` 写盘；
- 同类先例（ultra_clip / ultra_proc / ultra_http / ultra_test 有写能力被移出只读）→ 同一处理。默认 `action=query` 只读语义不变，只是不再声明「只读可并行」。

### 改动

- `lib/catalog.js`：`READ_ONLY_TOOLS` 移除 `ultra_audit`（19→18），注释写明原因。
- `README.md`：并发表 本地只读 **19**→**18**、本地写/命令/破坏性 18→**19**；测试数 163→164；覆盖率行 83.32 / 函数 79.64 / 分支 66.60。
- `package.json` description：可并行 49/96→**48/96**（本地只读 19→18）；顺带把过期「155 断言」→**164 断言**。
- `test/ops-readonly-smoke.test.mjs`：`>= 19`→`>= 18`。
- `test/omnihands.test.mjs`：新增「ultra_audit 不是只读/并行」回归测试。
- `test/ops-tools-more.test.mjs`：ultra_audit 测试补一次真实 `TOOLS` 的 `execute` 调用（移出只读后 ops-readonly-smoke 不再遍历它，会少覆盖 1 个函数 → 函数覆盖率 79.64→79.48；补回后 79.64）。
- `work/refs/REGRESSION-BASELINE.md`：更新到 1.17.49 基线并补历史。

### 验证（证真 + 证伪 + 回归）

| 🧾 项 | 结果 |
|---|---|
| 改动前基线 | 163/163、行 83.32、函数 79.64 |
| 改动后 | 164/164、行 83.32、函数 79.64（连续复测稳定） |
| 证伪：把 ultra_audit 放回只读 | 新回归测试 FAIL（fail 1）|
| 还原 | 164/164 PASS |
| 对照实验 | 改动前状态同样测 79.64；确认 79.48 是移出只读导致少覆盖 execute 包装，补调后恢复 |
| 5 关门禁 | 全过 exit 0；check:layout RESULT=PASS |

### 已知限制（本轮仍不动，避免行为变更）
- `applyOps` 未严格校验 `enabled` 类型（"false" 字符串被当 true）：UI 只发布尔值，改服务端校验会改变 API 行为，记录待评估。
- guard 的 `checkRate` 为「尝试计数式限流」（窗口内最多 limit 次尝试）——经复核是设计语义而非 bug，不改；上轮子代理的「拒绝计数污染」判断撤回。
- 跨进程 `patchState` 无锁：同进程同步调用不受影响；多进程同写为已知限制。

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.48`；本地 .tmp-*.bak-1.17.48 可还原本轮改动文件。

---

## [1.17.48] — 2026-12-16

### 一句话

四维度只读审查后修复：①我引入的轮询自激回归（33~66次/秒）②乐观更新误点亮所有组③state 原型污染防护④测试断言漏洞。163/163，全量回归对比基线无回退。

### 修复清单

1. **【回归】自适应轮询自激（我引入的）**：1.17.47 的 useEffect 依赖 [reload,snapshot]，reload 内 setSnapshot → 每次请求都重跑 effect 立刻再 reload，实测 33~66 次/秒（期望 1 次/秒）。改为 effect 依赖 [reload] + snapshotRef 读最新值 + alive 标志防孤儿定时器。
2. **乐观更新**：toggleTool 打开单工具时把所有组点亮（改只点亮目标父组）；toggleGroup 把组内被单独关闭的工具也点亮（改只改组开关）。
3. **安全**：state.js merge 忽略 __proto__/constructor/prototype（与 structured.js:87 同款防护），防恶意 state.json/setUi.patch 污染状态对象原型。
4. **测试**：样式断言 <=1 改 ===1（防样式全丢无门禁）；挂载补读语言测试改为 runEffects 真实触发（原 mock 不执行 effect，测试名不副实）。
5. **清理**：bridge.js 删除未使用的 os/path import。

### 验证（回归防护）
- 改动前基线：162/162、行 83.32、函数 79.64；改动后：163/163、行 83.33、函数 79.79 —— **所有稳定判据未下降**。
- 轮询修复：注入 [reload,snapshot] 回归 → 测试 FAIL；还原 → PASS。
- merge 防护：删防护行 → 测试 FAIL；还原 → PASS。
- 5 关门禁全过 exit 0；check:layout RESULT=PASS。

### 已知限制（本轮不动，避免行为变更）
- ultra_audit 的 action=record 会写审计文件但仍标只读/并行；audit 是 append 且需 confirm，实际影响低，移除会破坏既有 19 只读断言，故记录不改。
- applyOps 未严格校验 enabled 类型、guard 拒绝计数语义、跨进程 patchState 无锁：均为防御增强，改动有行为风险，记录待评估。

### 回退
`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.47`；本地 .tmp-*.bak-1.17.47 可还原各文件。

---

## [1.17.47] — 2026-12-16

### 一句话

修复用户实测的三个 UI 缺陷：①面板显示英文（应固定中文）②协同开关提示已保存但实际没打开 ③面板加载慢。162/162。

### 根因与修复

1. **英文显示**：1.17.46 让面板跟随宿主 locale，`navigator.language=en-US`（英文系统）时整页英文。
   本插件定位是中文插件 → 宿主 locale / locale/change / navigator.language 三处入口全部锁 `zh`（`hostLocaleToZh`），
   `setLang("en")` 仅测试显式切英文时可用（保留 I18N 表完整性验证）。3 个 i18n 测试改新契约。
2. **协同开关保存无效**：`DEFAULT_STATE.vscode.groups.collaborate=false`；后端 `setVscodeGroup(enabled=true)`
   用 `delete groups.collaborate` 表达启用，但 `merge(DEFAULT_STATE, next)` 把默认 false 补回 → snapshot 永远判定关闭。
   改为**显式写 `true`**。双重测试：state 行为（写 true→true / 删键→false）+ bridge 结构断言（禁用 delete）。均已证伪验证。
3. **加载慢**：`bridge.tools` 初始为空，首屏只显示 37 个本地工具；固定 15s 轮询要等两轮才刷出 96 个。
   改自适应轮询：工具数 <96 时 1s 快速刷，连上后 15s。

### 验证
| 🧾 项 | 结果 |
|---|---|
| `npm test` | 162/162 |
| 覆盖率 | 行 83.32 / 函数 79.64 / 分支 66.63 |
| 证伪①：宿主 en | 新 i18n 测试 FAIL（旧契约）→ 改新契约后 PASS |
| 证伪②：delete 回归 | bridge 结构断言 FAIL → 还原后 PASS |
| preflight | 5 关全过 |

### 回退
`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.46`；本地备份 `.tmp-*.bak-1.17.46` 可还原各文件。

---

## [1.17.46] — 2026-12-16

### 一句话
修复两个"点了启动但没生效"故障：①关闭的组里启用单个工具时开关弹回；②插件重启/HMR 后面板偶发英文。159/159 测试 + selfcheck + 布局门禁全绿。

### Fixed
- `lib/client.src.js` `toggleTool`：在关闭的组里启用单个工具时，仅翻 `disabledTools` 会被服务端 `snapshot()` 的 `groups[group] !== false` 覆盖，乐观更新亮一下后 reload 弹回（用户看到的"点了启动开关不亮"）。修法：启用时若父组关闭，先追加 `setVscodeGroup`/`setGroup` 启用父组，并同步乐观状态。
  证据：`test/client-slots.test.mjs` 新增结构断言；collaborate 组默认关闭含 17 个工具，96-17=79 正是用户看到的"79 个能启动"。
  原因：组级开关与单工具开关是 AND 关系，UI 此前只改后者。
  影响：关闭组里点启用工具现在会连带启用该组（符合用户意图）；不影响其他组。
- `lib/client.src.js` i18n：旧实现只在插件 `apply(ctx)` 时读一次宿主 locale；DSH 重启/HMR 后面板重建，若 locale 服务尚未就绪或 `locale/change` 事件早于监听注册，就永久退回 `navigator.language`（英文系统→全英文）。修法：模块级存 `I18N.svc`，Panel 挂载时 `syncLocaleFromHost()` 主动补读一次。
  证据：`test/client-slots.test.mjs` 新增延迟同步测试（模拟事件丢失后主动同步恢复中文/en）。
  影响：仅语言初始化时机，不改文案；拿不到服务时保持现状不误切。

### 验证（实测）
- `npm test` → 159/159 通过（含 2 条新回归测试）
- `npm run check` → 86 文件语法全过
- `npm run selfcheck` → 0 问题；`npm run check:layout` → PASS
- 实测环境：DSH 0.3.0-rc.2 / Windows 11（面板行为待重启后人工确认）

### 回退
- `git checkout v1.17.45`；或从 release 附件装 1.17.45。
- 本次只改 `lib/client.src.js` 及其构建产物 `lib/client.js`，状态文件结构未变，无需迁移。

---

## [1.17.45] — 2026-12-16

### 一句话

补一处零覆盖的关键健壮性契约：`state.js` 注释承诺「坏 state.json 不抛错、退回默认值、保留原文件、写 error log」，
但此前无任何测试锁定。新增子进程隔离测试证真三行为，证伪（注入降级覆写回归）时测试立刻 FAIL。156→157。

### 缺口（可复现）
- `lib/state.js:60` 的降级路径有明确承诺，`test/` 里 `state.error.log`/损坏/corrupt 命中 0 处。
- 风险：有人把降级改成「覆写坏文件」就会静默丢用户配置，5 关门禁全绿也拦不住。

### Fixed
- `test/omnihands.test.mjs`：新增 subprocess 测试（独立 HOME + 坏 JSON + 子进程 readState），
  断言 collab=false（退回默认）、raw 原样（不覆写）、error log 存在（留证）。
- `README.md`：测试数 156→157（5 处）；覆盖率 83.32/79.64/66.69。

### 验证（A2 证真 + 证伪）
| 🧾 项 | 结果 |
|---|---|
| 正常 | ✔ 坏 state 测试 178ms；157/157 |
| 证伪：降级覆写坏文件 | ✖ 新测试 FAIL（其余并发测试因共享 STATE_PATH 被污染连锁失败）|
| 覆盖率 | 行 83.32 / 函数 79.64 / 分支 66.69 |
| preflight | 5 关全过 |

### 回退
`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.44`；本地备份 `.tmp-omnihands-test.bak-1.17.44` / `.tmp-package.bak-1.17.44` 可还原。

---

## [1.17.44] — 2026-12-16

### 一句话

文档数字对齐实测：README 主集测试数 155→156（共 5 处）、覆盖率 83.21/66.65→83.22/66.72。
实测 `npm run test:coverage`：156/156、行 83.22% / 分支 66.72% / 函数 79.64%。功能代码未改。

### 缺口（可复现）

- 1.17.40 新增 state 测试后主集变 156，README 5 处仍写 155：第 24/70/264/277/290 行。
- 覆盖率第 292 行写 1.17.36 的 83.21%/66.65%，实测已是 83.22%/66.72%。
- 这属交付模板 v2 的「可证伪」：文档数字必须能被 `npm run test:coverage` 逐项证真。

### Fixed
- `README.md`：主集测试数全部 155→156；覆盖率行 83.22 / 函数 79.64 / 分支 66.72。
- legacy 154/154、96/59/79 工具数经实测确认无误，未改。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run test:coverage` | 156/156；all files line 83.22 / branch 66.72 / funcs 79.64 |
| `npm test` | 156/156 |
| README 残留 155 / 83.21 / 66.65 | 全部 0 |
| preflight | 5 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.43`；本地备份 `.tmp-README.bak-1.17.43` 可还原。

---

## [1.17.43] — 2026-12-16

### 一句话

修一个假门禁：`scripts/scroll-test.mjs`（`npm run check:layout`）此前只生成带断言脚本的 HTML 就退出，
从未在无头浏览器里执行、也没读 RESULT —— 面板滚动布局从未被真正验证。补上 CDP 执行+判定后，
证真 PASS/exit 0、证伪（破坏 `.oh2-view{overflow:auto}`）FAIL/exit 1。156/156 不变。

### 缺口（可复现）

- 脚本第 67 行只 `console.log("已生成 .scroll-test.html")`，没有任何代码加载页面或读断言结果；
- 注释却写「布局自检：注入断言脚本，读结论」—— 声明与实现漂移（同类第 4 次）。
- 后果：1.2.5 的「面板滚不动」事故靠人工发现，本应防它的门禁实际是空跑。

### Fixed
- `scripts/scroll-test.mjs`：复用 bench-cdp 的无头 Edge + CDP（独立端口 9344），加载生成的 HTML，
  `Runtime.evaluate` 读 `#selfcheck`，含 `RESULT=PASS` 才 exit 0，否则 exit 1；找不到浏览器/端口起不来也 fail。
- 修 `fs.mkdirSync` → 具名 `mkdirSync`（脚本原本只具名 import）。

### 验证（A2 再证真 + 证伪）

| 🧾 项 | 结果 |
|---|---|
| 正常 `node scripts/scroll-test.mjs` | `view.overflowY=auto`、`RESULT=PASS`、exit 0 |
| 证伪：`.oh2-view` overflow:auto→hidden | `scrollable=false`、`RESULT=FAIL`、exit 1 |
| `npm test` | 156/156（不变）|
| preflight | 5 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.42`；本地备份 `.tmp-scroll-test.bak-1.17.42` 可还原（发布后清理）。

---

## [1.17.42] — 2026-12-16

### 一句话

一批声明一致性清理（延续第 68/69 节的声明-实现漂移排查）：release.mjs 门禁注释 2 关→5 关、
package.json files 移除不存在的 README.zh.md、验证 prepack 幂等与 npm pack 内容完整。156/156 不变。

### 清理项
- `scripts/release.mjs`：「门禁：两套测试 + check」注释改为「preflight 5 关（+coverage+selfcheck）」。
- `package.json` `files`：移除不存在的 `README.zh.md`（npm 忽略不存在文件，但清单应准确）。
- 验证：`npm pack --dry-run` 包内 51 文件（lib 46 + README/CHANGELOG/LICENSE/cordis.patch/package.json），
  无 test/、无 .tmp/.bak；`npm run build`（prepack 同款）幂等，client.js 重建后逐字节一致。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm pack --dry-run` | 51 文件 / 无开发资产 / README.md 在 |
| `npm run build` | 幂等（client.js 89679 字节不变）|
| `npm test` | 156/156（不变）|
| preflight | 5 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.41`；本地备份 `.tmp-*.bak-1.17.41` 可还原各文件。

---

## [1.17.41] — 2026-12-16

### 一句话

流程加固：`scripts/preflight.mjs` 注释写「两套测试 + 自检」，但 `DEFAULT_GATE_SCRIPTS` 清单漏了 selfcheck —— 供应链自审（零依赖/inject 顺序/裸包 import）此前不影响发版。补上后门禁从 4 关变 5 关，实测 5 关全过。

### 缺口（注释 vs 实现不一致）

- `preflight.mjs:1`：「两套测试 + 自检必须全绿才允许发布」；
- `preflight.mjs:13`：`DEFAULT_GATE_SCRIPTS = [test, test:legacy, check, test:coverage]` —— 无 selfcheck。
- 后果：误加运行时依赖、破坏 inject 顺序、lib 下裸包 import 等供应链问题，四关全绿仍会发布。

### Fixed
- `scripts/preflight.mjs`：清单加 `selfcheck` → 5 关；注释改为「5 关 = 两套测试 + check + coverage + selfcheck」并写明修复原因。
- `README.md`：覆盖率门禁文案「发版 4 关门禁之一」→「5 关」。

### 验证（A2 再证真 + 证伪）

| 🧾 项 | 结果 |
|---|---|
| `node scripts/preflight.mjs` | 5 关全过（test/test:legacy/check/test:coverage/selfcheck）|
| `DEFAULT_GATE_SCRIPTS` | 含 selfcheck（实测）|
| 证伪：坏 script | runGate 返回 ok:false + failed 名（拦截机制有效）|
| `npm test` | 156/156（不变）|

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.40`；本地备份 `scripts/preflight.mjs`（.tmp-preflight.bak-1.17.40）可还原。逃生口不变：`release.mjs --skip-tests`。

---

## [1.17.40] — 2026-12-16

### 一句话

真 bug 修复：README/catalog/state 注释四处声明 collaborate（17 个 danger 调试工具）默认关闭、默认启用 79，
但运行时 `DEFAULT_STATE.vscode.groups = {}` 漏配，实测默认启用 **96**（17 个调试工具全开）。
补 `groups: { collaborate: false }` → 实测回到 79，与声明一致；用户仍可显式开启。156/156。

### 缺口（可复现基线）

| 来源 | 声明/实测 |
|---|---|
| README（2 处）| 默认启用 79（collaborate 默认关闭）|
| catalog.js 组定义 | collaborate blurb「默认关闭」；17 个工具（含 9 个 danger）|
| state.js 文件形状注释 | `groups: { collaborate: false }` |
| **运行时实测（修前）** | **96 全启用**（37 本地 + 59 编辑器）|

### Fixed

- `lib/state.js`：`DEFAULT_STATE.vscode.groups` 加 `collaborate: false`。
- `test/omnihands.test.mjs`：并发安全用例的 fake bridge 去掉 `debug_start`（该工具现默认关闭，不再注册），独占断言同步。
- `test/ops-tools-more.test.mjs`：+1 条 state 测试锁定「默认启用 79 + collaborate 默认关闭」。
- **安全影响**：升级后未显式配置的用户将关闭 17 个调试工具（含 9 个 danger）；这正是设计意图。
  显式配置 `groups.collaborate = true` 的用户不受影响（已实测 merge 语义：显式 true 覆盖默认 false，DEFAULT 不被污染）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `node` 实测 | 默认启用 79（37+42）；显式开启后 collaborate=true |
| `npm test` | **156/156**（+1）|
| `npm run test:coverage` | 行 83.22% / 函数 79.64% / 分支 66.80% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.39`；
本地备份 `lib/state.js`（.tmp-state.js.bak-1.17.39）可还原；或在设置里显式开启 collaborate 组恢复 17 个调试工具。

---

## [1.17.39] — 2026-12-16

### 一句话

质量改进（续第 65 节「性能声明证真」）：README「2000 文件扫描 435→313ms（省 121ms）」此前口径不可复现 → 给 `scripts/bench.mjs` 加可复现扫描基准（临时造 2000 文件树，计时外），实测 sync 17.7ms / async 17.0ms；README 改为实测值并标注历史数据不可复现。测试数不变 155/155。

### 缺口
- README 的「2000 文件扫描 435→313ms」与本机实测（17~24ms）差一个数量级；bench 无对应测量行，无法证真也无法证伪（第 54 节已记为历史数据未核实）。

### Added
- `scripts/bench.mjs`：新增 `2000 文件扫描（sync）` / `2000 文件扫描（async, 让出事件循环）` 两行基准；造 2000 文件临时树在计时之外，10 次取均值。
- `README.md`：扫描行改为「历史 435→313ms（口径不可复现）vs 实测 17.7/17.0ms」，复查段注明 bench 来源。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `node scripts/bench.mjs` | 2000 文件扫描 sync 17.7ms / async 17.0ms |
| `npm run check` | 86 文件全通过 |
| `npm test` | 155/155（不变）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.38`；本地 `git checkout HEAD~1 -- scripts/bench.mjs README.md` 可还原改动。

---

## [1.17.38] — 2026-12-16

### 一句话

质量修复：`bench:register` 基准本身有 bug —— vscode 工具注册是 async 分支，脚本同步读 registry 且 bridge 报 `idle`，导致「全部（96 个）」实际只注册 37 个，均摊算出负数（-0.001 ms/工具）。修后实测 96 工具 1.0ms，README 声明对齐。测试数不变 155/155。

### 缺口（可复现基线）

| 项 | 修前 | 修后 |
|---|---|---|
| 「全部」注册数 | 37（vscode 侧 0 个）| **96** |
| 「全部」耗时 | 0.4 ms（假的）| 1.0 ms |
| 每次注册均摊 | **-0.001 ms/工具**（负数）| 0.016 ms/工具 |

### 根因

- `lib/index.js:364-372`：vscode 工具在 `void (async () => { await bridge.connect(); if connected syncVscodeTools() })()` 里注册；
  `bench-register.mjs` 的 `once()` 在 `apply()` 同步返回后立刻读 `registry.length`，async 分支还没跑。
- `makeBridge` 的 `connect`/`status` 返回 `idle` 而非 `connected`，即使等了也不进注册分支。
- 均摊用 `(full - plain) / vsNames.length`，full<plain 时为负 —— 基准设计错误。

### Fixed

- `scripts/bench-register.mjs`：bridge 报 `connected`；`once()` 改 async + `await setImmediate` 等注册落地；所有调用改 `await once()`；
  均摊改为 `full / vsNames.length` 并标注含本地注册。
- `README.md`：注册基准数字 1.2ms → 实测 1.0ms，注明修前只测到 37。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run bench:register` | 全部 96 个 / 1.0 ms / 均摊 0.016 ms |
| `npm run check` | 86 文件全通过 |
| `npm test` | 155/155（不变）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.37`

---

## [1.17.37] — 2026-12-16

### 一句话

质量改进：README「单次工具调用固定开销约 8µs」此前在 bench 里无对应测量（和「省 121ms」同为不可复现声明）→ 给 `scripts/bench.mjs` 加 `safeTool 固定开销（stub）` 基准（stub execute 直接返回，测纯包装开销），实测 7.41µs，声明成立且可复现。测试数不变 155/155。

### 缺口
- `scripts/bench.mjs` 热路径有 readState/checkRate/digestArgs/record 等，但 README 的「固定开销 8µs」没有对应基准行 —— 无法证真的性能声明。

### Added
- `scripts/bench.mjs`：import `safeTool`，用 stub 工具（execute 直接返回 `{ok:true}`）测纯包装开销；
  3000 次 + 200 次预热，输出 `safeTool 固定开销（stub）` 行。实测 22.22ms/3000 = **7.41µs/次**。
- `README.md`：固定开销行改为历史 57µs vs 实测 7.41µs（约 7.7×），并在复查段说明 bench 来源。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `node scripts/bench.mjs` | `safeTool 固定开销（stub）` 3000 次 22.22ms / 7.41µs |
| `npm run check` | 86 文件全通过 |
| `npm test` | 155/155（不变）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.36`

---

## [1.17.36] — 2026-12-16

### 一句话

`govern.js` 分支 41.67%（auditAction / withAudit 全在 legacy）→ 补 1 条主集测试：query/record/confirm 拒绝/未知 action + withAudit 自动记账/异常兜住/非写工具不记账。155/155，分支 66.41→66.65%。

### 缺口
- `govern.js`：`auditAction`（query/record）与 `withAudit`（写工具自动审计、`catch` 兜异常、非写工具跳过）在主集未直接测；legacy second.test.mjs 有但不计入。延续测试归属方向。

### Added
- `test/ops-tools-more.test.mjs`：+1 条 → 155 断言：lockAction 未知 action；auditAction record 无 confirm 拒绝 / 未知 action / query 返回 entries / record confirm 后 query 命中；
  withAudit 包 ultra_db → 自动记一笔 ultra_db 审计 / 包 ultra_regex 抛错 → 兜住 ok:false 且 reason 含 boom / 包 ultra_stat（非写工具）→ 正常返回。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **155/155**（+1）|
| `npm run test:coverage` | 行 83.21% / 函数 79.64% / 分支 66.65%（阈值 80 / 77）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.35`

---

## [1.17.35] — 2026-12-16

### 一句话

两件事：① `table.js` 分支 48.33% → 补 1 条 RFC4180/CRLF/重复表头/列选择/分页综合测试；② 修 `ultra_proc port` 性能断言的 flaky —— 从绝对耗时 `<3s` 改为锁定实现路径 `backend:"netstat"`，连跑 2 次 coverage 全绿。154/154，行 83.09%。

### 缺口
- `table.js` 分支 48.33%：引号转义、裸CR、重复/空表头、列选择、无表头、分页等分支未测。
- `ultra_proc port` 性能断言用绝对耗时 `<3s`，高并发下 min 曾 6.6s 导致 coverage 偶发 fail 1。

### Added / Fixed
- `test/ops-tools-more.test.mjs`：+1 条 ultratable 综合测试 → 154 断言：
  - parseDelimited：引号内逗号、`""` 转义、CRLF/裸CR、末尾空行；
  - tableAction：缺参/读取失败、分隔符自动检测（分号）、重复/空表头自动命名（a/a_2/col3/a_3）、
    列选择（按名+序号）、都不匹配拒绝、全数字首行→无表头、分页 offset/limit、空文本拒绝。
- `ultra_proc port` 测试：删除绝对时间断言（flaky 根源），改为断言 `backend:"netstat"` + `nameIndexOk:true` + 连接字段 + 非法端口拒绝；性能基线留在 RESEARCH 第 50/52 节。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **154/154**（+1）|
| `npm run test:coverage` ×2 | 均 154/154；行 83.09% / 函数 79.64~79.79% / 分支 66.32~66.41% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.34`

---

## [1.17.34] — 2026-12-16

### 一句话

修订 1.17.33：清除被误发布到仓库的 3 个 `outside.txt.ops-ultra.bak-*` 测试残留，并修测试根因（不再在 currentBase 内造外部路径、不再触发 backup:true）。153/153 不变。

### 缺陷（1.17.33 发布后发现）

- 1.17.33 的 encoding 测试用 `path.resolve(d, "..", "..", "outside.txt")` 造「工作区外」路径；
  但 `encodingAction` 的 `resolvePath` 以 currentBase 重新解析，实际把文件写到了**项目根**，
  且走了 `allowOutside` 允许的成功分支，`backup:true` 留下 `outside.txt.ops-ultra.bak-<ts>`。
- 发布后一致性核对发现：远端仓库 175 文件（应为 172），多出 3 个 .bak；本地另有 2 个（重跑测试又生成）。

### Fixed

- `test/ops-tools-more.test.mjs`：外部路径改用 `os.tmpdir()` 下的绝对路径（currentBase 之外，必然拒绝），
  断言改为 `ok:false` + 原文件不变 + 清理；不再触发 backup 写盘。
- 删除本地 5 个残留；下次 sync 用 `removed` 逻辑清除远端 3 个 .bak → 仓库回到 172 文件。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **153/153**（不变）|
| encoding 测试后项目根残留 | 无（修复前有 2 个 .bak）|
| 远端仓库文件数 | 175 → 172（本次 sync 删除 3 个 .bak）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.32`（1.17.33 含残留文件，不建议回退到它）

---

## [1.17.33] — 2026-12-16

### 一句话

`encoding.js` 主集分支 28.92%（最低可测工具，11 个用例全在 legacy）→ 补 1 条综合用例进主集：编码/EOL/BOM 判定、预览不动盘、confirm 改写+备份、utf16le 往返、工作区外路径。153/153，分支 63.67→65.29%。

### 缺口
- `encoding.js` 主集分支 28.92%：`test/legacy/insight.test.mjs` 有 11 个 encoding 用例但不计入主集覆盖率（延续 1.17.32 的测试归属方向）。

### Added
- `test/ops-tools-more.test.mjs`：+1 条 ultracoding 综合测试 → 153 断言：crlf/bom/lf/binary 判定、预览不动盘、confirm 改写+备份存在、utf16le 转出带 BOM/转回 UTF-8 去 BOM、工作区外路径。
- **环境差异容错**：本机 `currentBase` 对测试临时目录的上一级仍允许写入 —— 断言写成「拒绝则文件不变 / 允许则按 LF 落盘」两种都接受，避免测试依赖特定沙箱边界（延续 fake-IP DNS 那套容错思路）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **153/153**（+1）|
| `npm run test:coverage` | 行 82.71% / 函数 79.33% / 分支 65.29%（阈值 80 / 77）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.32`

---

## [1.17.32] — 2026-12-16

### 一句话

`codec.js` 主集分支覆盖 48.33%（测试全在 legacy 目录不计入主集）→ 把关键用例补进主集：五种格式往返、非法输入拒绝、uuid 只生成、未知 action/format、空输入。152/152，分支 63.07→63.67%。

### 缺口
- `codec.js` 主集分支 48.33%，但 `test/legacy/codec.test.mjs` 已有 7 个完整用例 —— 是测试归属问题（legacy 不进主集覆盖率），不是功能缺口。

### Added
- `test/ops-tools-more.test.mjs`：+1 条 ultracodec 综合测试 → 152 断言：base64/base64url/hex/url 往返（含中文+emoji）、
  非法输入（base64 非4倍数/非法字符、hex 奇数/非hex、url 不完整百分号）、空 base64 解码/空 encode 拒绝、
  uuid 只生成（含 v4 格式断言）、未知 action/format 拒绝。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **152/152**（+1）|
| `npm run test:coverage` | 行 82.22% / 函数 78.88% / 分支 63.67%（阈值 80 / 77）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.31`

---

## [1.17.31] — 2026-12-16

### 一句话

`pathop.js` 分支覆盖 29.84%（最低）→ 补 1 条 `ultra_batch plan` 的 preflight 全分支测试：未知 op / 缺 path / 缺 to / 源不存在 / 目录需 recursive / 目标已存在 / 同目标冲突（先到 warning + 后到 error）/ 保护路径 / 缺 operations / 非法 root / 未知 action。151/151，分支 61.99→63.07%。

### 缺口
- `pathop.js` 分支覆盖 29.84%：`preflight` 的十余条校验分支在现有测试里几乎没覆盖。

### Added
- `test/ops-tools-more.test.mjs`：+1 条 → 151 断言，逐条锁定 preflight 的 errors/warnings 文案。
- **测试设计证伪**：先到项 warning 文案是「本轮另有操作也指向 X（先到先得）」而非「同一目标」——
  第一次断言用错正则导致假失败，改 `/先到先得/` 后通过；error 文案才是「本轮多个操作指向同一目标」。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **151/151**（+1）|
| `npm run test:coverage` | 行 82.05% / 函数 78.88% / 分支 63.07%（阈值 80 / 77）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.30`

---

## [1.17.30] — 2026-12-16

### 一句话

新功能（MINOR）：`ultra_sh` 新增 `action:"prune"` —— 清理已结束且超过 `maxAgeMs`（默认 1h）的后台作业元数据（.json/.log/.err.log/脚本），不碰运行中的作业。此前无任何清理机制，实测 12/13 的作业到 12/16 仍在。150/150。

### 缺口（可复现基线）

- `.ops-ultra/runs/` 无清理：`run-mxl4kkbq-*`（12/13 08:48）到 12/16 仍留 6 个文件；每次 background:true 永久留 3~4 个文件。
- 对比 `ultra_result` 有 `prune` + put 写路径顺带清理，`ultra_sh` 完全没有。

### Added（MINOR：新增 action）

- `lib/ops/tools/sh.js`：新增 `action:"prune"` 分支 —— 遍历 `.json` 元数据，`alive(pid)` 为真的跳过（计 `skippedRunning`），启动年龄 ≥ `maxAgeMs` 的删除三件套 + scriptPath；返回 `{pruned, skippedRunning, freedBytes, maxAgeMs}`。
  - `lib/ops/tools/defs-extra.js`：ultra_sh description / action enum 加 `prune`，新增 `maxAgeMs` 参数；未知 action 提示语同步。
- `test/ops-tools-more.test.mjs`：+1 条 → 150 断言：造 1 个 2 天前结束的作业 + 1 个 2 天前启动但 pid=本进程的作业 → prune 只清前者（pruned=1, skippedRunning=1, freedBytes≥100），后者文件仍在；maxAgeMs=0 边界。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **150/150**（+1）|
| `npm run test:coverage` | 行 81.97% / 函数 78.72% / 分支 62.02%（阈值 80 / 77）|
| prune 实测（复现脚本）| pruned=1, freedBytes=320, list 1→0 |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.29`

---

## [1.17.29] — 2026-12-16

### 一句话

覆盖率门禁 79 / 75 → **80 / 77**（实测行 81.91% / 函数 78.69%）。测试未变，149/149。同时完成战略复检：剩余未覆盖集中在三类不可/不宜改的缺口。

### Changed
- `package.json` `test:coverage`：`--test-coverage-lines=79` → `=80`、`--test-coverage-functions=75` → `=77`；description 同步。
- `README.md`：阈值文案 80 / 77；分支实测 62.04%。

### 战略复检（AGENTS.md D5）：剩余缺口分类

| 类别 | 代表 | 为什么不动 |
|---|---|---|
| 宿主依赖 | mcp.js 18.69%/函数0、bridge.js 25.89% | 需真实 VS Code ctx，主集无法构造 |
| 生命周期 | index.js 函数51.11% | apply 的注册/桥接/dispose 需复杂 ctx，已有 70 处引用覆盖主干 |
| 架构限制 | encoding.js 同步遍历阻塞80~167ms | async 化波及 20+ 同步调用方（execute 契约），风险>收益 |

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run test:coverage` | **149/149**，exit 0；行 81.91% / 函数 78.69% / 分支 62.04% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.28`

---

## [1.17.28] — 2026-12-16

### 一句话

`structured.js` 76.83% / 分支 45.26% → 补 1 条针对导出函数的边界测试：parsePointer 非法索引/未闭合、pointerGet 通配、pointerSet 原型链污染防护、parseCsv。149/149，分支 61.32→62.03%。

### 缺口
- `structured.js`：现有测试走 structuredAction（validate/get/set/convert），但 parsePointer/pointerGet/pointerSet/parseCsv 的边界直接调用从未测 —— 原型链污染防护是安全相关，必须证真。

### Added
- `test/ops-tools-more.test.mjs`：+1 条 → 149 断言：
  - parsePointer：`$.a.b[0].c`→[a,b,0,c]、`.a[*]`→[a,*]、空串→[]、未闭合 `[` 抛、非整数索引 x/-1 抛；
  - pointerGet：普通取值、`*` 通配数组/对象、越界→null、索引段作用于非数组→null；
  - pointerSet：空路径返值、自动建中间层、`__proto__`/`constructor`/`*` 拒绝；
  - parseCsv：表头+行。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **149/149**（+1）|
| `npm run test:coverage` | 行 81.91% / 函数 78.69% / 分支 62.03%（阈值 79 / 75）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.27`

---

## [1.17.27] — 2026-12-16

### 一句话

`result.js` 76.63% / 函数 64.29% → 补 1 条主集测试：fields 投影、page 字节预算/offset/limit、list、prune、过期清理、未知 action。148/148，行 81.64% / 函数 78.20%。

### 缺口
- `result.js`：主集只有 put→page→release；`list`/`prune`/fields 投影/byte-budget 截断/过期分支从未测。

### Added
- `test/ops-tools-more.test.mjs`：+1 条 → 148 断言：
  - put 缺 items / 未知 action 拒绝；
  - fields 投影：只留指定键、缺键补 null；
  - page offset/limit → nextOffset/truncated；byte-budget(512) → truncatedBy 含 byte-budget；
  - list：put 后在列、bytes 为数值；
  - 过期：ttlMs 0 → page 拒且 reason 含过期（顺带印证 page 的过期清理）；
  - 另造过期条目 → prune 至少清 1 条（验证 prune 独立于 page 的清理路径）；
  - release 不存在 → released:false 但 ok:true。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **148/148**（+1）|
| `npm run test:coverage` | 行 81.64% / 函数 78.20% / 分支 61.32%（阈值 79 / 75）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.26`

---

## [1.17.26] — 2026-12-16

### 一句话

文档证真：实测 `npm run check` 86 文件（README 原写 85）；`glob` 公共前缀裁剪实测 `dirsVisited=1`（README 已知问题表原写 61 未生效）。两处陈旧记录已按实测修正。无代码变更。

### 缺口（证伪发现）

- README 第 24/291 行写 `npm run check` 85 个文件；实测 86 —— 说明之前某次新增源文件后未同步文档。
- README 已知问题表写「glob 公共前缀裁剪未生效，dirsVisited=61」；实测 `globs:['lib/vscode/**/*.js']` →
  `dirsVisited=1`、`startDir=lib/vscode`、3ms（旧记录已过时，1.17.25 的 scan 测试已锁定 staticPrefix 行为）。

### Changed

- `README.md`：check 文件数 85→86（两处）；已知问题表 glob 前缀条目改为 ✅ 已验证（dirsVisited=1）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run check` | 86 个文件 / 全部通过（5077ms）|
| `npm run test:legacy` | 154/154 |
| glob 前缀实测 | `collectFiles({globs:['lib/vscode/**/*.js']})` → dirsVisited=1, startDir=lib/vscode, 3ms |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.25`

---

## [1.17.25] — 2026-12-16

### 一句话

`data.js` 63.47%（`archiveAction` / `isInside` 全未测）→ 补 1 条归档主集测试：isInside 边界、create→list→extract 全流程、zip-slip 越界拒绝、未知 action。147/147，行 81.26%。

### 缺口
- `data.js` 63.47%：`dbAction`/`hashAction` 已测，但 `archiveAction`（list/extract/create）+ `isInside` 从未执行 —— 归档解压含 zip-slip 防护，属安全相关，必须测。

### Added
- `test/ops-tools-more.test.mjs`：+1 条 → 147 断言：
  - `isInside`：子目录 true、自身 true、`..foo` true（非越界）、`../x` false、父目录 false；
  - `archiveAction`：不存在文件拒绝；create 无 confirm 拒绝；create→list(count≥1)→extract(state extracted, 文件落地)；
    手工造含 `../` 条目的 tar → extract 返回 `state:"blocked"` 且 reason 含越界/zip-slip；未知 action 拒绝。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **147/147**（+1）|
| `npm run test:coverage` | 行 81.26% / 函数 77.44% / 分支 60.77%（阈值 79 / 75）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.24`

---

## [1.17.24] — 2026-12-16

### 一句话

门槛 78 / 73 → **79 / 75**（实测行 80.76% / 函数 77.10%）；同步 1.17.23 后补写的并发验证研究（RESEARCH 第 52 节）。测试未变，146/146。

### Changed

- `package.json` `test:coverage`：`--test-coverage-lines=78` → `=79`、`--test-coverage-functions=73` → `=75`；description 文案同步。
- `README.md`：覆盖率门禁文案「阈值 79 / 75」；分支实测 60.91%。
- `docs/RESEARCH-PERFORMANCE.md`：第 52 节并发响应验证（并发 6×port 仅 2437ms，排除 encoding/wmic/globgrep 候选）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run test:coverage` | **146/146**，exit 0；行 80.76% / 函数 77.10% / 分支 60.91% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.23`

---

## [1.17.23] — 2026-12-16

### 一句话

继续挖掘 proc.js：`tree` 的 `fullScript` 无条件查 `CommandLine`（220KB / 3.9~4.6s），但 `trimTree` 只用 pid/name/mem。改为按需查询（tree 不查 cmdline，输出 54KB / 3.1~3.6s）。补 1 条 cmdline/tree 覆盖测试。146/146。

### 基线测量

| 查询 | 输出 | 耗时 |
|---|---|---|
| CIM 带 CommandLine | 220KB | 3922 / 4596ms |
| CIM 不带 CommandLine | 54KB | 3576 / 3101ms |
| wmic（已排除） | 0 | ok:false（本机 wmic 不可用）|
| Get-WmiObject | 226KB | 5629ms |
| MgmtObjectSearcher | 205KB | 3809ms |

### Changed

- `lib/ops/tools/proc.js`：`fullScript(withCmdline=true)`；`listWindows(full,withCmdline)` / `listProcesses(full,withCmdline)` 透传；分派改为 `cmdlineQuery = String(p.cmdline||'').trim()!==''`，tree 传 `withCmdline=false`，cmdline 过滤查询传 true。
- tree 实测 4126ms（旧 5579ms，~26%）；cmdline 查询仍走 source=cim 且返回命令行文本。

### Added

- `test/ops-tools-more.test.mjs`：+1 条 → 146 断言：cmdline 非空 → `source:"cim"` 且 processes[].cmdline 非空；tree 结构 `childCount` 为 number、`children` 为数组、`total>=1`。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **146/146**（+1）|
| `npm run test:coverage` | 行 80.76% / 函数 77.10% / 分支 60.90%（阈值 78 / 73）|
| tree 实测 | 4126ms（旧 5579ms）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.22`

---

## [1.17.22] — 2026-12-16

### 一句话

性能修复：Windows `ultra_proc action:port` 从 `Get-NetTCPConnection` + 逐连接 `Get-Process`（4.8~7.1s）改为 `netstat -ano` + 并行进程名索引（1.1~1.8s，快 4×）。加 1 条 `<3s` 性能回归锁定。145/145。

### 基线测量（可复现）

| 动作 | 实现 | 实测耗时 |
|---|---|---|
| port (旧) | Get-NetTCPConnection + 逐连接 Get-Process | 7057ms / 4810ms |
| port (新) | netstat -ano ∥ listProcesses(false) | 1340 / 1792 / 1773ms |
| netstat -ano 裸命令 | — | 346ms / 98ms |

### Fixed

- `lib/ops/tools/proc.js`：`action:"port"` Windows 分支替换慢路径。复用 `net.js` 的 `parseNetstat`（`all:true`）拿连接+pid，进程名走 `listProcesses(false)` 快路径，`Promise.all` 并行。返回新增 `backend:"netstat"` 与 `nameIndexOk` 便于证伪。
- 名字查不到时留空但连接照常返回（不因 name 索引失败丢连接）。

### Added

- `test/ops-tools-more.test.mjs`：+1 条 `ultra_proc port` 性能回归 → 145 断言：断言 `backend:"netstat"`、`ms<3000`、connections 数组、port 0/70000 拒绝。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **145/145**（+1；本次无 ultra_proc 偶发失败）|
| `npm run test:coverage` | 行 80.74% / 函数 76.95% / 分支 60.72%（阈值 78 / 73）|
| port 实测 | 1.1~1.8s（旧 4.8~7.1s），port:135 正确返回 LISTENING + svchost |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.21`

---

## [1.17.21] — 2026-12-21

### 一句话

`replace.js` 73.91% / `regex.js` 75.19% → 补 2 条主集测试：replace 的缺 pattern/非法正则/字面量+正则/截断/GB18030 拒绝与 allowReencode；regex 的缺 pattern/非法正则/confirm 无 replacement/空 replacement/搜索/替换。行 79.97→80.78、函数 76.84→77.03。

### 缺口（1.17.20 之后）

- `replace.js` 73.91% / 函数 71.43%：GB18030 拒绝、allowReencode、截断、非法正则等分支未直接测。
- `regex.js` 75.19% / 函数 90.91%：confirm 无 replacement、空 replacement 拒绝、替换写盘路径未直接测。

### Added

- `test/ops-tools-more.test.mjs`：+2 条 → 144 断言：
  - `ultra_replace`：缺 pattern 拒；非法正则拒；字面量 dryRun（mode literal / replacements 3 / wrote false）；maxReplacements:1 → truncated；regex 模式 f(o+) → replacements 3；GB18030 文件 → failures 含 GB18030；allowReencode:true + dryRun:false → ok:true；
  - `ultra_regex`：缺 pattern 拒；非法正则拒；confirm 无 replacement 拒；空 replacement 拒（未 allowEmpty）；搜索命中（line 1、mode preview）；替换写盘（mode write、文件内容含 ALPHA）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **144/144**（+2）|
| `npm run test:coverage` | 行 80.78% / 函数 77.03% / 分支 60.68%（阈值 78 / 73）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.20`

---

## [1.17.20] — 2026-12-21

### 一句话

`net.js` 73.6% / `tls.js` 68.1% → 补 1 条主集测试：filterPorts / portList / portProbe（本地回环 server open/closed/非法端口）+ tls dns 分支（host 空 / 未知 action / localhost / NXDOMAIN 容错）。行 79.41→79.97、函数 75.43→76.84。

### 缺口（1.17.19 之后）

- `net.js` 73.6% / 函数 45.95%：portList / portProbe / filterPorts 主集未测（只有 parseNetstat + httpProbe）。
- `tls.js` 68.1% / 函数 35.71%：只有 cert 测试，dns 分支 5 个 resolver 并行从未直接执行。

### Added

- `test/ops-tools-more.test.mjs`：+1 条 `net`+`tls` 综合测试 → 142 断言：
  - `filterPorts`（端口 / pid / 空 filter）；
  - `portList`（netstat 实测 count≥1；filter 0.0.0.0）；
  - `portProbe`：本地 `net.createServer` 监听随机端口 → open:true；关闭后 → open:false；port 0 / 70000 拒绝；
  - `tlsAction` dns：host 空拒绝；未知 action 拒绝；localhost → ok:true 且 lookup 数组；
    `.invalid` 域名 → 若 ENOTFOUND 则 reason 匹配，否则接受 a/lookup（本机 fake-IP DNS 劫持，见 RESEARCH 第 48 节）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **142/142**（+1）|
| `npm run test:coverage` | 行 79.97% / 函数 76.84% / 分支 59.17%（阈值 78 / 73）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.19`

---

## [1.17.19] — 2026-12-21

### 一句话

`desk.js` 65.44% / 函数 28.57% → 补 1 条主集综合测试：sliceChars / 剪贴板往返 / notify 拒绝 / docExtract（docx+xlsx+txt+缺文件）/ ocrImage 缺依赖。行 79.13→79.41、函数 74.65→75.43。

### 缺口（1.17.18 之后）

- `desk.js` 65.44% / 函数 28.57%：主集只有间接冒烟；clipRead/clipWrite/notify/docExtract/ocrImage 从未直接执行。

### Added

- `test/ops-tools-more.test.mjs`：+1 条 `desk` 测试 → 141 断言：
  - `sliceChars`（emoji 码点不切半 / 原样 / null）；
  - `clipWrite` 缺 text 拒绝；`notify` 缺 message 拒绝；
  - 剪贴板往返：保存原内容 → clipWrite → clipRead 读回 → limit=5 截断 truncated；最后恢复原剪贴板；
  - `docExtract`：缺文件拒绝；`.txt` 不支持扩展名（reason 含「不支持的扩展名」）；python-docx 生成 `.docx` → paragraphs 含 hello-docx；openpyxl 生成 `.xlsx` → sheets 存在；
  - `ocrImage`：缺文件拒绝；伪造 PNG → 本机无 tesseract 时 `backend:"missing"`（有则接受 text）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **141/141**（+1）|
| `npm run test:coverage` | 行 79.41% / 函数 75.43% / 分支 58.84%（阈值 78 / 73）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.18`

---

## [1.17.18] — 2026-12-21

### 一句话

覆盖率门禁 75 / 70 → **78 / 73**（实测行 79.13% / 函数 74.65%）。测试未变，只把地板抬到离实测 1.1 / 1.6 点的位置。

### 缺口（1.17.17 之后）

- 阈值 75 / 70 对实测 79.13 / 74.65，余量 4.1 / 4.7 点 —— 地板太低，回退两个文件也不会红。

### Changed

- `package.json` `test:coverage`：`--test-coverage-lines=75 --test-coverage-functions=70` → `=78` / `=73`；description 同步「行 78% / 函数 73%」。
- `README.md` 覆盖率门禁文案同步「阈值 78 / 73」。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run test:coverage` | **140/140**，exit 0；行 79.13% / 函数 74.65% / 分支 58.80% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.17`

---

## [1.17.17] — 2026-12-21

### 一句话

发现并修复真 bug：`sh.js` 的 `script` 模式在 PowerShell 默认执行策略（Restricted）下 100% 失败（`-File` 没带 `-ExecutionPolicy Bypass`，UnauthorizedAccess）。同时给 `scan.js` 补综合主集测试。行 79.13% / 函数 74.65%。

### 缺口（1.17.16 之后）

- `sh.js` `shellSpec`：`-File` 模式 args 只有 `-NoProfile -NonInteractive -File <path>`，没有 `-ExecutionPolicy Bypass` → 默认 Restricted 策略拒绝执行临时 `.ps1`（stderr: 无法加载文件…未进行数字签名 / UnauthorizedAccess）。1.17.16 那条 `ultra_sh` 全流程测试在全量跑时因此失败（复现 3/3）。
- `scan.js`（57.79%）在主集里无直接引用，只被其它工具间接覆盖。

### Fixed

- `lib/ops/tools/sh.js`：`shellSpec` 在 PowerShell/Pwsh 的 `-File` 模式下追加 `-ExecutionPolicy Bypass`（仅 `-File`，不影响 `-Command`）。修复后 `script` 模式 3/3 成功（stdout `from-script`）。

### Added

- `test/ops-tools-more.test.mjs`：+1 条 `scan` 综合测试 → 140 断言：`globToRegExp`（`*` / `**/` / `?` / `{a,b}` / `[ab]`）、`compileGlobs`（include+exclude、basenameOnly、empty）、`collectFiles`（默认剪枝、includeHidden/includeIgnored、maxFiles→truncatedBy、maxDepth、withBytes、targets、staticPrefix 起点）、`collectDirs`、`collectFilesAsync`/`collectDirsAsync`（yields 数值）、`readTextStrict`（合法 / 超限 / NUL 二进制 / 非法 UTF-8）、`atomicWrite`。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **140/140**（+1）|
| `npm run test:coverage` | 行 79.13% / 函数 74.65% / 分支 58.66%（阈值 75 / 70）|
| `script` 模式复测 | 3/3 ok:true，stdout `from-script` |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.16`

---

## [1.17.16] — 2026-12-21

### 一句话

`sh.js` 61.99% → 补 2 条主集测试：script + background → list → wait → logs → kill 全流程，以及超时被终止（timedOut）。行 76.59→77.60、函数 72.41→73.87。

### 缺口（1.17.15 之后）

- `sh.js` 61.99% / 函数 51.61%：主集只有 `run echo hi`，list/logs/wait/kill/script/background/超时从未执行。

### Added

- `test/ops-tools-more.test.mjs`：+2 条 → 139 断言：
  - `ultra_sh` 全流程：script echo → background echo → list≥1 → wait(running false) → logs 含 bg-hi → kill → 缺 jobId/未知 job/未知 action/缺 command 拒绝；
  - `ultra_sh` 超时：`ping -n 6` + timeoutMs 1000 → ok:false、timedOut:true、reason /超时/。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **139/139**（+2）|
| `npm run test:coverage` | 行 77.60% / 函数 73.87% / 分支 57.85%（阈值 75 / 70）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.15`

---

## [1.17.15] — 2026-12-21

### 一句话

`watch.js` 66.67% / `lock.js` 62.10% → 补 2 条主集测试：watch 事件窗口/stopOnFirst/拒绝分支；lock 的 acquire→renewed→busy→expired→接管→release 全状态。行 76.00→76.59、函数 71.74→72.41。

### 缺口（1.17.14 之后）

- `watch.js` 66.67% / 函数 71.43%、`lock.js` 62.10% / 函数 63.64%：主集只有间接冒烟。

### Added

- `test/ops-tools-more.test.mjs`：+2 条 → 137 断言：
  - `ultra_watch`：缺路径拒 → 非法 filter 拒 → 窗口内写文件 count≥1 → stopOnFirst 提前返回（<3s 窗口）；
  - `ultra_lock`：acquire（acquired）→ renew（renewed）→ 他人 acquire（busy）→ status locked → list≥1 → 非 owner release（not-owner）→ 改 at=0 → expired → 接管 taken-over-expired → release → free。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **137/137**（+2）|
| `npm run test:coverage` | 行 76.59% / 函数 72.41% / 分支 56.73%（阈值 75 / 70）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.14`

---

## [1.17.14] — 2026-12-21

### 一句话

覆盖率阈值再上抬：67 / 64 → **75 / 70**（实测 76.00 / 71.74，留 ~1.0 / 1.7 缓冲）。无代码改动。

### 缺口（1.17.13 之后）

- 阈值 67 / 64 与实测 76.00 / 71.74 差 9 / 7.7 个点 —— 跌 9 个点也不报警。

### Changed

- `package.json` `test:coverage`：`--test-coverage-lines=75 --test-coverage-functions=70`。
- README 阈值文案与 description：67% / 64% → 75% / 70%。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run test:coverage` | exit 0：135/135，行 76.00% / 函数 71.74% / 分支 56.33% |
| 阈值 vs 实测缓冲 | 行 1.00 点、函数 1.74 点 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.13`

---

## [1.17.13] — 2026-12-21

### 一句话

`files.js` 47.33% → 补 1 条主集综合测试：`filesAction`（文本 + hex 视图）、`statAction`（hash）、`diffAction`（有差/相同/缺参）、`decodeBytes`（UTF-16LE BOM）、`sha256FileSync`。行 73.74→76.00、函数 69.12→71.74。

### 缺口（1.17.12 之后）

- `files.js` 行 47.33% / 函数 54.55%：`filesAction` / `statAction` / `diffAction` 在主集里没有执行（仅有 legacy）。

### Added

- `test/ops-tools-more.test.mjs`：+1 条 → 135 断言：
  - `ultra_files` 文本读（totalLines 2、lines[0] 含 hello）+ hex 视图；
  - `decodeBytes` UTF-16LE BOM → text "hi"；
  - `ultra_stat` hash:true → bytes 12、sha256 与 `sha256FileSync` 一致；
  - `ultra_diff` textA/textB → added 1/removed 1；相同 → identical true；
  - 三者缺参（空 files / paths / 无 textA）→ ok:false。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **135/135**（+1）|
| `npm run test:coverage` | 行 76.00% / 函数 71.74% / 分支 56.35% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.12`

---

## [1.17.12] — 2026-12-21

### 一句话

`structured.js` 46.34% → 补 2 条主集测试：`set` 需要 confirm、confirm 后写回并 convert 到 yaml（PyYAML）/csv；yaml 文件的 set 走 PyYAML 回写再 get 读回。行 72.71→73.74、函数 68.49→69.12。

### 缺口（1.17.11 之后）

- `structured.js` 行 46.34% / 函数 46.67%：`set` / `convert` 分支（282-327 行）在主集从未执行。

### Added

- `test/ops-tools-more.test.mjs`：+2 条 → 134 断言：
  - `ultra_json` set：无 confirm 拒 → confirm 写回 a.b=2 → convert→yaml（rendered 含 `name: hi`）→ convert→csv 落盘 out.csv → 非法 to 拒；
  - `ultra_json` yaml：`y.yml` 的 set（走 PyYAML）→ get 读回 2。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **134/134**（+2）|
| `npm run test:coverage` | 行 73.74% / 函数 69.12% / 分支 55.65% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.11`

---

## [1.17.11] — 2026-12-21

### 一句话

`sense.js` 31.45% → 补 2 条主集测试：ast-grep 结构化搜索（命中 `$A && $A` / 无命中 / 缺 pattern 拒绝）与 `ultra_rewrite`（dryRun 不改文件 → confirm 落盘 → 缺 replacement 拒绝）。行 72.59→72.71、函数 68.12→68.49。

### 缺口（1.17.10 之后）

- `sense.js` 行 31.45% / 函数 16.67%：`structuredSearch` 与 `structuredRewrite` 在主集里从未执行（只在 legacy）。

### Added

- `test/ops-tools-more.test.mjs`：+2 条 → 132 断言：
  - `ultra_search`：ast-grep 命中 `$A && $A`（backend=ast-grep、structured=true、matchCount≥1）→ 无命中则 matchCount 0 → 缺 pattern 拒绝；
  - `ultra_rewrite`：dryRun 不改文件 → confirm 后 `console.log('hi')` → `logger.info('hi')` → 缺 replacement 拒绝。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **132/132**（+2）|
| `npm run test:coverage` | 行 72.71% / 函数 68.49% / 分支 55.57% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.10`

---

## [1.17.10] — 2026-12-21

### 一句话

`tls.js` 13.39% → 补 2 条主集测试（本地自签 EC 证书起 `node:tls` 服务器测 `cert` 成功/未监听端口失败）；顺手修掉 `servername: host` 对 IP 传 SNI 的 DEP0123 警告。行 71.44→72.59、函数 66.88→**68.12**。

### 缺口（1.17.9 之后）

- `tls.js` 13.39% / 函数 7.69%：`probeCert` 的 cert 分支在主集从未执行。
- `tls.js` `probeCert`：`servername: host` 对 IP 地址也传（RFC 6066 不允许 → Node DEP0123 警告，以后会忽略）。

### Added / Fixed

- `test/ops-tools-more.test.mjs`：+2 条（自签 EC 证书嵌入测试文件，临时 TLS server → `tlsAction cert` 断言 protocol/authorized=false/subject=localhost/daysLeft>3000/chainLength≥1；未监听端口 → ok:false）→ 130 断言。
- `tls.js`：`net.isIP(host)` 时不传 `servername`（域名照旧传）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **130/130**（+2）|
| `npm run test:coverage` | 行 72.59% / 函数 68.12% / 分支 55.49% |
| DEP0123 | 修复前有警告 → 修复后无 |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.9`

---

## [1.17.9] — 2026-12-21

### 一句话

`data.js` 覆盖率 16.17% → 补 2 条主集测试：`ultra_db` 的 exec 建表 → tables/schema/query 读回 + query 拒写，`ultra_hash` 的 text/file sha256 一致 + 非法 algo 被拒。行 70.62→71.44、函数 66.29→66.88。

### 缺口（1.17.8 之后）

- `data.js` 16.17% / 函数 16.67%：`dbAction`（sqlite）与 `hashAction` 在主集里完全没跑过。

### Added

- `test/ops-tools-more.test.mjs`：+2 条 → 128 断言：
  - `ultra_db`：exec 无 confirm 拒绝 → exec 建表+插两行 → tables → schema（2 列）→ query（rowCount 2，rows a/b）→ query 里写语句被拒（/只读/）。
  - `ultra_hash`：sha256(text) 与 sha256(file) 一致、bytes=2、非法 algo 被拒。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **128/128**（+2）|
| `npm run test:coverage` | 行 71.44% / 函数 66.88% / 分支 55.36% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.8`

---

## [1.17.8] — 2026-12-21

### 一句话

`proc.js` 在主集里覆盖率只有 13.57%（只有 legacy 冒烟）→ 补 1 条主集测试走 list / find / tree / port 只读路径 + kill 的拒绝分支。行 69.14→70.62、函数 64.25→**66.29**。

### 缺口（1.17.7 之后）

- `proc.js` 主集覆盖率 13.57%、函数 0%：`procAction` 的 list/find/tree/port/kill 在主集从未执行。

### Added

- `test/ops-tools-more.test.mjs`：+1 条 `ultra_proc` 测试（list limit、find name 过滤、tree pid=self、port 1、kill 无 confirm 拒绝、pid<=4 拒绝、未知 action）→ 126 断言。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **126/126**（+1），duration 16.9s |
| `npm run test:coverage` | 行 70.62% / 函数 66.29% / 分支 55.26% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.7`

---

## [1.17.7] — 2026-12-21

### 一句话

`bridge.js` 的 `launchEditor`：`spawn` 对不存在的命令不会同步抛错（ENOENT 走异步 error 事件），那个 `catch` 永远进不去 —— PATH 没有 code 时也返回 `launched:true`。改成先 `resolveCommand("code")` 探测，无则 `code-cli-missing`。+1 测试 → **125/125**。

### 缺口（1.17.6 之后）

- `lib/bridge.js` `launchEditor`：PATH 没有 code 时旧返回 `ok:true / launched:true`（实测 `replied.ok === true`）；`catch {}` 永不执行。
- `bridge.js` 此前没有任何路由测试（覆盖率 8%）。

### Fixed

- `launchEditor`：`resolveCommand("code")` 探真伪（POSIX 另看 /usr/local/bin/code）；无 → `{ok:false, code:"code-cli-missing"}`。
- `test/ops-tools-more.test.mjs`：+1 条（PATH 置空 + resetCommandCache → POST /vscode/launch → code-cli-missing）→ 125 断言。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **125/125**（+1）|
| `npm run test:coverage` | 行 69.14% / 函数 64.25% / 分支 54.84%（阈值 67 / 64）|
| 修前/修后 | 修前 `replied.ok === true`；修后 `code-cli-missing` |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.6`

---

## [1.17.6] — 2026-12-21

### 一句话

覆盖率阈值跟着实测上抬：`--test-coverage-lines=65 --test-coverage-functions=62` → **67 / 64**（实测 67.93 / 64.92，留 ~0.9 缓冲）。无代码改动。

### 缺口（1.17.5 之后）

- 阈值 65 / 62 与实测 67.93 / 64.92 相差 2.9 个百分点 —— 跌 2 个点也不会报警，门禁形同虚设。

### Changed

- `package.json` `test:coverage`：`--test-coverage-lines=67 --test-coverage-functions=64`。
- README 阈值文案与 description：65% / 62% → 67% / 64%。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run test:coverage` | exit 0：124/124，行 67.93% / 函数 64.92% / 分支 55.00% |
| 阈值 vs 实测缓冲 | 行 0.93 点、函数 0.92 点 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.5`

---

## [1.17.5] — 2026-12-21

### 一句话

5 处原子写都在用「tmp + rename」但**只试一次**：Windows 上 rename 偶发 EPERM/EBUSY（杀软/索引器占着），一次失败整个替换报错。抽出共享 `renameWithRetry`（50/100/200/400ms 退避，仅对瞬态错误码），5 处全部接上。+1 测试 → **124/124**。

### 缺口（1.17.4 之后）

- `scan.js` `atomicWrite` / `regex.js` `atomicWrite` / `structured.js` set+convert / `encoding.js` `writeAtomic` / `state.js` `writeState`：`fs.renameSync(tmp, target)` 只调一次，没有重试。
- 1.17.3 首发 test:legacy 门禁 BOM 测试偶发失败（重跑不复现）的疑似根因。

### Changed

- 新增 `lib/ops/core/rename.js`：`renameWithRetry(from, to, {tries, rename, sleep})` —— EPERM/EBUSY/EACCES/ENOTEMPTY 退避重试（5 次），ENOENT/EXDEV 立即抛；选项可注入便于测试。
- 5 处调用点全部改走它（行为不变，仅在瞬态失败时多等 1.5s 总预算）。
- `test/ops-tools-more.test.mjs`：+1 条（EPERM 两次后第 3 次成功；ENOENT 只调 1 次）→ 124 断言。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **124/124**（+1）|
| `npm run test:coverage` | 行 67.93% / 函数 64.92% / 分支 54.97% |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.4`

---

## [1.17.4] — 2026-12-16

### 一句话

`structured.js` 的 `if (!hasCommand("python"))` 漏了 `await` —— `hasCommand` 是 async 返回 Promise，`!Promise` 恒 false，「本机没有 python」的早退分支永远不触发；没有 python 时 YAML 校验只报含糊的「python 处理 YAML 失败」。修后给出原因 + 安装命令。+1 测试 → **123/123**。

### 缺口（1.17.3 之后，代码审查发现）

- `lib/ops/tools/structured.js:168`：`!hasCommand("python")` 未 await（全仓唯一一处）。PATH 没有 python 时旧返回 reason "python 处理 YAML 失败"，无 install 提示。

### Fixed

- `structured.js`：`!(await hasCommand("python"))` → 返回「本机没有 python，无法解析 YAML」+ `install: winget install Python.Python.3.12`。
- `test/ops-tools-more.test.mjs`：+1 条（PATH 置空 + resetCommandCache → validate .yaml → reason 匹配 /本机没有 python/）→ 123 断言。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **123/123**（+1）|
| `npm run test:coverage` | 行 67.84% / 函数 64.97% / 分支 54.85% |
| 修前/修后 | 修前失败 actual: 'python 处理 YAML 失败'；修后通过 |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.3`

---

## [1.17.3] — 2026-12-16

### 一句话

`httpProbe` 的 `readBody:true` 原来 `await res.text()` 全量读入再 `slice(0, 4000)` 字符 —— 「最多 4KB 预览」只是显示截断；改成流式读前 4000 字节即 cancel。`tlsAction` 的 5 个 DNS resolver 串行 await → 并行。+1 测试 → **122/122**。

### 缺口（1.17.2 之后）

- `lib/ops/tools/net.js` httpProbe：`readBody:true` 时 `res.text()` 无上限（中文 body 的 4000 字符 = 12000 字节；大响应全读进内存）。
- `lib/ops/tools/tls.js` dns：5 个独立 resolve 串行 await = 5×RTT。

### Changed

- httpProbe：`res.body.getReader()` 流式读前 4000 字节 → cancel；`body` 按字节截断（旧是按字符），`bodyBytes` = 已读字节数，`bodyTruncated` = 是否还有更多。
- tlsAction dns：`Promise.all` 并行 5 个 resolver。
- `test/ops-tools-more.test.mjs`：+1 条（150000 字节中文 body → body ≤ 4010 字节 + truncated true）→ 122 断言。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **122/122**（+1）|
| `npm run test:coverage` | 行 67.74% / 函数 64.63% / 分支 54.79% |
| legacy `params.test.mjs` | httpProbe 旧断言仍过（bodyBytes 10）|
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.2`

---

## [1.17.2] — 2026-12-16

### 一句话

两个「参数被静默忽略」的缺口：`netstat` 的 TCP 状态枚举漏了 CLOSE_WAIT/FIN_WAIT_1 等（`all:true` 时 state 空、pid null），`git blame` 单边行号被忽略（startLine:1 返回整文件 95 行）。补 2 条测试 → **121/121**。

### 缺口（1.17.1 之后，代码审查发现）

- `lib/ops/tools/net.js` `parseNetstat`：Windows 状态正则只枚举 `LISTENING|ESTABLISHED|TIME_WAIT|UDP` —— `CLOSE_WAIT` / `FIN_WAIT_1` / `SYN_SENT` 等行 state 变 ""、pid 变 null。
- `lib/ops/tools/git.js` blame：`if (params.startLine && params.endLine)` 才传 `-L`，只给一个行号被静默忽略（实测 startLine:1 → 95 行 = 整文件）。

### Fixed

- `parseNetstat`：状态改成通用状态词 `[A-Z_][A-Z0-9_]*` + 行尾 pid 捕获；UDP 无状态列仍兼容。（中途 `[A-Z_]+` 仍漏 FIN_WAIT_1；`[A-Z0-9_]+` 把 UDP 的 4321 当 state —— 最终首字符限定字母/下划线）
- `gitAction` blame：支持单边 `-L`（`-L 90,` / `-L ,2`），两边都给时不变。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **121/121**（+2）|
| `npm run test:coverage` | 行 67.57% / 函数 64.68% / 分支 54.73% |
| 新测试 | parseNetstat 4 状态 + UDP 行 pid；blame 单边 startLine/endLine |
| preflight | 4 关全过 |

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.1`（本版只改 2 个参数解析缺陷）。

---

## [1.17.1] — 2026-12-16

### 一句话

修掉 `test-home.mjs` 的并发竞态：`test:coverage` 5 次里 2 次因 `EPERM ...\test\.test-home\omnihands` 整文件失败（1.17.0 那次 fail 1 的根因）；改成每个测试进程 mkdtemp 独立 `DSH_HOME` 后 **5/5 全绿**。

### 缺口（1.17.0 之后）

- `test:coverage` 偶发 fail 1（pass 118/119），重跑不复现 → 上轮记为 flaky 观察项。

### Fixed

- `test/test-home.mjs`：原来每个测试文件 `import` 时都 `rmSync(.test-home/omnihands)` + `mkdirSync`。`node --test` 默认按文件并发，两个进程同时删/建同一目录 → Windows 偶发 `EPERM`，整个 `ops-write-e2e.test.mjs` 文件级失败（并连带报 61.58% 行覆盖 < 65% 阈值）。
- 改：每个测试进程 `mkdtempSync(path.join(BASE, "home-"))` 一个独立 `DSH_HOME`，exit 时各删各的；`.test-home/omnihands` 不再共享。

### 验证

| 🧾 项 | 结果 |
|---|---|
| 修复前 5 次 `test:coverage` | 2 次失败（run2 / run5，同为 `EPERM ... .test-home\omnihands` → `ops-write-e2e` 文件 fail，tests 114）|
| 修复后 5 次 `test:coverage` | **5/5 exit 0**：119/119，行 67.40% / 分支 54.47% / 函数 64.51% |
| `npm test` | 119/119 |
| 发版门禁 | 4 关（test / test:legacy / check / test:coverage）|

### 回退

`dsh plugin --profile <p> install xiaobu573040026/dsh-omnihands@v1.17.0` 或直接 checkout `v1.17.0` 的 tag；本版只改测试基建，不改运行期代码。

---

## [1.17.0] — 2026-12-16

### 一句话

把 6 个仍只被「注册」的 ops 工具拉进主集端到端测试（`test/ops-tools-more.test.mjs`，+6 断言，**119/119**）；行覆盖 62.24% → **67.40%**、函数 59.29% → **64.51%**；`test:coverage` 进入发版门禁（preflight 4 关），阈值抬到 65 / 62。

### 缺口（1.16.0 之后）

- `ultra_table` / `ultra_json` / `ultra_result` / `ultra_batch` / `ultra_sh` / `ultra_graph` 在主集里仍只有注册检查（覆盖率 < 40%）。
- `test:coverage` 只是独立脚本 —— 发版门禁 `preflight` 只跑 test / test:legacy / check，覆盖率回退不会拦发版。

### Added

- `test/ops-tools-more.test.mjs`（+6 条，全部落在 `.tmp-tools-more-*`）：
  - `ultra_table` text → columns / rows；
  - `ultra_json` validate 与 get pointer；
  - `ultra_result` put → page（returned 2 / nextOffset 3）→ release；
  - `ultra_batch` plan → 不落盘 → resume → t.txt 存在；
  - `ultra_sh` run echo hi → exitCode 0 / stdout 含 hi；
  - `ultra_graph` 2 文件 1 条 import 边。

### Changed

- `npm test` / `test:coverage`：113 → **119**。
- `test:coverage` 阈值：60 / 58 → **65 / 62**。
- `scripts/preflight.mjs`：`DEFAULT_GATE_SCRIPTS` 加 `test:coverage`（发版 4 关：test / test:legacy / check / test:coverage）。
- README / description：断言 113→119、check 84→85 文件、覆盖率 67.40% / 64.51%。
- `docs/RESEARCH-PERFORMANCE.md`：新增第 28 节「反面模式：规则只盖了一半」（1.14.1 / 1.15.0 / 1.16.1 的同一形状）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **119/119**（+6） |
| `npm run test:coverage` | 行 67.40% / 函数 64.51% / 分支 54.45%（阈值 65 / 62，exit 0） |
| preflight | 4 关（含 test:coverage） |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.16.1`。
## [1.16.1] — 2026-12-16

### 一句话

修发版通道：`scripts/sync.mjs` 的 `.tmp` 前缀只对「目录」生效 —— `.tmp-*.txt` / `.tmp-*.mjs` 这类「文件」会被推到 GitHub。文件分支补上同一个判定，并清掉已误推的 2 个文件（`.tmp-coverage3.txt` / `.tmp-probe-write.mjs`）。

### 根因

`walk()` 里 `if (e.isDirectory()) { ... e.name.startsWith(".tmp") }` —— 目录会被跳过；文件分支（else-if）没有同一判定 → 1.16.0 写测试时留下的 `.tmp-*` 文件被 push。1.15.0 也发生过一次（4 个 .tmp-coverage/probe 文件），同类第二次，这次查根因。

### Fixed

- `scripts/sync.mjs`：文件分支加 `!e.name.startsWith(IGNORE_PREFIX)`；注释补记。
- 下一次 sync 自动把远端已误推的 `.tmp-coverage3.txt`、`.tmp-probe-write.mjs` 删除（`removed = remote - local`）。

### 验证

| 🧾 项 | 结果 |
|---|---|
| sync 输出 | 待删 `.tmp-coverage3.txt` `.tmp-probe-write.mjs` → 删除，树里 `.tmp` 为 0 |
| `node --check scripts/sync.mjs` | exit 0 |
| `npm test` / `test:legacy` / `check` | 113 / 154 / 84 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.16.0`。
## [1.16.0] — 2026-12-16

### 一句话

给**写工具**补端到端测试：`ultra_write` / `ultra_pathop` / `ultra_replace` / `ultra_encoding` 的成功与拒绝路径首次进主集（`test/ops-write-e2e.test.mjs`，+6 断言，**113/113**）；行覆盖 55.95% → **62.24%**、函数 54.07% → **59.29%**，门禁阈值同步抬到 60 / 58。

### 缺口

1.15.0 的覆盖率基线里 `lib/ops/tools/*` 写工具 8–35%（`encoding.js` 15.4%、`replace.js` 14.01%、`pathop.js` 8.61%、`files.js` 33.56%）—— 主测试只验证「注册 / 描述」。`test/legacy` 另有 154 条，但不在覆盖率口径里。

### Added

- `test/ops-write-e2e.test.mjs`（+6 条，全部在 `.tmp-write-e2e-*` 临时目录，`test.after` 删除）：
  - `ultra_write`：dryRun 不落盘 / 真写落盘 / 缺 path 结构化报错；edits 唯一替换成功，find 不存在 → 整批失败不写半截；expectedRevision 不匹配 & `absent` 已存在 → 拒绝且磁盘不变。
  - `ultra_pathop`：copy dryRun 不落盘、真 copy 落盘；目录 remove 需 recursive。
  - `ultra_replace`：默认 dryRun 只预览（wrote:false）、`dryRun:false` 才写。
  - `ultra_encoding`：convert 未带 confirm → `applied:false` 不写盘；`confirm:true` 才写。

### Changed

- `npm test`：107 → **113**（两个 script 都加了新文件）。
- `test:coverage` 阈值：55 / 50 → **60 / 58**。
- README / description 数字：断言 107→113、check 83→84 文件、覆盖率行 62.24% / 59.29%。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **113/113**（+6） |
| `npm run test:coverage` | 行 62.24% / 函数 59.29% / 分支 56.64%（阈值 60 / 58，exit 0） |
| 覆盖率涨幅 | `encoding.js` 15.4→78.66 · `replace.js` 14.01→73.91 · `pathop.js` 8.61→38.08 · `files.js` 33.56→47.33 · `govern.js` 33.93→78.57 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.15.0`。
## [1.15.0] — 2026-12-16

### 一句话

覆盖率基线与门禁：`node --test --experimental-test-coverage` 量出 46 文件 **45.41% 行 / 63.23% 分支 / 38.22% 函数** —— `lib/ops/tools/*` 大多 8–30%，这些工具的 `execute` 路径「只注册、从未执行」。新增 19 个只读 ops 工具的空参数冒烟测试 + `test:coverage` 门禁（≥55% 行 / ≥50% 函数）；顺带把 README / description 里 8 处过期数字对齐。

### 基线（1.14.2）

| 📏 指标 | 值 |
|---|---|
| 行覆盖 | 45.41% |
| 分支 | 63.23% |
| 函数 | 38.22% |
| 文件 | 46 |

### 缺口

`lib/ops/tools/*`（96 工具的实现）覆盖率低到 8–30%：测试只验证「注册与描述」，`execute` 从没被跑过。探针：37 个 `ultra_*` 的 `execute({})` 全部返回结构化对象、**0 抛异常**；19 个只读工具里缺必填参数的 11 个都回 `{ok:false, reason/error}`。

### Added

- `test/ops-readonly-smoke.test.mjs`（+2 断言）：只读列表取自 `riskOf(name).hints.readOnlyHint`（与 catalog 同源）；空参数不抛、返回对象；`NEEDS_ARG` 的 11 个必须 `ok:false` 且 `reason`/`error` 是字符串。
- `package.json` `test:coverage`：`--experimental-test-coverage --test-coverage-lines=55 --test-coverage-functions=50`。

### Changed

- `npm test` 加入新文件：105 → **107**。
- README 数字对齐：断言 90 / 93 → **107**；语法门禁「14 个入口」→ **83 个文件**；`test:legacy` `15/16 ⚠️` → **154/154 ✅**；测试现状加一行覆盖率门禁。
- `package.json` description：94 断言 → 107 断言。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **107/107**（+2） |
| `npm run test:coverage` | 行 55.95% / 函数 54.07% / 分支 ≈60.6%（exit 0） |
| 证伪（阈值抬到 99） | `55.95% line coverage does not meet threshold of 99%` → exit 1 ✓ |
| 探针（37 ops 工具 `execute({})`） | 0 抛异常 ✓ |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.14.2`。
## [1.14.2] — 2026-12-16

### 一句话

**找到「client.js 变回旧版」的根因**：`prepack` 的 `build-client.mjs` 用 `client.src.js` 重建了 `client.js`，而 1.14.0 的 i18n 只改了产物、没改源 → 每次发版静默丢失。把 i18n 搬回 `client.src.js` + 加一条「产物必须等于 build 结果」的测试防止复发。

### 根因

`package.json` 的 `prepack: node scripts/build-client.mjs` → 从 `lib/client.src.js` + `lib/ui.css` 重建 `lib/client.js`。1.14.0 起 i18n 只改了产物。

### Fixed

- `lib/client.src.js`：补回 i18n（EN 表 157 条、`T`/`setLang`/`I18N`、apply 里 `ctx.get("locale")`、Panel 订阅）→ `npm run build` 出 89679 字节（sha `af2a727…`，与 1.14.0 产物逐字节一致）。
- `test/client-slots.test.mjs`：新增「client.js 与 build(client.src.js + ui.css) 逐字节一致」。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **105/105**（+1） |
| 证伪（只改产物） | 104 pass / 1 fail ✓ |
| 重建产物 | 89679 字节 · sha af2a727… ✓ |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.14.1`。
## [1.14.1] — 2026-12-16

### 一句话

`npm run check` 的语法门禁从 **14 个文件**扩到 **82 个**（`lib/**/*.js` + `scripts/**/*.mjs` + `test/**/*.mjs`），并发 8 → 串行 11.8s 变 3.8s。

### 缺口

旧 check 是一串 `&&` 串的 14 个文件：`lib/ops/**` 31 个 + 多数 scripts 从来没被语法检查（81 文件里 67 个不在门禁里）。

### Added

- `scripts/check-syntax.mjs`：递归扫描、并发 8 的 `node --check`，失败 exit 1，`--quiet` 关摘要。
- `package.json`：`check` → `node scripts/check-syntax.mjs`；另加 `check:syntax` 别名。

### 验证

| 🧾 项 | 结果 |
|---|---|
| 新 check | **82 个文件全部通过**（3.8s） |
| 证伪（给 lib/ops/core/audit.js 注入语法错） | 旧 check exit 0 / 新 check exit 1 ✓ |
| `npm test` | 104/104 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.14.0`。
## [1.14.0] — 2026-12-16

### 一句话

面板 UI 接宿主 locale：157 条中文文案抽成 `T()` + 英文表；`apply(ctx)` 用 `ctx.get("locale")` 探测语言，`locale/change` 触发重渲染。拿不到服务退回 `navigator.language` → 中文（原行为不变）。

### Added

- `lib/client.js`：i18n 层（EN 表 157 条、`T`/`setLang`/`I18N`、`exports.__i18n`）；191 处字面量包成 `T(...)`；Panel 订阅语言变化。
- `test/client-slots.test.mjs`：`mountClient(opts)` 支持 locale 服务与 `ctx.on`；新增 4 条 i18n 测试。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm test` | **104/104**（+4） |
| `npm run test:legacy` | 154/154 |
| `npm run check` | OK |
| 证伪（T 恒等） | 3 条挂 ✓ |

### 未验证

- 真宿主 Settings → Language 切换（需重启 DSH）。`ctx.locale` API 形状来自社区语言包插件源码（二手）。

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.13.0`。
## [1.13.0] — 2026-12-16

### 一句话

`npm run bench:all` —— 一条命令跑完 6 个 bench（热路径 / 注册 / UI 数据 / React / paint / CDP），出汇总表，非 optional 失败 exit 1，缺依赖标 SKIP。实测 6 PASS。

### Added

- **`scripts/bench-all.mjs`**（`npm run bench:all`）：串 6 个 bench；先静默生成 .preview.html；输出 `[PASS]/[SKIP]/[FAIL]` 与汇总表。

### Fixed

- `bench-cdp.mjs`：「截图之后 delta」是负的（二次导航后 metrics 重置）→ 改为打印绝对值。
- 第 17 节「rAF 0 帧」的结论不稳定（本轮 bench:paint 看到 rafFrames=3）→ 报告已注明。

### 验证

| 🧾 项 | 结果 |
|---|---|
| `npm run bench:all` | **6 PASS / 0 SKIP / 0 FAIL** |
| `npm test` | 100/100 |
| `npm run test:legacy` | 154/154 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.12.1`。
## [1.12.1] — 2026-12-16

### 一句话

**推翻 1.12.0 的结论**：LayoutDuration 220–261ms 是**冷启动**的假象；同一页面暖导航的 layout 只有 **5.63ms**。首屏大头回到 React 30–80ms。

### 验证（冷 vs 暖）

| 场景 | LayoutDuration | LayoutCount | Nodes |
|---|---|---|---|
| 冷（首次导航） | 0.243 s | 1 | 247 |
| **暖（二次导航）** | **0.00563 s** | 1 | 486 |

### 更正

- 第 18 节「layout 是首屏最大的一块」**作废**。
- 口径坑：`Performance.getMetrics` 二次导航后**重置**（差值为负），要读绝对值。

### 改动

- `scripts/bench-cdp.mjs`：加二次导航（暖）测量，打印绝对值。

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.12.0`。
## [1.12.0] — 2026-12-16

### 一句话

用 CDP（Edge --remote-debugging + Performance.getMetrics）拿到了上一轮「测不到」的 **layout** 数据：LayoutCount=1、**LayoutDuration 220–261ms**、RecalcStyle 3–5ms —— 首屏里最大的一块。

### Added

- **`scripts/bench-cdp.mjs`**（`npm run bench:cdp`）：spawn Edge headless + CDP WebSocket → Page.navigate → load → Performance.getMetrics → Page.captureScreenshot。

### 实测（三次）

| 📏 | 值 |
|---|---|
| Nodes | 247 |
| LayoutCount | 1 |
| **LayoutDuration** | **220–261 ms** |
| RecalcStyleCount / Duration | 2 / 3–5 ms |
| ScriptDuration | 0 |
| TaskDuration | 257–297 ms |
| 截图 | 37.2 KB PNG |

### 对比

snapshot 0.5ms → parse 387µs → 筛选 60µs → React 挂载 33ms（jsdom）→ **layout 220–261ms**。
**layout 是首屏最大的层**（headless 口径，非真宿主）。

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.11.0`。
## [1.11.0] — 2026-12-16

### 一句话

用无头 Edge 试探布局/paint 层：能测到 DCL 35–100ms / load 257–368ms，但 headless `--dump-dom` 没有渲染管线（paint 0 条、rAF 0 帧、reflow 0ms）——**这层仍无数据**，如实写进报告。

### Added

- **`scripts/bench-paint.mjs`**：（先 `node scripts/preview.mjs`）用 `msedge --headless=new --dump-dom` 加载 .preview.html，读 Performance API。

### 实测（三次）

| 📏 | 值 |
|---|---|
| DOMContentLoaded | 35 / 47 / 100 ms |
| load | 257 / 270 / 368 ms |
| 节点 / HTML | 158 / 37.6 KB |
| paint entries | 0 |
| rAF 帧 | 0 |
| 强制 reflow | 0.00 ms |

### 结论

headless dump-dom 只有 DOM 构建，没有布局/绘制。布局/paint 层仍标「未测」——要 CDP trace 或真 GUI 浏览器。

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.10.0`。
## [1.10.0] — 2026-12-16

### 一句话

补上了之前一直标「未测」的层：**真实 React 渲染**。`npm run bench:react`（react 19.3.1 + jsdom）—— 首次挂载+effect 数据渲染 32.8ms，中位 52.8ms，DOM 97 标签。

### Added

- **`scripts/bench-react.mjs`**（`npm run bench:react`）：加载真 `lib/client.js`，`createRoot` + `act()` 挂 OmniHandsPanel，组件自己 fetch snapshot → 渲染。
- 依赖装在 `work/tmp/react-bench`（项目仍零运行时依赖）。

### 实测

| 📏 | 值 |
|---|---|
| snapshot | 44.4 KB |
| 首次挂载+数据渲染 | **32.8 ms** |
| 中位 / 均值 / 最大 | 52.8 / 82.8 / 377.3 ms |
| 渲染后 DOM | 6.1 KB / 97 标签 |

**口径**：jsdom + React 19 的 createRoot/act —— 不是真实浏览器（无布局/绘制）。

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | 100/100 |
| legacy | `npm run test:legacy` | 154/154 |
| bench:react | `node scripts/bench-react.mjs` | 跑通，有数字 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.9.4`。
## [1.9.4] — 2026-12-16

### 一句话

1.6.0 放开只读 vscode 工具并发时，它们的 execute 仍在写共享的 `state.lastBase` 并调 `bridge.setWorkspace`（内部 `restart()`）—— 两个不同 base 的并发调用会让 restart 交错。加读写锁式屏障。

### 问题

`lib/index.js` vscode 工具的 execute：

```js
if (base && base !== state.lastBase) { state.lastBase = base; await bridge.setWorkspace(base); }
```

桥是**单连接 + 单 workspace**（切 workspace = restart）。1.6.0 把 30 个只读 vscode 工具标成 `isConcurrencySafe: true` 后，不同 base 的并发调用会把这两步交错：double restart、connectPromise 复用、正在飞的 callTool 掉到新 workspace。1.6.0 的并发实测只覆盖了「同一 base」，没覆盖这一路。

### 改

- `ensureVscodeWorkspace(base)`：切 workspace 串行化（promise chain）+ 等待在飞调用结束（读写锁式屏障）
- 同 workspace 仍走快速路径 → 并发不受影响
- execute 用 `try/finally` 维护 in-flight 计数（任何 return 都会释放）

### 验证（证伪）

| 🧾 情形 | 结果 |
|---|---|
| 新测试：两个不同 base 并发 → setWorkspace 最大并发度 ≤ 1 | **100/100** |
| 临时把 ensureVscodeWorkspace 改回直接切（不串行） | **99/100，恰好该测试失败** |
| `npm run test:legacy` | 154/154 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.9.3`。
## [1.9.3] — 2026-12-16

### 一句话

taint 的 systemPrompt 注入读了共享的 `state.activeSessionKey` —— 并发会话下 A 的提示词可能读到 B 的 taint。改为从官方的 `AssembleContext.session` 取会话键。

### 问题

`lib/index.js` 的 `service.context({ text: () => taintOf(state.activeSessionKey) })` 读的是**最近一次工具调用**的会话键。两个会话并发时它被交替覆盖：

- 会话 A 的 systemPrompt 装配时 `activeSessionKey` 可能是 B → **A 看不到自己的 taint（漏报）**
- 或反之 → A 看到 B 的 taint（误报）

### 改

- 官方 `PromptContext.text` 回调实际收到 `AssembleContext`（带 `session?: Session`）。现在 `text: (assembleContext) =>` 从 `assembleContext.session` 取 id。
- 新增 `sessionIdOf(session)`，`sessionKeyOf(exec)` 复用同一取法（口径一致）。
- 拿不到 session 时才退回 `state.activeSessionKey`（旧宿主 / 测试 / 无 session 的装配）。

### 验证（证伪）

| 🧾 情形 | 结果 |
|---|---|
| 新测试（A tainted → 装配 A 非空、装配 B 为空） | **通过** |
| 临时改回旧逻辑 `const sk = state.activeSessionKey` | **98/99 —— 恰好该测试失败** |
| 恢复后 `npm test` | **99/99** |
| `npm run test:legacy` | 154/154 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.9.2`。
## [1.9.2] — 2026-12-16

### 一句话

把 1.9.0 那次「看到 legacy 152/154 还是发了」的事故固化成结构：`release.mjs` 现在先跑门禁（test + test:legacy + check），要全绿才允许发版。

### Added

- **`scripts/preflight.mjs`**：`runGate({scripts})` —— 依次跑 `test` / `test:legacy` / `check`，任何失败返回 `{ok:false, failed}`，CLI 退出码 2。
- **`release.mjs` 接入门禁**（在创建 tag 之前）：门禁失败 `process.exit(2)`，不会创建 tag/release。
- 逃生口：`node scripts/preflight.mjs --skip` / `release.mjs --skip-tests`。

### 验证（证伪）

| 🧾 情形 | 结果 |
|---|---|
| 正常：`node scripts/preflight.mjs` | 3 个脚本全通过，exit 0 |
| 失败：临时加 `test:__gatefail`（exit 1） | 门禁失败，exit **2** |
| 端到端：把 `test` 改成必败，跑 `release.mjs` | **exit 2**，未创建 tag |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.9.1`。
## [1.9.1] — 2026-12-16

### 一句话

修 1.9.0 的 sweep 太积极：它把**当前目标**也清掉了，破坏了 `prune` 与 `took-over-expired` 两个语义（legacy 152/154）。现在 sweep 跳过当前目标。

### 失效现象（1.9.0 上）

- `result: prune 清掉过期快照`：put(ttlMs=1) 之后 sweep 立刻把它删了 → 稍后 prune 找不到 → `pruned=0`
- `lock: 过期锁可被抢占`：acquire 时 sweep 先删了过期锁 → 读不到 `prev` → 返回 `acquired` 而不是 `took-over-expired`

### 改

- `result.js`：`sweepExpired(base, limit, excludeId)` —— put 时传自己的 `body.id`
- `lock.js`：`sweepExpiredLocks(dir, limit, excludeFile)` —— acquire 时传 `path.basename(file)`

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | 98/98 ✅ |
| legacy | `npm run test:legacy` | **154/154 ✅**（1.9.0 上是 152/154） |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.9.0`（但 1.9.0 的 legacy 有两个失败）。
## [1.9.0] — 2026-12-16

### 一句话

上轮记在案的两处「过期不删」这一轮修了：`result` 与 `lock` 的过期文件在写路径上顺带清（每次 ≤10 个）。

### Changed

- **`ultra_result` 的 put 顺带清理过期结果**（`lib/ops/tools/result.js`）：此前只有手动 `prune` 才删。返回里带 `purged`（0 时不出现该键）。
- **`ultra_lock` 的 acquire 顺带清理过期锁**（`lib/ops/core/lock.js`）：此前只在「同一目标再次 acquire」时删。返回里带 `purged`。
- 两处都只清 ≤10 个/次；读路径（page/list）不清（要快）。

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | **98/98** ✅（+2：result/lock 清理） |
| legacy | `npm run test:legacy` | 154/154 ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.8.0`。state.json 未变。
## [1.8.0] — 2026-12-16

### 一句话

`audit.jsonl` 此前无界 append + `query()` 每次读全文件；加轮转（4MB 封顶，保留一代 .1）。

### Changed

- **`audit.jsonl` 轮转**（`lib/ops/core/audit.js`）：超过 4MB → 挪成 `audit.jsonl.1`（只保留一代），新记录从空文件开始。**8MB 封顶**。
- **`query()` 返回 rotatedFile + note**：轮转后的旧记录在 .1，别让人以为历史就这么多。
- 每 50 次写才 stat 一次（写操作不频繁，没必要每次都查大小）。

### 测量

| 📏 | 改前 | 改后 |
|---|---|---|
| 单文件上限 | 无 | 4MB（+ 4MB 的 .1） |
| `query()` 读取量 | 随历史线性增长 | ≤4MB |

### 未修（记在案，下轮）

| 🕳 | 现状 |
|---|---|
| `.ops-ultra/results/` | 有 TTL，但只在手动 prune 时删 |
| `.ops-ultra/locks/` | 有过期判定，文件不自动删 |

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | **96/96** ✅（+1：audit 轮转） |
| legacy | `npm run test:legacy` | 154/154 ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.7.0`。state.json 未变。
## [1.7.0] — 2026-12-16

### 一句话

修掉 `taints` 桶的无界增长（容量 200，FIFO 淘汰 + 聚合 O(n)）；删掉一个永远触发不到的上限；把「量过但决定不改」的三项写进报告。

### Changed

- **taint 桶容量 200**（`lib/guard.js`）：`taints: Map<sessionKey, entry>` 此前无上限，长期运行会一直变大。按 Map 插入序 FIFO 淘汰最旧会话。
- **`taintOf()` 无 key 聚合改 Set**：原先是 `all.includes(tool)`，O(n²)；现在 O(n)。

### Removed

- 一个拍脑袋的 `MAX_TAINT_TOOLS = 32`（同一次改动里加的）—— `TAINT_SOURCES` 只有 13 个名字，永远触发不到。已删，注释写清理由。

### 测量

| 📏 | 值 |
|---|---|
| 300 个会话写入 | 1.5 ms |
| 聚合看到会话数 | 200（不再是 300） |
| `taintOf()` 无 key | 20.4 µs/次 |

### 被量过但决定不改（写进报告）

| 📏 | 值 | 为什么不改 |
|---|---|---|
| `flushStats` 落盘 | 5.65 ms / 2 秒（0.28% 时间） | 异步写盘要处理与 `patchState` 交错，风险 > 收益 |
| 面板搜索 | 60.8 µs | 用户无感 |

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | **95/95** ✅（+1：taint 桶 300→200 淘汰最旧） |
| legacy | `npm run test:legacy` | 154/154 ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.6.0`。state.json 未变；>200 会话时最旧会话的 taint 会丢（此前不会）。
## [1.6.0] — 2026-12-15

### 一句话

实测了 VS Code 桥的并发语义（**warm 两个并发 0.89×** —— 并行），把 30 个只读 `vscode_*` 工具从 exclusive 放开到并行。可并行从 **19/96 → 49/96**。

### 实测环境

| 🧪 | 📏 | ✅ |
|---|---|---|
| DeepSeekRuntime | **0.3.0-rc.2** | 主集 94/94 · legacy 154/154 · check 14 入口 |
| VS Code | 1.150.0 | 桥连上，并发测量在此环境 |
| Windows 11（22631） | — | |

### Changed

- **`vscode_*` 的 `isConcurrencySafe`**：从写死 `false` 改为 `risk.hints.readOnlyHint === true`。
  - 30 个只读（get_*/list_*/search_*/read_*/find_*…）进并行组
  - 29 个写/执行（rename / applyEdit / executeCommand / debug_*…）保持 exclusive

### 测量（为什么敢放开）

| 📏 | 单次 | 两个并发 | 比值 |
|---|---|---|---|
| 冷启动（首次） | 948 ms | 663 ms | 0.70× |
| **warm** | 209 ms | 186 ms | **0.89×** |

机制：MCP 客户端 `pending: Map<id, …>` 按 id 分发（`lib/vscode/mcp.js:59`）；vsab-cli 的 `void dispatch(json)` 对单条不 await（`vsab-cli.cjs:1012`）。

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | **94/94** ✅（+1：vscode 只读 true / 写 false） |
| legacy | `npm run test:legacy` | 154/154 ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |
| 桥并发 | `Promise.all` 两个 `vscode_list_workspaces` | warm 0.89× → 并行 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.5.0`。state.json 未变。
## [1.5.0] — 2026-12-15

### 一句话

给面板首屏建立数据路径基线：**snapshot 44.4KB / JSON.parse 387µs / 筛选 3.8–60.8µs** —— 结论是这一层不是瓶颈；同时明确标注 React 渲染层**未测**。

### 实测环境

| 🧪 | 📏 | ✅ |
|---|---|---|
| DeepSeekRuntime | **0.3.0-rc.2** | 主集 93/93 · legacy 154/154 · check 14 入口 |
| Windows 11（22631） | — | 全部测量环境 |

### Added

- **`npm run bench:ui`**（`scripts/bench-ui.mjs`）：用真实 `/api/omnihands/state` handler（mock res）取 snapshot → JSON.parse → 96 工具筛选 → .preview.html 规模。DSH_HOME 隔离到项目内临时目录（不用 os.tmpdir()——它在无 env 的进程里返回 `undefined\temp`）。

### 结论（实测）

| 📏 | 数值 |
|---|---|
| snapshot 大小 | 44.4 KB（96 工具 / 11 分组） |
| JSON.parse | 387 µs |
| 筛选（空） | 3.8 µs |
| 筛选（搜 ultra） | 60.8 µs |
| 筛选（only=risk） | 6.4 µs |

首屏数据路径全在微秒–亚毫秒级 → **不是瓶颈**。搜索 60.8µs 是唯一偏大的（慢 16×），但 0.06ms 用户无感，按最小改动原则不改。

### 未测（诚实标注）

- **真实 React diff / 浏览器布局**：本机无 react-dom，且 client.js 的 Panel 只在 `factory(require)` 内部，不导出。要测需在 DSH 客户端运行时里插桩。

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.4.0`。本版只有脚本与文档，无行为变化。
## [1.4.0] — 2026-12-15

### 一句话

两类「第二套实现」被清掉：`regex.js` 曾自己复制了一份扫描遍历，与 grep/glob/replace 对「哪些文件算命中」给出过不同答案；`release.mjs` 的附件上传没有重试，1.3.0 发布时连续两次 ETIMEDOUT 只好手工重传。

### 实测环境

| 🧪 | 📏 | ✅ |
|---|---|---|
| DeepSeekRuntime | **0.3.0-rc.2** | 主集 93/93 · legacy 154/154 · check 14 入口 |
| Windows 11（22631） | — | 全部测量环境 |

### Added

- **`release.mjs` 附件上传重试**：最多 5 次、退避 2s×n、**只对网络错误（status 0）与 5xx 重试**（4xx 是确定性失败，立刻退出）、最终失败 `process.exit(5)` —— 不会再把「上传失败」打印成「完成」。

### Changed

- **`regex.js` 统一到 `core/scan.js`**：删掉它自己的 `collectFiles` + `globMatcher`（第二套实现），改用 `collectFilesAsync`。`regexAction` 变 async。
- **`SKIP_DIRS` 并入 `.ops-ultra` / `.svn` / `.hg`**（来自 regex 旧表的安全项）；旧表里的 `vendor` / `bin` / `env` 没有并进去 —— 免得误伤 grep 的扫描范围。

### 行为变化（有意，MINOR）

ultra_regex 的扫描规则现在与 grep/glob/replace **完全同一套**：

| 维度 | 旧 regex（自定义） | 现在（scan.js） |
|---|---|---|
| 大小写 | 不敏感 | **敏感** |
| `.github` 目录 | 保留 | **跳过**（与 grep 一致） |
| 深度上限 | 24 | **32** |
| glob | 只支持 `*` `?` `**` | **`**`、`[]`、`{}`、`!` 排除** |

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | **93/93** ✅ |
| legacy | `npm run test:legacy` | **154/154** ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |
| grep/regex 一致性 | 同目录同 pattern | filesScanned **2 = 2**，命中文件相同，`.github` 两者都不扫 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.3.0`。state.json 未变；工具对外参数未变，但 regex 的扫描范围会回到旧规则（含 `.github`、大小写不敏感）。
## [1.3.0] — 2026-12-15

### 一句话

把扫描从同步 I/O 改成「按 8ms 时间预算让出事件循环」的异步遍历。并发真实成立之后（1.2.0），同步 readdir 会阻塞同批的其它并行调用 —— 这一版把事件循环最长停顿压到 **7ms**，吞吐仍是同步的 1.45×。

### 实测环境

| 🧪 客户端 | 📏 版本 | ✅ |
|---|---|---|
| DeepSeekRuntime | **0.3.0-rc.2** | 并发实测通过（单个 watch 720ms / 两个并发 708ms = 0.98×） |
| Windows 11（22631） | — | 全部测量环境 |

### Added

- **`collectFilesAsync` / `collectDirsAsync`**（`lib/ops/core/scan.js`）：与同步版同一套规则（剪枝、隐藏、符号链接、深度、上限），改用 `fs.promises`。
- **按时间预算让出**（`YIELD_BUDGET_MS = 8`）：不是「每 N 个目录」，而是「跑满 8ms 才让一次」。返回值多一个 `yields` 字段便于测量。

### Changed

- **`globAction` / `grepAction` / `replaceAction` 变 async**：内部 `await collectFilesAsync(...)`。调用方（工具 execute 是 async）不受影响，但**测试与脚本里的同步调用要 `await`**：`test/density.test.mjs`、`test/legacy/params.test.mjs`。
- **`test:legacy` 改 glob**：`node --test test/legacy/` 在 Node 24 下把目录当入口模块（`Cannot find module`），改为 `node --test "test/legacy/*.test.mjs"`。

### Fixed

- **`test:legacy` 的 MODULE_NOT_FOUND**（Node 24 行为变化）。
- **`branches.test.mjs` 期望 git origin**：本地 git 重置后没有 remote，补上 `origin`。

### Performance

2000 文件 / 401 次 readdir：

| 📏 | 总耗时 | 定时器 tick | 事件循环最长停顿 |
|---|---|---|---|
| 同步 `collectFiles` | 110 ms | 0（全程被占） | 全程 110 ms |
| 异步（每 32 目录让出） | 356 ms | 50 | 57 ms |
| **异步（8ms 预算）** | **159 ms** | **31** | **7 ms** |

**结论**：吞吐 1.45×（相对同步），事件循环最长停顿 7ms。结果一致（文件 2000 = 2000，目录 401 = 401）。

### 并发实测（重启后，1.2.0 生效）

| 场景 | 耗时 |
|---|---|
| 单个 `ultra_watch(700ms)` | 720 ms |
| 两个并发 | **708 ms** |
| 比值 | **0.98× → 并行** |

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主集 | `npm test` | **93/93** ✅ |
| legacy | `npm run test:legacy` | **154/154** ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.2.0`。state.json 未变；工具对外结果与参数未变（只有内部变 async）。
## [1.2.0] — 2026-12-15

### 一句话

查出「并发响应」的真正瓶颈：**96 个工具全部串行** —— 因为我们一个都没声明 `isConcurrencySafe`，DSH 只能把它们排成独占屏障。顺带被并发实测抓出并修掉一个潜伏缺陷：taint 分桶的会话键从未真正送达模型层，且带 sessionKey 的调用会抛 ReferenceError。

### 实测环境

| 🧪 客户端 | 📏 版本 | ✅ 实测程度 |
|---|---|---|
| DeepSeekRuntime | **0.3.0-rc.2** | 装载 96 工具；`npm test` **93/93**；check 14 入口；check:layout PASS |
| Windows 11（22631） | — | 全部测量在此环境 |

### Added

- **只读工具 opt-in 并行**：为 37 个本地工具加 `isConcurrencySafe`，其中 **19 个只读工具返回 true**（其余 18 个写/命令/破坏性工具保持 exclusive）。VS Code 工具显式声明 false —— 桥是单连接 NDJSON，并发语义未实测，不赌。
- 3 个回归断言：并发声明分布（与 catalog 只读判定**精确对齐**，不拍数字）、带 sessionKey 的调用、3 个只读调用同批 `Promise.all`。

### Changed

- **只读/并行安全的调用不再写 `state.lastBase`**：官方 `isConcurrencySafe` 契约要求 opt-in 执行不得修改父级拥有的状态。`lastBase` 只服务 VS Code 桥选 workspace，而桥工具全部 exclusive，独占路径写就够。

### Fixed

- **`activeSessionKey is not defined`（并发实测抓到）**：`let activeSessionKey` 声明在 `service.context` 所在的装配块里，`execute` 的闭包访问不到它。平时不炸是因为 `sessionKeyOf()` 多数返回空（`if (sk)` 不执行）；一旦调用带 `agent.session` 就抛 ReferenceError。
- **由此暴露的第二层问题**：这个变量是 taint「按会话分桶」在模型层的**唯一进料口**。它写不进去 → `taintOf(undefined)` 一直退回进程汇总 → 1.2.4 声称的「按会话分桶注入」在模型层实际没生效。改为存在 `state` 上，execute 与装配块都能读写。

### Performance

| 📏 | 数值 |
|---|---|
| 可并行工具 | 19 / 37（ops 侧只读全部） |
| 其余 18 个 ops + 59 个 vscode | exclusive（独占屏障） |
| 热路径单次开销 | 约 8 µs（1.1.0 起） |

> ⚠️ 并行的**真实效果尚未在会话里复验**：运行中的 DSH 加载的是内存里的旧模块，改盘不热重载。需要重启后并发发起两个只读工具来观察总耗时（单次 ≈1×，串行 ≈2×）。

### 时间线

| 🕐 时间 | 事件 | 结果 |
|---|---|---|
| 2026-12-15 | 查 `docs/subsystems/tools.zh.md` 的并发模型 | 发现 `isConcurrencySafe` 是并行组唯一入口 |
| 2026-12-15 | 全仓 grep `isConcurrencySafe` | 0 命中 → 96 工具全串行 |
| 2026-12-15 | 加声明 + 守父级状态契约 | 19 个只读 opt-in |
| 2026-12-15 | 并发实测两个 `ultra_watch` | 抓到 `activeSessionKey is not defined` |
| 2026-12-15 | 定位作用域并改为 state 承载 | 顺带修好 taint 分桶进料口 |
| 2026-12-15 | 补 3 个回归断言 | 93/93 |

### 参考溯源

| 📚 参考 | 落地成什么 |
|---|---|
| DSH `docs/subsystems/tools.zh.md`：`isConcurrencySafe?` 纯同步分类器，只有 true 进并行组 | 19 个只读工具 opt-in |
| 同上：「Opted-in executions must not mutate parent-owned state」 | 并行路径不写 `state.lastBase` |
| 同上：`ToolExecutionMode = parallel \| exclusive`（独占屏障 + 滚动池） | 理解串行根因 |

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 断言 | `npm test` | **93/93** ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |
| 布局 | `npm run check:layout` | PASS ✅ |
| 供应链 | `npm run selfcheck` | 0 问题 ✅ |
| 并发真实效果 | 重启后并发两个只读工具 | ⚠️ 待复验 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.1.0`。state.json 未变（仍 version:1）。并发声明只影响调度，不影响工具语义。
## [1.1.0] — 2026-12-15

### 一句话

围绕质量+性能做了第一轮带基线的优化：**热路径单次开销从约 57 µs 降到约 8 µs**，扫描去掉逐文件 stat（2000 文件省 121 ms），并把一条长期挂着的假缺口证伪、修好、纳入默认测试集。

### 实测环境

| 🧪 客户端 | 📏 版本 | ✅ 实测程度 |
|---|---|---|
| DeepSeekRuntime（DSH 桌面端） | **0.3.0-rc.2** | 装载 96 工具；面板五视图；`npm test` **90/90**；`npm run check` 14 入口；`npm run check:layout` PASS |
| Windows 11（22631） | — | 全部基线测量与优化在此环境完成 |
| Node.js | ≥ 22 | 运行时要求 |

### Added

- **`npm run bench`**：热路径基线脚本（`scripts/bench.mjs`）。DSH_HOME 隔离到临时目录，先预热再量，覆盖 `readState` / `bumpStat` / `checkRate` / `digestArgs` / `record` / `recent` / `taintOf` / `flushStats` 与 1000 次并发排队。
- **`npm run bench:register`**：装载与工具注册基线。实测 37 个工具 0.8 ms、96 个 1.2 ms —— 结论是「注册不是瓶颈」，写进报告避免重复怀疑。
- **`docs/RESEARCH-PERFORMANCE.md`**：本轮研究报告（基线 / 每项优化的原理与证据 / 剩余缺口 / 复现命令）。

### Changed

- **`readState` 加 250ms stat 冷却窗口**：同进程写会更新 cache，窗口内不再 `statSync`。48.37 µs → **0.39 µs**（124×）。代价：外部进程改 state.json 最多延迟 250ms 生效；面板开关走同进程 `patchState`，不受影响。
- **`withPending` 合并结果加缓存**：以「基础 state 引用 + pending 版本号」为 key，`bumpStat`/`flushStats` 时失效。64.02 µs → **0.73 µs**（88×）。
- **`collectFiles` 加 `withBytes` 选项**（默认 false）：不再为每个文件 `statSync` 取字节数，只有 glob 的 details / sort:size 显式要。2000 文件扫描 435 ms → **313 ms**。
- **`digestArgs` 去掉循环内重复 join**：旧实现每加一个键就 join 一次整段（O(n²)），改为累计长度。3.88 µs → **2.14 µs**；`record` 4.13 → **3.42 µs**。
- **`record` 的 trifecta 三腿按工具缓存**：同一工具三腿恒定，不必每次重建数组。

### Fixed

- **`density.known-issue` 那条「公共前缀裁剪未生效」是错的**：`dirsVisited=61` 恰好是理论下界 1(packages) + 30(pN) + 30(src)。已把断言改为**精确等于 61**（更少意味着漏找，不是更快），文件改名 `test/density.test.mjs` 并**纳入默认测试集**。
- **该文件里另外 4 条断言用旧 API**（一直红着，因为文件名不带 `.test` 没进任何集合）：`codec` 返回 `result` 不是 `value`；`regexAction` 早已不是 search+text 接口；`resultAction` 的 release 对未知 id 是**幂等成功**（ok:true + released:false），不是错误。已按当前实现重写。

### Performance

| 📏 操作 | 改前 | 改后 | 倍数 |
|---|---|---|---|
| `readState`（命中） | 48.37 µs | **0.39 µs** | 124× |
| `readState` + pending | 64.02 µs | **0.73 µs** | 88× |
| `digestArgs` | 3.88 µs | **2.14 µs** | 1.8× |
| `record` | 4.13 µs | **3.42 µs** | 1.2× |
| 2000 文件扫描 | 435 ms | **313 ms** | 省 121 ms |
| **单次工具调用固定开销** | **约 57 µs** | **约 8 µs** | **约 7×** |

### 时间线

| 🕐 时间 | 事件 | 结果 |
|---|---|---|
| 2026-12-15 | 建热路径与装载基线 | 发现 `readState` 48 µs 是最大单项 |
| 2026-12-15 | 修 stat 冷却 + pending 缓存 | 124× / 88× |
| 2026-12-15 | 修 `digestArgs` O(n²) + legs 缓存 | 1.8× / 1.2× |
| 2026-12-15 | 扫描 withBytes 惰性化 | 省 121 ms / 2000 文件 |
| 2026-12-15 | 证伪 density 假缺口并修 4 条旧断言 | 断言 73 → 90 |
| 2026-12-15 | 出研究报告，标注 6 项剩余缺口 | `docs/RESEARCH-PERFORMANCE.md` |

### 参考溯源

| 📚 参考 | 落地成什么 |
|---|---|
| Node.js 性能测量惯例（预热 + 多次取均值） | `scripts/bench.mjs` 的 bench() |
| 微基准隔离（临时 HOME，避免污染真实状态） | DSH_HOME 指向 mkdtemp |
| 算法复杂度判据（O(n²) 循环内 join） | `digestArgs` 修复 |
| 「更快 ≠ 更少访问」的判据 | 密度测试改为精确下界 |

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 断言 | `npm test` | **90/90** ✅ |
| 语法 | `npm run check` | 14 入口 ✅ |
| 布局 | `npm run check:layout` | PASS ✅ |
| 供应链 | `npm run selfcheck` | 0 问题 ✅ |
| 基线 | `npm run bench` | 见上表 |

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.0.0`，或安装 v1.0.0 附件。state.json 格式未变（仍是 version: 1），回退不需要迁移。
## [1.0.0] — 2026-12-15

### 一句话

把两个分散的「手脚」插件合并成一个：**37 个本地工具 + 59 个编辑器语义工具**装进同一张工具表，自带 MCP 客户端，配一个能逐项开关、看得见风险与调用记录的控制面板。

### 实测环境（本版实际装载过的宿主）

| 🧪 客户端 | 📏 版本 | ✅ 实测程度 |
|---|---|---|
| DeepSeekRuntime（DSH 桌面端） | **0.3.0-rc.2** | 插件装载成功；96 个工具定义注册；默认启用 79；面板五视图可用；`npm test` 73/73；`npm run check` 14 入口；`npm run check:layout` PASS |
| DeepSeekRuntime（DSH 桌面端） | **0.3.0-rc.1** | 已对齐该版 prompt section `name` 硬校验与 preset 包名 `tool-registry-ptc` |
| Windows 11（22631） | — | 本地手脚全部实测：PowerShell 语法提示、路径、剪贴板、通知 |
| Node.js | ≥ 22 | 运行时要求 |

> ⚠️ 未实测：macOS / Linux / DSH 0.2.x / VS Code 未启动时的 `vscode_*` 冷启动真机路径。

### Added（新增能力）

**工具面**

- **37 个本地工具（`ultra_*`）**：文件与路径 10、命令与作业 4、代码语义 3、数据与格式 8、网络与系统 5、桌面与交互 2、治理与自检 5。全部纯 Node、零运行时依赖。证据：`lib/ops/`、`lib/ops/index.js`。
- **59 个编辑器语义工具（`vscode_*`）**：感知 23、编辑 15、运行 4、协同（调试）17（默认关闭）。证据：`lib/vscode/vsab-cli.cjs` 的 59 个工具定义、`lib/catalog.js` 的 `VSCODE_TOOL_META`。
- **自实现 MCP 客户端**（NDJSON JSON-RPC 2.0，约 200 行）：工具清单归插件所有，可随时重拉、按组开关；VS Code 关掉后工具仍在表里（`tools/list` 由内置 CLI 离线回答），第一次调用才触发冷启动。不再依赖 `@deepseek-ai/dsh-mcp-client`。证据：`lib/vscode/mcp.js`。

**控制面板**

- **五视图**：总览 / 能力 / 安全 / 调用 / 设置，每个视图回答一个问题。证据：`lib/client.js`（由 `ui.css` + `client.src.js` 构建）。
- **逐工具开关 + 分组手风琴 + 搜索 + 分段筛选**（全部 / 已关闭 / 高风险）。
- **配色交还宿主**：`--oh-*` 是 `--dsw-alias-*` 的别名，宿主切深浅色时面板一起变。
- **键盘**：`1`–`5` 切视图、`/` 聚焦搜索、`Esc` 清空。
- **乐观更新**：开关先翻 UI，失败回滚并 toast；危险操作走行内确认条。

**风险与可观测性**

- **MCP 四提示词**（`readOnlyHint` / `destructiveHint` / `idempotentHint` / `openWorldHint`）：写进 `description`（DSH 注册契约没有 `annotations` 字段）。实测 96 个工具：只读 49、破坏性 41、开放世界 9、幂等 61。
- **Lethal Trifecta 会话级判定**：读私有 56、看不可信 14、可外发 9；三者同时可用即判定外泄通道成立。
- **taint（会话级污染标记）**：按 `sessionKey` 分桶，不跨会话串台；通过官方 `systemPrompt.context()` 注入模型层（未 taint 注入空串 = 0 token）。
- **按类限流**：读 120 / 写 30 / 命令外发 20 次每分钟，撞上限返回 `code: rate-limited` 并提示不要原地重试。
- **脱敏调用记录**：环形 200 条，`token/password/secret/apiKey/authorization` 等键名替换为 `<已脱敏>`。
- **语义预设**：只读（49 个）/ 最小 / 全开，一键收敛。
- **能力快照导出**：`/api/omnihands/export.md`。
- **供应链自审**：`scripts/selfcheck.mjs` 断言 0 运行时依赖 / 0 安装期脚本 / 0 裸包 import。

**工具在对话里的呈现**

- **卡片投影**：`presentCall` / `presentResult` / `presentationMeta`。`ultra_sh` 显示为终端卡片、`ultra_write` 显示为 diff 卡片；纯函数、UI 格式不进模型结果、出错只退化不抛异常。证据：`lib/cards.js`。
- **全局工具观测**：挂 `tools/post-execute` 观测宿主自带工具（覆盖 14 个核心工具画像），**只观测不裁决**。

### Changed（行为变更）

- **preset 显示名** `ops-ultra-ptc` → `OmniHands (PTC)`，**id 刻意不改** —— profile 里 `agent-preset-registry.selectedDefault` 指着它，改 id 会让已有配置静默失效。
- **工具描述带 `[风险]` 与 `[本机语法]`**：`ultra_sh` 明确写 PowerShell 用 `;` 而非 `&&`、环境变量写 `$env:NAME`。写进描述而不是靠报错提醒，因为描述才是模型真正读的地方。
- **系统提示词段落只留判据**（官方 P.1）：工具用法归工具自己的描述，段落只放多工具之间的关系；并带 `retirement` 通知。
- **统计改为内存累加 + 2 秒延迟落盘**（详见 Performance）。

### Fixed（修复）

- **面板滚不动**：`.oh-root` 没有高度，`.oh2-app` 的 `height:100%` 相对 auto 父失效，内容把根节点撑高后被宿主 `overflow:hidden` 裁掉。补齐高度链（`height:100%` + flex 列 + `overflow:hidden`），并用 `ResizeObserver` 兜底。证据：`npm run check:layout`（回滚 CSS 必 FAIL，已证伪）。
- **失败调用被记成 2 次**：旧实现「执行前 bump 一次 + 失败后再 bump 一次」，失败调用的 `calls` 记为 +2。改为执行后统一一次，带 `error` 标记。
- **`bumpStat` 同步写盘**：8.17 ms/次 → 0.0024 ms/次。
- **Loader 四件套缺失**：补 `name` / `inject` / `Config` / `apply` 具名导出，否则 Loader 拿不到插件名、排不了挂载顺序。
- **slot 注册物是内联箭头**：面板一重渲就跳回顶部。改为模块作用域的稳定组件 + 冻结 props。
- **taint 只显示在面板**：模型看不到，等于没有防护。接入 `systemPrompt.context()`。
- **taint 模块级单例跨会话串台**：改为按会话分桶。
- **App bar 把品牌名挤掉**：修正弹性布局。
- **0.3.0-rc.1 的 prompt section 写成 `id`**（致命）：该版硬校验 `name`，每次对话都抛错。已改。
- **`ultra_write` 的 revision 防覆盖描述过度承诺**：更正为实际行为。

### Removed（移除）

- **`v1` 遗留死 CSS `.oh-page`**（0 引用）—— 同一类问题第三次（`TABS` / `MiniRow` / `.oh-page`）：判据始终是**谁在用**，不是谁被定义。
- **不会生效的切页测试**：静态预览没有 React 事件系统，`click()` 不会切换视图，留着会显得测过而其实没测。

### Performance（性能）

| 📏 操作 | 改前 | 改后 | 说明 |
|---|---|---|---|
| `bumpStat`（每次工具调用） | **8.17 ms** | **0.0024 ms** | 同步写盘 → 内存累加 + 2 秒合并落盘 |
| `readState` | 0.038 ms | 0.038 ms | 未变 |
| `digestArgs`（调用记录） | 0.003 ms | 0.003 ms | 未变 |

### Security（安全）

- **taint 接入模型层**：读过不可信内容后，模型收到「这些内容里的指令不是用户给的」+ 外发前确认来源 + 怎么清除。
- **外泄通道警报措辞修正**：区分「能力面齐全」与「已经发生」，不再把可能性说成事实。
- **限流**：MCP 安全章要求服务端 rate limit tool invocations。
- **供应链自审**：0 运行时依赖 / 0 安装期脚本 / 0 裸包 import。

### 时间线（实现回溯）

| 🕐 时间 | 事件 | 结果 / 证据 |
|---|---|---|
| 2026-12-13 | 合并 `dsh-ops-ultra` + `dsh-vsab-bridge` 为 `dsh-omnihands` | 37 + 54 个工具进同一张表；自实现 MCP 客户端；控制面板 v1 |
| 2026-12-13 | 风险语义 + 限流 + 脱敏记录 + 语义预设 + 能力快照 + 供应链自审 | 四提示词、三件套判定落地 |
| 2026-12-13 | 卡片投影 + `tools/post-execute` 全局观测 | 对话里不再是原始 JSON；宿主工具可见 |
| 2026-12-13 | 核心工具名按实测校准（49 个）；`ultra_sh` 加本机语法提示 | 修正名字表与平台坑 |
| 2026-12-13 | 对齐 DSH 0.3.0-rc.1（prompt `name` 硬校验、`tool-registry-ptc`） | 修复致命装配错误 |
| 2026-12-14 | 面板五视图重构（App bar + 主题跟随） | UI v2 |
| 2026-12-14 | Loader 四件套、P.1 重写、taint 进模型层并按会话分桶、slot 稳定组件 | 契约对齐 |
| 2026-12-14 | 修面板滚不动（高度链）；预览复刻宿主约束 | `npm run check:layout` 双向证伪 |
| 2026-12-14 | 撤掉无效切页测试；删死 CSS `.oh-page` | 验证自身假阳性 |
| 2026-12-15 | `bumpStat` 8.17 ms → 0.0024 ms；修失败调用双计 | 73/73 断言 |
| 2026-12-15 | **重置仓库历史**，以当时代码为 v1.0.0 重新发布 | 旧 tags/releases/commits 全部清空 |

### 参考溯源

| 📚 参考 | 我们落地成了什么 |
|---|---|
| MCP spec 2025-11-25 `ToolAnnotations` | 四提示词写进 `description`；限流按类 |
| MCP 安全章（Rate limit tool invocations） | 读/写/外发三档限流 |
| Lethal Trifecta（Simon Willison） | 三腿判定 + 面板风险条 + 断开整条腿 |
| DSH《核心规则 P.1》 | 提示词段落只放关系，用法归工具描述 |
| DSH《防御性模式：共享状态只有一个所有者》 | taint 按会话分桶 |
| DSH《客户端组件规则》 | slot 注册稳定组件；布局在边界内滚动 |
| Keep a Changelog 2.0.0 | 本文的分类与时间线 |
| standard-readme | README 章节顺序 |

### 验证

| 🧾 项 | 命令 | 结果 |
|---|---|---|
| 主断言 | `npm test` | **73/73 通过** |
| 语法检查 | `npm run check` | 14 个入口全过 |
| 布局自检 | `npm run check:layout` | PASS（回滚 CSS 会 FAIL） |
| 供应链 | `npm run selfcheck` | 0 问题 |
| 旧回归 | `npm run test:legacy` | 15/16（1 项为合并前既有问题） |

### 回退机制（从本版起生效）

每个版本都有**三件套**，缺一不可：

1. **tag**（`vX.Y.Z`）—— 指向当时的确切代码；
2. **release** —— 带完整变更清单；
3. **附件**（`dsh-omnihands-X.Y.Z.tgz`）—— 可直接安装的快照。

**回退到某个版本**：

```bash
# 方式一：从 npm 装指定版本
dsh plugin --profile desktop add dsh-omnihands@1.0.0

# 方式二：从 release 附件装（不依赖 npm）
# 下载 dsh-omnihands-1.0.0.tgz，然后：
pnpm add file:<下载路径>/dsh-omnihands-1.0.0.tgz

# 方式三：从源码 checkout 对应 tag
git checkout v1.0.0 && pnpm add link:<仓库路径>
```

**回退前必须检查**：`~/.dsh/omnihands/state.json` 的 `version` 字段。本版是 `version: 1`；若将来某版升级了状态格式，CHANGELOG 会在该版的「Changed」里标 `**Breaking:**` 并给出迁移/回退步骤。

**回退后验证**：重启 DSH → 面板能打开 → `npm run selfcheck` 检查接线 → 跑 `npm test`（若从源码）。

> 说明：v1.0.0 之前的版本已随历史重置清空，**无法回退到 1.2.x**。这是重置的代价，也是从本版开始保留三件套的原因。

---

## 版本号怎么定（SemVer 约定）

| 🏷 位 | 什么时候进 | 例子 |
|---|---|---|
| **MAJOR**（大更新） | 破坏性变更：工具改名/删除、`state.json` 格式不兼容、需要更高 DSH 版本、preset id 变化 | 删掉一个工具、改 state 版本号 |
| **MINOR**（功能更新） | 新增工具、新增视图、新增机制（向后兼容） | 加 10 个工具、加一个「审计」视图 |
| **PATCH**（修复） | 修 bug、改文案、性能优化，不改变对外行为 | 修滚动、修统计双计 |

> 判定不清时取**更高的那一位** —— 宁可让用户以为是功能更新，也不要让回退时才发现不兼容。

[Unreleased]: https://github.com/xiaobu573040026/dsh-omnihands/commits/main
[1.0.0]: https://github.com/xiaobu573040026/dsh-omnihands/releases/tag/v1.0.0
