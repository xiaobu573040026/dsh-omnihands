// 网络与端口：本机监听、连通性探测、HTTP 头。不依赖 curl。
import net from "node:net";
import { run } from "../core/exec.js";

/** 把 netstat/ss 的输出解析成结构化行（纯函数，便于确定性测试）。 */
export function parseNetstat(stdout, platform, wantAll) {
  const rows = [];
  for (const line of String(stdout).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (platform === "win32") {
      if (!wantAll && !/LISTENING/i.test(t)) continue;
      // 2026-12-16（1.17.2）：原正则只认 LISTENING|ESTABLISHED|TIME_WAIT|UDP 四种状态，
      // CLOSE_WAIT / FIN_WAIT_1 / SYN_SENT 等行的 state 变成 ""、pid 变成 null（all:true 时丢信息）。
      // 改成「任意大写状态词」（Windows netstat 的状态全是 A-Z_）+ 行尾 pid；UDP 无状态列仍兼容。
      const m = t.match(/^(TCP|UDP)\s+(\S+)\s+(\S+)(?:\s+([A-Z_][A-Z0-9_]*))?(?:\s+(\d+))?\s*$/i);
      if (!m) continue;
      const local = m[2];
      const port = Number((local.match(/:(\d+)$/) || [])[1] || 0);
      if (!port) continue;
      rows.push({ proto: m[1].toUpperCase(), local, remote: m[3], state: m[4] || "", pid: m[5] ? Number(m[5]) : null });
    } else {
      const m = t.match(/^(\S+)\s+\S+\s+\S+\s+(\S+)\s+\S+\s+(\S+)/);
      if (!m) continue;
      rows.push({ proto: m[1], local: m[2], remote: "", state: "LISTEN", pid: Number((m[3].match(/pid=(\d+)/) || [])[1] || 0) || null });
    }
  }
  return rows;
}

/** filter 可匹配本地地址或 pid（原先只写了 x.local，pid 分支是死代码）。 */
export function filterPorts(rows, filter) {
  const f = String(filter || "").trim();
  if (!f) return rows;
  return rows.filter((x) => x.local.includes(f) || String(x.pid ?? "").includes(f));
}

export async function portList(params = {}) {
  const filter = String(params.filter || "").trim();
  const wantAll = params.all === true;
  const platform = process.platform;
  const cmd = platform === "win32" ? "netstat" : "ss";
  const args = platform === "win32" ? ["-ano"] : ["-lntp"];
  const r = await run(cmd, args, { timeoutMs: 20000 });
  if (!r.ok) return { ok: false, reason: cmd + " 执行失败", detail: (r.stderr || r.error || "").slice(0, 800) };

  const rows = parseNetstat(r.stdout, platform, wantAll);
  const filtered = filterPorts(rows, filter);
  const seen = new Set();
  const unique = filtered.filter((x) => { const k = x.proto + "|" + x.local + "|" + x.pid; if (seen.has(k)) return false; seen.add(k); return true; });
  return { ok: true, platform, count: unique.length, ports: unique.slice(0, 300), truncated: unique.length > 300 };
}

export function portProbe(params = {}) {
  const host = String(params.host || "127.0.0.1");
  const port = Number(params.port);
  const timeoutMs = Math.min(Math.max(Number(params.timeoutMs) || 3000, 200), 15000);
  // 越界端口会让 net.Socket.connect 直接抛 ERR_SOCKET_BAD_PORT（Promise 里 reject，宿主看到 tool threw）
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return Promise.resolve({ ok: false, reason: "port 必须是 1-65535 的整数，收到：" + String(params.port) });
  }
  const started = Date.now();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let done = false;
    const finish = (open, detail) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch { /* already closed */ }
      resolve({ ok: true, host, port, open, ms: Date.now() - started, detail });
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true, "TCP 握手成功"));
    socket.once("timeout", () => finish(false, "超时 " + timeoutMs + "ms"));
    socket.once("error", (e) => finish(false, e.code || String(e.message)));
    socket.connect(port, host);
  });
}

export async function httpProbe(params = {}) {
  const url = String(params.url || "").trim();
  if (!/^https?:\/\//i.test(url)) return { ok: false, reason: "url 必须以 http:// 或 https:// 开头" };
  const method = String(params.method || "HEAD").toUpperCase();
  const timeoutMs = Math.min(Math.max(Number(params.timeoutMs) || 12000, 500), 60000);
  const started = Date.now();
  try {
    const res = await fetch(url, { method, redirect: params.followRedirects === true ? "follow" : "manual", signal: AbortSignal.timeout(timeoutMs) });
    const headers = {};
    for (const [k, v] of res.headers) headers[k] = v;
    // readBody 曾经把正文读出来又丢掉（bodyPreview 从未进入返回值）：这里补回，body=null 表示没读或 HEAD
    let body = null;
    let bodyBytes = 0;
    let bodyTruncated = false;
    if (method !== "HEAD" && params.readBody === true && res.body) {
      // 2026-12-16（1.17.3）：原来 await res.text() 会把整个响应读进内存再 slice(0, 4000) 字符 ——
      // 「最多 4KB 预览」只是截断显示，不是读取上限（200MB 响应先被读完）。
      // 改成流式只读前 4000 字节即 cancel；bodyBytes 现在是「已读字节数」（截断时 ≈ 一个 chunk）。
      const PREVIEW_BYTES = 4000;
      const reader = res.body.getReader();
      const chunks = [];
      let total = 0;
      let ended = false;
      while (total < PREVIEW_BYTES) {
        const step = await reader.read();
        if (step.done) { ended = true; break; }
        chunks.push(step.value);
        total += step.value.byteLength;
      }
      if (!ended) {
        const more = await reader.read();
        ended = more.done === true;
      }
      try { await reader.cancel(); } catch { /* already gone */ }
      const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      body = new TextDecoder("utf-8").decode(buf.subarray(0, PREVIEW_BYTES));
      bodyBytes = buf.byteLength;
      bodyTruncated = !ended;
    }
    // 不读正文时必须主动取消，否则连接与 body 流会挂到超时
    else if (method !== "HEAD" && res.body) { try { await res.body.cancel(); } catch { /* 已关闭 */ } }
    return { ok: true, url, method, status: res.status, statusText: res.statusText, ms: Date.now() - started, location: headers.location || null, headers, body, bodyBytes, bodyTruncated };
  } catch (e) {
    return { ok: false, url, method, ms: Date.now() - started, reason: e?.name === "TimeoutError" ? "超时" : (e?.cause?.code || e?.message || String(e)) };
  }
}