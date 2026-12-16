// omnihands/state —— 插件自己的开关状态层。
//
// 为什么不走 DSH 的 settings 服务：工具开关是「运行期热切换」。settings.mutate
// 改的是组成配置，配置一变整棵插件树重挂，开关一个工具就要重载一次插件，
// 代价远大于收益。这里自己落盘到 ~/.dsh/omnihands/state.json，读写都在本进程内
// 完成，UI 与工具门控共享同一份缓存。
//
// 文件形状（version 1）：
//   {
//     version: 1,
//     groups:  { "<group-id>": false },      // 只记显式关闭的组
//     tools:   { "<tool-name>": false },     // 只记显式关闭的工具
//     vscode:  { enabled: true, autoLaunch: true, groups: { collaborate: false }, disabledTools: {} },
//     ui:      { theme: "auto", density: "comfortable", showDisabled: true },
//     stats:   { "<tool-name>": { calls: 0, errors: 0, lastAt: 0 } }
//   }
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renameWithRetry } from "./ops/core/rename.js";

const HOME = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
export const STATE_DIR = path.join(HOME, "omnihands");
export const STATE_PATH = path.join(STATE_DIR, "state.json");

export const DEFAULT_STATE = Object.freeze({
  version: 1,
  groups: {},
  tools: {},
  // collaborate（17 个 danger 调试工具）默认关闭：与 catalog.js 组定义、README「默认启用 79」一致（1.17.40 修复）
  vscode: { enabled: true, autoLaunch: true, groups: { collaborate: false }, disabledTools: {} },
  ui: { theme: "auto", density: "comfortable", showDisabled: true },
  stats: {},
});

const clone = (v) => JSON.parse(JSON.stringify(v));

function merge(base, patch) {
  const out = clone(base);
  if (!patch || typeof patch !== "object") return out;
  for (const [key, value] of Object.entries(patch)) {
    // 1.17.48：原型污染防护（与 ops/core/structured.js:87 同款）。
    // JSON.parse 能产生自有 __proto__ 数据属性，普通赋值会改 out 的原型而非存普通键；
    // 恶意 state.json 或 setUi.patch 可借此污染状态对象原型。三键一律跳过。
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      out[key] = merge(out[key] && typeof out[key] === "object" ? out[key] : {}, value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

let cache = null;
let cacheMtime = 0;
let lastStatAt = 0;

// stat 冷却窗口：Windows 上 statSync 约 40µs，而它被放在每次工具调用的路径上
// （execute 开头要读一次开关）。同进程内的写都会更新 cache，所以只有「外部进程改了
// state.json」这一种情况需要重新 stat —— 那种情况晚 250ms 生效没有实际影响。
const STAT_TTL_MS = 250;

/** 读磁盘（不含内存里尚未落盘的统计增量）。坏文件不抛错：退回默认值并保留原文件。 */
function readStateRaw() {
  const now = Date.now();
  if (cache !== null && now - lastStatAt < STAT_TTL_MS) return cache;
  try {
    const stat = fs.statSync(STATE_PATH);
    lastStatAt = now;
    if (cache !== null && stat.mtimeMs === cacheMtime) return cache;
    const raw = fs.readFileSync(STATE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    cache = merge(DEFAULT_STATE, parsed);
    cacheMtime = stat.mtimeMs;
    return cache;
  } catch (error) {
    if (error && error.code !== "ENOENT") {
      // 解析失败：留证，不覆盖用户文件。
      try {
        fs.appendFileSync(path.join(STATE_DIR, "state.error.log"), new Date().toISOString() + " " + String(error && error.message) + "\n");
      } catch {}
    }
    cache = clone(DEFAULT_STATE);
    cacheMtime = 0;
    lastStatAt = now;
    return cache;
  }
}

/** 读状态（含内存里尚未落盘的统计增量，供 UI / 门控使用）。 */
export function readState() {
  const raw = readStateRaw();
  return withPending(raw);
}

/** 原子写：先写临时文件再 rename，避免半截 JSON 让下次启动丢配置。 */
export function writeState(next) {
  const value = merge(DEFAULT_STATE, next);
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const tmp = STATE_PATH + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", "utf8");
  try {
    if (fs.existsSync(STATE_PATH)) fs.copyFileSync(STATE_PATH, STATE_PATH + ".bak");
  } catch {}
  renameWithRetry(tmp, STATE_PATH);
  cache = value;
  try { cacheMtime = fs.statSync(STATE_PATH).mtimeMs; } catch { cacheMtime = 0; }
  lastStatAt = Date.now(); // 自己刚写完，窗口内不必再 stat
  return value;
}

/** 读-改-写。mutator 收到可安全修改的副本。 */
export function patchState(mutator) {
  // 先把内存里的统计增量落盘 —— 否则这次写盘会把它覆盖掉。
  flushStats();
  const current = readState();
  const draft = clone(current);
  const result = mutator(draft);
  return writeState(result === undefined ? draft : result);
}

/** 组是否启用（未记录 = 启用）。 */
export function groupEnabled(state, groupId) {
  return state.groups?.[groupId] !== false;
}

/** 工具是否启用：组关闭优先于单工具。 */
export function toolEnabled(state, toolName, groupId) {
  if (state.tools?.[toolName] === false) return false;
  if (groupId && state.groups?.[groupId] === false) return false;
  return true;
}

// bumpStat 的实现移到文件末尾（内存累加 + 延迟落盘）。

// ============================================================
// 统计热路径：内存累加 + 延迟落盘
// ============================================================
//
// 为什么不在每次工具调用后直接 writeState：
//   writeState 是「写临时文件 → 备份旧文件 → rename」——为了不写坏文件，这三步都是
//   同步磁盘 I/O。实测每次 8.17ms（state.json 2KB，200 次 1.6 秒）；而一个 ultra_stat
//   自身只要 ~1ms。统计只是 UI 里的一列数字，不值得在每次调用上多付 9 倍的时间。
//
// 现在：bumpStat 只改内存，2 秒后（或任何写盘前）由 flushStats 合并落盘一次。
const pendingStats = new Map(); // toolName -> { calls, errors, lastAt }
let pendingVersion = 0;        // 每次增量变化 +1，用于失效合并缓存
let flushTimer = null;
const FLUSH_DELAY_MS = 2000;

// withPending 的合并结果缓存：key = (基础 state 引用, pending 版本号)。
// 没有它时，每次 readState 都要把 96 个工具的 stats 浅拷贝一遍（实测多 16µs）。
let mergedCache = null;
let mergedForBase = null;
let mergedForVersion = -1;

/** 把内存里的增量叠到一份 state 上（不改入参）。 */
function withPending(state) {
  if (pendingStats.size === 0) return state;
  if (mergedCache !== null && mergedForBase === state && mergedForVersion === pendingVersion) return mergedCache;
  const stats = Object.assign({}, state.stats || {});
  for (const [name, delta] of pendingStats) {
    const row = stats[name] ? Object.assign({}, stats[name]) : { calls: 0, errors: 0, lastAt: 0 };
    row.calls += delta.calls;
    row.errors += delta.errors;
    row.lastAt = Math.max(row.lastAt || 0, delta.lastAt || 0);
    stats[name] = row;
  }
  const merged = Object.assign({}, state, { stats });
  mergedCache = merged;
  mergedForBase = state;
  mergedForVersion = pendingVersion;
  return merged;
}

/** 把内存里的统计增量落到磁盘。返回是否真的写了。 */
export function flushStats() {
  if (pendingStats.size === 0) return false;
  try {
    const raw = readStateRaw();
    const draft = clone(raw);
    draft.stats = clone(raw.stats || {});
    for (const [name, delta] of pendingStats) {
      const row = draft.stats[name] || { calls: 0, errors: 0, lastAt: 0 };
      row.calls += delta.calls;
      row.errors += delta.errors;
      row.lastAt = Math.max(row.lastAt || 0, delta.lastAt || 0);
      draft.stats[name] = row;
    }
    pendingStats.clear(); // 先清再写：写失败也不重复计数（宁可丢这一次，不会写重）
    pendingVersion += 1;   // 清空后合并结果失效
    writeState(draft);
    return true;
  } catch {
    return false;
  }
}

/** 记一次调用（统计只用于 UI 展示，坏值不阻塞工具）。 */
export function bumpStat(toolName, { error = false } = {}) {
  try {
    const now = Date.now();
    const row = pendingStats.get(toolName);
    if (row) {
      row.calls += 1;
      if (error) row.errors += 1;
      row.lastAt = now;
    } else {
      pendingStats.set(toolName, { calls: 1, errors: error ? 1 : 0, lastAt: now });
    }
    pendingVersion += 1;
    if (!flushTimer) {
      flushTimer = setTimeout(() => { flushTimer = null; flushStats(); }, FLUSH_DELAY_MS);
      if (typeof flushTimer.unref === "function") flushTimer.unref();
    }
  } catch {}
}

/** 有没有还没落盘的统计（测试与自检用）。 */
export function hasPendingStats() {
  return pendingStats.size > 0;
}
