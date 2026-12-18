# ANCHORS — OmniHands

### A-001 卡片正文时有时无 = summaryOf 参数命中与否（1.18.0）
- 触发词：卡片正文 / 工具卡片 / 时有时无 / summaryOf / content 空
- 事实：`lib/cards.js` 的 summaryOf 只看 9 个字段（action/op/mode/method/language/pattern/command/query/glob），未命中返回 undefined → presentCallOf generic 分支 content 变空 → 卡片只剩标题；1.18.0 加兜底（path/file/cwd/to/out/db/target → paths[0]/files[0] → 任意短字符串 → 键名枚举）并保证 content 永不为空。
- 关联锚点：A-002
- 文件：lib/cards.js:42 summaryOf；test/omnihands.test.mjs 卡片摘要 3 条；docs/RESEARCH-PERFORMANCE.md 第 82 节
- 反证条件：若某次调用带了 command 仍无正文，则 summaryOf 不是唯一原因（应查宿主卡片渲染）。

### A-002 已排除的四个插件（不改）
- 触发词：卡片正文 / 渲染 / dsh-cursor-ui / dsh-better-sidebar / dsh-free-search / dsh-toolbox
- 事实：dsh-cursor-ui（38-think-auto/39-step-auto 只切 aria-expanded + scrollTo）、dsh-better-sidebar（只读宿主汇总）、dsh-free-search、dsh-toolbox 均不写工具卡片正文。
- 关联锚点：A-001
- 文件：无（排除结论）
- 反证条件：若在这些插件源码里找到 textContent / removeChild / display:none 写工具卡片正文，则排除结论作废。
### A-003 测试里的「恢复现场」必须进 finally（1.18.1）
- 触发词：测试副作用 / 剪贴板 / finally / 污染用户环境 / 硬编码解释器
- 事实：`test/ops-tools-more.test.mjs` desk 测试把恢复剪贴板写在断言之后、不在 finally → 中间断言失败时用户剪贴板被测试文本覆盖；同文件硬编码 `python` 导致只有 python3/py 的机器整条测试误红。已修：恢复进 finally、python 先探测，并加结构守卫测试。
- 关联锚点：A-001
- 文件：test/ops-tools-more.test.mjs:852 desk 测试；test/omnihands.test.mjs 结构守卫
- 反证条件：若 restore 仍在 try/finally 之外或 python 仍是字面量，则修复被回退。
### A-004 零覆盖的接线段：webServer 注入 / 注册 / dispose（1.18.2）
- 触发词：覆盖率 / webServer / 路由注册 / dispose / 接线段
- 事实：`lib/index.js:413-447` 的 ctx.inject(["webServer"]) 段此前零覆盖；mock sctx.effect 与 webServer.register 即可整段测（注册 10 条、cleanup 全部 dispose）。1.18.2 补测后覆盖率 行 85.46 / 函数 81.50 / 分支 66.85。
- 关联锚点：A-003
- 文件：test/omnihands.test.mjs webServer 测试；lib/index.js:413-447
- 反证条件：若 routes 数 ≠ 10 或 dispose 未全部调用，则该测试应红。
### A-005 发版脚本瞬时失败重试（1.18.3）
- 触发词：sync / exit 2 / blob 上传失败 / 瞬时失败 / 发版重跑
- 事实：sync.mjs 此前读 head/树失败直接 exit 2、blob 上传只对 403/429 重试 → 5xx/超时会跳过该文件后 exit 2。1.18.3 加 transient(status) 判定 + apiGet 读重试 3 次 + blob 非限速重试 3 次。
- 关联锚点：A-004
- 文件：scripts/sync.mjs；test/omnihands.test.mjs 守卫
- 反证条件：若还原旧 sync.mjs 守卫仍过，则重试分支不存在。
### A-006 核心防护（限流门控）也要有测试（1.18.4）
- 触发词：限流 / rate-limited / checkRate / limits / 门控零覆盖
- 事实：`checkRate` 与 `rate-limited` 分支此前零测试覆盖；limits 来自 readState().limits，测试从未设置。1.18.4 补 2 条测试（checkRate 直接 + opsTool 路径，patchState 设 limits.read=1），index.js 行覆盖 89.38→90.80。
- 关联锚点：A-004
- 文件：test/omnihands.test.mjs 限流测试；lib/guard.js:100；lib/index.js:183-192
- 反证条件：若 if (!rate.ok) 改 if (false) 测试仍过，则门控测试无效。
### A-007 sync 写请求也要重试（tree/commit/ref，1.18.4）
- 触发词：sync / ENOTFOUND / 建树失败 / exit 1 / 写请求重试
- 事实：1.18.4 发版第一次 sync 在 `POST /git/trees` 遇 ENOTFOUND → treeFor throw → exit 1；1.18.3 只给 GET 与 blob 上传加了重试。新增 apiRetry 对 tree/commits/ref 三个幂等写请求重试 3 次（1000ms 递增）。
- 关联锚点：A-005
- 文件：scripts/sync.mjs apiRetry；test/omnihands.test.mjs 守卫
- 反证条件：若还原旧 sync.mjs 守卫仍过，则写请求重试不存在。
### A-008 发版链路三段都要同款重试（1.18.5）
- 触发词：release.mjs / tag 创建 / release 创建 / 422 already_exists / 重试
- 事实：1.18.3/1.18.4 只给 sync.mjs 加了重试；release.mjs 只有附件上传有重试。1.18.5 给 tag/release 的读写加 apiRetry，建 release 422 时回读一次 GET。
- 关联锚点：A-007
- 文件：scripts/release.mjs apiRetry；test/omnihands.test.mjs 守卫
- 反证条件：若还原旧 release.mjs 守卫仍过，则重试不存在。
### A-009 bench 单次数字有噪声，对比要取中位或大样本（1.18.6）
- 触发词：bench / 性能对比 / 噪声 / record / splice / 环形缓冲
- 事实：bench.mjs 单次跑 record 量到 2.66µs（新实现下 1.17–1.39），但旧实现单次也能量到 1.45µs —— 单次不可信。改 50000 次微基准 3 轮取中位：旧 5.04µs → 新 1.68µs（-67%）。裸 splice vs ring 20 倍。
- 关联锚点：A-001
- 文件：work/refs/PERF-BASELINE.md；lib/history.js 环形缓冲
- 反证条件：若多次运行中位不显著，则该优化无收益。
### A-010 观测钩子是「静默失效」型缺口（1.18.7）
- 触发词：post-execute / 观测钩子 / recordCall kind core / tool-aborted / vscode 限流
- 事实：`tools/post-execute` 观测钩子零覆盖（坏掉没有任何报错）。1.18.7 补测试：核心工具被 recordCall(kind=core)、ultra_ 不重复记录、原样返回上游 decision；opsTool tool-aborted；vscodeTool rate-limited。index.js 行覆盖 90.80→91.50。
- 关联锚点：A-006
- 文件：test/omnihands.test.mjs 3 条新测试；lib/index.js:388-407
- 反证条件：若把条件改 if(false) 测试仍过，则测试无效。
### A-011 门禁本身也要有守卫；import scripts 会改变覆盖率口径（1.18.8）
- 触发词：preflight / 门禁清单 / DEFAULT_GATE_SCRIPTS / 覆盖率口径 / scripts 纳入统计
- 事实：preflight.mjs 此前零测试。1.18.8 加 4 条测试（清单 5 关 + 长度；runGate 失败/成功路径；CLI exit 2）。副作用：测试 import scripts/preflight.mjs 后该文件进入覆盖率统计（行 100% / 函数 71.43%），整体函数覆盖 81.76→81.65 是口径变化。
- 关联锚点：A-010
- 文件：scripts/preflight.mjs；test/omnihands.test.mjs 4 条门禁测试
- 反证条件：若删 selfcheck 后门禁清单测试仍过，则守卫无效。
### A-012 门禁脚本里的硬编码路径 = 换机器就崩（1.18.9）
- 触发词：selfcheck / 硬编码路径 / C:\Users\ / profile / 换机器
- 事实：selfcheck.mjs 写死 C:\Users\SGY666\.dsh\profiles\desktop → 别的机器 readFileSync ENOENT 崩（preflight 第 5 关）。1.18.9 改 DSH_HOME/os.homedir() 推导 + hasProfile 跳过。
- 关联锚点：A-011
- 文件：scripts/selfcheck.mjs:7-20
- 反证条件：若旧版在无该用户路径时仍 exit 0，则缺口不成立。
### A-013 关工具要真的注销（unregister 路径，1.18.10）
- 触发词：unregister / 关工具 / registry / disposer / setTool false
- 事实：unregister 分支（index.js:138-145）此前零覆盖。1.18.10 经真实 /mutate 路由验证：setTool false → disposer 被调用、registry 移除。index.js 行 91.50→93.98。
- 关联锚点：A-010
- 文件：test/omnihands.test.mjs 关工具测试；lib/index.js:138-145
- 反证条件：若 syncOpsTools 不调用 unregister 测试仍过，则测试无效。
### A-014 配置项「存了」不等于「生效」（1.18.11）
- 触发词：getWorkspace / vscode.workspace / /state 快照 / 配置分支
- 事实：getWorkspace 的 state.vscode.workspace 分支（index.js:105-109）此前零覆盖。1.18.11 测试：patchState 设 workspace → /state 快照的 value.vscode.workspace 等于配置值。
- 关联锚点：A-013
- 文件：test/omnihands.test.mjs getWorkspace 测试；lib/index.js:104-110
- 反证条件：若去掉 configured 分支测试仍过，则测试无效。
### A-015 并发测试下 PowerShell 查询会超时（1.18.11）
- 触发词：ultra_proc / 超时 / flaky / 38s / listWindows / 20s
- 事实：1.18.11 发版门禁里 ultra_proc 测试失败（38.6s）—— listWindows 快路径超时 20s，并发测试（6 文件并行）下 PowerShell 冷启动超时 → ok:false。已把快路径超时提到 45s（与 full 一致）。复跑 2 次 188/188。
- 关联锚点：A-009
- 文件：lib/ops/tools/proc.js listWindows；test/ops-tools-more.test.mjs ultra_proc
- 反证条件：若提高超时后仍偶发失败，则不是超时而是查询本身失败。
### A-016 测试里的时间余量与平台命令（1.18.12）
- 触发词：flaky / 时间余量 / ping -n / 跨平台 / watch stopOnFirst
- 事实：ops-tools-more 的 watch 阈值 2500ms（3s 窗口）在并发下偶发失败 → 放宽到 2900；ping -n 6 是 Windows 专属 → 平台三元（win32 ping / 其它 sleep）。
- 关联锚点：A-015
- 文件：test/ops-tools-more.test.mjs:490,782
- 反证条件：若非 Windows 上该测试仍失败，则还有其它平台耦合。
### A-017 时间阈值 flaky 源一次扫干净（1.18.13）
- 触发词：flaky / 时间阈值 / ms < / env-fix / UNC / SMB
- 事实：三次踩坑同模式（1.18.11 ultra_proc 20s 超时、1.18.12 watch 2500ms 阈值、1.18.13 env-fix 5000ms）。全扫 `ms < N` 只剩 env-fix 一条，已改 15000。
- 关联锚点：A-016
- 文件：test/legacy/env-fix.test.mjs:51
- 反证条件：若再出现时间阈值类 flaky，说明还有未扫到的。
### A-018 面板每个按钮背后都是一个 op（1.18.14）
- 触发词：applyOps / preset / setVscode / setUi / setWorkspace / setSpawnMode / bridge.js 覆盖
- 事实：applyOps 只测过 4 个 op；preset/setVscode/setUi/setWorkspace/setSpawnMode 零覆盖。1.18.14 走真实 /mutate 路由补测 5 个 op → bridge.js 行 77.56→85.37。
- 关联锚点：A-013
- 文件：test/omnihands.test.mjs applyOps 测试；lib/bridge.js:188-237
- 反证条件：若禁用 setUi 分支测试仍过，则测试无效。
### A-019 路由 handler 也要测（1.18.15）
- 触发词：export.md / history / history/clear / taint/reset / 路由 handler
- 事实：bridge.js 四条路由 handler 此前零覆盖。1.18.15 一条测试走真实路由（export.md 200+text/markdown、history 读、clear、taint reset session）。bridge.js 行 85.37→89.51。
- 关联锚点：A-018
- 文件：test/omnihands.test.mjs 控制面板路由测试；lib/bridge.js:346-393
- 反证条件：若 export.md 置空测试仍过，则测试无效。
### A-020 测试夹具给空数组 = 分组从未被真实验证（1.18.16）
- 触发词：bridge.tools / 空数组 / 快照映射 / vscode surface
- 事实：此前所有测试 mock bridge.tools 都是 [] → snapshot 的 vscode 工具映射（97-108）零覆盖。1.18.16 给 1 个 get_diagnostics → /state 快照含 vscode_get_diagnostics；顺带覆盖 reconnect/refresh 路由。bridge.js 行 89.51→94.88。
- 关联锚点：A-019
- 文件：test/omnihands.test.mjs vscode 路由测试；lib/bridge.js:97-108,314-330
- 反证条件：若 bridge.tools 非空时快照仍无工具，则映射坏了。
### A-021 修过的坑要留测试：%NAME% 展开与 blocked（1.18.17）
- 触发词：exec / %NAME% / cmd 展开 / blocked / A-275
- 事实：exec.js 的 quoteArg blocked 与 %NAME% 间接传递零覆盖。1.18.17 测：a%PATH%b 原样到达（不展开）、a%PATH% b blocked 报错、空文件名不抛。exec.js 行 91.95→98.85。
- 关联锚点：A-019
- 文件：test/omnihands.test.mjs exec 测试；lib/ops/core/exec.js:90-131
- 反证条件：若禁用 blocked 测试仍过，则测试无效。
### A-022 覆盖率到 100% 才算「这个文件没有未知分支」（1.18.18）
- 触发词：GBK 回退 / decode:auto / exec.js 100% / 最后两行
- 事实：exec.js 的 GBK 回退（46-47）是最后两行未覆盖。1.18.18 测 0xC4 0xE3 → 「你」；默认 utf8 是替换字符。exec.js 行 100% / 分支 100%。
- 关联锚点：A-021
- 文件：test/omnihands.test.mjs decode:auto 测试；lib/ops/core/exec.js:44-48
- 反证条件：若去掉 GBK 回退测试仍过，则测试无效。
### A-023 容错 catch 也要有测试（1.18.19）
- 触发词：容错 / catch / 路由注册失败 / 观测失败 / decision
- 事实：index.js 的 webServer 注册失败 catch 与 post-execute 观测失败 catch 零覆盖。1.18.19 测：register 第 1 次抛错其余 9 条仍注册；exec.name getter 抛错仍返回 decision。index.js 93.98→94.87。
- 关联锚点：A-010
- 文件：test/omnihands.test.mjs 两条容错测试；lib/index.js:401-404,440-442
- 反证条件：若 catch 改 throw 测试仍过，则测试无效。
### A-024 开关类逻辑要测「开」和「关」两个方向（1.18.20）
- 触发词：setVscodeTool / delete / 启用 / 禁用 / register 抛错
- 事实：setVscodeTool 只测过禁用（写 false），没测过启用（delete 键）；register 抛错 catch 也零覆盖。1.18.20 补齐。bridge 95.12、index 95.40。
- 关联锚点：A-018
- 文件：test/omnihands.test.mjs applyOps 测试 + register 抛错测试；lib/bridge.js:226；lib/index.js:131-133
- 反证条件：若破坏 delete/ catch 测试仍过，则测试无效。
### A-025 注册型 API 的 disposer 不是「用完就调」（1.18.21）
- 触发词：section() / disposer / 立即 dispose / 系统提示词段落 / 1.0.0 bug
- 事实：index.js 注册 service.section() 后立刻 dispose() → 段落被撤销；1.0.0（12-15）起「手脚：OmniHands」段落从未生效（103 条 system/message 只有 turn 1-7 含）。删该行修复。
- 关联锚点：A-010
- 文件：lib/index.js systemPrompt 段；test/omnihands.test.mjs section dispose 守卫
- 反证条件：若删除后段落仍不生效，则还有别的原因（如 admission/retirement）。
### A-026 重试次数是发版可靠性的直接参数（1.18.22）
- 触发词：ENOTFOUND / status 0 / apiRetry / 读 main 失败 / 重试次数
- 事实：1.18.21 发版 release 读 main 连续 3 次 status 0 后 exit（重跑成功）。1.18.22 把 release/sync 的 attempts 提到 5、退避改指数（封顶 8s）。
- 关联锚点：A-005
- 文件：scripts/release.mjs apiRetry；scripts/sync.mjs apiGet/apiRetry
- 反证条件：若 5 次指数退避后仍频繁 exit，则是网络层问题而非重试次数。
### A-027 安全加固的反向分支比放行分支更重要（1.18.23）
- 触发词：415 / guardPost / CSRF 加固 / text/plain 被拦 / 反向分支
- 事实：1.17.52 的 CSRF 加固（写操作必须 application/json）此前只测了「JSON 放行」，415 的拦截分支零覆盖；1.18.23 补测后 bridge.js 行 95.12→95.61。
- 关联锚点：A-015, A-020
- 文件：test/omnihands.test.mjs 的 bridge.js 剩余分支测试；lib/bridge.js 256-260
- 反证条件：若 415 断言在去掉 ct 判断后仍通过，则该断言测的是别的东西。
### A-028 找特定工具要按 name 精确比对（1.18.24）
- 触发词：vtools.find / output.render / OPS 通用 JSON render / 假失败
- 事实：`vtools.find(x => x.output?.render)` 会先匹配到 OPS 工具的通用 JSON 渲染（lib/ops/index.js 的 OUTPUT），不是 vscode_* 的「失败：<reason>」渲染 → 断言假失败。按 `x.name === "vscode_get_diagnostics"` 精确找。
- 关联锚点：A-010
- 文件：test/omnihands.test.mjs index.js 剩余分支测试；lib/index.js 80-94
- 反证条件：若按 name 找后 render 仍返回 JSON，则 vscodeTool 的 output 被覆盖了。
### A-029 宽松断言会被兜底逻辑掩盖（1.18.25）
- 触发词：证伪通过 / 断言太松 / 兜底掩盖 / paths 回退 / cards
- 事实：cards 测试用 `/a\.js/` 匹配，删掉 paths 回退后仍 PASS —— 因为「键名枚举」兜底输出 `paths ["C:/w/a.js",...]` 的 JSON 数组，正则也匹配。收紧为 `/^paths C:\/w\/a\.js$/` 后删回退 → FAIL。
- 关联锚点：A-025, A-028
- 文件：test/omnihands.test.mjs cards.js 剩余分支测试；lib/cards.js 68-70
- 反证条件：若精确断言下删回退仍不 FAIL，则该回退不是唯一路径。
### A-030 兜底 catch 的覆盖度 = 安全网的可靠性（1.18.26）
- 触发词：展示层 catch / 回放崩溃 / presentationMetaOf / presentResultFromMeta / taintLabel
- 事实：cards.js 四个 catch（141/174/198/210）与 guard.taintLabel（145-148）此前零覆盖；+2 测试后 cards.js 99.06、guard.js 100%。
- 关联锚点：A-027, A-029
- 文件：test/omnihands.test.mjs cards.js 四个 catch 测试；lib/cards.js 140-142 / 173-175 / 197-199 / 209-211
- 反证条件：若 catch 改成 rethrow 后测试仍 PASS，则测试没打到抛错点。
### A-031 100% 行覆盖的可达性：state.js（1.18.27）
- 触发词：state.js 100% / flushStats catch / 文件覆盖 100%
- 事实：state.js 最后未覆盖行 196-197（flushStats 的 catch）补齐后，state.js 行覆盖 100%。测试用子进程 + DSH_HOME 指向临时目录 + STATE_DIR 占成同名文件制造写盘失败。
- 关联锚点：A-030, A-027
- 文件：test/omnihands.test.mjs flushStats 写盘失败测试；lib/state.js 178-198
- 反证条件：若 catch 改 rethrow 后测试仍 PASS，则该测试没触发写盘失败。
### A-032 单测不能触发真实 connect（1.18.28）
- 触发词：VscodeBridge 构造 / connect 挂死 / 测试进程 450s / vsab-cli 子进程
- 事实：不注入 bridge 调 apply 会走 new VscodeBridge().connect() → 起 vsab-cli 子进程 → 测试进程挂住（单文件 450s 未退）。测试必须注入 mock bridge，或删掉该测试。
- 关联锚点：A-010, A-028
- 文件：test/omnihands.test.mjs；lib/vscode/mcp.js 72（spawn 不 unref）
- 反证条件：若注入 mock bridge 后测试仍挂，则挂因不在 connect。
### A-033 只读工具的并行加速比约 1.0×，并发标记买的是正确性不是吞吐（1.18.29）
- 触发词：并发加速比 / isConcurrencySafe 收益 / 并行没变快 / bench:concurrency
- 事实：6 个只读 ops 工具（glob/grep/files/stat/hash/codec）串行 111.27ms vs 并行 106–122ms，加速比 0.91–1.04×；并行结果与串行逐项一致。原因是耗时在同步 IO 与 CPU，Node 单线程下同步段无法并行。
- 推论：不要把「标了并行」当性能卖点；它的价值是无竞争的正确性隔离 + 等待型调用可以交错。判据应写「不劣化」而不是「必须更快」。
- 关联锚点：A-030, A-032
- 文件：scripts/bench-concurrency.mjs；docs/RESEARCH-PERFORMANCE.md 第 111 节
- 反证条件：若换成等待型工具（ultra_http 并发请求）仍测不出加速，则瓶颈判断错误。
### A-034 throwing getter 是覆盖「兜底 catch」的通用钩子（1.18.30）
- 触发词：未覆盖 catch / throwing getter / exec.agent / resolveBase 抛错 / 平台分支
- 事实：`Object.defineProperty(exec, "agent", { get() { throw new Error("boom") } })` 让 `resolveBase` 首行 `exec.agent.session` 就抛 —— 一条测试同时覆盖 199-202（lastBase catch）与 59-60（sessionKeyOf catch）；同一个 exec 走 vscode 工具覆盖 305-306。`Object.defineProperty(process, "platform", { value: "linux", configurable: true })`（finally 还原 descriptor）可覆盖平台分支（39）。
- 关联锚点：A-030, A-032
- 文件：test/omnihands.test.mjs（末尾三条）；lib/index.js 39/59-60/199-202/305-306
- 反证条件：若 throwing getter 在 Node 下不抛（被引擎吞），则覆盖不到 —— 实测 3 条证伪各 FAIL 1，确认有效。
### A-035 返回 {ok:false} 而不抛错的兜底 API，调用方必须检查返回值（1.18.31）
- 触发词：审计写失败 / record 返回值被丢弃 / 静默失败 / withAudit / 兜底 API
- 事实：`audit.record()` 在磁盘写失败时返回 `{ok:false, reason}` 而不抛错；`withAudit` 此前丢弃返回值 → 写操作照常返回 ok:true，审计线断了无信号。修复：`withAudit` 检查返回值，失败时在 result 上附 `auditError`（不改 result.ok）。
- 适用面：所有「返回 {ok:false} 而不是 throw」的兜底 API（audit.record、lock acquire、safeTool 等）。不检查返回值 = 把失败静默掉。
- 关联锚点：A-030（兜底 catch 覆盖度 = 安全网可靠性）
- 文件：lib/ops/tools/govern.js:33-60；lib/ops/core/audit.js:44-45；test/omnihands.test.mjs 末尾 2 条
- 反证条件：若 withAudit 的调用方（工具 execute）在上层已检查 auditError 则修复无意义 —— 实测没有，auditError 是唯一入口。
### A-036 缺口不必自省，「对照外部同类」是更快的发现路径（1.18.32）
- 触发词：上游对比 / 取长补短 / 社区超越 / 功能差距 / ULTRA-COMPARISON
- 事实：`ultra_diff` 只做文本行级的缺口，是靠读社区 `dsh-tool-diff` 的 README 发现的，不是读自己代码想出来的。自省容易漏「自己从没做过的事」；对照外部同类清单能直接列出「别人有、我没有」。
- 做法：先查上游是否还存在（`dsh-ops-ultra` GitHub 搜索 0 结果 = 已死，我们就是继承者），再把当前会话注入的工具面与本地源码逐项比对（37 vs 37 完全一致），最后只对社区逐项判「超越/持平/落后」。
- 关联锚点：A-030, A-035
- 文件：docs/UPSTREAM-COMPARISON-2026-12-18.md；lib/ops/tools/files.js diffJson()
- 反证条件：若某轮对照后发现「社区有的我们全有」，则该轮应转向自省审计（覆盖率/边界）而不是继续对照。
### A-037 worker / timer 上的 unref() 会让顶层 await 悬空（Node exit 13）（1.18.33）
- 触发词：exit code 13 / unsettled top-level await / unref / worker 没输出就退出
- 事实：`regex-runner.mjs` 第一版对 `new Worker(...)` 与 `setTimeout` 都调了 `unref()` → 进程在 promise settle 前直接退出，**exit 13 且零输出**。删掉两处 unref 后立刻正常（1 次修复即通过）。
- 判据：unref 的语义是「不阻止进程退出」。当被 unref 的对象正是**这次调用的主逻辑**时，主线会被掐断。要让宿主不被拖住，用 `terminate()` / `clearTimeout()`，不要用 unref。
- 关联锚点：A-032（没清理的子线程会挂住测试进程 —— 这条是反面：清理过头会让主逻辑提前死）
- 文件：lib/ops/core/regex-runner.mjs
- 反证条件：若某个场景确实需要 unref（后台任务、不阻塞退出），必须确认调用方**不 await** 它。

### A-038 子线程代码不计入主进程覆盖率 —— 逻辑主体要放主进程模块（1.18.33）
- 触发词：worker 覆盖率低 / 函数覆盖率下降 / 跨线程统计 / scanFiles
- 事实：`regex-worker.mjs` 在子线程执行，v8 coverage 在主进程统计 → 行覆盖 96.88% 但**函数覆盖 33.33%**，把整体函数覆盖率从 84.36 拉到 84.28。
- 处理：把逻辑主体 `scanFiles()` 搬进 `core/regex-core.mjs`（主进程可测，行 100%），worker 只剩 31 行薄壳。这不是为了刷数字——它同时消除「两份实现漂移」的风险。
- 关联锚点：A-031（100% 行覆盖可达性）、A-037
- 文件：lib/ops/core/regex-core.mjs、regex-worker.mjs
- 反证条件：若 worker 逻辑确实无法在主进程复现（例如必须在子线程内读 workerData），则只能接受该口径差异并**在文档里标明**，不能当退化。
### A-039 带超时的测试必须给「环境余量」，严格等值断言会变成间歇红（1.18.33）
- 触发词：门禁间歇失败 / 复跑就过 / 超时测试 flake / regex-worker-error
- 事实：`ultra_regex` 硬超时测试用 `timeoutMs: 1200` + `assert.equal(code, "regex-timeout")`，首次 5 门禁报红；复跑 3 次全绿。原因是负载高时 worker 线程还没起完就到了超时点，返回 `regex-worker-*` 而非 `regex-timeout`。
- 修正两件事：① 预算 1200 → 2500，给 worker 启动留余量；② 断言从「必须等于某个 code」改成「必须属于某一类（未在主进程执行）」，同时保留本质断言（总耗时远小于 ReDoS 的理论时间）。
- 判据：测试断言要钉住**机制**（有没有被隔离），不要钉住**某一个具体错误码**——后者是环境相关的实现细节。
- 关联锚点：A-032（线程清理）、A-037（unref 掐断主线）、A-038（子线程覆盖率）
- 文件：test/omnihands.test.mjs（ultra_regex 硬超时两条）
- 反证条件：若把预算提到 2500 后仍能复现红，则问题不在余量，而在 worker 根本没被启动（需查 runner）。
### A-040 asar 的 header 区按 4 字节对齐——偏移少 3 字节会读进上一个文件（1.18.34）
- 触发词：asar 解析失败 / Unexpected token } / 读到 \n}\n{ / app.asar 版本读不出
- 事实：`app.asar` 布局 = 12 字节 pickle 头 + 4 字节 header 长度 + header JSON + 数据区。header 长度 6068713 不是 4 的倍数，**数据区起点必须 `16 + Math.ceil(headerSize/4)*4`**（对齐到 6068716）。少了这 3 字节就会把上一个文件的尾巴读进 JSON，报 `Unexpected token '}'`。
- 判据：JSON 解析报错时**先看报错文本里露出的内容**——`\n}\n{` 这种就是「偏移偏小」的指纹，不是「文件不存在」。
- 关联锚点：A-032, A-041
- 文件：scripts/compat.mjs（detectDshVersion）
- 反证条件：若 headerSize 恰好是 4 的倍数，对齐与不对齐结果相同——那时这条锚点不提供区分度。

### A-041 任何自动化装载都必须 mock 掉外部连接（1.18.34，A-032 的重演）
- 触发词：compat 挂住 / 脚本 60s 被提升为后台 / apply 堵住 / vsab-cli 残留
- 事实：`compat.mjs` 第一版直接 `mod.apply(ctx, {})` → 真 `bridge.connect()` → 起 `vsab-cli.cjs` 子进程 → 脚本不退出，60 秒后被 pwsh 提升为后台 job。注入 `{ bridge: fakeBridge }` 后立即 3 秒结束。
- 判据：**装载型脚本（compat / selfcheck / bench）一律传 fake bridge**；只有明确的集成测试才真连，且必须自己负责收尾。
- 关联锚点：A-032（未清理子线程挂住测试进程）——两条是同一类问题的两个面：连接要么 mock，要么显式清理。
- 文件：scripts/compat.mjs（probeSeams 的 fakeBridge）
- 反证条件：若将来 apply 改成懒连接（首次 callTool 才 connect），则装载本身不会再挂——那时这条锚点只对「会触发连接的装载」有效。
### A-042 替身削太薄会走真实实现——mock 必须覆盖「所有会触发外部副作用的入口」（1.18.35）
- 触发词：测试全绿但进程不退 / npm test 卡在退出 / vsab-cli 残留 / fake bridge 变薄后变慢
- 事实：为提覆盖率把 `compat.mjs` 的 `fakeBridge` 从 7 个方法削成 `{tools: []}` 后，`connect`/`status`/`refreshTools` 缺失 → 插件 fallback 到 `new VscodeBridge()` → 真 spawn `vsab-cli` → 子进程持有 IPC，**230/230 全部通过但测试进程永不退出**。恢复完整 no-op 后 77 秒正常退出。
- 教训：**替身不是越薄越好。薄到缺失时，代码会走真实实现**——那比「多余的 no-op」危险得多。判据：凡会 spawn / connect / 打开 socket / 写磁盘的入口，替身必须提供 no-op。
- 关联锚点：A-032（未清理子线程）、A-041（装载必须 mock 外部连接）——三条是同一个问题的三个面：外部副作用要么 mock 掉，要么显式清理。
- 文件：scripts/compat.mjs（fakeBridge）
- 反证条件：若代码对 bridge 做「能力探测」（typeof bridge.connect === "function" 才调用），则缺失方法会安全跳过——那时这条不适用。

### A-043 Buffer.alloc(0xFFFFFFFF) 会真的申请 4 GiB——构造畸形输入时别用边界值（1.18.35）
- 触发词：测试挂死 / 机器突然变慢 / Buffer.alloc 分配 / 畸形头部构造
- 事实：为覆盖「headerSize 非法」分支，我在测试里写了 `buf.writeUInt32LE(0xFFFFFFFF, 12)`，随后 `Buffer.alloc(headerSize)` **真的去申请 4 GiB**——测试挂死十数分钟，整机内存被拖垮（后续 npm test 全部超时，我还误判为「测试变慢」）。
- 改法：声明 1 MiB（文件只有 16 字节）也能走到同一条「解析失败」分支。**构造畸形输入时，用「明显超出实际数据」的小值，不用类型边界值。**
- 关联锚点：A-040（asar 对齐）、A-044（管道缓冲假挂住）
- 文件：test/omnihands.test.mjs（compat：detectDshVersion 对畸形 asar 不抛）
- 反证条件：若被测代码在 alloc 前先校验 headerSize 上限，则边界值不会触发大分配——那时这条不适用。

### A-044 `| Select-String` 会憋住输出，造成「假挂住」（1.18.35）
- 触发词：测试看起来卡住 / 无输出 / promoted 后台 / 重复提交同一命令
- 事实：`npm test 2>&1 | Select-String -Pattern "ℹ pass"` 在测试结束前**不输出任何东西**（缓冲区），于是我把「正在正常跑」误判为「卡死」，**重复提交了三个 `npm test`** 互相抢 CPU，把 77 秒的活拖成十几分钟。
- 改法：长跑命令用 `*> 文件` 落盘（PowerShell 写 UTF-16LE，读时 `.toString("utf16le")`），配 `run_in_background` + `job_output`；判断「真卡」的判据是**文件字节数 30 秒零增长**，不是「我没看到输出」。
- 关联锚点：A-043（4GiB 分配导致的真慢）——两者叠加时极难分辨，先看字节增长再看进程 CPU。
- 文件：work/tmp/*.txt 落盘日志
- 反证条件：若命令本身用 `Tee-Object` 或 `--test-reporter` 实时刷新，管道不会憋住——那时这条不适用。
### A-045 带强副作用的脚本不能直接 import——会杀掉测试进程（1.18.36）
- 触发词：test at ...:1:1 文件级失败 / node --test 整文件挂 / import 脚本后什么都不输出 / process.exit 在 import 时触发
- 事实：`test` 里 `await import("../scripts/release.mjs")` → release.mjs 顶层 `if (!process.env.GH_TOKEN) process.exit(1)` → **整个 node --test 进程退出**，报错只有 `test at test\xxx.test.mjs:1:1`（看不出真因）。`node --check` 是干净的。
- 修法（两条路）：① 给入口加 `invokedDirectly` 守卫（preflight.mjs 的模式）；② **把纯判据抽到无副作用的独立模块**，脚本与测试共用（release-check.mjs 的做法，本次选的）。
- 判据：只要脚本顶层有 `process.exit` / 立即执行的门禁 / 网络请求，就别在测试里 import 它。
- 关联锚点：A-042（替身太薄走真实实现）——同一个主题：**副作用边界要在写测试之前划清**。
- 文件：scripts/release-check.mjs、test/omnihands.test.mjs
- 反证条件：若脚本顶层只在 `if (invokedDirectly)` 里执行，import 是安全的——那时这条不适用。

### A-046 发版必须自证产物：回读 release 断言 assets（1.18.36）
- 触发词：发布不完整 / release 没附件 / tag 有 release 有但下载没有 / 附件上传 ECONNRESET
- 事实：1.18.35 发版时附件上传中断，留下「tag+release 建好、附件缺失」的半成品；**脚本报了失败，但只有人去 GitHub 看才发现产物不全**。修法：发完回读 `GET releases/tags/<tag>`，断言 `assets` 含 tgz、`size>0`、`state==="uploaded"`，否则 exit 6。
- 附带事实：release.mjs **本来就幂等**——建 release 得 422 会回读已有 release，附件已存在会跳过；所以「失败 → 重跑」是安全的续传路径，脚本现在会把这条命令打印出来。
- 关联锚点：A-045（判据要抽成可 import 的纯模块）
- 文件：scripts/release.mjs（步骤 4）、scripts/release-check.mjs
- 反证条件：若 GitHub 的 assets 接口在「上传成功」后仍长期返回 state != uploaded（异步处理），这条会造成误报为不完整——实测上传后立即回读即为 uploaded。
### A-047 Windows 上跑 npm 必须绕开 .cmd——直接 execFileSync("npm.cmd") 是 EINVAL（1.18.37）
- 触发词：DEP0190 / shell 选项 / execFileSync npm / EINVAL .cmd / 门禁在别的机器跑不起来
- 事实（Windows 11 / Node 24 实测）：`execFileSync("npm.cmd", [...])` → **EINVAL**；`execFileSync("npm", [...])` → **ENOENT**；`execFileSync("npm", [...], {shell:true})` → 可用但告警 DEP0190；`execFileSync(process.execPath, ["<nodejs>/node_modules/npm/bin/npm-cli.js", ...])` → **可用且无告警**。
- 用法：`scripts/npm-run.mjs` 的 `npmCommand()` 返回 `{file, prefixArgs, shell}`；有 npm-cli.js 走免 shell，没有则**回退 shell:true**（宁可告警，不能让门禁跑不起来）。
- 关联锚点：A-045（脚本要可 import）——都属「运行时环境差异要显式建模」。
- 文件：scripts/npm-run.mjs、scripts/preflight.mjs、scripts/release.mjs
- 反证条件：若 Node 未来允许直接 exec .cmd（去掉 EINVAL 限制），则不需要这套绕行——那时这条可简化。

### A-048 源码守卫要剥掉注释再匹配，否则被自己的说明文字误报（1.18.37）
- 触发词：守卫测试误报 / doesNotMatch 失败但代码明明没改 / 注释里提到坏写法
- 事实：写「不得再出现 `shell: true`」的守卫时直接 `assert.doesNotMatch(src, /shell:\s*true/)`，结果**注释里那句「回退 shell: true」把自己扫中了**，测试立刻红。改成先 `l.replace(/\/\/.*$/, "")` 逐行剥注释再匹配。
- 判据：**守卫扫代码，不扫散文**。注释里出现"坏写法"的字面是正常的（那正是解释为什么不能这么写的地方）。
- 关联锚点：A-047
- 文件：test/omnihands.test.mjs（npm-run 源码守卫）
- 反证条件：若注释里刻意不写坏写法字面（改用代号），则无需剥注释——但那是迁就测试，不如修测试。
