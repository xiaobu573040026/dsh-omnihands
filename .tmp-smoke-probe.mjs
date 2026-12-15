import "./test/test-home.mjs";
import { TOOLS } from "./lib/ops/index.js";
import { riskOf } from "./lib/catalog.js";
const rows = [];
for (const t of TOOLS) {
  const r = riskOf(t.name);
  if (!r.hints.readOnlyHint) continue;
  let status;
  const t0 = Date.now();
  try { const out = await t.execute({}); status = "OK " + (out === undefined ? "undefined" : typeof out) + " " + JSON.stringify(out).slice(0, 110); }
  catch (e) { status = "ERR " + (e && e.constructor ? e.constructor.name : "?") + ": " + String(e && e.message).slice(0, 130); }
  rows.push(t.name + " [" + (Date.now() - t0) + "ms] " + status);
}
console.log(rows.join("\n"));