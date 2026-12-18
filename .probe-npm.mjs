import { npmCommand, npmRunArgs } from "./scripts/npm-run.mjs";
const c = npmCommand();
console.log("file:", c.file);
console.log("prefixArgs:", JSON.stringify(c.prefixArgs));
console.log("shell:", c.shell);
console.log("runArgs:", JSON.stringify(npmRunArgs("test").slice(0,3)));