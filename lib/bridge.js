// omnihands/bridge —— 控制面板与宿主之间的 HTTP 通道。
//
// 为什么不用 DSH 的 settings 服务当传输：settings 改的是组成配置，一次 mutate
// 会重挂插件树；而「开关一个工具」必须是无感的。这里自己开三条路由，读写 state.json，
// 改完立刻调 syncAll() 让工具表与开关同步，不需要重启 DSH。
//
// 安全：只接受本机来源（Host 必须是 loopback / localhost），写操作只接受 POST。
// 面板与 DSH Web 同源，同源请求不会带 Origin 差异，跨站脚本也拿不到 POST 之外的路径。
import fs from "node:fs";
import { vscodeToolMeta, vscodeToolMetaAll, riskOf, riskLabel, trifectaOf, presetPlan } from "./catalog.js";
import { renderSnapshotMarkdown } from "./export.js";
import { taintOf, resetTaint } from "./guard.js";
import { recent, stats as historyStats, clear as clearHistory } from "./history.js";

const PREFIX = "/api/omnihands";
const MAX_BODY = 256 * 1024;

// 面板要显示版本号；只在装载时读一次，读不到不影响任何功能。
const PLUGIN_VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version || "";
  } catch {
    return "";
  }
})();

function writeJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" });
  res.end(payload);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return undefined;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return undefined; }
}

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost", "[::1]"]);

function hostAllowed(req) {
  const host = String(req.headers.host || "");
  if (!host) return true; // 本机 HTTP/1.1 不带 Host 的情况极少，交给后续同源检查
  const hostname = host.replace(/:\d+$/, "").toLowerCase();
  return LOOPBACK.has(hostname) || hostname.endsWith(".localhost");
}

export function makeRoutes(deps) {
  const {
    bridge, registry, readState, patchState, syncAll, syncOpsTools, syncVscodeTools,
    toolMeta, opsGroups, vscodeGroups, opsTools, statePath, stateDir, pluginName, getWorkspace,
  } = deps;

  // bridge 里只需要"有哪些 vscode 工具名 + 危险标记"来算预设，不需要真实 tools/list。
  const vscodeMetaAll = () => vscodeToolMetaAll();

  const describeTool = (tool, group, enabled, kind) => {
    const danger = toolMeta[tool.name] ? toolMeta[tool.name].danger === true : tool.danger === true;
    const risk = riskOf(tool.name, { danger, kind });
    return {
      name: tool.name,
      title: (toolMeta[tool.name] && toolMeta[tool.name].title) || tool.title || tool.name,
      description: String(tool.description || ""),
      danger,
      group,
      kind,
      enabled,
      registered: registry.has(tool.name),
      stats: readState().stats?.[tool.name] || { calls: 0, errors: 0, lastAt: 0 },
      // 单工具画像（MCP 四提示词 + 三件套三维）
      hints: risk.hints,
      trifecta: risk.trifecta,
      riskLabel: riskLabel(risk),
    };
  };

  const snapshot = () => {
    const state = readState();
    const opsSurface = {
      id: "ops",
      label: "本地手脚",
      sub: "OPS Ultra · " + opsTools.length + " 个工具",
      groups: opsGroups.map((group) => {
        const groupOn = state.groups?.[group.id] !== false;
        const tools = opsTools
          .filter((tool) => (toolMeta[tool.name] ? toolMeta[tool.name].group : "fs") === group.id)
          .map((tool) => describeTool(tool, group.id, groupOn && state.tools?.[tool.name] !== false, "ops"));
        return { ...group, enabled: groupOn, tools };
      }),
    };
    const vscodeTools = bridge.tools.map((tool) => {
      const meta = vscodeToolMeta(tool.name);
      const group = typeof tool.group === "string" ? tool.group : meta.group;
      const enabled =
        state.vscode?.enabled !== false &&
        state.vscode?.groups?.[group] !== false &&
        state.vscode?.disabledTools?.[tool.name] !== false;
      return describeTool(
        { name: "vscode_" + tool.name, title: tool.title || meta.title, description: tool.description, danger: tool.danger === undefined ? meta.danger : tool.danger },
        group,
        enabled,
        "vscode",
      );
    });
    const vscodeSurface = {
      id: "vscode",
      label: "编辑器语义层",
      sub: "VS Code Bridge · " + vscodeTools.length + " 个工具",
      groups: vscodeGroups.map((group) => ({
        ...group,
        enabled: state.vscode?.enabled !== false && state.vscode?.groups?.[group.id] !== false,
        tools: vscodeTools.filter((tool) => tool.group === group.id),
      })),
    };
    const allTools = [...opsSurface.groups, ...vscodeSurface.groups].flatMap((group) => group.tools);
    const tri = trifectaOf(allTools, taintOf());
    // 预设的影响必须可预览：面板要在按下「只读」之前就说清会关掉几个。
    const presetRows = allTools.map((tool) => ({ name: tool.name, kind: tool.kind, danger: tool.danger === true }));
    return {
      version: 1,
      plugin: pluginName,
      pluginVersion: PLUGIN_VERSION,
      statePath,
      stateDir,
      limits: state.limits || null,
      presets: {
        all: presetPlan(presetRows, "all").disable.length,
        readonly: presetPlan(presetRows, "readonly").disable.length,
        minimal: presetPlan(presetRows, "minimal").disable.length,
      },
      counts: {
        total: allTools.length,
        enabled: allTools.filter((tool) => tool.enabled).length,
        ops: opsTools.length,
        vscode: vscodeTools.length,
        registered: registry.size,
      },
      // 会话级风险：三件套是否同时可用（单工具注释表达不了组合风险，这一条必须汇总）
      risk: {
        trifecta: tri,
        taint: taintOf(), // 进程汇总；单会话标记由命中它的那次调用决定
        sessionKey: (deps.state && typeof deps.state.currentSessionKey === "function" ? deps.state.currentSessionKey() : undefined) || null,
        counts: {
          readOnly: allTools.filter((tool) => tool.hints?.readOnlyHint).length,
          destructive: allTools.filter((tool) => tool.hints?.destructiveHint).length,
          openWorld: allTools.filter((tool) => tool.hints?.openWorldHint).length,
        },
      },
      // 最近调用（脱敏摘要）：回答"刚才到底调了什么"，而不是只有次数
      recent: recent(40),
      history: historyStats(),
      surfaces: [opsSurface, vscodeSurface],
      vscode: {
        ...bridge.status(),
        enabled: state.vscode?.enabled !== false,
        autoLaunch: state.vscode?.autoLaunch !== false,
        workspace: getWorkspace(),
      },
      ui: state.ui || {},
    };
  };

  // 1.17.54：enabled 按布尔语义解释 —— 字符串 "false"/"0" 与 0 也算关闭。
  // 之前判断是 `!== false`，JSON 里带 "false" 会被当成「开启」：想关的反被打开。
  const off = (v) => v === false || v === "false" || v === 0 || v === "0";
  const applyOps = async (body) => {
    const ops = Array.isArray(body && body.ops) ? body.ops : [];
    if (ops.length === 0) return { ok: false, code: "no-ops", message: "ops 为空" };
    const changed = [];
    patchState((draft) => {
      draft.tools = draft.tools || {};
      draft.groups = draft.groups || {};
      draft.vscode = draft.vscode || { enabled: true, groups: {}, disabledTools: {} };
      draft.vscode.groups = draft.vscode.groups || {};
      draft.vscode.disabledTools = draft.vscode.disabledTools || {};
      draft.ui = draft.ui || {};
      for (const op of ops) {
        if (!op || typeof op.op !== "string") continue;
        // 语义预设：按风险提示词批量开关。
        // 为什么不做参数级规则：dsh-permission-rules 已经把「按 tools/params/paths 匹配
        // allow/deny/ask」做透了，重复造没有意义。这里做的是另一层 —— 按**工具语义**
        // 一键收敛，不需要懂工具名就能把高危面砍掉。
        if (op.op === "preset" && typeof op.mode === "string") {
          // 语义预设：按风险提示词批量开关，不需要懂工具名就能砍掉高危面。
          // 参数级 allow/deny/ask 规则交给 dsh-permission-rules —— 那层它做透了，重复造没价值。
          const rows = [
            ...opsTools.map((tool) => ({ name: tool.name, kind: "ops", danger: toolMeta[tool.name]?.danger === true })),
            ...Object.entries(vscodeMetaAll()).map(([name, meta]) => ({ name: "vscode_" + name, kind: "vscode", danger: meta.danger === true })),
          ];
          const plan = presetPlan(rows, op.mode);
          const off = new Set(plan.disable);
          for (const name of rows.map((row) => row.name)) {
            const bare = name.startsWith("vscode_") ? name.slice(7) : null;
            if (off.has(name)) {
              if (bare) draft.vscode.disabledTools[bare] = false;
              else draft.tools[name] = false;
            } else if (bare) delete draft.vscode.disabledTools[bare];
            else delete draft.tools[name];
          }
          changed.push("preset:" + op.mode + "（保留 " + plan.keep + "/" + plan.total + "）");
        }
        if (op.op === "setTool" && typeof op.name === "string") {
          if (off(op.enabled)) draft.tools[op.name] = false;
          else delete draft.tools[op.name];
          changed.push(op.name + "=" + !off(op.enabled));
        } else if (op.op === "setGroup" && typeof op.group === "string") {
          // 启用必须显式写 true：删键会被 merge(DEFAULT_STATE, next) 补回默认 false，
          // 导致 collaborate 这类默认关闭的组「点了启用却永远关着」。
          draft.groups[op.group] = !off(op.enabled);
          changed.push("group:" + op.group + "=" + !off(op.enabled));
        } else if (op.op === "setVscode" && typeof op.enabled === "boolean") {
          draft.vscode.enabled = op.enabled;
          changed.push("vscode=" + op.enabled);
        } else if (op.op === "setVscodeGroup" && typeof op.group === "string") {
          // 同上：collaborate 默认 false，删键会被默认补回 → 显式写 true 才能真正打开。
          draft.vscode.groups[op.group] = !off(op.enabled);
          changed.push("vscodeGroup:" + op.group + "=" + !off(op.enabled));
        } else if (op.op === "setVscodeTool" && typeof op.name === "string") {
          const raw = String(op.name).replace(/^vscode_/, "");
          if (off(op.enabled)) draft.vscode.disabledTools[raw] = false;
          else delete draft.vscode.disabledTools[raw];
          changed.push("vscodeTool:" + raw + "=" + !off(op.enabled));
        } else if (op.op === "setUi" && op.patch && typeof op.patch === "object") {
          Object.assign(draft.ui, op.patch);
          changed.push("ui");
        } else if (op.op === "setWorkspace" && typeof op.path === "string") {
          draft.vscode.workspace = op.path;
          changed.push("workspace=" + op.path);
        } else if (op.op === "setSpawnMode" && typeof op.mode === "string") {
          draft.vscode.spawnMode = op.mode;
          changed.push("spawnMode=" + op.mode);
        }
      }
      return draft;
    });
    syncAll();
    return { ok: true, value: { changed, snapshot: snapshot() } };
  };

  const launchEditor = async () => {
    const workspace = getWorkspace();
    const { spawn } = await import("node:child_process");
    const { resolveCommand } = await import("./ops/core/exec.js");
    // 2026-12-21（1.17.7）：spawn 不存在的命令不会同步抛出（ENOENT 走异步 error 事件）→ 原实现
    // 「code 不存在也返回 launched:true」，那个 catch 永远进不去。先 resolveCommand 探真伪。
    const resolved = await resolveCommand("code");
    const hasCode = resolved !== null || (process.platform !== "win32" && fs.existsSync("/usr/local/bin/code"));
    if (!hasCode) {
      return { ok: false, code: "code-cli-missing", message: "找不到 code 命令；请手动打开 VS Code 到 " + workspace };
    }
    const candidates = process.platform === "win32"
      ? ["code.cmd", "code"]
      : ["code", "/usr/local/bin/code"];
    for (const command of candidates) {
      try {
        const child = spawn(command, ["--reuse-window", workspace], { detached: true, stdio: "ignore", windowsHide: true, shell: process.platform === "win32" });
        child.unref();
        return { ok: true, value: { launched: true, command: resolved || command, workspace } };
      } catch {}
    }
    return { ok: false, code: "code-cli-missing", message: "找不到 code 命令；请手动打开 VS Code 到 " + workspace };
  };

  const guard = (req, res) => {
    if (!hostAllowed(req)) { writeJson(res, 403, { ok: false, code: "forbidden-host", message: "只接受本机请求" }); return false; }
    return true;
  };
  const guardPost = (req, res) => {
    if (!guard(req, res)) return false;
    if (req.method !== "POST") { writeJson(res, 405, { ok: false, code: "method-not-allowed", message: "请用 POST" }); return false; }
    // 1.17.52 CSRF 加固：写操作只接受 application/json。
    // 跨站简单请求只能带 text/plain / x-www-form-urlencoded / multipart/form-data（浏览器不需要预检），
    // 带 application/json 则是非简单请求 → 浏览器先发 CORS 预检，本服务不回应 Allow-* → 预检失败。
    // 所以「必须 JSON」把跨站写操作挡在 Cors 预检之前（无 Origin 检查也能防）。
    const ct = String((req.headers && req.headers["content-type"]) || "").toLowerCase();
    if (!ct.includes("application/json")) {
      writeJson(res, 415, { ok: false, code: "unsupported-media-type", message: "写操作只接受 Content-Type: application/json" });
      return false;
    }
    return true;
  };

  return [
    {
      kind: "exact",
      path: PREFIX + "/state",
      handler: async (req, res) => {
        if (!guard(req, res)) return;
        try { writeJson(res, 200, { ok: true, value: snapshot() }); }
        catch (error) { writeJson(res, 500, { ok: false, code: "snapshot-failed", message: String(error && error.message) }); }
      },
    },
    {
      kind: "exact",
      path: PREFIX + "/mutate",
      handler: async (req, res) => {
        if (!guardPost(req, res)) return;
        const body = await readJsonBody(req);
        if (body === undefined) { writeJson(res, 400, { ok: false, code: "bad-json", message: "请求体不是合法 JSON" }); return; }
        try { writeJson(res, 200, await applyOps(body)); }
        catch (error) { writeJson(res, 500, { ok: false, code: "mutate-failed", message: String(error && error.message) }); }
      },
    },
    {
      kind: "exact",
      path: PREFIX + "/vscode/reconnect",
      handler: async (req, res) => {
        if (!guardPost(req, res)) return;
        try {
          const status = await bridge.restart();
          if (status.state === "connected") syncVscodeTools();
          writeJson(res, 200, { ok: true, value: status });
        } catch (error) { writeJson(res, 500, { ok: false, code: "reconnect-failed", message: String(error && error.message) }); }
      },
    },
    {
      kind: "exact",
      path: PREFIX + "/vscode/refresh",
      handler: async (req, res) => {
        if (!guardPost(req, res)) return;
        try {
          await bridge.refreshTools();
          syncVscodeTools();
          writeJson(res, 200, { ok: true, value: bridge.status() });
        } catch (error) { writeJson(res, 500, { ok: false, code: "refresh-failed", message: String(error && error.message) }); }
      },
    },
    {
      kind: "exact",
      path: PREFIX + "/vscode/launch",
      handler: async (req, res) => {
        if (!guardPost(req, res)) return;
        try { writeJson(res, 200, await launchEditor()); }
        catch (error) { writeJson(res, 500, { ok: false, code: "launch-failed", message: String(error && error.message) }); }
      },
    },
    {
      // 能力快照导出：这个会话"能碰什么"落成一份可以交给别人审的 markdown。
      kind: "exact",
      path: PREFIX + "/export.md",
      handler: async (req, res) => {
        if (!guard(req, res)) return;
        try {
          const markdown = renderSnapshotMarkdown(snapshot());
          res.writeHead(200, {
            "content-type": "text/markdown; charset=utf-8",
            "content-disposition": 'attachment; filename="omnihands-capability-snapshot.md"',
            "cache-control": "no-store",
            "referrer-policy": "no-referrer",
          });
          res.end(markdown);
        } catch (error) {
          writeJson(res, 500, { ok: false, code: "export-failed", message: String(error && error.message) });
        }
      },
    },
    {
      kind: "exact",
      path: PREFIX + "/history",
      handler: async (req, res) => {
        if (!guard(req, res)) return;
        const limit = Number((req.url || "").split("limit=")[1]) || 40;
        writeJson(res, 200, { ok: true, value: { items: recent(limit), stats: historyStats() } });
      },
    },
    {
      kind: "exact",
      path: PREFIX + "/history/clear",
      handler: async (req, res) => {
        if (!guardPost(req, res)) return;
        clearHistory();
        writeJson(res, 200, { ok: true, value: { cleared: true } });
      },
    },
    {
      // taint 是宿主进程级状态（面板拿不到会话 id），所以给它一个显式清除入口：
      // 「已经处理过这次外泄链路」由人来确认，而不是让警报一直亮到进程重启。
      kind: "exact",
      path: PREFIX + "/taint/reset",
      handler: async (req, res) => {
        if (!guardPost(req, res)) return;
        // 支持 ?session=<id> 只清那一个；不带则清进程全部。
        const raw = String(req.url || "");
        const m = raw.match(/[?&]session=([^&]+)/);
        const sessionKey = m ? decodeURIComponent(m[1]) : undefined;
        resetTaint(sessionKey);
        writeJson(res, 200, { ok: true, value: { taint: taintOf(), cleared: sessionKey || "process" } });
      },
    },
    {
      kind: "exact",
      path: PREFIX + "/open-state-dir",
      handler: async (req, res) => {
        if (!guardPost(req, res)) return;
        try {
          const { spawn } = await import("node:child_process");
          if (process.platform === "win32") spawn("explorer.exe", [stateDir], { detached: true, stdio: "ignore" }).unref();
          else if (process.platform === "darwin") spawn("open", [stateDir], { detached: true, stdio: "ignore" }).unref();
          else spawn("xdg-open", [stateDir], { detached: true, stdio: "ignore" }).unref();
          writeJson(res, 200, { ok: true, value: { dir: stateDir } });
        } catch (error) { writeJson(res, 500, { ok: false, code: "open-failed", message: String(error && error.message) }); }
      },
    },
  ];
}
