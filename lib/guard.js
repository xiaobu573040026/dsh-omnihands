// omnihands/guard —— 运行期防护：限流、风险标签、会话级 taint。
//
// 为什么需要它（依据写在实现旁边，便于以后有人质疑时回查）：
//   - MCP spec 安全章对服务端是 MUST：「Rate limit tool invocations」。
//   - 官方博文《Tool Annotations as Risk Vocabulary》：注释本身不阻止注入，能做的是
//     "一旦读过不可信内容，就把会话标记为 tainted，此后收紧批准"。
//
// 关于"共享状态只有一个所有者"（官方 defensive-patterns/general）：
//   规则原话：模块级缓存、单例、全局 WeakMap 会把所有者藏起来，"让实例之间互相覆盖、
//   回收时机不可控，并让状态在测试之间泄漏"。
//
//   本文件此前正是模块级单例 —— 后果已经实测到：面板把 web_fetch 列成「本会话已读过
//   不可信内容」，而用户那条会话根本没抓过网页，因为进程内所有会话共用一个标记。
//   1.2.2 当时只改了文案（"可能来自其他会话"）绕过症状，根因没动。
//
//   现在的形态：状态按 **会话键** 分桶。`taintOf(sessionKey)` 有 key 就只返回该会话的，
//   没 key 才退回进程汇总（面板在拿不到 session 时仍可显示总量）。
//   仍未做到的部分：桶表本身是模块级 Map（没有挂在某个服务的生命周期上）。
//   代价与理由写在 docs/DESIGN.md，不在这里假装已经解决。

import { taintsContext } from "./catalog.js";

const DEFAULTS = { read: 120, write: 30, exec: 20 };
const WINDOW_MS = 60_000;
const GLOBAL_BUCKET = "__global__";

/** 限流桶：按 工具名 计数即可 —— 限流是"防循环"，跨会话共享反而是对的。 */
const buckets = new Map(); // toolName -> { windowStart, count }

/**
 * taint 桶：sessionKey -> { active, at, tools }。
 * 会话键取 exec.agent.session 的稳定标识；拿不到时用 GLOBAL_BUCKET。
 */
const taints = new Map();

function bucketOf(sessionKey) {
  const key = typeof sessionKey === "string" && sessionKey !== "" ? sessionKey : GLOBAL_BUCKET;
  let entry = taints.get(key);
  if (!entry) {
    entry = { active: false, at: 0, tools: [] };
    taints.set(key, entry);
  }
  return entry;
}

function classOf(risk) {
  if (risk?.hints?.openWorldHint || risk?.trifecta?.canExfiltrate) return "exec";
  if (risk?.hints?.destructiveHint) return "write";
  return "read";
}

/**
 * 读某会话的 taint。
 * 给 key：只返回该会话的。不给 key：返回进程汇总（含有哪些会话），面板用。
 */
export function taintOf(sessionKey) {
  if (typeof sessionKey === "string" && sessionKey !== "") {
    const entry = taints.get(sessionKey);
    return entry ? { ...entry, tools: [...entry.tools], scope: "session" } : { active: false, at: 0, tools: [], scope: "session" };
  }
  const all = [];
  let active = false;
  let at = 0;
  for (const [key, entry] of taints) {
    if (!entry.active) continue;
    active = true;
    at = Math.max(at, entry.at);
    for (const tool of entry.tools) if (!all.includes(tool)) all.push(tool);
  }
  return { active, at, tools: all, scope: "process", sessions: [...taints.keys()].filter((k) => taints.get(k).active).length };
}

/** 清某个会话的标记；不给 key 清全部。 */
export function resetTaint(sessionKey) {
  if (typeof sessionKey === "string" && sessionKey !== "") {
    taints.delete(sessionKey);
    return;
  }
  taints.clear();
}

/**
 * 限流检查。
 * 返回 { ok: true } 或 { ok: false, retryAfterMs, limit, used }。
 */
export function checkRate(name, risk, limits = {}) {
  const cls = classOf(risk);
  const limit = Number(limits[cls] ?? DEFAULTS[cls]);
  const now = Date.now();
  let bucket = buckets.get(name);
  if (!bucket || now - bucket.windowStart >= WINDOW_MS) {
    bucket = { windowStart: now, count: 0 };
    buckets.set(name, bucket);
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { ok: false, limit, used: bucket.count, retryAfterMs: WINDOW_MS - (now - bucket.windowStart), cls };
  }
  return { ok: true, limit, used: bucket.count, cls };
}

/** 工具执行后调用：真正摄入外部内容才点亮（按会话）。 */
export function noteExecution(name, risk, sessionKey) {
  if (!taintsContext(name)) return;
  const entry = bucketOf(sessionKey);
  if (!entry.tools.includes(name)) entry.tools.push(name);
  entry.active = true;
  entry.at = Date.now();
}

/**
 * 核心工具（宿主自带）的调用观测。
 * 返回是否是**该会话**第一次点亮（调用方据此决定要不要广播一次提醒）。
 */
export function noteCoreExecution(name, risk, sessionKey) {
  if (!taintsContext(name)) return false;
  const entry = bucketOf(sessionKey);
  if (!entry.tools.includes(name)) entry.tools.push(name);
  const first = !entry.active;
  entry.active = true;
  entry.at = Date.now();
  return first;
}

/** 给 UI 与提示词用的一句话（按会话）。 */
export function taintLabel(sessionKey) {
  const state = taintOf(sessionKey);
  if (!state.active) return "";
  return "本会话已摄入外部内容（" + state.tools.slice(-3).join(", ") + "），此后任何外发动作都可能是注入驱动的外泄路径。";
}
