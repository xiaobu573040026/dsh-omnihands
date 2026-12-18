import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
process.env.DSH_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "oh-api-"));
const ROOT = "C:/Users/SGY666/Desktop/Note11Tpro/projects/omnihands";
const hits = new Map();
const hit = (k) => hits.set(k, (hits.get(k) || 0) + 1);
const wrap = (obj, prefix) => {
  for (const k of Object.keys(obj)) {
    if (typeof obj[k] === "function") {
      const orig = obj[k];
      obj[k] = function (...a) { hit(prefix + "." + k); return orig.apply(this, a); };
    }
  }
};
const registered = new Map();
const toolsSvc = { register(d) { hit("tools.register"); registered.set(d.name, d); return () => {}; }, get(n) { hit("tools.get"); return registered.get(n); } };
const systemPromptSvc = { section() { hit("systemPrompt.section"); return () => {}; } };
const webServerSvc = { addRoute() { hit("webServer.addRoute"); return () => {}; }, route() { hit("webServer.route"); return () => {}; }, register() { hit("webServer.register"); return () => {}; } };
const services = { tools: toolsSvc, systemPrompt: systemPromptSvc, webServer: webServerSvc };
const mkScoped = () => ({
  tools: toolsSvc, webServer: webServerSvc, systemPrompt: systemPromptSvc,
  get(n) { hit("scoped.get"); return services[n]; },
  on(ev) { hit("scoped.on:" + ev); return () => {}; },
  effect(fn) { hit("scoped.effect"); return fn(); },
  inject(names, fn) { hit("scoped.inject"); return fn(mkScoped()); },
});
const ctx = mkScoped();
wrap(ctx, "ctx");
const fakeBridge = { tools: [], status: () => ({ state: "idle" }), connect: async () => ({ state: "idle" }), callTool: async () => ({ ok: true }), setWorkspace: async () => "", restart: async () => ({ state: "idle" }), refreshTools: async () => [] };
const mod = await import(pathToFileURL(path.join(ROOT, "lib", "index.js")).href);
mod.apply(ctx, { bridge: fakeBridge });
await new Promise(r => setTimeout(r, 50));
console.log("工具注册数:", registered.size);
console.log("=== 插件实际调用的宿主 API ===");
for (const [k, v] of [...hits].sort()) console.log("  " + k + " × " + v);
console.log("=== 未调用的 fake 方法 ===");
for (const k of ["ctx.get","ctx.on","ctx.effect","ctx.inject","tools.get","webServer.addRoute","webServer.route","webServer.register","systemPrompt.section","tools.register"]) {
  if (!hits.has(k)) console.log("  " + k);
}