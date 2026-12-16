// 只读 ops 工具：空参数冒烟（2026-12-16，1.15.0）
//
// 缺口：覆盖率基线 45.41%（node --experimental-test-coverage，46 文件），
// lib/ops/tools/* 大多 8-30% —— 这些工具的 execute 路径「只注册、未执行」。
// 探针实测：18 个只读工具（个；1.17.49 ultra_audit 移出，record 会写盘）用 {} 调用全部返回结构化对象、无异常。
// 本测试把这条行为锁住：缺必填参数必须给 ok:false + reason（而不是 TypeError 崩溃）。
//
// 注意：只读列表来自 riskOf(name).hints.readOnlyHint，与 catalog 同源；
// 如果以后有工具被改成写工具，它会自动退出这个测试。
import "./test-home.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { TOOLS } from "../lib/ops/index.js";
import { riskOf } from "../lib/catalog.js";

const READ_ONLY = TOOLS.filter((tool) => riskOf(tool.name).hints.readOnlyHint);
const NEEDS_ARG = new Set([
  "ultra_search", "ultra_hash", "ultra_doc", "ultra_tls", "ultra_files", "ultra_stat",
  "ultra_diff", "ultra_glob", "ultra_grep", "ultra_table", "ultra_codec",
]);

test("只读 ops 工具 >= 18 个且都有 execute", () => {
  assert.ok(READ_ONLY.length >= 18, "只读工具只剩 " + READ_ONLY.length + " 个");
  for (const tool of READ_ONLY) {
    assert.equal(typeof tool.execute, "function", tool.name + " 没有 execute");
  }
});

test("只读 ops 工具空参数不抛异常；缺必填参数必须 ok:false + reason", async () => {
  for (const tool of READ_ONLY) {
    const args = tool.name === "ultra_watch" ? { durationMs: 30 } : {};
    let out;
    try {
      out = await tool.execute(args);
    } catch (error) {
      assert.fail(tool.name + " 空参数抛异常：" + String(error && error.stack ? error.stack.split("\n")[0] : error));
    }
    assert.equal(typeof out, "object", tool.name + " 返回值不是对象：" + typeof out);
    assert.ok(out !== null, tool.name + " 返回 null");
    const hasReason = (typeof out.reason === "string" && out.reason.length > 0) || (typeof out.error === "string" && out.error.length > 0);
    if (NEEDS_ARG.has(tool.name)) {
      assert.equal(out.ok, false, tool.name + " 缺必填参数却 ok:true");
      assert.ok(hasReason, tool.name + " 缺参数报错但没给 reason/error：" + JSON.stringify(out).slice(0, 160));
    }
  }
});
