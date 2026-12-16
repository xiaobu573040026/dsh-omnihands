// 性能基线：量热路径，不量业务。每次改动前后都跑它，数字才能对比。
//
// 为什么单独一个文件：性能回归最容易发生在「顺手加一行」的地方（比如统计、
// 日志、脱敏），而这些都不是功能。没有基线时，只能靠感觉说「好像变慢了」。
//
// 用法：node scripts/bench.mjs [--json]      （DSH_HOME 自动隔离到临时目录）
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";

const HOME = mkdtempSync(path.join(tmpdir(), "omnihands-bench-"));
process.env.DSH_HOME = HOME;

const state = await import("../lib/state.js");
const guard = await import("../lib/guard.js");
const history = await import("../lib/history.js");
const { safeTool } = await import("../lib/ops/index.js");

const rows = [];
function bench(name, fn, n = 2000) {
  // 预热：JIT 与首次文件读取都不该算进稳态
  for (let i = 0; i < Math.min(200, n); i++) fn(i);
  const t0 = performance.now();
  for (let i = 0; i < n; i++) fn(i);
  const ms = performance.now() - t0;
  rows.push({ name, n, totalMs: +ms.toFixed(2), perOpUs: +((ms * 1000) / n).toFixed(2) });
}

bench("readState（命中）", () => state.readState(), 5000);
bench("bumpStat", (i) => state.bumpStat("bench_tool_" + (i % 8)), 5000);
bench("readState + pending 叠加", () => state.readState(), 3000);
bench("checkRate（只读类）", () => guard.checkRate("ultra_stat", { cls: "read" }), 5000);
bench("checkRate（写类）", () => guard.checkRate("ultra_write", { cls: "write" }), 3000);
bench("digestArgs", () => history.digestArgs({ action: "run", command: "echo hi", cwd: "C:/x", timeoutMs: 1 }), 5000);
bench("record（调用记录）", (i) => history.record({ tool: "ultra_stat", kind: "ops", args: { a: 1 }, ok: true, code: null, ms: 2, risk: { hints: {}, trifecta: {} } }), 5000);
bench("recent(40)", () => history.recent(40), 2000);
bench("noteExecution（taint 记录）", (i) => guard.noteExecution("ultra_http", {}, "s" + (i % 4)), 5000);
bench("taintOf", (i) => guard.taintOf("s" + (i % 4)), 5000);

// 并发：JS 单线程，测的是「同一轮事件循环里排 100 个调用」的排队开销
const t0 = performance.now();
await Promise.all(Array.from({ length: 1000 }, (_, i) => {
  state.bumpStat("concurrent_" + (i % 16));
  return Promise.resolve(i);
}));
const concMs = performance.now() - t0;
rows.push({ name: "bumpStat × 1000（并发排队）", n: 1000, totalMs: +concMs.toFixed(2), perOpUs: +((concMs * 1000) / 1000).toFixed(2) });

// 2000 文件扫描：README「2000 文件扫描」的可复现来源（造树在计时之外）
const { collectFiles, collectFilesAsync } = await import("../lib/ops/core/scan.js");
const SCAN_DIR = mkdtempSync(path.join(tmpdir(), "omnihands-scan-bench-"));
for (let i = 0; i < 2000; i++) writeFileSync(path.join(SCAN_DIR, "f" + i + ".txt"), "x");
const scanSync = () => collectFiles({ root: SCAN_DIR });
const scanAsync = () => collectFilesAsync({ root: SCAN_DIR });
for (let i = 0; i < 3; i++) { scanSync(); await scanAsync(); } // 预热
let ts0 = performance.now();
for (let i = 0; i < 10; i++) scanSync();
const scanSyncMs = (performance.now() - ts0) / 10;
rows.push({ name: "2000 文件扫描（sync）", n: 10, totalMs: +scanSyncMs.toFixed(2), perOpUs: +(scanSyncMs * 1000).toFixed(2) });
ts0 = performance.now();
for (let i = 0; i < 10; i++) await scanAsync();
const scanAsyncMs = (performance.now() - ts0) / 10;
rows.push({ name: "2000 文件扫描（async, 让出事件循环）", n: 10, totalMs: +scanAsyncMs.toFixed(2), perOpUs: +(scanAsyncMs * 1000).toFixed(2) });
rmSync(SCAN_DIR, { recursive: true, force: true });

// 固定开销：safeTool 包装后的纯调用成本（stub execute 直接返回，不含业务逻辑）
// 这是 README「单次工具调用固定开销」的可复现来源。
const stub = safeTool({ name: "ultra_stat", execute: async () => ({ ok: true }) }, null, null);
for (let i = 0; i < 200; i++) await stub.execute({ paths: ["x"] }); // 预热
const ts = performance.now();
const N = 3000;
for (let i = 0; i < N; i++) await stub.execute({ paths: ["x"] });
const stubMs = performance.now() - ts;
rows.push({ name: "safeTool 固定开销（stub）", n: N, totalMs: +stubMs.toFixed(2), perOpUs: +((stubMs * 1000) / N).toFixed(2) });

// 落盘一次，量「flush 的真实代价」
const tf = performance.now();
state.flushStats();
const flushMs = performance.now() - tf;
rows.push({ name: "flushStats（一次落盘）", n: 1, totalMs: +flushMs.toFixed(2), perOpUs: +(flushMs * 1000).toFixed(2) });

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  console.log("热路径基线（DSH_HOME 隔离）");
  console.log("".padEnd(78, "-"));
  console.log("项".padEnd(30) + "次数".padStart(8) + "总耗时".padStart(12) + "每次".padStart(12));
  for (const r of rows) {
    console.log(r.name.padEnd(30) + String(r.n).padStart(8) + (r.totalMs + " ms").padStart(12) + (r.perOpUs + " µs").padStart(12));
  }
}

rmSync(HOME, { recursive: true, force: true });
