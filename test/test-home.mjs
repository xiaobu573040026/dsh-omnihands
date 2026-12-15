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

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = path.join(HERE, ".test-home");
fs.rmSync(path.join(HOME, "omnihands"), { recursive: true, force: true });
fs.mkdirSync(HOME, { recursive: true });
process.env.DSH_HOME = HOME;
