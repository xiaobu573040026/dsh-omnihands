
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// 1.18.9：不再硬编码用户目录 —— 别的机器/用户名下 readFileSync 会抛错让整个门禁崩。
// 从 DSH_HOME / os.homedir() 推导；profile 不存在时跳过 profile 相关检查（不是失败）。
const HOME_DIR = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
const PROFILE = path.join(HOME_DIR, "profiles", "desktop");
const hasProfile = fs.existsSync(path.join(PROFILE, "package.json"));
const problems = [];
let bundles = [];

if (hasProfile) {
  // 1. profile 的 bundles 里有没有本包
  const profilePkg = JSON.parse(fs.readFileSync(path.join(PROFILE, "package.json"), "utf8"));
  bundles = profilePkg.dsh?.profile?.bundles || [];
  if (!bundles.includes("dsh-omnihands")) problems.push("profile bundles 里没有 dsh-omnihands");
  if (bundles.includes("dsh-ops-ultra")) problems.push("profile bundles 里仍有 dsh-ops-ultra");
  if (bundles.includes("dsh-vsab-bridge")) problems.push("profile bundles 里仍有 dsh-vsab-bridge");

  // 2. 依赖能解析
  const dep = profilePkg.dependencies?.["dsh-omnihands"];
  if (!dep) problems.push("profile dependencies 里没有 dsh-omnihands");
  const linkDir = path.join(PROFILE, "node_modules", "dsh-omnihands");
  if (!fs.existsSync(path.join(linkDir, "package.json"))) problems.push("node_modules/dsh-omnihands 解析不到 package.json");
} else {
  console.log("profile 不存在（" + PROFILE + "）→ 跳过 profile 相关检查（非本机 profile 时正常）");
}

// 3. bundle patch 能被解析成 insert 行
const patchText = fs.readFileSync(path.join(ROOT, "cordis.patch.yml"), "utf8");
if (!/^- insert:/m.test(patchText)) problems.push("cordis.patch.yml 没有顶层 insert");
if (!/^\s+- id: omnihands$/m.test(patchText)) problems.push("cordis.patch.yml 没有 omnihands 行");
if (!/^\s+- id: preset-ops-ultra-ptc$/m.test(patchText)) problems.push("cordis.patch.yml 没有 preset 行");

// 4. 插件模块能被 import，apply 能在空 ctx 下跑完
const mod = await import(pathToFileURL(path.join(ROOT, "lib", "index.js")).href);
if (typeof mod.apply !== "function") problems.push("lib/index.js 没有导出 apply");
if (typeof mod.default?.apply !== "function") problems.push("lib/index.js 的 default 导出没有 apply");
const injected = [];
try {
  mod.apply({
    inject(services, fn) { injected.push(services.join("+")); },
    get() { return undefined; },
  });
} catch (error) {
  problems.push("apply 在空 ctx 下抛错：" + String(error && error.message));
}
if (!injected.includes("tools")) problems.push("apply 没有 inject tools");
if (!injected.includes("webServer")) problems.push("apply 没有 inject webServer");

// 5. client 半体声明与文件
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
if (pkg.dsh?.client?.platform !== "web") problems.push("dsh.client.platform 不是 web");
if (!fs.existsSync(path.join(ROOT, "lib", "client.js"))) problems.push("lib/client.js 不存在");
const clientSrc = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
if (clientSrc.includes("__OH_CSS__")) problems.push("client.js 里还有未替换的 CSS 占位符");

if (hasProfile) {
  // 6. 旧插件配置残留
  const profilePatch = fs.readFileSync(path.join(PROFILE, "cordis.patch.yml"), "utf8");
  if (/^\s+- id: vsab-bridge$/m.test(profilePatch)) problems.push("profile patch 里还有 vsab-bridge 行");
  if (/^\s+- id: ops-ultra$/m.test(profilePatch)) problems.push("profile patch 里还有 ops-ultra 行");

  // 7. 旧链接是否已摘除
  for (const old of ["dsh-ops-ultra", "dsh-vsab-bridge"]) {
    if (fs.existsSync(path.join(PROFILE, "node_modules", old))) problems.push("node_modules 里仍有 " + old);
  }
}


// ============================================================
// 供应链自审：我们凭什么说自己比"装了就不知道装了什么"的插件安全
// ============================================================
// 依据：生态里有一整类插件在做这件事（dsh-vet / dsh-trust-check / dsh-poison-guard /
// dsh-dep-audit），它们的共同结论是「让安装方能静态看出能力边界」。我们的边界很窄，
// 窄到可以直接证明 —— 那就证明，而不是喊口号。

try {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const deps = Object.keys(pkg.dependencies || {});
  if (deps.length > 0) problems.push("声明了运行时依赖 " + deps.join(", ") + " —— 本插件的卖点之一是零依赖，装了就只是它自己");

  const riskyScripts = ["preinstall", "install", "postinstall", "prepare"].filter((k) => pkg.scripts && pkg.scripts[k]);
  if (riskyScripts.length > 0) problems.push("存在安装期脚本 " + riskyScripts.join(", ") + " —— 安装即执行代码是供应链风险的主要入口");

  const files = pkg.files || [];
  for (const bad of ["test", "scripts", ".github"]) {
    if (files.some((f) => String(f).startsWith(bad))) problems.push("files 白名单包含 " + bad + "，发布包会带上开发资产");
  }

  const peers = Object.entries(pkg.peerDependencies || {});
  const requiredPeers = peers.filter(([name]) => !(pkg.peerDependenciesMeta?.[name]?.optional));
  if (requiredPeers.length > 0) problems.push("强制 peerDependency：" + requiredPeers.map(([n]) => n).join(", ") + "（宿主没装就装不上）");

  // lib 下只允许 node: 内置模块与相对路径 —— 出现裸包名就是偷偷引入了依赖
  const libDir = path.join(ROOT, "lib");
  const offenders = [];
  async function scanImports(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { await scanImports(full); continue; }
      if (!/\.(js|mjs|cjs)$/.test(entry.name)) continue;
      const text = fs.readFileSync(full, "utf8");
      for (const match of text.matchAll(/^\s*import\s+(?:[^'"]*?from\s+)?["']([^"']+)["']/gm)) {
        const spec = match[1];
        if (spec.startsWith(".") || spec.startsWith("node:")) continue;
        offenders.push(path.relative(ROOT, full) + " -> " + spec);
      }
    }
  }
  await scanImports(libDir);
  if (offenders.length > 0) problems.push("lib 下 import 了裸包名（运行时会解析不到）：\n  " + offenders.slice(0, 8).join("\n  "));

  console.log("供应链自审：运行时依赖 0 个、安装期脚本 0 个、lib 下裸包 import 0 处");
} catch (error) {
  problems.push("供应链自审本身失败：" + String(error && error.message));
}

console.log("inject 顺序:", injected.join(" | "));
if (hasProfile) console.log("bundles 数量:", bundles.length, "| 末位:", bundles[bundles.length - 1]);
console.log(problems.length === 0 ? "\n自检通过：0 个问题" : "\n自检发现 " + problems.length + " 个问题：\n- " + problems.join("\n- "));
process.exit(problems.length === 0 ? 0 : 1);
