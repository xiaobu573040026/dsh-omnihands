// omnihands/vscode/mcp —— 最小 MCP stdio 客户端（NDJSON JSON-RPC 2.0）。
//
// 为什么自己写而不复用 @deepseek-ai/dsh-mcp-client：
//   1. 那个客户端把工具注册成 mcp__<server>__<tool>，名字由它定，我们无法在
//      UI 里按组开关（它注册完就不归我们管了）；
//   2. 它只在插件树挂载时启动一次，VS Code 后开/重启后要整棵重载才能恢复；
//   3. 工具清单要能随时重新拉取（UI 上要显示真实列表与连接状态）。
//
// 协议：MCP 的 stdio 传输是「一行一个 JSON」，没有 LSP 的 Content-Length 头。
// 这一点写错会表现为握手永远收不到响应 —— vsab 的 writeFrame 注释里也踩过同一个坑。
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PROTOCOL_VERSION = "2025-06-18";
const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26"];
const MAX_LINE_BYTES = 8 * 1024 * 1024;

/** 当前进程能不能直接当 node 用。Electron 宿主必须带 ELECTRON_RUN_AS_NODE。 */
export function resolveNode() {
  const env = process.env;
  const candidates = [
    env.OMNIHANDS_NODE,
    env.DSH_NODE_PATH,
    process.platform === "win32" ? "C:\\Program Files\\nodejs\\node.exe" : "/usr/local/bin/node",
    process.platform === "win32" ? "C:\\Program Files (x86)\\nodejs\\node.exe" : "/usr/bin/node",
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      if (fs.statSync(candidate).isFile()) return { command: candidate, env: {} };
    } catch {}
  }
  // PATH 兜底
  const pathDirs = String(env.PATH || "").split(process.platform === "win32" ? ";" : ":");
  for (const dir of pathDirs) {
    if (!dir) continue;
    for (const name of process.platform === "win32" ? ["node.exe"] : ["node"]) {
      const full = path.join(dir, name);
      try {
        if (fs.statSync(full).isFile()) return { command: full, env: {} };
      } catch {}
    }
  }
  // 最后：把自己（Electron）当 node 跑。这条在 node 宿主上等价于直接用 node。
  return { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } };
}

export class McpStdioClient {
  constructor({ command, args = [], cwd, env = {}, logger = () => {}, requestTimeoutMs = 120000 }) {
    this.command = command;
    this.args = args;
    this.cwd = cwd;
    this.env = env;
    this.logger = logger;
    this.requestTimeoutMs = requestTimeoutMs;
    this.child = null;
    this.buffer = Buffer.alloc(0);
    this.nextId = 1;
    this.pending = new Map();
    this.stderr = [];
    this.closed = false;
    this.serverInfo = null;
    this.protocolVersion = null;
  }

  get pid() {
    return this.child ? this.child.pid : null;
  }

  async start() {
    if (this.child) return;
    const child = spawn(this.command, this.args, {
      cwd: this.cwd,
      env: { ...process.env, ...this.env },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;
    child.stdout.on("data", (chunk) => this.#onData(chunk));
    child.stderr.on("data", (chunk) => {
      const text = String(chunk);
      // 只留最后 40 行：vsab 的日志会刷很多行，全留会吃掉内存
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        this.stderr.push(line);
      }
      if (this.stderr.length > 40) this.stderr.splice(0, this.stderr.length - 40);
      this.logger("vscode[stderr] " + text.trim().slice(0, 500));
    });
    child.on("exit", (code, signal) => {
      this.closed = true;
      const reason = "MCP 进程退出 code=" + code + " signal=" + signal;
      this.logger(reason);
      for (const [, entry] of this.pending) {
        entry.reject(new Error(reason));
        clearTimeout(entry.timer);
      }
      this.pending.clear();
      this.child = null;
      this.onExit?.(reason);
    });
    child.on("error", (error) => {
      this.logger("MCP 进程启动失败: " + String(error && error.message));
      this.onExit?.("spawn error: " + String(error && error.message));
    });

    const result = await this.request("initialize", {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { roots: { listChanged: false } },
      clientInfo: { name: "dsh-omnihands", version: "1.0.0" },
    });
    this.serverInfo = result?.serverInfo ?? null;
    const negotiated = typeof result?.protocolVersion === "string" ? result.protocolVersion : "";
    this.protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(negotiated) ? negotiated : PROTOCOL_VERSION;
    this.notify("notifications/initialized", {});
    return result;
  }

  #onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (true) {
      const nl = this.buffer.indexOf(0x0a);
      if (nl < 0) {
        if (this.buffer.length > MAX_LINE_BYTES) this.buffer = Buffer.alloc(0);
        return;
      }
      const line = this.buffer.subarray(0, nl).toString("utf8").trim();
      this.buffer = this.buffer.subarray(nl + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue; // 非 JSON 行（日志混入 stdout）直接丢
      }
      if (message && message.id !== undefined && message.id !== null && this.pending.has(message.id)) {
        const entry = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(entry.timer);
        if (message.error) entry.reject(Object.assign(new Error(String(message.error.message || "MCP error")), { code: message.error.code }));
        else entry.resolve(message.result);
        continue;
      }
      // 服务器主动发的通知（例如 tools/list_changed）交给上层
      if (message && typeof message.method === "string") this.onNotification?.(message);
    }
  }

  notify(method, params) {
    if (!this.child || this.closed) return;
    const frame = { jsonrpc: "2.0", method, params: params ?? {} };
    try {
      this.child.stdin.write(JSON.stringify(frame) + "\n");
    } catch (error) {
      this.logger("MCP 写入失败: " + String(error && error.message));
    }
  }

  request(method, params, { timeoutMs } = {}) {
    return new Promise((resolve, reject) => {
      if (!this.child || this.closed) {
        reject(new Error("MCP 进程未运行"));
        return;
      }
      const id = this.nextId++;
      const budget = timeoutMs ?? this.requestTimeoutMs;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(Object.assign(new Error("MCP 请求超时 " + method + "（" + budget + "ms）"), { code: "ETIMEDOUT" }));
      }, budget);
      this.pending.set(id, { resolve, reject, timer });
      const frame = { jsonrpc: "2.0", id, method, params: params ?? {} };
      try {
        this.child.stdin.write(JSON.stringify(frame) + "\n");
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  async listTools() {
    const result = await this.request("tools/list", {}, { timeoutMs: 30000 });
    return Array.isArray(result?.tools) ? result.tools : [];
  }

  async callTool(name, args, { timeoutMs } = {}) {
    return this.request("tools/call", { name, arguments: args ?? {} }, { timeoutMs });
  }

  async close() {
    this.closed = true;
    const child = this.child;
    this.child = null;
    if (!child) return;
    for (const [, entry] of this.pending) {
      entry.reject(new Error("MCP 客户端关闭"));
      clearTimeout(entry.timer);
    }
    this.pending.clear();
    try {
      child.stdin.end();
    } catch {}
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        try { child.kill(); } catch {}
        resolve();
      }, 1500);
      child.once("exit", () => { clearTimeout(timer); resolve(); });
      try { child.kill(); } catch { clearTimeout(timer); resolve(); }
    });
  }
}
