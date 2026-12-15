## v1.1.0 —— 第一轮「质量 + 性能」迭代（有基线、有证伪）

### 实测环境

| 🧪 客户端 | 📏 版本 | ✅ 实测程度 |
|---|---|---|
| DeepSeekRuntime | **0.3.0-rc.2** | 装载 96 工具；面板五视图；`npm test` **90/90**；check 14 入口；check:layout PASS |
| Windows 11（22631） | — | 全部基线在此环境测得 |

### 性能（热路径）

| 📏 操作 | 改前 | 改后 | 倍数 |
|---|---|---|---|
| `readState`（命中） | 48.37 µs | **0.39 µs** | 124× |
| `readState` + pending | 64.02 µs | **0.73 µs** | 88× |
| `digestArgs` | 3.88 µs | **2.14 µs** | 1.8× |
| `record` | 4.13 µs | **3.42 µs** | 1.2× |
| 2000 文件扫描 | 435 ms | **313 ms** | 省 121 ms |
| **单次工具调用固定开销** | **约 57 µs** | **约 8 µs** | **约 7×** |

改法：`readState` 加 250ms stat 冷却窗口；`withPending` 合并结果加缓存；`digestArgs` 去掉循环内重复 join（O(n²)）；扫描加 `withBytes` 按需 stat。

### 质量

**证伪了一条长期挂着的「假缺口」**：旧的 `density.known-issue` 说 `dirsVisited=61` 是「公共前缀裁剪未生效」，期望 `<10`。实测 61 恰好是理论下界 `1(packages) + 30(pN) + 30(src)` —— 更少只能意味着**漏找**。已改为精确等于 61，文件移入默认测试集。

同一文件里另有 4 条断言用的是旧 API（一直红着，因为文件名不带 `.test` 没进任何集合）：`codec` 返回 `result` 不是 `value`、`regexAction` 已不是 search+text 接口、`release` 对未知 id 是幂等成功。已按当前实现重写。**断言 73 → 90。**

### 新增

- `npm run bench` / `npm run bench:register`：可复现基线脚本（DSH_HOME 隔离、先预热再量）
- `docs/RESEARCH-PERFORMANCE.md`：研究报告（基线 / 逐项证据 / **剩余缺口** / 复现命令）

### 回退

`dsh plugin --profile desktop add dsh-omnihands@1.0.0`。state.json 格式未变（仍 version:1），回退无需迁移。