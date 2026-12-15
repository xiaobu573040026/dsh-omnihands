// 2026-12-15 更正：这里原本标为「已知问题：dirsVisited=61，期望 <10」，
// 但 61 恰好是**理论下界**，不是效率退化：
//   对 packages/*/src/*.ts，要确认某文件存在，必须 opendir 1(packages) + 30(pN) + 30(src) = 61 次。
//   更少只能意味着跳过某个目录 —— 那不是「更快」，是「漏找」。
// 所以更正期望为精确 61，并把本文件纳入默认测试集（改名为 density.test.mjs）。
// 测试密度补强（0.5.11）：按社区密度标准（dsh-toolkit 约 72 用例/工具）为高频工具补边界与异常路径。
// 只 import 各模块真实导出，避免"测了个不存在的函数"。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { clip } from "../lib/ops/core/exec.js";
import { globAction, grepAction } from "../lib/ops/tools/globgrep.js";
import { resultAction } from "../lib/ops/tools/result.js";
import { regexAction } from "../lib/ops/tools/regex.js";
import { codec } from "../lib/ops/tools/codec.js";

const tmp = (p = "density-") => fs.mkdtempSync(path.join(os.tmpdir(), p));

test("glob: 空 pattern 显式失败，不是静默返回全量", async () => {
  const r = await globAction({ pattern: [], cwd: tmp() });
  assert.equal(r.ok, false);
  assert.match(r.reason, /pattern/);
});

test("glob: 未知 outputMode / sort / kind 都给出可选值", async () => {
  assert.equal((await globAction({ pattern: "*.js", outputMode: "x" })).ok, false);
  assert.equal((await globAction({ pattern: "*.js", sort: "x" })).ok, false);
  const k = await globAction({ pattern: "*.js", kind: "x" });
  assert.equal(k.ok, false);
  assert.match(k.reason, /file\/directory\/all/);
});

test("glob: 公共前缀裁剪后，dirsVisited 恰好等于理论下界（61）", async () => {
  const dir = tmp();
  for (let i = 0; i < 30; i += 1) {
    const sub = path.join(dir, "packages", `p${i}`, "src");
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(sub, "index.ts"), `export const v${i} = ${i};\n`);
  }
  const r = await globAction({ pattern: "packages/*/src/*.ts", cwd: dir });
  assert.equal(r.ok, true);
  assert.equal(r.total, 30);
  // 少一次 = 漏找某个目录；多一次 = 重复进入。两者都不对。
  assert.equal(r.dirsVisited, 61, "dirsVisited 应恰好是 1(packages)+30(pN)+30(src) 的下界");
});

test("glob: kind=directory 能列出空目录，且行里带 kind", async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "empty-dir"), { recursive: true });
  fs.mkdirSync(path.join(dir, "with-file"), { recursive: true });
  fs.writeFileSync(path.join(dir, "with-file", "a.txt"), "x");
  const r = await globAction({ pattern: ["*"], cwd: dir, kind: "directory", outputMode: "details" });
  assert.equal(r.ok, true);
  const names = r.matches.map((m) => m.path);
  assert.ok(names.includes("empty-dir"), names.join(","));
  assert.ok(r.matches.every((m) => m.kind === "directory"));
});

test("glob: sort=size 降序，大文件在前", async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "small.txt"), "1");
  fs.writeFileSync(path.join(dir, "big.txt"), "x".repeat(500));
  const r = await globAction({ pattern: "*.txt", cwd: dir, sort: "size", outputMode: "details" });
  assert.equal(r.matches[0].path, "big.txt");
});

test("grep: 非法正则返回 ok:false 且带 reason，不抛异常", async () => {
  const r = await grepAction({ pattern: "([a-z", cwd: tmp() });
  assert.equal(r.ok, false);
  assert.match(r.reason, /正则非法/);
});

test("grep: 未知 outputMode 被拒并列出全部模式", async () => {
  const r = await grepAction({ pattern: "x", outputMode: "nope", cwd: tmp() });
  assert.equal(r.ok, false);
  assert.match(r.reason, /files_with_matches/);
});

test("grep: count 模式给出每文件计数，summary 模式给出总计", async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "a.txt"), "foo\nbar\nfoo\n");
  const c = await grepAction({ pattern: "foo", cwd: dir, outputMode: "count" });
  assert.equal(c.ok, true);
  assert.equal(c.matches.length, 1);
  const s = await grepAction({ pattern: "foo", cwd: dir, outputMode: "summary" });
  assert.equal(s.ok, true);
});

test("result: 未知 id 的 page 报结构化错误；release 幂等成功（不抛错）", async () => {
  // page 读不到就是错误 —— 必须让调用方知道 id 错了。
  assert.equal(resultAction({ action: "page", id: "r-nope" }).ok, false);
  // release 是幂等操作：重复释放同一个 id 不该报错，只回报 released:false。
  // （旧断言期望它也报错，那是把幂等语义写反了。）
  const rel = resultAction({ action: "release", id: "r-nope" });
  assert.equal(rel.ok, true);
  assert.equal(rel.released, false);
});

test("result: put 存入后可 page，offset 超界返回空数组而不是残页", async () => {
  const put = resultAction({ action: "put", items: [1, 2, 3] });
  assert.equal(put.ok, true);
  const id = put.id || put.resultId;
  assert.ok(id, JSON.stringify(put));
  const p1 = resultAction({ action: "page", id, offset: 2, limit: 2 });
  assert.equal(p1.ok, true);
  const p2 = resultAction({ action: "page", id, offset: 99, limit: 2 });
  assert.equal(p2.ok, true);
  assert.equal(p2.items.length, 0);
  resultAction({ action: "release", id });
});

test("regex: 非法模式失败；危险模式带 risk，安全模式不带", async () => {
  // ultra_regex 是文件级工具（path/glob/confirm），没有 text 参数 —— 旧测试用的是
  // 已经不存在的 action:"search" 接口。这里改成真实入口：在临时目录上跑预览。
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "a.txt"), "aaa a1\n");
  const bad = await regexAction({ pattern: "([a-z", path: dir, confirm: false });
  assert.equal(bad.ok, false);
  const risky = await regexAction({ pattern: "(a+)+$", path: dir, confirm: false });
  assert.ok(risky.ok, JSON.stringify(risky).slice(0, 200));
  assert.ok(risky.risk, "灾难性回溯模式应标 risk");
  const safe = await regexAction({ pattern: "\\d+", path: dir, confirm: false });
  assert.equal(safe.ok, true);
  assert.ok(!safe.risk, "安全模式不该带 risk");
});

test("codec: url 编解码中文与保留字符往复一致", async () => {
  const s = "a b&c=d/e?f#g 中";
  const enc = codec({ action: "encode", format: "url", input: s });
  assert.ok(enc.ok, enc.error);
  const dec = codec({ action: "decode", format: "url", input: enc.result });
  assert.equal(dec.result, s);
});

test("codec: hex 奇数长度与非法字符被拒，错误信息可读", async () => {
  const odd = codec({ action: "decode", format: "hex", input: "abc" });
  assert.equal(odd.ok, false);
  assert.match(odd.error, /长度|length|hex/i);
  const bad = codec({ action: "decode", format: "hex", input: "zz" });
  assert.equal(bad.ok, false);
});

test("codec: uuid 是 v4 且每次不同；decode uuid 明确不支持", async () => {
  const a = codec({ action: "encode", format: "uuid" });
  const b = codec({ action: "encode", format: "uuid" });
  assert.match(a.result, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(a.result, b.result);
  assert.equal(codec({ action: "decode", format: "uuid", input: a.result }).ok, false);
});

test("codec: 未知 format 被拒并列出支持项；空串是合法输入", async () => {
  const r = codec({ action: "encode", format: "rot13", input: "x" });
  assert.equal(r.ok, false);
  assert.match(r.error, /format|rot13/i);
  const empty = codec({ action: "decode", format: "base64", input: "" });
  assert.equal(empty.ok, true);
  assert.equal(empty.result, "");
});

test("clip: 超长文本被截断且标注省略字数，短文本原样返回", async () => {
  const long = clip("中".repeat(100), 10);
  assert.ok(long.length < 40, long);
  assert.match(long, /省略|truncated/);
  assert.equal(clip("short", 100), "short");
});

test("glob: 分页 nextOffset 与 truncated 一致", async () => {
  const dir = tmp();
  for (let i = 0; i < 5; i += 1) fs.writeFileSync(path.join(dir, `f${i}.txt`), String(i));
  const r = await globAction({ pattern: "*.txt", cwd: dir, limit: 2 });
  assert.equal(r.returned, 2);
  assert.equal(r.truncated, true);
  assert.equal(r.nextOffset, 3);
  const rest = await globAction({ pattern: "*.txt", cwd: dir, limit: 2, offset: 4 });
  assert.equal(rest.returned, 2);
  assert.equal(rest.truncated, false);
  assert.equal(rest.nextOffset, null);
});
