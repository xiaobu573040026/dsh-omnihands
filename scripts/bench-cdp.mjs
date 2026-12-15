// CDP 基线：Edge --headless + remote-debugging → Performance.getMetrics。
// 上一轮 msedge --dump-dom 没有 paint 条目（0 条）、rAF 0 帧、reflow 0ms —— 没有渲染管线。
// 这一轮换 CDP：能拿到 LayoutCount / LayoutDuration / RecalcStyleDuration / ScriptDuration。
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const previewPath = path.join(ROOT, ".preview.html");
if (!existsSync(previewPath)) { console.error("缺 .preview.html —— 先跑 node scripts/preview.mjs"); process.exit(1); }

const EDGE = [process.env.OMNIHANDS_EDGE,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].find((p) => p && existsSync(p));
if (!EDGE) { console.error("找不到 Edge/Chrome"); process.exit(1); }

const PORT = Number(process.env.OMNIHANDS_CDP_PORT || 9333);
const profile = path.join(ROOT, ".tmp-cdp-profile");
fs.mkdirSync(profile, { recursive: true });

const child = spawn(EDGE, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore", windowsHide: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitPort() {
  for (let i = 0; i < 60; i++) {
    await sleep(300);
    try { const r = await fetch("http://127.0.0.1:" + PORT + "/json/version"); if (r.ok) return true; } catch {}
  }
  return false;
}

let exitCode = 1;
try {
  if (!(await waitPort())) { console.error("CDP 端口没起来"); throw new Error("no cdp"); }

  let tab = null;
  for (let i = 0; i < 10 && !tab; i++) {
    const r = await fetch("http://127.0.0.1:" + PORT + "/json/new?about:blank", { method: "PUT" });
    if (r.ok) tab = await r.json();
    else await sleep(300);
  }
  if (!tab) { console.error("/json/new 失败"); throw new Error("no tab"); }

  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("ws error")); });
  let nextId = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (e) => {
    const msg = JSON.parse(String(e.data));
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); if (msg.error) p.rej(new Error(JSON.stringify(msg.error))); else p.rec(msg.result); }
    else if (msg.method) events.push(msg.method);
  };
  const send = (method, params = {}) => new Promise((rec, rej) => {
    const id = ++nextId;
    pending.set(id, { rec, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send("Page.enable");
  await send("Performance.enable");
  const url = "file:///" + previewPath.replace(/\\/g, "/");
  await send("Page.navigate", { url });
  for (let i = 0; i < 100 && !events.includes("Page.loadEventFired"); i++) await sleep(50);
  await sleep(300);

  const metricsOf = async () => {
    const m = (await send("Performance.getMetrics")).metrics || [];
    const o = {};
    for (const x of m) o[x.name] = x.value;
    return o;
  };
  const m1 = await metricsOf();
  const coldMetrics = Object.assign({}, m1);
  console.log("load 之后:");
  for (const k of ["Nodes", "Documents", "LayoutCount", "LayoutDuration", "RecalcStyleCount", "RecalcStyleDuration", "ScriptDuration", "TaskDuration", "JSHeapUsedSize"]) {
    console.log("  " + k + " = " + (m1[k] === undefined ? "?" : (typeof m1[k] === "number" ? Math.round(m1[k] * 1000) / 1000 : m1[k])));
  }

  // 第二次导航同一页面（暖） —— 验证 220ms 是不是冷启动假象
  const ev0 = events.length;
  await send("Page.navigate", { url });
  for (let i = 0; i < 100 && events.length === ev0; i++) await sleep(50);
  await sleep(300);
  const m1b = await metricsOf();
  let warmLayout = null, warmRecalc = null;
  if (m1b.LayoutDuration !== undefined && m1.LayoutDuration !== undefined) warmLayout = Math.round((m1b.LayoutDuration - m1.LayoutDuration) * 1000) / 1000;
  if (m1b.RecalcStyleDuration !== undefined && m1.RecalcStyleDuration !== undefined) warmRecalc = Math.round((m1b.RecalcStyleDuration - m1.RecalcStyleDuration) * 1000) / 1000;
  console.log("第二次导航（暖）的绝对值: LayoutDuration=" + m1b.LayoutDuration + " s | RecalcStyleDuration=" + m1b.RecalcStyleDuration + " s | LayoutCount=" + m1b.LayoutCount + " | Nodes=" + m1b.Nodes + " | TaskDuration=" + m1b.TaskDuration + " s");
  console.log("（注：二次导航后 Performance metrics 重置，差值是负的 —— 不能跨导航相减）");
  try {
    const shot = await send("Page.captureScreenshot", { format: "png" });
    console.log("  screenshot bytes = " + (shot.data ? Math.round(shot.data.length * 0.75) : "?"));
  } catch (e) { console.log("  captureScreenshot 失败: " + String(e.message).slice(0, 120)); }
  await sleep(300);
  const m2 = await metricsOf();
  console.log("截图之后（delta）:");
  for (const k of ["LayoutCount", "LayoutDuration", "RecalcStyleCount", "RecalcStyleDuration"]) {
    console.log("  " + k + " Δ = " + (Math.round((m2[k] - m1[k]) * 1000) / 1000));
  }
  console.log("events:", events.filter((e) => /Page\.|Performance|Lifecycle/.test(e)).slice(0, 12).join(", "));
  ws.close();
  exitCode = 0;
} catch (e) {
  console.error("失败:", String(e && e.message).slice(0, 300));
} finally {
  try { child.kill(); } catch {}
  try { await sleep(500); fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  process.exit(exitCode);
}
