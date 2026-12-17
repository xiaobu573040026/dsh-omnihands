// 一条命令跑完全部基线：npm run bench:all
// 每轮「基线复测」不再是 6 条命令 —— 输出一张汇总表，任一非 optional 的失败 → exit 1。
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const STEPS = [
  { script: "bench", label: "热路径（state / history / pending）" },
  { script: "bench:register", label: "注册表" },
  { script: "bench:concurrency", label: "并发（只读工具并行正确性 + 加速比）" },
  { script: "bench:ui", label: "面板数据路径（snapshot → parse → 筛选）" },
  { script: "bench:react", label: "真实 React 渲染（jsdom）", optional: true, why: "需要 work/tmp/react-bench 的 node_modules（react/react-dom/jsdom）" },
  { script: "bench:paint", label: "无头 Edge dump-dom", optional: true, why: "需要 Edge/Chrome + .preview.html" },
  { script: "bench:cdp", label: "CDP layout（Performance.getMetrics）", optional: true, why: "需要 Edge/Chrome" },
];

// paint/cdp 依赖 .preview.html；先静默生成（失败也无妨，那两步会 SKIP）
try { spawnSync("node", [path.join(ROOT, "scripts", "preview.mjs")], { cwd: ROOT, stdio: "ignore", timeout: 60000 }); } catch {}

const rows = [];
for (const step of STEPS) {
  const t0 = Date.now();
  const r = spawnSync("npm", ["run", step.script, "--silent"], { cwd: ROOT, encoding: "utf8", timeout: 300000, shell: true });
  const ms = Date.now() - t0;
  const out = (r.stdout || "") + (r.stderr || "");
  const ok = r.status === 0;
  let status = ok ? "PASS" : (step.optional ? "SKIP" : "FAIL");
  const tail = out.split("\n").map((l) => l.trim()).filter(Boolean).slice(-6).join(" | ");
  rows.push({ step, ms, status, tail });
  console.log("[" + status + "] " + step.script + "  (" + Math.round(ms / 100) / 10 + "s)" + (ok ? "" : " — " + (step.why || "")));
}

console.log("\n=== bench:all 汇总 ===");
for (const r of rows) {
  console.log((r.status === "PASS" ? "✅" : r.status === "SKIP" ? "⚠️" : "❌") + " " + r.step.script.padEnd(16) + String(r.ms / 1000).padStart(6) + "s  " + r.tail.slice(0, 120));
}
const failed = rows.filter((r) => r.status === "FAIL").length;
console.log("\n" + rows.filter((r) => r.status === "PASS").length + " PASS / " + rows.filter((r) => r.status === "SKIP").length + " SKIP / " + failed + " FAIL");
process.exit(failed ? 1 : 0);
