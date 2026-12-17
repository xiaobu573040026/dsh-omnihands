// 更多 ops 工具的真实执行路径（2026-12-16，1.17.0）
//
// 缺口（1.16.0 覆盖率）：ultra_table / ultra_json / ultra_result / ultra_batch /
// ultra_sh / ultra_graph 仍只被主集「注册」过。这里用 .tmp-tools-more-* 临时目录跑真路径。
import "./test-home.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tableAction } from "../lib/ops/tools/table.js";
import { structuredAction } from "../lib/ops/tools/structured.js";
import { resultAction } from "../lib/ops/tools/result.js";
import { batchAction } from "../lib/ops/tools/pathop.js";
import { shAction } from "../lib/ops/tools/sh.js";
import { graphAction } from "../lib/ops/tools/graph.js";
import { parseNetstat, httpProbe } from "../lib/ops/tools/net.js";
import { gitAction } from "../lib/ops/tools/git.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIR = fs.mkdtempSync(path.join(ROOT, ".tmp-tools-more-"));
const sub = (name) => { const d = path.join(DIR, name); fs.mkdirSync(d, { recursive: true }); return d; };
test.after(() => { fs.rmSync(DIR, { recursive: true, force: true }); });

test("ultra_table: text 解析出 columns 与 rows", () => {
  const r = tableAction({ cwd: sub("t1"), text: "a,b\n1,2\n3,4\n" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.columns.map((c) => c.name), ["a", "b"]);
  assert.equal(r.totalRows, 2);
  assert.equal(r.rows[0].a, "1");
});

test("ultra_json: validate 与 get pointer", async () => {
  const d = sub("t2");
  fs.writeFileSync(path.join(d, "x.json"), JSON.stringify({ a: { b: [1, 2, 3] } }));
  const v = await structuredAction({ action: "validate", file: "x.json", cwd: d });
  assert.equal(v.ok, true);
  assert.equal(v.valid, true);
  const g = await structuredAction({ action: "get", file: "x.json", pointer: "a.b[1]", cwd: d });
  assert.equal(g.ok, true);
  assert.equal(g.value, 2);
});

test("ultra_result: put → page → release", () => {
  const d = sub("t3");
  const put = resultAction({ action: "put", items: [{ x: 1 }, { x: 2 }, { x: 3 }], cwd: d });
  assert.equal(put.ok, true);
  assert.ok(put.id);
  const page = resultAction({ action: "page", id: put.id, limit: 2, cwd: d });
  assert.equal(page.ok, true);
  assert.equal(page.returned, 2);
  assert.equal(page.nextOffset, 3);
  const rel = resultAction({ action: "release", id: put.id, cwd: d });
  assert.equal(rel.ok, true);
  assert.equal(rel.released, true);
});

test("ultra_batch: plan → resume 真执行并落盘", () => {
  const d = sub("t4");
  fs.writeFileSync(path.join(d, "s.txt"), "s");
  const plan = batchAction({ cwd: d, action: "plan", operations: [{ op: "copy", path: "s.txt", to: "t.txt" }] });
  assert.equal(plan.ok, true);
  assert.equal(plan.ready, 1);
  assert.equal(fs.existsSync(path.join(d, "t.txt")), false, "plan 不应落盘");
  const run = batchAction({ cwd: d, action: "resume", id: plan.id });
  assert.equal(run.ok, true);
  assert.equal(run.status, "done");
  assert.equal(fs.readFileSync(path.join(d, "t.txt"), "utf8"), "s");
});

test("ultra_sh: run 执行命令并回传 exitCode/stdout", async () => {
  const r = await shAction({ action: "run", command: "echo hi", cwd: sub("t5") });
  assert.equal(r.ok, true);
  assert.equal(r.exitCode, 0);
  assert.match(String(r.stdout), /hi/);
});

test("ultra_graph: 解析 import 边", () => {
  const d = sub("t6");
  fs.writeFileSync(path.join(d, "m.js"), "import \"./n.js\";\nexport const m = 1;\n");
  fs.writeFileSync(path.join(d, "n.js"), "export const n = 2;\n");
  const r = graphAction({ path: d, cwd: d });
  assert.equal(r.ok, true);
  assert.equal(r.files, 2);
  assert.equal(r.edgeCount, 1);
});

test("ultra_net: parseNetstat 认全 Windows 状态（CLOSE_WAIT / FIN_WAIT_1）并保留 pid", () => {
  const sample = [
    "  TCP    127.0.0.1:5000   127.0.0.1:6000   CLOSE_WAIT   1234",
    "  TCP    127.0.0.1:5001   127.0.0.1:6001   FIN_WAIT_1   5678",
    "  TCP    0.0.0.0:135      0.0.0.0:0        LISTENING    999",
    "  UDP    0.0.0.0:5353     *:*                            4321",
  ].join("\n");
  const rows = parseNetstat(sample, "win32", true);
  assert.equal(rows.length, 4, "4 行都要解析出来");
  assert.deepEqual(rows.map((r) => r.state), ["CLOSE_WAIT", "FIN_WAIT_1", "LISTENING", ""]);
  assert.deepEqual(rows.map((r) => r.pid), [1234, 5678, 999, 4321]);
});

test("ultra_git: blame 单边行号生效（原来只给 startLine 会被静默忽略）", async () => {
  const all = await gitAction({ cwd: ROOT, action: "blame", file: "package.json" });
  assert.ok(all.lineCount >= 10, "整文件 blame 行数应 > 10");
  const tail = await gitAction({ cwd: ROOT, action: "blame", file: "package.json", startLine: all.lineCount - 1 });
  assert.equal(tail.lineCount, 2, "startLine 到文件末尾：2 行");
  const head = await gitAction({ cwd: ROOT, action: "blame", file: "package.json", endLine: 2 });
  assert.equal(head.lineCount, 2, "只给 endLine：前 2 行");
});

test("ultra_http: readBody 只读前 4000 字节（不再把整个响应读进内存）", async () => {
  const http = await import("node:http");
  const srv = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("中".repeat(50000)); // 150000 字节
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;
  try {
    const r = await httpProbe({ url: "http://127.0.0.1:" + port + "/", method: "GET", readBody: true, timeoutMs: 5000 });
    assert.equal(r.ok, true);
    assert.equal(r.bodyTruncated, true);
    // 旧实现：res.text() 全量读入 + text.slice(0, 4000) 字符 = 4000 个中文字 = 12000 字节
    assert.ok(Buffer.byteLength(r.body, "utf8") <= 4010, "预览按字节截断，不是按字符截断");
    assert.ok(r.bodyBytes >= 4000, "bodyBytes 是已读字节数");
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test("ultra_json: 没有 python 时 YAML 校验明确报「本机没有 python」（hasCommand 要 await）", async () => {
  const { resetCommandCache } = await import("../lib/ops/core/exec.js");
  const d = sub("t7");
  const yamlFile = path.join(d, "a.yaml");
  fs.writeFileSync(yamlFile, "k: 1\n");
  const oldPath = process.env.PATH;
  process.env.PATH = "";
  resetCommandCache();
  try {
    const r = await structuredAction({ action: "validate", file: yamlFile, cwd: d });
    assert.equal(r.ok, false);
    assert.match(String(r.reason), /本机没有 python/, "应命中 hasCommand 的早退分支并带安装提示");
  } finally {
    process.env.PATH = oldPath;
    resetCommandCache();
  }
});

test("renameWithRetry: 瞬态 EPERM 重试后成功，ENOENT 立即抛", async () => {
  const { renameWithRetry } = await import("../lib/ops/core/rename.js");
  let calls = 0;
  const flaky = () => { calls++; if (calls < 3) { const e = new Error("busy"); e.code = "EPERM"; throw e; } };
  const ok = renameWithRetry("a", "b", { rename: flaky, sleep: () => {} });
  assert.equal(ok, true);
  assert.equal(calls, 3, "EPERM 两次后第三次成功");
  let n = 0;
  const enoent = () => { n++; const e = new Error("missing"); e.code = "ENOENT"; throw e; };
  assert.throws(() => renameWithRetry("a", "b", { rename: enoent, sleep: () => {} }), /missing/);
  assert.equal(n, 1, "非瞬态错误不重试");
});

test("bridge /vscode/launch: 没有 code 命令时返回 code-cli-missing（spawn 不会同步抛）", async () => {
  const { makeRoutes } = await import("../lib/bridge.js");
  const { resetCommandCache } = await import("../lib/ops/core/exec.js");
  const routes = makeRoutes({ getWorkspace: () => ROOT });
  const route = routes.find((r) => r.path.endsWith("/vscode/launch"));
  assert.ok(route, "launch 路由应存在");
  let replied = null;
  const res = { writeHead: () => {}, end: (s) => { replied = JSON.parse(s); } };
  const req = { headers: { host: "127.0.0.1:1", "content-type": "application/json" }, method: "POST" };
  const oldPath = process.env.PATH;
  process.env.PATH = "";
  resetCommandCache();
  try {
    await route.handler(req, res);
    assert.equal(replied && replied.ok, false, "没有 code 时不应报成功");
    assert.equal(replied.code, "code-cli-missing");
  } finally {
    process.env.PATH = oldPath;
    resetCommandCache();
  }
});

test("bridge 写操作 CSRF 加固：非 application/json 的 POST 被 415 拒绝（1.17.52）", async () => {
  const { makeRoutes } = await import("../lib/bridge.js");
  const routes = makeRoutes({ getWorkspace: () => ROOT });
  for (const suffix of ["/mutate", "/vscode/launch", "/vscode/reconnect", "/vscode/refresh", "/history/clear", "/taint/reset", "/open-state-dir"]) {
    const route = routes.find((r) => r.path.endsWith(suffix));
    assert.ok(route, "缺路由 " + suffix);
    let status = null;
    let replied = null;
    const res = { writeHead: (s) => { status = s; }, end: (s) => { try { replied = JSON.parse(s); } catch {} } };
    const req = { headers: { host: "127.0.0.1:1", "content-type": "text/plain" }, method: "POST" };
    await route.handler(req, res);
    assert.equal(status, 415, suffix + " 非 JSON content-type 应 415，实际 " + status);
    assert.equal(replied && replied.code, "unsupported-media-type", suffix);
  }
});


// 1.17.54：enabled 的布尔语义 —— 字符串 "false"/"0" 与 0 也算关闭。
test("bridge /mutate：enabled 传 \"false\"/\"0\"/0 也算关闭（1.17.54）", async () => {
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
  const call = async (body) => {
    let status = null; let out = null;
    const res = { writeHead: (s) => { status = s; }, end: (s) => { try { out = JSON.parse(s); } catch { out = s; } } };
    const req = {
      headers: { host: "127.0.0.1:1", "content-type": "application/json" },
      method: "POST",
      async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(body)); },
    };
    await route.handler(req, res);
    return { status, out };
  };
  try {
    let r = await call({ ops: [{ op: "setTool", name: "ultra_stat", enabled: "false" }] });
    assert.equal(r.status, 200);
    assert.equal(state.readState().tools.ultra_stat, false, 'setTool enabled:"false" 必须关掉工具');
    r = await call({ ops: [{ op: "setTool", name: "ultra_stat", enabled: true }] });
    assert.equal(state.readState().tools.ultra_stat, undefined, "setTool enabled:true 必须恢复（删键）");
    r = await call({ ops: [{ op: "setGroup", group: "fs", enabled: "false" }] });
    assert.equal(state.readState().groups.fs, false, 'setGroup enabled:"false" 必须关掉组');
    r = await call({ ops: [{ op: "setGroup", group: "fs", enabled: true }] });
    assert.equal(state.readState().groups.fs, true, "setGroup enabled:true 必须开组");
    r = await call({ ops: [{ op: "setVscodeGroup", group: "collaborate", enabled: "0" }] });
    assert.equal(state.readState().vscode.groups.collaborate, false, 'setVscodeGroup enabled:"0" 必须关组');
    r = await call({ ops: [{ op: "setVscodeTool", name: "get_diagnostics", enabled: 0 }] });
    assert.equal(state.readState().vscode.disabledTools.get_diagnostics, false, "setVscodeTool enabled:0 必须关工具");
    r = await call({ ops: [{ op: "setTool", name: "ultra_stat", enabled: false }] });
    assert.equal(state.readState().tools.ultra_stat, false, "布尔 false 仍然关闭");
  } finally {
    state.patchState((d) => { d.tools = {}; d.groups = {}; d.vscode.groups = {}; d.vscode.disabledTools = {}; });
  }
});

test("bridge /mutate 带 application/json 不被 415 拦（CSRF 加固不误伤面板请求）", async () => {
  const { makeRoutes } = await import("../lib/bridge.js");
  const routes = makeRoutes({ getWorkspace: () => ROOT });
  const route = routes.find((r) => r.path.endsWith("/mutate"));
  let status = null;
  const res = { writeHead: (s) => { status = s; }, end: () => {} };
  const body = JSON.stringify({ ops: [] });
  const req = {
    headers: { host: "127.0.0.1:1", "content-type": "application/json" },
    method: "POST",
    async *[Symbol.asyncIterator]() { yield Buffer.from(body); },
  };
  await route.handler(req, res);
  assert.notEqual(status, 415, "application/json 不应被 415 拦（面板 apiPost 就是这种）");
});

test("ultra_proc: list / find / tree / port 只读路径 + kill 拒绝分支", async () => {
  const { procAction } = await import("../lib/ops/tools/proc.js");
  const list = await procAction({ action: "list", limit: 5 });
  assert.equal(list.ok, true);
  assert.ok(list.total >= 1, "至少本进程在");
  assert.ok(list.count <= 5, "limit 生效");
  assert.ok(list.processes.length >= 1 && typeof list.processes[0].pid === "number");
  const find = await procAction({ action: "find", name: "node", limit: 10 });
  assert.equal(find.ok, true);
  assert.ok(find.processes.every((p) => /node/i.test(p.name)), "find 的 name 过滤生效");
  const tree = await procAction({ action: "tree", pid: process.pid });
  assert.equal(tree.ok, true);
  assert.equal(tree.root.pid, process.pid);
  const port = await procAction({ action: "port", port: 1 });
  assert.equal(port.ok, true);
  assert.ok(Array.isArray(port.connections));
  const noConfirm = await procAction({ action: "kill", pid: 12345 });
  assert.equal(noConfirm.ok, false);
  assert.match(String(noConfirm.reason), /confirm/);
  const lowPid = await procAction({ action: "kill", pid: 4, confirm: true });
  assert.equal(lowPid.ok, false, "pid<=4 必须拒绝");
  const bad = await procAction({ action: "nope" });
  assert.equal(bad.ok, false);
});

test("ultra_db: exec 建表 → tables / schema / query 读回；query 拒写", async () => {
  const { dbAction } = await import("../lib/ops/tools/data.js");
  const d = sub("t8");
  const db = path.join(d, "x.db");
  const noConfirm = await dbAction({ action: "exec", db, sql: "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT)" });
  assert.equal(noConfirm.ok, false, "exec 无 confirm 应拒绝");
  const exec = await dbAction({ action: "exec", db, confirm: true, sql: "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO t(name) VALUES ('a'),('b');" });
  assert.equal(exec.ok, true);
  const tables = await dbAction({ action: "tables", db });
  assert.equal(tables.ok, true);
  assert.deepEqual(tables.tables.map((x) => x.name), ["t"]);
  const schema = await dbAction({ action: "schema", db, table: "t" });
  assert.equal(schema.ok, true);
  assert.equal(schema.columns.length, 2);
  const q = await dbAction({ action: "query", db, sql: "SELECT name FROM t ORDER BY id" });
  assert.equal(q.ok, true);
  assert.equal(q.rowCount, 2);
  assert.deepEqual(q.rows.map((x) => x.name), ["a", "b"]);
  const denyWrite = await dbAction({ action: "query", db, sql: "INSERT INTO t(name) VALUES('c')" });
  assert.equal(denyWrite.ok, false);
  assert.match(String(denyWrite.reason), /只读/);
});

test("ultra_hash: text 与 file 的 sha256 一致 + 非法 algo 被拒", async () => {
  const { hashAction } = await import("../lib/ops/tools/data.js");
  const t = await hashAction({ algo: "sha256", text: "hi" });
  assert.equal(t.ok, true);
  assert.match(t.digest, /^[0-9a-f]{64}$/);
  const d = sub("t9");
  const fh = path.join(d, "h.txt");
  fs.writeFileSync(fh, "hi");
  const fr = await hashAction({ algo: "sha256", file: fh });
  assert.equal(fr.ok, true);
  assert.equal(fr.digest, t.digest);
  assert.equal(fr.bytes, 2);
  const bad = await hashAction({ algo: "md9", text: "x" });
  assert.equal(bad.ok, false);
});

// 自签 EC 证书（CN=localhost，SAN localhost/127.0.0.1，有效期 ~10 年）—— 仅用于本地 TLS 测试。
const TLS_CERT_PEM = [
  "-----BEGIN CERTIFICATE-----",
  "MIIBSDCB7qADAgECAhRYFiL850ghaMgegQlFrRjJyMfJ3zAKBggqhkjOPQQDAjAU",
  "MRIwEAYDVQQDDAlsb2NhbGhvc3QwHhcNMjYxMjE0MTY1MjMxWhcNMzYxMjEyMTY1",
  "MjMxWjAUMRIwEAYDVQQDDAlsb2NhbGhvc3QwWTATBgcqhkjOPQIBBggqhkjOPQMB",
  "BwNCAAQzzCVQyUaO91yJNT43bxi61cyzA9ji2l79G1OSKcn1R9gB5zZVfvz0UC0H",
  "XNV7qO+fFvI07UbRJxlNmzkmwc2Box4wHDAaBgNVHREEEzARgglsb2NhbGhvc3SH",
  "BH8AAAEwCgYIKoZIzj0EAwIDSQAwRgIhAJw1fjkdKF717XcCjfdGPEZQMpiiI52S",
  "EXNJSzA04NfMAiEAyfGS7mKDiN089DD8XvM85kOFP9qw1/Q+mbDhY0/MA9c=",
  "-----END CERTIFICATE-----",
].join("\n");
const TLS_KEY_PEM = [
  "-----BEGIN PRIVATE KEY-----",
  "MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg6AllgmcXA2tqt4ZU",
  "9KbsF6pC1DFVRoQQaXs9+9n5zVChRANCAAQzzCVQyUaO91yJNT43bxi61cyzA9ji",
  "2l79G1OSKcn1R9gB5zZVfvz0UC0HXNV7qO+fFvI07UbRJxlNmzkmwc2B",
  "-----END PRIVATE KEY-----",
].join("\n");

test("ultra_tls: cert 对本地自签 TLS 服务器返回 证书/链/到期", async () => {
  const { tlsAction } = await import("../lib/ops/tools/tls.js");
  const tls = await import("node:tls");
  const srv = tls.createServer({ key: TLS_KEY_PEM, cert: TLS_CERT_PEM }, () => {});
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;
  try {
    const r = await tlsAction({ action: "cert", host: "127.0.0.1", port, timeoutMs: 5000 });
    assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
    assert.match(String(r.protocol), /^TLS/);
    assert.equal(r.authorized, false, "自签证书不该通过校验，但 rejectUnauthorized:false 仍能读证书");
    assert.equal(r.cert.subject, "localhost");
    assert.ok(r.cert.daysLeft > 3000, "到期日 ~10 年后");
    assert.ok(r.chainLength >= 1);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test("ultra_tls: cert 对未监听端口返回 TLS 连接失败", async () => {
  const { tlsAction } = await import("../lib/ops/tools/tls.js");
  const r = await tlsAction({ action: "cert", host: "127.0.0.1", port: 1, timeoutMs: 2000 });
  assert.equal(r.ok, false);
  assert.match(String(r.reason), /TLS 连接失败|连接超时/);
});

test("ultra_search: ast-grep 结构化搜索命中 + 无命中", async () => {
  const { structuredSearch } = await import("../lib/ops/tools/sense.js");
  const d = sub("t10");
  fs.writeFileSync(path.join(d, "a.js"), "function f(a) { if (a && a) return 1; return 0; }\nconsole.log('x');\n");
  const r = await structuredSearch({ pattern: "$A && $A", language: "js", path: d, cwd: d });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 250));
  assert.equal(r.structured, true);
  assert.equal(r.backend, "ast-grep");
  assert.ok(r.matchCount >= 1, "a && a 应命中");
  const none = await structuredSearch({ pattern: "zzz_nothing_$ZZZ", path: d, cwd: d });
  assert.equal(none.ok, true);
  assert.equal(none.matchCount, 0);
  const missing = await structuredSearch({});
  assert.equal(missing.ok, false);
});

test("ultra_rewrite: dryRun 不动文件，confirm 才落盘", async () => {
  const { structuredRewrite } = await import("../lib/ops/tools/sense.js");
  const d = sub("t11");
  const f = path.join(d, "b.js");
  fs.writeFileSync(f, "console.log('hi');\n");
  const dry = await structuredRewrite({ pattern: "console.log($$$A)", replacement: "logger.info($$$A)", language: "js", path: d, cwd: d });
  assert.equal(dry.ok, true, JSON.stringify(dry).slice(0, 250));
  assert.equal(dry.dryRun, true);
  assert.equal(dry.applied, false);
  assert.equal(fs.readFileSync(f, "utf8"), "console.log('hi');\n", "dryRun 不应改文件");
  const done = await structuredRewrite({ pattern: "console.log($$$A)", replacement: "logger.info($$$A)", language: "js", path: d, cwd: d, confirm: true });
  assert.equal(done.ok, true);
  assert.equal(done.applied, true);
  assert.match(fs.readFileSync(f, "utf8"), /logger\.info\('hi'\)/);
  const noRepl = await structuredRewrite({ pattern: "console.log($$$A)", language: "js", path: d, cwd: d });
  assert.equal(noRepl.ok, false);
});

test("ultra_json: set 需要 confirm，confirm 后写入；convert 出 yaml/csv", async () => {
  const d = sub("t12");
  const file = path.join(d, "x.json");
  fs.writeFileSync(file, JSON.stringify({ a: { b: 1 }, name: "hi" }));
  const noConfirm = await structuredAction({ action: "set", file, pointer: "a.b", value: "2", cwd: d });
  assert.equal(noConfirm.ok, false, "set 无 confirm 应被拒");
  const set = await structuredAction({ action: "set", file, pointer: "a.b", value: "2", confirm: true, cwd: d });
  assert.equal(set.ok, true, JSON.stringify(set).slice(0, 200));
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).a.b, 2);
  const toYaml = await structuredAction({ action: "convert", file, to: "yaml", cwd: d });
  assert.equal(toYaml.ok, true, JSON.stringify(toYaml).slice(0, 200));
  assert.match(String(toYaml.rendered), /name: hi/);
  const toCsvOut = await structuredAction({ action: "convert", file, to: "csv", out: "out.csv", cwd: d });
  assert.equal(toCsvOut.ok, true);
  assert.ok(fs.existsSync(path.join(d, "out.csv")));
  const badTo = await structuredAction({ action: "convert", file, to: "xml", cwd: d });
  assert.equal(badTo.ok, false);
});

test("ultra_json: yaml 文件的 set 走 PyYAML 并回写", async () => {
  const d = sub("t13");
  const f = path.join(d, "y.yml");
  fs.writeFileSync(f, "a: 1\nb: hello\n");
  const s = await structuredAction({ action: "set", file: f, pointer: "a", value: "2", confirm: true, cwd: d });
  assert.equal(s.ok, true, JSON.stringify(s).slice(0, 200));
  const back = await structuredAction({ action: "get", file: f, pointer: "a", cwd: d });
  assert.equal(back.ok, true);
  assert.equal(back.value, 2);
});

test("ultra_files / ultra_stat / ultra_diff：编码探测、hash、diff 主集覆盖", async () => {
  const { filesAction, statAction, diffAction, decodeBytes, sha256FileSync } = await import("../lib/ops/tools/files.js");
  const d = sub("t14");
  const fa = path.join(d, "a.txt");
  fs.writeFileSync(fa, "hello\nworld\n");
  const fr = filesAction({ files: [{ path: "a.txt" }], cwd: d });
  assert.equal(fr.ok, true);
  assert.equal(fr.read, 1);
  assert.equal(fr.files[0].totalLines, 2);
  assert.match(String(fr.files[0].lines[0]), /hello/);
  const hex = filesAction({ files: [{ path: "a.txt", view: "hex" }], cwd: d });
  assert.equal(hex.ok, true);
  assert.equal(hex.files[0].view, "hex");
  assert.ok(hex.files[0].lines.length > 0);
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("hi", "utf16le")]);
  const dec = decodeBytes(utf16);
  assert.equal(dec.encoding, "utf16le");
  assert.equal(dec.text, "hi");
  const sr = statAction({ paths: ["a.txt"], cwd: d, hash: true });
  assert.equal(sr.ok, true);
  assert.equal(sr.entries[0].bytes, 12);
  assert.match(sr.entries[0].sha256, /^[0-9a-f]{64}$/);
  assert.equal(sr.entries[0].sha256, sha256FileSync(fa));
  const dr = diffAction({ textA: "a\nb\nc\n", textB: "a\nB\nc\n", cwd: d });
  assert.equal(dr.ok, true);
  assert.equal(dr.identical, false);
  assert.equal(dr.stat.added, 1);
  assert.equal(dr.stat.removed, 1);
  assert.equal(diffAction({ textA: "a\n", textB: "a\n", cwd: d }).identical, true);
  assert.equal(filesAction({ files: [], cwd: d }).ok, false);
  assert.equal(statAction({ paths: [], cwd: d }).ok, false);
  assert.equal(diffAction({ cwd: d }).ok, false);
});

test("ultra_watch: 窗口内事件 / stopOnFirst / 缺路径与非法 filter 拒绝", async () => {
  const { watchAction } = await import("../lib/ops/tools/watch.js");
  const d = sub("t15");
  const missing = await watchAction({ path: path.join(d, "nope.txt"), durationMs: 500, cwd: d });
  assert.equal(missing.ok, false);
  const badRe = await watchAction({ path: d, filter: "[", durationMs: 500, cwd: d });
  assert.equal(badRe.ok, false);
  const p = watchAction({ path: d, durationMs: 1200, recursive: true, cwd: d });
  await new Promise((r) => setTimeout(r, 200));
  fs.writeFileSync(path.join(d, "w.txt"), "x");
  const r = await p;
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.ok(r.count >= 1, "应至少记录一个事件");
  const t0 = Date.now();
  const p2 = watchAction({ path: d, durationMs: 3000, stopOnFirst: true, cwd: d });
  await new Promise((r) => setTimeout(r, 200));
  fs.writeFileSync(path.join(d, "w2.txt"), "y");
  const r2 = await p2;
  assert.ok(r2.count >= 1);
  // 1.18.12：阈值 2500 → 2900 —— 并发测试/高负载下事件循环延迟可能让 2.5s 判定偶发失败（同 ultra_proc 超时那次）。
  assert.ok(Date.now() - t0 < 2900, "stopOnFirst 应提前返回（<3s 窗口）");
});

test("ultra_lock: acquire → renewed → busy → expired → 接管 → release", async () => {
  const { acquire, release, status, list } = await import("../lib/ops/core/lock.js");
  const d = sub("t16");
  fs.writeFileSync(path.join(d, "a.txt"), "x");
  const a1 = acquire({ cwd: d, path: "a.txt", owner: "me" });
  assert.equal(a1.ok, true);
  assert.equal(a1.state, "acquired");
  const a2 = acquire({ cwd: d, path: "a.txt", owner: "me" });
  assert.equal(a2.state, "renewed");
  const a3 = acquire({ cwd: d, path: "a.txt", owner: "other" });
  assert.equal(a3.ok, false);
  assert.equal(a3.state, "busy");
  assert.equal(status({ cwd: d, path: "a.txt" }).state, "locked");
  const ls = list({ cwd: d, path: "a.txt" });
  assert.equal(ls.ok, true);
  assert.ok(ls.count >= 1);
  const badRel = release({ cwd: d, path: "a.txt", owner: "other" });
  assert.equal(badRel.ok, false);
  assert.equal(badRel.state, "not-owner");
  const rec = JSON.parse(fs.readFileSync(ls.locks[0].file, "utf8"));
  rec.at = 0;
  fs.writeFileSync(ls.locks[0].file, JSON.stringify(rec));
  assert.equal(status({ cwd: d, path: "a.txt" }).state, "expired");
  const take = acquire({ cwd: d, path: "a.txt", owner: "other" });
  assert.equal(take.ok, true);
  assert.equal(take.state, "took-over-expired");
  const rel = release({ cwd: d, path: "a.txt", owner: "other" });
  assert.equal(rel.ok, true);
  assert.equal(status({ cwd: d, path: "a.txt" }).state, "free");
});

test("ultra_sh: script + background → list → wait → logs → kill 全流程", async () => {
  const { shAction } = await import("../lib/ops/tools/sh.js");
  const d = sub("t17");
  const sc = await shAction({ action: "run", script: "echo from-script", cwd: d, timeoutMs: 15000 });
  assert.equal(sc.ok, true, JSON.stringify(sc).slice(0, 200));
  assert.match(String(sc.stdout), /from-script/);
  const bg = await shAction({ action: "run", command: "echo bg-hi", background: true, cwd: d });
  assert.equal(bg.ok, true, JSON.stringify(bg).slice(0, 200));
  assert.ok(bg.id);
  const list = await shAction({ action: "list", cwd: d });
  assert.equal(list.ok, true);
  assert.ok(list.count >= 1);
  const w = await shAction({ action: "wait", jobId: bg.id, timeoutMs: 15000, cwd: d });
  assert.equal(w.ok, true);
  assert.equal(w.running, false);
  const logs = await shAction({ action: "logs", jobId: bg.id, cwd: d });
  assert.equal(logs.ok, true);
  assert.match(String(logs.chunk), /bg-hi/);
  const k = await shAction({ action: "kill", jobId: bg.id, cwd: d });
  assert.equal(k.ok, true);
  assert.equal((await shAction({ action: "logs", cwd: d })).ok, false);
  assert.equal((await shAction({ action: "logs", jobId: "nope", cwd: d })).ok, false);
  assert.equal((await shAction({ action: "nope", cwd: d })).ok, false);
  assert.equal((await shAction({ action: "run", cwd: d })).ok, false);
});

test("ultra_sh prune: 清理过期作业元数据但不碰运行中的作业", async () => {
  const { shAction } = await import("../lib/ops/tools/sh.js");
  const d = sub("t25");
  const dir = path.join(d, ".ops-ultra", "runs");
  const mk = (id, pid, startedAt) => {
    fs.mkdirSync(dir, { recursive: true });
    const meta = { id, pid, startedAt, logFile: path.join(dir, id + ".log") };
    fs.writeFileSync(path.join(dir, id + ".json"), JSON.stringify(meta));
    fs.writeFileSync(path.join(dir, id + ".log"), "x".repeat(100));
    fs.writeFileSync(path.join(dir, id + ".err.log"), "");
  };
  // 用 ESM 兼容写法代替 require
  const oldId = "run-old-" + Date.now(), liveId = "run-live-" + Date.now();
  mk(oldId, 99999999, new Date(Date.now() - 2 * 86400000).toISOString());
  // 运行中作业用本进程 pid
  mk(liveId, process.pid, new Date(Date.now() - 2 * 86400000).toISOString());
  assert.equal((await shAction({ action: "list", cwd: d })).count, 2);
  const pr = await shAction({ action: "prune", cwd: d, maxAgeMs: 3600000 });
  assert.equal(pr.ok, true, JSON.stringify(pr).slice(0, 200));
  assert.equal(pr.pruned, 1, "只清 1 个已结束的旧作业");
  assert.equal(pr.skippedRunning, 1, "运行中的作业应被跳过");
  assert.ok(pr.freedBytes >= 100);
  assert.equal(fs.existsSync(path.join(dir, oldId + ".json")), false);
  assert.equal(fs.existsSync(path.join(dir, liveId + ".json")), true);
  // 0 年龄上限：连刚结束的作业也清
  const pr2 = await shAction({ action: "prune", cwd: d, maxAgeMs: 0 });
  assert.equal(pr2.ok, true);
});


test("state: collaborate 组默认关闭 → 默认启用 79，用户可显式开启", async () => {
  const { DEFAULT_STATE } = await import("../lib/state.js");
  const cat = await import("../lib/catalog.js");
  const { TOOLS } = await import("../lib/ops/index.js");
  assert.equal(DEFAULT_STATE.vscode.groups.collaborate, false, "调试组默认关闭（17 个 danger 工具）");
  // 默认启用数 = 本地 37 + 编辑器非 collaborate 42 = 79，与 README 一致
  let v = 0;
  for (const [n, m] of Object.entries(cat.VSCODE_TOOL_META)) if (m.group !== "collaborate") v++;
  assert.equal(TOOLS.length + v, 79);
});

test("ultra_batch plan: preflight 全分支（未知 op / 缺参 / 保护路径 / 符号链接 / 目录 / 同目标冲突）", async () => {
  const { batchAction } = await import("../lib/ops/tools/pathop.js");
  const d = sub("t26");
  fs.writeFileSync(path.join(d, "s.txt"), "s");
  fs.writeFileSync(path.join(d, "t.txt"), "t");
  fs.mkdirSync(path.join(d, "dv"), { recursive: true });
  try { fs.symlinkSync(path.join(d, "s.txt"), path.join(d, "link.txt")); } catch { /* 无权限则跳过 */ }
  const ops = [
    { op: "nope", path: "s.txt", to: "x" },          // 未知 op
    { op: "copy" },                                    // 缺 path + 缺 to
    { op: "copy", path: "s.txt" },                    // 缺 to
    { op: "copy", path: "nope.txt", to: "x" },       // 源不存在
    { op: "copy", path: "dv", to: "x" },             // 目录 copy 需 recursive
    { op: "remove", path: "dv" },                     // 删除目录需 recursive
    { op: "copy", path: "s.txt", to: "t.txt" },      // 目标已存在
    { op: "copy", path: "s.txt", to: "same.txt" },   // 同目标冲突（与下一项）
    { op: "copy", path: "s.txt", to: "same.txt" },   // 同目标冲突
    { op: "copy", path: "s.txt", to: "ok.txt" },     // 干净项
  ];
  const plan = batchAction({ cwd: d, action: "plan", operations: ops });
  assert.equal(plan.ok, false, "有错误操作时 plan 应 ok:false");
  assert.ok(plan.preflight.length === ops.length);
  const errs = plan.preflight.map((r) => r.errors.join(" "));
  assert.match(errs[0], /未知 op/);
  assert.match(errs[1], /缺少 path/);
  assert.match(errs[1], /缺少 to/);
  assert.match(errs[2], /缺少 to/);
  assert.match(errs[3], /源不存在/);
  assert.match(errs[4], /recursive/);
  assert.match(errs[5], /recursive/);
  assert.match(errs[6], /目标已存在/);
  assert.equal(errs[7], "", "先到的一项无 error");
  assert.match(errs[8], /同一目标/);
  assert.equal(plan.preflight[9].ok, true, "干净项应通过");
  assert.ok(plan.preflight[7].warnings.some((w) => /先到先得/.test(w)), "先到的一项应有 warning");
  // 保护路径：protect 前缀命中
  const prot = batchAction({ cwd: d, action: "plan", operations: [{ op: "copy", path: "s.txt", to: "p.txt" }], protect: ["p.txt"] });
  assert.match(prot.preflight[0].errors.join(" "), /保护路径/);
  // 缺 operations / 路径越界 root / 未知 action
  assert.equal(batchAction({ cwd: d, action: "plan" }).ok, false);
  assert.equal(batchAction({ cwd: d, action: "plan", operations: [], root: "rel" }).ok, false);
  assert.equal(batchAction({ cwd: d, action: "nope", operations: [] }).ok, false);
});

test("ultra_codec: 五种格式往返 + 非法输入拒绝 + uuid + 未知 action/format", async () => {
  const { codec } = await import("../lib/ops/tools/codec.js");
  const txt = "你好 🌍 a+b/c?";
  for (const fmt of ["base64", "base64url", "hex", "url"]) {
    const e = codec({ action: "encode", format: fmt, input: txt });
    assert.equal(e.ok, true, fmt);
    const d = codec({ action: "decode", format: fmt, input: e.result });
    assert.equal(d.ok, true, fmt);
    assert.equal(d.result, txt, fmt);
  }
  // 非法输入：base64 非 4 倍数/非法字符、hex 奇数/非 hex、url 不完整百分号
  assert.equal(codec({ action: "decode", format: "base64", input: "abcde" }).ok, false);
  assert.equal(codec({ action: "decode", format: "base64", input: "@@@@" }).ok, false);
  assert.equal(codec({ action: "decode", format: "hex", input: "686" }).ok, false);
  assert.equal(codec({ action: "decode", format: "hex", input: "zz" }).ok, false);
  assert.equal(codec({ action: "decode", format: "url", input: "%E4%B8" }).ok, false);
  // 空 base64 解码返回空串；空 encode 报错
  assert.equal(codec({ action: "decode", format: "base64", input: "" }).result, "");
  assert.equal(codec({ action: "encode", format: "base64", input: "" }).ok, false);
  // uuid 只生成
  const u = codec({ action: "encode", format: "uuid" });
  assert.match(u.result, /-4[0-9a-f]{3}-[89ab]/);
  assert.equal(codec({ action: "encode", format: "uuid", input: "x" }).ok, false);
  assert.equal(codec({ action: "decode", format: "uuid", input: u.result }).ok, false);
  assert.equal(codec({ action: "encode", format: "nope", input: "x" }).ok, false);
  assert.equal(codec({ action: "nope", format: "base64", input: "x" }).ok, false);
});


test("ultra_table: RFC4180 引号/CRLF/裸CR/重复表头/列选择/无表头/分页", async () => {
  const { tableAction, parseDelimited } = await import("../lib/ops/tools/table.js");
  // parseDelimited：引号内逗号、双引号转义、CRLF/裸CR、末尾空行
  assert.deepEqual(parseDelimited('a,"b,c"\r\nd,e\r\n', ','), [["a", "b,c"], ["d", "e"]]);
  assert.deepEqual(parseDelimited('x,"he said ""hi"""\r', ','), [["x", 'he said "hi"']]);
  assert.deepEqual(parseDelimited('1\n2\n', ','), [["1"], ["2"]]);
  // 缺参 / 读取失败
  assert.equal(tableAction({ cwd: sub("t28") }).ok, false);
  assert.equal(tableAction({ cwd: sub("t28"), path: "nope.csv" }).ok, false);
  // 分隔符自动检测（分号）+ 重复/空表头自动命名
  const r = tableAction({ cwd: sub("t28"), text: "a;a;;a\n1;2;3;4\n" });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.equal(r.delimiterChar, ";");
  assert.deepEqual(r.columns.map((c) => c.name), ["a", "a_2", "col3", "a_3"]);
  // 列选择（按名 + 按序号）与都不匹配拒绝
  const sel = tableAction({ cwd: sub("t28"), text: "a,b\n1,2\n", columns: ["b", 0] });
  assert.equal(sel.ok, true);
  assert.deepEqual(sel.rows[0], { b: "2", a: "1" });
  assert.equal(tableAction({ cwd: sub("t28"), text: "a,b\n1,2\n", columns: ["zz"] }).ok, false);
  // 首行全数字 → 无表头
  const noHdr = tableAction({ cwd: sub("t28"), text: "1,2\n3,4\n" });
  assert.equal(noHdr.hasHeader, false);
  assert.equal(noHdr.totalRows, 2);
  // header:false 强制无表头 + 分页
  const paged = tableAction({ cwd: sub("t28"), text: "h,v\n1,a\n2,b\n3,c\n", header: true, limit: 2, offset: 2 });
  assert.equal(paged.returned, 2);
  assert.equal(paged.offset, 2);
  assert.equal(paged.nextOffset, null);
  // 空文本 → 无行
  assert.equal(tableAction({ cwd: sub("t28"), text: "\n\n" }).ok, false);
});


test("ultra_audit/withAudit: query/record/confirm 拒绝/未知 action + 自动审计含异常", async () => {
  const { auditAction, withAudit, lockAction } = await import("../lib/ops/tools/govern.js");
  const d = sub("t29");
  // lockAction 未知 action
  assert.equal(lockAction({ cwd: d, action: "nope" }).ok, false);
  // audit: record 无 confirm 拒绝
  assert.equal(auditAction({ cwd: d, action: "record", tool: "x" }).ok, false);
  // audit: 未知 action
  assert.equal(auditAction({ cwd: d, action: "nope" }).ok, false);
  // 1.17.49：ultra_audit 移出只读列表后，ops-readonly-smoke 不再遍历它的 execute；
  // 这里补一次真实 TOOLS 注册的 execute 调用，保持该包装函数仍被覆盖。
  {
    const { TOOLS: OPS_TOOLS } = await import("../lib/ops/index.js");
    const auditTool = OPS_TOOLS.find((t) => t.name === "ultra_audit");
    assert.equal(typeof auditTool.execute, "function");
    assert.equal(auditTool.execute({ cwd: d, action: "query" }).ok, true);
  }
  // query 空库（可能已有其它测试的审计，不断言 count）
  const q = auditAction({ cwd: d, action: "query" });
  assert.equal(q.ok, true);
  assert.ok(Array.isArray(q.entries));
  // record 带 confirm
  const rec = auditAction({ cwd: d, action: "record", tool: "unit-test", path: "a.txt", confirm: true });
  assert.equal(rec.ok, true);
  const q2 = auditAction({ cwd: d, action: "query", tool: "unit-test" });
  assert.ok(q2.count >= 1);
  // withAudit：写工具自动记账；非写工具不记账；fn 抛错被兜住
  const wrapped = withAudit("ultra_db", async (p) => ({ ok: true, v: p.x }));
  const wr = await wrapped({ x: 1, db: "a.db", cwd: d });
  assert.equal(wr.ok, true);
  const q3 = auditAction({ cwd: d, action: "query", tool: "ultra_db" });
  assert.ok(q3.count >= 1);
  const boom = withAudit("ultra_regex", async () => { throw new Error("boom"); });
  const br = await boom({ path: "a.txt", cwd: d });
  assert.equal(br.ok, false);
  assert.match(String(br.reason), /boom/);
  const plain = withAudit("ultra_stat", async () => ({ ok: true }));
  assert.equal((await plain({ cwd: d })).ok, true);
});

test("ultra_encoding: 编码/EOL/BOM 判定 + 预览与 confirm + utf16le + 工作区外拒绝", async () => {
  const { encodingAction } = await import("../lib/ops/tools/encoding.js");
  const d = sub("t27");
  fs.writeFileSync(path.join(d, "crlf.txt"), Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("a\r\nb\r\n", "utf8")]));
  fs.writeFileSync(path.join(d, "lf.txt"), "a\nb\n");
  fs.writeFileSync(path.join(d, "bin.dat"), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(32, 0)]));
  const ins = encodingAction({ action: "inspect", path: d, cwd: d });
  assert.equal(ins.ok, true, JSON.stringify(ins).slice(0, 200));
  const by = (n) => ins.files.find((x) => path.basename(x.file) === n);
  assert.equal(by("crlf.txt").eol, "crlf");
  assert.equal(by("crlf.txt").bom, "utf8");
  assert.equal(by("lf.txt").eol, "lf");
  assert.equal(by("bin.dat").binary, true);
  // 预览不动盘，confirm 才改写并留备份
  const xf = path.join(d, "x.txt");
  fs.writeFileSync(xf, "a\r\nb\r\n");
  const before = fs.readFileSync(xf);
  const pv = encodingAction({ action: "convert", path: xf, to: "lf", cwd: d });
  assert.equal(pv.applied, false);
  assert.equal(pv.changed, true);
  assert.ok(fs.readFileSync(xf).equals(before));
  const done = encodingAction({ action: "convert", path: xf, to: "lf", confirm: true, cwd: d });
  assert.equal(done.applied, true);
  assert.ok(typeof done.backup === "string" && fs.existsSync(done.backup));
  assert.equal(fs.readFileSync(xf, "utf8"), "a\nb\n");
  // utf16le 往返：转出带 BOM，转回去掉 BOM
  const u16 = encodingAction({ action: "convert", path: xf, encoding: "utf16le", confirm: true, cwd: d });
  assert.equal(u16.applied, true);
  assert.equal(fs.readFileSync(xf)[0], 0xff, "utf16le 带 BOM");
  const back = encodingAction({ action: "convert", path: xf, encoding: "utf8", confirm: true, cwd: d });
  assert.equal(back.applied, true);
  assert.notEqual(fs.readFileSync(xf)[0], 0xff, "转回 utf8 去 BOM");
  // 工作区外的路径默认拒绝：用系统临时目录（currentBase 之外的绝对路径）
  const { tmpdir } = await import("node:os");
  const outside = path.join(tmpdir(), "omnihands-enc-outside-" + process.pid + ".txt");
  fs.writeFileSync(outside, "a\r\n");
  const deny = encodingAction({ action: "convert", path: outside, to: "lf", confirm: true, cwd: d });
  assert.equal(deny.ok, false, "currentBase 外的路径必须默认拒绝");
  assert.equal(fs.readFileSync(outside, "utf8"), "a\r\n", "拒绝后原文件不得改动");
  fs.rmSync(outside, { force: true });
});

test("ultra_sh: 超时被终止（timedOut）", async () => {
  const { shAction } = await import("../lib/ops/tools/sh.js");
  const d = sub("t18");
  // 1.18.12：跨平台长命令 —— ping -n 只在 Windows 有效（Linux 是 -c）；非 Windows 用 sleep。
  const longCmd = process.platform === "win32" ? "ping -n 6 127.0.0.1" : "sleep 6";
  const r = await shAction({ action: "run", command: longCmd, timeoutMs: 1000, cwd: d });
  assert.equal(r.ok, false);
  assert.equal(r.timedOut, true, JSON.stringify(r).slice(0, 200));
  assert.match(String(r.reason), /超时/);
});

test("scan: glob 匹配 / collectFiles / collectDirs / 异步版 / readTextStrict / atomicWrite", async () => {
  const scan = await import("../lib/ops/core/scan.js");
  const { globToRegExp, compileGlobs, collectFiles, collectDirs, collectFilesAsync, collectDirsAsync, readTextStrict, atomicWrite } = scan;
  assert.equal(globToRegExp("*.js").test("a.js"), true);
  assert.equal(globToRegExp("*.js").test("a/b.js"), false);
  assert.equal(globToRegExp("**/*.js").test("a/b.js"), true);
  assert.equal(globToRegExp("**/*.js").test("a.js"), true);
  assert.equal(globToRegExp("a?c").test("abc"), true);
  assert.equal(globToRegExp("a{b,c}d").test("acd"), true);
  assert.equal(globToRegExp("[ab].txt").test("b.txt"), true);
  const gl = compileGlobs(["*.js", "!skip.js"]);
  assert.equal(gl.match("x.js"), true);
  assert.equal(gl.match("skip.js"), false);
  assert.equal(gl.match("x.txt"), false);
  assert.equal(compileGlobs([]).empty, true);
  assert.equal(compileGlobs([]).match("anything"), true);
  const d = sub("t19");
  fs.mkdirSync(path.join(d, "sub"), { recursive: true });
  fs.mkdirSync(path.join(d, ".hidden"), { recursive: true });
  fs.mkdirSync(path.join(d, "node_modules"), { recursive: true });
  fs.writeFileSync(path.join(d, "a.js"), "a");
  fs.writeFileSync(path.join(d, "b.txt"), "bb");
  fs.writeFileSync(path.join(d, "sub", "c.js"), "ccc");
  fs.writeFileSync(path.join(d, ".hidden", "h.js"), "h");
  fs.writeFileSync(path.join(d, "node_modules", "n.js"), "n");
  fs.writeFileSync(path.join(d, ".secret.js"), "s");
  const r = collectFiles({ root: d });
  assert.deepEqual(r.files.map((x) => x.rel).sort(), ["a.js", "b.txt", "sub/c.js"]);
  assert.ok(r.skipped.dirs >= 1);
  const jsOnly = collectFiles({ root: d, globs: ["*.js"] });
  assert.deepEqual(jsOnly.files.map((x) => x.rel).sort(), ["a.js", "sub/c.js"]);
  const all = collectFiles({ root: d, includeHidden: true, includeIgnored: true });
  assert.ok(all.files.some((x) => x.rel === ".hidden/h.js"));
  assert.ok(all.files.some((x) => x.rel === "node_modules/n.js"));
  const capped = collectFiles({ root: d, maxFiles: 1 });
  assert.equal(capped.files.length, 1);
  assert.equal(capped.truncatedBy, "max-files");
  const shallow = collectFiles({ root: d, maxDepth: 0 });
  assert.equal(shallow.truncatedBy, "max-depth");
  assert.equal(shallow.files.some((x) => x.rel === "sub/c.js"), false);
  const sized = collectFiles({ root: d, withBytes: true });
  assert.equal(sized.files.find((x) => x.rel === "a.js").bytes, 1);
  const targeted = collectFiles({ root: d, targets: ["sub"] });
  assert.deepEqual(targeted.files.map((x) => x.rel), ["sub/c.js"]);
  const prefixed = collectFiles({ root: d, globs: ["sub/*.js"] });
  assert.equal(prefixed.startDir, "sub");
  const dirs = collectDirs({ root: d });
  assert.ok(dirs.dirs.some((x) => x.rel === "sub"));
  assert.equal(dirs.dirs.some((x) => x.rel === "node_modules"), false);
  const ar = await collectFilesAsync({ root: d });
  assert.deepEqual(ar.files.map((x) => x.rel).sort(), ["a.js", "b.txt", "sub/c.js"]);
  assert.equal(typeof ar.yields, "number");
  const ad = await collectDirsAsync({ root: d });
  assert.ok(ad.dirs.some((x) => x.rel === "sub"));
  assert.equal(readTextStrict(path.join(d, "a.js")).text, "a");
  assert.equal(readTextStrict(path.join(d, "b.txt"), 1).ok, false);
  fs.writeFileSync(path.join(d, "bin.dat"), Buffer.from([0, 1, 2]));
  assert.equal(readTextStrict(path.join(d, "bin.dat")).ok, false);
  fs.writeFileSync(path.join(d, "bad.txt"), Buffer.from([0xff, 0xfe, 0x41]));
  assert.equal(readTextStrict(path.join(d, "bad.txt")).ok, false);
  atomicWrite(path.join(d, "atomic.txt"), "hello");
  assert.equal(fs.readFileSync(path.join(d, "atomic.txt"), "utf8"), "hello");
});

test("desk: sliceChars / 剪贴板往返 / notify 拒绝 / docExtract docx+xlsx+txt / ocrImage 缺依赖", async () => {
  const desk = await import("../lib/ops/tools/desk.js");
  const { sliceChars, clipRead, clipWrite, notify, docExtract, ocrImage } = desk;
  assert.equal(sliceChars("\u{1F600}\u{1F600}\u{1F600}", 2), "\u{1F600}\u{1F600}");
  assert.equal(sliceChars("abc", 10), "abc");
  assert.equal(sliceChars(null, 5), "");
  assert.equal((await clipWrite({})).ok, false);
  assert.equal((await notify({})).ok, false);
  const before = await clipRead({ limit: 200000 });
  // 1.18.1：恢复必须放 finally —— 中间任一断言失败也不能把测试文本留在用户剪贴板里。
  try {
    const w = await clipWrite({ text: "omnihands-clip-test" });
    assert.equal(w.ok, true, JSON.stringify(w).slice(0, 200));
    const back = await clipRead({ limit: 200000 });
    assert.equal(back.ok, true);
    assert.equal(back.text, "omnihands-clip-test");
    const cut = await clipRead({ limit: 5 });
    assert.equal(cut.truncated, true);
    assert.equal(cut.text.length, 5);
  } finally {
    if (before.ok && before.text) await clipWrite({ text: before.text });
  }
  const d = sub("t20");
  assert.equal((await docExtract({ file: "nope.docx", cwd: d })).ok, false);
  fs.writeFileSync(path.join(d, "a.txt"), "hi");
  const bad = await docExtract({ file: "a.txt", cwd: d });
  assert.equal(bad.ok, false);
  assert.match(String(bad.reason), /不支持的扩展名/);
  const { execFileSync } = await import("node:child_process");
  // 1.18.1：python 探测 —— 机器上只有 python3 / py 或完全没有时不该整条测试误红。
  const py = ["python", "python3", "py"].find((c) => {
    try { execFileSync(c, ["-c", "import sys"], { stdio: "ignore" }); return true; } catch { return false; }
  });
  if (py) {
    const docxPath = path.join(d, "a.docx");
    execFileSync(py, ["-c", "import docx; doc=docx.Document(); doc.add_paragraph('hello-docx'); doc.save(r'" + docxPath + "')"], { stdio: "ignore" });
    const dx = await docExtract({ file: "a.docx", cwd: d });
    assert.equal(dx.ok, true, JSON.stringify(dx).slice(0, 200));
    assert.ok(dx.paragraphs.includes("hello-docx"));
    assert.equal(typeof dx.bytes, "number");
    const xlsxPath = path.join(d, "a.xlsx");
    execFileSync(py, ["-c", "import openpyxl; wb=openpyxl.Workbook(); ws=wb.active; ws.append(['a','b']); wb.save(r'" + xlsxPath + "')"], { stdio: "ignore" });
    const xl = await docExtract({ file: "a.xlsx", cwd: d });
    assert.equal(xl.ok, true, JSON.stringify(xl).slice(0, 200));
    assert.ok(xl.sheets);
  }
  assert.equal((await ocrImage({ file: "nope.png", cwd: d })).ok, false);
  fs.writeFileSync(path.join(d, "a.png"), Buffer.from("89504e470d0a1a0a", "hex"));
  const ocr = await ocrImage({ file: "a.png", cwd: d });
  assert.ok(ocr.ok === false || typeof ocr.text === "string");
});

test("net: filterPorts / portList / portProbe（本地回环 server）；tls: dns 分支", async () => {
  const netMod = await import("../lib/ops/tools/net.js");
  const { filterPorts, portList, portProbe } = netMod;
  const rows = [{ local: "0.0.0.0:80", pid: 1 }, { local: "127.0.0.1:443", pid: 2 }];
  assert.equal(filterPorts(rows, "80").length, 1);
  assert.equal(filterPorts(rows, "").length, 2);
  assert.equal(filterPorts(rows, "2").length, 1);
  const pl = await portList({});
  assert.equal(pl.ok, true, JSON.stringify(pl).slice(0, 200));
  assert.ok(pl.count >= 1);
  const pl2 = await portList({ filter: "0.0.0.0" });
  assert.equal(pl2.ok, true);
  const net = await import("node:net");
  const srv = net.createServer((s) => s.end());
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;
  const p1 = await portProbe({ host: "127.0.0.1", port, timeoutMs: 1500 });
  assert.equal(p1.ok, true);
  assert.equal(p1.open, true, JSON.stringify(p1));
  await new Promise((r) => srv.close(r));
  const p2 = await portProbe({ host: "127.0.0.1", port, timeoutMs: 800 });
  assert.equal(p2.ok, true);
  assert.equal(p2.open, false);
  assert.equal((await portProbe({ port: 0 })).ok, false);
  assert.equal((await portProbe({ port: 70000 })).ok, false);
  const { tlsAction } = await import("../lib/ops/tools/tls.js");
  assert.equal((await tlsAction({})).ok, false);
  assert.equal((await tlsAction({ action: "nope", host: "x" })).ok, false);
  const lh = await tlsAction({ action: "dns", host: "localhost" });
  assert.equal(lh.ok, true, JSON.stringify(lh).slice(0, 200));
  assert.ok(Array.isArray(lh.lookup));
  // 本机 DNS 可能劫持 NXDOMAIN（fake-IP）→ ok:true 且 a 有值；只有真 ENOTFOUND 才走拒绝分支
  const nf = await tlsAction({ action: "dns", host: "no-such-host-omnihands.invalid" });
  if (nf.ok === false) assert.match(String(nf.reason), /ENOTFOUND/);
  else assert.ok(Array.isArray(nf.a) || Array.isArray(nf.lookup));
});

test("ultra_replace: 缺 pattern / 非法正则 / 字面量+正则 / 截断 / GB18030 拒绝与 allowReencode", async () => {
  const { replaceAction } = await import("../lib/ops/tools/replace.js");
  const d = sub("t21");
  fs.writeFileSync(path.join(d, "a.txt"), "foo foo foo");
  assert.equal((await replaceAction({ cwd: d })).ok, false);
  assert.equal((await replaceAction({ cwd: d, pattern: "(", regex: true })).ok, false);
  const dry = await replaceAction({ cwd: d, pattern: "foo", replacement: "BAR" });
  assert.equal(dry.ok, true);
  assert.equal(dry.mode, "literal");
  assert.equal(dry.dryRun, true);
  assert.equal(dry.replacements, 3);
  assert.equal(dry.wrote, false);
  const trunc = await replaceAction({ cwd: d, pattern: "foo", replacement: "BAR", maxReplacements: 1 });
  assert.equal(trunc.truncated, true);
  const rx = await replaceAction({ cwd: d, pattern: "f(o+)", replacement: "X", regex: true });
  assert.equal(rx.mode, "regex");
  assert.equal(rx.replacements, 3);
  fs.writeFileSync(path.join(d, "gb.txt"), Buffer.from([0xd6, 0xd0, 0xce, 0xc4]));
  const gb = await replaceAction({ cwd: d, pattern: "x", replacement: "y", glob: "gb.txt" });
  assert.equal(gb.ok, false);
  assert.match(JSON.stringify(gb.failures), /GB18030/);
  const gb2 = await replaceAction({ cwd: d, pattern: "\u4e2d\u6587", replacement: "x", glob: "gb.txt", allowReencode: true, dryRun: false });
  assert.equal(gb2.ok, true, JSON.stringify(gb2).slice(0, 300));
});

test("ultra_regex: 缺 pattern / 非法正则 / confirm 无 replacement / 空 replacement / 搜索 / 替换", async () => {
  const { regexAction } = await import("../lib/ops/tools/regex.js");
  const d = sub("t22");
  fs.writeFileSync(path.join(d, "r.txt"), "line1 alpha\nline2 beta\n");
  assert.equal((await regexAction({ cwd: d })).ok, false);
  assert.equal((await regexAction({ cwd: d, pattern: "(", confirm: false })).ok, false);
  assert.equal((await regexAction({ cwd: d, pattern: "alpha", confirm: true })).ok, false);
  assert.equal((await regexAction({ cwd: d, pattern: "alpha", replacement: "" })).ok, false);
  const hit = await regexAction({ cwd: d, pattern: "alpha", path: "r.txt" });
  assert.equal(hit.ok, true);
  assert.equal(hit.matches.length, 1);
  assert.equal(hit.matches[0].line, 1);
  assert.equal(hit.mode, "preview");
  const rep = await regexAction({ cwd: d, pattern: "alpha", replacement: "ALPHA", path: "r.txt", confirm: true });
  assert.equal(rep.ok, true, JSON.stringify(rep).slice(0, 300));
  assert.equal(rep.mode, "write");
  assert.match(fs.readFileSync(path.join(d, "r.txt"), "utf8"), /ALPHA/);
});

test("ultra_proc port: netstat 快速路径 + 连接字段 + 非法端口拒绝", async () => {
  const { procAction } = await import("../lib/ops/tools/proc.js");
  // 锁定实现路径而非绝对耗时：backend=netstat 已排除慢路径 Get-NetTCPConnection。
  // 绝对毫秒数在高并发下会 flaky（实测 min 曾 6.6s），性能基线写进 RESEARCH 第 50/52 节。
  const r = await procAction({ action: "port", port: 1 });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.equal(r.backend, "netstat");
  assert.equal(r.nameIndexOk, true, "进程名索引应可用");
  assert.ok(Array.isArray(r.connections));
  assert.equal((await procAction({ action: "port", port: 0 })).ok, false);
  assert.equal((await procAction({ action: "port", port: 70000 })).ok, false);
});

test("ultra_proc: cmdline 查询走 cim（带 CommandLine）/ tree 结构字段", async () => {
  const { procAction } = await import("../lib/ops/tools/proc.js");
  // cmdline 非空 → 必须走完整 CIM 路径（source=cim），且能拿到命令行文本
  const r = await procAction({ action: "list", cmdline: "node", limit: 3 });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.equal(r.source, "cim");
  assert.ok(r.count >= 1);
  assert.ok(r.processes.some((p) => typeof p.cmdline === "string" && p.cmdline.length > 0), "cmdline 查询应返回命令行文本");
  // tree 优化后仍返回正确结构（childCount 恒为数字、children 恒为数组）
  const t = await procAction({ action: "tree", pid: process.pid });
  assert.equal(t.ok, true);
  assert.equal(typeof t.root.childCount, "number");
  assert.ok(Array.isArray(t.root.children));
  assert.equal(t.total >= 1, true);
});

test("ultra_archive: isInside 边界 / create→list→extract / zip-slip 拒绝", async () => {
  const { archiveAction, isInside } = await import("../lib/ops/tools/data.js");
  const { execFileSync } = await import("node:child_process");
  const d = sub("t23");
  // isInside：.. 与 ../x 越界，..foo 与同级同级名不算越界
  assert.equal(isInside(path.join(d, "a"), d), true);
  assert.equal(isInside(d, d), true);
  assert.equal(isInside(path.join(d, "..foo"), d), true);
  assert.equal(isInside(path.join(d, "..", "x"), d), false);
  assert.equal(isInside(path.dirname(d), d), false);
  assert.equal((await archiveAction({ file: "nope.tar", cwd: d })).ok, false);
  const src = path.join(d, "src");
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(path.join(src, "a.txt"), "alpha");
  const out = path.join(d, "a.tar");
  const created = await archiveAction({ action: "create", cwd: d, from: "src", out: "a.tar" });
  assert.equal(created.ok, false, "create 无 confirm 必须拒绝");
  const cr = await archiveAction({ action: "create", cwd: d, from: "src", out: "a.tar", confirm: true });
  assert.equal(cr.ok, true, JSON.stringify(cr).slice(0, 200));
  assert.equal(cr.state, "created");
  const ls = await archiveAction({ action: "list", cwd: d, file: "a.tar" });
  assert.equal(ls.ok, true);
  assert.ok(ls.count >= 1);
  const dest = path.join(d, "out");
  const ex = await archiveAction({ action: "extract", cwd: d, file: "a.tar", dest: "out" });
  assert.equal(ex.ok, true, JSON.stringify(ex).slice(0, 200));
  assert.equal(ex.state, "extracted");
  assert.equal(fs.existsSync(path.join(dest, "a.txt")), true);
  // 越界归档：手工造一个含 ../evil.txt 的 tar
  const evilDir = path.join(d, "evil");
  fs.mkdirSync(evilDir, { recursive: true });
  fs.writeFileSync(path.join(evilDir, "evil.txt"), "x");
  execFileSync("tar", ["-c", "-f", path.join(d, "evil.tar"), "-C", evilDir, ".."], { stdio: "ignore" });
  const blocked = await archiveAction({ action: "extract", cwd: d, file: "evil.tar", dest: "out2" });
  assert.equal(blocked.state, "blocked", JSON.stringify(blocked).slice(0, 200));
  assert.match(String(blocked.reason), /越界|zip-slip/);
  assert.equal((await archiveAction({ action: "nope", cwd: d, file: "a.tar" })).ok, false);
});

test("ultra_result: fields 投影 / page 字节预算 / list / prune / 过期 / 未知 action", async () => {
  const { resultAction } = await import("../lib/ops/tools/result.js");
  const d = sub("t24");
  assert.equal(resultAction({ cwd: d, action: "put" }).ok, false);
  assert.equal(resultAction({ cwd: d, action: "nope" }).ok, false);
  // fields 投影：put 时只保留指定键，缺键补 null
  const pj = resultAction({ cwd: d, action: "put", items: [{ a: 1, b: 2 }, { a: 3 }], fields: ["a", "c"] });
  assert.equal(pj.ok, true, JSON.stringify(pj).slice(0, 200));
  const pg = resultAction({ cwd: d, action: "page", id: pj.id });
  assert.equal(pg.ok, true);
  assert.deepEqual(pg.items[0], { a: 1, c: null });
  assert.deepEqual(pg.items[1], { a: 3, c: null });
  // page offset / limit → nextOffset
  const big = resultAction({ cwd: d, action: "put", items: [1, 2, 3, 4, 5] });
  const pg2 = resultAction({ cwd: d, action: "page", id: big.id, limit: 2 });
  assert.equal(pg2.returned, 2);
  assert.equal(pg2.nextOffset, 3);
  assert.equal(pg2.truncated, true);
  // byte-budget 截断：单条很大，maxBytes 512 → 只返回 1 条后 cut
  const huge = resultAction({ cwd: d, action: "put", items: [{ x: "y".repeat(1500) }, { x: "z".repeat(1500) }] });
  const pg3 = resultAction({ cwd: d, action: "page", id: huge.id, maxBytes: 512, limit: 10 });
  assert.equal(pg3.returned >= 1, true);
  assert.equal(String(pg3.truncatedBy).includes("byte-budget"), true, JSON.stringify(pg3.truncatedBy));
  // list：put 后的结果都在列表里
  const ls = resultAction({ cwd: d, action: "list" });
  assert.equal(ls.ok, true);
  assert.ok(ls.count >= 3, "list 应至少含 3 条");
  assert.ok(ls.results.every((r) => typeof r.bytes === "number"));
  // 过期：ttlMs 0 → 立即过期，page 拒绝且清理
  const exp = resultAction({ cwd: d, action: "put", items: [{ q: 1 }], ttlMs: 0 });
  const pgExp = resultAction({ cwd: d, action: "page", id: exp.id });
  assert.equal(pgExp.ok, false);
  assert.match(String(pgExp.reason), /过期/);
  // 另造一个过期条目（不先 page，留给 prune 清）
  const exp2 = resultAction({ cwd: d, action: "put", items: [{ q: 2 }], ttlMs: 0 });
  const pr = resultAction({ cwd: d, action: "prune" });
  assert.equal(pr.ok, true);
  assert.ok(pr.pruned >= 1, "prune 应至少清 1 条过期（exp2 " + exp2.id + "）");
  // release 不存在 → released:false 但仍 ok
  const rel = resultAction({ cwd: d, action: "release", id: "not-exist" });
  assert.equal(rel.ok, true);
  assert.equal(rel.released, false);
});

test("ultra_json: parsePointer / pointerGet / pointerSet 边界（非法索引 / 通配 / 原型污染）", async () => {
  const { parsePointer, pointerGet, pointerSet, parseCsv } = await import("../lib/ops/tools/structured.js");
  assert.deepEqual(parsePointer("$.a.b[0].c"), ["a", "b", 0, "c"]);
  assert.deepEqual(parsePointer(".a[*]"), ["a", "*"]);
  assert.deepEqual(parsePointer(""), []);
  assert.throws(() => parsePointer("a[1"), /没有闭合/);
  assert.throws(() => parsePointer("a[x]"), /非负整数/);
  assert.throws(() => parsePointer("a[-1]"), /非负整数/);
  const data = { a: [{ v: 1 }, { v: 2 }], b: { x: 9 } };
  assert.equal(pointerGet(data, ["a", 1, "v"]), 2);
  assert.deepEqual(pointerGet(data, ["a", "*", "v"]), [1, 2]);
  assert.deepEqual(pointerGet(data, ["b", "*"]), { x: 9 });
  assert.equal(pointerGet(data, ["a", 99, "v"]), null);
  assert.equal(pointerGet(data, ["a", "v"]), null, "数字索引段作用于非数组 → null");
  assert.deepEqual(pointerSet({}, [], 5), 5, "空路径直接返值");
  const t = pointerSet({}, ["a", 0, "v"], 7);
  assert.equal(t.a[0].v, 7);
  assert.throws(() => pointerSet({}, ["__proto__", "x"], 1), /原型链/);
  assert.throws(() => pointerSet({}, ["constructor"], 1), /原型链/);
  assert.throws(() => pointerSet({}, ["a", "*", "v"], 1), /\*/);
  const csv = parseCsv("a,b\n1,2\n3,4\n");
  assert.equal(csv.length, 3);
  assert.deepEqual(csv[0], ["a", "b"]);
});
