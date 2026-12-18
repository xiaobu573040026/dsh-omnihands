// 发布一个版本：打 tag → 建 release → 挂 tgz 附件。一条命令做完，避免再漏。
//
// 为什么需要它：1.2.2 和 1.2.3 都同步了代码，却**没有 tag 也没有 release** ——
// 因为那不是一条命令就能完成的动作，每次都要手写一遍 GitHub API 调用，
// 漏掉其中一步不会被任何人发现（代码照样在 main 上）。
// 交付模板的第 6 项是"发对应版本 release（挂附件）"，把它固化成脚本才算真的执行。
//
// 用法：
//   node scripts/release.mjs --notes <notes.md> [--version 1.2.4]
//   省略 --version 时读 package.json。
import fs from "node:fs/promises";
import { checkReleaseComplete } from "./release-check.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import https from "node:https";
import { execFileSync } from "node:child_process";
import { runGate } from "./preflight.mjs";
import { npmCommand } from "./npm-run.mjs";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TOKEN = process.env.GH_TOKEN || "";
if (!TOKEN) { console.error("缺少 GH_TOKEN"); process.exit(1); }
const OWNER = "xiaobu573040026";
const NAME = "dsh-omnihands";
const REPO = `/repos/${OWNER}/${NAME}`;

const argv = process.argv.slice(2);
const argOf = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined; };
const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
const version = argOf("--version") || pkg.version;
const tagName = "v" + version;
const notesFile = argOf("--notes");
const notes = notesFile ? readFileSync(notesFile, "utf8") : "见 CHANGELOG.md " + tagName;
const title = argOf("--title") || tagName + " — " + (pkg.description || "").slice(0, 40);

function api(method, p, body, timeout = 60000) {
  return new Promise((resolve) => {
    const data = body === undefined ? null : JSON.stringify(body);
    const req = https.request({ host: "api.github.com", path: p, method,
      headers: Object.assign({ "user-agent": "omnihands-release/1.0", authorization: "Bearer " + TOKEN,
        accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
        data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}), timeout },
      (res) => { let o = ""; res.setEncoding("utf8"); res.on("data", (c) => (o += c));
        res.on("end", () => { let j; try { j = JSON.parse(o); } catch { j = o.slice(0, 300); } resolve({ status: res.statusCode, body: j }); }); });
    req.on("timeout", () => { req.destroy(); resolve({ status: 0, body: "超时" }); });
    req.on("error", (e) => resolve({ status: 0, body: "错误 " + e.code }));
    if (data) req.write(data);
    req.end();
  });
}

// 1.18.5：tag / release 的读写也加有限重试 —— 与 sync.mjs 同款。
// 此前只有附件上传有重试：读 main / 建 tag / 建 release 一次瞬时失败（5xx / 超时 / ENOTFOUND）就 exit。
// 写请求的幂等性：建 tag 重复会 422（已存在），建 release 重复会 422 already_exists —— 都由下面分别处理。
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const transient = (status) => status === 0 || status >= 500;
async function apiRetry(method, p, body, okStatuses = [200, 201], attempts = 5) {
  let r = null;
  for (let i = 0; i < attempts; i++) {
    r = await api(method, p, body);
    if (okStatuses.includes(r.status)) return r;
    if (!transient(r.status)) return r;
    // 1.18.22：attempts 3 → 5、退避改指数（1/2/4/8s 封顶）—— 1.18.21 发版实测连续 3 次 status 0（ENOTFOUND）后 exit。
    if (i < attempts - 1) await sleep(Math.min(8000, 1000 * 2 ** i));
  }
  return r;
}

// 0) 门禁：preflight 6 关（两套测试 + check + coverage + selfcheck + compat）全绿才允许发版。
// 起因：1.9.0 在 legacy 152/154 的状态下发出去 —— 发版前看到了失败却没有停。
// 逃生口 --skip-tests（只在明确知道为什么时用）。
if (!argv.includes("--skip-tests")) {
  const gate = runGate();
  if (!gate.ok) {
    console.error("发版门禁未通过（" + gate.failed + "）。修好再来，或用 --skip-tests 显式跳过。");
    process.exit(2);
  }
}

// 1) tag：已存在就跳过（幂等）
const existingTag = await apiRetry("GET", `${REPO}/git/ref/tags/${tagName}`, undefined, [200]);
if (existingTag.status === 200) {
  console.log("tag 已存在:", tagName);
} else {
  const head = await apiRetry("GET", `${REPO}/git/ref/heads/main`, undefined, [200]);
  if (head.status !== 200) { console.error("读 main 失败:", head.status); process.exit(1); }
  const made = await apiRetry("POST", `${REPO}/git/refs`, { ref: `refs/tags/${tagName}`, sha: head.body.object.sha });
  console.log("tag", tagName, "->", made.status === 201 ? "已创建" : JSON.stringify(made.body).slice(0, 160));
}

// 2) release：已存在就复用
let release = await apiRetry("GET", `${REPO}/releases/tags/${tagName}`, undefined, [200]);
if (release.status === 200) {
  console.log("release 已存在:", release.body.html_url);
} else {
  release = await apiRetry("POST", `${REPO}/releases`, { tag_name: tagName, name: title, body: notes, draft: false, prerelease: false });
  if (release.status === 422) {
    // 重试撞上「已存在」：回读一次（上一次可能已成功，只是响应丢了）
    release = await apiRetry("GET", `${REPO}/releases/tags/${tagName}`, undefined, [200]);
  }
  if (release.status !== 201 && release.status !== 200) { console.error("建 release 失败:", release.status, JSON.stringify(release.body).slice(0, 200)); process.exit(1); }
  console.log("release ->", release.body.html_url);
}

// 3) 附件：懒打包，同名已存在就跳过
const tgz = `${NAME}-${version}.tgz`;
const has = (release.body.assets || []).some((a) => a.name === tgz);
if (has) {
  console.log("附件已存在，跳过:", tgz);
} else {
  let packed = "";
  // 免 shell 跑 npm pack（同 preflight 的理由：DEP0190；助手在路径缺失时自动回退 shell）
  const npmCmd = npmCommand();
  try { packed = execFileSync(npmCmd.file, [...npmCmd.prefixArgs, "pack", "--silent"], { cwd: ROOT, encoding: "utf8", timeout: 180000, shell: npmCmd.shell }).trim().split("\n").pop(); }
  catch (error) { console.error("npm pack 失败:", String(error && error.message).slice(0, 200)); process.exit(1); }
  const buf = await fs.readFile(path.join(ROOT, packed));

  // 上传带重试：uploads.github.com 在这台机器上经常解析到 fake-ip（198.18.x.x），
  // 1.3.0 发布时连续两次 ETIMEDOUT / TLS 断开，第三次才成功。
  // 只对「网络错误（status 0）」与 5xx 重试；4xx 是确定性失败（权限、重名），立刻退出。
  const postOne = () => new Promise((resolve) => {
    const req = https.request({ host: "uploads.github.com",
      path: `/repos/${OWNER}/${NAME}/releases/${release.body.id}/assets?name=${encodeURIComponent(packed)}`, method: "POST",
      headers: { "user-agent": "omnihands-release/1.1", authorization: "Bearer " + TOKEN, accept: "application/vnd.github+json",
        "content-type": "application/octet-stream", "content-length": buf.length }, timeout: 180000 },
      (res) => { let o = ""; res.setEncoding("utf8"); res.on("data", (c) => (o += c));
        res.on("end", () => { let j; try { j = JSON.parse(o); } catch { j = o.slice(0, 200); } resolve({ status: res.statusCode, body: j }); }); });
    req.on("error", (e) => resolve({ status: 0, body: String(e && e.code || e) }));
    req.on("timeout", () => { req.destroy(); resolve({ status: 0, body: "timeout" }); });
    req.write(buf);
    req.end();
  });

  const MAX_ATTEMPTS = 5;
  let up = { status: 0, body: "未开始" };
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    up = await postOne();
    if (up.status === 201) break;
    const retryable = up.status === 0 || up.status >= 500;
    if (!retryable) break;
    if (attempt < MAX_ATTEMPTS) {
      const wait = attempt * 2000;
      console.log("附件上传第 " + attempt + " 次失败（" + up.status + " " + String(JSON.stringify(up.body)).slice(0, 100) + "），" + wait + "ms 后重试");
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  console.log("附件 ->", up.status === 201 ? up.body.name + " " + (up.body.size / 1024).toFixed(1) + "KB"
    : "失败 " + up.status + " " + JSON.stringify(up.body).slice(0, 200));
  await fs.rm(path.join(ROOT, packed), { force: true }); // 打包产物不进工作区
  if (up.status !== 201) { console.error("附件上传失败，发布未完成"); process.exit(5); }
}
// 4) 自校验：回读 release，确认附件真的在（不只是「我们发了一次 POST」）
const verify = await apiRetry("GET", `${REPO}/releases/tags/${tagName}`, undefined, [200]);
const verdict = verify.status === 200
  ? checkReleaseComplete(verify.body, tgz)
  : { ok: false, reason: "回读 release 失败：" + verify.status };
if (!verdict.ok) {
  console.error("发布不完整：" + verdict.reason);
  console.error("本脚本幂等，重跑即可续传：");
  console.error("  node scripts/release.mjs --version " + version + " --notes <notes> --title <title>");
  process.exit(6);
}
console.log("完成:", tagName, "（自校验通过，附件 " + (verdict.size / 1024).toFixed(1) + "KB）");
