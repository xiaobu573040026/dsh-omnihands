// 追加式审计：所有 ultra_* 的写操作留一条不可变记录。
import fs from "node:fs";
import path from "node:path";
import { currentBase } from "./paths.js";

const DIR = ".ops-ultra";
const FILE = "audit.jsonl";
// 轮转阈值（2026-12-16）：此前 audit.jsonl 是无界 append —— 10 万次写操作约 30MB，
// 而 query() 每次 readFileSync 整个文件 + JSON.parse 所有行。改：超过阈值就
// 把当前文件挪成 .1（只保留一代），新记录从空文件开始。8MB 封顶（4MB + 4MB）。
const MAX_BYTES = 4 * 1024 * 1024;
// 每 50 次写才 stat 一次：写操作本身不频繁，没必要每次都查文件大小。
let writesSinceCheck = 0;

export function auditPath(cwd) { return path.join(cwd || currentBase(), DIR, FILE); }

export function record(entry = {}) {
  const cwd = entry.cwd || currentBase();
  const file = auditPath(cwd);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      tool: entry.tool || "unknown",
      action: entry.action || "unknown",
      path: entry.path || null,
      ok: entry.ok !== false,
      ms: typeof entry.ms === "number" ? entry.ms : null,
      detail: entry.detail ? String(entry.detail).slice(0, 500) : null,
    });
    if (++writesSinceCheck >= 50) {
      writesSinceCheck = 0;
      try {
        const st = fs.statSync(file);
        if (st.size > MAX_BYTES) {
          try { fs.rmSync(file + ".1", { force: true }); } catch {}
          fs.renameSync(file, file + ".1");
        }
      } catch {}
    }
    fs.appendFileSync(file, line + "\n");
    return { ok: true, file };
  } catch (e) {
    return { ok: false, file, reason: String(e.message || e) };
  }
}

export function query(params = {}) {
  const cwd = params.cwd || currentBase();
  const file = auditPath(cwd);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { return { ok: true, count: 0, total: 0, returned: 0, entries: [], file, note: "还没有审计记录" }; }
  const limit = Math.min(Math.max(Number(params.limit) || 50, 1), 500);
  const toolFilter = params.tool ? String(params.tool) : "";
  const pathFilter = params.path ? String(params.path) : "";
  const rows = [];
  let skipped = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    try { rows.push(JSON.parse(line)); } catch { skipped++; }
  }
  const filtered = rows.filter((r) => (!toolFilter || r.tool === toolFilter) && (!pathFilter || String(r.path || "").includes(pathFilter)));
  // count 是命中总数，returned 是本次真正返回的条数（取末尾 limit 条）
  const entries = filtered.slice(-limit);
  // 坏行必须如实上报：审计文件被外部截断/写坏时，静默丢弃等于让调用方以为历史完整
  // 轮转后的旧记录在 audit.jsonl.1（只保留一代）—— 说明一句，别让人以为历史就这么多
  let rotated = false;
  try { rotated = fs.existsSync(file + ".1"); } catch {}
  return {
    ok: true, count: filtered.length, total: rows.length, returned: entries.length, entries, file,
    skippedLines: skipped,
    ...(rotated ? { rotatedFile: file + ".1", note: "更早的记录在 " + path.basename(file) + ".1（只保留一代）" } : {}),
  };
}