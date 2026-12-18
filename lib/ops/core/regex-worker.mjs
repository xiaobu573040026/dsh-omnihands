// ultra_regex 的硬超时 worker（1.18.33）。
//
// 为什么需要它：JS 正则没有执行超时，`(a+)+$` 这类嵌套量词一旦用于长文本，
// 会把整个 DSH 事件循环卡死 —— 主进程里没有任何办法打断一个正在回溯的 exec。
// 唯一可靠的打断方式是放到独立线程，超时后 terminate()。
//
// 本文件刻意只是**薄壳**：参数解码 + 注入 fs 读取 + 调 regex-core 的 scanFiles + 回传。
// 逻辑主体在 regex-core.mjs（主进程可测，也能被 v8 coverage 统计到）。
import fs from "node:fs";
import { parentPort, workerData } from "node:worker_threads";
import { buildRegex, scanFiles } from "./regex-core.mjs";

const d = workerData || {};

let re;
try { re = buildRegex(d.pattern, d.flags); }
catch (e) { parentPort.postMessage({ ok: false, code: "regex-compile", reason: String((e && e.message) || e) }); }

if (re) {
  const out = scanFiles(d.files || [], re, {
    maxMatches: d.maxMatches,
    maxFileBytes: d.maxFileBytes,
    maxMatchText: d.maxMatchText,
    root: d.root,
    readFile: (file, limit) => {
      const st = fs.statSync(file);
      if (st.size > limit) return null;
      return fs.readFileSync(file, "utf8");
    },
  });
  parentPort.postMessage({ ok: true, ...out });
}
