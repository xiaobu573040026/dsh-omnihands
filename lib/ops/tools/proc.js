// 进程与端口占用者：查进程树、定位端口被谁占、杀掉需要 confirm。
// Windows 走 PowerShell -EncodedCommand（UTF-16LE base64），彻底绕开引号与代码页问题。
// 关键：查询类调用必须 clip:false —— 否则 exec 的默认截断会在 JSON 中间插省略标记，解析必失败。
import { run, clip } from "../core/exec.js";
import { parseNetstat } from "./net.js";

const PROTECTED = new Set([
  "system", "system idle process", "registry", "memory compression", "smss",
  "csrss", "wininit", "winlogon", "services", "lsass",
]);

function clampInt(value, def, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function bareName(s) {
  return String(s || "").replace(/\.exe$/i, "").toLowerCase();
}

function psEncode(script) {
  return Buffer.from(script, "utf16le").toString("base64");
}

async function runPs(script, timeoutMs = 30000) {
  return run("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", psEncode(script)], {
    timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    clip: false,
  });
}

function parsePs(out) {
  let s = String(out || "").replace(/^\uFEFF/, "").trim();
  if (!s) return [];
  const i = s.search(/[\[{]/);
  if (i > 0) s = s.slice(i);
  const lastBracket = Math.max(s.lastIndexOf("]"), s.lastIndexOf("}"));
  if (lastBracket >= 0) s = s.slice(0, lastBracket + 1);
  const parsed = JSON.parse(s);
  return Array.isArray(parsed) ? parsed : [parsed];
}

const PS_BASE = "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)";

function fastScript() {
  return [
    "$ErrorActionPreference = 'Stop'",
    PS_BASE,
    "$out = foreach ($p in Get-Process) { [pscustomobject]@{ pid=[int]$p.Id; ppid=0; name=[string]$p.ProcessName; cmdline=''; mem=[int64]$p.WorkingSet64 } }",
    "ConvertTo-Json -InputObject @($out) -Compress -Depth 2",
  ].join("\n");
}

// 2026-12-16：tree 不需要 CommandLine（trimTree 只用 pid/name/mem）。
// 带 CommandLine 时 CIM 输出 220KB / 3.9~4.6s；不带时 54KB / 3.1~3.6s。按需查询。
function fullScript(withCmdline = true) {
  return [
    "$ErrorActionPreference = 'Stop'",
    PS_BASE,
    withCmdline
      ? "$rows = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, WorkingSetSize"
      : "$rows = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, WorkingSetSize",
    withCmdline
      ? "$out = foreach ($r in $rows) { [pscustomobject]@{ pid=[int]$r.ProcessId; ppid=[int]$r.ParentProcessId; name=[string]$r.Name; cmdline=[string]$r.CommandLine; mem=[int64]$r.WorkingSetSize } }"
      : "$out = foreach ($r in $rows) { [pscustomobject]@{ pid=[int]$r.ProcessId; ppid=[int]$r.ParentProcessId; name=[string]$r.Name; cmdline=''; mem=[int64]$r.WorkingSetSize } }",
    "ConvertTo-Json -InputObject @($out) -Compress -Depth 3",
  ].join("\n");
}

async function listWindows(full, withCmdline = true) {
  // 1.18.11：fast 路径原 20s —— 并发测试/高负载下 PowerShell 冷启动会超时（实测 1.18.11 发版门禁 38.6s 超时失败）。
  // 与 full 路径的 45s 对齐；正常情况仍是 1-2s，只是把上限放宽。
  const r = await runPs(full ? fullScript(withCmdline) : fastScript(), 45000);
  if (!r.ok) return { ok: false, reason: "PowerShell 查询进程失败", detail: clip(String(r.stderr || r.error || ""), 1500) };
  let rows;
  try { rows = parsePs(r.stdout); } catch (e) {
    return { ok: false, reason: "进程列表 JSON 解析失败：" + String((e && e.message) || e), detail: clip(String(r.stdout || ""), 600), bytes: String(r.stdout || "").length };
  }
  return {
    ok: true,
    processes: rows.map((x) => ({
      pid: Number(x.pid) || 0,
      ppid: Number(x.ppid) || 0,
      name: String(x.name || ""),
      cmdline: String(x.cmdline || "").slice(0, 400),
      memMB: Math.round((Number(x.mem) || 0) / 1048576 * 10) / 10,
    })),
  };
}

async function listUnix() {
  const r = await run("ps", ["-eo", "pid=,ppid=,rss=,comm=,args="], { timeoutMs: 20000, clip: false, maxBuffer: 32 * 1024 * 1024 });
  if (!r.ok) return { ok: false, reason: "ps 执行失败", detail: clip(String(r.stderr || r.error || ""), 800) };
  const processes = [];
  for (const line of String(r.stdout).split(/\r?\n/)) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s*(.*)$/);
    if (!m) continue;
    processes.push({ pid: Number(m[1]), ppid: Number(m[2]), memMB: Math.round(Number(m[3]) / 1024 * 10) / 10, name: m[4], cmdline: String(m[5] || "").slice(0, 400) });
  }
  return { ok: true, processes };
}

async function listProcesses(full, withCmdline = true) {
  return process.platform === "win32" ? listWindows(full, withCmdline) : listUnix();
}

function buildTree(rows) {
  const byPid = new Map(rows.map((p) => [p.pid, { ...p, children: [] }]));
  const roots = [];
  for (const node of byPid.values()) {
    const parent = byPid.get(node.ppid);
    if (parent && parent.pid !== node.pid) parent.children.push(node);
    else roots.push(node);
  }
  return { roots, byPid };
}

// children 一律是数组，数量单独给 childCount。原先「有子节点给数组、没子节点给数字」
// 让调用方必须先判断类型，是纯粹的自找麻烦。
function trimTree(nodes, depthLeft) {
  return nodes.map((n) => ({
    pid: n.pid, name: n.name, memMB: n.memMB,
    childCount: n.children.length,
    children: depthLeft > 1 && n.children.length ? trimTree(n.children, depthLeft - 1) : [],
  }));
}

export async function procAction(params = {}) {
  const p = params || {};
  const action = String(p.action || "list");
  const limit = clampInt(p.limit, 60, 1, 500);

  if (action === "kill") {
    if (p.confirm !== true) return { ok: false, reason: "kill 需要 confirm:true（会立即终止进程）", pid: Number(p.pid) || null };
    const pid = Number(p.pid);
    if (!Number.isInteger(pid) || pid <= 0) return { ok: false, reason: "pid 必须是正整数" };
    if (pid <= 4 || pid === process.pid) return { ok: false, reason: "拒绝终止 PID " + pid + "（系统进程或本进程）" };
    const listed = await listProcesses(true);
    if (!listed.ok) return listed;
    const target = listed.processes.find((x) => x.pid === pid);
    if (!target) return { ok: false, reason: "找不到 PID " + pid + "，可能已退出" };
    if (PROTECTED.has(bareName(target.name))) return { ok: false, reason: "拒绝终止受保护的关键进程：" + target.name, pid };
    if (p.name && !bareName(target.name).includes(bareName(p.name))) {
      return { ok: false, reason: "PID " + pid + " 的进程名是 " + target.name + "，与 name 参数不符，已拒绝", pid };
    }
    // tree:true 才连子进程一起终止，否则只杀这一个 —— 参数得真的生效，不能只是回显
    const killTree = p.tree === true;
    const r = process.platform === "win32"
      ? await run("taskkill", killTree ? ["/PID", String(pid), "/T", "/F"] : ["/PID", String(pid), "/F"], { timeoutMs: 20000 })
      : await run("kill", killTree ? ["-9", "-" + String(pid)] : ["-9", String(pid)], { timeoutMs: 10000 });
    return { ok: r.ok, pid, name: target.name, tree: p.tree === true, detail: clip(String((r.stdout || "") + (r.stderr || "")), 800), exitCode: r.exitCode };
  }

  if (action === "port") {
    const port = Number(p.port);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) return { ok: false, reason: "port 必须是 1-65535 的整数" };
    if (process.platform !== "win32") {
      const r = await run("ss", ["-tnp", "sport = :" + port], { timeoutMs: 15000, clip: false });
      return { ok: r.ok, action, port, detail: clip(String(r.stdout || r.stderr || ""), 2000) };
    }
    // 2026-12-16（新目标 Round 1）：原实现每条连接都跑一次 Get-Process，冷启动 4.8~7.1s；
    // netstat -ano 只要 0.1~0.35s（20~50×）。两路并行：连接表 + 进程名索引（Get-Process 快路径）。
    const [net, procs] = await Promise.all([
      run("netstat", ["-ano"], { timeoutMs: 20000, clip: false }),
      listProcesses(false),
    ]);
    if (!net.ok) return { ok: false, reason: "netstat 执行失败", detail: clip(String(net.stderr || net.error || ""), 1200) };
    const nameByPid = new Map();
    if (procs.ok) for (const pr of procs.processes) if (pr.pid) nameByPid.set(pr.pid, pr.name);
    const portStr = ":" + port;
    const rows = parseNetstat(net.stdout, "win32", true)
      .filter((x) => x.local.endsWith(portStr))
      .map((x) => ({
        state: x.state,
        local: x.local,
        remote: x.remote,
        pid: x.pid,
        name: x.pid == null ? "" : (nameByPid.get(x.pid) || ""),
      }));
    return { ok: true, action, port, count: rows.length, connections: rows, backend: "netstat", nameIndexOk: procs.ok };
  }

  const cmdlineQuery = String(p.cmdline || "").trim() !== "";
  const needFull = action === "tree" || cmdlineQuery;
  // tree 只用 pid/name/mem，不必查 CommandLine（CIM 输出 220KB→54KB，3.9s→3.1s）
  const listed = await listProcesses(needFull, cmdlineQuery);
  if (!listed.ok) return listed;
  const all = listed.processes;

  if (action === "list" || action === "find") {
    const name = bareName(p.name || "");
    const cmd = String(p.cmdline || "").trim().toLowerCase();
    let rows = all;
    if (name) rows = rows.filter((x) => bareName(x.name).includes(name));
    if (cmd) rows = rows.filter((x) => x.cmdline.toLowerCase().includes(cmd));
    rows.sort((a, b) => b.memMB - a.memMB);
    const total = rows.length;
    const page = rows.slice(0, limit);
    return { ok: true, action, platform: process.platform, total, count: page.length, truncated: total > limit, processes: page, source: needFull ? "cim" : "process" };
  }

  if (action === "tree") {
    const { roots, byPid } = buildTree(all);
    const pid = Number(p.pid) || 0;
    if (pid) {
      const node = byPid.get(pid);
      if (!node) return { ok: false, reason: "找不到 PID " + pid };
      return { ok: true, action, pid, root: trimTree([node], 4)[0], total: all.length };
    }
    // 父进程互指成环时 roots 会为空，此时退回「把每个节点都当根」，否则整棵树看起来像不存在
    const base = roots.length ? roots : Array.from(byPid.values());
    return { ok: true, action, roots: trimTree(base.slice(0, limit), 3), rootCount: base.length, total: all.length, truncated: base.length > limit };
  }

  return { ok: false, reason: "未知 action：" + action + "（可选 list/find/tree/port/kill）" };
}
