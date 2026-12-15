// 原子写里的 rename 重试（2026-12-21，1.17.5）
//
// 背景：Windows 上 fs.renameSync 偶发 EPERM / EBUSY（杀软扫描、索引器、另一进程正在读）——
// 一次失败就让整个替换报错。1.17.3 首发 test:legacy 门禁上 BOM 测试挂过一次、重跑不复现，
// 怀疑就是这里。对瞬态错误码做 50/100/200/400ms 退避重试；非瞬态（ENOENT/EXDEV）立即抛。
import fs from "node:fs";

const TRANSIENT = new Set(["EPERM", "EBUSY", "EACCES", "ENOTEMPTY"]);
const SLEEP_BUF = new Int32Array(new SharedArrayBuffer(4));
function sleepSync(ms) { try { Atomics.wait(SLEEP_BUF, 0, 0, ms); } catch { /* 非主线程等不到也无妨 */ } }

export function renameWithRetry(from, to, options = {}) {
  const tries = options.tries ?? 5;
  const rename = options.rename ?? fs.renameSync;
  const sleep = options.sleep ?? sleepSync;
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try { rename(from, to); return true; }
    catch (e) {
      lastErr = e;
      const code = e && e.code;
      if (!TRANSIENT.has(code) || i === tries - 1) throw e;
      sleep(50 * (2 ** i));
    }
  }
  throw lastErr;
}
