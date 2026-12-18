// DSH 客户端兼容检测（1.18.34）。
//
// 为什么需要它：DSH 升级（rc.3 → rc.4）可能悄悄改动插件契约 —— 最坏情况不是报错，
// 而是「装载成功但某个接缝静默失效」（1.18.21 的 systemPrompt 段落从未生效就是这类）。
// 人肉探测一次要解析 asar、翻包、逐条试；固化成脚本后升级 3 秒就能回答「还兼容吗」。
//
// 约束：不起子进程 / worker（A-032）；不依赖 DSH 内部模块；找不到客户端时明确说
// 「无法检测」而不是误报兼容。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Electron 的 fs 被 asar 补丁改写（把 .asar 当目录，openSync 报 not found）。
// original-fs 是 Electron 提供的未补丁版本；系统 node 里没有，静默回退。
let rawFs = fs;
if (process.versions.electron) {
  try {
    const { createRequire } = await import("node:module");
    rawFs = createRequire(import.meta.url)("original-fs");
  } catch { /* 老 Electron 无此模块 */ }
}

const ASAR_CANDIDATES = [
  process.env.DSH_APP_ASAR,
  "C:/Users/SGY666/AppData/Local/Programs/DeepSeek Harness/resources/app.asar",
  "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar",
  "/opt/DeepSeek Harness/resources/app.asar",
].filter(Boolean);

function detectDshVersion() {
  const notes = [];
  for (const asar of ASAR_CANDIDATES) {
    if (!asar || !rawFs.existsSync(asar)) { notes.push(asar + " → 不存在"); continue; }
    let fd = null;
    try {
      fd = rawFs.openSync(asar, "r");
      const head = Buffer.alloc(16);
      rawFs.readSync(fd, head, 0, 16, 0);
      const headerSize = head.readUInt32LE(12);
      const hb = Buffer.alloc(headerSize);
      rawFs.readSync(fd, hb, 0, headerSize, 16);
      rawFs.closeSync(fd); fd = null;
      const header = JSON.parse(hb.toString("utf8"));
      // 直取 dsh/package.json 两级（通用 walker 实测在这里取不到，固定路径可预测）
      const dsh = header && header.files && header.files.dsh;
      const entry = dsh && dsh.files && dsh.files["package.json"];
      if (!entry || entry.offset === undefined) { notes.push(asar + " → 无 dsh/package.json"); continue; }
      // asar 的 header 区按 4 字节对齐：headerSize 不是 4 的倍数时，数据区起点要向上取整。
      // 实测 6068713 → 6068716，差 3 字节；不对齐会把上一个文件的尾巴读进来（JSON 解析失败）。
      const dataStart = 16 + Math.ceil(headerSize / 4) * 4;
      const size = Number(entry.size);
      const off = Number(entry.offset);
      fd = rawFs.openSync(asar, "r");
      const buf = Buffer.alloc(size);
      rawFs.readSync(fd, buf, 0, size, dataStart + off);
      rawFs.closeSync(fd); fd = null;
      const pkg = JSON.parse(buf.toString("utf8"));
      return { ok: true, asar, name: pkg.name || "?", version: pkg.version || "?", notes };
    } catch (e) {
      if (fd !== null) { try { rawFs.closeSync(fd); } catch {} }
      notes.push(asar + " → " + String((e && e.message) || e));
    }
  }
  return { ok: false, asar: null, reason: "找不到可用的 app.asar", notes };
}

async function probeSeams() {
  const seams = [];
  const record = (name, ok, detail) => seams.push({ name, ok, detail });
  const registered = new Map();
  let sectionCalls = 0;
  let hooks = 0;
  const routes = [];

  const toolsSvc = {
    register(def) {
      if (!def || typeof def !== "object" || !def.name) throw new Error("register 收到无效定义");
      registered.set(def.name, def);
      return () => { registered.delete(def.name); };
    },
    get(n) { return registered.get(n); },
  };
  const systemPromptSvc = { section() { sectionCalls += 1; return () => {}; } };
  const webServerSvc = {
    addRoute(r) { routes.push(r); return () => {}; },
    route(r) { routes.push(r); return () => {}; },
    register(r) { routes.push(r); return () => {}; },
  };
  const services = { tools: toolsSvc, systemPrompt: systemPromptSvc, webServer: webServerSvc };
  const mkScoped = () => ({
    tools: toolsSvc,
    webServer: webServerSvc,
    systemPrompt: systemPromptSvc,
    get(n) { return services[n]; },
    on(ev) { if (ev === "tools/post-execute") hooks += 1; return () => {}; },
    effect(fn) { return fn(); },
    inject(names, fn) { return fn(mkScoped()); },
  });
  const ctx = mkScoped();

  let mod;
  try { mod = await import(pathToFileURL(path.join(ROOT, "lib", "index.js")).href); }
  catch (e) { record("模块可导入", false, String((e && e.message) || e)); return seams; }
  record("模块可导入", typeof mod.apply === "function", typeof mod.apply === "function" ? "导出 apply" : "缺 apply");
  // A-032 的教训：真实 apply 会 connect() VS Code bridge 并起 vsab-cli 子进程，
  // 子进程不退出会让整个脚本挂住。这里注入 fake bridge，只验证接缝形状，不做真连接。
  const fakeBridge = {
    tools: [],
    status: () => ({ state: "idle" }),
    connect: async () => ({ state: "idle" }),
    callTool: async () => ({ ok: true }),
    setWorkspace: async () => "",
    restart: async () => ({ state: "idle" }),
    refreshTools: async () => [],
  };
  try { mod.apply(ctx, { bridge: fakeBridge }); }
  catch (e) { record("apply 执行", false, String((e && e.message) || e)); return seams; }
  record("apply 执行", true, "未抛错");
  record("tools.register 接缝", registered.size > 0, "注册 " + registered.size + " 个工具");
  record("systemPrompt.section 接缝", sectionCalls > 0, "调用 " + sectionCalls + " 次，返回 disposer");
  record("tools/post-execute 接缝", hooks > 0, "挂 " + hooks + " 个钩子");
  record("webServer 路由接缝", routes.length > 0, "注册 " + routes.length + " 条路由");
  const bad = [];
  for (const [n, d] of registered) {
    if (!d.description) bad.push(n + "(缺 description)");
    if (!d.parameters) bad.push(n + "(缺 parameters)");
    if (typeof d.execute !== "function") bad.push(n + "(缺 execute)");
  }
  record("工具定义形状", bad.length === 0, bad.length ? bad.slice(0, 5).join(", ") : registered.size + " 个全部合规");
  return seams;
}

const KNOWN = {
  "0.3.0-rc.4": "已实测适配（2026-12-19：装载 96/96、7 工具端到端、systemPrompt 注入可见）",
  "0.3.0-rc.3": "已实测适配",
  "0.3.0-rc.2": "已实测适配",
};

const ver = detectDshVersion();
const seams = await probeSeams();

console.log("DSH 客户端兼容检测");
console.log("-".repeat(64));
if (ver.ok) {
  console.log("客户端: " + ver.name + " " + ver.version);
  console.log("来源:   " + ver.asar);
  console.log("适配记录: " + (KNOWN[ver.version] || "**未登记的版本** —— 请人工复核后补进 KNOWN"));
} else {
  console.log("客户端: 无法检测 —— " + ver.reason);
  for (const n of ver.notes || []) console.log("  · " + n);
  console.log("  （可用环境变量 DSH_APP_ASAR 指定 app.asar 路径）");
}
console.log("");
let failed = 0;
for (const s of seams) { if (!s.ok) failed += 1; console.log((s.ok ? "✅" : "❌") + " " + s.name.padEnd(26) + " " + s.detail); }
console.log("");
if (failed > 0) { console.error("兼容检测失败：" + failed + " 个接缝不可用"); process.exit(1); }
if (!ver.ok) console.log("（版本未检测到；接缝全部通过，不计为失败）");
else if (!KNOWN[ver.version]) console.log("⚠️  尚未登记适配结论的版本。接缝当前全部通过，请把结论补进 KNOWN 表。");
else console.log("兼容检测通过：" + seams.length + " 个接缝全部可用");
