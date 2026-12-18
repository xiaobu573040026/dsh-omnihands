# TIMELINE — OmniHands

2026-12-17 11:10 [决定] 修卡片正文「时有时无」→ 定位到 lib/cards.js summaryOf 未命中 9 字段时返回 undefined；加兜底 + content 永不为空（1.18.0）→ 全量 171/171，证伪旧版 2 FAIL。
2026-12-17 11:10 [决定] 排除 dsh-cursor-ui / dsh-better-sidebar / dsh-free-search / dsh-toolbox → 均不写卡片正文，范围不扩散。
2026-12-17 11:20 [决定] 修测试健壮性 → 剪贴板恢复移进 finally（真实副作用：失败时污染用户剪贴板）、python 探测（环境耦合）→ 172/172，证伪旧文件 1 FAIL。
2026-12-17 11:40 [决定] 补 webServer 路由注册测试 + legacy python 探测 → 173/173，覆盖率行 85.46（↑0.31），证伪两条（只注册5条 FAIL；无python skip）。
2026-12-17 11:50 [决定] 给 sync.mjs 加瞬时失败重试 → 174/174，证伪旧版守卫 FAIL；发版时顺带实测 sync 成功。
2026-12-17 11:40 [决定] 补限流门控测试（checkRate 零覆盖）→ 176/176，index.js 行覆盖 89.38→90.80，证伪 if(false) 时 FAIL。
2026-12-17 11:55 [决定] 1.18.4 发版首次 sync 遇 POST /git/trees ENOTFOUND → exit 1 → 加 apiRetry 写请求重试 → 重试后 sync exit 0，release 一次过（附件 ECONNRESET 自动重试成功）。
2026-12-17 12:05 [决定] 给 release.mjs 的 tag/release 请求加重试 → 177/177，证伪旧版守卫 FAIL。
2026-12-17 12:20 [决定] 性能维度首量：bench 全表 → record 2.66µs 偏高 → 环形缓冲 → 精确微基准 5.04→1.68µs；发现单次 bench 噪声大，改用多次中位。
2026-12-17 12:30 [决定] 补 post-execute 观测钩子 + tool-aborted + vscode 限流测试 → 181/181，index.js 91.50；证伪两处 if(false) → 2 FAIL。
2026-12-17 12:40 [决定] 给 preflight 门禁加 4 条测试 → 185/185；发现 import scripts 改变覆盖率口径（函数 81.76→81.65），如实记录并更新基线。
2026-12-17 12:50 [决定] selfcheck 去硬编码（DSH_HOME 推导 + hasProfile 跳过）→ 186/186；证伪旧版 ENOENT 崩 exit 1。
2026-12-17 13:00 [决定] 补 unregister 路径测试（真实 /mutate 路由）→ 187/187，index.js 93.98；证伪不注销 → FAIL。
2026-12-17 13:10 [决定] 补 getWorkspace 配置分支测试（/state 快照可见）→ 188/188，index.js 函数 67.33→68.87；证伪去掉分支 → FAIL。
2026-12-17 13:20 [决定] 1.18.11 首次发版门禁 ultra_proc 超时失败（38.6s）→ listWindows 快路径 20s→45s → 复跑 2 次 188/188 → 发版成功。
2026-12-17 13:30 [决定] 修两处测试健壮性（watch 阈值 2900、ping 跨平台）→ 189/189；证伪旧文件守卫 FAIL。
2026-12-17 13:40 [决定] 扫完最后一处时间阈值（env-fix 5000→15000）→ 190/190；证伪旧文件守卫 FAIL。
2026-12-17 13:50 [决定] 补 applyOps 五个 op 测试 → 191/191，bridge.js 77.56→85.37；证伪 setUi 禁用 → FAIL。
2026-12-17 14:00 [决定] 补控制面板四路由测试 → 192/192，bridge.js 85.37→89.51；证伪 export.md 置空 → FAIL。
2026-12-17 14:10 [决定] 补 vscode 路由与快照映射测试（mock bridge.tools 非空）→ 193/193，bridge.js 89.51→94.88；证伪去 refreshTools 调用 → FAIL。
2026-12-17 14:20 [决定] 补 exec blocked/%NAME%/spawn catch 测试 → 194/194，exec.js 91.95→98.85；证伪禁 blocked → FAIL。
2026-12-17 14:30 [决定] 补 exec GBK 回退测试 → 195/195，exec.js 行 100%；证伪去 GBK 回退 → FAIL。
2026-12-17 14:40 [决定] 补两处容错 catch 测试 → 197/197，index.js 93.98→94.87；证伪 catch 改 throw → 2 FAIL。
2026-12-17 14:50 [决定] 补 setVscodeTool delete 分支与 register catch 测试 → 198/198，bridge 95.12 / index 95.40；证伪 2 FAIL。
2026-12-17 15:00 [决定] 发现并修复：section 注册后立即 dispose → 系统提示词段落自 1.0.0 起未生效（会话记录 turn 1-7 之后消失）；删该行 → 200/200。
2026-12-17 15:20 [决定] 1.18.21 发版实测 3 次 ENOTFOUND → release/sync 重试改 5 次 + 指数退避；证伪 attempts=3 守卫 FAIL。
2026-12-17 15:40 [决定] 补测 bridge.js 剩余分支（415/export 500/open-state-dir），两条证伪均 FAIL；201/201。
2026-12-17 16:10 [决定] 补测 index.js 剩余分支（sessionIdOf catch / VSCODE_OUTPUT.render / resolveBase catch），两条证伪 FAIL；202/202。
2026-12-17 16:40 [决定] 补测 cards.js 剩余分支；证伪发现宽松断言被兜底掩盖 → 收紧断言后删回退 FAIL；203/203。
2026-12-17 17:10 [决定] 补测 cards 四个 catch + taintLabel；两条证伪都 FAIL；205/205；cards.js 99.06、guard.js 100%。
2026-12-17 17:40 [决定] 补测 state.js flushStats catch；state.js 行覆盖 100%；206/206。
2026-12-17 20:20 [决定] 补测 index.js 410-411；发现「不注入 bridge」测试真 connect 挂死 450s → 删该测试；207/207；index.js 97.54。
2026-12-18 01:05 [决定] 新增 bench:concurrency 并发基线 → 并行结果与串行一致（正确性成立），加速比 0.91–1.04×（吞吐收益不成立）→ 推翻「并行=更快」的默认预期，断言改为不劣化。bench:all 7/7。
2026-12-18 01:20 [决定] throwing exec.agent getter + defineProperty(process.platform) 覆盖 index.js 39/59-60/199-202/305-306 → 3 条证伪各 FAIL 1 → 还原 PASS；210/210；index.js 99.12；三处 catch 证伪均生效。
2026-12-18 01:35 [决定] 修 withAudit 丢弃 audit.record() 返回值导致审计写失败静默；加 auditError 字段 + 2 条测试 → 审计写失败现可见；audit.js 行覆盖 100%；212/212；行 87.37。
2026-12-19 00:54 [决定] 对照社区发现 ultra_diff 缺 JSON 路径级 → 新增 diffJson()（四条边界）+ 2 条测试 → 三处证伪各 FAIL 1 还原 PASS；214/214；行 87.45 / 函数 84.36；此前已确认上游 dsh-ops-ultra 已死、会话注入 37 工具与本地完全一致。
2026-12-19 01:40 [决定] ultra_regex 灾难性回溯上 worker 硬超时 → 实测 (a+)+$ 1534ms 被杀；证伪（关隔离）进程卡死 45s 被强杀 → 证明隔离真生效；期间抓到 unref 导致 exit 13（A-037）与子线程覆盖率盲区（A-038）；219/219；行 87.74。
2026-12-19 01:55 [决定] 首轮门禁红、复跑全绿 → 定位为超时测试无环境余量（1200ms 下 worker 起不来会回 regex-worker-*）→ 预算提到 2500ms + code 断言改为类别断言；连跑 3 次 219/219、门禁 5/5 全过。记 A-039。
2026-12-19 03:30 [决定] DSH 升 rc.4，实测 7 接缝全过（装载96/1.4ms、7工具端到端、systemPrompt 注入可见、10 路由）；新增 compat 脚本做第 6 关门禁；踩到 asar 4 字节对齐（A-040）与 apply 真连挂住（A-041）；门禁 5→6 显式登记；219/219、6 关全绿。
2026-12-19 05:45 [决定] 给 compat 门禁补 11 条测试并改造为可测结构（main 返回结果/可注入候选），新增 API 依赖面输出；证伪三处全中；踩到 4GiB alloc（A-043）、替身太薄走真实实现（A-042）、管道缓冲假挂住（A-044）；230/230、行87.98/分支70.01/函数84.35 三项超基线；6 关全绿。
2026-12-19 06:28 [决定] 1.18.35 附件上传中断暴露「发版无自校验」；新增 scripts/release-check.mjs 纯判据 + release.mjs 发完回读断言（exit 6 + 幂等续传提示）；踩到「强副作用脚本不可 import → 杀测试进程」（A-045）；232/232、行88.00/分支70.04/函数84.40。
2026-12-19 06:40 [决定] 消除 DEP0190：实测 EINVAL/ENOENT/shell/免shell 四种调用，确认 Windows 必需 shell 除非走 npm-cli.js；新增 npm-run.mjs（带回退）+ 源码守卫（剥注释后匹配）；234/234、行88.03/分支70.05/函数84.44、门禁无 DEP0190。
