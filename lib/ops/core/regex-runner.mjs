// 把「危险正则的匹配」丢进 worker，超时硬杀（1.18.33）。
//
// 设计取舍：
//   - 只在需要时才起 worker（危险形态 / 调用方显式要求），安全模式仍走主进程快路径 ——
//     worker 启动约几十 ms，给每次普通 grep 都加这个开销是不可接受的回归。
//   - 超时后 terminate()，并回 { code: "regex-timeout" }，让调用方知道「不是没匹配，是没跑完」。
//   - 无论成功失败都 terminate + unref：A-032 的教训是「没清理的子线程会挂住整个测试进程」。
import { Worker } from "node:worker_threads";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORKER_PATH = path.join(HERE, "regex-worker.mjs");

export const DEFAULT_REGEX_TIMEOUT_MS = 10000;

export function runRegexInWorker(payload, timeoutMs = DEFAULT_REGEX_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let settled = false;
    let worker;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      try { worker && worker.terminate(); } catch { /* 已退出 */ }
      resolve(value);
    };
    try {
      worker = new Worker(WORKER_PATH, { workerData: payload });
    } catch (e) {
      resolve({ ok: false, code: "regex-worker-start", reason: String((e && e.message) || e) });
      return;
    }
    const timer = setTimeout(() => {
      finish({
        ok: false,
        code: "regex-timeout",
        reason: "正则执行超过 " + timeoutMs + "ms，已在独立线程里强制终止（灾难性回溯保护）。请改用更精确的 pattern 或限定 path/glob 缩小范围。",
        timeoutMs,
      });
    }, Math.max(1, timeoutMs));
    // 刻意不 unref：worker 是这次调用的主逻辑，unref 会让 await 的 promise 悬空，
    // 进程在主逻辑完成前就退出（实测 Node exit code 13 = unsettled top-level await）。
    // 「不拖住宿主」由 finish() 里的 terminate() 保证，不靠 unref。
    worker.once("message", (msg) => { clearTimeout(timer); finish(msg); });
    worker.once("error", (e) => { clearTimeout(timer); finish({ ok: false, code: "regex-worker-error", reason: String((e && e.message) || e) }); });
    worker.once("exit", (code) => {
      clearTimeout(timer);
      finish({ ok: false, code: "regex-worker-exit", reason: "worker 提前退出（code=" + code + "）" });
    });
  });
}
