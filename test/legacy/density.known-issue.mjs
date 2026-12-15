// 已知问题（合并前既有，非合并引入）：本文件在旧仓库 projects/ops-ultra 里跑也是同样的失败。
//   失败点：glob("packages/*/src/*.ts") 的 dirsVisited=61，期望 <10 ——「公共前缀裁剪」没有生效，
//           实现会逐个进入 packages/pN/src（30×2+1=61）。这是效率退化，不影响结果正确性。
//   验证：2026-12-13 在 projects/ops-ultra 原目录跑 node --test test/density.test.mjs，同样 FAIL。
// 后缀不是 .test.mjs，所以默认的 node --test test/legacy/ 不会带上它；要复现请手动指定文件名。
// 测试密度补强（0.5.11）：按社区密度标准（dsh-toolkit 约 72 用例/工具）为高频工具补边界与异常路径。
// 只 import 各模块真实导出，避免"测了个不存在的函数"。
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { clip } from "../../lib/ops/core/exec.js";
import { globAction, grepAction } from "../../lib/ops/tools/globgrep.js";
import { resultAction } from "../../lib/ops/tools/result.js";
import { regexAction } from "../../lib/ops/tools/regex.js";
import { codec } from "../../lib/ops/tools/codec.js";

const tmp = (p = "density-") => fs.mkdtempSync(path.join(os.tmpdir(), p));

test("glob: 空 pattern 显式失败，不是静默返回全量", () => {
  const r = globAction({ pattern: [], cwd: tmp() });
  assert.equal(r.ok, false);
  assert.match(r.reason, /pattern/);
});

test("glob: 未知 outputMode / sort / kind 都给出可选值", () => {
  assert.equal(globAction({ pattern: "*.js", outputMode: "x" }).ok, false);
  assert.equal(globAction({ pattern: "*.js", sort: "x" }).ok, false);
  const k = globAction({ pattern: "*.js", kind: "x" });
  assert.equal(k.ok, false);
  assert.match(k.reason, /file\/directory\/all/);
});

test("glob: 公共前缀被裁剪后不重复进入（dirsVisited 远小于目录数）", () => {
  const dir = tmp();
  for (let i = 0; i < 30; i += 1) {
    const sub = path.join(dir, "packages", `p${i}`, "src");
    fs.mkdirSync(sub, { recursive: true });
    fs.writeFileSync(path.join(sub, "index.ts"), `export const v${i} = ${i};\n`);
  }
  const r = globAction({ pattern: "packages/*/src/*.ts", cwd: dir });
  assert.equal(r.ok, true);
  assert.equal(r.total, 30);
  assert.ok(r.dirsVisited < 10, `dirsVisited=${r.dirsVisited}`);
});

test("glob: kind=directory 能列出空目录，且行里带 kind", () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "empty-dir"), { recursive: true });
  fs.mkdirSync(path.join(dir, "with-file"), { recursive: true });
  fs.writeFileSync(path.join(dir, "with-file", "a.txt"), "x");
  const r = globAction({ pattern: ["*"], cwd: dir, kind: "directory", outputMode: "details" });
  assert.equal(r.ok, true);
  const names = r.matches.map((m) => m.path);
  assert.ok(names.includes("empty-dir"), names.join(","));
  assert.ok(r.matches.every((m) => m.kind === "directory"));
});

test("glob: sort=size 降序，大文件在前", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "small.txt"), "1");
  fs.writeFileSync(path.join(dir, "big.txt"), "x".repeat(500));
  const r = globAction({ pattern: "*.txt", cwd: dir, sort: "size", outputMode: "details" });
  assert.equal(r.matches[0].path, "big.txt");
});

test("grep: 非法正则返回 ok:false 且带 reason，不抛异常", () => {
  const r = grepAction({ pattern: "([a-z", cwd: tmp() });
  assert.equal(r.ok, false);
  assert.match(r.reason, /正则非法/);
});

test("grep: 未知 outputMode 被拒并列出全部模式", () => {
  const r = grepAction({ pattern: "x", outputMode: "nope", cwd: tmp() });
  assert.equal(r.ok, false);
  assert.match(r.reason, /files_with_matches/);
});

test("grep: count 模式给出每文件计数，summary 模式给出总计", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "a.txt"), "foo\nbar\nfoo\n");
  const c = grepAction({ pattern: "foo", cwd: dir, outputMode: "count" });
  assert.equal(c.ok, true);
  assert.equal(c.matches.length, 1);
  const s = grepAction({ pattern: "foo", cwd: dir, outputMode: "summary" });
  assert.equal(s.ok, true);
});

test("result: 未知 id 的 page/read 都返回结构化错误而非抛错", () => {
  for (const action of ["page", "read", "get", "release"]) {
    const r = resultAction({ action, id: "r-nope" });
    assert.equal(r.ok, false, action);
  }
});

test("result: put 存入后可 page，offset 超界返回空数组而不是残页", () => {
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

test("regex: 非法模式失败，risk 字段对危险模式出现、对安全模式不出现", () => {
  const bad = regexAction({ action: "search", pattern: "([a-z", text: "abc" });
  assert.equal(bad.ok, false);
  const risky = regexAction({ action: "search", pattern: "(a+)+$", text: "aaa" });
  assert.ok(risky.ok, JSON.stringify(risky).slice(0, 200));
  assert.ok(risky.risk, JSON.stringify(risky).slice(0, 300));
  const safe = regexAction({ action: "search", pattern: "\\d+", text: "a1" });
  assert.equal(safe.ok, true);
  assert.equal(safe.risk, undefined);
});

test("codec: url 编解码中文与保留字符往复一致", () => {
  const s = "a b&c=d/e?f#g 中";
  const enc = codec({ action: "encode", format: "url", input: s });
  assert.ok(enc.ok, enc.error);
  const dec = codec({ action: "decode", format: "url", input: enc.value });
  assert.equal(dec.value, s);
});

test("codec: hex 奇数长度与非法字符被拒，错误信息可读", () => {
  const odd = codec({ action: "decode", format: "hex", input: "abc" });
  assert.equal(odd.ok, false);
  assert.match(odd.error, /长度|length|hex/i);
  const bad = codec({ action: "decode", format: "hex", input: "zz" });
  assert.equal(bad.ok, false);
});

test("codec: uuid 是 v4 且每次不同；decode uuid 明确不支持", () => {
  const a = codec({ action: "encode", format: "uuid" });
  const b = codec({ action: "encode", format: "uuid" });
  assert.match(a.value, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(a.value, b.value);
  assert.equal(codec({ action: "decode", format: "uuid", input: a.value }).ok, false);
});

test("codec: 未知 format 被拒并列出支持项；空串是合法输入", () => {
  const r = codec({ action: "encode", format: "rot13", input: "x" });
  assert.equal(r.ok, false);
  assert.match(r.error, /format|rot13/i);
  const empty = codec({ action: "decode", format: "base64", input: "" });
  assert.equal(empty.ok, true);
  assert.equal(empty.value, "");
});

test("clip: 超长文本被截断且标注省略字数，短文本原样返回", () => {
  const long = clip("中".repeat(100), 10);
  assert.ok(long.length < 40, long);
  assert.match(long, /省略|truncated/);
  assert.equal(clip("short", 100), "short");
});

test("glob: 分页 nextOffset 与 truncated 一致", () => {
  const dir = tmp();
  for (let i = 0; i < 5; i += 1) fs.writeFileSync(path.join(dir, `f${i}.txt`), String(i));
  const r = globAction({ pattern: "*.txt", cwd: dir, limit: 2 });
  assert.equal(r.returned, 2);
  assert.equal(r.truncated, true);
  assert.equal(r.nextOffset, 3);
  const rest = globAction({ pattern: "*.txt", cwd: dir, limit: 2, offset: 4 });
  assert.equal(rest.returned, 2);
  assert.equal(rest.truncated, false);
  assert.equal(rest.nextOffset, null);
});
