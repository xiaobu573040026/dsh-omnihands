// 全量语法门禁：lib/**/*.js + scripts/**/*.mjs + test/**/*.mjs。
// 旧的 `npm run check` 只串了 14 个文件 —— lib/ops/**（31 个）与多数 scripts 从来没进过门禁。
// 并发 8（串行 11.8s → 并发 ~2-3s）。用法：node scripts/check-syntax.mjs [--quiet]；任一失败 → exit 1。
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const QUIET = process.argv.includes("--quiet");
const CONCURRENCY = 8;

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".git" || e.name.startsWith(".tmp")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

const files = [
  ...walk(path.join(ROOT, "lib"), [".js"]),
  ...walk(path.join(ROOT, "scripts"), [".mjs"]),
  ...walk(path.join(ROOT, "test"), [".mjs"]),
];

function checkOne(f) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ["--check", f], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => { if (err.length < 4000) err += String(d); });
    p.on("close", (code) => resolve({ f, code, err }));
    p.on("error", (e) => resolve({ f, code: 1, err: String(e) }));
  });
}

const t0 = Date.now();
const results = new Array(files.length);
let cursor = 0;
async function worker() {
  while (cursor < files.length) {
    const k = cursor++;
    results[k] = await checkOne(files[k]);
  }
}
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, worker));

let fail = 0;
for (const r of results) {
  if (r.code !== 0) {
    fail++;
    console.error("\u2717 " + path.relative(ROOT, r.f));
    console.error(r.err.split("\n").slice(0, 6).map((l) => "    " + l).join("\n"));
  }
}
if (!QUIET) console.log("语法检查：" + files.length + " 个文件 / " + (fail ? fail + " 个失败" : "全部通过") + " （" + (Date.now() - t0) + "ms）");
process.exit(fail ? 1 : 0);
