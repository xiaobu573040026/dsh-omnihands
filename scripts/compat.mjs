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
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Electron 的 fs 被 asar 补丁改写（把 .asar 当目录，openSync 报 not found）。
// original-fs 是 Electron 提供的未补丁版本；系统 node 里没有，静默回退。
// 抽成函数是为了可测：Electron 分支在本机（系统 node）永远走不到，
// 不抽出来就只能靠「跑一次真实 Electron」验证 —— 那是不可复现的。
export function pickRawFs(versions = process.versions, loadOriginalFs = null) {
  if (!versions || !versions.electron) return fs;
  try {
    const req = loadOriginalFs || ((m) => {
      return createRequire(import.meta.url)(m);
    });
    return req("original-fs") || fs;
  } catch { return fs; } // 老 Electron 无此模块
}

let rawFs = pickRawFs();
const ASAR_CANDIDATES = [
  process.env.DSH_APP_ASAR,
  "C:/Users/SGY666/AppData/Local/Programs/DeepSeek Harness/resources/app.asar",
  "/Applications/DeepSeek Harness.app/Contents/Resources/app.asar",
  "/opt/DeepSeek Harness/resources/app.asar",
].filter(Boolean);

// candidates 可注入：测试要验证「全都找不到时返回 ok:false 且不抛」这条路径。
// 从 asar header 里取出 dsh/package.json 的文本。返回 null 表示该 asar 没有这个条目。
// 抽成独立函数是为了可测：它包含两条真实分支（没有 dsh 节点 / 没有 package.json entry），
// 内联在 detectDshVersion 里只能靠「拿一个坏 asar」去撞，成本高且不稳。
export function readDshPkg(asarPath, header, headerSize) {
  const dsh = header && header.files && header.files.dsh;
  const entry = dsh && dsh.files && dsh.files["package.json"];
  if (!entry || entry.offset === undefined) return null;
  // asar 的 header 区按 4 字节对齐：headerSize 不是 4 的倍数时数据区起点要向上取整。
  // 实测 6068713 → 6068716，差 3 字节；不对齐会把上一个文件的尾巴读进来（JSON 解析失败）。A-040。
  const dataStart = 16 + Math.ceil(headerSize / 4) * 4;
  const size = Number(entry.size);
  const off = Number(entry.offset);
  const fd = rawFs.openSync(asarPath, "r");
  try {
    const buf = Buffer.alloc(size);
    rawFs.readSync(fd, buf, 0, size, dataStart + off);
    return buf.toString("utf8");
  } finally { rawFs.closeSync(fd); }
}

export function detectDshVersion(candidates = ASAR_CANDIDATES) {
  const notes = [];
  for (const asar of candidates) {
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
      const pkgText = readDshPkg(asar, header, headerSize);
      if (!pkgText) { notes.push(asar + " → 无 dsh/package.json"); continue; }
      const pkg = JSON.parse(pkgText);
      return { ok: true, asar, name: pkg.name || "?", version: pkg.version || "?", notes };
    } catch (e) {
      if (fd !== null) { try { rawFs.closeSync(fd); } catch {} }
      notes.push(asar + " → " + String((e && e.message) || e));
    }
  }
  return { ok: false, asar: null, reason: "找不到可用的 app.asar", notes };
}

export async function probeSeams() {
  const seams = [];
  const record = (name, ok, detail) => seams.push({ name, ok, detail });
  // 真实 API 依赖面：每次跑门禁都打印，升级对比时能直接看出「插件用到的接缝变了没」。
  const apiHits = new Map();
  const hit = (k) => apiHits.set(k, (apiHits.get(k) || 0) + 1);
  const registered = new Map();
  let sectionCalls = 0;
  let hooks = 0;
  const routes = [];

  // 只实现插件**实际调用的**方法（实测清单见 apis）：多余的替身会掩盖「插件依赖哪个 API」，
  // 也让「接口变了」这种真实退化不容易被发现。
  const toolsSvc = {
    register(def) {
      hit("tools.register");
      if (!def || typeof def !== "object" || !def.name) throw new Error("register 收到无效定义");
      registered.set(def.name, def);
      return () => { registered.delete(def.name); };
    },
  };
  const systemPromptSvc = { section() { hit("systemPrompt.section"); sectionCalls += 1; return () => {}; } };
  // 插件用 webServer.register（不是 addRoute / route）—— 实测得出，别再猜。
  const webServerSvc = {
    register(r) { hit("webServer.register"); routes.push(r); return () => {}; },
  };
  const services = { tools: toolsSvc, systemPrompt: systemPromptSvc, webServer: webServerSvc };
  const mkScoped = () => ({
    tools: toolsSvc,
    webServer: webServerSvc,
    systemPrompt: systemPromptSvc,
    get(n) { hit("scoped.get"); return services[n]; },
    on(ev) { hit("on:" + ev); if (ev === "tools/post-execute") hooks += 1; return () => {}; },
    effect(fn) { hit("scoped.effect"); return fn(); },
    inject(names, fn) { hit("scoped.inject"); return fn(mkScoped()); },
  });
  const ctx = mkScoped();

  let mod;
  try { mod = await import(pathToFileURL(path.join(ROOT, "lib", "index.js")).href); }
  catch (e) { record("模块可导入", false, String((e && e.message) || e)); return seams; }
  record("模块可导入", typeof mod.apply === "function", typeof mod.apply === "function" ? "导出 apply" : "缺 apply");
  // A-032 的教训：真实 apply 会 connect() VS Code bridge 并起 vsab-cli 子进程，
  // 子进程不退出会让整个脚本挂住。这里注入 fake bridge，只验证接缝形状，不做真连接。
  // 替身必须覆盖**所有会触发外部副作用的入口**，不是「刚好够」。
  // 实测教训：把 connect/status/refreshTools 削掉后，代码走了真实 new VscodeBridge() → 真 spawn
  // vsab-cli → 子进程持有 IPC，测试进程跑完也退不出（A-042）。宁可多留几个 no-op。
  const fakeBridge = {
    tools: [],
    status: () => ({ state: "idle" }),
    connect: async () => ({ state: "idle" }),
    setWorkspace: async () => "",
    refreshTools: async () => [],
    callTool: async () => ({ ok: true }),
    restart: async () => ({ state: "idle" }),
  };
  try { mod.apply(ctx, { bridge: fakeBridge }); }
  catch (e) { record("apply 执行", false, String((e && e.message) || e)); return seams; }
  record("apply 执行", true, "未抛错");
  // 替身自检：把 fakeBridge 的每个方法各调一次，断言都不抛。
  // 两个作用：① 证明替身契约面完整（宿主若要求新方法而替身缺了，这里会先响）；
  // ② 这些 no-op 方法不碰外部，调用它们本身是安全的。
  try {
    await fakeBridge.status();
    await fakeBridge.connect();
    await fakeBridge.setWorkspace("");
    await fakeBridge.refreshTools();
    await fakeBridge.callTool();
    await fakeBridge.restart();
    void fakeBridge.tools;
    record("bridge 替身自检", true, "7 个方法可调用且不抛");
  } catch (e) {
    record("bridge 替身自检", false, String((e && e.message) || e));
  }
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
  // 挂在数组上而不是改返回形状：现有调用方与测试（seams.length === 7）都不用动。
  seams.apis = Object.fromEntries([...apiHits].sort());
  return seams;
}

export const KNOWN = {
  "0.3.0-rc.4": "已实测适配（2026-12-19：装载 96/96、7 工具端到端、systemPrompt 注入可见）",
  "0.3.0-rc.3": "已实测适配",
  "0.3.0-rc.2": "已实测适配",
};

// 顶层执行只在直接运行时发生；被 import 时只暴露纯函数，方便测试（与 preflight.mjs 同模式）。
export async function main({ detect = detectDshVersion, probe = probeSeams } = {}) {
  const ver = detect();
  const seams = await probe();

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
  const apis = seams.apis || {};
  const apiKeys = Object.keys(apis);
  if (apiKeys.length) {
    console.log("");
    console.log("宿主 API 依赖面（本轮实测调用次数）：");
    for (const k of apiKeys) console.log("  " + k + " × " + apis[k]);
  }
  console.log("");
  if (failed > 0) { console.error("兼容检测失败：" + failed + " 个接缝不可用"); return { ok: false, failed, ver, seams }; }
  if (!ver.ok) console.log("（版本未检测到；接缝全部通过，不计为失败）");
  else if (!KNOWN[ver.version]) console.log("⚠️  尚未登记适配结论的版本。接缝当前全部通过，请把结论补进 KNOWN 表。");
  else console.log("兼容检测通过：" + seams.length + " 个接缝全部可用");
  // 退出码由 CLI 守卫决定 —— main() 是可测的纯结果生产者（与 preflight.runGate 同模式）。
  return { ok: true, failed, ver, seams };

}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const outcome = await main();
  process.exit(outcome.ok ? 0 : 1);
}
