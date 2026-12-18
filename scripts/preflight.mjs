// 发版门禁：两套测试 + 自检必须全绿才允许发布。
//
// 为什么要有它：1.9.0 是在 legacy 152/154 的状态下发出去的 —— 发版前看到了失败，
// 却没有停。这类「看到了但没拦」的事故不能靠提醒，只能靠结构（A3）。
// release.mjs 在创建 tag 之前会调用它；单独跑也可以。
//
// 逃生口：node scripts/preflight.mjs --skip ／ release.mjs --skip-tests
import { execFileSync } from "node:child_process";
import { npmCommand } from "./npm-run.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// 5 关 = 两套测试 + check + coverage + selfcheck（供应链/装载自检）。
// 2026-12-16 修复：注释一直写「+ 自检」但清单里漏了 selfcheck，导致零依赖/inject 顺序检查不拦发版。
// 第 6 关 compat：DSH 客户端升级后，契约可能静默失效（装载成功但接缝不工作）。
// 1.18.21 的 systemPrompt 段落从未生效就是这类事故 —— 靠人肉发现太贵，固化成门禁。
export const DEFAULT_GATE_SCRIPTS = ["test", "test:legacy", "check", "test:coverage", "selfcheck", "compat"];

export function runGate({ cwd = ROOT, scripts = DEFAULT_GATE_SCRIPTS, log = console.log } = {}) {
  for (const script of scripts) {
    let stdout = "";
    let stderr = "";
    try {
      // 免 shell 跑 npm（走 npm-cli.js），否则 Node 22+ 会告警 DEP0190。
      // 助手在候选路径缺失时自动回退 shell: true —— 门禁绝不能因环境差异跑不起来。
      const npmCmd = npmCommand();
      stdout = execFileSync(npmCmd.file, [...npmCmd.prefixArgs, "run", script, "--silent"], {
        cwd, encoding: "utf8", timeout: 600000, shell: npmCmd.shell, stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (e) {
      stdout = String((e && e.stdout) || "");
      stderr = String((e && e.stderr) || "");
      log("门禁失败：" + script);
      const tail = (stdout + "\n" + stderr)
        .split("\n")
        .filter((l) => /^ℹ (tests|pass|fail)|^✖ |^not ok|Error/i.test(l))
        .join("\n")
        .slice(-600);
      log(tail || (stdout + stderr).slice(-400));
      return { ok: false, failed: script };
    }
    log("门禁通过：" + script);
  }
  return { ok: true };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const scripts = args.length ? args : DEFAULT_GATE_SCRIPTS;
  const r = runGate({ scripts });
  process.exit(r.ok ? 0 : 2);
}
