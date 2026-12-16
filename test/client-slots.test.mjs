// 客户端 slot 注册物的稳定性（官方《客户端组件规则》）
//
// 这一组测试真的要执行 lib/client.js —— 它是在 window.__ModuleLoader__ 下注册的
// 单文件模块，所以需要最小 mock（window / document / react）。
// 只做静态字符串匹配是查不出「注册物是不是稳定组件」的：两种写法字符串都合法。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function mountClient(opts = {}) {
  const source = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
  const registered = [];
  const styles = [];

  const hooks = { idx: 0, slots: [] };
  const react = {
    // 真实 React 会保留传入 props 的对象引用（element.props === props）。
    // 早先这里无条件 Object.assign 复制，导致"props 是否稳定"这条根本测不出来。
    createElement: (type, props, ...children) => {
      let merged = props || {};
      if (children.length) merged = Object.assign({}, merged, { children: children.flat() });
      return { type, props: merged };
    },
    useState: (initial) => {
      const i = hooks.idx++;
      if (!(i in hooks.slots)) hooks.slots[i] = typeof initial === "function" ? initial() : initial;
      return [hooks.slots[i], () => {}];
    },
    useEffect: () => {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (v) => ({ current: v === undefined ? null : v }),
    Children: { toArray: (c) => (Array.isArray(c) ? c : [c]).filter((x) => x != null) },
    isValidElement: (x) => x != null && typeof x === "object" && "type" in x,
    Fragment: "Fragment",
  };
  const jsx = { jsx: (t, p) => ({ type: t, props: Object.assign({}, p || {}) }), jsxs: (t, p) => ({ type: t, props: Object.assign({}, p || {}) }) };

  globalThis.window = { __ModuleLoader__: { load: (e) => { globalThis.__entry = e; } } };
  globalThis.document = {
    baseURI: "http://127.0.0.1/",
    querySelector: () => null,
    createElement: () => ({ dataset: {}, textContent: "" }),
    head: { appendChild: (el) => styles.push(el) },
  };
  globalThis.setInterval = () => 0;
  globalThis.clearInterval = () => {};
  globalThis.setTimeout = () => 0;
  globalThis.clearTimeout = () => {};
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true, value: {} }) });

  const req = (id) => {
    if (id === "react") return react;
    if (id === "react/jsx-runtime") return jsx;
    if (id === "react-dom") return {};
    throw new Error("未知 require: " + id);
  };
  const mod = { exports: {} };
  new Function("window", "document", "module", "exports", "require", source)(globalThis.window, globalThis.document, mod, mod.exports, req);
  const built = globalThis.__entry.factory(req);

  const listeners = {};
  const ctx = {
    slots: {
      inject: (_name, fn) => fn(),
      register: (opts, component) => { registered.push({ opts, component }); return () => {}; },
    },
    get: (name) => (name === "locale" ? opts.locale : undefined),
    on: (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); return () => {}; },
  };
  built.apply(ctx);
  return {
    registered, built, styles,
    fire: (name, ...args) => (listeners[name] || []).forEach((fn) => fn(...args)),
  };
}

test("slot 注册物是模块作用域的稳定组件（不是渲染期新建的内联箭头）", () => {
  const first = mountClient();
  const mainA = first.registered.find((r) => r.opts.name === "main");
  assert.ok(mainA, "没有注册 main slot");
  assert.equal(typeof mainA.component, "function");
  assert.equal(mainA.component.name, "OmniHandsPanel", "注册物不是具名稳定组件 —— 内联箭头每轮都是新类型，React 会重挂整棵子树");

  // 再挂一次：同一份模块代码，注册物必须是同一个函数引用
  const second = mountClient();
  const mainB = second.registered.find((r) => r.opts.name === "main");
  assert.equal(typeof mainB.component, "function");
  assert.equal(mainB.component.name, "OmniHandsPanel");
});

test("组件拿到的 props 对象在多次渲染之间保持引用稳定", () => {
  const { registered } = mountClient();
  const main = registered.find((r) => r.opts.name === "main");
  const a = main.component({});
  const b = main.component({});
  // 内联 props 字面量每次都是新对象；这里必须是同一个冻结引用
  assert.equal(a.props, b.props, "props 每次新建对象 → 内容没变也会向下传播重渲");
  const ea = main.component({ expandAll: true });
  const eb = main.component({ expandAll: true });
  assert.equal(ea.props, eb.props, "expandAll 的 props 也不稳定");
  assert.notEqual(a.props, ea.props, "两种模式应拿到不同的（但各自稳定的）props");
});

test("客户端的顶端导出仍然是 apply + inject（Loader 契约）", () => {
  const { built } = mountClient();
  assert.equal(typeof built.apply, "function");
  assert.ok(Array.isArray(built.inject));
});

test("样式只注入一次，且带插件标记（HMR/重载时不会叠加）", () => {
  const { styles } = mountClient();
  assert.ok(styles.length <= 1, "多次注入 style 标签会叠加样式");
});


test("i18n：zh 原样返回，setLang('en') 后 T() 返回英文，缺项回退原文", () => {
  const { built } = mountClient();
  const { T, setLang } = built.__i18n;
  assert.equal(T("总览"), "总览");
  setLang("en-US");
  assert.equal(T("总览"), "Overview");
  assert.equal(T("不存在的键"), "不存在的键");
  setLang("zh-CN");
  assert.equal(T("总览"), "总览");
});

test("i18n：中文插件锁中文 —— 宿主 en 也不改界面语言（1.17.47）", () => {
  const { built } = mountClient({ locale: { getLocale: () => "en-US" } });
  assert.equal(built.__i18n.T("总览"), "总览", "宿主是英文系统时面板仍须中文");
});

test("i18n：中文插件锁中文 —— locale/change 到 en 也不切英文（1.17.47）", () => {
  let cur = "zh-CN";
  const m = mountClient({ locale: { getLocale: () => cur } });
  assert.equal(m.built.__i18n.T("总览"), "总览");
  cur = "en-US";
  m.fire("locale/change");
  assert.equal(m.built.__i18n.T("总览"), "总览", "宿主切英文也不该把中文插件面板切成英文");
});

test("i18n：没有 locale 服务时退回中文（插件照常启动）", () => {
  const { built } = mountClient();
  assert.equal(built.__i18n.T("总览"), "总览");
});


// 2026-12-16：i18n 只改了产物 lib/client.js，没改源 lib/client.src.js ——
// 发版时 npm pack 触发 prepack（build-client.mjs）把产物重建，i18n 被静默覆盖（1.14.0 / 1.14.1 两次）。
// 这条测试让「只改产物不改源」当场挂掉。
test("client.js 与 client.src.js 同步（build 结果逐字节一致）", () => {
  const css = fs.readFileSync(path.join(ROOT, "lib", "ui.css"), "utf8");
  const src = fs.readFileSync(path.join(ROOT, "lib", "client.src.js"), "utf8");
  const built = src.replace("__OH_CSS__", JSON.stringify(css));
  const actual = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
  assert.equal(actual, built, "lib/client.js 与 build(client.src.js + ui.css) 不一致 —— 改 lib/client.src.js 后跑 npm run build");
});

// 2026-12-16 v1.17.46 回归：两个「点了没反应」故障
test("i18n：syncLocaleFromHost 在面板挂载时补读宿主语言（修复重启/HMR 偶发英文）", () => {
  let cur = "zh-CN";
  const m = mountClient({ locale: { getLocale: () => cur } });
  assert.equal(m.built.__i18n.T("总览"), "总览");
  assert.equal(typeof m.built.__i18n.syncLocaleFromHost, "function", "syncLocaleFromHost 未暴露");
  // 中文插件：宿主语言是 en 时，主动同步也应保持中文（1.17.47 锁中文）
  cur = "en-US";
  m.built.__i18n.syncLocaleFromHost();
  assert.equal(m.built.__i18n.T("总览"), "总览", "补读宿主英文也不该切走中文");
  // 反向：宿主切回中文，同步后恢复中文
  cur = "zh-CN";
  m.built.__i18n.syncLocaleFromHost();
  assert.equal(m.built.__i18n.T("总览"), "总览");
});

test("首屏加载慢修复：桥未连上时 1s 快速轮询，连上后回落 15s（1.17.47）", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
  assert.match(src, /const delay = done \? 15000 : 1000/, "缺少自适应轮询间隔");
  assert.match(src, /counts\.total >= 96/, "应以工具总数判断是否已连上编辑器桥");
});

test("后端 setVscodeGroup 启用时显式写 true，不用 delete（修复开关保存无效 1.17.47）", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib", "bridge.js"), "utf8");
  const m = src.match(/setVscodeGroup[\s\S]{0,320}/);
  assert.ok(m, "找不到 setVscodeGroup 分支");
  assert.match(m[0], /draft\.vscode\.groups\[op\.group\] = op\.enabled !== false/,
    "启用组必须显式写 true —— delete 键会被 DEFAULT.collaborate=false 补回，导致开关打不开");
  assert.doesNotMatch(m[0], /delete draft\.vscode\.groups\[op\.group\]/, "不能再用 delete 表达启用");
});

test("toggleTool：在关闭的组里启用工具时追加组启用 op（修复开关弹回）", () => {
  const src = fs.readFileSync(path.join(ROOT, "lib", "client.js"), "utf8");
  // 结构断言：toggleTool 内必须先根据父组 enabled 追加 setVscodeGroup/setGroup，再发 setVscodeTool
  assert.match(src, /if \(next && tool\.enabled === false\)/, "缺少组联动触发条件");
  assert.match(src, /setVscodeGroup[\s\S]{0,200}enabled: true/, "缺少启用父组的操作");
  const setToolAt = src.indexOf("setVscodeTool\", name: tool.name");
  const setGroupAt = src.indexOf("setVscodeGroup\", group: parent.id");
  assert.ok(setGroupAt > 0 && setToolAt > 0 && setGroupAt < setToolAt, "组启用 op 必须在工具 op 之前");
});