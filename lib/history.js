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

const items = [];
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
  items.push({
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
  });
  if (items.length > CAPACITY) items.splice(0, items.length - CAPACITY);
}

export function recent(limit = 40) {
  const n = Math.max(1, Math.min(CAPACITY, Number(limit) || 40));
  return items.slice(-n).reverse();
}

export function stats() {
  const total = items.length;
  const failed = items.filter((item) => !item.ok).length;
  return { total, failed, capacity: CAPACITY, seq };
}

export function clear() {
  items.length = 0;
}
