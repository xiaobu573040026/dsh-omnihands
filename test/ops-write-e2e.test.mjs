// 写工具的真实执行路径端到端（2026-12-16，1.16.0）
//
// 缺口（1.15.0 覆盖率基线）：lib/ops/tools/* 写工具 8-35% —— 主测试只验证「注册 / 描述」，
// execute 的实现路径从没被主集跑过（test/legacy 另有 154 条，但不在覆盖率里）。
// 这里用临时目录把 ultra_write / ultra_pathop / ultra_replace / ultra_encoding 的
// 成功与拒绝路径跑一遍。所有写都落在 .tmp-write-e2e-* 里，跑完删除。
import "./test-home.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAction } from "../lib/ops/tools/files.js";
import { pathopAction } from "../lib/ops/tools/pathop.js";
import { replaceAction } from "../lib/ops/tools/replace.js";
import { encodingAction } from "../lib/ops/tools/encoding.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIR = fs.mkdtempSync(path.join(ROOT, ".tmp-write-e2e-"));
const sub = (name) => { const d = path.join(DIR, name); fs.mkdirSync(d, { recursive: true }); return d; };
test.after(() => { fs.rmSync(DIR, { recursive: true, force: true }); });

test("ultra_write: dryRun 不落盘；真写落盘；缺 path 结构化报错", () => {
  const d = sub("w1");
  const dry = writeAction({ cwd: d, path: "a.txt", content: "hello", dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.wrote, 0);
  assert.equal(dry.files[0].dryRun, true);
  assert.equal(fs.existsSync(path.join(d, "a.txt")), false);
  const real = writeAction({ cwd: d, path: "a.txt", content: "hello" });
  assert.equal(real.ok, true);
  assert.equal(real.wrote, 1);
  assert.equal(fs.readFileSync(path.join(d, "a.txt"), "utf8"), "hello");
  const missing = writeAction({ cwd: d });
  assert.equal(missing.ok, false);
  assert.match(missing.reason, /path/);
});

test("ultra_write: edits 唯一替换成功；find 不存在 → 整批失败且不写半截", () => {
  const d = sub("w2");
  writeAction({ cwd: d, path: "b.txt", content: "x=1\ny=2\n" });
  const ok = writeAction({ cwd: d, path: "b.txt", edits: [{ find: "y=2", replace: "y=3" }] });
  assert.equal(ok.ok, true);
  assert.equal(fs.readFileSync(path.join(d, "b.txt"), "utf8"), "x=1\ny=3\n");
  const bad = writeAction({ cwd: d, path: "b.txt", edits: [{ find: "nope", replace: "z" }] });
  assert.equal(bad.ok, false);
  assert.equal(bad.files[0].ok, false);
  assert.match(String(bad.files[0].reason), /find 不存在/);
  assert.equal(fs.readFileSync(path.join(d, "b.txt"), "utf8"), "x=1\ny=3\n");
});

test("ultra_write: expectedRevision 不匹配 / absent 已存在 → 拒绝，磁盘不变", () => {
  const d = sub("w3");
  writeAction({ cwd: d, path: "c.txt", content: "v1" });
  const cur = writeAction({ cwd: d, path: "c.txt", content: "v1", dryRun: true }).files[0].revisionBefore;
  assert.ok(typeof cur === "string" && cur.length > 0, "revisionBefore 应为非空字符串");
  const bad = writeAction({ cwd: d, path: "c.txt", content: "v2", expectedRevision: "deadbeef" });
  assert.equal(bad.ok, false);
  assert.match(String(bad.files[0].reason), /revision 不匹配/);
  assert.equal(fs.readFileSync(path.join(d, "c.txt"), "utf8"), "v1");
  const absent = writeAction({ cwd: d, path: "c.txt", content: "v2", expectedRevision: "absent" });
  assert.equal(absent.ok, false);
  assert.equal(fs.readFileSync(path.join(d, "c.txt"), "utf8"), "v1");
  const good = writeAction({ cwd: d, path: "c.txt", content: "v2", expectedRevision: cur });
  assert.equal(good.ok, true);
  assert.equal(fs.readFileSync(path.join(d, "c.txt"), "utf8"), "v2");
});

test("ultra_pathop: copy dryRun 不落盘；真 copy 落盘；目录 remove 需 recursive", () => {
  const d = sub("w4");
  fs.writeFileSync(path.join(d, "s.txt"), "s");
  const dry = pathopAction({ cwd: d, action: "copy", paths: ["s.txt"], to: "sc.txt", dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(fs.existsSync(path.join(d, "sc.txt")), false);
  const real = pathopAction({ cwd: d, action: "copy", paths: ["s.txt"], to: "sc.txt" });
  assert.equal(real.ok, true);
  assert.equal(real.succeeded, 1);
  assert.equal(fs.readFileSync(path.join(d, "sc.txt"), "utf8"), "s");
  fs.mkdirSync(path.join(d, "dv"));
  const norec = pathopAction({ cwd: d, action: "remove", paths: ["dv"] });
  assert.equal(norec.ok, false);
  assert.match(String(norec.results[0].reason), /recursive/);
  const rec = pathopAction({ cwd: d, action: "remove", paths: ["dv"], recursive: true });
  assert.equal(rec.ok, true);
  assert.equal(fs.existsSync(path.join(d, "dv")), false);
});

test("ultra_replace: 默认 dryRun 只预览（wrote:false）；dryRun:false 才写", async () => {
  const d = sub("w5");
  fs.writeFileSync(path.join(d, "r.txt"), "foo bar foo baz\n");
  const dry = await replaceAction({ cwd: d, pattern: "foo", replacement: "FOO", path: "r.txt" });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.replacements, 2);
  assert.equal(dry.wrote, false);
  assert.equal(fs.readFileSync(path.join(d, "r.txt"), "utf8"), "foo bar foo baz\n");
  const real = await replaceAction({ cwd: d, pattern: "foo", replacement: "FOO", path: "r.txt", dryRun: false });
  assert.equal(real.ok, true);
  assert.equal(real.wrote, true);
  assert.equal(fs.readFileSync(path.join(d, "r.txt"), "utf8"), "FOO bar FOO baz\n");
});

test("ultra_encoding: convert 未带 confirm → applied:false 不写盘；confirm:true 才写", () => {
  const d = sub("w6");
  const f = path.join(d, "e.txt");
  fs.writeFileSync(f, "a\r\nb\r\n");
  const ins = encodingAction({ cwd: d, action: "inspect", path: "e.txt" });
  assert.equal(ins.ok, true);
  const noConfirm = encodingAction({ cwd: d, action: "convert", path: "e.txt", to: "lf" });
  assert.equal(noConfirm.applied, false);
  assert.equal(fs.readFileSync(f, "utf8"), "a\r\nb\r\n");
  const yes = encodingAction({ cwd: d, action: "convert", path: "e.txt", to: "lf", confirm: true });
  assert.equal(yes.applied, true);
  assert.equal(fs.readFileSync(f, "utf8"), "a\nb\n");
});
