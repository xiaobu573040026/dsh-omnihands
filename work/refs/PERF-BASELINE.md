# 性能基线（可复现）

- 生成方式：`node scripts/bench.mjs --json`（DSH_HOME 隔离）+ record 精确微基准（见 RESEARCH 第 88 节）
- 生成时间：2026-12-17（1.18.6）

## bench.mjs（热路径）

| 项 | 次数 | 每次 |
|---|---|---|
| readState（命中） | 5000 | 0.51 µs |
| bumpStat | 5000 | 0.43 µs |
| readState + pending 叠加 | 3000 | 0.53 µs |
| checkRate（只读类） | 5000 | 0.34 µs |
| checkRate（写类） | 3000 | 0.37 µs |
| digestArgs | 5000 | 2.19 µs |
| record（调用记录） | 5000 | 1.17–1.39 µs（环形缓冲后；旧 2.66） |
| recent(40) | 2000 | 0.31–0.35 µs（旧 0.51） |
| noteExecution（taint 记录） | 5000 | 0.51 µs |
| taintOf | 5000 | 0.52 µs |
| bumpStat × 1000（并发排队） | 1000 | 1.76 µs |
| 2000 文件扫描（sync） | 10 | 10424 µs |
| 2000 文件扫描（async, 让出事件循环） | 10 | 13844 µs |
| safeTool 固定开销（stub） | 3000 | 2.89 µs |
| flushStats（一次落盘） | 1 | 2918 µs |

## record 精确微基准（50000 次，3 轮）

- 旧（push + splice(0,n)）：3.815 / 5.287 / 5.037 µs/op（中位 5.04）
- 新（环形缓冲）：2.158 / 1.679 / 1.523 µs/op（中位 1.68）→ 约 -67%
- micro-bench（splice vs ring 裸操作）：0.37–0.48 µs/op vs 0.017–0.022 µs/op

## 注意
- bench 单次运行噪声大（record 在旧实现下也量到过 1.45µs）——对比必须多次取中位，或直接跑 5 万次微基准。
