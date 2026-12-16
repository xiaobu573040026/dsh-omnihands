// Git 语义操作：把常用的多步命令收敛成一次调用，输出结构化结果。
import { run, hasCommand } from "../core/exec.js";
import { currentBase } from "../core/paths.js";

const ACTIONS = new Set(["status", "log", "diff", "blame", "branch", "show", "conflict", "stash", "remote", "tag"]);

export async function gitAction(params = {}) {
  if (!(await hasCommand("git"))) return { ok: false, reason: "本机没有 git", hint: "winget install Git.Git" };
  const action = String(params.action || "status").toLowerCase();
  if (!ACTIONS.has(action)) return { ok: false, reason: "不支持的 action: " + action, allowed: [...ACTIONS] };
  const cwd = params.cwd ? String(params.cwd) : currentBase();
  const limit = Math.min(Math.max(Number(params.limit) || 30, 1), 200);
  const file = params.file ? String(params.file) : "";

  const spec = {
    status: ["status", "--porcelain=v1", "-b", "--untracked-files=normal"],
    log: ["log", "--oneline", "--decorate", "--graph", "-n", String(limit)],
    diff: ["diff", "--stat", "--no-color"],
    blame: ["blame", "--date=short"],
    branch: ["branch", "-a", "-v", "--no-color"],
    show: ["show", "--stat", "--no-color", "HEAD"],
    conflict: ["diff", "--name-only", "--diff-filter=U"],
    stash: ["stash", "list"],
    remote: ["remote", "-v"],
    tag: ["tag", "--sort=-creatordate"],
  }[action];

  const args = spec.slice();
  if (action === "diff" && params.staged === true) args.splice(1, 0, "--cached");
  if ((action === "diff" || action === "show") && file) args.push("--", file);
  if (action === "blame" && file) {
    // 2026-12-16（1.17.2）：原来只在 startLine && endLine 都给了才传 -L，
    // 只给一个会被静默忽略（实测 blame startLine:1 返回整个文件 95 行）。git 支持单边：-L 90, / -L ,2。
    const s = Number(params.startLine) > 0 ? Math.trunc(Number(params.startLine)) : null;
    const e = Number(params.endLine) > 0 ? Math.trunc(Number(params.endLine)) : null;
    if (s !== null && e !== null) args.push("-L", s + "," + e);
    else if (s !== null) args.push("-L", s + ",");
    else if (e !== null) args.push("-L", "," + e);
    args.push("--", file);
  }

  const gitCwd = file && params.cwd ? String(params.cwd) : cwd;
  const r = await run("git", args, { timeoutMs: 30000, cwd: gitCwd });
  const lines = String(r.stdout || "").split(/\r?\n/).filter(Boolean);
  // status/branch 默认给到 200 行，其余按 limit：truncated 必须与实际输出的上限一致
  const shown = action === "status" || action === "branch" ? Math.max(limit, 200) : limit;
  return {
    ok: r.ok, action, cwd: gitCwd, command: "git " + args.join(" "),
    exitCode: r.exitCode, lineCount: lines.length,
    output: lines.slice(0, shown).join("\n"),
    truncated: lines.length > shown,
    detail: r.ok ? null : (r.stderr || r.error || "").slice(0, 1200),
  };
}