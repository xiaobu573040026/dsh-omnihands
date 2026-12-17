// 增量同步本地工作区到 GitHub（REST API 通道）。
//
// 为什么不用 git push：本机到 github.com 的 TLS 被阻断（api.github.com 可达）。
// 为什么不用 publish.mjs 的全量模式：那会把没变的文件也重传一遍，白吃限速配额。
//
// 做法：读远端 main 的树，与本地逐文件比 git blob sha1（"blob <len>\0<内容>"），
// 只上传差异，最后用一棵完整的树做一次 commit（顺带删除远端多余文件）。
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import https from "node:https";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OWNER = "xiaobu573040026";
const REPO = "/repos/" + OWNER + "/dsh-omnihands";
const TOKEN = process.env.GH_TOKEN || "";
if (!TOKEN) { console.error("缺少 GH_TOKEN"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IGNORE = new Set([".git", "node_modules", "dist", "dist-test", ".ops-ultra"]);
// 测试会把临时目录建在工作区里（.tmp-insight / .tmp-third …）。它们不是源码，
// 之前漏了这一条，导致远端仓库收进了近 90 个测试残留文件。
// 1.16.1：这条前缀原来只在「目录」分支判定 —— .tmp-coverage3.txt / .tmp-probe-write.mjs
// 这类「文件」照样被推了上去。文件分支（walk 的 else-if）也补上同一个判定。
const IGNORE_PREFIX = ".tmp";
const IGNORE_FILES = new Set([
  ".publish-cache.json", ".publish.log", ".legacy-test.log",
  ".legacy-result.json", ".sync.log", ".preview.html",
]);

function api(method, p, body, timeout = 120000) {
  return new Promise((resolve) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = https.request({ host: "api.github.com", path: p, method,
      headers: Object.assign({ "user-agent": "omnihands-sync/1.0", authorization: "Bearer " + TOKEN,
        accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
        data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}), timeout },
      (res) => { let out = ""; res.setEncoding("utf8"); res.on("data", (c) => (out += c));
        res.on("end", () => { let j; try { j = JSON.parse(out); } catch { j = out.slice(0, 400); } resolve({ status: res.statusCode, headers: res.headers, body: j }); }); });
    req.on("timeout", () => { req.destroy(); resolve({ status: 0, body: "超时" }); });
    req.on("error", (e) => resolve({ status: 0, body: "错误 " + e.code }));
    if (data) req.write(data);
    req.end();
  });
}

async function walk(dir, base = "", out = []) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const rel = base ? base + "/" + e.name : e.name;
    if (e.isDirectory()) {
      if (IGNORE.has(e.name) || e.name.startsWith(IGNORE_PREFIX)) continue;
      await walk(path.join(dir, e.name), rel, out);
    } else if (!IGNORE_FILES.has(rel) && !e.name.startsWith(IGNORE_PREFIX) && !/^\.(sync|legacy|preview|publish|scroll-test|paint-test)/.test(rel)
      && !rel.endsWith(".tgz") && rel !== "release-notes.md" && !rel.startsWith("test/.test-home/")) out.push(rel);
  }
  return out;
}

function blobSha(buf) {
  return crypto.createHash("sha1").update("blob " + buf.length + "\0").update(buf).digest("hex");
}

const files = await walk(ROOT);
const local = new Map();
for (const rel of files) local.set(rel, await fs.readFile(path.join(ROOT, rel)));

// 1.18.3：读类请求加有限重试 —— 临时 5xx/超时不该让整次同步失败（要手工重跑）。
const transient = (status) => status === 0 || status >= 500;
async function apiGet(p, attempts = 5) {
  let r = null;
  for (let i = 0; i < attempts; i++) {
    r = await api("GET", p);
    if (r.status === 200) return r;
    if (!transient(r.status)) return r;
    if (i < attempts - 1) await sleep(Math.min(8000, 800 * 2 ** i));
  }
  return r;
}
// 1.18.5：写请求（建树 / commit / 更新 ref）也加有限重试 —— 它们都是幂等的
// （同内容建树/建 commit 得到同一个 sha；ref 是 force:true 设置），
// 但此前没有重试：一次 ENOTFOUND 就 throw → exit 1（1.18.4 发版实测）。
async function apiRetry(method, p, body, okStatuses = [200, 201], attempts = 5) {
  let r = null;
  for (let i = 0; i < attempts; i++) {
    r = await api(method, p, body);
    if (okStatuses.includes(r.status)) return r;
    if (!transient(r.status)) return r;
    if (i < attempts - 1) await sleep(Math.min(8000, 1000 * 2 ** i));
  }
  return r;
}
const head = await apiGet(REPO + "/git/ref/heads/main");
// 读不到 head 就停：拿不到 parent 会建出「无父提交」，而 GitHub 对无父提交的
// ref 更新会回 422（Update is not a fast forward）—— 之前就是这样静默失败，
// 结果 tag 和 release 都建在了旧代码上。
if (head.status !== 200 || !head.body || !head.body.object || !head.body.object.sha) {
  console.error("读远端 main 失败：", head.status, JSON.stringify(head.body).slice(0, 200));
  process.exit(2);
}
const parent = head.body.object.sha;
const remoteTree = await apiGet(REPO + "/git/trees/" + (parent || "main") + "?recursive=1");
if (remoteTree.status !== 200) { console.error("读远端树失败", remoteTree.status, JSON.stringify(remoteTree.body).slice(0, 200)); process.exit(1); }
const remote = new Map(remoteTree.body.tree.filter((x) => x.type === "blob").map((x) => [x.path, x.sha]));

const changed = [];
const same = [];
for (const [rel, buf] of local) {
  const sha = blobSha(buf);
  if (remote.get(rel) === sha) same.push(rel); else changed.push({ rel, buf, sha });
}
const removed = [...remote.keys()].filter((p) => !local.has(p));
console.log("本地", local.size, "| 远端", remote.size, "| 未变", same.length, "| 变更", changed.length, "| 待删", removed.length);
if (removed.length) console.log("待删:", removed.slice(0, 10).join(" "));

const shas = new Map(same.map((rel) => [rel, remote.get(rel)]));
let uploaded = 0;
for (const item of changed) {
  let attempt = 0;
  for (;;) {
    const r = await api("POST", REPO + "/git/blobs", { content: item.buf.toString("base64"), encoding: "base64" });
    if (r.status === 201) { shas.set(item.rel, r.body.sha); uploaded++; break; }
    attempt++;
    if (r.status === 403 || r.status === 429) {
      const wait = r.headers && r.headers["retry-after"] ? Number(r.headers["retry-after"]) * 1000 : Math.min(60000, 4000 * attempt);
      process.stdout.write("限速，等 " + Math.round(wait / 1000) + "s … ");
      await sleep(wait);
      if (attempt > 8) { console.error("放弃 " + item.rel); break; }
      continue;
    }
    // 1.18.3：非限速的瞬时失败（5xx / 超时 / 网络错误）也重试 3 次 ——
    // 之前直接 break 跳过该文件，最后 exit 2 让人手工重跑（v1.18.1 发版时实测遇到）。
    // blob 上传是幂等的：同内容重复上传只会多一个孤立对象，不影响树。
    if (transient(r.status) && attempt <= 3) { await sleep(1000 * attempt); continue; }
    console.error("失败 " + item.rel, r.status, JSON.stringify(r.body).slice(0, 120));
    break;
  }
  await sleep(1200);
}
console.log("\n新增/更新 blob:", uploaded, "/", changed.length);
if (shas.size !== local.size) { console.error("有文件没上传成功，重跑本脚本"); process.exit(2); }

function buildTree(paths, prefix) {
  const dirs = new Map(); const entries = [];
  for (const p of paths) {
    const rest = prefix ? p.slice(prefix.length + 1) : p;
    const slash = rest.indexOf("/");
    if (slash < 0) entries.push({ path: rest, mode: "100644", type: "blob", sha: shas.get(p) });
    else {
      const dir = rest.slice(0, slash);
      if (!dirs.has(dir)) dirs.set(dir, []);
      dirs.get(dir).push(p);
    }
  }
  return { entries, dirs };
}
async function treeFor(paths, prefix = "") {
  const { entries, dirs } = buildTree(paths, prefix);
  for (const [dir, sub] of dirs) {
    entries.push({ path: dir, mode: "040000", type: "tree", sha: await treeFor(sub, prefix ? prefix + "/" + dir : dir) });
  }
  const r = await apiRetry("POST", REPO + "/git/trees", { tree: entries });
  if (r.status !== 201) throw new Error("建树失败 " + r.status + " " + JSON.stringify(r.body).slice(0, 200) + " @" + prefix);
  return r.body.sha;
}
const rootSha = await treeFor([...local.keys()]);
console.log("根树:", rootSha);

const message = process.env.SYNC_MESSAGE || "chore: 同步工作区";
const commit = await apiRetry("POST", REPO + "/git/commits", { message, tree: rootSha, parents: parent ? [parent] : [] });
console.log("commit:", commit.status, commit.body && commit.body.sha);
if (commit.status !== 201) { console.log(JSON.stringify(commit.body).slice(0, 300)); process.exit(3); }
const ref = await apiRetry("PATCH", REPO + "/git/refs/heads/main", { sha: commit.body.sha, force: true }, [200]);
console.log("ref:", ref.status, ref.body && ref.body.object && ref.body.object.sha);
if (ref.status !== 200) {
  console.error("更新 main 失败：", ref.status, JSON.stringify(ref.body).slice(0, 300));
  process.exit(4);
}
