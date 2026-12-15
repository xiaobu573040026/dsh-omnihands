// 测试隔离：把插件的状态根指到包内临时目录，别读用户真实状态。
//
// 为什么需要（2026-12-13 实测事故）：state.js 的状态路径来自 DSH_HOME（默认 ~/.dsh），
// 于是单测会读到**用户当前会话的开关**。用户在面板里按了一下「只读」，`npm test`
// 立刻从 44/44 变成 4 红 —— 红的是测试对环境的依赖，不是代码回归。
//
// ESM 的 import 按源码顺序求值，本文件必须是测试文件的第一条 import。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// 2026-12-16（1.17.1）：并发竞态修复。
// 原来每次 import 都 rmSync(".test-home/omnihands") + mkdirSync —— node --test 默认并发跑
// 多个测试文件，两个进程同时删/建同一个目录，Windows 上偶发 EPERM → 整个文件 fail。
// （1.17.0 一次 coverage fail 1；5 次复现里 2 次都是它，见 RESEARCH 第 29 节）
// 改：每个测试进程 mkdtemp 一个独立 HOME，各删各的，不共享目录。
const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = path.join(HERE, ".test-home");
fs.mkdirSync(BASE, { recursive: true });
const HOME = fs.mkdtempSync(path.join(BASE, "home-"));
process.env.DSH_HOME = HOME;
process.on("exit", () => { try { fs.rmSync(HOME, { recursive: true, force: true }); } catch { /* ignore */ } });
