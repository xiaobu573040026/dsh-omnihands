// 发布自校验的纯函数（无副作用，可被测试直接 import）。
//
// 为什么单独一个文件：release.mjs 是「直接运行」的发版脚本，顶层就有
// `if (!TOKEN) process.exit(1)` —— 被 import 时会直接把测试进程干掉（实测踩过）。
// 把判据抽到这里，release.mjs 引用它，测试也引用它，两边同一个真相源。

/**
 * 判断一个 release 是否真的发完整了。
 * @param {{assets?: Array<{name?:string,size?:number,state?:string}>}} release GitHub release 对象
 * @param {string} tgz 期望的附件名
 * @returns {{ok: boolean, size?: number, reason?: string}}
 */
export function checkReleaseComplete(release, tgz) {
  const assets = (release && release.assets) || [];
  const found = assets.find((a) => a && a.name === tgz);
  if (!found) return { ok: false, reason: "release 上没有 " + tgz };
  if (!(Number(found.size) > 0)) return { ok: false, reason: tgz + " 大小为 0（未真正上传）" };
  if (found.state && found.state !== "uploaded") return { ok: false, reason: tgz + " state=" + found.state + "（仍在上传或已损坏）" };
  return { ok: true, size: Number(found.size) };
}
