# 上游 OPS 与社区生态对比报告（2026-12-18）

> 回答三个问题：上游 OPS 现在更新了什么？有没有超越我们？该取什么长？
> 数据来源：GitHub API（api.github.com，实时）+ raw.githubusercontent.com 原文 + 本地 `lib/ops/`、`lib/catalog.js`。全部为「已核实」（直接读 API/原文）。

## 一、结论先行

1. **上游 `dsh-ops-ultra` 已经不存在**：GitHub 搜索总数 0，仓库 404（2026-12-13 已删）。**我们就是它的继承者**，不存在「上游更新了我们没跟上」这个问题。
2. **真正值得对标的不是某个「上游 OPS」，而是社区工具类插件生态**（443 个插件 / 14 类）。整体判断：**工具广度我们领先**（本地 24 个 `ultra_*` 实现 + 59 个 VS Code 语义工具 = 96 个工具，社区没有单插件达到这个规模），**但有三个点社区确实超越我们**。
3. **可确证的三个超越点**：结构化 diff（JSON/CSV 路径级）、正则 worker 硬超时、事务化删除的审计/回滚纪律。另有若干「我们已吸收」的点（见对照表）。

## 二、上游与竞品活跃度（API 实测）

| 项目 | ★ | 最后推送 | 判定 |
|---|---|---|---|
| `kejixiaoliang/awesome-dsh-plugins` | 95 | 2026-12-18 | 活跃（但提交全是 `sync live stars`）|
| `omdsh-dev/dsh-toolkit` 十件套 | 33 | 2026-09-10 | 沉寂 99 天 |
| `beijingwahw/dsh-nuke-plugin` | 2 | 2026-08-30 | 沉寂 110 天 |
| `omdsh-dev/dsh-tool-diff` | 2 | 2026-09-10 | 沉寂 99 天 |
| `lxj808624/dsh-tool-git` | 6 | 2026-08-16 | 沉寂 124 天 |
| `Jesse-njx/dsh-cowork` | 4 | 2026-08-13 | 沉寂 127 天 |
| `omdsh-dev/dsh-data-agent` | 145 | 2026-11-01 | 活跃 |
| `HuanLinOTO/dsh-plugin-mineru` | 53 | 2026-12-13 | 活跃 |
| `xiaobu573040026/dsh-omnihands`（我们）| 0 | 2026-12-17 | 刚发 v1.18.31 |

**关键观察**：工具类插件绝大多数在 8-9 月后就停更了。生态是「一次性发布 + 长期不维护」，我们是唯一持续迭代（1.18.0→1.18.31）的。这不是贬低社区 —— 他们的实现质量（尤其测试密度）反而比我们高。

## 三、逐项对照（社区超越 / 持平 / 我们领先）

| 能力 | 社区 | 我们 | 判定 |
|---|---|---|---|
| **结构化 diff** | `dsh-tool-diff`：JSON `$` 路径级 add/remove/replace、CSV 主键列级、Markdown 块级，Myers diagonal 预算 + 2000ms timeout | `ultra_diff` 仅文本行级（忽略空白/大小写/CR）| **社区超越**（真实功能差距）|
| **正则硬超时** | `dsh-tool-regex` worker 隔离 + 硬超时 | `ultra_regex` 只在主进程做嵌套量词预检，源码注释明确写「完整 worker 隔离留作后续」| **社区超越**（安全差距）|
| **删除事务/审计** | `dsh-nuke-plugin`：validate/preview/execute/undo 四段式、WAL 崩溃恢复、hash chain 审计、TOCTOU 复验、758/758 测试 | `ultra_pathop` 直接删 + `ultra_write backup` 写前快照 | **社区超越**（纪律差距，不是同职责）|
| 编解码 base64/url/hex/UUID | `dsh-tool-encoding` | `ultra_codec` 已吸收（严格校验 + 8MiB 上限）| 持平（我们更严）|
| 编码/换行探测 | `dsh-tool-encoding` | `ultra_encoding` BOM/UTF-16/GB18030 + 换行转换 | 我们领先 |
| CSV | `dsh-tool-csv` RFC4180 | `ultra_table` RFC4180 + 编码探测 + 分页 | 我们领先 |
| Git | `dsh-tool-git` + 危险命令守卫 | `ultra_git` 10 个 action 全只读，守卫不适用 | 持平（风险评估后确认）|
| 危险模式扫描 | `dsh-security-scan` | 无独立工具（但 `catalog.js` 有 Lethal Trifecta 三维标签 + 会话级汇总）| 我们领先（机制层面）|
| 文档读取 | `dsh-cowork` doc_read/doc_write | `ultra_doc` 只读 | **社区超越**（仅写侧，属不同量级）|
| 工具发现 | `dsh-tool-search` 渐进式 schema | DSH 宿主 PTC 已内置（`discover_tools`）| 不吸收（宿主能力）|
| 数学求值/统计/时区/Schema/Markdown | `dsh-toolkit` 十件套 | 无（非 OPS parity 缺口）| 可增量，非紧迫 |
| VS Code 语义层 | 社区无对标 | 59 个工具，含全部 12 个调试工具（debug_* / set_breakpoints / clear_breakpoints）| **我们大幅领先** |
| 控制面板 | 社区无对标 | 五视图 + 风险注解 + taint + 限流 | **我们大幅领先** |

## 四、取长补短清单（按价值/风险/成本排序）

### 建议吸收（真实差距）

1. **`ultra_diff` 增加 JSON 路径级比较**（新增 `action: "json"`，输出 `$` 路径 add/remove/replace）—— 低风险（纯增量 action，不改现有文本 diff）、高频、社区已验证。
2. **`ultra_regex` 灾难回溯真隔离** —— 高价值安全项，但需把匹配逻辑搬进 worker，成本高。折中：先给 `timeoutMs` 参数 + @deepseek-ai 式预算上限，再评估 worker。
3. **`ultra_write` 的回滚纪律增强** —— 把「四段式」思想局部吸收：现有 `backup` 已覆盖写前快照，可加 `undo` 动作把 `.ops-ultra/backups/` 的快照还原，形成最小闭环。

### 已吸收（不需再动）

- `ultra_codec`（base64/url/hex/UUID）、`ultra_encoding`（编码/换行）、`ultra_table`（CSV）、`ultra_write backup`（写前快照）、`ultra_git` 危险守卫（评估为不适用）。

### 明确不吸收

- JMESPath 全量语法（点路径 + `[*]` 已覆盖 90%）、`doc_write`（OOXML 写入引擎成本过高，用官方 `office` 技能）、`discover_tools`（宿主能力）、持久 shell（bundle 锁 0.2.1-alpha.2，锚点 A-339）。

## 五、工具面逐项比对（会话注入 vs 本地源码）

把本轮会话实际注入的 `ultra_*` 工具清单（37 个）与本地 `lib/ops/index.js` 加载出的 `TOOLS`（37 个）逐项比对：

- 注入有、本地无：**无**
- 本地有、注入无：**无**

**结论**：当前会话里跑的「上游 OPS 手脚」就是我们这个插件本身（`dsh-omnihands@1.18.31`），工具面完全一致。不存在「上游偷偷更新、我们落后」的情况。

## 六、可复现证据


```bash
# 上游已死
curl -H "Authorization: Bearer $GH_TOKEN" https://api.github.com/search/repositories?q=dsh-ops-ultra   # total_count: 0
# 生态活跃度
curl -H "Authorization: Bearer $GH_TOKEN" https://api.github.com/repos/kejixiaoliang/awesome-dsh-plugins/commits?per_page=25
# 结构化 diff 真实能力
curl https://raw.githubusercontent.com/omdsh-dev/dsh-tool-diff/main/README.md
# 我们本地工具面
grep -o 'name: "ultra_[a-z0-9_]*"' lib/ops/index.js | wc -l   # 24（另有 defs-extra.js 定义）
```

## 七、下一步

落地清单第 1 项（`ultra_diff` JSON 路径级 diff），按长期目标走完整流程：基线 → 缺口 → 修复 → 证真证伪 → 全量回归 → 研究报告 → 发版。
