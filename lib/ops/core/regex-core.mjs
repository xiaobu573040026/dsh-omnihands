// 正则匹配的共享核心（1.18.33）。
//
// 为什么单独成文件：ultra_regex 现在有两条执行路径 ——
//   ① 主进程快路径（安全模式，零额外开销）；
//   ② worker 硬超时路径（灾难性回溯形态，或调用方显式要求超时）。
// 两条路径必须给出**完全相同**的命中形状，否则同一 pattern 会因走哪条路而结果不同。
// 所以 lineStarts / lineOf / buildRegex / collectHits 只写一份，两边 import。

export const MAX_MATCH_TEXT = 200;

export function buildRegex(pattern, flags) {
  // y（sticky）会让 exec 循环只在 lastIndex 处匹配，扫描结果会错乱；d 无意义。白名单只留 gimsu。
  const f = String(flags || "g").replace(/[^gimsu]/g, "");
  const withG = f.includes("g") ? f : f + "g";
  return new RegExp(String(pattern), withG);
}

export function lineStarts(text) {
  const arr = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) arr.push(i + 1);
  return arr;
}

export function lineOf(starts, index) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= index) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}

/**
 * 对一段文本跑匹配，产出与旧实现完全相同的 hit 形状。
 * 调用方负责给 re.lastIndex 归零（这里也做一次，防共用正则对象时残留）。
 */
export function collectHits(re, text, file, maxMatches, opts = {}) {
  const maxText = Number.isFinite(opts.maxMatchText) ? opts.maxMatchText : MAX_MATCH_TEXT;
  const starts = lineStarts(text);
  const hits = [];
  let truncated = false;
  let m;
  re.lastIndex = 0;
  while ((m = re.exec(text)) !== null) {
    const isZero = m[0].length === 0;
    const idx = m.index;
    const line = lineOf(starts, idx);
    const lineStart = starts[line - 1];
    const nl = text.indexOf("\n", lineStart);
    const rawLine = text.slice(lineStart, nl === -1 ? text.length : nl);
    hits.push({
      file,
      line,
      column: idx - lineStart + 1,
      text: rawLine.length > maxText ? rawLine.slice(0, maxText) + "…" : rawLine,
    });
    if (maxMatches != null && hits.length >= maxMatches) { truncated = true; break; }
    if (isZero) re.lastIndex = idx + 1;
  }
  return { hits, truncated };
}

/**
 * 批量扫描：读文件 + 跑匹配 + 汇总。这是 worker 的**逻辑主体**，刻意放在主进程模块里 ——
 * 放在 worker 文件里会被 v8 coverage 漏掉（子线程不计入主进程统计），
 * 而且会有两份实现漂移的风险。worker 只做「拿参数 → 调它 → 回传」。
 */
export function scanFiles(files, re, opts = {}) {
  const maxMatches = Number.isFinite(opts.maxMatches) ? opts.maxMatches : 200;
  const maxFileBytes = Number.isFinite(opts.maxFileBytes) ? opts.maxFileBytes : 2 * 1024 * 1024;
  const root = opts.root || "";
  const readFile = opts.readFile || (() => null); // 由调用方注入，保持本模块不依赖 fs
  const rel = (file) => {
    try { return root && file.startsWith(root) ? file.slice(root.length).replace(/^[\\/]/, "") : file; }
    catch { return file; }
  };
  const hits = [];
  let filesScanned = 0;
  let filesMatched = 0;
  let truncated = false;
  const failures = [];
  for (const file of files) {
    let text = null;
    try { text = readFile(file, maxFileBytes); }
    catch (e) { failures.push({ file: rel(file), reason: String((e && e.message) || e) }); continue; }
    if (text === null || text === undefined) continue; // 超限或读不了：不计入 scanned，与旧实现一致
    filesScanned += 1;
    const r = collectHits(re, text, file, maxMatches - hits.length, { maxMatchText: opts.maxMatchText });
    if (!r.hits.length) continue;
    filesMatched += 1;
    for (const h of r.hits) { if (hits.length >= maxMatches) { truncated = true; break; } hits.push(h); }
    if (truncated || r.truncated) { truncated = true; break; }
  }
  return { hits, filesScanned, filesMatched, truncated, failures };
}
