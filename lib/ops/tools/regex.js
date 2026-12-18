// 跨文件正则搜索与替换：比精确文本替换强，比 AST 重写轻。默认只预览，confirm 才落盘。
// 设计约束：返回值必须无损 JSON（不得出现 undefined / BigInt）；写盘走「临时文件 + rename」，
// 因为就地 open(w) 一旦抛错就是一次数据丢失（A-130）。
import fs from "node:fs";
import path from "node:path";
import { currentBase } from "../core/paths.js";
import { collectFilesAsync } from "../core/scan.js";
import { renameWithRetry } from "../core/rename.js";
import { buildRegex, collectHits, lineStarts, lineOf, MAX_MATCH_TEXT } from "../core/regex-core.mjs";
import { runRegexInWorker, DEFAULT_REGEX_TIMEOUT_MS } from "../core/regex-runner.mjs";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function clampInt(value, def, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function baseDir(cwd) {
  return path.resolve(currentBase(), String(cwd || "."));
}

/**
 * 灾难性回溯的形态预检。
 *
 * 本工具在主进程里跑 new RegExp + exec（regex.js:130 与 185），JS 没有正则执行超时，
 * 一旦用户写出 (a+)+$ 这类嵌套量词，整个 DSH 事件循环会被卡住。
 * 这里只做**形态提示**（回 risk 字段），不阻断 —— 阻断会误杀合法模式，而且最好的防线
 * 是文件大小上限（maxFileBytes）加提示。真正的隔离（worker + 硬超时）留给后续。
 */
function backtrackRisk(pattern) {
  const p = String(pattern);
  // (X+)+ / (X*)* / (X+){2,} / (?:X+)+ 这类「括号内含量词、括号外再接量词」
  if (/\((?:\?:)?(?:[^()]|\([^()]*\))*[*+][^()]*\)\s*[*+{]/.test(p)) return "nested-quantifier";
  // (a|aa)+ 这类分支内可重叠、整体再接量词
  if (/\([^()]*\|[^()]*\)\s*[*+]/.test(p)) return "overlapping-alternation";
  return null;
}


async function collectFiles(root, target, glob, maxFiles) {
  // 统一走 core/scan.js 的 collectFilesAsync —— 此前 regex.js 有第二套扫描实现
  // （大小写不敏感、保留 .github、深度 24、glob 只支持 * ? **），与 grep/glob/replace
  // 对「哪些文件算命中」给出过不同答案。现在只有一套规则。
  const res = await collectFilesAsync({
    root,
    targets: target ? [path.relative(root, target) || "."] : undefined,
    globs: glob ? (Array.isArray(glob) ? glob : [glob]) : [],
    maxFiles,
    includeHidden: false,
    includeIgnored: false,
  });
  return {
    files: res.files.map((f) => f.abs),
    skippedDirs: res.skipped.dirs,
    truncated: res.truncatedBy === "max-files",
  };
}

function readText(file) {
  const buf = fs.readFileSync(file);
  if (buf.length > MAX_FILE_BYTES) return { text: null, bom: false, encoding: "too-large", reason: "文件超过 2MB，已跳过" };
  if (buf.length >= 2 && ((buf[0] === 0xff && buf[1] === 0xfe) || (buf[0] === 0xfe && buf[1] === 0xff))) {
    return { text: null, bom: false, encoding: "utf16", reason: "文件是 UTF-16 编码；按 UTF-8 读写会破坏原始字节，已跳过（请先转成 UTF-8）" };
  }
  if (buf.subarray(0, 8192).includes(0)) return { text: null, bom: false, encoding: "binary", reason: "疑似二进制，已跳过" };
  const bom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  let text;
  try {
    // fatal:true 是关键：GBK/GB18030 中文解不出合法 UTF-8，
    // 旧实现静默解码成 U+FFFD 再写回，原字节永久丢失（P0-2）。
    text = new TextDecoder("utf-8", { fatal: true }).decode(bom ? buf.subarray(3) : buf);
  } catch {
    return { text: null, bom: false, encoding: "non-utf8", reason: "文件不是合法 UTF-8（常见为 GBK/GB18030）；替换会破坏原始字节，已跳过（请先转码为 UTF-8）" };
  }
  return { text, bom, encoding: "utf8", reason: null };
}

function atomicWrite(file, content, bom) {
  const tmp = file + ".ops-ultra." + process.pid + "." + Date.now() + ".tmp";
  // 原文件带 UTF-8 BOM 时必须写回去，否则替换会静默改掉文件编码约定
  fs.writeFileSync(tmp, (bom ? "\uFEFF" : "") + content, "utf8");
  try {
    renameWithRetry(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw e;
  }
}

export async function regexAction(params = {}) {
  const p = params || {};
  const pattern = String(p.pattern || "");
  if (!pattern) return { ok: false, reason: "pattern 不能为空", matches: [], filesScanned: 0 };
  const risk = backtrackRisk(pattern);
  let re;
  try { re = buildRegex(pattern, p.flags); } catch (e) {
    return { ok: false, reason: "正则无法编译：" + String((e && e.message) || e), matches: [], filesScanned: 0 };
  }
  const confirm = p.confirm === true;
  const doReplace = p.replacement !== undefined && p.replacement !== null;
  if (confirm && !doReplace) return { ok: false, reason: "confirm 只用于替换；纯搜索不需要它", matches: [] };
  if (doReplace && String(p.replacement).length === 0 && p.allowEmpty !== true) {
    return { ok: false, reason: "replacement 为空会删除匹配；确实要删请传 allowEmpty:true", matches: [] };
  }

  const root = baseDir(p.cwd);
  const target = path.resolve(root, String(p.path || ".").trim());
  const maxFiles = clampInt(p.maxFiles, 3000, 1, 20000);
  const maxMatches = clampInt(p.limit, 200, 1, 2000);

  let stat;
  try { stat = fs.statSync(target); } catch (e) {
    return { ok: false, reason: "路径不存在：" + target, matches: [] };
  }
  const collected = stat.isFile()
    ? { files: [target], skippedDirs: 0, truncated: false }
    : await collectFiles(root, target, p.glob, maxFiles);

  // 1.18.33：灾难性回溯的真隔离。
  // 旧行为只是「回 risk 字段提示」，但 JS 正则没有执行超时 —— 提示救不了已经把事件循环卡死的 exec。
  // 现在：命中危险形态（或调用方显式传 timeoutMs）就走 worker，超时 terminate 硬杀。
  // 安全模式仍走下面的主进程快路径：worker 启动要几十 ms，给每次普通搜索都加这个开销是回归。
  const wantTimeout = risk !== null || p.timeoutMs !== undefined;
  if (wantTimeout) {
    const timeoutMs = clampInt(p.timeoutMs, DEFAULT_REGEX_TIMEOUT_MS, 100, 600000);
    const wr = await runRegexInWorker({
      pattern,
      flags: p.flags,
      files: collected.files,
      maxMatches,
      maxFileBytes: MAX_FILE_BYTES,
      maxMatchText: MAX_MATCH_TEXT,
      root,
    }, timeoutMs);
    if (wr && wr.ok === false) {
      return {
        ok: false,
        code: wr.code || "regex-worker-failed",
        reason: wr.reason || "正则执行失败",
        pattern,
        risk,
        mode: "blocked",
        timeoutMs,
        filesScanned: wr.filesScanned ?? 0,
        matches: [],
        preview: [],
        wrote: [],
        failures: [],
        hint: "危险形态的正则不放进主进程执行；缩小 path/glob 或改写 pattern 后重试。",
      };
    }
    // 命中由 worker 算好；替换预览与写盘仍回到主进程做（worker 不拿写权限）
    const workerHits = Array.isArray(wr && wr.hits) ? wr.hits : [];
    const byFile = new Map();
    for (const h of workerHits) {
      if (!byFile.has(h.file)) byFile.set(h.file, []);
      byFile.get(h.file).push(h);
    }
    const out = {
      ok: (wr.failures || []).length === 0,
      mode: confirm ? "write" : "preview",
      pattern,
      risk,
      flags: String(p.flags || "g"),
      root,
      target,
      filesScanned: wr.filesScanned ?? 0,
      filesMatched: wr.filesMatched ?? 0,
      filesChanged: 0,
      matches: workerHits.slice(0, maxMatches),
      preview: [],
      wrote: [],
      failures: wr.failures || [],
      skippedDirs: collected.skippedDirs,
      skipped: [],
      skippedCount: 0,
      truncated: wr.truncated === true,
      partial: false,
      previewNote: null,
      timeoutMs,
      isolated: true,
      reason: (wr.failures || []).length ? (wr.failures || []).length + " 个文件处理失败" : null,
    };
    // 替换：对已命中的文件在主进程做一次替换（文件数与 worker 返回的命中文件数同量级，风险面已收窄）
    if (doReplace) {
      for (const [file, hits] of byFile) {
        let text, bom = false;
        try {
          const r = readText(file);
          if (r.text === null) continue;
          text = r.text; bom = r.bom;
        } catch (e) { out.failures.push({ file, reason: String((e && e.message) || e) }); continue; }
        let after;
        try { after = text.replace(re, String(p.replacement)); } catch (e) {
          out.failures.push({ file, reason: "替换失败：" + String((e && e.message) || e) }); continue;
        }
        if (after === text) continue;
        const beforeLines = text.split(/\r?\n/);
        const afterLines = after.split(/\r?\n/);
        let firstDiff = -1;
        for (let i = 0; i < Math.max(beforeLines.length, afterLines.length); i += 1) {
          if (beforeLines[i] !== afterLines[i]) { firstDiff = i; break; }
        }
        const counter = new RegExp(re.source, re.flags);
        const totalHits = (text.match(counter) || []).length;
        if (out.preview.length < 20) {
          out.preview.push({
            file: path.relative(root, file), line: firstDiff + 1,
            before: String(beforeLines[firstDiff] || "").slice(0, MAX_MATCH_TEXT),
            after: String(afterLines[firstDiff] || "").slice(0, MAX_MATCH_TEXT),
            hits: hits.length, totalHits, hitsTruncated: totalHits > hits.length,
          });
        }
        if (confirm) {
          try { atomicWrite(file, after, bom); out.wrote.push({ file: path.relative(root, file), hits: hits.length }); }
          catch (e) { out.failures.push({ file, reason: "写入失败：" + String((e && e.message) || e) }); }
        }
      }
      out.filesChanged = confirm ? out.wrote.length : out.preview.length;
      out.ok = out.failures.length === 0;
      out.reason = out.failures.length ? out.failures.length + " 个文件处理失败" : null;
    }
    return out;
  }

  const matches = [];
  const preview = [];
  const wrote = [];
  const failures = [];
  const skipped = [];
  let skippedCount = 0;
  let filesScanned = 0;
  let filesMatched = 0;
  let truncated = collected.truncated;

  for (const file of collected.files) {
    let text;
    let bom = false;
    try {
      const r = readText(file);
      if (r.text === null) {
        // 跳过不等于无事发生：必须让调用方看到哪些文件被编码/体积排除
        if (skipped.length < 50) skipped.push({ file: path.relative(root, file), encoding: r.encoding, reason: r.reason });
        skippedCount++;
        continue;
      }
      text = r.text;
      bom = r.bom;
    } catch (e) {
      failures.push({ file, reason: String((e && e.message) || e) });
      continue;
    }
    filesScanned++;
    const starts = lineStarts(text);
    const hits = [];
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(text)) !== null) {
      const isZero = m[0].length === 0;
      const idx = m.index;
      const line = lineOf(starts, idx);
      const lineStart = starts[line - 1];
      const rawLine = text.slice(lineStart, text.indexOf("\n", lineStart) === -1 ? text.length : text.indexOf("\n", lineStart));
      hits.push({
        file, line,
        column: idx - lineStart + 1,
        text: rawLine.length > MAX_MATCH_TEXT ? rawLine.slice(0, MAX_MATCH_TEXT) + "…" : rawLine,
      });
      if (matches.length + hits.length >= maxMatches) { truncated = true; break; }
      if (isZero) re.lastIndex = idx + 1;
    }
    if (!hits.length) continue;
    filesMatched++;
    for (const h of hits) if (matches.length < maxMatches) matches.push(h);

    if (doReplace) {
      let after;
      try { after = text.replace(re, String(p.replacement)); } catch (e) {
        failures.push({ file, reason: "替换失败：" + String((e && e.message) || e) });
        continue;
      }
      if (after === text) continue;
      const beforeLines = text.split(/\r?\n/);
      const afterLines = after.split(/\r?\n/);
      let firstDiff = -1;
      for (let i = 0; i < Math.max(beforeLines.length, afterLines.length); i++) {
        if (beforeLines[i] !== afterLines[i]) { firstDiff = i; break; }
      }
      // hits 只保留到 limit 条，replace 却作用于全文：两者数量不一致时必须显式标出来，
      // 否则「预览 5 处、实际改 300 处」这种事用户永远发现不了。
      const counter = new RegExp(re.source, re.flags);
      const totalHits = (text.match(counter) || []).length;
      if (preview.length < 20) {
        preview.push({
          file: path.relative(root, file),
          line: firstDiff + 1,
          before: String(beforeLines[firstDiff] || "").slice(0, MAX_MATCH_TEXT),
          after: String(afterLines[firstDiff] || "").slice(0, MAX_MATCH_TEXT),
          hits: hits.length,
          totalHits,
          hitsTruncated: totalHits > hits.length,
        });
      }
      if (confirm) {
        try {
          atomicWrite(file, after, bom);
          wrote.push({ file: path.relative(root, file), hits: hits.length });
        } catch (e) {
          failures.push({ file, reason: "写入失败：" + String((e && e.message) || e) });
        }
      }
    }
    if (truncated) break;
  }

  return {
    ok: failures.length === 0,
    mode: confirm ? "write" : "preview",
    pattern,
    risk,
    flags: String(p.flags || "g"),
    root,
    target,
    filesScanned,
    filesMatched,
    filesChanged: doReplace ? (confirm ? wrote.length : preview.length) : 0,
    matches: matches.slice(0, maxMatches),
    preview,
    wrote,
    failures,
    skippedDirs: collected.skippedDirs,
    skipped,
    skippedCount,
    truncated,
    partial: truncated && (confirm ? wrote.length : preview.length) > 0,
    previewNote: truncated && (confirm ? wrote.length : preview.length) > 0
      ? "已达文件数上限（" + maxFiles + "），只处理了前 " + filesScanned + " 个文件，结果不完整"
      : null,
    reason: failures.length ? failures.length + " 个文件处理失败" : null,
  };
}
