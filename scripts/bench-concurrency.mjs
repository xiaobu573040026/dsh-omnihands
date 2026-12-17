// 并发基线：验证「标了 isConcurrencySafe 的只读工具真的能并行，且并行结果与串行一致」。
//
// 为什么需要它：DSH 的 tools 子系统只把 isConcurrencySafe() === true 的调用放进并行组，
// 其余一律排队。插件靠 catalog 的 READ_ONLY_TOOLS 决定这个标记 —— 标错的后果有两个方向：
//   ① 只读的工具被标成不安全 → 多工具并行调研时被串行卡住（处理能力损失）；
//   ② 会写共享状态的工具被标成安全 → 竞态（正确性损失）。
// 这条基线同时量两件事：串行 vs 并行的墙钟差（①② 都不成立时的收益），
// 以及并行结果与串行结果逐项相同（② 不成立的证据）。
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";

const HOME = mkdtempSync(path.join(tmpdir(), "omnihands-conc-"));
process.env.DSH_HOME = HOME;
const WS = mkdtempSync(path.join(tmpdir(), "omnihands-conc-ws-"));

// 造一个有真实 IO 成本的工作区：200 个文件 × 30 行。
const SUB = path.join(WS, "src");
mkdirSync(SUB, { recursive: true });
for (let i = 0; i < 200; i += 1) {
  const body = Array.from({ length: 30 }, (_, k) => "line " + k + " token" + (i % 7) + " value=" + (i * k)).join("\n");
  writeFileSync(path.join(SUB, "f" + i + ".txt"), body + "\n", "utf8");
}

const { apply } = await import("../lib/index.js");

const defs = new Map();
const scoped = {
  tools: { register: (d) => { defs.set(d.name, d); return () => {}; } },
  get: (key) => (key === "systemPrompt" ? { section: () => () => {} } : undefined),
};
const wd = { get: () => WS };
const ctx = {
  inject(services, fn) { if (Array.isArray(services) && services.includes("tools")) fn(scoped); },
  get: (k) => (k === "workingDirectory" ? wd : undefined),
  on() {},
};
const fakeBridge = {
  tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }),
  callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({}), refreshTools: async () => [],
};
apply(ctx, { bridge: fakeBridge });
await new Promise((r) => setImmediate(r));

const exec = { agent: { session: { id: "bench" } } };

// 6 个只读工具 × 各 1 次：都是真读盘，不是 stub。
const CASES = [
  ["ultra_glob", { pattern: ["**/*.txt"], path: SUB, limit: 200 }],
  ["ultra_grep", { pattern: "token3", path: SUB, outputMode: "count", limit: 200 }],
  ["ultra_files", { files: [{ path: path.join(SUB, "f1.txt"), limit: 10 }] }],
  ["ultra_stat", { paths: [path.join(SUB, "f2.txt")], hash: true }],
  ["ultra_hash", { text: "omnihands-concurrency-baseline" }],
  ["ultra_codec", { action: "encode", format: "base64", input: "并发基线" }],
];

async function runSerial() {
  const out = [];
  for (const [name, args] of CASES) {
    const def = defs.get(name);
    if (!def) throw new Error("工具未注册：" + name);
    out.push(await def.execute(args, exec));
  }
  return out;
}

async function runParallel() {
  return Promise.all(CASES.map(async ([name, args]) => {
    const def = defs.get(name);
    if (!def) throw new Error("工具未注册：" + name);
    return def.execute(args, exec);
  }));
}

const safeNames = [...defs.values()].filter((d) => {
  try { return typeof d.isConcurrencySafe === "function" ? d.isConcurrencySafe() === true : d.isConcurrencySafe === true; } catch { return false; }
}).map((d) => d.name);
const unsafeInCases = CASES.map((c) => c[0]).filter((n) => !safeNames.includes(n));
if (unsafeInCases.length) {
  console.error("标了只读的工具未进入并发组：" + unsafeInCases.join(", "));
  process.exit(1);
}

// 预热（模块/文件系统缓存），再各跑 5 轮取中位。
await runSerial(); await runParallel();

const serialMs = [], parallelMs = [];
let serialOut = null, parallelOut = null;
for (let i = 0; i < 9; i += 1) {
  let t0 = performance.now();
  serialOut = await runSerial();
  serialMs.push(performance.now() - t0);
  t0 = performance.now();
  parallelOut = await runParallel();
  parallelMs.push(performance.now() - t0);
}
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const sMed = med(serialMs), pMed = med(parallelMs);

// 正确性：并行结果必须与串行逐项相同（序列化比较，忽略时间戳一类字段）。
const norm = (v) => JSON.stringify(v, (k, val) => (k === "ms" || k === "tookMs" || k === "durationMs" ? 0 : val));
let same = true;
for (let i = 0; i < CASES.length; i += 1) {
  if (norm(serialOut[i]) !== norm(parallelOut[i])) {
    same = false;
    console.error("结果不一致：" + CASES[i][0]);
    console.error("  串行 " + norm(serialOut[i]).slice(0, 200));
    console.error("  并行 " + norm(parallelOut[i]).slice(0, 200));
  }
}

console.log("并发基线（DSH_HOME 隔离，工作区 " + path.basename(WS) + "，200 文件）");
console.log("----------------------------------------------------------------");
console.log("只读工具进入并发组：" + safeNames.length + " 个");
console.log("串行 6 个工具（中位）：".padEnd(28) + sMed.toFixed(2) + " ms");
console.log("并行 6 个工具（中位）：".padEnd(28) + pMed.toFixed(2) + " ms");
console.log("加速比：".padEnd(28) + (sMed / Math.max(pMed, 0.001)).toFixed(2) + "x");
console.log("并行结果与串行一致：" + (same ? "是" : "否"));
console.log("");

try { rmSync(WS, { recursive: true, force: true }); } catch {}
try { rmSync(HOME, { recursive: true, force: true }); } catch {}

const problems = [];
if (!same) problems.push("并行结果与串行不一致（存在共享状态竞争）");
// 注意：这里不要求「并行必须更快」。ops 只读工具的耗时主要在同步 IO 与 CPU（目录遍历、
// 正则扫描），Node 是单线程，同步段并行不了 —— 实测加速比约 1.0x，这是本质不是缺陷。
// 该断言只守一条：并行不得明显劣化（超过 15%），否则说明调度层有额外开销。
if (pMed > sMed * 1.15) problems.push("并行明显劣于串行（" + sMed.toFixed(2) + "ms → " + pMed.toFixed(2) + "ms），调度层有额外开销");
if (problems.length) {
  console.error("FAIL: " + problems.join("；"));
  process.exit(1);
}
console.log("PASS");
