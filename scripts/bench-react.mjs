// 真实 React 渲染基线（本机无 react 时也能跑，只要装了这三个包）：
//   cd work/tmp/react-bench && npm i react react-dom jsdom
//   node scripts/bench-react.mjs
//
// 为什么不放 node_modules：项目是零运行时依赖的插件。
// 这段测的是「面板渲染」—— 之前只能用 mock hooks 的 preview.mjs 看静态 HTML，
// 服务端数据路径（snapshot/parse/筛选）已有 bench-ui。这里补上 React 这一层。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BENCH_DIR = process.env.OMNIHANDS_REACT_BENCH || path.join(ROOT, "..", "..", "work", "tmp", "react-bench");
const req = createRequire(path.join(BENCH_DIR, "package.json"));

let React, createRoot, JSDOM;
try {
  React = req("react");
  createRoot = req("react-dom/client").createRoot;
  JSDOM = req("jsdom").JSDOM;
} catch (e) {
  console.error("缺少 react / react-dom / jsdom。先跑：cd " + BENCH_DIR + " && npm i react react-dom jsdom");
  console.error(String(e && e.message));
  process.exit(1);
}
console.log("react", React.version);

// --- snapshot：走真实 bridge handler ---
const HOME = path.join(BENCH_DIR, "home");
fs.mkdirSync(HOME, { recursive: true });
process.env.DSH_HOME = HOME;
const { makeRoutes } = await import(pathToFileURL(path.join(ROOT, "lib", "bridge.js")).href);
const { readState, patchState, STATE_PATH, STATE_DIR } = await import(pathToFileURL(path.join(ROOT, "lib", "state.js")).href);
const { OPS_TOOL_META, OPS_GROUPS, VSCODE_GROUPS, VSCODE_TOOL_META } = await import(pathToFileURL(path.join(ROOT, "lib", "catalog.js")).href);
const { TOOLS } = await import(pathToFileURL(path.join(ROOT, "lib", "ops", "index.js")).href);
const vsTools = Object.entries(VSCODE_TOOL_META).map(([name, meta]) => ({ name, title: meta.title || name, description: "d", danger: meta.danger === true }));
const routes = makeRoutes({
  bridge: { tools: vsTools, status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({}), refreshTools: async () => [] },
  registry: { has: () => true }, readState, patchState, syncAll: () => {}, syncOpsTools: () => {}, syncVscodeTools: () => {},
  toolMeta: OPS_TOOL_META, opsGroups: OPS_GROUPS, vscodeGroups: VSCODE_GROUPS, opsTools: TOOLS,
  statePath: STATE_PATH, stateDir: STATE_DIR, pluginName: "omnihands", getWorkspace: () => "",
});
const stateRoute = routes.find((r) => r.path.endsWith("/state") && r.kind === "exact");
const chunks = [];
await stateRoute.handler({ method: "GET", headers: { host: "127.0.0.1:65474" } }, { setHeader() {}, writeHead() {}, write(c) { chunks.push(String(c)); }, end(c) { if (c !== undefined) chunks.push(String(c)); } });
const snapshotRaw = chunks.join("");
console.log("snapshot:", (snapshotRaw.length / 1024).toFixed(1) + "KB");

// --- jsdom 环境 ---
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: "http://127.0.0.1/" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
try { Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true }); } catch {}
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.Element = dom.window.Element;
globalThis.Node = dom.window.Node;
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
globalThis.cancelAnimationFrame = () => {};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

dom.window.__ModuleLoader__ = { load: (e) => { globalThis.__entry = e; } };
globalThis.fetch = async () => ({ ok: true, json: async () => JSON.parse(snapshotRaw) });
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};

const source = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
const mod = { exports: {} };
new Function("window", "document", "module", "exports", "require", source)(dom.window, dom.window.document, mod, mod.exports, req);
const built = globalThis.__entry.factory(req);

const registered = [];
built.apply({ slots: { inject: (_n, fn) => fn(), register: (opts, component) => { registered.push({ opts, component }); return () => {}; } }, get: () => undefined });
const main = registered.find((r) => r.opts.name === "main");
if (!main) { console.error("没有 main slot"); process.exit(1); }

const { act } = React;
const el = React.createElement(main.component, {});
const times = [];
let lastHtml = "";
for (let i = 0; i < 20; i += 1) {
  const container = dom.window.document.createElement("div");
  dom.window.document.body.appendChild(container);
  const root = createRoot(container);
  const t0 = performance.now();
  await act(async () => { root.render(el); });
  times.push(performance.now() - t0);
  lastHtml = container.innerHTML;
  await act(async () => { root.unmount(); });
  container.remove();
}
times.sort((a, b) => a - b);
const avg = times.reduce((a, b) => a + b, 0) / times.length;
console.log("挂载+effect 数据渲染: 首次 " + times[0].toFixed(1) + " ms | 中位 " + times[10].toFixed(1) + " ms | 均值 " + avg.toFixed(1) + " ms | 最大 " + times[19].toFixed(1) + " ms");
console.log("DOM: " + (lastHtml.length / 1024).toFixed(1) + "KB | 标签 " + (lastHtml.match(/<[a-zA-Z][^>]*>/g) || []).length);
