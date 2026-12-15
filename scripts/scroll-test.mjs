// 布局自检：直接用 .preview.html（它已复刻宿主约束），注入断言脚本，读结论。
//
// 为什么不再单独搭一个页面：早先 .preview.html 用 .frame{height:100vh} 自己给高度，
// 于是「面板滚不动」在预览里看不出来（1.2.5 的事故）。现在预览本身就按官方
// AppFrame.module.css 复刻 centerCol(overflow:hidden) + mainPanel(flex:1)，
// 那就不该再维护第二套结构 —— 两套迟早分叉，而分叉的那一边会撒谎。
//
// 用法：node scripts/scroll-test.mjs  （需先 npm run build && node scripts/preview.mjs）
//      或 npm run check:layout（会先重建再自检）
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const preview = readFileSync(path.join(ROOT, ".preview.html"), "utf8");

if (!preview.includes('class="centerCol"')) {
  throw new Error(".preview.html 里没有 centerCol —— 预览没复刻宿主约束，这条自检会失去意义");
}
if (!preview.includes('class="mainPanel"')) {
  throw new Error(".preview.html 里没有 mainPanel —— 同上");
}

const probe = `
<pre id="selfcheck">running…</pre>
<script>
// 只测滚动机制，不测「切到能力页」：.preview.html 是静态 HTML（没有 React 事件系统），
// click() 不会切换视图。此前写过一版点击切换，结果量到的还是总览页 —— 会显得测过而其实没测。
// 机制判据与内容量无关：只要 view 有确定高度且 overflow:auto，内容多长都能滚。
function check(){
  const out = [];

  const root = document.querySelector(".oh-root");
  const view = document.querySelector(".oh2-view");
  const box  = document.querySelector(".centerCol");
  const el = document.getElementById("selfcheck");
  if (!root || !view || !box) { el.textContent = "FAIL: 找不到 .oh-root / .oh2-view / .centerCol"; return; }
  const rs = getComputedStyle(root), vs = getComputedStyle(view);
  const rootH = root.getBoundingClientRect().height;
  const viewH = view.getBoundingClientRect().height;
  const boxH  = box.getBoundingClientRect().height;
  out.push("container.height=" + Math.round(boxH));
  out.push("root.height=" + Math.round(rootH) + " display=" + rs.display + " overflowY=" + rs.overflowY);
  out.push("view.height=" + Math.round(viewH) + " overflowY=" + vs.overflowY);
  out.push("view.scrollHeight=" + view.scrollHeight + " clientHeight=" + view.clientHeight);
  // 三条判据：
  //  1) 根节点不能超出容器（超出就会被宿主 overflow:hidden 裁掉）
  //  2) 根节点不能被撑成内容高度（那就是高度链断了）
  //  3) 视图区自己要能滚（内容长于视口时 scrollHeight > clientHeight）
  // 「有界」的正确判据是**撑满容器**，不是「小于容器」——
  // 早先写成 rootH < boxH*0.98 把正确情况（447 == 447）判成了失败，
  // 那种判据会把真 bug 和正常布局一起报错，等于没判。
  const insideContainer = rootH <= boxH + 1;
  const bounded = rootH >= boxH - 4 && rootH <= boxH + 1;
  const scrollable = vs.overflowY === "auto" || vs.overflowY === "scroll";
  const overflows = view.scrollHeight > view.clientHeight + 1;
  out.push("insideContainer=" + insideContainer + " bounded=" + bounded + " scrollable=" + scrollable + " overflows=" + overflows);
  const pass = insideContainer && bounded && scrollable;
  out.push("RESULT=" + (pass ? "PASS" : "FAIL"));
  el.textContent = out.join("\\n");
}
setTimeout(check, 60);
</script>
`;
const page = preview.replace("</body>", probe + "\n</body>");
writeFileSync(path.join(ROOT, ".scroll-test.html"), page, "utf8");
console.log("已生成 .scroll-test.html（源：.preview.html，已确认含宿主约束）");
