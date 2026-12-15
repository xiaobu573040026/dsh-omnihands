// omnihands/vscode/bridge —— VS Code 语义层的高层封装。
//
// 三层结构：
//   DSH 工具表  <-本文件->  MCP 客户端(mcp.js)  <-NDJSON->  vsab-cli.cjs  <-命名管道->  VS Code 扩展
//
// 为什么要这么绕：LSP、调试器、终端都在 VS Code 进程里，插件进程不可能直接调它们。
// CLI 是官方扩展自带的 MCP 前端，负责「冷启动 VS Code / 找到该工作区的命名管道 / 转发」。
// 我们这一层只做三件事：懒启动、状态机、把工具清单和调用结果翻译成 DSH 的形状。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { McpStdioClient, resolveNode } from "./mcp.js";

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;

export class VscodeBridge {
  constructor({ cliPath, logger = () => {}, getWorkspace = () => process.cwd(), spawnMode = "on-demand", onStateChange = () => {} }) {
    this.cliPath = cliPath;
    this.logger = logger;
    this.getWorkspace = getWorkspace;
    this.spawnMode = spawnMode;
    this.onStateChange = onStateChange;
    this.client = null;
    this.state = "idle"; // idle | connecting | connected | error
    this.lastError = "";
    this.serverInfo = null;
    this.tools = [];
    this.toolsFetchedAt = 0;
    this.workspace = "";
    this.connectPromise = null;
    this.reconnectTimer = null;
    this.reconnectAttempt = 0;
  }

  status() {
    return {
      state: this.state,
      serverInfo: this.serverInfo,
      toolCount: this.tools.length,
      toolsFetchedAt: this.toolsFetchedAt,
      workspace: this.workspace,
      spawnMode: this.spawnMode,
      pid: this.client ? this.client.pid : null,
      lastError: this.lastError,
      stderrTail: this.client ? this.client.stderr.slice(-12) : [],
    };
  }

  #setState(next, error) {
    const changed = this.state !== next;
    this.state = next;
    if (error !== undefined) this.lastError = error;
    if (changed) {
      try { this.onStateChange(this.status()); } catch {}
    }
  }

  #resolveWorkspace() {
    let workspace = "";
    try { workspace = String(this.getWorkspace() || ""); } catch {}
    if (!workspace || !fs.existsSync(workspace)) workspace = process.env.OMNIHANDS_WORKSPACE || os.homedir();
    return workspace;
  }

  async connect({ force = false } = {}) {
    if (this.state === "connected" && this.client && !this.client.closed && !force) return this.status();
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = (async () => {
      this.#setState("connecting");
      if (this.client) {
        try { await this.client.close(); } catch {}
        this.client = null;
      }
      const workspace = this.#resolveWorkspace();
      this.workspace = workspace;
      const node = resolveNode();
      const client = new McpStdioClient({
        command: node.command,
        args: [this.cliPath, "mcp", "--workspace", workspace, "--spawn", this.spawnMode],
        cwd: workspace,
        env: node.env,
        logger: this.logger,
        requestTimeoutMs: 180000,
      });
      client.onExit = (reason) => {
        if (this.state !== "connecting") {
          this.#setState("error", reason);
          this.#scheduleReconnect();
        }
      };
      this.client = client;
      try {
        await client.start();
        this.serverInfo = client.serverInfo;
        this.tools = await client.listTools();
        this.toolsFetchedAt = Date.now();
        this.reconnectAttempt = 0;
        this.#setState("connected", "");
        this.logger("vscode 已连接：workspace=" + workspace + "，工具 " + this.tools.length + " 个");
      } catch (error) {
        const message = String((error && error.message) || error);
        this.#setState("error", message);
        this.logger("vscode 连接失败：" + message);
        try { await client.close(); } catch {}
        if (this.client === client) this.client = null;
        this.#scheduleReconnect();
      }
      return this.status();
    })();
    try {
      return await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  #scheduleReconnect() {
    if (this.reconnectTimer) return;
    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * Math.pow(2, Math.min(6, this.reconnectAttempt)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.state === "connected") return;
      void this.connect();
    }, delay);
    if (typeof this.reconnectTimer.unref === "function") this.reconnectTimer.unref();
  }

  async refreshTools() {
    if (!this.client || this.state !== "connected") await this.connect();
    if (!this.client || this.state !== "connected") return this.tools;
    try {
      this.tools = await this.client.listTools();
      this.toolsFetchedAt = Date.now();
    } catch (error) {
      this.logger("tools/list 失败：" + String(error && error.message));
    }
    return this.tools;
  }

  /**
   * 调一个 VS Code 工具。返回 DSH 工具的形状：
   * 成功 { ok:true, text } / 失败 { ok:false, reason }。
   * MCP 的 isError 也要当失败，否则模型会把 "文件不存在" 当成功读下去。
   */
  async callTool(name, args, { timeoutMs } = {}) {
    if (!this.client || this.state !== "connected") await this.connect();
    if (!this.client || this.state !== "connected") {
      return { ok: false, reason: "VS Code 桥未连接：" + (this.lastError || "未知原因") };
    }
    try {
      const result = await this.client.callTool(name, args, { timeoutMs });
      const content = Array.isArray(result?.content) ? result.content : [];
      const text = content
        .map((part) => (part && typeof part.text === "string" ? part.text : part && part.type ? "[" + part.type + "]" : ""))
        .filter(Boolean)
        .join("\n");
      if (result && result.isError === true) return { ok: false, reason: text || "工具返回 isError" };
      return { ok: true, text };
    } catch (error) {
      const message = String((error && error.message) || error);
      // 超时/进程退出之后状态已经不可信，下一次调用前重连。
      if (error && error.code === "ETIMEDOUT") this.#setState("error", message);
      return { ok: false, reason: message };
    }
  }

  /**
   * 运行期切换工作区。
   *
   * 为什么必须有：插件装载时还不知道"用户当前在哪个项目"——DSH 的进程 cwd 是
   * profile 目录（~/.dsh/profiles/desktop），拿它当 workspace 会让 VS Code 打开错目录，
   * 54 个 vscode_* 工具全部报"通道无响应"。工作区只能在每次调用时从宿主解析。
   */
  async setWorkspace(workspace) {
    const next = String(workspace || "").trim();
    if (!next || next === this.workspace) return this.workspace;
    const wasConnected = this.state === "connected";
    this.workspace = next;
    this.logger("工作区切换 -> " + next + (wasConnected ? "（重连以重建通道）" : ""));
    if (wasConnected) await this.restart();
    return next;
  }

  async restart() {
    this.reconnectAttempt = 0;
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    return this.connect({ force: true });
  }

  async close() {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.client) { try { await this.client.close(); } catch {} this.client = null; }
    this.#setState("idle");
  }
}
