// 生成控制面板的静态预览（.preview.html）。
//
// 为什么要有这个：面板是运行期加载的 client 模块，只有 DSH 重启后才会出现在侧边栏里。
// 改 UI 的人（以及验收的人）不该为了看一眼颜色去重启整个宿主。
//
// 做法：写一个极小的 hooks 运行时（useState/useEffect/useMemo/...），用 mock 的 React
// 跑真实的 lib/client.js，把元素树渲染成 HTML，再注入真实的 lib/ui.css。
// 所以 DOM 结构与类名与实际面板一致；差异只在交互（静态页里点开关不会真的写状态）。
//
// 局限：不是真浏览器。没有布局引擎，也没有 :hover / @media 求值 —— 视觉效果以 DSH 里为准。
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const { TOOLS } = await import(pathToFileURL(path.join(ROOT, "lib", "ops", "index.js")).href);
const { OPS_TOOL_META, OPS_GROUPS, VSCODE_GROUPS, VSCODE_TOOL_META, riskOf, riskLabel, trifectaOf } = await import(pathToFileURL(path.join(ROOT, "lib", "catalog.js")).href);

// ---------------- 与 lib/bridge.js 的 snapshot() 同形的数据 ----------------
const STATS = {
  ultra_sh: { calls: 42, errors: 3, lastAt: Date.now() - 3600_000 },
  ultra_write: { calls: 118, errors: 0, lastAt: Date.now() - 600_000 },
  ultra_grep: { calls: 96, errors: 1, lastAt: Date.now() - 120_000 },
  ultra_files: { calls: 61, errors: 0, lastAt: Date.now() - 300_000 },
  "vscode_get_diagnostics": { calls: 24, errors: 0, lastAt: Date.now() - 900_000 },
  "vscode_replace_symbol_body": { calls: 7, errors: 0, lastAt: Date.now() - 1_800_000 },
};
const row = (name, title, description, group, danger, kind, enabled) => {
  const risk = riskOf(name, { danger, kind });
  return {
    name, title, description, danger, group, kind, enabled, registered: true,
    stats: STATS[name] || { calls: 0, errors: 0, lastAt: 0 },
    hints: risk.hints, trifecta: risk.trifecta, riskLabel: riskLabel(risk),
  };
};
const opsGroups = OPS_GROUPS.map((g) => ({
  ...g, enabled: true,
  tools: TOOLS.filter((t) => (OPS_TOOL_META[t.name]?.group || "fs") === g.id)
    .map((t) => row(t.name, OPS_TOOL_META[t.name]?.title || t.name, t.description, g.id, OPS_TOOL_META[t.name]?.danger === true, "ops", true)),
}));
const vscodeGroups = VSCODE_GROUPS.map((g) => ({
  ...g, enabled: g.id !== "collaborate",
  tools: Object.entries(VSCODE_TOOL_META).filter(([, m]) => m.group === g.id)
    .map(([name, m]) => row("vscode_" + name, m.title, "VS Code 语义层工具（预览占位描述；真实描述来自扩展的 tools/list）。", g.id, m.danger, "vscode", g.id !== "collaborate")),
}));
const all = [...opsGroups, ...vscodeGroups].flatMap((g) => g.tools);
const snapshot = {
  version: 1, plugin: "dsh-omnihands",
  statePath: "C:/Users/<you>/.dsh/omnihands/state.json",
  stateDir: "C:/Users/<you>/.dsh/omnihands",
  counts: { total: all.length, enabled: all.filter((t) => t.enabled).length, ops: TOOLS.length, vscode: vscodeGroups.flatMap((g) => g.tools).length, registered: all.length },
  surfaces: [
    { id: "ops", label: "本地手脚", sub: "OPS Ultra · " + TOOLS.length + " 个工具", groups: opsGroups },
    { id: "vscode", label: "编辑器语义层", sub: "VS Code Bridge · " + vscodeGroups.flatMap((g) => g.tools).length + " 个工具", groups: vscodeGroups },
  ],
  vscode: { state: "connected", serverInfo: { name: "vscode-agent-bridge", version: "0.7.0" }, toolCount: vscodeGroups.flatMap((g) => g.tools).length, toolsFetchedAt: Date.now(), workspace: "C:/Users/<you>/project", spawnMode: "on-demand", pid: 12345, lastError: "", stderrTail: [], enabled: true, autoLaunch: true },
  ui: { theme: "auto", density: "comfortable" },
};
snapshot.recent = [
  { seq: 118, at: Date.now() - 12000, tool: "ultra_write", kind: "ops", args: "path: lib/client.js; edits: [{find: \"oh-\"…]", ok: true, ms: 41, legs: [] },
  { seq: 117.5, at: Date.now() - 30000, tool: "bash", kind: "core", args: "—", ok: true, ms: 0, legs: ["readsPrivate", "seesUntrusted", "canExfiltrate"] },
  { seq: 117, at: Date.now() - 48000, tool: "ultra_grep", kind: "ops", args: "pattern: \"tools.register(\"; outputMode: \"content\"", ok: true, ms: 320, legs: ["readsPrivate"] },
  { seq: 116, at: Date.now() - 96000, tool: "ultra_http", kind: "ops", args: "url: https://api.github.com/zen; method: GET", ok: true, ms: 512, legs: ["seesUntrusted", "canExfiltrate"] },
  { seq: 115, at: Date.now() - 132000, tool: "vscode_get_diagnostics", kind: "vscode", args: "filePaths: [lib/index.js]", ok: false, ms: 90120, legs: ["readsPrivate"] },
  { seq: 114, at: Date.now() - 180000, tool: "ultra_stat", kind: "ops", args: "paths: [\"lib/ops/index.js\"]", ok: true, ms: 3, legs: ["readsPrivate"] },
];
snapshot.history = { total: 5, failed: 1, capacity: 200, seq: 118 };
snapshot.risk = {
  trifecta: trifectaOf(all),
  taint: { active: true, at: Date.now(), tools: ["ultra_http", "ultra_doc"] },
  counts: {
    readOnly: all.filter((t) => t.hints?.readOnlyHint).length,
    destructive: all.filter((t) => t.hints?.destructiveHint).length,
    openWorld: all.filter((t) => t.hints?.openWorldHint).length,
  },
};

// ---------------- 极简 hooks 运行时 ----------------
let inst = null;
const microtask = () => new Promise((r) => setImmediate(r));

const react = {
  createElement: (type, props, ...children) => {
    const merged = Object.assign({}, props || {});
    if (children.length > 0) merged.children = children.flat();
    return { type, props: merged };
  },
  useState(initial) {
    const i = inst.idx++;
    if (!(i in inst.slots)) inst.slots[i] = typeof initial === "function" ? initial() : initial;
    const set = (next) => {
      const value = typeof next === "function" ? next(inst.slots[i]) : next;
      if (!Object.is(value, inst.slots[i])) { inst.slots[i] = value; inst.dirty = true; }
    };
    return [inst.slots[i], set];
  },
  useEffect(fn) {
    const i = inst.idx++;
    if (!inst.effectsRun.has(i)) { inst.effectsRun.add(i); inst.effects.push(fn); }
    return undefined;
  },
  useMemo(fn) { inst.idx++; return fn(); },
  useCallback(fn) { inst.idx++; return fn; },
  useRef(v) {
    const i = inst.idx++;
    if (!(i in inst.slots)) inst.slots[i] = { current: v === undefined ? null : v };
    return inst.slots[i];
  },
  Children: { toArray: (c) => { const out = []; const walk = (x) => { if (x == null || x === false) return; if (Array.isArray(x)) { x.forEach(walk); return; } out.push(x); }; walk(c); return out; } },
  isValidElement: (x) => x != null && typeof x === "object" && "type" in x,
  Fragment: "Fragment",
};
const jsxRuntime = {
  jsx: (type, props) => ({ type, props: Object.assign({}, props || {}) }),
  jsxs: (type, props) => ({ type, props: Object.assign({}, props || {}) }),
};

// ---------------- 跑真实的 client.js ----------------
const source = readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
const styles = [];
const listeners = new Map();
globalThis.window = {
  __ModuleLoader__: { load: (e) => { globalThis.__entry = e; } },
  addEventListener: (type, fn) => { listeners.set(type, fn); return () => listeners.delete(type); },
  removeEventListener: (type) => listeners.delete(type),
  matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = { baseURI: "http://127.0.0.1/", querySelector: () => null, createElement: () => ({ dataset: {}, textContent: "" }), head: { appendChild: (el) => styles.push(el) } };
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
globalThis.setTimeout = () => 0;
globalThis.clearTimeout = () => {};
globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, value: snapshot }) });

const requireMock = (id) => {
  if (id === "react") return react;
  if (id === "react/jsx-runtime") return jsxRuntime;
  if (id === "react-dom") return {};
  throw new Error("未知 require: " + id);
};
const moduleObj = { exports: {} };
new Function("window", "document", "module", "exports", "require", source)(globalThis.window, globalThis.document, moduleObj, moduleObj.exports, requireMock);
const built = globalThis.__entry.factory(requireMock);

let mainComponent = null;
built.apply({
  slots: { inject: (_n, fn) => fn(), register: (opts, component) => { if (opts.name === "main") mainComponent = component; return () => {}; } },
  get: () => undefined,
});
if (!mainComponent) { console.error("没抓到 main slot 组件"); process.exit(1); }

// 在受控环境里展开整棵元素树：函数组件此刻才真正执行，hooks 才会落到 inst 上。
function expand(node) {
  if (node == null || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.flatMap(expand);
  const { type, props = {} } = node;
  if (typeof type === "function") return expand(type(props));
  return { type, props: Object.assign({}, props, { children: expand(props.children) }), children: [] };
}

async function mount(component, props) {
  inst = { idx: 0, slots: [], effects: [], effectsRun: new Set(), dirty: true };
  let tree = null;
  for (let pass = 0; pass < 40; pass += 1) {
    inst.dirty = false;
    inst.idx = 0;
    tree = expand(component(props));
    const pending = inst.effects.splice(0);
    for (const fn of pending) { try { fn(); } catch (err) { console.error("effect 抛错:", String(err && err.message)); } }
    await microtask();
    await microtask();
    if (!inst.dirty) break;
  }
  return tree;
}

// ---------------- 元素树 -> HTML ----------------
const ATTR = { className: "class", htmlFor: "for", tabIndex: "tabindex", colSpan: "colspan", strokeWidth: "stroke-width", strokeLinecap: "stroke-linecap", strokeLinejoin: "stroke-linejoin", viewBox: "viewBox", fillRule: "fill-rule", clipRule: "clip-rule" };
const SKIP = new Set(["key", "ref", "children", "dangerouslySetInnerHTML"]);
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ESC[c]);
const VOID = new Set(["input", "img", "br", "hr", "meta", "link", "circle", "path", "rect", "ellipse", "line", "polyline", "polygon"]);

function render(node) {
  if (node == null || node === false || node === true) return "";
  if (typeof node === "string" || typeof node === "number") return esc(node);
  if (Array.isArray(node)) return node.map(render).join("");
  const { type, props = {}, children = [] } = node;
  if (typeof type === "function") return render(type(Object.assign({}, props, { children })));
  const attrs = Object.entries(props)
    .filter(([k, v]) => !SKIP.has(k) && !k.startsWith("on") && v != null && v !== false && typeof v !== "function" && typeof v !== "object")
    .map(([k, v]) => { const n = ATTR[k] || k; return v === true ? " " + n : " " + n + '="' + esc(v) + '"'; })
    .join("");
  const style = props.style && typeof props.style === "object"
    ? ' style="' + esc(Object.entries(props.style).map(([k, v]) => k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()) + ":" + v).join(";")) + '"'
    : "";
  const kids = render(props.children !== undefined ? props.children : children);
  return VOID.has(type) ? "<" + type + attrs + style + ">" : "<" + type + attrs + style + ">" + kids + "</" + type + ">";
}

for (const theme of ["auto", "dark"]) {
  const snap = { ...snapshot, ui: { ...snapshot.ui, theme } };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, value: snap }) });
  const tree = await mount(mainComponent, { expandAll: true });
  const html = render(tree);
  if (process.env.DEBUG_PREVIEW) {
    console.log("tree.type=", tree && tree.type, "children=", tree && Array.isArray(tree.props && tree.props.children) ? "array(" + tree.props.children.length + ")" : typeof (tree && tree.props && tree.props.children));
    const page = tree && tree.props && tree.props.children ? tree.props.children[0] : null;
    console.log("page.type=", page && page.type);
    const kids = page && page.props && page.props.children;
    console.log("page children:", Array.isArray(kids) ? kids.map((k) => (k && k.type) || typeof k).join(", ") : typeof kids);
    const body = Array.isArray(kids) ? kids.find((k) => k && k.props && k.props.className === "oh-body") : null;
    console.log("body 找到:", !!body, "| body children:", body && Array.isArray(body.props.children) ? body.props.children.length : typeof (body && body.props.children));
  }
  const counts = {
    views: (html.match(/class="oh2-tab"/g) || []).length,
    cards: (html.match(/class="oh2-card"/g) || []).length,
    kpi: (html.match(/class="oh2-kpi"/g) || []).length,
    pills: (html.match(/class="oh2-pill"/g) || []).length,
    rows: (html.match(/class="oh2-row"/g) || []).length,
    switches: (html.match(/class="oh-switch"/g) || []).length,
  };
  console.log(theme + "：视图 " + counts.views + " | 卡片 " + counts.cards + " | KPI " + counts.kpi + " | 状态药丸 " + counts.pills + " | 行 " + counts.rows + " | 开关 " + counts.switches);
  if (theme === "auto") {
    const page = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>OmniHands 控制面板 · 静态预览</title>
<style>
  html, body { margin: 0; }
  body { font-family: ui-sans-serif, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif; background: #ececef; }
  /* 复刻 DSH AppFrame 的真实约束（照 packages/client/ui-layout/AppFrame.module.css）：
     .centerCol 是 overflow:hidden，.mainPanel 是 flex:1 的 flex 列。
     早先这里写 .frame{height:100vh} —— **替被测对象把高度条件补上了**，
     于是「面板滚不动」这种布局错误在预览里完全看不出来（1.2.5 的教训）。 */
  .centerCol { display: flex; flex-direction: column; overflow: hidden;
               max-width: 460px; height: calc(100vh - 40px); margin: 12px auto 0;
               background: #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.06); }
  .mainPanel { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
  .banner { position: fixed; left: 12px; bottom: 12px; z-index: 9; font-size: 11.5px; color: #5b6470;
            background: #fff; border: 1px solid #e3e5e9; border-radius: 999px; padding: 6px 12px; }
  @media (prefers-color-scheme: dark) {
    body { background: #0c0c0e; }
    .centerCol { box-shadow: 0 0 0 1px rgba(255,255,255,.08); }
    .banner { background: #1a1a1d; color: #8b949e; border-color: #2a2a2e; }
  }
</style>
<style>${readFileSync(path.join(ROOT, "lib", "ui.css"), "utf8")}</style>
</head><body>
<div class="centerCol"><div class="mainPanel">${html}</div></div>
<div class="banner">静态预览 · 已复刻宿主布局约束（centerCol overflow:hidden + mainPanel flex）· 布局验证请用 npm run check:layout</div>
</body></html>`;
    writeFileSync(path.join(ROOT, ".preview.html"), page, "utf8");
    console.log("\n已生成 .preview.html：" + Buffer.byteLength(page) + " 字节");
  }
}
