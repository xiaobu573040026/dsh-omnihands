// 怎么在不触发 DEP0190 的前提下跑 npm 子进程。
//
// 背景：Windows 上 Node 拒绝直接 exec .cmd（EINVAL），所以过去一直用
// `execFileSync("npm", args, { shell: true })`。但 Node 22 起这条会告警 DEP0190
// （shell + args 数组 = 参数没转义，有注入面，且未来会被移除）。
//
// 免 shell 的办法是绕开 .cmd 包装，直接用 node 跑 npm 自己的 CLI 入口。
// 实测（Windows 11 / Node 24）：execFileSync(process.execPath, [npm-cli.js, "--version"]) → 11.13.0，无告警。
// 候选路径不存在时**回退到 shell: true**（老版本 npm 布局可能不同），宁可告警也不能让门禁跑不起来。
import fs from "node:fs";
import path from "node:path";

/** 返回 { file, prefixArgs, shell } —— 直接喂给 execFileSync / spawnSync。 */
export function npmCommand() {
  const cli = path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
  if (fs.existsSync(cli)) return { file: process.execPath, prefixArgs: [cli], shell: false };
  return { file: "npm", prefixArgs: [], shell: true };
}

/** 拼成 run 一条 npm script 的完整参数。 */
export function npmRunArgs(script) {
  const { prefixArgs } = npmCommand();
  return [...prefixArgs, "run", script, "--silent"];
}
