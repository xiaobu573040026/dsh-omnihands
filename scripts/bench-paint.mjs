// 布局 / paint 基线：用无头 Edge 加载 .preview.html（已复刻宿主布局约束），
// 读 Performance API 的 paint 条目 + 一次强制 layout 的耗时。
//
// 为什么补这个：1.10.0 的 bench:react 是 jsdom —— 没有布局引擎、没有 paint。
// 这一条补上「浏览器真的排版/绘制这棵树」的成本。
// 用法：node scripts/preview.mjs && node scripts/bench-paint.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const previewPath = path.join(ROOT, ".preview.html");
if (!existsSync(previewPath)) {
  console.error("缺 .preview.html —— 先跑 node scripts/preview.mjs");
  process.exit(1);
}
const preview = readFileSync(previewPath, "utf8");

const probe = [
  '<pre id="bench">running…</pre>',
  "<script>",
  "(function(){",
  "  function collect(){",
  "    var nav = performance.getEntriesByType('navigation')[0] || {};",
  "    var paints = performance.getEntriesByType('paint');",
  "    var out = [];",
  "    out.push('dcl=' + Math.round(nav.domContentLoadedEventEnd || 0) + 'ms');",
  "    out.push('load=' + Math.round(nav.loadEventEnd || 0) + 'ms');",
  "    out.push('domComplete=' + Math.round(nav.domComplete || 0) + 'ms');",
  "    for (var i = 0; i < paints.length; i++) out.push(paints[i].name + '=' + Math.round(paints[i].startTime) + 'ms');",
  "    var t0 = performance.now();",
  "    document.body.style.padding = '1px';  // 先弄脏 layout，否则读到的是缓存（0.00ms）",
  "    var h = document.body.offsetHeight;",
  "    var t1 = performance.now();",
  "    out.push('dirtyLayout=' + (t1 - t0).toFixed(2) + 'ms');",
  "    out.push('bodyHeight=' + h);",
  "    out.push('nodes=' + document.querySelectorAll('*').length);",
  "    out.push('htmlKB=' + (document.documentElement.outerHTML.length / 1024).toFixed(1));",
  "    out.push('paintEntries=' + paints.length);",
  "    document.getElementById('bench').textContent = 'RESULT\\n' + out.join('\\n');",
  "  }",
  "  var rafFrames = 0;",
  "  function tick(){ rafFrames += 1; if (rafFrames < 3) requestAnimationFrame(tick); }",
  "  requestAnimationFrame(tick);",
  "  function collect2(){",
  "    var el = document.getElementById('bench');",
  "    el.textContent = el.textContent + '\\nrafFrames=' + rafFrames;",
  "  }",
  "  if (document.readyState === 'complete') setTimeout(function(){ collect(); setTimeout(collect2, 100); }, 50);",
  "  else window.addEventListener('load', function(){ setTimeout(function(){ collect(); setTimeout(collect2, 100); }, 50); });",
  "})();",
  "</script>",
].join("\n");

const page = preview.replace("</body>", probe + "\n</body>");
const outPath = path.join(ROOT, ".paint-test.html");
writeFileSync(outPath, page, "utf8");

const candidates = [
  process.env.OMNIHANDS_EDGE,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
const exe = candidates.find((c) => existsSync(c));
if (!exe) { console.error("找不到 Edge/Chrome —— 可设 OMNIHANDS_EDGE 指定"); process.exit(1); }

let dom = "";
try {
  dom = execFileSync(exe, ["--headless=new", "--disable-gpu", "--no-sandbox", "--dump-dom", "--virtual-time-budget=4000", "file:///" + outPath.replace(/\\/g, "/")], { encoding: "utf8", timeout: 90000, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
} catch (e) {
  console.error("无头浏览器失败:", String(e && e.message).slice(0, 300));
  process.exit(2);
}

const m = dom.match(/<pre id="bench">([\s\S]*?)<\/pre>/);
if (!m) { console.error("没找到 #bench 输出 —— dump-dom 里没有它"); process.exit(3); }
const text = m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
console.log("浏览器:", path.basename(exe));
console.log(text.trim());
