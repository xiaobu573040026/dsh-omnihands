// omnihands/history —— 调用记录（环形缓冲，脱敏，内存态）。
//
// 为什么要有它：MCP spec 的客户端安全建议里有一条 SHOULD「Show tool inputs to the
// user before calling the server」。DSH 的审批链在本机是关闭的，所以"调用前"看不到；
// 退一步做"调用后立刻可查"，人和模型都能回答「刚才那 118 次 ultra_write 到底写了什么」。
//
// 三条约束：
//   1. 内存态、固定容量 —— 不落盘，不成为第二份敏感数据副本；
//   2. 参数必须脱敏 —— token/password/secret/apiKey 一类键名直接替换，长值截断；
//   3. 只记摘要 —— 足够定位到"哪次调用出了问题"，不足以复原内容。
import { riskOf } from "./catalog.js";

const CAPACITY = 200;
const MAX_ARG_CHARS = 220;
const SECRET_KEY = /^(token|password|passwd|secret|api[-_]?key|authorization|cookie|credential|private[-_]?key)$/i;

// 1.18.6：环形缓冲。此前 items.push + splice(0, n) 每次满容量都要移动 200 个元素（O(n)），
// bench 里 record 的 2.66µs 有相当一部分花在这里。写入 O(1)，recent() 按索引回读。
const ring = new Array(CAPACITY);
let head = 0; // 下一个写入位置
let size = 0;
let seq = 0;

/** 把参数压成一行可读摘要，敏感键替换。 */
export function digestArgs(args, depth = 0) {
  if (args === null || args === undefined) return "";
  if (depth > 2) return "…";
  if (typeof args === "string") return args.length > MAX_ARG_CHARS ? args.slice(0, MAX_ARG_CHARS) + "…" : args;
  if (typeof args === "number" || typeof args === "boolean") return String(args);
  if (Array.isArray(args)) {
    const head = args.slice(0, 4).map((item) => digestArgs(item, depth + 1));
    return "[" + head.join(", ") + (args.length > 4 ? ", …+" + (args.length - 4) : "") + "]";
  }
  if (typeof args === "object") {
    // 用累计长度判断截断，别在循环里 join：旧实现每加一个键就 join 一次整段，
    // 10 个键的参数对象要 join 10 次（O(n²)）。改成 O(n)。
    const parts = [];
    let len = 0;
    for (const [key, value] of Object.entries(args)) {
      const seg = SECRET_KEY.test(key) ? key + ":<已脱敏>" : key + ": " + digestArgs(value, depth + 1);
      parts.push(seg);
      len += seg.length + 2;
      if (len > MAX_ARG_CHARS) { parts.push("…"); break; }
    }
    const joined = parts.join("; ");
    return joined.length > MAX_ARG_CHARS ? joined.slice(0, MAX_ARG_CHARS) + "…" : joined;
  }
  return String(args);
}

// 同一工具的 trifecta 三腿是固定的，缓存一下：每次调用都重建数组没有意义。
const legsCache = new Map();
function legsOf(tool, risk) {
  const tri = risk.trifecta || {};
  let legs = legsCache.get(tool);
  if (legs && legs.tri === tri) return legs.value;
  legs = { tri, value: Object.entries(tri).filter(([, on]) => on).map(([k]) => k) };
  legsCache.set(tool, legs);
  return legs.value;
}

export function record(entry) {
  seq += 1;
  const risk = entry.risk || riskOf(entry.tool, { danger: false });
  ring[head] = {
    seq,
    at: Date.now(),
    tool: entry.tool,
    kind: entry.kind || "ops",
    args: digestArgs(entry.args),
    ok: entry.ok !== false,
    code: entry.code || null,
    ms: Number(entry.ms) || 0,
    // 记下这次调用点亮了哪条 trifecta 腿：UI 上能把"风险发生时刻"标出来
    legs: legsOf(entry.tool, risk),
  };
  head = (head + 1) % CAPACITY;
  if (size < CAPACITY) size += 1;
}

export function recent(limit = 40) {
  if (size === 0) return [];
  const n = Math.max(1, Math.min(size, Number(limit) || 40));
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(ring[(head - 1 - i + CAPACITY) % CAPACITY]);
  return out;
}

export function stats() {
  let failed = 0;
  for (let i = 0; i < size; i += 1) { const item = ring[i]; if (item && item.ok === false) failed += 1; }
  return { total: size, failed, capacity: CAPACITY, seq };
}

export function clear() {
  ring.fill(undefined);
  head = 0;
  size = 0;
}
