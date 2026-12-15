// 发布脚本：用 GitHub REST API 推送整棵仓库（本机 git push 到 github.com 被 TLS 阻断）。
//
// 为什么不用 git push：api.github.com 可达，github.com 不可达。
// 所以走 Git Data API：blobs -> tree -> commit -> ref。
//
// 速率：GitHub 对 content creation 有二级限速（约 80 次/分钟）。
// 这里每上传一个 blob 就 sleep 1.3s，并缓存 sha 到 .publish-cache.json，
// 中断后重跑只补缺失的，不重复消耗配额。
import fs from "node:fs/promises";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import https from "node:https";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OWNER = "xiaobu573040026";
const REPO_NAME = "dsh-omnihands";
const REPO = "/repos/" + OWNER + "/" + REPO_NAME;
const CACHE = path.join(ROOT, ".publish-cache.json");
const TOKEN = process.env.GH_TOKEN || "";
if (!TOKEN) { console.error("缺少 GH_TOKEN"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function api(method, p, body, timeout = 120000) {
  return new Promise((resolve) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = https.request({ host: "api.github.com", path: p, method,
      headers: Object.assign({ "user-agent": "omnihands-publish/1.0", authorization: "Bearer " + TOKEN,
        accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
        data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}), timeout },
      (res) => { let out = ""; res.setEncoding("utf8"); res.on("data", c => out += c);
        res.on("end", () => { let p2; try { p2 = JSON.parse(out); } catch { p2 = out.slice(0, 400); } resolve({ status: res.statusCode, headers: res.headers, body: p2 }); }); });
    req.on("timeout", () => { req.destroy(); resolve({ status: 0, body: "超时" }); });
    req.on("error", e => resolve({ status: 0, body: "错误 " + e.code }));
    if (data) req.write(data); req.end();
  });
}

async function walk(dir, base = "", out = []) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const rel = base ? base + "/" + e.name : e.name;
    if (e.isDirectory()) {
      if ([".git", "node_modules", "dist", "dist-test", ".ops-ultra"].includes(e.name)) continue;
      await walk(path.join(dir, e.name), rel, out);
    } else out.push(rel);
  }
  return out;
}

const files = (await walk(ROOT)).filter((p) => !p.startsWith(".publish-cache.json") && !p.startsWith("scripts/publish.mjs"));
let cache = { blobs: {}, tree: null, commit: null };
try { cache = { ...cache, ...JSON.parse(readFileSync(CACHE, "utf8")) }; } catch {}

console.log("待处理文件:", files.length, "| 已缓存 blob:", Object.keys(cache.blobs).length);

// ---- 阶段 1：上传缺失的 blob（带退避）----
const missing = files.filter((p) => !cache.blobs[p]);
console.log("缺失:", missing.length);
for (let i = 0; i < missing.length; i++) {
  const rel = missing[i];
  const buf = await fs.readFile(path.join(ROOT, rel));
  let attempt = 0;
  for (;;) {
    const r = await api("POST", REPO + "/git/blobs", { content: buf.toString("base64"), encoding: "base64" });
    if (r.status === 201) { cache.blobs[rel] = r.body.sha; break; }
    attempt++;
    if (r.status === 403 || r.status === 429) {
      const wait = r.headers && r.headers["retry-after"] ? Number(r.headers["retry-after"]) * 1000 : Math.min(60000, 4000 * attempt);
      process.stdout.write("\n限速，等待 " + Math.round(wait / 1000) + "s（" + rel + "）\n");
      await sleep(wait);
      if (attempt > 8) { console.error("放弃 " + rel); break; }
      continue;
    }
    console.error("失败 " + rel + " -> " + r.status + " " + JSON.stringify(r.body).slice(0, 120));
    break;
  }
  writeFileSync(CACHE, JSON.stringify(cache, null, 2));
  process.stdout.write("\r[" + (i + 1) + "/" + missing.length + "] " + rel.padEnd(50).slice(0, 50));
  await sleep(1300);
}
console.log("\nblob 完成:", Object.keys(cache.blobs).length, "/", files.length);

const stillMissing = files.filter((p) => !cache.blobs[p]);
if (stillMissing.length) { console.error("仍有缺失，重跑本脚本继续：", stillMissing.slice(0, 5)); process.exit(2); }

// ---- 阶段 2：建树 ----
function buildTree(paths, prefix) {
  const dirs = new Map(); const entries = [];
  for (const p of paths) {
    const rest = prefix ? p.slice(prefix.length + 1) : p;
    const slash = rest.indexOf("/");
    if (slash < 0) entries.push({ path: rest, mode: "100644", type: "blob", sha: cache.blobs[p] });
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
  const r = await api("POST", REPO + "/git/trees", { tree: entries });
  if (r.status !== 201) throw new Error("建树失败 " + r.status + " " + JSON.stringify(r.body).slice(0, 300) + " @" + prefix);
  return r.body.sha;
}
const rootSha = await treeFor(files);
console.log("根树:", rootSha);
cache.tree = rootSha;
writeFileSync(CACHE, JSON.stringify(cache, null, 2));

// ---- 阶段 3：commit + ref ----
const refInfo = await api("GET", REPO + "/git/ref/heads/main");
const parent = refInfo.status === 200 ? refInfo.body.object.sha : null;
console.log("父提交:", parent);

const message = [
  "1.0.0 — 合并 dsh-ops-ultra 与 dsh-vsab-bridge，新增控制面板",
  "",
  "合并：",
  "- 37 个 ultra_* 本地工具整体搬入 lib/ops/，工具名不变（历史会话与文档依赖这些名字）",
  "- VS Code 语义层收进 lib/vscode/，不再经过宿主 @deepseek-ai/dsh-mcp-client：",
  "  自实现 MCP stdio 客户端（NDJSON JSON-RPC 2.0），vsab-cli.cjs 随包分发",
  "- 54 个工具以 vscode_<原名> 注册进同一张工具表，与 ultra_* 平级",
  "- preset-ops-ultra-ptc 保留 id（profile 的 selectedDefault 指着它），显示名改为 OmniHands (PTC)",
  "",
  "控制面板（左侧边栏入口）：",
  "- 逐工具 / 逐组 / 整个语义层开关，立即生效，零重载",
  "- 真实工具清单、跨分组搜索、三态组开关、调用统计",
  "- VS Code 连接状态 + 重连 / 刷新清单 / 启动 VS Code",
  "- 主题三态；设计语言参考 shadcn/ui（neutral + CSS 变量 token）",
  "",
  "状态与通道：",
  "- ~/.dsh/omnihands/state.json：原子写 + .bak，坏文件不抛错",
  "- /api/omnihands/*：只接受本机来源，写操作只 POST",
  "- systemPrompt.section 注入路由规则：改代码结构走 vscode_*，改文本走 ultra_*",
  "",
  "随包附带 vscode-extension/（VS Code 扩展源码，0.7.0）",
  "清理：移除初始化占位文件 .seed",
].join("\n");

const commit = await api("POST", REPO + "/git/commits", { message, tree: rootSha, parents: parent ? [parent] : [] });
console.log("commit:", commit.status, commit.body && commit.body.sha);
if (commit.status !== 201) { console.log(JSON.stringify(commit.body).slice(0, 400)); process.exit(3); }

const ref = await api("PATCH", REPO + "/git/refs/heads/main", { sha: commit.body.sha, force: false });
console.log("ref:", ref.status, ref.body && ref.body.object && ref.body.object.sha);
if (ref.status !== 200) console.log(JSON.stringify(ref.body).slice(0, 300));
