// 装载与注册基线：量「插件启动一次要付多少代价」，以及 96 个工具进注册表要多久。
//
// 为什么值得单独量：工具注册发生在插件装载、以及面板改开关之后（syncOpsTools /
// syncVscodeTools 会重新注册）。如果这里慢，用户感受到的是「点开关卡一下」。
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";

const HOME = mkdtempSync(path.join(tmpdir(), "omnihands-reg-"));
process.env.DSH_HOME = HOME;

const { apply } = await import("../lib/index.js");
const { TOOLS } = await import("../lib/ops/index.js");
const catalog = await import("../lib/catalog.js");

function makeCtx(registry) {
  const fakeScoped = {
    tools: { register: (def) => { registry.push(def.name); return () => {}; } },
    get: (key) => (key === "systemPrompt" ? { section: () => () => {} } : undefined),
    commands: { register: () => () => {} },
  };
  return {
    inject(services, fn) {
      if (Array.isArray(services) && (services.includes("tools") || services.includes("systemPrompt"))) fn(fakeScoped);
      return undefined;
    },
    get: () => undefined,
    on() {},
  };
}

function makeBridge(toolNames) {
  return {
    tools: toolNames.map((n) => ({ name: n.replace(/^vscode_/, ""), title: n, description: "d", inputSchema: { type: "object" } })),
    // 必须报 connected：apply 在 async 分支里才注册 vscode 工具（lib/index.js:364-372）
    status: () => ({ state: "connected" }),
    connect: async () => ({ state: "connected" }),
    callTool: async () => ({ ok: true }),
    setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }),
    refreshTools: async () => [],
  };
}

const vsNames = Object.keys(catalog.VSCODE_TOOL_META).map((n) => "vscode_" + n);

// 1.17.50：DEFAULT_STATE 的 vscode.groups.collaborate 默认 false → 不打开只注册 79 个，
// 与「全部（96 个）」标签及 README 的「96 工具实测」对不上。基准前把该组打开，
// 让 full 场景真的注册 96 个（与测「96 个工具进注册表要多久」的本意一致）。
const { patchState } = await import("../lib/state.js");
patchState((draft) => {
  draft.vscode = draft.vscode || {};
  draft.vscode.groups = draft.vscode.groups || {};
  draft.vscode.groups.collaborate = true;
});

async function once(bridgeTools) {
  const registry = [];
  const t0 = performance.now();
  apply(makeCtx(registry), { bridge: makeBridge(bridgeTools) });
  // vscode 工具注册是 async 分支（await bridge.connect）；等它落地再计时/计数
  await new Promise((r) => setImmediate(r));
  const ms = performance.now() - t0;
  return { ms, count: registry.length };
}

// 预热一次
await once([]);
await once(vsNames);

const rows = [];
for (let i = 0; i < 5; i++) rows.push(await once([]));
const plain = rows.reduce((a, r) => a + r.ms, 0) / rows.length;

const rows2 = [];
for (let i = 0; i < 5; i++) rows2.push(await once(vsNames));
const full = rows2.reduce((a, r) => a + r.ms, 0) / rows2.length;

console.log("装载与注册基线（DSH_HOME 隔离）");
console.log("".padEnd(64, "-"));
console.log("场景".padEnd(34) + "耗时".padStart(12) + "注册数".padStart(10));
console.log(("仅本地工具（" + TOOLS.length + " 个）").padEnd(34) + (plain.toFixed(1) + " ms").padStart(12) + String(rows[0].count).padStart(10));
console.log(("全部（" + (TOOLS.length + vsNames.length) + " 个）").padEnd(34) + (full.toFixed(1) + " ms").padStart(12) + String(rows2[0].count).padStart(10));
console.log("");
console.log("每次注册均摊：" + (full / Math.max(1, vsNames.length)).toFixed(3) + " ms/工具（vscode 侧，full=" + full.toFixed(2) + "ms 含本地注册）");

// 1.17.50 自检（结构固化）：标签「全部 N 个」必须等于实际注册数 —— 1.17.39 修过 37→96，
// 1.17.40 默认关闭 collaborate 又漂回 79；不把「标签=实际」变成断言，它还会再漂。
const expectedFull = TOOLS.length + vsNames.length;
if (rows2[0].count !== expectedFull) {
  console.error("基准自检失败：全部场景应注册 " + expectedFull + " 个，实际 " + rows2[0].count + " 个 —— 见 RESEARCH 第 77 节");
  process.exitCode = 1;
}

rmSync(HOME, { recursive: true, force: true });
