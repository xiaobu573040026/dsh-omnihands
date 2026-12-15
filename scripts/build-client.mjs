// 把 lib/ui.css 内联进 lib/client.js。
//
// 为什么要有这一步：DSH 的 client 插件是运行期从 exports["./client"] 加载的单个
// ESM 文件，浏览器端没有文件系统，CSS 只能是字符串。源码里留一个 __OH_CSS__
// 占位符，构建时替换成 JSON 字符串 —— 这样 CSS 仍然是一个可以单独 diff 的文件。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cssPath = path.join(ROOT, "lib", "ui.css");
const srcPath = path.join(ROOT, "lib", "client.src.js");
const outPath = path.join(ROOT, "lib", "client.js");

const css = fs.readFileSync(cssPath, "utf8");
const source = fs.readFileSync(srcPath, "utf8");
if (!source.includes("__OH_CSS__")) throw new Error("client.src.js 里找不到 __OH_CSS__ 占位符");
const output = source.replace("__OH_CSS__", JSON.stringify(css));
fs.writeFileSync(outPath, output, "utf8");
const bytes = Buffer.byteLength(output);
console.log("client.js 已生成：" + bytes + " 字节（CSS " + Buffer.byteLength(css) + " 字节）");
