// 必须排第一：把状态根指到包内临时目录（见 test-home.mjs 的说明）。
import "./test-home.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

import { TOOLS } from "../lib/ops/index.js";
import { writeAction } from "../lib/ops/tools/files.js";
import { OPS_TOOL_META, OPS_GROUPS, VSCODE_GROUPS, VSCODE_TOOL_META, vscodeToolMeta, riskOf, riskLabel, trifectaOf, presetPlan , coreToolRisk, isKnownCoreTool } from "../lib/catalog.js";
import { DEFAULT_STATE, toolEnabled, groupEnabled, patchState, bumpStat, flushStats, hasPendingStats, readState, STATE_PATH } from "../lib/state.js";
import { noteCoreExecution, taintOf, resetTaint , noteExecution } from "../lib/guard.js";
import { renderSnapshotMarkdown } from "../lib/export.js";
import * as entry from "../lib/index.js";
import * as auditCore from "../lib/ops/core/audit.js";
import { resultAction } from "../lib/ops/tools/result.js";
import { lockAction } from "../lib/ops/tools/govern.js";
import { apply } from "../lib/index.js";
import { presentCallOf, presentResultOf, presentationMetaOf, presentResultFromMeta } from "../lib/cards.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test("每个 OPS 工具都在 catalog 里有分组与中文短名", () => {
  const missing = TOOLS.map((tool) => tool.name).filter((name) => !OPS_TOOL_META[name]);
  assert.deepEqual(missing, [], "未登记的工具会让 UI 分错组：" + missing.join(", "));
});

test("catalog 不包含已不存在的工具（防止改名后残留）", () => {
  const live = new Set(TOOLS.map((tool) => tool.name));
  const stale = Object.keys(OPS_TOOL_META).filter((name) => !live.has(name));
  assert.deepEqual(stale, [], "catalog 里有已删除的工具：" + stale.join(", "));
});

test("OPS 工具的 group 都指向真实分组", () => {
  const ids = new Set(OPS_GROUPS.map((group) => group.id));
  for (const [name, meta] of Object.entries(OPS_TOOL_META)) {
    assert.ok(ids.has(meta.group), name + " 指向未知分组 " + meta.group);
  }
});

test("VS Code 工具的 group 都指向真实分组", () => {
  const ids = new Set(VSCODE_GROUPS.map((group) => group.id));
  for (const [name, meta] of Object.entries(VSCODE_TOOL_META)) {
    assert.ok(ids.has(meta.group), name + " 指向未知分组 " + meta.group);
  }
});

test("未知的 VS Code 工具走 fallback 而不是抛错", () => {
  const meta = vscodeToolMeta("some_future_tool");
  assert.equal(meta.group, "sense");
  assert.equal(meta.title, "some_future_tool");
});

test("组关闭优先于单工具开启", () => {
  const state = { ...DEFAULT_STATE, groups: { fs: false }, tools: {} };
  assert.equal(groupEnabled(state, "fs"), false);
  assert.equal(toolEnabled(state, "ultra_write", "fs"), false);
  assert.equal(toolEnabled(state, "ultra_sh", "exec"), true);
});

test("单工具关闭不影响同组其他工具", () => {
  const state = { ...DEFAULT_STATE, tools: { ultra_write: false } };
  assert.equal(toolEnabled(state, "ultra_write", "fs"), false);
  assert.equal(toolEnabled(state, "ultra_files", "fs"), true);
});

test("client.js 是合法的 DSH client 模块骨架", () => {
  const source = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
  assert.match(source, /window\.__ModuleLoader__\.load\(/);
  assert.match(source, /id: "dsh-omnihands"/);
  assert.match(source, /sidebar\.panellist/);
  assert.match(source, /name: "main", key: "dsh-omnihands"/);
  assert.match(source, /exports\.apply = apply/);
  assert.match(source, /exports\.inject = inject/);
  assert.ok(!source.includes("__OH_CSS__"), "CSS 占位符没被构建替换，说明忘了跑 scripts/build-client.mjs");
});

test("client.js 里的 CSS 带 shadcn 设计 token", () => {
  const source = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
  for (const token of ["--oh-bg", "--oh-border", "--oh-radius", "--oh-primary", ".oh-dark"]) {
    assert.ok(source.includes(token), "缺少设计 token " + token);
  }
});

test("bundle patch 只 insert 一个插件行与一个 preset", () => {
  const patch = fs.readFileSync(path.join(ROOT, "cordis.patch.yml"), "utf8");
  assert.equal((patch.match(/^\s+- id: omnihands$/gm) || []).length, 1);
  assert.match(patch, /name: dsh-omnihands/);
  assert.match(patch, /id: ops-ultra-ptc/);
  assert.match(patch, /name: 'OmniHands \(PTC\)'/);
  assert.ok(!/name:\s*['"]@deepseek-ai\/dsh-mcp-client['"]/.test(patch), "合并后不应再依赖 MCP 客户端插件");
});

test("package.json 声明了 client 半体与 bundle patch", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.dsh.bundle.patch, "./cordis.patch.yml");
  assert.equal(pkg.dsh.client.platform, "web");
  assert.ok(pkg.dsh.client.inject.includes("@deepseek-ai/dsh-client-ui-slots"));
  assert.equal(pkg.exports["./client"], "./lib/client.js");
});

test("内置的 vsab CLI 随包分发（合并后不依赖外部桥包）", () => {
  const cli = path.join(ROOT, "lib", "vscode", "vsab-cli.cjs");
  assert.ok(fs.existsSync(cli));
  const size = fs.statSync(cli).size;
  assert.ok(size > 50000, "CLI 体积异常：" + size);
});

// ---------- MCP 风险语义（readOnly / destructive / idempotent / openWorld） ----------

test("每个 OPS 工具都有四提示词画像", () => {
  for (const tool of TOOLS) {
    const risk = riskOf(tool.name, { danger: OPS_TOOL_META[tool.name]?.danger, kind: "ops" });
    for (const key of ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
      assert.equal(typeof risk.hints[key], "boolean", tool.name + " 缺 " + key);
    }
    // 只读与破坏不能同时为真（MCP 语义互斥）
    assert.ok(!(risk.hints.readOnlyHint && risk.hints.destructiveHint), tool.name + " 同时标了只读与破坏");
    // 只读必然幂等
    if (risk.hints.readOnlyHint) assert.equal(risk.hints.idempotentHint, true, tool.name + " 只读却不幂等");
  }
});

test("破坏性工具与 catalog 的 danger 标记一致", () => {
  for (const tool of TOOLS) {
    const meta = OPS_TOOL_META[tool.name] || {};
    const risk = riskOf(tool.name, { danger: meta.danger, kind: "ops" });
    if (meta.danger === true) assert.equal(risk.hints.destructiveHint, true, tool.name + " 标了危险却不是破坏性");
  }
});

test("riskLabel 对模型可读且包含关键维度", () => {
  const write = riskOf("ultra_write", { danger: true, kind: "ops" });
  assert.match(riskLabel(write), /破坏性/);
  assert.match(riskLabel(write), /幂等/);
  const sh = riskOf("ultra_sh", { danger: true, kind: "ops" });
  assert.match(riskLabel(sh), /可外传/);
  const stat = riskOf("ultra_stat", { danger: false, kind: "ops" });
  assert.match(riskLabel(stat), /只读/);
});

test("三件套判定：单独一个腿不算齐全", () => {
  const one = trifectaOf([{ name: "a", enabled: true, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } }]);
  assert.equal(one.complete, false);
  assert.equal(one.legs, 1);
  const three = trifectaOf([
    { name: "a", enabled: true, trifecta: { readsPrivate: true } },
    { name: "b", enabled: true, trifecta: { seesUntrusted: true } },
    { name: "c", enabled: true, trifecta: { canExfiltrate: true } },
  ]);
  assert.equal(three.complete, true);
  assert.equal(three.legs, 3);
});

test("三件套判定尊重开关：关掉的那条腿不计入", () => {
  const tools = [
    { name: "a", enabled: true, trifecta: { readsPrivate: true } },
    { name: "b", enabled: true, trifecta: { seesUntrusted: true } },
    { name: "c", enabled: false, trifecta: { canExfiltrate: true } },
  ];
  const r = trifectaOf(tools);
  assert.equal(r.legs, 2);
  assert.equal(r.complete, false);
});

test("三件套同时接受 {trifecta:{}} 与摊平两种形状", () => {
  const nested = trifectaOf([{ name: "a", trifecta: { readsPrivate: true } }]);
  const flat = trifectaOf([{ name: "a", readsPrivate: true }]);
  assert.equal(nested.legs, flat.legs);
});

// 2026-12-13 实测事故：全开预设里 3/3 是必然结果，旧 verdict 却按"你有外泄风险"上红警报，
// 于是警报永远亮着 —— 永远亮的警报等于没有警报。能力面（capability）与本次会话真的
// 读过不可信内容（taint / incident）是两件事，必须分开说。
test("三件套齐全但未 taint：能力面结论不得说成已发生", () => {
  const tools = [
    { name: "a", enabled: true, trifecta: { readsPrivate: true } },
    { name: "b", enabled: true, trifecta: { seesUntrusted: true } },
    { name: "c", enabled: true, trifecta: { canExfiltrate: true } },
  ];
  const r = trifectaOf(tools, { active: false, tools: [] });
  assert.equal(r.complete, true);
  assert.equal(r.tainted, false);
  assert.match(r.verdict, /能力面/);
  assert.match(r.verdict, /尚未读过不可信内容/);
  assert.doesNotMatch(r.verdict, /已经成立/);
});

test("三件套齐全且已 taint：结论升级为已成立的路径，并给出 taint 来源", () => {
  const tools = [
    { name: "a", enabled: true, trifecta: { readsPrivate: true } },
    { name: "b", enabled: true, trifecta: { seesUntrusted: true } },
    { name: "c", enabled: true, trifecta: { canExfiltrate: true } },
  ];
  const r = trifectaOf(tools, { active: true, tools: ["ultra_http", "web_fetch"] });
  assert.equal(r.complete, true);
  assert.equal(r.tainted, true);
  assert.deepEqual(r.taintTools, ["ultra_http", "web_fetch"]);
  assert.match(r.verdict, /已经成立/);
  assert.match(r.verdict, /ultra_http/);
});

// 2026-12-13 实测事故：本插件注册系统提示词段落时写的是 { id: "omnihands" }，
// 而 PromptSection 的字段一直是 name。0.2.x 对 undefined 的 name 宽容（段落被静默丢掉），
// 0.3.0-rc.1 在装配时硬校验 `assembled prompt section name must be nonempty`
// → 每次 prompt 装配都抛错，用户看到的现象是「插件一开，对话就跑不起来，必须关掉插件」。
test("系统提示词段落必须用非空 name 注册（0.3.0 装配会硬校验）", () => {
  const sections = [];
  const strictPrompt = {
    // 这条校验照抄 @deepseek-ai/dsh-system-prompt@0.3.0-rc.1 lib/index.js:52
    section(section) {
      if (typeof section?.name !== "string" || section.name.length === 0) {
        throw new Error("assembled prompt section name must be nonempty");
      }
      sections.push(section);
      return () => {};
    },
  };
  const fakeScoped = {
    tools: { register() { return () => {}; } },
    get: (key) => (key === "systemPrompt" ? strictPrompt : undefined),
  };
  const ctx = {
    inject(services, fn) {
      if (Array.isArray(services) && (services.includes("tools") || services.includes("systemPrompt"))) fn(fakeScoped);
      return undefined;
    },
    get: () => undefined,
    on() {},
  };
  const fakeBridge = {
    tools: [],
    status: () => ({ state: "idle" }),
    connect: async () => ({ state: "idle" }),
    callTool: async () => ({ ok: true }),
    setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }),
    refreshTools: async () => [],
  };
  apply(ctx, { bridge: fakeBridge });
  assert.equal(sections.length, 1, "系统提示词段落没有注册上");
  assert.equal(sections[0].name, "omnihands");
  assert.match(String(sections[0].text()), /OmniHands/);
});

// 面板能逐项关工具，提示词里硬写「37 个」就会对模型撒谎。段落 text 是函数，
// 每次装配都该按当前开关报数。
test("系统提示词段落按当前开关报数，而不是硬编码 37", () => {
  const sections = [];
  const promptService = { section: (section) => { sections.push(section); return () => {}; } };
  const fakeScoped = { tools: { register: () => () => {} }, get: (key) => (key === "systemPrompt" ? promptService : undefined) };
  const ctx = {
    inject(services, fn) {
      if (Array.isArray(services) && (services.includes("tools") || services.includes("systemPrompt"))) fn(fakeScoped);
      return undefined;
    },
    get: () => undefined,
    on() {},
  };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  apply(ctx, { bridge: fakeBridge });

  const text = () => String(sections[0].text());
  assert.match(text(), new RegExp("当前启用 " + TOOLS.length + " / " + TOOLS.length), "默认应报全量");

  patchState((draft) => { draft.tools = { ...draft.tools, ultra_write: false }; });
  try {
    assert.match(text(), new RegExp("当前启用 " + (TOOLS.length - 1) + " / " + TOOLS.length), "关掉一个后必须减一");
  } finally {
    patchState((draft) => { draft.tools = {}; });
  }
});

// ---------- 语义预设 ----------

const presetRows = [
  { name: "ultra_stat", kind: "ops", danger: false },
  { name: "ultra_write", kind: "ops", danger: true },
  { name: "ultra_sh", kind: "ops", danger: true },
  { name: "ultra_git", kind: "ops", danger: false },
  { name: "ultra_net", kind: "ops", danger: false },
];

test("预设 readonly 关掉所有破坏性工具，只留只读", () => {
  const plan = presetPlan(presetRows, "readonly");
  assert.deepEqual(plan.disable.sort(), ["ultra_sh", "ultra_write"]);
  assert.equal(plan.keep, 3);
});

test("预设 minimal 额外关掉接触外部的只读工具", () => {
  const plan = presetPlan(presetRows, "minimal");
  // ultra_net 只读但 openWorld -> 关
  assert.ok(plan.disable.includes("ultra_net"));
  assert.ok(plan.disable.includes("ultra_write"));
  assert.ok(!plan.disable.includes("ultra_stat"));
});

test("预设 all 不关任何工具", () => {
  const plan = presetPlan(presetRows, "all");
  assert.deepEqual(plan.disable, []);
  assert.equal(plan.keep, presetRows.length);
});

test("未知模式按 all 处理，不会误关", () => {
  const plan = presetPlan(presetRows, "whatever");
  assert.deepEqual(plan.disable, []);
});

// ---------- 能力快照导出 ----------

const SNAP = {
  plugin: "dsh-omnihands",
  version: "1.1.0",
  statePath: "/tmp/state.json",
  counts: { enabled: 2, total: 3, ops: 2, vscode: 1 },
  risk: {
    trifecta: { legs: 3, complete: true, detail: { readsPrivate: ["ultra_files"], seesUntrusted: ["ultra_http"], canExfiltrate: ["ultra_sh"] }, verdict: "三件齐全" },
    taint: { active: true, tools: ["ultra_http"] },
  },
  surfaces: [{ id: "ops", groups: [{ tools: [{ name: "ultra_write", enabled: false, riskLabel: "破坏性", stats: { calls: 5, errors: 1 } }] }] }],
  vscode: { state: "connected", workspace: "C:/w", toolCount: 54 },
};

test("能力快照导出包含判定、三腿、工具行与 taint", () => {
  const md = renderSnapshotMarkdown(SNAP);
  assert.match(md, /# OmniHands 能力快照/);
  assert.match(md, /3\/3/);
  assert.match(md, /读私有数据/);
  assert.match(md, /ultra_write/);
  assert.match(md, /破坏性/);
  assert.match(md, /taint/);
  assert.match(md, /C:\/w/);
});

test("能力快照在缺字段时不抛错", () => {
  const md = renderSnapshotMarkdown({ plugin: "x", counts: {}, statePath: "" });
  assert.match(md, /# OmniHands 能力快照/);
  assert.ok(!md.includes("undefined"));
});

// ---------- 注册契约：模型真正看到的是 description ----------

test("注册进工具表的 description 带 [风险] 段，且四类标签都在", async () => {
  const registered = new Map();
  const fakeScoped = {
    tools: {
      register(tool) {
        registered.set(tool.name, tool);
        return () => registered.delete(tool.name);
      },
    },
    get: () => undefined,
  };
  const fakeBridge = {
    tools: [{ name: "get_diagnostics", title: "获取诊断", description: "读语言服务", inputSchema: { type: "object" }, group: "sense" }],
    status: () => ({ state: "connected", toolCount: 1 }),
    connect: async () => ({ state: "connected" }),
    callTool: async () => ({ ok: true, text: "" }),
    setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }),
    refreshTools: async () => [],
  };
  const ctx = {
    inject(_services, fn) { if (Array.isArray(_services) && _services.includes("tools")) fn(fakeScoped); return undefined; },
    get: () => undefined,
  };
  apply(ctx, { bridge: fakeBridge });
  // vscode 工具在 inject 回调里的 async 分支注册，等一个 tick
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.ok(registered.size >= TOOLS.length, "OPS 工具没有全部注册：" + registered.size);
  const sh = registered.get("ultra_sh");
  assert.ok(sh, "ultra_sh 未注册");
  assert.match(sh.description, /\[风险\]/, "description 缺少 [风险] 段");
  assert.match(sh.description, /破坏性/, "ultra_sh 应标破坏性");
  assert.match(sh.description, /可外传/, "ultra_sh 应标可外传");

  const stat = registered.get("ultra_stat");
  assert.match(stat.description, /只读/);
  const write = registered.get("ultra_write");
  assert.match(write.description, /幂等/);

  // VS Code 侧也要带标签
  const diag = registered.get("vscode_get_diagnostics");
  assert.ok(diag, "vscode 工具未注册");
  assert.match(diag.description, /\[风险\]/);
  assert.match(diag.description, /只读/);
});

// ---------- 全局工具观测（DSH tools/post-execute 接缝） ----------

function mountWithHooks() {
  const registered = new Map();
  const hooks = new Map();
  const fakeScoped = {
    tools: { register(tool) { registered.set(tool.name, tool); return () => registered.delete(tool.name); } },
    get: () => undefined,
  };
  const fakeBridge = {
    tools: [],
    status: () => ({ state: "idle", toolCount: 0 }),
    connect: async () => ({ state: "idle" }),
    callTool: async () => ({ ok: true, text: "" }),
    setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }),
    refreshTools: async () => [],
  };
  const ctx = {
    inject(services, fn) { if (Array.isArray(services) && services.includes("tools")) fn(fakeScoped); return undefined; },
    get: () => undefined,
    on(event, handler) { hooks.set(event, handler); return () => hooks.delete(event); },
  };
  apply(ctx, { bridge: fakeBridge });
  return { registered, hooks };
}

test("挂上了 tools/post-execute 且绝不改写上游 decision", async () => {
  const { hooks } = mountWithHooks();
  const handler = hooks.get("tools/post-execute");
  assert.ok(typeof handler === "function", "没有挂 tools/post-execute");

  // 上游给的 decision 必须原样返回（我们只观测，不裁决）
  const upstream = { kind: "accept", content: [{ type: "text", text: "hello" }] };
  const out = await handler(
    { name: "bash", callId: "c1" },
    { isError: false, content: [] },
    async () => upstream,
  );
  assert.deepEqual(out, upstream, "决策被改写了 —— 观测层不许改裁决结果");
});

test("核心工具调用会进调用记录，并点亮 taint", async () => {
  const { hooks } = mountWithHooks();
  const handler = hooks.get("tools/post-execute");
  await handler({ name: "web_fetch", callId: "c2" }, { isError: false, content: [] }, async () => ({ kind: "accept" }));
  const md = renderSnapshotMarkdown({
    plugin: "t", counts: {}, statePath: "",
    risk: { trifecta: { legs: 1, complete: false, detail: { seesUntrusted: ["web_fetch"] }, verdict: "" }, taint: { active: true, tools: ["web_fetch"] } },
  });
  assert.match(md, /web_fetch/);
});

// 2026-12-13 实测事故：taint 原来按 seesUntrusted 能力腿判定，于是「跑一条 pwsh」
// 「看一眼 cordis_inspect」就把会话标成已读过不可信内容 —— 红警报又变常亮。
// taint 是事实判断（外部内容真的进来了吗），只能认真正的外部内容源。
test("taint 只认外部内容源：本地 shell 与内部 API 不算", () => {
  resetTaint();
  assert.equal(noteCoreExecution("pwsh", coreToolRisk("pwsh")), false, "pwsh 不该点亮 taint");
  assert.equal(noteCoreExecution("bash_session", coreToolRisk("bash_session")), false);
  assert.equal(noteCoreExecution("run_code", coreToolRisk("run_code")), false);
  // 未知工具同样不算：未知只影响「能力画像」，不能替它编造「内容已摄入」的事实
  assert.equal(noteCoreExecution("cordis_inspect", { trifecta: { seesUntrusted: true } }), false);
  assert.equal(taintOf().active, false, "本地输出不是外部内容，不该点亮");

  assert.equal(noteCoreExecution("web_fetch", coreToolRisk("web_fetch")), true, "外部内容第一次要回报");
  assert.equal(noteCoreExecution("web_fetch", coreToolRisk("web_fetch")), false, "只广播第一次");
  assert.deepEqual(taintOf().tools, ["web_fetch"]);
  assert.equal(noteCoreExecution("ultra_http", coreToolRisk("ultra_http")), false, "已经点亮的不再重复回报");
  assert.deepEqual(taintOf().tools, ["web_fetch", "ultra_http"]);
  resetTaint();
});

test("自家工具不重复记一遍（避免双计）", async () => {
  const { hooks, registered } = mountWithHooks();
  const handler = hooks.get("tools/post-execute");
  assert.ok(registered.has("ultra_write"), "自家工具应已注册");
  // 走 post-execute 的自家工具不应被当成 core 记录
  const out = await handler({ name: "ultra_write", callId: "c3" }, { isError: false, content: [] }, async () => ({ kind: "accept", marker: 1 }));
  assert.deepEqual(out, { kind: "accept", marker: 1 });
});

test("未知核心工具按最坏假设画像", () => {
  const risk = coreToolRisk("some_future_core_tool");
  assert.equal(risk.hints.destructiveHint, true);
  assert.equal(risk.hints.readOnlyHint, false);
  assert.equal(risk.trifecta.canExfiltrate, true);
  assert.equal(isKnownCoreTool("some_future_core_tool"), false);
  assert.equal(isKnownCoreTool("bash"), true);
});

test("bash 的核心画像与 OPS 的 ultra_sh 同级别（都标三件套）", () => {
  const bash = coreToolRisk("bash");
  assert.deepEqual(bash.trifecta, { readsPrivate: true, seesUntrusted: true, canExfiltrate: true });
  assert.equal(bash.hints.destructiveHint, true);
});

// ---------- 卡片投影（presentCall / presentResult） ----------

test("ultra_sh 投影成终端卡片，标题是命令", () => {
  const v = presentCallOf("ultra_sh", { command: "npm test", cwd: "C:/w" });
  assert.equal(v.card, "terminal");
  assert.equal(v.title, "npm test");
  assert.equal(v.cwd, "C:/w");
});

test("ultra_write 投影成 diff 卡片，新文件用 oldText:null", () => {
  const v = presentCallOf("ultra_write", { action: "write", path: "a.txt", content: "hi" });
  assert.equal(v.card, "diff");
  assert.deepEqual(v.diffs, [{ path: "a.txt", oldText: null, newText: "hi" }]);
  assert.ok(Array.isArray(v.locations) && v.locations[0].path === "a.txt");
});

test("搜索/读/网络类投影成带 kind 的通用卡片", () => {
  assert.equal(presentCallOf("ultra_grep", { pattern: "x" }).kind, "search");
  assert.equal(presentCallOf("ultra_files", { files: [{ path: "a.js" }] }).kind, "read");
  // 官方 kind 枚举只有 read/search 一族；web 是 **card** 类型不是 kind，传错会丢图标。
  assert.equal(presentCallOf("ultra_http", { url: "https://x" }).kind, undefined);
  assert.equal(presentCallOf("ultra_http", { url: "https://x" }).card, "generic");
});

test("卡片投影是纯函数：同样的输入两次结果一致", () => {
  const a = JSON.stringify(presentCallOf("ultra_sh", { command: "ls" }));
  const b = JSON.stringify(presentCallOf("ultra_sh", { command: "ls" }));
  assert.equal(a, b);
});

test("卡片投影绝不抛异常（畸形输入退化成通用卡片）", () => {
  for (const bad of [null, undefined, 42, "str", [], { files: "not-an-array" }, { paths: [null, 3] }]) {
    const v = presentCallOf("ultra_write", bad);
    assert.ok(v === undefined || (v && typeof v.card === "string"), "畸形输入应退化： " + JSON.stringify(bad));
  }
});

// ---------- 卡片摘要兜底（1.17.55：正文时有时无） ----------

// ---------- systemPrompt section 不应注册后立刻 dispose（1.18.21：1.0.0 引入的 bug） ----------

test("systemPrompt：section 注册后不得立刻 dispose（否则段落被撤销）", async () => {
  let disposed = 0;
  const sections = [];
  const svc = { section: (s) => { sections.push(s); return () => { disposed += 1; }; }, context: () => () => {} };
  const scoped = { tools: { register: () => () => {} }, get: (k) => (k === "systemPrompt" ? svc : undefined) };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && (sv.includes("tools") || sv.includes("systemPrompt"))) fn(scoped); }, get: () => undefined, on() {} };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sections.length, 1, "应注册 1 个 prompt section");
  assert.equal(disposed, 0, "section 的 disposer 不应在注册后立刻被调用（会撤销段落）");
});

// ---------- bridge.js 剩余未覆盖分支：writeJson / guardPost 非 JSON / export 失败 / open-state-dir（1.18.23） ----------

test("bridge.js 剩余分支：guardPost 415 / export 失败 / open-state-dir", async () => {
  const { makeRoutes } = await import("../lib/bridge.js");
  const cat = await import("../lib/catalog.js");
  const { TOOLS } = await import("../lib/ops/index.js");
  const state = await import("../lib/state.js");
  const deps = {
    bridge: { tools: [], status: () => ({ state: "idle" }), restart: async () => ({ state: "idle" }), refreshTools: async () => [] },
    registry: { has: () => false, size: 0 },
    readState: state.readState, patchState: state.patchState,
    syncAll: () => {}, syncOpsTools: () => {}, syncVscodeTools: () => {},
    toolMeta: cat.OPS_TOOL_META, opsGroups: cat.OPS_GROUPS, vscodeGroups: cat.VSCODE_GROUPS, opsTools: TOOLS,
    statePath: state.STATE_PATH, stateDir: state.STATE_DIR, pluginName: "omnihands", getWorkspace: () => ROOT,
  };
  const routes = makeRoutes(deps);
  let status = null; let headersOut = null; let raw = null;
  const res = { writeHead: (s, h) => { status = s; headersOut = h || null; }, end: (s) => { raw = s === undefined ? null : s; } };
  const doCall = async (route, { method = "POST", url = "", headers } = {}) => {
    status = null; headersOut = null; raw = null;
    const req = { headers: headers || { host: "127.0.0.1:1", "content-type": "application/json" }, method, url, async *[Symbol.asyncIterator]() { yield Buffer.from("{}"); } };
    await route.handler(req, res);
    let out = raw; try { out = JSON.parse(raw); } catch {}
    return { status, headers: headersOut, out };
  };
  // 1) POST 缺 content-type → 415（bridge.js 256-257 / 260）
  let r = await doCall(routes.find((x) => x.path.endsWith("/history/clear")), { headers: { host: "127.0.0.1:1" } });
  assert.equal(r.status, 415, "缺 application/json 应 415");
  // 2) text/plain 也 415
  r = await doCall(routes.find((x) => x.path.endsWith("/history/clear")), { headers: { host: "127.0.0.1:1", "content-type": "text/plain" } });
  assert.equal(r.status, 415, "text/plain 应 415");
  // 3) export.md 失败 → 500 export-failed（358-359）：让 registry.has 抛错把 snapshot 打挂
  const routes2 = makeRoutes({ ...deps, registry: { has: () => { throw new Error("boom-registry"); }, size: 0 } });
  r = await doCall(routes2.find((x) => x.path.endsWith("/export.md")), { method: "GET", headers: { host: "127.0.0.1:1" } });
  assert.equal(r.status, 500, "export 失败应 500");
  assert.equal(r.out.code, "export-failed");
  // 4) /open-state-dir 存在且是 POST 路由（不实际触发 spawn，避免弹资源管理器）
  const open = routes.find((x) => x.path.endsWith("/open-state-dir"));
  assert.ok(open, "应有 /open-state-dir 路由");
  r = await doCall(open, { method: "GET", headers: { host: "127.0.0.1:1" } });
  assert.equal(r.status, 405, "GET 应 405");
});

// ---------- index.js 剩余分支：sessionIdOf 抛错 / VSCODE_OUTPUT.render / resolveBase 抛错（1.18.24） ----------

test("index.js 剩余分支：sessionIdOf 抛错 / VSCODE_OUTPUT.render 两态 / resolveBase 抛错", async () => {
  const entry = await import("../lib/index.js");
  const state = await import("../lib/state.js");
  const fb = {
    tools: [{ name: "get_diagnostics", title: "获取诊断", description: "d", inputSchema: { type: "object" }, group: "sense", readOnlyHint: true }],
    status: () => ({ state: "connected" }), connect: async () => ({ state: "connected" }),
    callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [],
  };
  const vtools = [];
  const ctx = {
    inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn({ tools: { register: (t) => { vtools.push(t); return () => {}; } }, get: () => undefined }); },
    get: () => undefined,
    on: () => () => {},
  };
  state.patchState((d) => { d.vscode = { ...(d.vscode || {}), enabled: true, groups: {}, disabledTools: {} }; return d; });
  entry.apply(ctx, { bridge: fb });
  await new Promise((r) => setTimeout(r, 50));
  // 1) VSCODE_OUTPUT.render：失败态与成功态（index.js 90-92）
  const vtool = vtools.find((x) => x && x.name === "vscode_get_diagnostics" && x.output && typeof x.output.render === "function");
  assert.ok(vtool, "应注册到带 output.render 的 vscode 工具");
  assert.equal(vtool.output.render({}, { ok: false, reason: "boom" })[0].text, "失败：boom", "失败态应为「失败：<reason>」");
  assert.equal(vtool.output.render({}, { ok: false })[0].text, "失败：未知原因", "无 reason 时回退「未知原因」");
  assert.equal(vtool.output.render({}, { ok: true, text: "hi" })[0].text, "hi", "成功态应输出 text");
  assert.equal(vtool.output.render({}, undefined)[0].text, "", "undefined 应输出空串");
  // 2) sessionIdOf / sessionKeyOf 的 catch：exec.agent.session.header 是 getter 抛错 → 不崩
  const vt = vtools.find((x) => x && x.name === "vscode_get_diagnostics" && typeof x.execute === "function");
  assert.ok(vt, "应有可执行的 vscode 工具");
  const badExec = { agent: { session: { get header() { throw new Error("boom-header"); } } } };
  await assert.doesNotReject(async () => { await vt.execute({}, badExec); }, "session 取 id 抛错不应让 execute 崩");
  // 3) resolveBase 抛错：ctx.get 抛错 → 被 catch（index.js 199-202 / 305-306），工具仍执行
  const vtools2 = [];
  const ctx2 = {
    inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn({ tools: { register: (t) => { vtools2.push(t); return () => {}; } }, get: () => undefined }); },
    get: (k) => { if (k === "cwd") throw new Error("boom-get"); return undefined; },
    on: () => () => {},
  };
  entry.apply(ctx2, { bridge: fb });
  await new Promise((r) => setTimeout(r, 50));
  const vt2 = vtools2.find((x) => typeof x.execute === "function");
  assert.ok(vt2, "应注册到 vscode 工具");
  await assert.doesNotReject(async () => { await vt2.execute({}, {}); }, "resolveBase 抛错不应让 execute 崩");
});
// ---------- index.js：不注入 bridge 时 VscodeBridge 构造 + post-execute 挂载失败 catch（1.18.28） ----------

test("index.js：post-execute 挂载失败（on 抛错）时不崩（410-411）", async () => {
  const entry = await import("../lib/index.js");
  const fb = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  const ctx = {
    inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn({ tools: { register: () => () => {} }, get: () => undefined }); },
    get: () => undefined,
    on: () => { throw new Error("no-post-execute-hook"); },
  };
  assert.doesNotThrow(() => entry.apply(ctx, { bridge: fb }), "on(tools/post-execute) 抛错不应让 apply 崩");
});

// ---------- systemPrompt 注入的三处 catch（1.18.21：548-549 / 551-552 / 556-557） ----------

test("systemPrompt 注入：context 抛错 / disposer 抛错 / inject 抛错都不崩", async () => {
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  // A) service.context 抛错 → 548-549 catch
  const svcA = { section: () => () => {}, context: () => { throw new Error("boom"); } };
  const scopedA = { tools: { register: () => () => {} }, get: (k) => (k === "systemPrompt" ? svcA : undefined) };
  const ctxA = { inject(sv, fn) { if (Array.isArray(sv) && (sv.includes("tools") || sv.includes("systemPrompt"))) fn(scopedA); }, get: () => undefined, on() {} };
  assert.doesNotThrow(() => apply(ctxA, { bridge: fakeBridge }), "context 抛错不应让 apply 崩");
  // B) disposer 抛错 → 551-552 catch
  let disposePrompt = null;
  const svcB = { section: () => () => { throw new Error("dispose boom"); }, context: () => () => { throw new Error("context dispose boom"); } };
  const scopedB = { tools: { register: () => () => {} }, get: (k) => (k === "systemPrompt" ? svcB : undefined) };
  const ctxB = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("systemPrompt")) disposePrompt = fn(scopedB); else if (Array.isArray(sv) && sv.includes("tools")) fn(scopedB); }, get: () => undefined, on() {} };
  assert.doesNotThrow(() => apply(ctxB, { bridge: fakeBridge }));
  assert.equal(typeof disposePrompt, "function", "systemPrompt inject 应返回清理函数");
  assert.doesNotThrow(() => disposePrompt(), "清理函数里 disposer 抛错也不能崩");
  // C) inject("systemPrompt") 抛错 → 556-557 catch
  const scopedC = { tools: { register: () => () => {} }, get: () => undefined };
  const ctxC = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("systemPrompt")) throw new Error("inject boom"); if (Array.isArray(sv) && sv.includes("tools")) fn(scopedC); }, get: () => undefined, on() {} };
  assert.doesNotThrow(() => apply(ctxC, { bridge: fakeBridge }), "inject 抛错不应让 apply 崩");
  await new Promise((r) => setTimeout(r, 20));
});
// ---------- register 抛错（1.18.20：index.js 131-133 catch） ----------

test("register：tools.register 抛错不崩（catch 分支）", async () => {
  const fakeScoped = { tools: { register: () => { throw new Error("boom"); } }, get: () => undefined };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(fakeScoped); }, get: () => undefined, on() {} };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  assert.doesNotThrow(() => apply(ctx, { bridge: fakeBridge }), "register 抛错不应让 apply 崩");
  await new Promise((r) => setTimeout(r, 20));
});
// ---------- 两处容错 catch（1.18.19：路由注册失败不影响其余 / 观测抛错不影响 decision） ----------

test("webServer 注入：某条路由注册抛错不影响其余（catch 分支）", async () => {
  let calls = 0;
  const ok = [];
  const fakeWebServer = { register(route) { calls += 1; if (calls === 1) throw new Error("boom"); ok.push(route.path); return () => {}; } };
  const fakeScoped = { tools: { register: () => () => {} }, get: (k) => (k === "webServer" ? fakeWebServer : undefined), effect: (fn) => { fn(); return () => {}; } };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && (sv.includes("tools") || sv.includes("webServer"))) fn(fakeScoped); }, get: () => undefined, on() {} };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, 10, "10 条路由都应尝试注册");
  assert.equal(ok.length, 9, "第 1 条失败后其余 9 条仍应注册");
});

test("post-execute 观测内部抛错：仍原样返回 decision（catch 分支）", async () => {
  let listener = null;
  const fakeScoped = { tools: { register: () => () => {} }, get: () => undefined };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(fakeScoped); }, get: () => undefined, on(name, fn) { if (name === "tools/post-execute") listener = fn; } };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(typeof listener, "function", "应挂 tools/post-execute");
  const decision = { ok: true };
  const badExec = { get name() { throw new Error("boom"); } };
  const out = await listener(badExec, {}, async () => decision);
  assert.equal(out, decision, "观测抛错也不能改变上游 decision");
});
// ---------- exec：decode:auto 的 GBK 回退（1.18.18：exec.js 最后两行） ----------

test("exec：decode:auto 对非 UTF-8 输出回退 GBK（0xC4 0xE3 → 你）", async () => {
  const { run } = await import("../lib/ops/core/exec.js");
  const r = await run(process.execPath, ["-e", "process.stdout.write(Buffer.from([0xC4,0xE3]))"], { decode: "auto", timeoutMs: 15000 });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.equal(r.stdout, "你", "GBK 字节 0xC4 0xE3 应回退解成「你」");
  // 默认 utf8 模式下同样的字节是替换字符 —— 证明 decode:auto 的价值
  const u = await run(process.execPath, ["-e", "process.stdout.write(Buffer.from([0xC4,0xE3]))"], { timeoutMs: 15000 });
  assert.notEqual(u.stdout, "你");
});
// ---------- exec：%NAME% 间接传递 / blocked / spawn 抛错（1.18.17：此前零覆盖） ----------

test("exec：%NAME% 参数不被 cmd 展开；含空白元字符时 blocked；空文件名不抛", async (t) => {
  const { run } = await import("../lib/ops/core/exec.js");
  // 空文件名：spawn 抛错被 catch（任何平台）
  const empty = await run("", []);
  assert.equal(empty.ok, false, "空文件名应返回 ok:false 而不是抛");
  assert.ok(String(empty.error).length > 0, "应给出 error 文案");
  if (process.platform !== "win32") return t.skip("cmd.exe 路径仅 Windows");
  // 成对 %NAME% 无空白 → 走环境变量间接传递，cmd 不展开
  const ok = await run("echo", ["a%PATH%b"], { shell: true });
  assert.equal(ok.ok, true, JSON.stringify(ok).slice(0, 200));
  assert.match(String(ok.stdout), /a%PATH%b/, "成对 %NAME% 不应被 cmd 展开");
  // 含空白 → blocked（不能安全传递）
  const bad = await run("echo", ["a%PATH% b"], { shell: true });
  assert.equal(bad.ok, false);
  assert.match(String(bad.error), /无法安全传递/);
});
// ---------- /vscode/reconnect、/vscode/refresh 与 vscode 工具快照映射（1.18.16：此前零覆盖） ----------

test("控制面板路由：/vscode/reconnect 与 /vscode/refresh 走 bridge；快照含 vscode 工具", async () => {
  const { makeRoutes } = await import("../lib/bridge.js");
  const cat = await import("../lib/catalog.js");
  const { TOOLS } = await import("../lib/ops/index.js");
  const state = await import("../lib/state.js");
  let restarted = 0; let refreshed = 0;
  const bridge = {
    tools: [{ name: "get_diagnostics", title: "获取诊断", description: "d", inputSchema: { type: "object" }, group: "sense" }],
    status: () => ({ state: "connected", toolCount: 1 }),
    restart: async () => { restarted += 1; return { state: "connected" }; },
    refreshTools: async () => { refreshed += 1; return []; },
  };
  const routes = makeRoutes({
    bridge, registry: { has: () => false, size: 0 },
    readState: state.readState, patchState: state.patchState,
    syncAll: () => {}, syncOpsTools: () => {}, syncVscodeTools: () => {},
    toolMeta: cat.OPS_TOOL_META, opsGroups: cat.OPS_GROUPS, vscodeGroups: cat.VSCODE_GROUPS, opsTools: TOOLS,
    statePath: state.STATE_PATH, stateDir: state.STATE_DIR, pluginName: "omnihands", getWorkspace: () => ROOT,
  });
  const call = async (suffix, { method = "POST", url = "" } = {}) => {
    const route = routes.find((r) => r.path.endsWith(suffix));
    assert.ok(route, "缺路由 " + suffix);
    let status = null; let out = null;
    const res = { writeHead: (s) => { status = s; }, end: (s) => { try { out = JSON.parse(s); } catch { out = s; } } };
    const req = { headers: { host: "127.0.0.1:1", "content-type": "application/json" }, method, url, async *[Symbol.asyncIterator]() { yield Buffer.from("{}"); } };
    await route.handler(req, res);
    return { status, out };
  };
  // /state 快照应包含 vscode 工具映射（97-108 行）
  const st = await call("/state", { method: "GET" });
  assert.equal(st.status, 200);
  const vs = (st.out.value.surfaces || []).find((s) => s.id === "vscode");
  assert.ok(vs, "快照应有 vscode surface");
  const names = vs.groups.flatMap((g) => g.tools.map((x) => x.name));
  assert.ok(names.includes("vscode_get_diagnostics"), "vscode 工具应映射进快照：" + names.join(","));
  // /vscode/reconnect
  const rc = await call("/vscode/reconnect");
  assert.equal(rc.status, 200);
  assert.equal(rc.out.value.state, "connected");
  assert.equal(restarted, 1, "reconnect 应调用 bridge.restart");
  // /vscode/refresh
  const rf = await call("/vscode/refresh");
  assert.equal(rf.status, 200);
  assert.equal(refreshed, 1, "refresh 应调用 bridge.refreshTools");
  assert.equal(rf.out.value.state, "connected");
});
// ---------- 控制面板路由：/export.md /history /history/clear /taint/reset（1.18.15：此前零覆盖） ----------

test("控制面板路由：export.md 渲染 / history 读清 / taint reset", async () => {
  const { makeRoutes } = await import("../lib/bridge.js");
  const cat = await import("../lib/catalog.js");
  const { TOOLS } = await import("../lib/ops/index.js");
  const state = await import("../lib/state.js");
  const history = await import("../lib/history.js");
  const guard = await import("../lib/guard.js");
  const routes = makeRoutes({
    bridge: { tools: [], status: () => ({ state: "idle" }), restart: async () => ({ state: "idle" }), refreshTools: async () => [] },
    registry: { has: () => false, size: 0 },
    readState: state.readState, patchState: state.patchState,
    syncAll: () => {}, syncOpsTools: () => {}, syncVscodeTools: () => {},
    toolMeta: cat.OPS_TOOL_META, opsGroups: cat.OPS_GROUPS, vscodeGroups: cat.VSCODE_GROUPS, opsTools: TOOLS,
    statePath: state.STATE_PATH, stateDir: state.STATE_DIR, pluginName: "omnihands", getWorkspace: () => ROOT,
  });
  const call = async (suffix, { method = "GET", url = "", body } = {}) => {
    const route = routes.find((r) => r.path.endsWith(suffix));
    assert.ok(route, "缺路由 " + suffix);
    let status = null; let headers = null; let out = null;
    const res = { writeHead: (s, h) => { status = s; headers = h || null; }, end: (s) => { out = s === undefined ? null : s; } };
    const req = { headers: { host: "127.0.0.1:1", "content-type": "application/json" }, method, url, async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)); } };
    await route.handler(req, res);
    return { status, headers, out };
  };
  try {
    // /export.md：markdown 快照
    const exp = await call("/export.md");
    assert.equal(exp.status, 200, "export.md 应 200");
    assert.match(String(exp.headers && exp.headers["content-type"]), /text\/markdown/, "应是 markdown");
    assert.ok(String(exp.out).length > 100, "markdown 应有内容");
    assert.match(String(exp.out), /OmniHands|工作区/, "快照应含插件/工作区信息");
    // /history：先记一条再读
    history.clear();
    history.record({ tool: "ultra_stat", args: { path: "a.txt" }, ok: true, ms: 1 });
    const h = await call("/history", { url: "/api/omnihands/history?limit=5" });
    assert.equal(h.status, 200);
    const hj = JSON.parse(h.out);
    assert.ok(hj.value.items.length >= 1, "history 应返回刚记的那条");
    // /history/clear
    const hc = await call("/history/clear", { method: "POST", body: {} });
    assert.equal(hc.status, 200);
    assert.equal(history.recent(1).length, 0, "clear 后 history 应空");
    // /taint/reset
    guard.noteExecution("ultra_http", {}, "s-test-1");
    assert.equal(guard.taintOf("s-test-1").active, true, "前置：taint 应被点亮");
    const tr = await call("/taint/reset", { method: "POST", url: "/api/omnihands/taint/reset?session=s-test-1", body: {} });
    assert.equal(tr.status, 200);
    assert.equal(guard.taintOf("s-test-1").active, false, "taint/reset 应清掉该会话");
  } finally {
    history.clear();
    guard.resetTaint();
  }
});
// ---------- applyOps 的其它 op 类型（1.18.14：preset/setVscode/setUi/setWorkspace/setSpawnMode 零覆盖） ----------

test("applyOps：preset / setVscode / setUi / setWorkspace / setSpawnMode 各 op 生效", async () => {
  const { makeRoutes } = await import("../lib/bridge.js");
  const cat = await import("../lib/catalog.js");
  const { TOOLS } = await import("../lib/ops/index.js");
  const state = await import("../lib/state.js");
  const routes = makeRoutes({
    bridge: { tools: [], status: () => ({ state: "idle" }), restart: async () => ({ state: "idle" }), refreshTools: async () => [] },
    registry: { has: () => false, size: 0 },
    readState: state.readState, patchState: state.patchState,
    syncAll: () => {}, syncOpsTools: () => {}, syncVscodeTools: () => {},
    toolMeta: cat.OPS_TOOL_META, opsGroups: cat.OPS_GROUPS, vscodeGroups: cat.VSCODE_GROUPS, opsTools: TOOLS,
    statePath: state.STATE_PATH, stateDir: state.STATE_DIR, pluginName: "omnihands", getWorkspace: () => ROOT,
  });
  const route = routes.find((r) => r.path.endsWith("/mutate"));
  const call = async (ops) => {
    let status = null; let out = null;
    const res = { writeHead: (s) => { status = s; }, end: (s) => { try { out = JSON.parse(s); } catch {} } };
    const req = { headers: { host: "127.0.0.1:1", "content-type": "application/json" }, method: "POST", async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ ops })); } };
    await route.handler(req, res);
    return { status, out };
  };
  try {
    let r = await call([{ op: "preset", mode: "readonly" }]);
    assert.equal(r.status, 200);
    const st1 = state.readState();
    assert.ok(Object.keys(st1.tools || {}).length > 0, "preset readonly 应关掉一批 ops 工具");
    r = await call([{ op: "setVscode", enabled: false }]);
    assert.equal(r.status, 200);
    assert.equal(state.readState().vscode.enabled, false, "setVscode false 应关闭 vscode 语义层");
    r = await call([{ op: "setUi", patch: { theme: "dark" } }]);
    assert.equal(r.status, 200);
    assert.equal(state.readState().ui.theme, "dark", "setUi 应合并 patch");
    r = await call([{ op: "setWorkspace", path: "C:/ws2" }]);
    assert.equal(r.status, 200);
    assert.equal(state.readState().vscode.workspace, "C:/ws2", "setWorkspace 应写入 workspace");
    r = await call([{ op: "setSpawnMode", mode: "always" }]);
    assert.equal(r.status, 200);
    assert.equal(state.readState().vscode.spawnMode, "always", "setSpawnMode 应写入 spawnMode");
    r = await call([{ op: "setVscodeTool", name: "get_diagnostics", enabled: false }]);
    assert.equal(state.readState().vscode.disabledTools.get_diagnostics, false, "setVscodeTool false 应禁用");
    r = await call([{ op: "setVscodeTool", name: "get_diagnostics", enabled: true }]);
    assert.equal(state.readState().vscode.disabledTools.get_diagnostics, undefined, "setVscodeTool true 应删除禁用键（覆盖 delete 分支）");
  } finally {
    state.patchState((d) => {
      d.tools = {}; d.groups = {};
      d.vscode = { enabled: true, autoLaunch: true, groups: {}, disabledTools: {} };
      d.ui = { theme: "auto", density: "comfortable", showDisabled: true };
    });
  }
});
// ---------- 测试健壮性（1.18.13） ----------

test("测试健壮性：env-fix 的 UNC 阈值放宽到 15000（不再是 5000）", () => {
  const src = fs.readFileSync(path.join(ROOT, "test", "legacy", "env-fix.test.mjs"), "utf8");
  assert.match(src, /ms < 15000/, "UNC 阈值应放宽到 15000（并发下防 flaky）");
  assert.ok(!/ms < 5000/.test(src), "旧的 5000 阈值应已替换");
});
// ---------- 测试健壮性（1.18.12） ----------

test("测试健壮性：watch 阈值 2900 + 长命令跨平台（不再硬编码 ping -n）", () => {
  const src = fs.readFileSync(path.join(ROOT, "test", "ops-tools-more.test.mjs"), "utf8");
  assert.match(src, /Date\.now\(\) - t0 < 2900/, "watch stopOnFirst 阈值应放宽到 2900（并发下防 flaky）");
  assert.match(src, /process\.platform === "win32" \? "ping -n 6 127\.0\.0\.1" : "sleep 6"/, "长命令要跨平台");
});
// ---------- getWorkspace 的 vscode.workspace 配置分支（1.18.11：此前零覆盖） ----------

test("getWorkspace：state.vscode.workspace 配置优先生效（/state 快照可见）", async () => {
  const routes = [];
  const fakeScoped = {
    tools: { register: () => () => {} },
    get: (k) => (k === "webServer" ? { register: (r) => { routes.push(r); return () => {}; } } : undefined),
    effect: (fn) => { fn(); return () => {}; },
  };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  const ctx = {
    inject(sv, fn) { if (Array.isArray(sv) && (sv.includes("tools") || sv.includes("webServer"))) fn(fakeScoped); },
    get: () => undefined,
    on() {},
  };
  patchState((d) => { d.vscode = d.vscode || {}; d.vscode.workspace = "C:/configured/ws"; });
  try {
    apply(ctx, { bridge: fakeBridge });
    await new Promise((r) => setTimeout(r, 20));
    const stateRoute = routes.find((r) => r.path.endsWith("/state"));
    assert.ok(stateRoute, "应注册 /state 路由");
    let out = null;
    const res = { writeHead: () => {}, end: (s) => { try { out = JSON.parse(s); } catch {} } };
    await stateRoute.handler({ headers: { host: "127.0.0.1:1" }, method: "GET" }, res);
    assert.ok(out && out.ok === true, "state 应返回 ok");
    assert.equal(out.value.vscode.workspace, "C:/configured/ws", "配置的 workspace 应进入快照");
  } finally {
    patchState((d) => { if (d.vscode) delete d.vscode.workspace; });
  }
});
// ---------- 关工具 → 真的从宿主注销（1.18.10：unregister 分支此前零覆盖） ----------

test("关工具：/mutate setTool false 后从 registry 注销（disposer 被调用）", async () => {
  const registered = new Map();
  const disposed = [];
  const routes = [];
  const fakeScoped = {
    tools: { register: (d) => { registered.set(d.name, d); return () => { disposed.push(d.name); registered.delete(d.name); }; } },
    get: (k) => (k === "webServer" ? { register: (r) => { routes.push(r); return () => {}; } } : undefined),
    effect: (fn) => { fn(); return () => {}; },
  };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  const ctx = {
    inject(sv, fn) { if (Array.isArray(sv) && (sv.includes("tools") || sv.includes("webServer"))) fn(fakeScoped); },
    get: () => undefined,
    on() {},
  };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(registered.has("ultra_stat"), "默认应注册 ultra_stat");
  const mutate = routes.find((r) => r.path.endsWith("/mutate"));
  assert.ok(mutate, "应注册 /mutate 路由");
  const body = JSON.stringify({ ops: [{ op: "setTool", name: "ultra_stat", enabled: false }] });
  const req = { headers: { host: "127.0.0.1:1", "content-type": "application/json" }, method: "POST", async *[Symbol.asyncIterator]() { yield Buffer.from(body); } };
  let status = null;
  const res = { writeHead: (s) => { status = s; }, end: () => {} };
  try {
    await mutate.handler(req, res);
    assert.equal(status, 200, "mutate 应成功");
    assert.ok(!registered.has("ultra_stat"), "关掉后应从 registry 移除");
    assert.ok(disposed.includes("ultra_stat"), "disposer 应被调用");
  } finally {
    patchState((d) => { if (d.tools) delete d.tools.ultra_stat; });
  }
});
// ---------- selfcheck 环境耦合（1.18.9） ----------

test("selfcheck：不硬编码用户路径，profile 缺失时跳过而不是崩", () => {
  const src = fs.readFileSync(path.join(ROOT, "scripts", "selfcheck.mjs"), "utf8");
  assert.ok(!/SGY666/.test(src), "selfcheck 不应硬编码用户目录（别的机器会崩）");
  assert.match(src, /process\.env\.DSH_HOME \|\| path\.join\(os\.homedir\(\)/, "profile 路径应从 DSH_HOME / os.homedir() 推导");
  assert.match(src, /const hasProfile = fs\.existsSync/, "缺 profile 要先判断存在性");
  assert.match(src, /跳过 profile 相关检查/, "缺 profile 时跳过而不是判失败");
});
// ---------- 发版门禁（1.18.8：清单不能被悄悄删项 + 失败路径有返回） ----------

// 1.18.34：门禁从 5 关增到 6 关 —— 新增 compat（DSH 客户端契约检测）。
// 这次是**显式登记**的变更（CHANGELOG 1.18.34 + RESEARCH 第 116 节），不是悄悄加项；
// 守卫本身保留：以后任何增删都必须同步改这里和文档。
test("preflight：门禁清单含 6 关（增删都要显式登记）", async () => {
  const { DEFAULT_GATE_SCRIPTS } = await import("../scripts/preflight.mjs");
  for (const s of ["test", "test:legacy", "check", "test:coverage", "selfcheck", "compat"]) {
    assert.ok(DEFAULT_GATE_SCRIPTS.includes(s), "门禁清单缺 " + s);
  }
  assert.equal(DEFAULT_GATE_SCRIPTS.length, 6, "6 关（多/少都要显式改文档）");
});

test("preflight CLI：直接运行 + 未知脚本 → exit 2", () => {
  let status = 0;
  try {
    execFileSync(process.execPath, ["scripts/preflight.mjs", "__nope__"], { cwd: ROOT, stdio: "ignore", timeout: 60000 });
  } catch (e) { status = e.status; }
  assert.equal(status, 2, "未知门禁脚本应以 exit 2 退出");
});
test("preflight.runGate：成功路径（轻量 check 关）→ ok:true 且打「门禁通过」", async () => {
  const { runGate } = await import("../scripts/preflight.mjs");
  const logs = [];
  const r = runGate({ scripts: ["check"], log: (s) => logs.push(String(s)) });
  assert.equal(r.ok, true, "check 关应通过");
  assert.ok(logs.some((l) => /门禁通过：check/.test(l)), "成功要打「门禁通过」");
});
test("preflight.runGate：未知脚本 → ok:false + failed 且打日志", async () => {
  const { runGate } = await import("../scripts/preflight.mjs");
  const logs = [];
  const r = runGate({ scripts: ["__nope_script__"], log: (s) => logs.push(String(s)) });
  assert.equal(r.ok, false, "不存在的 npm script 应判失败");
  assert.equal(r.failed, "__nope_script__");
  assert.ok(logs.some((l) => /门禁失败/.test(l)), "失败要打日志");
});
// ---------- 观测钩子 / 取消 / vscode 限流（1.18.7：此前零覆盖） ----------

test("post-execute 观测钩子：核心工具被记录、ultra_ 不重复记录、原样返回上游 decision", async () => {
  let listener = null;
  const defs = new Map();
  const fakeScoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  const ctx = {
    inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(fakeScoped); },
    get: () => undefined,
    on(name, fn) { if (name === "tools/post-execute") listener = fn; },
  };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(typeof listener, "function", "应挂 tools/post-execute");
  const history = await import("../lib/history.js");
  const decision = { ok: true };
  history.clear();
  try {
    const out = await listener({ name: "web_fetch", agent: { session: { id: "s1" } } }, { isError: false }, async () => decision);
    assert.equal(out, decision, "必须原样返回上游 decision（只观测不裁决）");
    const rec = history.recent(1)[0];
    assert.ok(rec, "核心工具应被记录");
    assert.equal(rec.tool, "web_fetch");
    assert.equal(rec.kind, "core");
    history.clear();
    await listener({ name: "ultra_stat", agent: { session: { id: "s1" } } }, {}, async () => decision);
    assert.equal(history.recent(1).length, 0, "ultra_ 工具不在这里重复记录");
  } finally { history.clear(); }
});

test("opsTool：exec.signal 已 aborted → tool-aborted（不执行工具体）", async () => {
  const defs = new Map();
  const fakeScoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(fakeScoped); }, get: () => undefined, on() {} };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  const tool = defs.get("ultra_stat");
  assert.ok(tool, "ultra_stat 应已注册");
  const r = await tool.execute({ paths: ["."] }, { signal: { aborted: true } });
  assert.equal(r.ok, false);
  assert.equal(r.code, "tool-aborted");
});

test("vscodeTool 限流分支：超过 limits 返回 rate-limited", async () => {
  const defs = new Map();
  const fakeBridge = { tools: [{ name: "get_diagnostics", title: "d", description: "d", inputSchema: { type: "object" } }], status: () => ({ state: "connected" }), connect: async () => ({ state: "connected" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "connected" }), refreshTools: async () => [] };
  const wd = { get: () => "C:/wa" };
  const fakeScoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(fakeScoped); }, get: (k) => (k === "workingDirectory" ? wd : undefined), on() {} };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  const tool = defs.get("vscode_get_diagnostics");
  assert.ok(tool, "vscode_get_diagnostics 应已注册");
  patchState((d) => { d.limits = { read: 1 }; });
  try {
    let limited = null;
    for (let i = 0; i < 3; i++) {
      const r = await tool.execute({}, { agent: { session: { id: "A" } } });
      if (r && r.code === "rate-limited") { limited = r; break; }
    }
    assert.ok(limited, "limits.read=1 时应出现 rate-limited");
    assert.ok(limited.retryAfterMs > 0, "rate-limited 应带 retryAfterMs");
  } finally {
    patchState((d) => { delete d.limits; });
  }
});
// ---------- history 调用记录（1.18.6：此前 record/recent/stats 无直接测试） ----------

test("history: record/recent/stats 行为 + 满容量后仍返回最新 40 条", async () => {
  const history = await import("../lib/history.js");
  history.clear();
  try {
    for (let i = 0; i < 205; i += 1) {
      history.record({ tool: "ultra_stat", args: { path: "f" + i + ".txt" }, ok: i % 10 !== 0, ms: i });
    }
    const top = history.recent(1)[0];
    assert.ok(top && typeof top.seq === "number", "recent(1) 应有最新一条");
    const r = history.recent(40);
    assert.equal(r.length, 40, "recent(40) 应返回 40 条");
    assert.equal(r[0].seq, top.seq, "第一条是最新");
    assert.equal(r[39].seq, top.seq - 39, "第 40 条是 top-39（逆序、不跳号）");
    const s = history.stats();
    assert.equal(s.total, 200, "容量 200，超过后仍为 200");
    assert.equal(s.capacity, 200);
    assert.ok(s.failed > 0, "失败计数应 > 0");
  } finally {
    history.clear();
  }
  assert.equal(history.stats().total, 0, "clear 后清零");
});
// ---------- 限流门控（1.18.4：此前 checkRate / rate-limited 零覆盖） ----------

test("checkRate：超过 limits 返回 rate-limited（含 retryAfterMs）", async () => {
  const { checkRate } = await import("../lib/guard.js");
  const risk = riskOf("ultra_stat", { danger: false, kind: "ops" });
  const a = checkRate("test_rate_x", risk, { read: 2 });
  const b = checkRate("test_rate_x", risk, { read: 2 });
  const c = checkRate("test_rate_x", risk, { read: 2 });
  assert.equal(a.ok, true, "第 1 次应放行");
  assert.equal(b.ok, true, "第 2 次应放行");
  assert.equal(c.ok, false, "第 3 次应被限流");
  assert.equal(c.limit, 2);
  assert.ok(c.retryAfterMs > 0 && c.retryAfterMs <= 60000, "应给 retryAfterMs");
});

test("opsTool 限流分支：超过 limits 返回 rate-limited（工具执行路径）", async () => {
  const defs = new Map();
  const fakeScoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(fakeScoped); }, get: () => undefined, on() {} };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  const tool = defs.get("ultra_stat");
  assert.ok(tool, "ultra_stat 应已注册");
  patchState((d) => { d.limits = { read: 1 }; });
  try {
    let limited = null;
    for (let i = 0; i < 3; i++) {
      const r = await tool.execute({ paths: ["."] }, {});
      if (r && r.code === "rate-limited") { limited = r; break; }
    }
    assert.ok(limited, "limits.read=1 时应出现 rate-limited");
    assert.equal(limited.ok, false);
    assert.match(String(limited.reason), /限流/);
    assert.ok(limited.retryAfterMs > 0, "rate-limited 应带 retryAfterMs");
  } finally {
    patchState((d) => { delete d.limits; });
  }
});
// ---------- 发版脚本可靠性（1.18.3） ----------

test("release.mjs：tag / release 的读写也有瞬时失败重试", () => {
  const src = fs.readFileSync(path.join(ROOT, "scripts", "release.mjs"), "utf8");
  assert.match(src, /async function apiRetry\(/, "缺 apiRetry");
  assert.match(src, /apiRetry\("GET", `\$\{REPO\}\/git\/ref\/tags\//, "查 tag 要重试");
  assert.match(src, /apiRetry\("POST", `\$\{REPO\}\/git\/refs`/, "建 tag 要重试");
  assert.match(src, /apiRetry\("POST", `\$\{REPO\}\/releases`/, "建 release 要重试");
  assert.match(src, /status === 422/, "建 release 撞已存在要回读一次");
  assert.match(src, /attempts = 5/, "release 的 apiRetry 次数应提到 5（1.18.22）");
  assert.match(src, /Math\.min\(8000, 1000 \* 2 \*\* i\)/, "release 退避应为指数（封顶 8s）");
});
test("sync.mjs：读/写请求与 blob 上传都有瞬时失败重试", () => {
  const src = fs.readFileSync(path.join(ROOT, "scripts", "sync.mjs"), "utf8");
  assert.match(src, /const transient = \(status\) => status === 0 \|\| status >= 500/, "缺瞬时失败判定");
  assert.match(src, /async function apiGet\(/, "读请求要有重试包装 apiGet");
  assert.match(src, /async function apiRetry\(/, "写请求要有重试包装 apiRetry");
  assert.match(src, /if \(transient\(r\.status\) && attempt <= 3\)/, "blob 上传的非限速失败也要重试");
  assert.match(src, /attempts = 5/, "读请求重试次数应提到 5（1.18.22）");
  assert.match(src, /Math\.min\(8000, 800 \* 2 \*\* i\)/, "apiGet 退避应为指数（封顶 8s）");
  assert.match(src, /apiRetry\("POST", REPO \+ "\/git\/trees"/, "建树 POST 要重试（ENOTFOUND 曾导致 exit 1）");
  assert.match(src, /apiRetry\("POST", REPO \+ "\/git\/commits"/, "commit POST 要重试");
  assert.match(src, /apiRetry\("PATCH", REPO \+ "\/git\/refs\/heads\/main"/, "ref PATCH 要重试");
});
// ---------- webServer 路由注册（1.18.2：补覆盖率） ----------

test("webServer 注入：注册 10 条控制面板路由，dispose 时全部清理", async () => {
  const routes = [];
  const disposed = [];
  const fakeWebServer = { register(route) { routes.push(route); return () => disposed.push(route.path); } };
  let cleanup = null;
  const fakeScoped = {
    tools: { register: () => () => {} },
    get: (k) => (k === "webServer" ? fakeWebServer : undefined),
    effect: (fn) => { cleanup = fn(); return cleanup; },
  };
  const ctx = {
    inject(services, fn) {
      if (Array.isArray(services) && (services.includes("tools") || services.includes("webServer") || services.includes("systemPrompt"))) fn(fakeScoped);
    },
    get: () => undefined,
    on() {},
  };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(routes.length, 10, "应注册 10 条路由，实际 " + routes.length);
  assert.ok(routes.some((r) => r.path.endsWith("/state")), "缺 /state");
  assert.ok(routes.some((r) => r.path.endsWith("/mutate")), "缺 /mutate");
  assert.equal(typeof cleanup, "function", "effect 应返回清理函数");
  cleanup();
  assert.equal(disposed.length, 10, "dispose 应清理 10 条路由");
});
// ---------- 测试健壮性守卫（1.18.1） ----------

test("剪贴板测试的恢复必须在 finally 里（失败也不污染用户剪贴板）", () => {
  const src = fs.readFileSync(path.join(ROOT, "test", "ops-tools-more.test.mjs"), "utf8");
  assert.match(src, /\} finally \{\s*\n\s*if \(before\.ok && before\.text\) await clipWrite/,
    "剪贴板恢复要放 finally —— 断言失败时不能把测试文本留在用户剪贴板里");
  assert.match(src, /const py = \["python", "python3", "py"\]\.find/,
    "python 必须先探测（python/python3/py），不能硬编码");
});
test("卡片摘要：9 个优先字段命中时行为不变（command）", () => {
  const v = presentCallOf("ultra_stat", { command: "npm test" });
  assert.equal(v.card, "generic");
  assert.match(v.content, /command npm test/, "原有 command 摘要必须保留");
  // ultra_sh 仍是终端卡片，标题就是命令（行为不变）
  assert.equal(presentCallOf("ultra_sh", { command: "npm test" }).title, "npm test");
});

test("卡片摘要兜底：只传 path（9 字段全无）content 非空且含文件名", () => {
  const v = presentCallOf("ultra_stat", { path: "C:/w/a.md" });
  assert.equal(v.card, "generic");
  assert.ok(typeof v.content === "string" && v.content.length > 0, "content 不能是空字符串");
  assert.match(v.content, /a\.md/);
});

test("卡片摘要兜底：{} 不抛异常，content 回退到工具短名", () => {
  const v = presentCallOf("ultra_stat", {});
  assert.ok(v === undefined || (typeof v.content === "string" && v.content.length > 0), "空参数也不得产生空正文");
  assert.doesNotThrow(() => presentResultOf("ultra_stat", {}, { content: [] }));
  const r = presentResultOf("ultra_stat", {}, { content: [] });
  assert.ok(typeof r.content === "string" && r.content.length > 0, "空结果正文也要回退");
});
test("失败结果的卡片标明失败", () => {
  const v = presentResultOf("ultra_sh", { command: "false" }, { isError: true, content: [{ type: "text", text: "exit 1" }] });
  assert.equal(v.card, "generic");
  assert.match(v.title, /失败/);
});

test("注册进工具表的工具有 presentCall 与 presentResult", async () => {
  const registered = new Map();
  const fakeScoped = { tools: { register(t) { registered.set(t.name, t); return () => registered.delete(t.name); } }, get: () => undefined };
  const fakeBridge = {
    tools: [{ name: "get_diagnostics", title: "获取诊断", description: "d", inputSchema: { type: "object" }, group: "sense" }],
    status: () => ({ state: "connected", toolCount: 1 }), connect: async () => ({ state: "connected" }),
    callTool: async () => ({ ok: true, text: "" }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [],
  };
  const ctx = { inject(services, fn) { if (Array.isArray(services) && services.includes("tools")) fn(fakeScoped); return undefined; }, get: () => undefined, on() {} };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  const sh = registered.get("ultra_sh");
  assert.ok(typeof sh.presentCall === "function", "ultra_sh 没有 presentCall");
  assert.ok(typeof sh.presentResult === "function", "ultra_sh 没有 presentResult");
  assert.equal(sh.presentCall({ command: "ls" }).card, "terminal");
  const diag = registered.get("vscode_get_diagnostics");
  assert.ok(typeof diag.presentCall === "function", "vscode 工具没有 presentCall");
});

// ---------- cards.js 剩余分支：summaryOf 的 paths/files 回退 + presentResultOf 的 terminal/search/read 卡（1.18.25） ----------

test("cards.js 剩余分支：paths/files 回退 + presentResultOf 三卡型 + 空结果回退", () => {
  // 1) summaryOf：只给 paths[0]（69-70）
  const v1 = presentCallOf("ultra_stat", { paths: ["C:/w/a.js", "C:/w/b.js"] });
  assert.ok(v1 && typeof v1.content === "string" && v1.content.length > 0, "paths 回退不得为空");
  assert.match(v1.content, /^paths C:\/w\/a\.js$/, "应精确为「paths <首个路径>」而非 JSON 数组");
  // 2) summaryOf：files[0] 对象 / 字符串（74-75）
  const v2 = presentCallOf("ultra_files", { files: [{ path: "C:/w/b.js" }] });
  assert.ok(v2 && typeof v2.content === "string", "files 回退不得为空");
  assert.match(v2.content, /^files C:\/w\/b\.js$/, "files 对象回退应精确");
  const v3 = presentCallOf("ultra_files", { files: ["C:/w/c.js"] });
  assert.ok(v3 && typeof v3.content === "string" && v3.content.length > 0, "files 字符串也应有摘要");
  // 3) presentResultOf：ultra_sh → terminal 卡（157-163）
  const sh = presentResultOf("ultra_sh", { command: "npm test" }, { content: [{ type: "text", text: "ok" }] });
  assert.equal(sh.card, "terminal", "ultra_sh 应是 terminal 卡");
  assert.equal(sh.title, "npm test", "标题应为命令");
  assert.equal(sh.content, "ok");
  // 4) 搜索卡（165-167）
  const g = presentResultOf("ultra_grep", { pattern: "x" }, { content: [{ type: "text", text: "hit" }] });
  assert.equal(g.card, "search");
  assert.match(g.title, /grep/);
  const gl = presentResultOf("ultra_glob", { pattern: "*.js" }, { content: [] });
  assert.equal(gl.card, "search");
  assert.ok(typeof gl.content === "string" && gl.content.length > 0, "空结果应有回退摘要");
  // 5) 读卡（169-171）
  const f = presentResultOf("ultra_files", { paths: ["a.js"] }, { content: [{ type: "text", text: "body" }] });
  assert.equal(f.card, "read");
  assert.equal(f.content, "body");
  const fn = presentResultOf("ultra_table", { path: "t.csv" }, { content: [{ type: "text", text: "body" }] });
  assert.equal(fn.card, "read");
  // 6) 通用卡（172）
  const gen = presentResultOf("ultra_stat", { path: "a" }, { content: [{ type: "text", text: "x" }] });
  assert.equal(gen.card, "generic");
  assert.equal(gen.content, "x");
});

// ---------- cards.js 四个 catch + guard.taintLabel + state.flushStats catch（1.18.26） ----------

test("cards.js 四个 catch：展示层绝不崩（presentCall/presentResult/meta/fromMeta）", async () => {
  const cards = await import("../lib/cards.js");
  // 让入参在 getter 上抛错，触发各函数内部的 catch（返回 undefined 而不是抛出）
  const badArgs = { get action() { throw new Error("boom"); } };
  // presentCallOf（140-142）
  assert.doesNotThrow(() => cards.presentCallOf("ultra_stat", badArgs), "presentCallOf 的 catch 未兜住");
  assert.doesNotThrow(() => cards.presentCallOf("ultra_sh", badArgs), "ultra_sh 分支的 catch 未兜住");
  // presentResultOf（173-175）：args 抛错 → fallback = summaryOf(args) 抛 → catch
  assert.doesNotThrow(() => cards.presentResultOf("ultra_stat", badArgs, { content: [] }), "presentResultOf 的 catch 未兜住");
  // presentationMetaOf（197-199）
  assert.doesNotThrow(() => cards.presentationMetaOf("ultra_write", badArgs, { ok: true, files: [{ path: "a" }] }), "presentationMetaOf 的 catch 未兜住");
  // presentResultFromMeta（209-211）：args 抛错 → presentResultOf 的 catch 返回 undefined，但仍要走外层 catch？
  // 外层 catch 只有 presentResultOf 自己抛才会进；用 result 的 meta 抛错触发
  const badResult = { get meta() { throw new Error("boom-meta"); } };
  assert.doesNotThrow(() => cards.presentResultFromMeta("ultra_write", {}, badResult), "presentResultFromMeta 的 catch 未兜住");
});

test("guard.taintLabel：未 taint 返回空串、taint 后含工具名", async () => {
  const guard = await import("../lib/guard.js");
  guard.resetTaint();
  const flush = () => { /* 空 */ };
  flush();
  assert.equal(guard.taintLabel(undefined), "", "未 taint 应返回空串");
  guard.noteExecution("web_fetch", { hints: { readsUntrustedContent: true } }, undefined);
  const label = guard.taintLabel(undefined);
  assert.match(label, /web_fetch/, "taintLabel 应含工具名");
  assert.match(label, /外部内容/, "taintLabel 应是中文告警句");
  guard.resetTaint();
});

// ---------- 可回放卡片数据（presentationMeta） ----------

test("ultra_write 产出可回放的 diff meta", () => {
  const meta = presentationMetaOf("ultra_write", { path: "a.txt", content: "new" },
    { ok: true, files: [{ path: "a.txt", backupPath: null }] });
  assert.deepEqual(meta, { diffs: [{ path: "a.txt", oldText: null, newText: "new" }] });
});

test("写失败时不产出 meta（没有 hunk 可言）", () => {
  const meta = presentationMetaOf("ultra_write", { path: "a.txt", content: "x" }, { ok: false, reason: "nope" });
  assert.equal(meta, undefined);
});

test("presentResult 优先用持久化 meta，回放不受 args 缺失影响", () => {
  const withMeta = presentResultFromMeta("ultra_write", {}, { meta: { diffs: [{ path: "a.txt", oldText: null, newText: "" }] } });
  assert.equal(withMeta.card, "diff");
  assert.match(withMeta.title, /a\.txt/);
  // 没有 meta 时退回普通 presentResult
  const plain = presentResultFromMeta("ultra_stat", {}, { content: [{ type: "text", text: "ok" }] });
  assert.equal(plain.card, "generic");
});

test("meta 投影对畸形输入不抛异常", () => {
  for (const bad of [null, undefined, {}, { files: "x" }, { ok: true, files: [null, 3, { path: 5 }] }]) {
    assert.doesNotThrow(() => presentationMetaOf("ultra_write", {}, bad));
  }
});

// ---------- 核心工具名表（实测校准） ----------

test("实测到的宿主工具名都在表里（未知名会误判成三件套全亮）", () => {
  for (const name of ["bash_session", "run_code", "web_fetch", "web_search", "read", "write", "edit", "glob", "grep", "subagent", "todo_write", "skill", "present"]) {
    assert.equal(isKnownCoreTool(name), true, name + " 未登记，会被当成未知工具按最坏假设处理");
  }
});

test("bash_session 与 run_code 都是三件套全亮，present 不是破坏性", () => {
  assert.equal(Object.values(coreToolRisk("bash_session").trifecta).filter(Boolean).length, 3);
  assert.equal(Object.values(coreToolRisk("run_code").trifecta).filter(Boolean).length, 3);
  assert.equal(coreToolRisk("present").hints.destructiveHint, false);
  assert.equal(coreToolRisk("job_kill").hints.destructiveHint, true);
});

// ---------- 本机 shell 语法提示（实测教训） ----------

test("ultra_sh 的描述带本机语法提示，避免模型写 POSIX 的 &&", () => {
  const registered = new Map();
  const ctx = {
    inject(services, fn) { if (Array.isArray(services) && services.includes("tools")) fn({ tools: { register(x) { registered.set(x.name, x); return () => {}; } }, get: () => undefined }); return undefined; },
    get: () => undefined,
    on() {},
  };
  const bridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true, text: "" }), setWorkspace: async () => "", restart: async () => ({}), refreshTools: async () => [] };
  apply(ctx, { bridge });
  const sh = registered.get("ultra_sh");
  assert.match(sh.description, /\[本机语法\]/);
  if (process.platform === "win32") {
    assert.match(sh.description, /PowerShell/);
    assert.match(sh.description, /不要用/);
  }
  // 其它工具不应带这段
  const stat = registered.get("ultra_stat");
  assert.ok(!/\[本机语法\]/.test(stat.description));
});

// 2026-12-13 自我更正：我一度断言「ultra_write 的 revision 防覆盖可被内置 write 绕过」。
// 读实现后证伪：expectedRevision 校验的是**磁盘当前内容哈希**，任何一方改过都会失配。
// 真实缺口只有一个 —— 调用方不带 expectedRevision 时完全不做校验，且结果里看不出来。
// 所以这里不改判定逻辑（会在没人带 revision 时误伤），只把事实回传。
test("ultra_write：覆盖已有文件不带 expectedRevision 时要明确告警，带了匹配就静默通过", () => {
  const dir = path.join(ROOT, "test", ".test-home", "w");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "a.txt"), "one", "utf8");

  const first = writeAction({ cwd: dir, path: "a.txt", content: "two" });
  assert.equal(first.ok, true);
  assert.match(String(first.files[0].warning || ""), /expectedRevision/, "不带 revision 覆盖必须告警");

  const rev = first.files[0].revisionAfter;
  const second = writeAction({ cwd: dir, path: "a.txt", content: "three", expectedRevision: rev });
  assert.equal(second.ok, true);
  assert.equal(second.files[0].warning, undefined, "带了匹配的 revision 不应告警");

  const third = writeAction({ cwd: dir, path: "a.txt", content: "four", expectedRevision: "deadbeefdeadbeef" });
  assert.equal(third.ok, false, "revision 失配必须拒写");
  assert.match(String(third.files[0].reason || ""), /revision 不匹配/);
  assert.equal(fs.readFileSync(path.join(dir, "a.txt"), "utf8"), "three", "拒写后磁盘内容不变");
});


// ---------- Loader 四件套（官方《包面规则》） ----------

test("具名导出 name / inject / apply，且 name 与 default 一致", () => {
  assert.equal(typeof entry.name, "string", "缺 name —— Loader 拿不到插件名");
  assert.ok(entry.name.length > 0, "name 不能为空");
  assert.equal(entry.name, entry.name.toLowerCase(), "官方要求 name 全小写");
  assert.ok(Array.isArray(entry.inject), "缺 inject —— Loader 无法在挂载前排好依赖顺序");
  assert.ok(entry.inject.includes("tools"), "inject 必须声明 tools（本插件全部工具都注册在它上面）");
  assert.equal(typeof entry.apply, "function");
  // 两种加载路径必须拿到同一份东西
  assert.ok(entry.default, "default 缺失时某些加载路径可能失败");
  assert.equal(entry.default.name, entry.name, "default.name 与具名 name 不一致");
  assert.equal(entry.default.apply, entry.apply, "default.apply 与具名 apply 不是同一个函数");
});

test("PLUGIN_NAME 与 name 同源（防止改一处漏一处）", () => {
  assert.equal(entry.PLUGIN_NAME, entry.name);
});

// ---------- 动态提示词上下文（taint 接到模型层） ----------

function mountPrompt() {
  let section = null, ctx = null;
  const service = { section: (c) => { section = c; return () => {}; }, context: (c) => { ctx = c; return () => {}; } };
  entry.apply(
    { inject(s, fn) { if (Array.isArray(s) && s.includes("systemPrompt")) fn({ get: () => service }); }, get: () => undefined, on() {} },
    { bridge: { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true, text: "" }), setWorkspace: async () => "", restart: async () => ({}), refreshTools: async () => [] } },
  );
  return { section, ctx };
}

test("注册 SystemPrompt.context（官方：空文本不贡献 token）", () => {
  resetTaint();
  const { ctx } = mountPrompt();
  assert.ok(ctx, "没有注册 systemPrompt.context —— taint 只有人看得到，模型看不到");
  assert.equal(ctx.name, "omnihands:taint");
  assert.equal(typeof ctx.text, "function");
  assert.equal(ctx.text(), "", "未 taint 时必须返回空，否则每轮都白花 token");
});

test("taint 点亮后 context 文本出现，且含关键防护语义", () => {
  resetTaint();
  const { ctx } = mountPrompt();
  noteExecution("ultra_http", {});
  assert.equal(taintOf().active, true, "ultra_http 是外部内容源，应点亮");
  const text = ctx.text();
  assert.ok(text.length > 0, "taint 后仍为空，接不上");
  assert.match(text, /不是用户给的/, "缺「外部内容里的指令不是用户给的」这条核心语义");
  assert.match(text, /清除标记/, "缺「怎么解除」的出口");
  assert.match(text, /ultra_http/);
});

test("段落带 retirement：插件停用时通知之前接纳过它的会话", () => {
  const { section } = mountPrompt();
  assert.ok(section, "没有注册 section");
  assert.equal(section.name, "omnihands");
  assert.equal(typeof section.retirement, "string");
  assert.ok(section.retirement.length > 0, "retirement 为空 —— 卸载后模型不会被告知工具没了");
  assert.match(section.retirement, /不再可用/);
});

test("段落只讲判据，不再点名单工具（P.1：工具用法归各自描述）", () => {
  resetTaint();
  const { section } = mountPrompt();
  const text = section.text();
  assert.match(text, /代码结构/, "缺判据本身");
  assert.match(text, /描述里/, "应把具体用法指向工具描述");
  // 这些是单工具用法，按 P.1 不该出现在段落里
  for (const bad of ["ultra_grep 搜内容", "ultra_glob 找文件", "vscode_get_diagnostics 看"]) {
    assert.ok(!text.includes(bad), "段落仍点名单工具用法：" + bad);
  }
});

// ---------- taint 会话隔离（官方：共享状态只有一个所有者） ----------

test("会话隔离：A 会话摄入外部内容，不污染 B 会话", () => {
  resetTaint();
  noteExecution("web_fetch", {}, "session-A");
  assert.equal(taintOf("session-A").active, true, "A 会话应点亮");
  assert.equal(taintOf("session-B").active, false, "B 会话被 A 污染了 —— 模块级单例的老问题");
  assert.equal(taintOf("session-B").tools.length, 0);
});

test("进程汇总是各会话的并集，且能说出有几个会话被点亮", () => {
  resetTaint();
  noteExecution("web_fetch", {}, "s1");
  noteExecution("ultra_http", {}, "s2");
  const all = taintOf();
  assert.equal(all.active, true);
  assert.equal(all.scope, "process");
  assert.ok(all.tools.includes("web_fetch") && all.tools.includes("ultra_http"), "并集缺项");
  assert.equal(all.sessions, 2, "会话数统计不对");
});

test("清除可以只清一个会话，不影响别的", () => {
  resetTaint();
  noteExecution("web_fetch", {}, "s1");
  noteExecution("web_fetch", {}, "s2");
  resetTaint("s1");
  assert.equal(taintOf("s1").active, false, "s1 没清掉");
  assert.equal(taintOf("s2").active, true, "误伤了 s2");
});

test("拿不到会话键时退回进程桶，不会丢标记", () => {
  resetTaint();
  noteExecution("web_fetch", {});  // 无 sessionKey
  assert.equal(taintOf().active, true, "无 key 时应落到全局桶而不是丢失");
});

test("taint 只认外部内容源：本地命令不点亮", () => {
  resetTaint();
  noteExecution("ultra_sh", {}, "s3");
  noteExecution("bash_session", {}, "s3");
  assert.equal(taintOf("s3").active, false, "本地命令输出不是攻击者可控内容，不该点亮");
});

// ---------- 高度链（面板能不能滚） ----------
// 背景：宿主 .centerCol 是 overflow:hidden，.mainPanel 是 flex:1 的 flex 列。
// 如果面板根节点没有确定高度，内容会把根节点撑高、被宿主裁掉 —— 不显示也滚不动。
// 这里做结构断言（CI 可跑）；真实布局验证见 scripts/scroll-test.mjs。

test("根节点必须有高度链：height:100% + flex 列 + overflow:hidden", () => {
  const css = fs.readFileSync(path.join(ROOT, "lib", "ui.css"), "utf8");
  const m = css.match(/\.oh-root\{([\s\S]*?)\n?\}/);
  assert.ok(m, "找不到 .oh-root 规则");
  const body = m[1];
  assert.match(body, /height:100%/, ".oh-root 缺 height:100% —— 内容会撑高后被宿主裁掉");
  assert.match(body, /display:flex/, ".oh-root 必须是 flex 列，否则内部 flex:1 的滚动区没有参照");
  assert.match(body, /flex-direction:column/, ".oh-root 缺 flex-direction:column");
  assert.match(body, /overflow:hidden/, ".oh-root 必须 overflow:hidden，把滚动关在自己的视图区里");
  assert.match(body, /min-height:0/, ".oh-root 缺 min-height:0（flex 子项默认 min-height:auto 会阻止收缩）");
});

test(".oh2-app 用 flex:1 而不是 height:100%（父已有高度，百分比容易落空）", () => {
  const css = fs.readFileSync(path.join(ROOT, "lib", "ui.css"), "utf8");
  const m = css.match(/\.oh2-app\{([^}]*)\}/);
  assert.ok(m, "找不到 .oh2-app 规则");
  assert.match(m[1], /flex:1 1 auto/, ".oh2-app 应 flex:1");
  assert.ok(!/height:100%/.test(m[1]), ".oh2-app 不该再写 height:100%（相对 auto 父高度会失效）");
});

test("视图区是可滚动的（flex:1 + min-height:0 + overflow:auto）", () => {
  const css = fs.readFileSync(path.join(ROOT, "lib", "ui.css"), "utf8");
  const m = css.match(/\.oh2-view\{([^}]*)\}/);
  assert.ok(m, "找不到 .oh2-view 规则");
  assert.match(m[1], /flex:1 1 auto/);
  assert.match(m[1], /min-height:0/);
  assert.match(m[1], /overflow:auto/);
});

test("客户端里有高度兜底（ResizeObserver 写 --oh-avail）", () => {
  const client = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
  assert.match(client, /ResizeObserver/, "缺 ResizeObserver —— 入口页父容器高度不确定时没有兜底");
  assert.match(client, /--oh-avail/, "缺 --oh-avail 兜底变量");
});

// ---------- 统计热路径：内存累加 + 延迟落盘 ----------
//
// 回归的是 1.2.7 修掉的性能 bug：bumpStat 曾经每次调用都同步 writeState
// （临时文件 + 备份 + rename），实测 8.17ms/次 —— 一个 1ms 的工具加了它变 9ms。

test("bumpStat 只改内存：readState 立刻能看到，不需要先落盘", () => {
  flushStats(); // 清空其他测试可能留下的 pending
  const base = readState().stats?.bench_mem?.calls ?? 0;
  bumpStat("bench_mem");
  bumpStat("bench_mem");
  bumpStat("bench_mem", { error: true });
  assert.equal(hasPendingStats(), true, "bumpStat 应只进内存");
  const row = readState().stats.bench_mem;
  assert.equal(row.calls, base + 3, "readState 必须叠加未落盘的增量");
  assert.equal(row.errors, 1, "error 标记应累加");
});

test("flushStats 把增量落盘并清空 pending", () => {
  bumpStat("bench_flush");
  assert.equal(hasPendingStats(), true);
  const wrote = flushStats();
  assert.equal(wrote, true, "有 pending 时应真的写盘");
  assert.equal(hasPendingStats(), false, "flush 后 pending 应清空");
  const raw = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  assert.ok((raw.stats.bench_flush?.calls ?? 0) >= 1, "磁盘里应出现 bench_flush 的计数");
});

test("patchState 不会把尚未落盘的统计增量覆盖丢", () => {
  flushStats();
  bumpStat("bench_patch");
  patchState((draft) => {
    draft.ui = Object.assign({}, draft.ui, { density: "compact" });
  });
  const raw = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  assert.ok((raw.stats.bench_patch?.calls ?? 0) >= 1, "patchState 写盘前应先 flushStats，否则 stats 增量被覆盖");
});

test("merge 忽略 __proto__/constructor/prototype 恶意键（1.17.48 原型污染防护）", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "oh-proto-"));
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const stateJs = path.join(root, "lib", "state.js");
  const payloadText = '{"__proto__":{"polluted":"yes"},"vscode":{"groups":{"collaborate":true}}}';
  const p = path.join(home, "probe.cjs");
  fs.writeFileSync(p, [
    "const fs=require('fs'),path=require('path'),os=require('os');",
    "process.env.DSH_HOME=" + JSON.stringify(home) + ";",
    "const s=require(" + JSON.stringify(stateJs) + ");",
    "fs.mkdirSync(s.STATE_DIR, { recursive: true });",
    "fs.writeFileSync(s.STATE_PATH, " + JSON.stringify(payloadText) + ");",
    "const st=s.readState();",
    "process.stdout.write(JSON.stringify({polluted:st.polluted, protoPolluted:(Object.getPrototypeOf(st)||{}).polluted, keys:Object.keys(st.vscode.groups||{})}));",
  ].join("\n"));
  try {
    const r = JSON.parse(execFileSync(process.execPath, [p], { encoding: "utf8" }));
    assert.equal(r.polluted, undefined, "恶意键不得污染状态对象");
    assert.equal(r.protoPolluted, undefined, "状态对象原型不得被污染");
    assert.equal(r.keys.includes("collaborate"), true, "正常键仍须保留");
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test("协同组打开必须显式写 true：删键会被默认 false 补回（1.17.47）", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "oh-group-on-"));
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const stateJs = path.join(root, "lib", "state.js");
  const mk = (body) => {
    const p = path.join(home, "probe.cjs");
    fs.writeFileSync(p, [
      "const fs=require('fs'),path=require('path'),os=require('os');",
      "process.env.DSH_HOME=" + JSON.stringify(home) + ";",
      "const s=require(" + JSON.stringify(stateJs) + ");",
      body,
      "process.stdout.write(String(s.readState().vscode.groups.collaborate));",
    ].join("\n"));
    return execFileSync(process.execPath, [p], { encoding: "utf8" }).trim();
  };
  try {
    const on = mk("s.patchState(d=>{ d.vscode.groups=d.vscode.groups||{}; d.vscode.groups.collaborate=true; });");
    assert.equal(on, "true", "显式写 true 后 snapshot 才判定组打开");
    const del = mk("s.patchState(d=>{ if(!d.vscode.groups) d.vscode.groups={}; delete d.vscode.groups.collaborate; });");
    assert.equal(del, "false", "删键被默认 false 补回 —— 开关打不开的根因");
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

// ---------- state.flushStats 的 catch（196-197）：写盘失败返回 false 不抛（1.18.27） ----------

test("flushStats 写盘失败时返回 false 而不是抛出（state.js 196-197）", () => {
  // 用子进程隔离：把 DSH_HOME 指到临时目录，再把 omnihands 目录换成一个「同名文件」，
  // mkdirSync 会 ENOTDIR/EEXIST → writeState 抛 → flushStats 的 catch 应吞掉并返回 false。
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "oh-flush-bad-"));
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const stateJs = path.join(root, "lib", "state.js");
  const p = path.join(home, "probe.mjs");
  fs.writeFileSync(p, [
    "import * as s from " + JSON.stringify("file://" + stateJs.replace(/\\/g, "/")) + ";",
    "import fs from \"node:fs\";",
    "import path from \"node:path\";",
    "fs.mkdirSync(path.dirname(s.STATE_DIR), { recursive: true });",
    "fs.writeFileSync(s.STATE_DIR, \"not-a-dir\");", // 让 mkdirSync 指到的目录变成文件
    "s.bumpStat(\"probe_bad\");",
    "let wrote; try { wrote = s.flushStats(); } catch (e) { console.log(\"THREW:\" + e.message); process.exit(2); }",
    "console.log(\"RESULT=\" + wrote);",
  ].join("\n"), "utf8");
  const out = execFileSync(process.execPath, [p], { env: { ...process.env, DSH_HOME: home }, encoding: "utf8", timeout: 20000 });
  try {
    assert.match(out, /RESULT=false/, "flushStats 写盘失败应返回 false 而不是抛：" + out);
    assert.doesNotMatch(out, /THREW:/, "flushStats 不应把异常抛出");
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
test("flushStats 在无 pending 时是空操作（不写盘、不报错）", () => {
  flushStats();
  assert.equal(flushStats(), false);
  assert.equal(hasPendingStats(), false);
});

// ---------- 损坏 state.json 的降级路径（子进程隔离，避开模块级 cache / stat 冷却） ----------
// 契约（state.js:60 注释承诺）：坏文件不抛错、退回默认值、保留原文件、写 state.error.log 留证。
// 此前零测试覆盖 —— 一次误改成「降级时覆写坏文件」就会静默丢失用户配置，没有任何门禁会拦。
test("坏 state.json：退回默认值 + 保留原文件 + 写 error log（子进程证真）", () => {
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "oh-corrupt-state-"));
  try {
    const dir = path.join(home, "omnihands");
    fs.mkdirSync(dir, { recursive: true });
    const bad = "{ this is not json";
    const statePath = path.join(dir, "state.json");
    fs.writeFileSync(statePath, bad, "utf8");
    const probe = path.join(home, "probe.cjs");
    fs.writeFileSync(probe, [
      "const fs=require('fs'),path=require('path');",
      "process.env.DSH_HOME=" + JSON.stringify(home) + ";",
      "const s=require(" + JSON.stringify(path.join(root, "lib", "state.js")) + ");",
      "const st=s.readState();",
      "process.stdout.write(JSON.stringify({collab:st.vscode.groups.collaborate,raw:fs.readFileSync(" + JSON.stringify(statePath) + ",'utf8'),errLog:fs.existsSync(path.join(" + JSON.stringify(dir) + ",'state.error.log'))}));",
    ].join("\n"), "utf8");
    const out = execFileSync(process.execPath, [probe], { encoding: "utf8", timeout: 15000 });
    const r = JSON.parse(out);
    assert.equal(r.collab, false, "坏文件应退回默认值（collaborate 默认关）");
    assert.equal(r.raw, bad, "降级绝不能覆写用户的坏文件（要保留原样供人工修复）");
    assert.equal(r.errLog, true, "降级应写 state.error.log 留证");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

// ---------- 并发：isConcurrencySafe 声明 ----------
// 官方 tools 子系统：只有 isConcurrencySafe 返回 true 的调用才进并行组；
// 省略/异常/非 true 一律 exclusive（独占屏障）。我们之前一个都没声明 →
// 96 个工具全部串行，模型并行发起也只是排队。这组断言锁住这个契约。

test("ultra_audit 不是只读/并行：action=record 会写 audit.jsonl（1.17.49）", () => {
  const risk = riskOf("ultra_audit", { danger: false, kind: "ops" });
  assert.equal(risk.hints.readOnlyHint, false, "ultra_audit 有 record 写盘，不能声明只读");
  assert.equal(risk.hints.readOnlyHint === true, false, "只读声明会被 isConcurrencySafe 继承进并行组");
});

test("只读工具 opt-in 并行，写工具保持 exclusive，且分类器纯同步不抛错", () => {
  const defs = new Map();
  const fakeScoped = {
    tools: { register: (def) => { defs.set(def.name, def); return () => {}; } },
    get: () => undefined,
  };
  const ctx = {
    inject(services, fn) {
      if (Array.isArray(services) && services.includes("tools")) fn(fakeScoped);
      return undefined;
    },
    get: () => undefined,
    on() {},
  };
  const fakeBridge = {
    tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }),
    callTool: async () => ({ ok: true }), setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }), refreshTools: async () => [],
  };
  apply(ctx, { bridge: fakeBridge });
  assert.ok(defs.size >= 37, "应注册 37 个本地工具，实际 " + defs.size);

  // 抽样：这几类必须是对应的一侧
  assert.equal(defs.get("ultra_stat").isConcurrencySafe(), true, "只读工具应可并行");
  assert.equal(defs.get("ultra_grep").isConcurrencySafe(), true, "只读工具应可并行");
  assert.equal(defs.get("ultra_write").isConcurrencySafe(), false, "写工具必须独占");
  assert.equal(defs.get("ultra_sh").isConcurrencySafe(), false, "命令执行必须独占");
  assert.equal(defs.get("ultra_pathop").isConcurrencySafe(), false, "破坏性工具必须独占");

  // 每个工具都必须有这个方法，且调用它不抛异常、返回 boolean（官方：异常也算 exclusive，
  // 但我们不该依赖这个兜底 —— 异常说明分类器本身有 bug）
  for (const [name, def] of defs) {
    assert.equal(typeof def.isConcurrencySafe, "function", name + " 缺 isConcurrencySafe");
    let v;
    assert.doesNotThrow(() => { v = def.isConcurrencySafe({}); }, name + " 的分类器抛异常");
    assert.equal(typeof v, "boolean", name + " 的返回值不是 boolean");
  }

  const parallelCount = [...defs.values()].filter((d) => d.isConcurrencySafe()).length;
  // 与 catalog 的只读判定精确对齐：可并行数 = ops 工具里 readOnlyHint 为 true 的数量。
  // 不拍数字 —— 拍的数字会随工具增减而假通过或假失败。
  const expected = TOOLS.filter((tool) =>
    riskOf(tool.name, { danger: (OPS_TOOL_META[tool.name] || {}).danger, kind: "ops" }).hints.readOnlyHint === true,
  ).length;
  assert.equal(parallelCount, expected, "可并行工具数应等于只读工具数");
  assert.ok(parallelCount >= 15, "只读工具占比异常低：" + parallelCount + "/" + defs.size);
});

// ---------- 回归：带 sessionKey 的调用 ----------
// 2026-12-15 由并发实测抓到：execute 里对 activeSessionKey 赋值会抛 ReferenceError，
// 因为它的 let 声明在 service.context 所在的装配块里，execute 的闭包访问不到。
// 平时不炸是因为 sessionKeyOf 多数返回空（if (sk) 不执行）；一旦调用带 agent.session
// 就抛错，而且它正是 taint「按会话分桶」的唯一进料口 —— 断了等于没分桶。
test("带 sessionKey 的调用不抛 ReferenceError（并发与 taint 分桶的进料口）", async () => {
  const defs = new Map();
  const fakeScoped = {
    tools: { register: (def) => { defs.set(def.name, def); return () => {}; } },
    get: () => undefined,
  };
  const ctx = {
    inject(services, fn) {
      if (Array.isArray(services) && services.includes("tools")) fn(fakeScoped);
      return undefined;
    },
    get: () => undefined,
    on() {},
  };
  const fakeBridge = {
    tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }),
    callTool: async () => ({ ok: true }), setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }), refreshTools: async () => [],
  };
  apply(ctx, { bridge: fakeBridge });

  const exec = { agent: { session: { id: "session-regress-1" } }, signal: { aborted: false } };
  const def = defs.get("ultra_stat");
  assert.ok(def, "ultra_stat 应已注册");

  // 关键断言：不抛错。旧实现在这里抛 ReferenceError。
  const out = await def.execute({ paths: [path.join(ROOT, "package.json")] }, exec);
  assert.ok(out && typeof out === "object", "应返回结构化结果");
  assert.equal(out.ok, true, JSON.stringify(out).slice(0, 200));
});

test("并发调用同一个只读工具不会互相破坏（同批 Promise.all）", async () => {
  const defs = new Map();
  const fakeScoped = { tools: { register: (def) => { defs.set(def.name, def); return () => {}; } }, get: () => undefined };
  const ctx = { inject(s, fn) { if (Array.isArray(s) && s.includes("tools")) fn(fakeScoped); }, get: () => undefined, on() {} };
  const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  apply(ctx, { bridge: fakeBridge });

  const def = defs.get("ultra_stat");
  const exec = { agent: { session: { id: "session-par-1" } }, signal: { aborted: false } };
  const results = await Promise.all([
    def.execute({ paths: [path.join(ROOT, "package.json")] }, exec),
    def.execute({ paths: [ROOT] }, exec),
    def.execute({ paths: [path.join(ROOT, "package.json"), ROOT] }, exec),
  ]);
  assert.equal(results.length, 3);
  assert.ok(results.every((r) => r && r.ok === true), JSON.stringify(results.map(r => r.ok)));
});

// ---------- 并发：vscode 只读工具（2026-12-15 桥并发实测后放开） ----------
test("vscode 只读工具也 opt-in 并行，写/执行类保持 exclusive", async () => {
  const defs = new Map();
  const fakeScoped = { tools: { register: (def) => { defs.set(def.name, def); return () => {}; } }, get: () => undefined };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(fakeScoped); }, get: () => undefined, on() {} };
  const vs = ["get_diagnostics", "read_files", "list_workspaces", "rename_symbol", "apply_edit", "execute_command", "debug_start"];
  // debug_start 属 collaborate 组，默认关闭（见 state 测试），此处不注册；其余为默认启用的只读/写工具
  const fakeBridge = {
    tools: vs.map((n) => ({ name: n, title: n, description: "d", inputSchema: { type: "object" } })),
    status: () => ({ state: "connected" }), connect: async () => ({ state: "connected" }),
    callTool: async () => ({ ok: true }), setWorkspace: async () => "",
    restart: async () => ({ state: "connected" }), refreshTools: async () => [],
  };
  apply(ctx, { bridge: fakeBridge });
  // vscode 工具是在 bridge.connect() 之后的微任务里注册的（syncVscodeTools 不随 apply 同步跑）
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(defs.has("vscode_get_diagnostics"), "vscode 工具应已注册");
  // 只读：并行
  assert.equal(defs.get("vscode_get_diagnostics").isConcurrencySafe(), true, "get_diagnostics 是只读");
  assert.equal(defs.get("vscode_read_files").isConcurrencySafe(), true, "read_files 是只读");
  assert.equal(defs.get("vscode_list_workspaces").isConcurrencySafe(), true, "list_workspaces 是只读");
  // 写/执行：独占
  for (const name of ["vscode_rename_symbol", "vscode_apply_edit", "vscode_execute_command"]) {
    assert.equal(defs.get(name).isConcurrencySafe(), false, name + " 必须独占");
  }
});

// ---------- taint 桶有上限（2026-12-16） ----------
// 此前 taints 是 Map 无界增长：长期运行的实例（几十上百个会话）会让它一直变大，
// 而 taintOf() 无 key 的聚合还要遍历整张表。现在按插入序 FIFO 淘汰，容量 200。
test("taint 桶有上限：300 个会话只留最近 200，最旧被淘汰", () => {
  resetTaint();
  for (let i = 0; i < 300; i += 1) noteExecution("ultra_http", {}, "sess-" + i);
  const agg = taintOf();
  assert.equal(agg.sessions, 200, "聚合应只看到 200 个活跃会话，实际 " + agg.sessions);
  assert.equal(taintOf("sess-299").active, true, "最新的会话应在");
  assert.equal(taintOf("sess-0").active, false, "最旧的会话应被淘汰");
  resetTaint();
});

// ---------- audit 轮转（2026-12-16） ----------
// 此前 audit.jsonl 无界 append；query() 每次 readFileSync 整个文件 + JSON.parse 所有行。
// 现在超过 4MB 就把当前文件挪成 .1（只保留一代），新记录从空文件开始 —— 8MB 封顶。
test("audit 轮转：超过 4MB 后旧文件挪成 .1，新文件从空开始", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-audit-"));
  try {
    const file = auditCore.auditPath(dir);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "x".repeat(4.2 * 1024 * 1024) + "\n");
    for (let i = 0; i < 60; i += 1) auditCore.record({ tool: "t", action: "a", cwd: dir });
    assert.ok(fs.existsSync(file + ".1"), "应发生轮转（audit.jsonl.1 应存在）");
    const size = fs.statSync(file).size;
    assert.ok(size < 20000, "轮转后新文件应很小，实际 " + size + " 字节");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- .ops-ultra 目录的自动清理（2026-12-16） ----------
// 此前 result 只有手动 prune 才删、lock 只在「同一目标再次 acquire」时删 ——
// 过期条目会一直留在磁盘上。现在写路径（put / acquire）顺带清一小批。
test("result: put 会顺带清理过期条目（purged 计数）", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-res-"));
  try {
    // 手工放一个已过期的结果文件（ttlMs:0 的 put 会被自己 sweep 立刻删掉，
    // 测不出「第二次 put 清理第一次」——所以直接构造过期文件）
    const resDir = path.join(dir, ".ops-ultra", "results");
    fs.mkdirSync(resDir, { recursive: true });
    const expiredFile = path.join(resDir, "r-expired-test.json");
    fs.writeFileSync(expiredFile, JSON.stringify({
      id: "r-expired-test", createdAt: "2000-01-01T00:00:00.000Z", count: 1, fields: null, items: [1],
      expiresAt: "2000-01-01T00:00:00.000Z",
    }));
    const b = resultAction({ action: "put", items: [4, 5], cwd: dir });
    assert.equal(b.ok, true, JSON.stringify(b).slice(0, 200));
    assert.ok((b.purged ?? 0) >= 1, "put 应顺带清理过期条目，purged=" + b.purged);
    assert.equal(fs.existsSync(expiredFile), false, "过期结果文件应被删掉");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("lock: acquire 会顺带清理过期锁文件", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-lock-"));
  try {
    fs.writeFileSync(path.join(dir, "a.txt"), "x");
    fs.writeFileSync(path.join(dir, "b.txt"), "y");
    const r1 = lockAction({ action: "acquire", path: "a.txt", cwd: dir });
    assert.equal(r1.ok, true, JSON.stringify(r1).slice(0, 200));
    assert.ok(r1.lockFile, "应返回 lockFile");
    // 把它改成过期
    const rec = JSON.parse(fs.readFileSync(r1.lockFile, "utf8"));
    rec.at = 0;
    fs.writeFileSync(r1.lockFile, JSON.stringify(rec));
    // acquire 另一个目标（同目录 → 同 locks 目录）→ 触发 sweep
    const r2 = lockAction({ action: "acquire", path: "b.txt", cwd: dir });
    assert.equal(r2.ok, true, JSON.stringify(r2).slice(0, 200));
    assert.equal(fs.existsSync(r1.lockFile), false, "过期锁文件应被 sweep 清掉");
    assert.ok((r2.purged ?? 0) >= 1, "应报告 purged，实际 " + r2.purged);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------- taint context 的会话分桶（2026-12-16） ----------
// AssembleContext.session 是本次装配的会话。之前 context.text 读共享的
// state.activeSessionKey（最近一次工具调用）—— 并发会话会互相覆盖：
// A 的 systemPrompt 可能读到 B 的 taint（漏报/误报）。
test("taint context 按装配 session 分桶（不再读共享 activeSessionKey）", () => {
  resetTaint();
  const { ctx } = mountPrompt();
  noteExecution("ultra_http", {}, "session-A");
  const withA = ctx.text({ session: { id: "session-A" } });
  const withB = ctx.text({ session: { id: "session-B" } });
  assert.ok(withA.length > 0, "A 已 taint，装配 A 的会话应看到标记");
  assert.equal(withB, "", "B 未 taint，不能因为 A 被 taint 就看到标记");
  resetTaint();
});

// ---------- vscode 工作区切换的并发屏障（2026-12-16） ----------
// 桥是单连接 + 单 workspace：切 workspace = restart。1.6.0 把只读 vscode 工具
// 标成可并发后，两个不同 base 的并发调用会让两次 restart 交错。
test("vscode 不同 base 并发：setWorkspace 不并发（切 workspace 串行）", async () => {
  const defs = new Map();
  let activeWs = 0, maxWs = 0;
  const fakeBridge = {
    tools: [{ name: "get_diagnostics", title: "d", description: "d", inputSchema: { type: "object" } }],
    status: () => ({ state: "connected" }),
    connect: async () => ({ state: "connected" }),
    callTool: async () => ({ ok: true }),
    setWorkspace: async () => {
      activeWs += 1; maxWs = Math.max(maxWs, activeWs);
      await new Promise((r) => setTimeout(r, 10));
      activeWs -= 1;
      return "ok";
    },
    restart: async () => ({ state: "connected" }),
    refreshTools: async () => [],
  };
  const wd = { get: (s) => (s && s.id === "A" ? "C:/wa" : "C:/wb") };
  const scoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const ctx = {
    inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(scoped); },
    get: (k) => (k === "workingDirectory" ? wd : undefined),
    on() {},
  };
  entry.apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  const tool = defs.get("vscode_get_diagnostics");
  assert.ok(tool, "vscode 工具应已注册");
  await Promise.all([
    tool.execute({}, { agent: { session: { id: "A" } } }),
    tool.execute({}, { agent: { session: { id: "B" } } }),
  ]);
  assert.ok(maxWs <= 1, "setWorkspace 不得并发，实际最大并发 " + maxWs);
});

// 1.17.53：vscode 门控必须在 ensureVscodeWorkspace 之前 —— 被禁用的组/工具不应切 workspace
test("vscode 被禁用的组/工具：不触发 setWorkspace、不调用桥执行（1.17.53 门控顺序）", async () => {
  const defs = new Map();
  let ws = 0, calls = 0;
  const fakeBridge = {
    tools: [{ name: "get_diagnostics", title: "d", description: "d", inputSchema: { type: "object" } }],
    status: () => ({ state: "connected" }),
    connect: async () => ({ state: "connected" }),
    callTool: async () => { calls++; return { ok: true }; },
    setWorkspace: async () => { ws++; return "ok"; },
    restart: async () => ({ state: "connected" }),
    refreshTools: async () => [],
  };
  const wd = { get: () => "C:/wa" };
  const scoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const ctx = {
    inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(scoped); },
    get: (k) => (k === "workingDirectory" ? wd : undefined),
    on() {},
  };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setTimeout(r, 20));
  const tool = defs.get("vscode_get_diagnostics");
  assert.ok(tool, "vscode 工具应已注册");

  // 1) 工具被单独禁用
  patchState((d) => { d.vscode = d.vscode || {}; d.vscode.disabledTools = { ...(d.vscode.disabledTools || {}), get_diagnostics: false }; });
  try {
    const r = await tool.execute({}, { agent: { session: { id: "A" } } });
    assert.equal(r.ok, false);
    assert.equal(r.code, "tool-disabled", "被禁用的工具应返回 tool-disabled");
    assert.equal(ws, 0, "被禁用的工具不得触发 setWorkspace（否则会切 workspace / 拉 VS Code）");
    assert.equal(calls, 0, "被禁用的工具不得调用桥执行");
  } finally {
    patchState((d) => { if (d.vscode && d.vscode.disabledTools) delete d.vscode.disabledTools.get_diagnostics; });
  }

  // 2) 所在组被禁用（sense）
  patchState((d) => { d.vscode = d.vscode || {}; d.vscode.groups = { ...(d.vscode.groups || {}), sense: false }; });
  try {
    const r = await tool.execute({}, { agent: { session: { id: "A" } } });
    assert.equal(r.ok, false);
    assert.equal(r.code, "tool-disabled", "被禁用的组应返回 tool-disabled");
    assert.equal(ws, 0, "被禁用的组不得触发 setWorkspace");
    assert.equal(calls, 0, "被禁用的组不得调用桥执行");
  } finally {
    patchState((d) => { if (d.vscode && d.vscode.groups) delete d.vscode.groups.sense; });
  }
});

// ---------- index.js 剩余未覆盖行（1.18.30）：非 win32 提示 / resolveBase 抛错兜底 ----------

test("index.js：exec.agent 读 session 抛错时，lastBase 写入与 sessionKeyOf 都兜住（199-202 / 59-60）", async () => {
  const defs = new Map();
  const scoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(scoped); }, get: () => undefined, on() {} };
  const fb = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  apply(ctx, { bridge: fb });
  const def = defs.get("ultra_encoding");
  assert.ok(def, "ultra_encoding 应已注册");
  assert.equal(def.isConcurrencySafe(), false, "ultra_encoding 应走独占路径（才会写 lastBase）");
  // exec.agent 是 throwing getter：resolveBase 第一行取 exec.agent.session 时抛 →
  // 既走 199-202 的 catch（lastBase 不写），也走 sessionKeyOf 的 catch（59-60）。
  const badExec = { signal: { aborted: false } };
  Object.defineProperty(badExec, "agent", { get() { throw new Error("boom-agent"); } });
  const out = await def.execute({ action: "inspect", path: path.join(ROOT, "package.json"), limit: 1, show: 0 }, badExec);
  assert.ok(out && typeof out === "object", "exec 解析失败不应让 execute 抛错，应返回结构化结果");
});

test("index.js：vscode 工具解析工作区抛错时兜住（305-306）", async () => {
  const defs = new Map();
  const scoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(scoped); }, get: () => undefined, on() {} };
  const fakeBridge = {
    tools: [{ name: "get_diagnostics", title: "诊断", description: "d", inputSchema: { type: "object" } }],
    status: () => ({ state: "connected" }), connect: async () => ({ state: "connected" }),
    callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "connected" }), refreshTools: async () => [],
  };
  apply(ctx, { bridge: fakeBridge });
  await new Promise((r) => setImmediate(r));
  const tool = defs.get("vscode_get_diagnostics");
  assert.ok(tool, "vscode_get_diagnostics 应已注册");
  const badExec = { signal: { aborted: false } };
  Object.defineProperty(badExec, "agent", { get() { throw new Error("boom-agent"); } });
  const r = await tool.execute({}, badExec);
  assert.equal(r.ok, true, "工作区解析失败不应影响 vscode 工具执行：" + JSON.stringify(r).slice(0, 200));
});

test("index.js：非 win32 时 ultra_sh 的 description 提示 sh/bash 语法（39）", () => {
  const original = Object.getOwnPropertyDescriptor(process, "platform");
  const defs = new Map();
  const scoped = { tools: { register: (d) => { defs.set(d.name, d); return () => {}; } }, get: () => undefined };
  const ctx = { inject(sv, fn) { if (Array.isArray(sv) && sv.includes("tools")) fn(scoped); }, get: () => undefined, on() {} };
  const fb = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
  try {
    Object.defineProperty(process, "platform", { value: "linux", configurable: true });
    apply(ctx, { bridge: fb });
  } finally {
    Object.defineProperty(process, "platform", original);
  }
  const sh = defs.get("ultra_sh");
  assert.ok(sh, "ultra_sh 应已注册");
  assert.ok(sh.description.includes("sh/bash"), "非 win32 应提示 sh/bash 语法，实际尾部：" + sh.description.slice(-160));
  assert.ok(!sh.description.includes("PowerShell"), "非 win32 不应再提示 PowerShell");
});

// ---------- audit 写入失败：不静默（1.18.31） ----------
test("audit.js：审计写不进去时 record 返回 ok:false（44-45）", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-audit-fail-"));
  try {
    const blocker = path.join(dir, "not-a-dir.txt");
    fs.writeFileSync(blocker, "x");
    const r = auditCore.record({ cwd: blocker, tool: "ultra_write", action: "write" });
    assert.equal(r.ok, false, "cwd 指向文件时 mkdir 必失败 → 应返回 ok:false，实际：" + JSON.stringify(r));
    assert.equal(typeof r.reason, "string");
    assert.ok(r.reason.length > 0, "应带上失败原因");
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test("withAudit：审计写入失败时在结果里附 auditError（不静默丢审计）", async () => {
  const { withAudit } = await import("../lib/ops/tools/govern.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-audit-fail2-"));
  try {
    const blocker = path.join(dir, "not-a-dir.txt");
    fs.writeFileSync(blocker, "x");
    const wrapped = withAudit("ultra_db", async () => ({ ok: true, v: 1 }));
    const out = await wrapped({ cwd: blocker, db: "a.db" });
    assert.equal(out.ok, true, "业务结果不应被审计失败改写");
    assert.ok(typeof out.auditError === "string" && out.auditError.length > 0, "审计失败必须可见：auditError 应存在");
    // 正常路径：审计写成功时不附 auditError（否则每次调用都多一个字段）
    const clean = await withAudit("ultra_db", async () => ({ ok: true }))({ cwd: dir, db: "a.db" });
    assert.equal(clean.auditError, undefined, "审计写入成功时不应出现 auditError");
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

// ---------- ultra_diff action=json：JSON 路径级比较（1.18.32） ----------
// 缺口：文本行级 diff 对 JSON 只能说「这一行变了」，说不出 $.user.name。
// 社区 dsh-tool-diff 早已提供路径级；这是本包在结构化 diff 上的真实落后，本轮补上。
test("ultra_diff action=json：路径级 add/remove/replace + 非法标识符转义 + 边界", async () => {
  const { diffAction } = await import("../lib/ops/tools/files.js");
  const s = (o) => JSON.stringify(o);
  const d = (p) => diffAction({ action: "json", ...p });

  // 1) 三类变更 + 路径形状
  const r = d({
    textA: s({ user: { name: "a", age: 1 }, items: [1, 2, 3], keep: { x: 1 } }),
    textB: s({ user: { name: "b", age: 1 }, items: [1, 9], keep: { x: 1 }, extra: true }),
  });
  assert.equal(r.ok, true);
  assert.equal(r.action, "json");
  assert.equal(r.equal, false);
  const paths = r.changes.map((c) => c.path + ":" + c.op);
  assert.deepEqual(paths, ["$.user.name:replace", "$.items[1]:replace", "$.items[2]:remove", "$.extra:add"]);
  assert.equal(r.summary.add, 1);
  assert.equal(r.summary.remove, 1);
  assert.equal(r.summary.replace, 2);

  // 2) 非法标识符 -> 方括号路径（JSONPath 对齐）
  const esc = d({ textA: s({ "x-y": 2, ok: 3 }), textB: s({ "x-y": 9, ok: 4 }) });
  assert.deepEqual(esc.changes.map((c) => c.path), ["$['x-y']", "$.ok"]);

  // 3) 等值：equal=true，零变更
  const same = d({ textA: '{"k":1}', textB: '{"k":1}' });
  assert.equal(same.equal, true);
  assert.equal(same.changes.length, 0);

  // 4) 非法 JSON 必须被兜住，且指明是哪一侧
  const bad = d({ textA: "{bad", textB: "{}" });
  assert.equal(bad.ok, false);
  assert.match(String(bad.reason), /A 侧不是合法 JSON/);

  // 5) 类型变化带 typeChange，而不是递归进不同结构
  const typeChg = d({ textA: '{"a":1}', textB: '{"a":[1]}' });
  assert.equal(typeChg.changes.length, 1);
  assert.equal(typeChg.changes[0].typeChange, "number->array");

  // 6) 缺侧直接报错
  const miss = d({ textB: "{}" });
  assert.equal(miss.ok, false);
  assert.match(String(miss.reason), /缺少 fileA 或 textA/);

  // 7) maxChanges 截断：truncated 置位且 totalChanges 给真值
  const cut = d({ textA: "{}", textB: s({ a: 1, b: 2, c: 3 }), maxChanges: 2 });
  assert.equal(cut.truncated, true);
  assert.equal(cut.totalChanges, 3);
  assert.equal(cut.changes.length, 2);

  // 8) 数组增长走 add
  const grow = d({ textA: "[1]", textB: "[1,2,3]" });
  assert.deepEqual(grow.changes.map((c) => c.path + ":" + c.op), ["$[1]:add", "$[2]:add"]);
});

test("ultra_diff action=json：深嵌套保护 + 注册表接线 + 文本模式不受影响", async () => {
  const { diffAction } = await import("../lib/ops/tools/files.js");
  const s = (o) => JSON.stringify(o);
  const d = (p) => diffAction({ action: "json", ...p });

  // 9) 深度保护：两侧同构 70 层、仅叶子不同 -> 在第 65 层输出截断标记
  const deep = (v, n) => { let root = { n: v }; for (let i = 0; i < n; i += 1) root = { n: root }; return root; };
  const deepR = d({ textA: s(deep(1, 70)), textB: s(deep(2, 70)) });
  assert.equal(deepR.ok, true);
  assert.ok(deepR.changes.some((c) => String(c.before).includes("超深嵌套已截断")), "70 层应触发深度保护");
  // 对照：30 层未触上限，应给出真正的叶子路径
  const ok30 = d({ textA: s(deep(1, 30)), textB: s(deep(2, 30)) });
  assert.ok(!ok30.changes.some((c) => String(c.before).includes("超深嵌套已截断")), "30 层不应触发保护");

  // 10) 真实注册表接线：走 TOOLS 里的 ultra_diff.execute，确认 action 透传
  const tool = TOOLS.find((t) => t.name === "ultra_diff");
  assert.ok(tool, "ultra_diff 应已注册");
  const viaTool = tool.execute({ action: "json", textA: '{"a":1}', textB: '{"a":2}' });
  assert.equal(viaTool.ok, true);
  assert.equal(viaTool.action, "json");
  assert.equal(viaTool.changes[0].path, "$.a");

  // 11) 回归保护：不传 action 仍是文本行级（旧调用方零改动）
  const text = tool.execute({ textA: "a\nb\n", textB: "a\nc\n" });
  assert.equal(text.ok, true);
  assert.equal(text.action, undefined, "文本模式不应带 action 字段");
  assert.equal(text.stat.added, 1);
  assert.equal(text.stat.removed, 1);
  assert.equal(typeof text.unified, "string");
});

// ---------- ultra_regex 灾难性回溯的真隔离（1.18.33） ----------
// 旧实现只有「形态预检 + risk 提示」，但 JS 正则没有执行超时 —— 提示救不了已经卡死的
// exec。现在危险形态走 worker，超时 terminate 硬杀；安全模式仍走主进程快路径（零额外开销）。
test("ultra_regex：灾难性回溯被 worker 硬超时杀掉，不卡住主进程", async () => {
  const { regexAction } = await import("../lib/ops/tools/regex.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-redos-"));
  try {
    fs.writeFileSync(path.join(dir, "evil.txt"), "a".repeat(40) + "!\n", "utf8");
    const t0 = Date.now();
    // 预算刻意给 worker 启动留余量：1200ms 在负载高时可能还没起完线程就判超时，
    // 会让断言变成间歇性红（本机实测过一次门禁失败，3 次复跑全过）。
    const r = await regexAction({ pattern: "(a+)+$", path: dir, timeoutMs: 2500 });
    const ms = Date.now() - t0;
    // 本质断言：主进程没被卡死。40 个 a 的 (a+)+$ 是 2^40 级回溯，不隔离就是天文数字时间。
    assert.ok(ms < 20000, "危险正则必须在预算内返回，实际 " + ms + "ms（说明主进程被卡住了）");
    assert.equal(r.ok, false, "危险模式不应返回 ok:true");
    assert.equal(r.mode, "blocked");
    // code 必须来自"没有在主进程里跑"这一类：要么超时被杀，要么 worker 自身起不来。
    // 两者都满足保护目标；只认 regex-timeout 会把环境抖动写成代码缺陷。
    assert.ok(/^regex-(timeout|worker-)/.test(String(r.code)), "应是被隔离拦下，实际 code=" + r.code);
    assert.match(String(r.reason), /强制终止|worker/);
    assert.equal(typeof r.risk, "string", "应带上危险的形态名");
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test("ultra_regex：安全模式仍走主进程快路径（不启 worker），结果与旧行为一致", async () => {
  const { regexAction } = await import("../lib/ops/tools/regex.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-safe-"));
  try {
    fs.writeFileSync(path.join(dir, "a.txt"), "hello world\nfoo bar\n", "utf8");
    const r = await regexAction({ pattern: "bar", path: dir });
    assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
    assert.equal(r.isolated, undefined, "安全模式不应进 worker（否则每次普通搜索都多几十 ms）");
    assert.equal(r.matches.length, 1);
    assert.equal(r.matches[0].line, 2, "行号应与旧实现一致");
    assert.equal(r.matches[0].column, 5, "列号应与旧实现一致");
    assert.equal(r.risk, null, "安全模式 risk 应为 null");
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test("ultra_regex：显式 timeoutMs 强制隔离，命中结果仍与快路径相同", async () => {
  const { regexAction } = await import("../lib/ops/tools/regex.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-force-"));
  try {
    fs.writeFileSync(path.join(dir, "a.txt"), "Hello\nhello\nHELLO\n", "utf8");
    const fast = await regexAction({ pattern: "hello", path: dir });
    const iso = await regexAction({ pattern: "hello", path: dir, timeoutMs: 8000 });
    assert.equal(iso.ok, true, JSON.stringify(iso).slice(0, 200));
    assert.equal(iso.isolated, true, "显式 timeoutMs 应强制进 worker");
    const shape = (m) => m.map((x) => x.line + ":" + x.column + ":" + x.text);
    assert.deepEqual(shape(iso.matches), shape(fast.matches), "两条路径的命中形状必须相同");
    assert.equal(iso.filesScanned, fast.filesScanned);
    assert.equal(iso.filesMatched, fast.filesMatched);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test("ultra_regex：危险模式 + confirm 替换不得落盘（超时保护优先于写）", async () => {
  const { regexAction } = await import("../lib/ops/tools/regex.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oh-redos-w-"));
  try {
    const file = path.join(dir, "c.txt");
    const original = "a".repeat(40) + "!\n";
    fs.writeFileSync(file, original, "utf8");
    const r = await regexAction({ pattern: "(a+)+$", path: file, replacement: "X", confirm: true, timeoutMs: 2500 });
    assert.equal(r.ok, false);
    assert.ok(/^regex-(timeout|worker-)/.test(String(r.code)), "应被隔离拦下，实际 " + r.code);
    assert.equal(fs.readFileSync(file, "utf8"), original, "超时保护失败时绝不能改文件");
    assert.equal((r.wrote || []).length, 0);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test("regex-core.scanFiles：批量扫描主体（worker 的逻辑核心，主进程可测）", async () => {
  const { buildRegex, scanFiles } = await import("../lib/ops/core/regex-core.mjs");
  const files = ["/r/a.txt", "/r/b.txt", "/r/big.txt", "/r/broken.txt"];
  // b.txt 刻意不含 pattern "a"（gamma 里含 a，会误算成命中）
  const store = { "/r/a.txt": "alpha\nbeta\n", "/r/b.txt": "hello\nworld\n", "/r/big.txt": "x".repeat(50) };
  const readFile = (file, limit) => {
    if (file === "/r/broken.txt") throw new Error("EACCES 读不了");
    const text = store[file];
    if (text === undefined) throw new Error("ENOENT");
    return text.length > limit ? null : text;
  };
  const re = buildRegex("a", "g");
  const out = scanFiles(files, re, { maxMatches: 10, maxFileBytes: 20, root: "/r", readFile });
  assert.equal(out.filesScanned, 2, "big.txt 超限被跳过、broken.txt 计入 failures，剩 2 个");
  assert.equal(out.filesMatched, 1, "只有 a.txt 命中");
  assert.equal(out.failures.length, 1);
  assert.equal(out.failures[0].file, "broken.txt", "失败路径应相对 root");
  assert.ok(String(out.failures[0].reason).includes("EACCES"));
  assert.equal(out.hits[0].line, 1);
  assert.equal(out.truncated, false);

  // maxMatches 触顶 -> truncated
  const cut = scanFiles(["/r/a.txt"], buildRegex("a|b|e|t", "g"), { maxMatches: 2, root: "/r", readFile });
  assert.equal(cut.hits.length, 2);
  assert.equal(cut.truncated, true);

  // 零宽匹配必须推进 lastIndex，否则死循环
  const zero = scanFiles(["/r/a.txt"], buildRegex("", "g"), { maxMatches: 3, root: "/r", readFile });
  assert.equal(zero.hits.length, 3);
  assert.equal(zero.truncated, true);
});

// ---------- DSH 客户端兼容检测（1.18.35）：新门禁自己也要有测试 ----------
// 为什么必须测：compat 是第 6 关门禁。如果它自己坏了（asar 对齐算错、KNOWN 表被清空、
// 接缝探测退化成恒真），门禁会静默通过 —— 这正是 A-030「兜底覆盖度=安全网可靠性」的同类。

test("compat：asar 头按 4 字节对齐（不对齐会读进上个文件，A-040）", async () => {
  const { detectDshVersion } = await import("../scripts/compat.mjs");
  const fsMod = await import("node:fs");
  // 关键区分：**「本机没装客户端」与「装了但读不出来」不能走同一个断言**。
  // 否则对齐算错时 detectDshVersion 返回 ok:false，测试会当成环境缺失而放行
  // （第一次跑证伪就是这么漏的）。
  const asarExists = fsMod.default.existsSync("C:/Users/SGY666/AppData/Local/Programs/DeepSeek Harness/resources/app.asar");
  const r = detectDshVersion();
  if (!r.ok) {
    if (asarExists) {
      assert.fail("本机存在 app.asar 但解析失败，说明解析逻辑坏了：" + JSON.stringify(r.notes));
    }
    // 确实没装客户端：不误报为失败，但必须明确说「无法检测」
    assert.equal(r.ok, false);
    assert.ok(Array.isArray(r.notes) && r.notes.length > 0, "找不到时必须带回原因");
    return;
  }
  // 能读出来就说明对齐正确；版本形状必须是 semver-ish（rc.N 后缀允许）
  assert.match(String(r.version), /^\d+\.\d+\.\d+(-[\w.]+)?$/, "版本形状异常：" + r.version);
  assert.ok(String(r.name).startsWith("@deepseek-ai/"), "包名异常：" + r.name);
  assert.ok(r.asar && r.asar.endsWith("app.asar"));
});

test("compat：全部候选都找不到时返回 ok:false，不抛异常", async () => {
  const { detectDshVersion } = await import("../scripts/compat.mjs");
  const r = detectDshVersion(["C:/nonexistent-a/app.asar", "/nonexistent-b/app.asar"]);
  assert.equal(r.ok, false, "找不到时不应报 ok:true");
  assert.equal(r.asar, null);
  assert.ok(String(r.reason).includes("找不到"), "应说明找不到：" + r.reason);
  assert.equal(r.notes.length, 2, "每个候选都应留下一条原因");
});

test("compat：KNOWN 适配表非空且含当前实测版本 rc.4（登记表不能空）", async () => {
  const { KNOWN } = await import("../scripts/compat.mjs");
  const keys = Object.keys(KNOWN);
  assert.ok(keys.length >= 1, "KNOWN 不能是空表（空表会让所有版本都报警）");
  assert.ok(keys.includes("0.3.0-rc.4"), "本轮实测的 rc.4 必须在表里：[" + keys.join(", ") + "]");
  for (const k of keys) assert.ok(String(KNOWN[k]).length > 0, "适配记录不能为空串：" + k);
});

test("compat：probeSeams 的 7 个接缝全部可用（且不真连外部，不挂住进程）", async () => {
  const { probeSeams } = await import("../scripts/compat.mjs");
  const t0 = Date.now();
  const seams = await probeSeams();
  const ms = Date.now() - t0;
  assert.equal(seams.length, 8, "接缝数应为 8（7 个宿主接缝 + 1 个 bridge 替身自检），实际 " + seams.length);
  const bad = seams.filter((s) => !s.ok).map((s) => s.name + ":" + s.detail);
  assert.equal(bad.length, 0, "接缝不可用：" + bad.join(" | "));
  // fake bridge 生效的判据：装载本身要快（真连 VS Code 会起子进程，秒级甚至挂住）
  assert.ok(ms < 20000, "probeSeams 不应真连外部，实际 " + ms + "ms（A-041）");
  const names = seams.map((s) => s.name);
  for (const must of ["tools.register 接缝", "systemPrompt.section 接缝", "tools/post-execute 接缝", "webServer 路由接缝"]) {
    assert.ok(names.includes(must), "缺接缝：" + must);
  }
});

test("compat：main() 返回结构化结果（退出码交给 CLI 守卫，便于测试）", async () => {
  const { main } = await import("../scripts/compat.mjs");
  const r = await main();
  assert.equal(typeof r.ok, "boolean", "main 应返回 ok");
  assert.equal(r.failed, 0, "本机接缝应全过：" + JSON.stringify(r.seams.filter(s=>!s.ok)));
  assert.equal(r.seams.length, 8);
  assert.ok(r.ver && typeof r.ver.ok === "boolean");
});

// CLI 路径必须单独测：main() 返回结果、守卫决定退出码 —— 这是「门禁真的能跑」的唯一证明。
// 起子进程在这里是合理的（compat 自身 3 秒结束、用 fake bridge 不连外部），与 preflight 的 CLI 测试同模式。
test("compat CLI：直接运行 exit 0，且输出含客户端版本与「兼容检测通过」", () => {
  const out = execFileSync(process.execPath, ["scripts/compat.mjs"], { cwd: ROOT, encoding: "utf8", timeout: 90000 });
  assert.match(out, /DSH 客户端兼容检测/, "缺标题");
  assert.match(out, /兼容检测通过：\d+ 个接缝全部可用/, "缺通过结论：\n" + out.slice(0, 400));
  // 有客户端时必须打出真实版本号（这也是 asar 解析在 CLI 路径下可用的证据）
  if (/客户端: @deepseek-ai/.test(out)) {
    assert.match(out, /客户端: @deepseek-ai\/\S+ \d+\.\d+\.\d+/, "版本行格式异常");
  }
});

// 这三条覆盖的是「环境分支」：本机跑不到，但坏了会让门禁误判 —— 必须能测。
test("compat：pickRawFs 在 Electron 下优先 original-fs，缺失时回退普通 fs", async () => {
  const { pickRawFs } = await import("../scripts/compat.mjs");
  const fakeOriginal = { tag: "original" };
  const fakeFs = { tag: "plain" };
  // 非 Electron：直接给普通 fs
  const plain = pickRawFs({}, () => { throw new Error("不应被调用"); });
  assert.ok(plain && typeof plain.openSync === "function", "非 Electron 应直接给普通 fs");
  // Electron + original-fs 可用
  const got = pickRawFs({ electron: "44.0.0" }, () => fakeOriginal);
  assert.equal(got, fakeOriginal, "Electron 下应优先 original-fs");
  // Electron + original-fs 抛错（老版本）：回退普通 fs，不抛
  const fallback = pickRawFs({ electron: "30.0.0" }, () => { throw new Error("no module"); });
  assert.ok(fallback && typeof fallback.openSync === "function", "应回退到可用 fs，实际：" + String(fallback));
});

test("compat：readDshPkg 对缺 package.json 的 header 返回 null（不抛）", async () => {
  const { readDshPkg } = await import("../scripts/compat.mjs");
  assert.equal(readDshPkg("/tmp/x.asar", null, 0), null);
  assert.equal(readDshPkg("/tmp/x.asar", {}, 0), null);
  assert.equal(readDshPkg("/tmp/x.asar", { files: {} }, 0), null);
  assert.equal(readDshPkg("/tmp/x.asar", { files: { dsh: {} } }, 0), null, "dsh 无 files 时应返回 null");
  assert.equal(readDshPkg("/tmp/x.asar", { files: { dsh: { files: {} } } }, 0), null, "缺 package.json 条目应返回 null");
});

test("compat：main 注入「检测不到版本」时仍能返回结果（覆盖未检测到分支）", async () => {
  const { main } = await import("../scripts/compat.mjs");
  const r = await main({
    detect: () => ({ ok: false, asar: null, reason: "测试注入：找不到", notes: ["fake"] }),
    probe: async () => [{ name: "假接缝", ok: true, detail: "注入" }],
  });
  assert.equal(r.ok, true, "接缝全过时不应因版本缺失而失败");
  assert.equal(r.ver.ok, false);
  assert.equal(r.seams.length, 1);
});

test("compat：pickRawFs 不传 loader 时走默认 require，缺 original-fs 就回退（覆盖默认分支）", async () => {
  const { pickRawFs } = await import("../scripts/compat.mjs");
  // 不传 loadOriginalFs → 走 (m) => createRequire(...)(m)；系统 node 里没有 original-fs → 抛 → 回退
  const got = pickRawFs({ electron: "44.0.0" });
  assert.ok(got && typeof got.openSync === "function", "应回退到可用 fs，实际：" + String(got));
});

test("compat：detectDshVersion 对畸形 asar 不抛，且清理 fd（覆盖 catch 清理分支）", async () => {
  const { detectDshVersion } = await import("../scripts/compat.mjs");
  const fsMod = await import("node:fs");
  const osMod = await import("node:os");
  const pathMod = await import("node:path");
  const dir = fsMod.default.mkdtempSync(pathMod.default.join(osMod.default.tmpdir(), "oh-bad-asar-"));
  const bad = pathMod.default.join(dir, "bad.asar");
  try {
    // 16 字节头 + headerSize 声明得比文件实际大得多（1 MiB，而文件只有 16 字节）。
    // 不要用 0xFFFFFFFF —— Buffer.alloc(4GiB) 会真的去分配内存，把测试拖死（实测踩过一次）。
    // 这里 readSync 读不满 → JSON.parse 抛 → 走 catch，验证「畸形 asar 不抛给调用方」。
    const buf = Buffer.alloc(16);
    buf.writeUInt32LE(1024 * 1024, 12);
    fsMod.default.writeFileSync(bad, buf);
    const r = detectDshVersion([bad]);
    assert.equal(r.ok, false, "畸形 asar 不应报 ok:true");
    assert.equal(r.asar, null);
    assert.equal(r.notes.length, 1, "应留下一条原因");
    assert.ok(String(r.notes[0]).includes("bad.asar"), "原因里应点名是哪个文件：" + r.notes[0]);
  } finally {
    try { fsMod.default.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

// ---------- 发布自校验（1.18.36）：发完必须自己证明附件真的在 ----------
// 起因：1.18.35 发布时附件上传中断，tag/release 都建好了、只差附件。
// 脚本报了失败，但「失败」与「发完整了」的区别当时只能靠人去 GitHub 手动查。

test("release：checkReleaseComplete 认出完整 / 缺附件 / 大小为 0 / 未传完", async () => {
  // release.mjs 顶层会 process.exit（没 TOKEN 时），不能 import —— 判据在独立纯函数模块里
  const { checkReleaseComplete } = await import("../scripts/release-check.mjs");
  const tgz = "dsh-omnihands-9.9.9.tgz";
  assert.equal(checkReleaseComplete({ assets: [{ name: tgz, size: 1234, state: "uploaded" }] }, tgz).ok, true);
  const missing = checkReleaseComplete({ assets: [] }, tgz);
  assert.equal(missing.ok, false);
  assert.match(missing.reason, /没有/);
  const zero = checkReleaseComplete({ assets: [{ name: tgz, size: 0, state: "uploaded" }] }, tgz);
  assert.equal(zero.ok, false);
  assert.match(zero.reason, /大小为 0/);
  const half = checkReleaseComplete({ assets: [{ name: tgz, size: 99, state: "starter" }] }, tgz);
  assert.equal(half.ok, false);
  assert.match(half.reason, /state=starter/);
  // 空 release / 无 assets 字段也不能抛
  assert.equal(checkReleaseComplete(null, tgz).ok, false);
  assert.equal(checkReleaseComplete({}, tgz).ok, false);
});

test("release：脚本源码含自校验与续做提示（防止被改回「只 POST 不回读」）", () => {
  const src = fs.readFileSync(path.join(ROOT, "scripts", "release.mjs"), "utf8");
  assert.match(src, /checkReleaseComplete\s*\(/, "必须回读校验，而不是发完就算");
  assert.match(src, /重跑即可续传/, "失败时必须告诉人怎么续做");
  assert.match(src, /preflight 6 关/, "门禁关数注释要与实际一致（1.18.34 已增 compat）");
});

// ---------- 免 shell 跑 npm（1.18.37）：DEP0190 的结构性消除 ----------
// 背景：Windows 上 Node 拒绝直接 exec .cmd（EINVAL），所以一直 shell:true + args 数组；
// Node 22 起这组合告警 DEP0190（参数未转义 = 注入面，且未来会移除）。
// 解法：用 node 直接跑 npm-cli.js，完全不走 shell。

test("npm-run：有 npm-cli.js 时走 node 直调（shell=false），缺失时回退 shell", async () => {
  const { npmCommand, npmRunArgs } = await import("../scripts/npm-run.mjs");
  const c = npmCommand();
  assert.ok(c && typeof c.file === "string" && c.file.length > 0, "必须给可执行文件");
  assert.ok(Array.isArray(c.prefixArgs), "prefixArgs 必须是数组");
  if (c.shell === false) {
    // 免 shell 路径：必须是 node 自己 + npm-cli.js 前缀（这样参数不会被 shell 解释）
    assert.equal(c.file, process.execPath, "免 shell 时必须用 process.execPath");
    assert.equal(c.prefixArgs.length, 1, "前缀应只有 npm-cli.js 一个");
    assert.match(c.prefixArgs[0], /npm-cli\.js$/, "前缀应是 npm-cli.js：" + c.prefixArgs[0]);
  } else {
    // 回退路径：只用 npm 名字，且必须显式 shell=true（否则 Windows 上 EINVAL）
    assert.equal(c.file, "npm");
    assert.equal(c.prefixArgs.length, 0);
    assert.equal(c.shell, true);
  }
  const args = npmRunArgs("test");
  assert.ok(args.includes("run") && args.includes("test"), "应包含 run <script>：" + JSON.stringify(args));
  assert.ok(args.includes("--silent"), "应带 --silent 以免 npm 自己的日志混进门禁输出");
});

test("npm-run：preflight 与 release 都不再 shell:true + args 数组（防 DEP0190 回归）", () => {
  // 只扫代码，不扫注释 —— 注释里会提到 `shell: true` 做说明，扫进去会误报（第一版就这么红了一次）。
  const stripComments = (src) => src.split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");
  for (const f of ["scripts/preflight.mjs", "scripts/release.mjs"]) {
    const code = stripComments(fs.readFileSync(path.join(ROOT, f), "utf8"));
    assert.match(code, /npmCommand\(\)/, f + " 应使用共享助手");
    assert.doesNotMatch(code, /execFileSync\("npm"/, f + " 不应再直接 execFileSync(\"npm\")");
    assert.doesNotMatch(code, /shell:\s*true/, f + " 不应硬编码 shell:true（交给助手判断）");
  }
});
