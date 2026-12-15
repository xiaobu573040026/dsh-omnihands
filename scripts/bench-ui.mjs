// 面板首屏「客户端侧」基线：snapshot 大小 → JSON.parse → 96 工具筛选 → DOM 节点数。
//
// 为什么单独测：服务端 snapshot 生成只有 0.5ms，但客户端还要做
// JSON.parse、筛选、渲染。没有基线时，「面板卡」只能靠感觉。
// 说明：本机没有 react/react-dom，无法测真实 React diff；这里测的是
// 数据路径与筛选——渲染成本那一层仍标「未测」，不冒充。
import { mkdirSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const HOME = path.join(ROOT, ".tmp-ui-bench");
mkdirSync(HOME, { recursive: true });
process.env.DSH_HOME = HOME;

const { makeRoutes } = await import("../lib/bridge.js");
const { readState, patchState, STATE_PATH, STATE_DIR } = await import("../lib/state.js");
const { OPS_TOOL_META, OPS_GROUPS, VSCODE_GROUPS, VSCODE_TOOL_META } = await import("../lib/catalog.js");
const { TOOLS } = await import("../lib/ops/index.js");

const vsTools = Object.entries(VSCODE_TOOL_META).map(([name, meta]) => ({
  name, title: meta.title || name, description: "d", danger: meta.danger === true,
}));

const deps = {
  bridge: {
    tools: vsTools,
    status: () => ({ state: "idle" }),
    connect: async () => ({ state: "idle" }),
    callTool: async () => ({ ok: true }),
    setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }),
    refreshTools: async () => [],
  },
  registry: { has: () => true },
  readState, patchState,
  syncAll: () => {}, syncOpsTools: () => {}, syncVscodeTools: () => {},
  toolMeta: OPS_TOOL_META, opsGroups: OPS_GROUPS, vscodeGroups: VSCODE_GROUPS, opsTools: TOOLS,
  statePath: STATE_PATH, stateDir: STATE_DIR, pluginName: "omnihands", getWorkspace: () => "",
};
const routes = makeRoutes(deps);
const stateRoute = routes.find((r) => r.path.endsWith("/state") && r.kind === "exact");

// 拿 snapshot：走真实 handler，res 用假的把 JSON 抓出来
async function getSnapshot() {
  const chunks = [];
  const res = {
    setHeader() {}, writeHead() {},
    write(c) { chunks.push(typeof c === "string" ? c : c.toString()); },
    end(c) { if (c !== undefined) chunks.push(typeof c === "string" ? c : c.toString()); },
  };
  const req = { method: "GET", headers: { host: "127.0.0.1:65474" } };
  await stateRoute.handler(req, res);
  return chunks.join("");
}

const rows = [];
function bench(name, fn, n) {
  for (let i = 0; i < Math.min(50, n); i++) fn(i);
  const t0 = performance.now();
  for (let i = 0; i < n; i++) fn(i);
  const ms = performance.now() - t0;
  rows.push({ name, n, totalMs: +ms.toFixed(2), perOpUs: +((ms * 1000) / n).toFixed(2) });
}

const raw = await getSnapshot();
const parsed = JSON.parse(raw);
const snap = parsed.value || parsed; // handler 回的是 { ok, value } 包一层
console.log("snapshot 大小:", (raw.length / 1024).toFixed(1) + "KB", "| 工具数:", snap.counts?.total ?? "?", "| 分组:", (snap.surfaces || []).flatMap(s => s.groups || []).length);

bench("JSON.parse(snapshot)", () => JSON.parse(raw), 200);

// 客户端筛选：搜关键字在 96 个工具上做 includes，模拟面板的「搜索 + 分段筛选」
const allTools = [];
for (const s of snap.surfaces || []) for (const g of s.groups || []) for (const t of g.tools || []) allTools.push(t);
const filter = (kw, only) => allTools.filter((t) => {
  if (only === "off" && t.enabled) return false;
  if (only === "risk" && !t.danger) return false;
  if (!kw) return true;
  return (t.name + " " + t.title).toLowerCase().includes(kw.toLowerCase());
});
bench("筛选（空关键字 → 96 个）", () => filter("", "all"), 500);
bench("筛选（搜 'ultra'）", () => filter("ultra", "all"), 500);
bench("筛选（only=risk）", () => filter("", "risk"), 500);

// preview.html 的 DOM 规模
let previewBytes = 0, nodeCount = 0, maxDepth = 0;
try {
  const html = readFileSync(path.join(ROOT, ".preview.html"), "utf8");
  previewBytes = Buffer.byteLength(html);
  nodeCount = (html.match(/<[a-zA-Z][^>]*>/g) || []).length;
} catch { /* 没生成过 */ }

console.log("\n首屏数据路径（200 次取均值）");
console.log("-".repeat(64));
for (const r of rows) console.log(r.name.padEnd(28) + String(r.n).padStart(5) + ("  " + r.perOpUs + " µs").padStart(14));
console.log("-".repeat(64));
console.log("preview.html:", (previewBytes / 1024).toFixed(1) + "KB | 标签数:", nodeCount);
console.log("\n未测（明确标注）：真实 React diff / 浏览器布局（本机无 react-dom，无头浏览器只用于布局自检）");

rmSync(HOME, { recursive: true, force: true });
