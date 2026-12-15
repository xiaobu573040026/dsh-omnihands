// 跑 test/legacy 下的全部测试，输出结构化摘要（避免 PowerShell 正则把 "Error [" 当通配符）。
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(ROOT, "test", "legacy");
const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".test.mjs")).sort();

function runOne(file) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", "test/legacy/" + file], { cwd: ROOT });
    let out = "";
    child.stdout.on("data", (c) => (out += String(c)));
    child.stderr.on("data", (c) => (out += String(c)));
    child.on("exit", (code) => {
      const pass = Number((out.match(/^# pass (\d+)/m) || [])[1] || 0);
      const fail = Number((out.match(/^# fail (\d+)/m) || [])[1] || 0);
      const failedNames = [...out.matchAll(/^test at .+$/gm)].map((m) => m[0]);
      const reasons = [...out.matchAll(/AssertionError[^\n]*|TypeError[^\n]*|Error \[[^\]]+\][^\n]*/g)].map((m) => m[0].slice(0, 140));
      resolve({ file, code, pass, fail, failedNames: failedNames.slice(0, 4), reasons: [...new Set(reasons)].slice(0, 3) });
    });
  });
}

const results = [];
for (const f of files) {
  const r = await runOne(f);
  results.push(r);
  console.log((r.code === 0 ? "PASS " : "FAIL ") + r.file.padEnd(26) + " pass=" + String(r.pass).padStart(3) + " fail=" + r.fail);
  for (const n of r.failedNames) console.log("      " + n.trim());
  for (const why of r.reasons) console.log("      -> " + why);
}

const ok = results.filter((r) => r.code === 0).length;
console.log("\n===== 汇总：通过 " + ok + " / 失败 " + (results.length - ok) + " / 共 " + results.length + " =====");
const totalPass = results.reduce((a, r) => a + r.pass, 0);
const totalFail = results.reduce((a, r) => a + r.fail, 0);
console.log("断言：pass " + totalPass + " / fail " + totalFail);
await fs.writeFile(path.join(ROOT, ".legacy-result.json"), JSON.stringify(results, null, 2));
