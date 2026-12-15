#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// package.json
var require_package = __commonJS({
  "package.json"(exports2, module2) {
    module2.exports = {
      name: "vscode-agent-bridge",
      displayName: "VSCode \u667A\u80FD\u4F53\u6865",
      description: "\u628A VS Code \u53D8\u6210 AI \u667A\u80FD\u4F53\u7684\u8BED\u4E49\u540E\u7AEF\uFF1ALSP \u8BCA\u65AD\u3001\u7B26\u53F7\u5BFC\u822A\u3001\u8DE8\u6587\u4EF6\u91CD\u547D\u540D\u3001\u7EC8\u7AEF\u6267\u884C\u3001\u8C03\u8BD5\uFF0C\u4EE5\u53CA\u5E26\u4EBA\u5DE5\u786E\u8BA4\u7684 diff \u5BA1\u9605\uFF1B\u652F\u6301 stdio\u3001streamable HTTP \u4E0E\u547D\u540D\u7BA1\u9053\u4E09\u79CD\u4F20\u8F93\u3002",
      version: "0.7.0",
      publisher: "vsab",
      repository: {
        type: "git",
        url: "https://github.com/xiaobu573040026/vscode-agent-bridge.git"
      },
      homepage: "https://github.com/xiaobu573040026/vscode-agent-bridge#readme",
      bugs: {
        url: "https://github.com/xiaobu573040026/vscode-agent-bridge/issues"
      },
      categories: [
        "AI",
        "Programming Languages",
        "Other"
      ],
      keywords: [
        "mcp",
        "model context protocol",
        "agent",
        "copilot",
        "cursor",
        "claude",
        "llm",
        "vscode",
        "ai",
        "lsp"
      ],
      license: "MIT",
      engines: {
        vscode: "^1.90.0"
      },
      activationEvents: [
        "onStartupFinished"
      ],
      main: "./dist/extension.js",
      bin: {
        "vscode-agent-bridge": "./dist/cli.js"
      },
      contributes: {
        commands: [
          {
            command: "vsab.openPanel",
            title: "\u667A\u80FD\u4F53\u6865: \u6253\u5F00\u63A7\u5236\u9762\u677F",
            category: "\u667A\u80FD\u4F53\u6865"
          },
          {
            command: "vsab.startServer",
            title: "\u667A\u80FD\u4F53\u6865: \u542F\u52A8\u670D\u52A1",
            category: "\u667A\u80FD\u4F53\u6865"
          },
          {
            command: "vsab.stopServer",
            title: "\u667A\u80FD\u4F53\u6865: \u505C\u6B62\u670D\u52A1",
            category: "\u667A\u80FD\u4F53\u6865"
          },
          {
            command: "vsab.copyConfig",
            title: "\u667A\u80FD\u4F53\u6865: \u590D\u5236\u5BA2\u6237\u7AEF\u914D\u7F6E",
            category: "\u667A\u80FD\u4F53\u6865"
          },
          {
            command: "vsab.showLog",
            title: "\u667A\u80FD\u4F53\u6865: \u67E5\u770B\u65E5\u5FD7",
            category: "\u667A\u80FD\u4F53\u6865"
          }
        ],
        configuration: {
          title: "VSCode \u667A\u80FD\u4F53\u6865",
          properties: {
            "vsab.enabled": {
              type: "boolean",
              default: true,
              description: "\u542F\u7528\u6865\u63A5\u670D\u52A1"
            },
            "vsab.transport.pipe": {
              type: "boolean",
              default: true,
              description: "\u542F\u7528\u547D\u540D\u7BA1\u9053\uFF08\u672C\u673A CLI\uFF09"
            },
            "vsab.transport.http": {
              type: "boolean",
              default: false,
              description: "\u542F\u7528 MCP streamable HTTP"
            },
            "vsab.http.port": {
              type: "number",
              default: 3921,
              description: "HTTP \u7AEF\u53E3\uFF0C\u4EC5\u7ED1\u5B9A 127.0.0.1"
            },
            "vsab.http.token": {
              type: "string",
              default: "",
              description: "\u53EF\u9009 Bearer token\uFF08\u7A7A\u8868\u793A\u4E0D\u6821\u9A8C\uFF09"
            },
            "vsab.http.workspace": {
              type: "string",
              default: "",
              description: "\u591A\u6839\u7A97\u53E3\u4E0B HTTP \u4F20\u8F93\u670D\u52A1\u7684\u6587\u4EF6\u5939\u540D\u6216\u8DEF\u5F84\uFF08\u7A7A\u8868\u793A\u7B2C\u4E00\u4E2A\u6839\uFF1B\u7BA1\u9053\u4F20\u8F93\u6BCF\u6839\u4E00\u6761\uFF0C\u4E0D\u53D7\u6B64\u9650\u5236\uFF09"
            },
            "vsab.tools.sense": {
              type: "boolean",
              default: true,
              description: "\u611F\u77E5\u7EC4\uFF1A\u8BCA\u65AD/\u7B26\u53F7/\u5F15\u7528/\u5927\u7EB2"
            },
            "vsab.tools.edit": {
              type: "boolean",
              default: true,
              description: "\u7F16\u8F91\u7EC4\uFF1Adiff \u5BA1\u9605/WorkspaceEdit/\u6539\u540D"
            },
            "vsab.tools.run": {
              type: "boolean",
              default: true,
              description: "\u8FD0\u884C\u7EC4\uFF1A\u7EC8\u7AEF/\u4EFB\u52A1"
            },
            "vsab.tools.collaborate": {
              type: "boolean",
              default: false,
              description: "\u534F\u540C\u7EC4\uFF1A\u8C03\u8BD5/\u9884\u89C8/VSCode \u547D\u4EE4"
            },
            "vsab.disabledTools": {
              type: "array",
              items: {
                type: "string"
              },
              default: [],
              description: "\u9010\u9879\u5173\u95ED\u7684\u5DE5\u5177\u540D\uFF08\u9762\u677F\u91CC\u7684\u5355\u4E2A\u5F00\u5173\uFF09"
            },
            "vsab.security.approvalMode": {
              type: "string",
              enum: [
                "always",
                "destructive-only",
                "never"
              ],
              default: "destructive-only",
              description: "\u5371\u9669\u64CD\u4F5C\u7684\u786E\u8BA4\u7B56\u7565"
            },
            "vsab.security.approvalTimeoutMs": {
              type: "number",
              default: 6e4,
              minimum: 0,
              description: "\u786E\u8BA4\u5F39\u7A97\u7B49\u591A\u4E45\u6CA1\u4EBA\u70B9\u5C31\u6309\u62D2\u7EDD\u5904\u7406\uFF08\u6BEB\u79D2\uFF0C0 \u8868\u793A\u65E0\u9650\u7B49\u5F85\uFF09\u3002\u667A\u80FD\u4F53\u4F1A\u8BDD\u91CC\u6CA1\u4EBA\u70B9\u5F39\u7A97\uFF0C\u65E0\u9650\u7B49\u5F85\u4F1A\u8BA9\u8C03\u7528\u4E00\u76F4\u6302\u7740"
            },
            "vsab.security.workspaceOnly": {
              type: "boolean",
              default: true,
              description: "\u6587\u4EF6\u53C2\u6570\u9650\u5236\u5728\u5DE5\u4F5C\u533A\u5185"
            },
            "vsab.security.allowDangerousCommands": {
              type: "boolean",
              default: false,
              description: "\u89E3\u9664 execute_command \u7684\u786C\u95E8\u63A7\uFF08\u9012\u5F52\u5F3A\u5220/\u683C\u5F0F\u5316/\u5237\u673A/\u5F3A\u5236\u63A8\u9001\u7B49\u547D\u4EE4\u5373\u4F7F approvalMode=never \u4E5F\u8981\u4EBA\u786E\u8BA4\uFF09\u3002\u9ED8\u8BA4 false"
            },
            "vsab.limits.maxResultChars": {
              type: "number",
              default: 4e4,
              description: "\u5355\u6B21\u5DE5\u5177\u7ED3\u679C\u7684\u5B57\u7B26\u9884\u7B97\uFF1A\u8D85\u51FA\u540E\u4FDD\u7559\u5934 60% + \u5C3E 40% \u5E76\u660E\u786E\u6807\u6CE8\u622A\u65AD\uFF080 \u8868\u793A\u4E0D\u88C1\u526A\uFF09"
            },
            "vsab.security.commandAllowlist": {
              type: "array",
              items: {
                type: "string"
              },
              default: [
                "workbench.action.files.save",
                "editor.action.formatDocument"
              ],
              description: "execute_vscode_command \u5141\u8BB8\u7684\u547D\u4EE4"
            },
            "vsab.audit.maxEntries": {
              type: "number",
              default: 500,
              description: "\u5BA1\u8BA1\u65E5\u5FD7\u4FDD\u7559\u6761\u6570"
            }
          }
        }
      },
      scripts: {
        build: "node esbuild.mjs",
        watch: "node esbuild.mjs --watch",
        "build:test": "esbuild test/smoke.ts --bundle --platform=node --format=cjs --alias:vscode=./test/vscode-mock.ts --outfile=dist-test/smoke.cjs",
        test: "npm run build && npm run build:test && node dist-test/smoke.cjs",
        "test:cli": "node test/cli-test.mjs",
        "test:offline": "npm run build && node test/cli-offline-test.mjs",
        package: "npm run build && npx @vscode/vsce package --no-dependencies",
        typecheck: "tsc --noEmit",
        e2e: "node scripts/e2e-check.mjs",
        "e2e:write": "node scripts/e2e-write-check.mjs",
        "test:e2e:debug": "node scripts/e2e-check.mjs --debug"
      },
      dependencies: {},
      devDependencies: {
        "@types/node": "^22.0.0",
        "@types/vscode": "^1.90.0",
        esbuild: "^0.25.0",
        typescript: "^5.6.0"
      }
    };
  }
});

// <define:__VSAB_CATALOG__>
var define_VSAB_CATALOG_default = [{ name: "get_diagnostics", title: "\u83B7\u53D6\u8BCA\u65AD", description: "\u8FD4\u56DE VS Code \u8BED\u8A00\u670D\u52A1\u5DF2\u7ECF\u7B97\u597D\u7684\u8BCA\u65AD\uFF08\u9519\u8BEF\u3001\u8B66\u544A\u3001\u63D0\u793A\uFF09\uFF0C\u4E0D\u5FC5\u8DD1\u4E00\u6B21\u6784\u5EFA\uFF0C\u6BD4\u8C03\u7528 tsc/eslint \u5FEB\u5F97\u591A\u3002changedOnly=true \u53EA\u626B\u63CF git \u4FEE\u6539\u8FC7\u7684\u6587\u4EF6\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { filePaths: { type: "array", items: { type: "string" }, description: "\u5DE5\u4F5C\u533A\u76F8\u5BF9\u8DEF\u5F84\u6216\u7EDD\u5BF9\u8DEF\u5F84\u3002\u7701\u7565\u5219\u626B\u63CF\u6574\u4E2A\u5DE5\u4F5C\u533A\u3002" }, severities: { type: "array", items: { type: "string", enum: ["error", "warning", "information", "hint"] }, description: "\u4E25\u91CD\u7EA7\u522B\u8FC7\u6EE4\uFF0C\u9ED8\u8BA4\u5168\u90E8\u3002" }, changedOnly: { type: "boolean", description: "\u53EA\u626B\u63CF git status \u62A5\u544A\u7684\u6587\u4EF6\u3002", default: false }, maxResults: { type: "number", description: "\u8FD4\u56DE\u6761\u76EE\u4E0A\u9650\uFF08\u9ED8\u8BA4 300\uFF09\u3002", default: 300 }, codes: { type: "array", items: { type: "string" }, description: '\u53EA\u4FDD\u7559\u8FD9\u4E9B\u8BCA\u65AD\u7801\uFF08\u5982 ["2322", "6133"]\uFF09\uFF1B\u4E0D\u540C\u8BED\u8A00\u670D\u52A1\u7684\u7801\u683C\u5F0F\u4E0D\u540C\u3002' }, query: { type: "string", description: "\u53EA\u4FDD\u7559\u6D88\u606F\u91CC\u542B\u8FD9\u6BB5\u6587\u5B57\u7684\u8BCA\u65AD\uFF08\u5FFD\u7565\u5927\u5C0F\u5199\uFF09\u3002" } }, additionalProperties: false } }, { name: "get_symbol_info", title: "\u8BED\u4E49\u4F4D\u7F6E\u4FE1\u606F", description: "\u89E3\u6790\u67D0\u4E2A\u4F4D\u7F6E\u7684\u7B26\u53F7\uFF1A\u5B9A\u4E49\u3001\u7C7B\u578B\u5B9A\u4E49\u3001\u5B9E\u73B0\u3001\u5F15\u7528\u3001\u60AC\u505C\u6587\u6863\u4E0E\u7B7E\u540D\u3002\u8FD4\u56DE\u7D27\u51D1\u7684 \u6587\u4EF6:\u884C:\u5217 \u547D\u4E2D\uFF0C\u800C\u4E0D\u662F\u6574\u4E2A\u6587\u4EF6\uFF0C\u4EE5\u8282\u7701\u667A\u80FD\u4F53\u4E0A\u4E0B\u6587\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\u3002" }, line: { type: "number", description: "\u884C\u53F7\uFF0C\u4ECE 1 \u5F00\u59CB\u3002", default: 1 }, character: { type: "number", description: "\u5217\u53F7\uFF0C\u4ECE 1 \u5F00\u59CB\u3002", default: 1 }, kinds: { type: "array", items: { type: "string", enum: ["definition", "typeDefinition", "implementation", "references", "hover", "signature"] }, description: "\u8981\u89E3\u6790\u54EA\u51E0\u7C7B\u4FE1\u606F\u3002\u9ED8\u8BA4 definition\u3001typeDefinition\u3001hover\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "get_references", title: "\u67E5\u627E\u5F15\u7528", description: "\u5728\u6574\u4E2A\u5DE5\u4F5C\u533A\u67E5\u627E\u67D0\u4E2A\u4F4D\u7F6E\u7B26\u53F7\u7684\u6240\u6709\u5F15\u7528\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, line: { type: "number", default: 1 }, character: { type: "number", default: 1 }, includeDeclaration: { type: "boolean", default: true }, maxResults: { type: "number", default: 100 } }, required: ["file"], additionalProperties: false } }, { name: "workspace_outline", title: "\u6587\u4EF6\u5927\u7EB2", description: "\u4E00\u4E2A\u6587\u4EF6\u7684\u7ED3\u6784\u5316\u5927\u7EB2\uFF08\u7C7B\u3001\u51FD\u6570\u3001\u5B57\u6BB5\uFF09\u3002\u53EA\u9700\u8981\u770B\u7ED3\u6784\u65F6\u6BD4\u91CD\u8BFB\u6574\u4E2A\u6587\u4EF6\u4FBF\u5B9C\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "search_symbols", title: "\u641C\u7D22\u5DE5\u4F5C\u533A\u7B26\u53F7", description: "\u5168\u5DE5\u4F5C\u533A\u7B26\u53F7\u68C0\u7D22\uFF08\u5373 Ctrl+T \u7684\u7D22\u5F15\uFF09\u3002\u4E0D\u77E5\u9053\u6587\u4EF6\u5728\u54EA\u65F6\uFF0C\u7528\u5B83\u6309\u540D\u5B57\u5B9A\u4F4D\u5B9A\u4E49\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { query: { type: "string", description: "\u7B26\u53F7\u540D\u6216\u7247\u6BB5\u3002" }, kind: { type: "string", description: "\u53EA\u4FDD\u7559\u67D0\u79CD\u7B26\u53F7\u7C7B\u578B\uFF08VS Code SymbolKind \u540D\uFF0C\u5982 Class / Interface / Function / Method / Property\uFF09\u3002" }, maxResults: { type: "number", default: 50 } }, required: ["query"], additionalProperties: false } }, { name: "list_workspaces", title: "\u5217\u51FA VS Code \u7A97\u53E3", description: "\u5217\u51FA\u672C\u6269\u5C55\u6B63\u5728\u8FD0\u884C\u7684 VS Code \u7A97\u53E3\uFF0C\u4EE5\u53CA\u6BCF\u4E2A\u7A97\u53E3\u786E\u5207\u7684\u8FDE\u63A5\u901A\u9053\uFF08\u547D\u540D\u7BA1\u9053 / socket\uFF09\u3002\u7528\u5B83\u6838\u5BF9\u667A\u80FD\u4F53\u8FDE\u7684\u662F\u4E0D\u662F\u4F60\u4EE5\u4E3A\u7684\u90A3\u4E2A\u7A97\u53E3\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: {}, additionalProperties: false } }, { name: "list_directory", title: "\u5217\u76EE\u5F55", description: "\u5217\u51FA\u4E00\u4E2A\u76EE\u5F55\u7684\u7ED3\u6784\uFF08\u5168\u5C40\u8D70 vscode.workspace.fs\uFF0C\u8FDC\u7A0B/\u865A\u62DF\u5DE5\u4F5C\u533A\u540C\u6837\u53EF\u7528\uFF09\u3002\u9ED8\u8BA4\u8DF3\u8FC7 node_modules/.git/dist \u7B49\u91CD\u76EE\u5F55\uFF0Cdepth \u6700\u5927 6\u3002\u8FD4\u56DE\u6761\u76EE\u5E26 / \u540E\u7F00\u8868\u793A\u76EE\u5F55\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { dir: { type: "string", description: "\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\u8DEF\u5F84\uFF1B\u7701\u7565\u5219\u5DE5\u4F5C\u533A\u6839\u3002" }, depth: { type: "number", description: "\u9012\u5F52\u5C42\u6570\uFF0C1=\u53EA\u770B\u5F53\u524D\u5C42\uFF08\u9ED8\u8BA4 1\uFF0C\u6700\u5927 6\uFF09\u3002", default: 1 }, maxEntries: { type: "number", description: "\u6761\u76EE\u4E0A\u9650\uFF08\u9ED8\u8BA4 200\uFF0C\u6700\u5927 4000\uFF09\u3002", default: 200 }, includeHeavy: { type: "boolean", description: "\u5305\u542B node_modules/.git/dist \u7B49\u91CD\u76EE\u5F55\uFF0C\u9ED8\u8BA4 false\u3002", default: false } }, additionalProperties: false } }, { name: "find_files", title: "\u6309 glob \u627E\u6587\u4EF6", description: '\u6309 glob \u5728\u5DE5\u4F5C\u533A\u91CC\u627E\u6587\u4EF6\uFF08\u5C0A\u91CD files.exclude / search.exclude\uFF0C\u6BD4\u9012\u5F52\u8BFB\u76EE\u5F55\u5FEB\uFF09\u3002\u9ED8\u8BA4\u8DF3\u8FC7 node_modules/.git/dist/build \u7B49\u91CD\u76EE\u5F55\uFF08\u8981\u5305\u542B\u5C31\u4F20 includeHeavy:true\uFF09\u3002\u4F8B\uFF1Apattern="**/*.ts"\u3001"src/**/*.{js,jsx}"\u3002\u53EA\u8FD4\u56DE\u8DEF\u5F84\uFF0C\u4E0D\u8BFB\u5185\u5BB9\u3002', group: "sense", dangerous: false, inputSchema: { type: "object", properties: { pattern: { type: "string", description: "glob \u6A21\u5F0F\uFF0C\u9ED8\u8BA4 **/*\u3002", default: "**/*" }, dir: { type: "string", description: "\u9650\u5B9A\u641C\u7D22\u7684\u5B50\u76EE\u5F55\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\u3002" }, maxResults: { type: "number", description: "\u7ED3\u679C\u4E0A\u9650\uFF08\u9ED8\u8BA4 200\uFF0C\u6700\u5927 2000\uFF09\u3002", default: 200 }, includeHeavy: { type: "boolean", description: "\u5305\u542B node_modules/.git/dist \u7B49\u91CD\u76EE\u5F55\uFF0C\u9ED8\u8BA4 false\u3002" } }, additionalProperties: false } }, { name: "search_files", title: "\u5168\u5DE5\u4F5C\u533A\u6587\u672C\u641C\u7D22", description: "\u5728\u6587\u4EF6\u5185\u5BB9\u91CC\u641C\u7D22\u6587\u672C\u6216\u6B63\u5219\uFF08VS Code \u81EA\u5DF1\u7684\u641C\u7D22\u5F15\u64CE\uFF09\uFF0C\u8FD4\u56DE \u6587\u4EF6:\u884C:\u5217 + \u8BE5\u884C\u9884\u89C8\u3002\u4E0D\u8BFB\u6574\u4E2A\u6587\u4EF6\uFF0C\u9002\u5408'\u8FD9\u4E2A\u7B26\u53F7/\u5B57\u7B26\u4E32\u5728\u54EA\u513F\u7528\u5230'\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { query: { type: "string", description: "\u8981\u641C\u7684\u6587\u672C\u6216\u6B63\u5219\u3002" }, isRegex: { type: "boolean", description: "\u628A query \u5F53\u6B63\u5219\uFF0C\u9ED8\u8BA4 false\u3002", default: false }, caseSensitive: { type: "boolean", description: "\u533A\u5206\u5927\u5C0F\u5199\uFF0C\u9ED8\u8BA4 false\u3002", default: false }, include: { type: "string", description: "\u9650\u5B9A\u6587\u4EF6 glob\uFF0C\u4F8B\uFF1Asrc/**/*.ts\u3002" }, maxResults: { type: "number", description: "\u547D\u4E2D\u4E0A\u9650\uFF08\u9ED8\u8BA4 100\uFF0C\u6700\u5927 500\uFF09\u3002", default: 100 } }, required: ["query"], additionalProperties: false } }, { name: "get_file_info", title: "\u6587\u4EF6\u5143\u4FE1\u606F", description: "\u4E00\u4E2A\u8DEF\u5F84\u662F\u5426\u5B58\u5728\u3001\u662F\u6587\u4EF6\u8FD8\u662F\u76EE\u5F55\u3001\u5927\u5C0F\u3001\u884C\u6570\u3001\u8BED\u8A00 id\u3001\u662F\u5426\u5728\u7F16\u8F91\u5668\u91CC\u672A\u4FDD\u5B58\uFF08dirty\uFF09\u3001mtime\u3002\u5728\u51B3\u5B9A'\u8981\u4E0D\u8981\u8BFB'\u4E4B\u524D\u5148\u770B\u5B83\uFF0C\u6BD4\u76F4\u63A5\u8BFB\u5927\u6587\u4EF6\u4FBF\u5B9C\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u6216\u76EE\u5F55\u8DEF\u5F84\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "read_files", title: "\u4E00\u6B21\u8BFB\u591A\u4E2A\u6587\u4EF6\uFF08\u5E26\u884C\u533A\u95F4\u4E0E\u5B57\u7B26\u9884\u7B97\uFF09", description: "\u4E00\u6B21\u8BFB\u591A\u4E2A\u6587\u4EF6\u6216\u6587\u4EF6\u7247\u6BB5\uFF1A\u6BCF\u4E2A\u6761\u76EE\u53EF\u7ED9 startLine/endLine/maxChars\uFF0C\u6574\u6B21\u8C03\u7528\u8FD8\u6709\u603B\u5B57\u7B26\u9884\u7B97\uFF08\u9ED8\u8BA4 6 \u4E07\uFF09\u3002\u8BFB\u7684\u662F\u7F16\u8F91\u5668\u91CC\u7684\u6587\u6863\u5185\u5BB9\uFF08\u672A\u4FDD\u5B58\u7684\u4FEE\u6539\u4E5F\u4F1A\u8BFB\u5230\uFF09\u3002\u8D85\u9884\u7B97\u4F1A\u660E\u786E\u6807 truncated\uFF0C\u7528\u884C\u533A\u95F4\u7EE7\u7EED\u8BFB\u800C\u4E0D\u662F\u91CD\u8BFB\u6574\u6587\u4EF6\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { files: { type: "array", description: "\u8981\u8BFB\u7684\u6587\u4EF6\uFF0C\u6700\u591A 32 \u4E2A\u3002", items: { type: "object", properties: { file: { type: "string" }, startLine: { type: "number", description: "\u8D77\u59CB\u884C\uFF0C1 \u8D77\u3002" }, endLine: { type: "number", description: "\u7ED3\u675F\u884C\uFF08\u542B\uFF09\uFF0C\u9ED8\u8BA4\u5230\u6587\u4EF6\u672B\u5C3E\u3002" }, maxChars: { type: "number", description: "\u8BE5\u6587\u4EF6\u7684\u5B57\u7B26\u4E0A\u9650\u3002" } }, required: ["file"], additionalProperties: false } }, maxTotalChars: { type: "number", description: "\u672C\u6B21\u8C03\u7528\u603B\u5B57\u7B26\u4E0A\u9650\uFF08\u9ED8\u8BA4 60000\uFF09\u3002", default: 6e4 } }, required: ["files"], additionalProperties: false } }, { name: "get_diagnostics_for_symbol", title: "\u6309\u7B26\u53F7\u53D6\u8BCA\u65AD", description: '\u628A\u8BCA\u65AD\u6309\u7B26\u53F7\u805A\u5408\uFF1A\u7ED9\u51FA\u6587\u4EF6\u4E0E\u8BE5\u7B26\u53F7\uFF08\u6216\u67D0\u4E00\u884C\uFF09\u7684\u58F0\u660E\u8303\u56F4\uFF0C\u53EA\u8FD4\u56DE\u843D\u5728\u8BE5\u8303\u56F4\u5185\u7684\u8BCA\u65AD\u3002\u5B9A\u4F4D"\u8FD9\u4E2A\u51FD\u6570\u4E3A\u4EC0\u4E48\u5168\u662F\u7EA2\u6CE2\u6D6A\u7EBF"\u65F6\uFF0C\u6BD4\u6574\u6587\u4EF6\u8BCA\u65AD\u5C11\u51E0\u5341\u6761\u566A\u58F0\u3002', group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\u3002" }, symbol: { type: "string", description: '\u7B26\u53F7\u8DEF\u5F84\uFF0C\u5982 "Class.method"\uFF1B\u4E0E line \u4E8C\u9009\u4E00\u3002' }, line: { type: "number", description: "\u884C\u53F7\uFF081 \u8D77\uFF09\uFF1B\u4E0D\u7ED9 symbol \u65F6\u6309\u6B64\u884C\u627E\u6700\u5185\u5C42\u7B26\u53F7\u3002" }, occurrence: { type: "number", description: "\u540C\u540D\u7B26\u53F7\u6709\u591A\u4E2A\u65F6\u6307\u5B9A\u7B2C\u51E0\u4E2A\uFF08\u4ECE 0 \u8D77\uFF09\u3002" }, severities: { type: "array", items: { type: "string", enum: ["error", "warning", "information", "hint"] } } }, required: ["file"], additionalProperties: false } }, { name: "restart_language_server", title: "\u91CD\u542F\u8BED\u8A00\u670D\u52A1", description: "\u91CD\u542F\u67D0\u4E2A\u8BED\u8A00\u670D\u52A1\uFF08\u9ED8\u8BA4\u6309\u6D3B\u52A8\u6587\u4EF6\u7684\u8BED\u8A00\u731C\uFF09\u3002\u6539\u4E86 tsconfig/\u4F9D\u8D56/\u751F\u6210\u7C7B\u578B\u540E\u8BED\u8A00\u670D\u52A1\u4F1A\u7F13\u5B58\u65E7\u72B6\u6001\uFF0C\u91CD\u542F\u6BD4\u7EE7\u7EED\u8BFB\u65E7\u8BCA\u65AD\u53EF\u9760\u3002\u53EF\u9009 languageId \u6307\u5B9A\u8BED\u8A00\uFF08typescript/javascript/python/java/...\uFF09\uFF1B\u6CA1\u6709\u5DF2\u77E5\u547D\u4EE4\u65F6\u8FD4\u56DE\u5019\u9009\u547D\u4EE4\u6E05\u5355\uFF0C\u7531\u8C03\u7528\u65B9\u51B3\u5B9A\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { languageId: { type: "string", description: "\u8BED\u8A00 id\uFF0C\u5982 typescript\uFF1B\u7701\u7565\u5219\u7528\u6D3B\u52A8\u7F16\u8F91\u5668\u8BED\u8A00\u3002" }, command: { type: "string", description: "\u76F4\u63A5\u6307\u5B9A\u8981\u6267\u884C\u7684\u547D\u4EE4\uFF08\u8DF3\u8FC7\u53D1\u73B0\uFF09\u3002" } }, additionalProperties: false } }, { name: "get_git_diff", title: "git diff", description: "\u53D6 diff \u8865\u4E01\u6587\u672C\uFF08\u9ED8\u8BA4\u672A\u6682\u5B58\uFF1Bstaged=true \u53D6\u5DF2\u6682\u5B58\uFF09\u3002\u5E95\u5C42\u662F git CLI\uFF08rev-parse \u5B9A\u4F4D\u4ED3\u5E93 \u2192 diff --relative\uFF09\uFF0C\u6240\u4EE5\u80FD\u8986\u76D6 VS Code \u5185\u7F6E git \u6269\u5C55\u770B\u4E0D\u5230\u7684\u5D4C\u5957\u4ED3\u5E93\uFF08\u6269\u5C55\u53EA\u8BA4\u5DE5\u4F5C\u533A\u6839\u90A3\u4E00\u5C42\uFF09\uFF1B\u7ED9 file \u65F6\u53EA\u770B\u8BE5\u6587\u4EF6\uFF0C\u4E0D\u7ED9\u65F6\u626B\u5019\u9009\u4ED3\u5E93\u5E76\u8FD4\u56DE {repos:[...]}\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u53EA\u53D6\u8FD9\u4E2A\u6587\u4EF6\uFF1B\u7701\u7565\u65F6\u626B\u5019\u9009\u4ED3\u5E93\uFF08\u6DF1\u5EA6 \u22642\uFF09\uFF0C\u56DE {repos:[...]}\u3002" }, staged: { type: "boolean", description: "true \u53D6\u5DF2\u6682\u5B58\uFF08index vs HEAD\uFF09\u3002", default: false }, maxChars: { type: "number", description: "\u8865\u4E01\u5B57\u7B26\u4E0A\u9650\uFF08\u9ED8\u8BA4 20000\uFF09\u3002", default: 2e4 } }, additionalProperties: false } }, { name: "get_blame", title: "git blame", description: '\u9010\u884C\u7684\u63D0\u4EA4\u3001\u4F5C\u8005\u4E0E\u65E5\u671F\uFF08--line-porcelain\uFF0C\u8F93\u51FA\u4E0E\u8BED\u8A00\u73AF\u5883\u65E0\u5173\uFF09\u3002\u9ED8\u8BA4\u524D 200 \u884C\uFF1B\u770B"\u8FD9\u6BB5\u4E3A\u4EC0\u4E48\u957F\u8FD9\u6837"\u65F6\u5148 blame \u518D\u51B3\u5B9A\u95EE\u8C01\u3002\u6587\u4EF6\u6709\u672A\u4FDD\u5B58\u6539\u52A8\u4F1A\u76F4\u63A5\u62D2\u7EDD\uFF08blame \u53EA\u80FD\u770B\u5230\u78C1\u76D8\u5185\u5BB9\uFF09\u3002', group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, startLine: { type: "number", description: "\u8D77\u59CB\u884C\uFF081 \u8D77\uFF0C\u9ED8\u8BA4 1\uFF09\u3002" }, endLine: { type: "number", description: "\u7ED3\u675F\u884C\uFF08\u542B\uFF09\uFF0C\u9ED8\u8BA4 startLine + 199\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "list_conflicts", title: "\u5217\u51FA\u5408\u5E76\u51B2\u7A81", description: "\u5217\u51FA\u5F53\u524D\u4ED3\u5E93\u91CC\u5904\u4E8E\u5408\u5E76\u51B2\u7A81\u72B6\u6001\u7684\u6587\u4EF6\uFF08\u5DE5\u4F5C\u533A\u4E0E\u6682\u5B58\u533A\u4E24\u5904\u90FD\u770B\uFF09\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: {}, additionalProperties: false } }, { name: "get_symbol_documentation", title: "\u7B26\u53F7\u6587\u6863\u4E0E\u5B9A\u4E49", description: "\u8FD4\u56DE\u67D0\u4F4D\u7F6E\u7684 hover \u6587\u6863\uFF08\u7C7B\u578B\u7B7E\u540D\u3001JSDoc\uFF09\u4EE5\u53CA\u5B83\u7684\u5B9A\u4E49/\u7C7B\u578B\u5B9A\u4E49\u4F4D\u7F6E\u3002\u4F4D\u7F6E\u53EF\u7ED9 line\uFF081 \u8D77\uFF0C\u5217\u53D6\u8BE5\u884C\u9996\u4E2A\u975E\u7A7A\u767D\u5B57\u7B26\uFF09\uFF0C\u4E5F\u53EF\u7ED9 symbol \u540D\u7531\u5DE5\u5177\u81EA\u5DF1\u5B9A\u4F4D\uFF08\u652F\u6301 Class.member\uFF09\u3002\u7528\u6765\u56DE\u7B54\u300C\u8FD9\u4E2A\u51FD\u6570/\u7C7B\u578B\u662F\u4EC0\u4E48\u3001\u7B7E\u540D\u5BF9\u4E0D\u5BF9\u3001\u5728\u54EA\u5B9A\u4E49\u300D\uFF0C\u4E0D\u5FC5\u8BFB\u6574\u4E2A\u6587\u4EF6\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, line: { type: "number", description: "\u884C\u53F7\uFF081 \u8D77\uFF09\u3002\u4E0E symbol \u4E8C\u9009\u4E00\u3002" }, symbol: { type: "string", description: "\u7B26\u53F7\u540D\uFF08\u652F\u6301 Class.member\uFF09\u3002\u7ED9\u4E86\u5C31\u7528\u5B83\u5B9A\u4F4D\uFF0C\u5FFD\u7565 line\u3002" }, occurrence: { type: "number", description: "symbol \u6709\u591A\u4E2A\u540C\u540D\u5019\u9009\u65F6\u53D6\u7B2C\u51E0\u4E2A\uFF080 \u8D77\uFF09\u3002" }, maxChars: { type: "number", description: "\u6BCF\u6761 hover \u6587\u672C\u7684\u5B57\u7B26\u4E0A\u9650\uFF0C\u9ED8\u8BA4 4000\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "get_changed_files", title: "\u5217\u51FA\u6539\u52A8\u6587\u4EF6", description: "\u6309\u72B6\u6001\u5217\u51FA\u6539\u52A8\uFF08staged / modified / untracked / deleted / renamed / conflicted\uFF09\uFF0C\u5E76\u7ED9\u51FA\u6BCF\u79CD\u72B6\u6001\u7684\u8BA1\u6570\u3002\u76F4\u63A5\u8BFB git\uFF0C\u4E0D\u4F9D\u8D56\u7EC8\u7AEF\uFF0C\u56E0\u6B64\u4E0D\u4F1A\u88AB shell \u96C6\u6210\u5361\u4F4F\u3002\u5DE5\u4F5C\u533A\u6839\u672C\u8EAB\u4E0D\u662F\u4ED3\u5E93\u65F6\uFF08\u4E00\u4E2A\u76EE\u5F55\u91CC\u653E\u597D\u51E0\u4E2A checkout\uFF09\u4F1A\u81EA\u52A8\u626B\u63CF\u5DE5\u4F5C\u533A\u5185\u7684\u4ED3\u5E93\uFF1B\u4E5F\u53EF\u4EE5\u7528 repo \u6307\u5B9A\u4E00\u4E2A\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { repo: { type: "string", description: "\u4ED3\u5E93\u8DEF\u5F84\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\u3002\u7701\u7565\u5219\u626B\u63CF\u5DE5\u4F5C\u533A\u5185\u7684\u4ED3\u5E93\u3002" }, maxEntries: { type: "number", description: "\u6BCF\u4E2A\u4ED3\u5E93\u6700\u591A\u8FD4\u56DE\u591A\u5C11\u6761\u660E\u7EC6\uFF0C\u9ED8\u8BA4 200\uFF0C\u4E0A\u9650 2000\u3002" } }, additionalProperties: false } }, { name: "get_call_hierarchy", title: "\u8C03\u7528\u5C42\u7EA7", description: "\u8C01\u8C03\u7528\u8FD9\u4E2A\u7B26\u53F7\uFF08incoming\uFF09\u6216\u5B83\u8C03\u7528\u4E86\u8C01\uFF08outgoing\uFF09\uFF0C\u8DE8\u6587\u4EF6\u7ED3\u6784\u5316\u8FD4\u56DE\uFF0C\u6BD4\u6587\u672C\u641C\u7D22\u53EF\u9760\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\u3002" }, symbol: { type: "string", description: "\u7B26\u53F7\u540D\uFF0C\u5982 gitStatus \u6216 Class.method\uFF1B\u4E0E line \u4E8C\u9009\u4E00\u3002" }, occurrence: { type: "number", description: "\u540C\u540D\u7B26\u53F7\u53D6\u7B2C\u51E0\u4E2A\uFF080 \u8D77\uFF09\u3002" }, line: { type: "number", description: "\u884C\u53F7\uFF081 \u8D77\uFF09\uFF1B\u4E0D\u7ED9 symbol \u65F6\u7528\u3002" }, character: { type: "number", description: "\u5217\u53F7\uFF081 \u8D77\uFF09\uFF1B\u7701\u7565\u5219\u8DF3\u8FC7\u58F0\u660E\u5173\u952E\u5B57\u3002" }, direction: { type: "string", enum: ["incoming", "outgoing"], description: "incoming=\u8C01\u8C03\u7528\u5B83\uFF0Coutgoing=\u5B83\u8C03\u7528\u8C01\u3002\u9ED8\u8BA4 incoming\u3002" }, maxResults: { type: "number", description: "\u6700\u591A\u8FD4\u56DE\u591A\u5C11\u6761\u8C03\u7528\u8FB9\uFF0C\u9ED8\u8BA4 50\uFF0C\u4E0A\u9650 200\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "get_signature_help", title: "\u53C2\u6570\u63D0\u793A", description: "\u5149\u6807\u5904\u8C03\u7528\u7684\u53C2\u6570\u5217\u8868\uFF1A\u7B7E\u540D\u3001\u53C2\u6570\u540D\u3001\u5F53\u524D\u53C2\u6570\u4F4D\u7F6E\u3002\u5199\u4EE3\u7801\u65F6\u4E0D\u7528\u731C\u53C2\u6570\u987A\u5E8F\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\u3002" }, symbol: { type: "string", description: "\u7B26\u53F7\u540D\uFF1B\u7ED9 symbol \u65F6\u5B9A\u4F4D\u5230\u58F0\u660E\u9996\u884C\uFF08\u901A\u5E38\u8FD8\u5F97\u914D line \u843D\u5728\u8C03\u7528\u5904\uFF09\u3002" }, occurrence: { type: "number", description: "\u540C\u540D\u7B26\u53F7\u53D6\u7B2C\u51E0\u4E2A\uFF080 \u8D77\uFF09\u3002" }, line: { type: "number", description: "\u884C\u53F7\uFF081 \u8D77\uFF09\uFF0C\u5E94\u843D\u5728\u8C03\u7528\u62EC\u53F7\u5185\u3002" }, character: { type: "number", description: "\u5217\u53F7\uFF081 \u8D77\uFF09\uFF1B\u7701\u7565\u5219\u8DF3\u8FC7\u58F0\u660E\u5173\u952E\u5B57\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "get_document_links", title: "\u6587\u4EF6\u5185\u94FE\u63A5", description: "\u6587\u4EF6\u91CC\u6240\u6709\u53EF\u8DF3\u8F6C\u7684\u94FE\u63A5\uFF08import \u8BF4\u660E\u7B26\u3001\u8BED\u8A00\u670D\u52A1\u8BA4\u8BC6\u7684 URL\uFF09\uFF0C\u5E26\u89E3\u6790\u76EE\u6807\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\u3002" }, maxResults: { type: "number", description: "\u6700\u591A\u8FD4\u56DE\u591A\u5C11\u6761\uFF0C\u9ED8\u8BA4 100\uFF0C\u4E0A\u9650 500\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "workspace_symbols", title: "\u5168\u5DE5\u4F5C\u533A\u7B26\u53F7\u68C0\u7D22", description: "\u6309\u540D\u5B57\u5728\u6574\u5DE5\u4F5C\u533A\u68C0\u7D22\u7B26\u53F7\uFF08\u5373 VS Code Ctrl+T \u7684\u7D22\u5F15\uFF09\uFF0C\u8FD4\u56DE \u6587\u4EF6:\u884C:\u5217 \u4E0E\u7B26\u53F7\u7C7B\u578B\u3002\u4E0D\u77E5\u9053\u67D0\u4E2A\u7C7B/\u51FD\u6570\u5728\u54EA\u4E2A\u6587\u4EF6\u65F6\u7528\u5B83\uFF0C\u4E0D\u5FC5\u5148\u731C\u76EE\u5F55\u3002provider \u7684 query \u53EA\u5339\u914D\u540D\u5B57\u3001\u4E0D\u8BA4\u7C7B\u578B\uFF0C\u6240\u4EE5 kind \u662F\u5728\u8FD4\u56DE\u7ED3\u679C\u4E0A\u8FC7\u6EE4\u7684\uFF0C\u8FC7\u6EE4\u540E\u7684\u6761\u6570\u624D\u662F\u771F\u5B9E\u6761\u6570\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { query: { type: "string", description: "\u7B26\u53F7\u540D\u6216\u7247\u6BB5\u3002" }, kind: { type: "string", description: "\u53EA\u4FDD\u7559\u67D0\u7C7B\u578B\uFF1AClass / Interface / Function / Method / Property \u7B49\u3002" }, maxResults: { type: "number", description: "\u6700\u591A\u8FD4\u56DE\u591A\u5C11\u6761\uFF0C\u9ED8\u8BA4 50\uFF0C\u4E0A\u9650 200\u3002" } }, required: ["query"], additionalProperties: false } }, { name: "get_usage_stats", title: "\u5DE5\u5177\u8C03\u7528\u7EDF\u8BA1", description: "\u8FD4\u56DE\u672C\u4F1A\u8BDD\uFF08\u6269\u5C55\u6FC0\u6D3B\u4EE5\u6765\uFF09\u6BCF\u4E2A vsab \u5DE5\u5177\u88AB\u8C03\u7528\u8FC7\u591A\u5C11\u6B21\uFF0C\u6309\u6B21\u6570\u964D\u5E8F\u3002\u7528\u6765\u56DE\u7B54\u300Cagent \u5230\u5E95\u6709\u6CA1\u6709\u5728\u7528\u8FD9\u4E9B\u5DE5\u5177\u300D\uFF1A\u6B21\u6570\u4E3A 0 \u7684\u5E38\u7528\u5DE5\u5177\u8BF4\u660E\u90A3\u6761\u5DE5\u4F5C\u8D70\u4E86 bash/python/OPS\u3002reset=true \u5148\u6E05\u96F6\u518D\u8FD4\u56DE\uFF0C\u4FBF\u4E8E\u4ECE\u6B64\u523B\u8D77\u89C2\u5BDF\u3002", group: "sense", dangerous: false, inputSchema: { type: "object", properties: { limit: { type: "number", description: "\u8FD4\u56DE\u7684\u5DE5\u5177\u79CD\u7C7B\u4E0A\u9650\uFF08\u9ED8\u8BA4 50\uFF09\u3002", default: 50 }, reset: { type: "boolean", description: "\u5148\u6E05\u96F6\u518D\u8FD4\u56DE\u3002", default: false } } } }, { name: "propose_edit", title: "\u63D0\u8BAE\u4FEE\u6539\uFF08\u4EBA\u5DE5\u786E\u8BA4\uFF09", description: "\u53EA\u6709\u4EBA\u70B9\u4E86\u63A5\u53D7\u624D\u771F\u6B63\u6539\u52A8\u6587\u4EF6\uFF1A\u6269\u5C55\u4F1A\u6253\u5F00 VS Code diff \u5C55\u793A\u62DF\u6539\u5185\u5BB9\u5E76\u7B49\u5F85\u786E\u8BA4\u3002\u4EFB\u4F55\u975E\u5FAE\u4E0D\u8DB3\u9053\u7684\u6539\u52A8\u90FD\u4F18\u5148\u7528\u5B83\uFF0C\u800C\u4E0D\u662F apply_edit\u3002\u6BCF\u6761 edit \u89C4\u683C\u662F {file, newContent}\u3001{file, oldText, newText} \u6216 {file, startLine, endLine, newText}\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { edits: { type: "array", description: "\u4E00\u8D77\u5E94\u7528\u7684\u4FEE\u6539\u89C4\u683C\u5217\u8868\u3002", items: { type: "object", properties: { file: { type: "string" }, newContent: { type: "string" }, oldText: { type: "string" }, newText: { type: "string" }, startLine: { type: "number" }, endLine: { type: "number" } }, required: ["file"], additionalProperties: false } }, timeoutMs: { type: "number", description: "\u7B49\u5F85\u4EBA\u5DE5\u786E\u8BA4\u7684\u6BEB\u79D2\u6570\uFF08\u9ED8\u8BA4 120000\uFF09\u3002", default: 12e4 } }, required: ["edits"], additionalProperties: false } }, { name: "apply_edit", title: "\u76F4\u63A5\u5E94\u7528\u4FEE\u6539", description: "\u4E0D\u7ECF diff \u9884\u89C8\u76F4\u63A5\u5199\u76D8\u3002\u53D7 vsab.security.approvalMode \u7EA6\u675F\u3002edit \u89C4\u683C\u683C\u5F0F\u4E0E propose_edit \u76F8\u540C\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { edits: { type: "array", items: { type: "object", properties: { file: { type: "string" }, newContent: { type: "string" }, oldText: { type: "string" }, newText: { type: "string" }, startLine: { type: "number" }, endLine: { type: "number" } }, required: ["file"], additionalProperties: false } }, save: { type: "boolean", default: true } }, required: ["edits"], additionalProperties: false } }, { name: "revert_file", title: "\u4E22\u5F03\u7F13\u51B2\u5E76\u91CD\u8F7D\u78C1\u76D8", description: "\u8BA9\u7F16\u8F91\u5668\u4E22\u6389\u5185\u5B58\u7F13\u51B2\u3001\u91CD\u65B0\u8BFB\u78C1\u76D8\u3002\u522B\u7684\u5DE5\u5177\u5728\u7F16\u8F91\u5668\u5916\u6539\u4E86\u6587\u4EF6\u65F6\uFF0C\u7F16\u8F91\u5668\u4E0D\u4F1A\u81EA\u52A8\u91CD\u8F7D\uFF0C\u6B64\u65F6 read_file_range \u8FD4\u56DE\u7684\u662F\u65E7\u5185\u5BB9\uFF1B\u5148\u8C03\u7528\u5B83\u518D\u8BFB\uFF0C\u624D\u80FD\u62FF\u5230\u771F\u5B9E\u6587\u4EF6\u3002\u7F16\u8F91\u5668\u91CC\u6709\u672A\u4FDD\u5B58\u6539\u52A8\u65F6\u9ED8\u8BA4\u62D2\u7EDD\uFF08\u4F20 force: true \u624D\u4E22\u5F03\uFF09\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, force: { type: "boolean", default: false, description: "\u4E3A true \u65F6\u4E22\u5F03\u672A\u4FDD\u5B58\u7684\u7F13\u51B2\u6539\u52A8\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "rename_symbol", title: "\u91CD\u547D\u540D\u7B26\u53F7", description: "\u7531 LSP \u9A71\u52A8\u7684\u5168\u5DE5\u4F5C\u533A\u91CD\u547D\u540D\uFF0C\u8FDE import \u4E00\u8D77\u6539\u3002\n\u6700\u7701\u4E8B\u7684\u7ED9\u6CD5\uFF1Afile + symbol + newName \u2014\u2014 \u5DE5\u5177\u81EA\u5DF1\u5B9A\u4F4D\u58F0\u660E\u5904\u7684\u6807\u8BC6\u7B26\uFF08\u652F\u6301 Class.member\uFF09\uFF0C\u4E0D\u7528\u81EA\u5DF1\u7B97\u5217\u3002\n\u4E5F\u53EF\u4EE5\u76F4\u63A5\u7ED9 line/character \u8BA9\u4F4D\u7F6E\u6B63\u597D\u843D\u5728\u7B26\u53F7\u4E0A\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, symbol: { type: "string", description: "\u7B26\u53F7\u540D\uFF08\u652F\u6301 Class.member\uFF09\u3002\u7ED9\u4E86\u5C31\u81EA\u52A8\u5B9A\u4F4D\uFF0C\u5FFD\u7565 line/character\u3002" }, occurrence: { type: "number", description: "\u540C\u540D\u7B26\u53F7\u6709\u591A\u4E2A\u65F6\u53D6\u7B2C\u51E0\u4E2A\uFF080 \u8D77\uFF09\u3002" }, line: { type: "number", default: 1 }, character: { type: "number", default: 1 }, newName: { type: "string" } }, required: ["file", "newName"], additionalProperties: false } }, { name: "open_files", title: "\u6253\u5F00\u6587\u4EF6", description: "\u5728\u7F16\u8F91\u5668\u91CC\u6253\u5F00\u6587\u4EF6\uFF08\u53EF\u6307\u5B9A\u4F4D\u7F6E\uFF09\uFF0C\u8BA9\u4EBA\u770B\u5230\u667A\u80FD\u4F53\u6B63\u5728\u5904\u7406\u4EC0\u4E48\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { files: { type: "array", items: { type: "object", properties: { file: { type: "string" }, line: { type: "number" }, character: { type: "number" } }, required: ["file"], additionalProperties: false } }, preview: { type: "boolean", default: false }, focus: { type: "boolean", default: true } }, required: ["files"], additionalProperties: false } }, { name: "format_document", title: "\u683C\u5F0F\u5316\u6587\u4EF6", description: "\u5BF9\u67D0\u4E2A\u6587\u4EF6\uFF08\u6216\u5F53\u524D\u6D3B\u52A8\u7F16\u8F91\u5668\uFF09\u8FD0\u884C\u5DF2\u914D\u7F6E\u7684\u683C\u5F0F\u5316\u5668\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" } }, additionalProperties: false } }, { name: "read_file_range", title: "\u8BFB\u53D6\u6587\u4EF6\u7247\u6BB5", description: "\u6309\u7F16\u8F91\u5668\u6240\u89C1\u8BFB\u53D6\u6587\u4EF6\u7684\u82E5\u5E72\u884C\uFF08\u5305\u542B\u672A\u4FDD\u5B58\u7684\u7F13\u51B2\u533A\u5185\u5BB9\uFF09\u3002\u6587\u4EF6\u53EF\u80FD\u662F\u810F\u7684\u65F6\u5019\uFF0C\u4F18\u5148\u7528\u5B83\u800C\u4E0D\u662F shell cat\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, startLine: { type: "integer", minimum: 1, default: 1 }, endLine: { type: "integer", minimum: 1, description: "\u542B\u9996\u542B\u5C3E\u3002\u9ED8\u8BA4\u5230 startLine + 199\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "create_file", title: "\u65B0\u5EFA\u6587\u4EF6", description: "\u65B0\u5EFA\u6587\u4EF6\u5E76\u5199\u5165\u5185\u5BB9\uFF08\u7236\u76EE\u5F55\u81EA\u52A8\u521B\u5EFA\uFF09\uFF0C\u5EFA\u5B8C\u5728\u7F16\u8F91\u5668\u91CC\u6253\u5F00\u3002\u9ED8\u8BA4\u62D2\u7EDD\u8986\u76D6\u5DF2\u5B58\u5728\u7684\u6587\u4EF6\uFF1A\u8981\u6574\u6587\u4EF6\u8986\u76D6\u4F20 overwrite:true\uFF1B\u6539\u5DF2\u6709\u6587\u4EF6\u8BF7\u7528 apply_edit\uFF08\u6709 diff \u5BA1\u9605\u3001\u53EF\u64A4\u9500\uFF09\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\u3002" }, content: { type: "string", description: "\u6587\u4EF6\u5185\u5BB9\uFF0C\u9ED8\u8BA4\u7A7A\u6587\u4EF6\u3002" }, overwrite: { type: "boolean", description: "\u5141\u8BB8\u8986\u76D6\u5DF2\u5B58\u5728\u6587\u4EF6\uFF0C\u9ED8\u8BA4 false\u3002", default: false } }, required: ["file"], additionalProperties: false } }, { name: "rename_file", title: "\u91CD\u547D\u540D/\u79FB\u52A8\u6587\u4EF6", description: "\u5728\u78C1\u76D8\u4E0A\u91CD\u547D\u540D\u6216\u79FB\u52A8\u6587\u4EF6\uFF08\u53EF\u8DE8\u76EE\u5F55\uFF09\uFF0C\u5DF2\u6253\u5F00\u7684\u7F16\u8F91\u5668\u7F13\u51B2\u8DDF\u7740\u8D70\u3002import/\u5F15\u7528\u4E0D\u4F1A\u81EA\u52A8\u6539\u5199\u2014\u2014\u90A3\u662F LSP \u7B26\u53F7\u91CD\u547D\u540D\u7684\u4E8B\uFF0C\u6309\u7B26\u53F7\u6539\u8BF7\u7528 rename_symbol\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u73B0\u6709\u6587\u4EF6\u8DEF\u5F84\u3002" }, to: { type: "string", description: "\u65B0\u8DEF\u5F84\uFF08\u53EF\u542B\u76EE\u5F55\uFF09\u3002" }, overwrite: { type: "boolean", description: "\u5141\u8BB8\u8986\u76D6\u76EE\u6807\u6587\u4EF6\uFF0C\u9ED8\u8BA4 false\u3002", default: false } }, required: ["file", "to"], additionalProperties: false } }, { name: "code_actions", title: "\u5FEB\u901F\u4FEE\u590D / \u6E90\u7801\u52A8\u4F5C", description: '\u5217\u51FA\u67D0\u4F4D\u7F6E\u53EF\u7528\u7684 code action\uFF08\u5FEB\u901F\u4FEE\u590D\u3001source.organizeImports\u3001source.fixAll\uFF09\uFF0C\u5E76\u53EF\u5E94\u7528\u5176\u4E2D\u4E00\u4E2A\u3002\u8865 import\u3001\u4FEE\u7C7B\u578B\u9519\u8BEF\u8FD9\u7C7B\u6539\u52A8\u5E94\u7531 provider \u751F\u6210\uFF0C\u4E0D\u8981\u51ED\u8BB0\u5FC6\u624B\u5199 import\u3002\u4F8B\uFF1Akind="source.organizeImports" \u6574\u7406\u5BFC\u5165\uFF1Bapply:true \u5E94\u7528\u9996\u9009\u52A8\u4F5C\uFF1Btitle \u7CBE\u786E\u6307\u5B9A\u67D0\u4E00\u6761\u3002', group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6587\u4EF6\u8DEF\u5F84\u3002" }, line: { type: "number", description: "\u884C\u53F7\uFF081 \u8D77\uFF0C\u9ED8\u8BA4 1\uFF09\u3002", default: 1 }, character: { type: "number", description: "\u5217\u53F7\uFF081 \u8D77\uFF0C\u9ED8\u8BA4 1\uFF09\u3002", default: 1 }, endLine: { type: "number", description: "\u8303\u56F4\u7ED3\u675F\u884C\uFF08\u53EF\u9009\uFF0C\u9ED8\u8BA4\u4E0E line \u540C\uFF09\u3002" }, endCharacter: { type: "number", description: "\u8303\u56F4\u7ED3\u675F\u5217\uFF08\u53EF\u9009\uFF09\u3002" }, kind: { type: "string", description: "\u53EA\u53D6\u67D0\u7C7B\u52A8\u4F5C\uFF1Aquickfix / source.organizeImports / source.fixAll\u3002" }, apply: { type: "boolean", description: "true \u65F6\u5E94\u7528\u9996\u9009\u52A8\u4F5C\uFF08isPreferred\uFF09\uFF0C\u6CA1\u6709\u9996\u9009\u5219\u53D6\u7B2C\u4E00\u6761\u3002" }, title: { type: "string", description: "\u6309 title \u7CBE\u786E\u5E94\u7528\u67D0\u4E00\u6761\u52A8\u4F5C\u3002" } }, required: ["file"], additionalProperties: false } }, { name: "replace_symbol_body", title: "\u6309\u7B26\u53F7\u66FF\u6362\u58F0\u660E", description: "\u7528\u7B26\u53F7\u540D\u66FF\u6362\u6574\u4E2A\u58F0\u660E\uFF08\u7B7E\u540D + \u51FD\u6570\u4F53\uFF09\uFF0C\u4E0D\u7528\u6570\u884C\u53F7\u3002\u884C\u53F7\u5728\u6587\u4EF6\u53D8\u52A8\u540E\u5FC5\u7136\u5931\u6548\uFF0C\u800C\u7B26\u53F7\u8303\u56F4\u7531\u8BED\u8A00\u670D\u52A1\u7ED9\u51FA\uFF0C\u6539\u9519\u8303\u56F4\u4F1A\u6574\u6BB5\u5220\u6389\u4E0B\u4E00\u4E2A\u51FD\u6570\u2014\u2014\u8FD9\u662F\u884C\u53F7\u7F16\u8F91\u6700\u8D35\u7684\u9519\u3002\u540C\u540D\u7B26\u53F7\u6709\u591A\u4E2A\u65F6\u76F4\u63A5\u62A5\u9519\u5E76\u5217\u51FA\u5019\u9009\uFF0C\u9700\u7528 occurrence \u6307\u5B9A\uFF080 \u8D77\uFF09\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, symbol: { type: "string", description: '\u7B26\u53F7\u8DEF\u5F84\uFF0C\u5982 "Class.method" \u6216\u9876\u5C42\u51FD\u6570\u540D\u3002' }, body: { type: "string", description: "\u65B0\u7684\u5B8C\u6574\u58F0\u660E\u6587\u672C\uFF08\u542B\u7B7E\u540D\u4E0E\u51FD\u6570\u4F53\uFF09\u3002" }, occurrence: { type: "number", description: "\u540C\u540D\u5019\u9009\u91CC\u53D6\u7B2C\u51E0\u4E2A\uFF080 \u8D77\uFF09\uFF1B\u7701\u7565\u5219\u8981\u6C42\u552F\u4E00\u5339\u914D\u3002" } }, required: ["file", "symbol", "body"], additionalProperties: false } }, { name: "insert_after_symbol", title: "\u5728\u7B26\u53F7\u540E\u63D2\u5165", description: "\u5728\u67D0\u4E2A\u7B26\u53F7\u58F0\u660E\u7ED3\u675F\u4E4B\u540E\u63D2\u5165\u6587\u672C\uFF08\u65B0\u51FD\u6570\u3001\u65B0\u5BFC\u51FA\u3001\u4E0B\u4E00\u4E2A\u65B9\u6CD5\uFF09\u3002\u4E0D\u9700\u8981\u77E5\u9053\u884C\u53F7\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, symbol: { type: "string" }, text: { type: "string", description: "\u8981\u63D2\u5165\u7684\u6587\u672C\uFF08\u53EF\u591A\u884C\uFF09\u3002" }, occurrence: { type: "number" } }, required: ["file", "symbol", "text"], additionalProperties: false } }, { name: "insert_before_symbol", title: "\u5728\u7B26\u53F7\u524D\u63D2\u5165", description: "\u5728\u67D0\u4E2A\u7B26\u53F7\u58F0\u660E\u4E4B\u524D\u63D2\u5165\u6587\u672C\uFF08import\u3001\u8F85\u52A9\u51FD\u6570\u3001\u6587\u6863\u6CE8\u91CA\uFF09\u3002\u4E0D\u9700\u8981\u77E5\u9053\u884C\u53F7\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, symbol: { type: "string" }, text: { type: "string" }, occurrence: { type: "number" } }, required: ["file", "symbol", "text"], additionalProperties: false } }, { name: "copy_file", title: "\u590D\u5236\u6587\u4EF6", description: "\u6309\u5B57\u8282\u590D\u5236\u6587\u4EF6\uFF08\u7236\u76EE\u5F55\u81EA\u52A8\u521B\u5EFA\uFF09\u3002\u9ED8\u8BA4\u62D2\u7EDD\u8986\u76D6\u5DF2\u5B58\u5728\u7684\u76EE\u6807\uFF1B\u4E0E rename_file \u4E0D\u540C\uFF0C\u6E90\u6587\u4EF6\u4FDD\u7559\u3002", group: "edit", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u6E90\u6587\u4EF6\u8DEF\u5F84\u3002" }, to: { type: "string", description: "\u76EE\u6807\u8DEF\u5F84\u3002" }, overwrite: { type: "boolean", description: "\u5141\u8BB8\u8986\u76D6\u76EE\u6807\uFF0C\u9ED8\u8BA4 false\u3002", default: false } }, required: ["file", "to"], additionalProperties: false } }, { name: "git_stage", title: "\u6682\u5B58 / \u53D6\u6D88\u6682\u5B58", description: "\u628A\u4E00\u4E2A\u6216\u591A\u4E2A\u8DEF\u5F84\u52A0\u5165 git \u7D22\u5F15\uFF08unstage:true \u5219\u53D6\u6D88\u6682\u5B58\uFF09\u3002\u4F1A\u6539\u4ED3\u5E93\u72B6\u6001\uFF0C\u9700\u5BA1\u6279\u3002", group: "edit", dangerous: true, inputSchema: { type: "object", properties: { repo: { type: "string", description: "\u4ED3\u5E93\u8DEF\u5F84\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\uFF09\uFF1B\u7701\u7565\u7528\u5DE5\u4F5C\u533A\u6839\u3002" }, paths: { type: "array", items: { type: "string" }, description: "\u4ED3\u5E93\u76F8\u5BF9\u7684\u8DEF\u5F84\u5217\u8868\uFF1B\u7701\u7565\u5219\u6574\u4ED3\u5E93\uFF08stage \u7528 add -A\uFF0Cunstage \u7528 reset HEAD\uFF09\u3002" }, unstage: { type: "boolean", description: "true \u53D6\u6D88\u6682\u5B58\uFF08git reset HEAD\uFF09\u3002" }, maxEntries: { type: "number", description: "\u8FD4\u56DE\u7684\u72B6\u6001\u660E\u7EC6\u6761\u6570\uFF0C\u9ED8\u8BA4 200\uFF0C\u4E0A\u9650 2000\u3002" } }, additionalProperties: false } }, { name: "execute_command", title: "\u5728\u96C6\u6210\u7EC8\u7AEF\u6267\u884C", description: "\u5728 VS Code \u96C6\u6210\u7EC8\u7AEF\u91CC\u6267\u884C shell \u547D\u4EE4\uFF0C\u8BA9\u4EBA\u80FD\u770B\u89C1\uFF0C\u5E76\u901A\u8FC7 shell \u96C6\u6210\u6355\u83B7\u8F93\u51FA\u4E0E\u9000\u51FA\u7801\u3002\u7EC8\u7AEF\u6CA1\u6709 shell \u96C6\u6210\u65F6\uFF0C\u547D\u4EE4\u6539\u4E3A\u6269\u5C55\u5BBF\u4E3B\u7684\u5B50\u8FDB\u7A0B\u6267\u884C\uFF0C\u8F93\u51FA\u4E0E\u9000\u51FA\u7801\u4ECD\u7136\u8FD4\u56DE\uFF08\u770B\u7ED3\u679C\u91CC\u7684 executedIn\uFF09\u3002\u4E0E\u667A\u80FD\u4F53\u81EA\u5E26\u7684 bash \u4E0D\u540C\uFF1A\u8FDB\u7A0B\u7EE7\u627F\u7F16\u8F91\u5668\u7684\u5DE5\u4F5C\u533A\u73AF\u5883\uFF0C\u800C\u4E14\u59CB\u7EC8\u53EF\u89C1\u3002", group: "run", dangerous: true, inputSchema: { type: "object", properties: { command: { type: "string", description: "\u8981\u6267\u884C\u7684\u547D\u4EE4\u884C\u3002" }, cwd: { type: "string", description: "\u5DE5\u4F5C\u76EE\u5F55\uFF0C\u9ED8\u8BA4\u5DE5\u4F5C\u533A\u6839\uFF08\u4E0D\u662F VS Code \u5B89\u88C5\u76EE\u5F55\uFF09\u3002" }, name: { type: "string", description: "\u7EC8\u7AEF\u540D\uFF1B\u590D\u7528\u540C\u540D\u53EF\u628A\u5386\u53F2\u7559\u5728\u540C\u4E00\u4E2A\u7EC8\u7AEF\u91CC\u3002" }, timeoutMs: { type: "number", default: 12e4 }, show: { type: "boolean", default: true } }, required: ["command"], additionalProperties: false } }, { name: "get_terminal_output", title: "\u8BFB\u53D6\u7EC8\u7AEF\u8F93\u51FA", description: "\u8BFB\u53D6 execute_command \u542F\u52A8\u7684\u7EC8\u7AEF\u5DF2\u6355\u83B7\u7684\u8F93\u51FA\uFF08\u5DF2\u53BB ANSI \u8F6C\u4E49\uFF09\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { name: { type: "string", description: "\u7EC8\u7AEF\u540D\u3002\u7701\u7565\u5219\u53D6\u6700\u8FD1\u7684\u4E00\u4E2A\u3002" }, maxChars: { type: "number", default: 8e3 }, tailLines: { type: "number", description: "\u53EA\u4FDD\u7559\u6700\u540E N \u884C\uFF08\u770B\u957F\u65E5\u5FD7\u7684\u7ED3\u5C3E\u7ED3\u8BBA\uFF09\u3002" } }, additionalProperties: false } }, { name: "list_terminals", title: "\u5217\u51FA\u7EC8\u7AEF", description: "\u5217\u51FA\u7531\u667A\u80FD\u4F53\u6865\u7BA1\u7406\u7684\u7EC8\u7AEF\uFF0C\u542B\u8FD0\u884C\u72B6\u6001\u4E0E\u5DF2\u6355\u83B7\u7684\u5B57\u8282\u6570\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: {}, additionalProperties: false } }, { name: "run_and_check", title: "\u6267\u884C\u5E76\u81EA\u68C0\u8BCA\u65AD", description: "\u5728\u96C6\u6210\u7EC8\u7AEF\u8DD1\u547D\u4EE4\uFF0C\u7136\u540E\u5BF9\u6BD4\u547D\u4EE4\u524D\u540E\u7684\u8BED\u8A00\u670D\u52A1\u8BCA\u65AD\uFF0C\u8FD4\u56DE exitCode\u3001\u8F93\u51FA\u3001\u65B0\u589E\u8BCA\u65AD\uFF08introduced\uFF09\u3001\u88AB\u6D88\u9664\u7684\u8BCA\u65AD\uFF08fixed\uFF09\u4E0E\u5269\u4F59\u603B\u6570\u3002\u9ED8\u8BA4\u53EA\u68C0\u67E5 git \u53D8\u66F4\u7684\u6587\u4EF6\uFF0C\u4E5F\u53EF\u7528 files \u7CBE\u786E\u9650\u5B9A\u3002\u8FD9\u662F\u81EA\u9A8C\u95ED\u73AF\uFF1A\u6539\u5B8C\u4EE3\u7801\u8DD1\u4E00\u6B21\u5C31\u77E5\u9053\u81EA\u5DF1\u6709\u6CA1\u6709\u628A\u4E1C\u897F\u5F04\u574F\uFF0C\u4E0D\u7528\u518D\u624B\u52A8 get_diagnostics \u62FC\u5BF9\u3002", group: "run", dangerous: true, inputSchema: { type: "object", properties: { command: { type: "string", description: "\u8981\u6267\u884C\u7684\u547D\u4EE4\u884C\u3002" }, cwd: { type: "string", description: "\u5DE5\u4F5C\u76EE\u5F55\uFF0C\u9ED8\u8BA4\u5DE5\u4F5C\u533A\u6839\u3002" }, name: { type: "string", description: "\u7EC8\u7AEF\u540D\uFF1B\u590D\u7528\u540C\u540D\u53EF\u628A\u5386\u53F2\u7559\u5728\u540C\u4E00\u4E2A\u7EC8\u7AEF\u91CC\u3002" }, timeoutMs: { type: "number", default: 12e4 }, show: { type: "boolean", default: true }, files: { type: "array", items: { type: "string" }, description: "\u53EA\u68C0\u67E5\u8FD9\u4E9B\u6587\u4EF6\uFF08\u5DE5\u4F5C\u533A\u76F8\u5BF9\u6216\u7EDD\u5BF9\u8DEF\u5F84\uFF09\uFF1B\u7ED9\u5B9A\u65F6\u4E0D\u518D\u8D70 git \u53D8\u66F4\u96C6\u3002" }, changedOnly: { type: "boolean", default: true, description: "\u672A\u7ED9 files \u65F6\u662F\u5426\u53EA\u770B git \u53D8\u66F4\u6587\u4EF6\uFF1Bfalse \u5219\u770B\u5168\u5DE5\u4F5C\u533A\u3002" }, settleMs: { type: "number", default: 2500, description: "\u547D\u4EE4\u7ED3\u675F\u540E\u6700\u5C11\u7B49\u8BED\u8A00\u670D\u52A1\u5237\u65B0\u8BCA\u65AD\u7684\u6BEB\u79D2\u6570\uFF08\u4E0A\u9650 8000\uFF09\uFF1B\u8BCA\u65AD\u770B\u8D77\u6765\u6CA1\u53D8\u65F6\u4F1A\u81EA\u52A8\u518D\u7B49\u6700\u591A 5000ms\u3002" }, maxResults: { type: "number", default: 80 }, severities: { type: "array", items: { type: "string", enum: ["error", "warning", "information", "hint"] }, description: "\u8981\u5BF9\u6BD4\u7684\u8BCA\u65AD\u7EA7\u522B\uFF0C\u9ED8\u8BA4 [error, warning]\u3002" } }, required: ["command"], additionalProperties: false } }, { name: "debug_state", title: "\u8C03\u8BD5\u72B6\u6001", description: "\u62A5\u544A\u662F\u5426\u6709\u8C03\u8BD5\u4F1A\u8BDD\u5728\u8FD0\u884C\u3001\u5176\u7C7B\u578B\u4EE5\u53CA\u65AD\u70B9\u6570\u91CF\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: {}, additionalProperties: false } }, { name: "debug_start", title: "\u542F\u52A8\u8C03\u8BD5", description: "\u6309 launch \u914D\u7F6E\u540D\u3001\u6309\u8C03\u8BD5\u5668\u7C7B\u578B\uFF0C\u6216\u7ED9\u4E00\u4EFD\u5B8C\u6574\u914D\u7F6E\u5BF9\u8C61\u6765\u542F\u52A8\u8C03\u8BD5\u4F1A\u8BDD\u3002\u8BA9\u667A\u80FD\u4F53\u53EF\u4EE5\u4E0B\u65AD\u70B9\u3001\u770B\u771F\u5B9E\u8FD0\u884C\u65F6\u72B6\u6001\uFF0C\u800C\u4E0D\u662F\u9760\u731C\u3002", group: "run", dangerous: true, inputSchema: { type: "object", properties: { name: { type: "string", description: "\u5DF2\u5B58\u5728\u7684 launch.json \u914D\u7F6E\u540D\u3002" }, type: { type: "string", description: "\u8C03\u8BD5\u5668\u7C7B\u578B\uFF0C\u4F8B\u5982 node\u3001python\u3001go\u3001lldb\u3002" }, request: { type: "string", enum: ["launch", "attach"], default: "launch" }, program: { type: "string" }, args: { type: "array", items: { type: "string" } }, cwd: { type: "string" }, configuration: { type: "object", description: "\u5B8C\u6574\u7684 DebugConfiguration \u5BF9\u8C61\uFF08\u4F1A\u8986\u76D6\u5176\u5B83\u5B57\u6BB5\uFF09\u3002" }, noDebug: { type: "boolean", default: false }, file: { type: "string", description: "\u53EA\u7ED9\u6587\u4EF6\u65F6\u7684\u5FEB\u6377\u65B9\u5F0F\uFF08\u7B49\u4EF7\u4E8E type=node + program\uFF09\uFF0C\u76F8\u5BF9 workspace \u6839\u3002" } }, additionalProperties: false } }, { name: "debug_stop", title: "\u505C\u6B62\u8C03\u8BD5", description: "\u505C\u6B62\u5F53\u524D\u6D3B\u52A8\u7684\u8C03\u8BD5\u4F1A\u8BDD\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: {}, additionalProperties: false } }, { name: "set_breakpoints", title: "\u8BBE\u7F6E\u65AD\u70B9", description: "\u5728\u6587\u4EF6\u7684\u6307\u5B9A\u884C\uFF08\u4ECE 1 \u5F00\u59CB\uFF09\u8BBE\u7F6E\u6E90\u7801\u65AD\u70B9\u3002\u65E0\u6761\u4EF6\u65AD\u70B9\u7528 lines\uFF1B\u9700\u8981\u300C\u53EA\u5728\u8FD9\u4E2A id \u4E0A\u505C\u300D\u65F6\u7528 breakpoints\uFF0C\u6BCF\u9879\u53EF\u5E26 condition\uFF08\u8868\u8FBE\u5F0F\u4E3A\u771F\u624D\u505C\uFF09/ hitCondition\uFF08\u547D\u4E2D\u6B21\u6570\uFF09/ logMessage\uFF08logpoint\uFF0C\u4E0D\u6682\u505C\u53EA\u6253\u65E5\u5FD7\uFF09\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, lines: { type: "array", items: { type: "integer", minimum: 1 }, description: "\u65E0\u6761\u4EF6\u65AD\u70B9\u884C\u53F7\u3002" }, enabled: { type: "boolean", default: true }, breakpoints: { type: "array", description: "\u5E26\u6761\u4EF6\u7684\u65AD\u70B9\uFF08\u4E0E lines \u53EF\u540C\u65F6\u7ED9\uFF09\u3002", items: { type: "object", properties: { line: { type: "integer", minimum: 1 }, enabled: { type: "boolean" }, condition: { type: "string", description: "\u6761\u4EF6\u8868\u8FBE\u5F0F\uFF0C\u5982 `i === 3`\u3002" }, hitCondition: { type: "string", description: "\u547D\u4E2D\u6B21\u6570\uFF0C\u5982 `5` \u6216 `5-`\u3002" }, logMessage: { type: "string", description: "logpoint \u6A21\u677F\uFF0C\u5982 `i={i}`\uFF1B\u7ED9\u4E86\u5C31\u4E0D\u6682\u505C\u3002" } }, required: ["line"], additionalProperties: false } } }, required: ["file"], additionalProperties: false } }, { name: "preview_url", title: "\u9884\u89C8 URL", description: "\u5728\u6D4F\u89C8\u5668\u91CC\u6253\u5F00\u4E00\u4E2A URL\uFF08\u901A\u5E38\u662F\u672C\u5730\u5F00\u53D1\u670D\u52A1\u5668\uFF09\uFF0C\u8BA9\u4EBA\u770B\u5230\u667A\u80FD\u4F53\u6B63\u5728\u63A8\u7406\u7684\u90A3\u4E2A\u9875\u9762\u3002", group: "collaborate", dangerous: false, inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"], additionalProperties: false } }, { name: "debug_continue", title: "\u7EE7\u7EED\u6267\u884C", description: "\u8BA9\u505C\u4F4F\u7684\u7A0B\u5E8F\u7EE7\u7EED\u8DD1\uFF08DAP continue\uFF09\uFF0C\u8DD1\u5230\u4E0B\u4E00\u4E2A\u65AD\u70B9\u6216\u7ED3\u675F\u3002\u591A\u65AD\u70B9\u8C03\u8BD5\u7684\u5FC5\u9700\u80FD\u529B \u2014\u2014 \u53EA\u6709 debug_stop \u65F6\u53EA\u80FD\u4E22\u6389\u6574\u4E2A\u4F1A\u8BDD\u3002\u4E0D\u7ED9 threadId \u65F6\u53D6\u7B2C\u4E00\u4E2A\u7EBF\u7A0B\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { threadId: { type: "integer", description: "\u7EBF\u7A0B id\uFF08debug_threads \u8FD4\u56DE\uFF09\u3002" } }, additionalProperties: false } }, { name: "debug_pause", title: "\u6682\u505C\u7A0B\u5E8F", description: "\u6682\u505C\u6B63\u5728\u8FD0\u884C\u7684\u7EBF\u7A0B\uFF08DAP pause\uFF09\uFF0C\u7528\u4E8E\u6CA1\u6709\u65AD\u70B9\u3001\u4F46\u60F3\u770B\u7A0B\u5E8F\u6B64\u523B\u5728\u54EA\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { threadId: { type: "integer", description: "\u7EBF\u7A0B id\u3002" } }, additionalProperties: false } }, { name: "clear_breakpoints", title: "\u6E05\u9664\u65AD\u70B9", description: "\u6E05\u7A7A\u65AD\u70B9\uFF1A\u4E0D\u7ED9 file \u65F6\u6E05\u5168\u90E8\uFF0C\u7ED9\u4E86\u53EA\u6E05\u8BE5\u6587\u4EF6\u7684\u3002\u65AD\u70B9\u662F\u7D2F\u79EF\u7684\uFF08set_breakpoints \u4E0D\u8986\u76D6\uFF09\uFF0C\u8FDE\u7EED\u51E0\u6B21\u4E0B\u65AD\u70B9\u540E\u4F1A\u5806\u4E00\u5806\u8FC7\u671F\u65AD\u70B9\uFF0C\u8C03\u5B8C\u4E00\u5904\u8981\u8BB0\u5F97\u6E05\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string", description: "\u53EA\u6E05\u8FD9\u4E2A\u6587\u4EF6\u7684\u65AD\u70B9\u3002" } }, additionalProperties: false } }, { name: "debug_threads", title: "\u8C03\u8BD5\u7EBF\u7A0B", description: "\u5217\u51FA\u6D3B\u52A8\u8C03\u8BD5\u4F1A\u8BDD\u91CC\u7684\u7EBF\u7A0B\uFF08DAP threads\uFF09\u3002\u7A0B\u5E8F\u505C\u5728\u65AD\u70B9\u4E0A\u65F6\u624D\u6709\u610F\u4E49\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: {}, additionalProperties: false } }, { name: "debug_stack", title: "\u8C03\u7528\u6808", description: "\u8BFB\u5F53\u524D\u6808\u5E27\uFF08DAP stackTrace\uFF09\uFF0C\u56DE\u51FD\u6570\u540D\u4E0E \u6587\u4EF6:\u884C:\u5217\u3002\u4E0D\u7ED9 threadId \u65F6\u53D6\u7B2C\u4E00\u4E2A\u7EBF\u7A0B\u3002\u914D\u5408 debug_evaluate \u5C31\u80FD\u5728\u771F\u5B9E\u8FD0\u884C\u65F6\u4E0A\u67E5\u503C\uFF0C\u800C\u4E0D\u662F\u9760\u8BFB\u4EE3\u7801\u731C\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { threadId: { type: "integer", description: "\u7EBF\u7A0B id\uFF1B\u7701\u7565\u5219\u7528\u7B2C\u4E00\u4E2A\u7EBF\u7A0B\u3002" }, levels: { type: "integer", minimum: 1, maximum: 200, default: 20 } }, additionalProperties: false } }, { name: "debug_evaluate", title: "\u5728\u5E27\u4E0A\u6C42\u503C", description: "\u5728\u6307\u5B9A\u6808\u5E27\u4E0A\u6C42\u503C\uFF08DAP evaluate\uFF09\uFF0C\u7528\u4E8E\u8BFB\u53D8\u91CF\u3001\u8C03\u7528\u7EAF\u51FD\u6570\u3001\u786E\u8BA4\u8FD0\u884C\u65F6\u771F\u5B9E\u503C\u3002frameId \u6765\u81EA debug_stack \u7684\u8FD4\u56DE\uFF1B\u7701\u7565\u5219\u5728\u9876\u5C42\u6C42\u503C\u3002\u8868\u8FBE\u5F0F\u7531\u88AB\u8C03\u8BD5\u7A0B\u5E8F\u6267\u884C\uFF0C\u5C5E\u5371\u9669\u64CD\u4F5C\u3002", group: "run", dangerous: true, inputSchema: { type: "object", properties: { expression: { type: "string", description: "\u8981\u6267\u884C\u7684\u8868\u8FBE\u5F0F\uFF0C\u4F8B\u5982 `user.name` \u6216 `count + 1`\u3002" }, frameId: { type: "integer", description: "\u6808\u5E27 id\uFF08debug_stack \u8FD4\u56DE\uFF09\u3002\u7701\u7565\u65F6\u81EA\u52A8\u53D6\u7B2C\u4E00\u4E2A\u5E27\uFF1B\u4E0D\u53D6\u5E27\u4F1A\u5728\u5168\u5C40\u6C42\u503C\uFF0C\u5C40\u90E8\u53D8\u91CF\u5168\u90E8\u4E0D\u53EF\u89C1\u3002" }, threadId: { type: "integer", description: "\u7EBF\u7A0B id\uFF1B\u7ED9\u4E86 frameId \u65F6\u53EF\u7701\u7565\u3002" }, context: { type: "string", enum: ["watch", "repl", "hover", "clipboard", "variables"], default: "watch" } }, required: ["expression"], additionalProperties: false } }, { name: "debug_scopes", title: "\u8C03\u8BD5\u4F5C\u7528\u57DF", description: "\u53D6\u67D0\u4E2A\u6808\u5E27\u7684\u53EF\u89C1\u4F5C\u7528\u57DF\uFF08DAP scopes\uFF0C\u901A\u5E38\u662F Local/Closure/Global\uFF09\uFF0C\u6BCF\u4E2A\u4F5C\u7528\u57DF\u5E26 variablesReference\u3002frameId \u6765\u81EA debug_stack\uFF1B\u63A5\u7740\u7528 debug_variables \u5C55\u5F00\u5177\u4F53\u53D8\u91CF\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { frameId: { type: "integer", description: "\u6808\u5E27 id\uFF08debug_stack \u8FD4\u56DE\uFF09\u3002" } }, required: ["frameId"], additionalProperties: false } }, { name: "debug_variables", title: "\u5C55\u5F00\u53D8\u91CF", description: "\u5C55\u5F00\u4E00\u4E2A\u53D8\u91CF\u5BB9\u5668\uFF08DAP variables\uFF09\uFF1A\u53D8\u91CF\u540D\u3001\u503C\u3001\u7C7B\u578B\uFF0C\u5B50\u9879\u81EA\u5E26\u65B0\u7684 variablesReference \u53EF\u7EE7\u7EED\u5C55\u5F00\u3002variablesReference \u6765\u81EA debug_scopes \u6216 debug_evaluate\u3002", group: "run", dangerous: false, inputSchema: { type: "object", properties: { variablesReference: { type: "integer", description: "debug_scopes / debug_evaluate \u8FD4\u56DE\u7684\u5F15\u7528\u53F7\u3002" }, depth: { type: "integer", minimum: 1, maximum: 500, default: 200, description: "\u6700\u591A\u56DE\u591A\u5C11\u9879\u3002" } }, required: ["variablesReference"], additionalProperties: false } }, { name: "focus_editor", title: "\u805A\u7126\u7F16\u8F91\u5668\u4F4D\u7F6E", description: "\u628A\u5149\u6807/\u9009\u533A\u79FB\u5230\u67D0\u4E2A\u4F4D\u7F6E\u5E76\u6EDA\u52A8\u5230\u53EF\u89C1\uFF0C\u8BA9\u4EBA\u770B\u5411\u667A\u80FD\u4F53\u6240\u6307\u7684\u90A3\u4E00\u884C\u3002", group: "collaborate", dangerous: false, inputSchema: { type: "object", properties: { file: { type: "string" }, line: { type: "number" }, character: { type: "number" }, reveal: { type: "boolean", default: true } }, additionalProperties: false } }, { name: "list_vscode_commands", title: "\u5217\u51FA VS Code \u547D\u4EE4", description: "\u68C0\u7D22\u547D\u4EE4\u9762\u677F\u6CE8\u518C\u8868\uFF0C\u627E\u51FA\u53EF\u7528\u7684\u547D\u4EE4 id\u3002", group: "collaborate", dangerous: false, inputSchema: { type: "object", properties: { filter: { type: "string" }, max: { type: "number", default: 200 } }, additionalProperties: false } }, { name: "execute_vscode_command", title: "\u6267\u884C VS Code \u547D\u4EE4", description: "\u6267\u884C\u4E00\u4E2A VS Code \u547D\u4EE4 id\u3002\u53EA\u5141\u8BB8\u547D\u4E2D vsab.security.commandAllowlist \u7684 id\uFF0C\u4E14\u6BCF\u6B21\u6267\u884C\u90FD\u8981\u4EBA\u786E\u8BA4\u3002", group: "collaborate", dangerous: true, inputSchema: { type: "object", properties: { command: { type: "string" }, args: { type: "array", items: {} } }, required: ["command"], additionalProperties: false } }, { name: "show_message", title: "\u5411\u4EBA\u663E\u793A\u6D88\u606F", description: "\u5728 VS Code \u901A\u77E5\u533A\u663E\u793A\u4E00\u6761\u7B80\u77ED\u72B6\u6001\u6D88\u606F\u3002", group: "collaborate", dangerous: false, inputSchema: { type: "object", properties: { message: { type: "string" }, level: { type: "string", enum: ["info", "warning", "error"], default: "info" } }, required: ["message"], additionalProperties: false } }];

// src/cli.ts
var path3 = __toESM(require("path"));

// src/transport/backend.ts
var net2 = __toESM(require("net"));

// src/transport/launch.ts
var import_child_process = require("child_process");
var fs = __toESM(require("fs"));
var net = __toESM(require("net"));
var path = __toESM(require("path"));
var DEFAULT_TIMEOUT_MS = 9e4;
var DEFAULT_POLL_MS = 400;
var DEFAULT_RETRY_MS = 3e4;
var DEFAULT_MAX_LAUNCHES = 2;
function sleep(ms) {
  return new Promise((resolve3) => setTimeout(resolve3, ms));
}
function probeChannel(channel, timeoutMs = 300) {
  return new Promise((resolve3) => {
    const socket = net.createConnection(channel);
    let settled = false;
    const settle = (alive) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve3(alive);
    };
    socket.setTimeout(timeoutMs, () => settle(false));
    socket.once("connect", () => settle(true));
    socket.once("error", () => settle(false));
  });
}
function codeCandidates() {
  const out = [];
  const push = (candidate) => {
    if (candidate && !out.includes(candidate)) out.push(candidate);
  };
  push(process.env.VSAB_CODE_PATH);
  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA;
    const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
    const programFilesX86 = process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
    if (local) {
      push(path.join(local, "Programs", "Microsoft VS Code", "Code.exe"));
      push(path.join(local, "Programs", "Microsoft VS Code Insiders", "Code.exe"));
    }
    push(path.join(programFiles, "Microsoft VS Code", "Code.exe"));
    push(path.join(programFilesX86, "Microsoft VS Code", "Code.exe"));
    for (const dir of (process.env.PATH ?? "").split(";")) {
      if (!dir) continue;
      push(path.join(dir, "Code.exe"));
      push(path.join(dir, "code.cmd"));
    }
  } else if (process.platform === "darwin") {
    push("/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code");
    push("/usr/local/bin/code");
    push(path.join(process.env.HOME ?? "", ".local", "bin", "code"));
  } else {
    for (const dir of (process.env.PATH ?? "").split(":")) {
      if (!dir) continue;
      push(path.join(dir, "code"));
    }
    push("/snap/bin/code");
    push("/usr/share/code/bin/code");
  }
  return out;
}
function exists(p) {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}
function findCode() {
  return codeCandidates().find(exists);
}
function findExtensionFolders() {
  const home = process.env.USERPROFILE ?? process.env.HOME ?? "";
  const roots = [path.join(home, ".vscode", "extensions"), path.join(home, ".vscode-insiders", "extensions")];
  const found = [];
  for (const root of roots) {
    if (!exists(root)) continue;
    try {
      for (const name of fs.readdirSync(root)) {
        if (/^vsab\.vscode-agent-bridge-/i.test(name) || /vscode-agent-bridge/i.test(name)) found.push(path.join(root, name));
      }
    } catch {
    }
  }
  return found;
}
function diagnose(workspace, channel, waitedMs) {
  const lines = [
    "\u7B49\u4E86 " + Math.round(waitedMs / 1e3) + " \u79D2\uFF0C\u901A\u9053 " + channel + " \u4ECD\u7136\u65E0\u54CD\u5E94\u3002",
    "\u5DE5\u4F5C\u533A\uFF1A" + workspace
  ];
  const launcher = findCode();
  lines.push("\u542F\u52A8\u5668\uFF1A" + (launcher ?? "\u672A\u627E\u5230\uFF08\u53EF\u7528\u73AF\u5883\u53D8\u91CF VSAB_CODE_PATH \u6307\u5B9A Code.exe\uFF09"));
  const exts = findExtensionFolders();
  lines.push("\u5DF2\u88C5\u6269\u5C55\uFF1A" + (exts.length ? exts.map((e) => path.basename(e)).join(", ") : "\u672A\u627E\u5230 vsab.vscode-agent-bridge\uFF08\u8BF7\u5148\u5B89\u88C5 vsix\uFF09"));
  lines.push("\u5E38\u89C1\u539F\u56E0\uFF1AVS Code \u5F39\u51FA\u4E86\u300C\u662F\u5426\u4FE1\u4EFB\u6B64\u5DE5\u4F5C\u533A\u300D\u5BF9\u8BDD\u6846\u672A\u70B9\u4FE1\u4EFB\uFF1B\u7A97\u53E3\u88AB\u5176\u5B83\u5B9E\u4F8B --reuse-window \u62A2\u8D70\uFF1B\u6269\u5C55\u88AB\u7981\u7528\u3002");
  lines.push("\u82E5\u521A\u5F3A\u5236\u7ED3\u675F\u8FC7 Code.exe\uFF1A\u6B8B\u7559\u7684\u534A\u6B7B\u5B9E\u4F8B\u4F1A\u541E\u6389 --new-window\uFF0C\u624B\u52A8\u6253\u5F00\u4E00\u6B21 VS Code \u5C31\u4F1A\u6062\u590D\u3002");
  return lines.join("\n");
}
function windowsInstallRoots() {
  const roots = [];
  const local = process.env.LOCALAPPDATA;
  const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
  if (local) {
    roots.push(path.join(local, "Programs", "Microsoft VS Code"));
    roots.push(path.join(local, "Programs", "Microsoft VS Code Insiders"));
  }
  roots.push(path.join(programFiles, "Microsoft VS Code"));
  roots.push(path.join(programFilesX86, "Microsoft VS Code"));
  return roots;
}
function resolveCodeCmdPayload(cmdPath) {
  let text;
  try {
    text = fs.readFileSync(cmdPath, "utf8");
  } catch {
    return void 0;
  }
  const match = /"%~dp0\.\.\\([^"]*cli\.js)"/i.exec(text);
  if (!match) return void 0;
  const resolved = path.resolve(path.dirname(cmdPath), "..", match[1]);
  return exists(resolved) ? resolved : void 0;
}
function windowsLauncher() {
  const explicit = process.env.VSAB_CODE_PATH;
  if (explicit && /\.exe$/i.test(explicit) && exists(explicit)) {
    const cliJs = resolveCodeCmdPayload(path.join(path.dirname(explicit), "bin", "code.cmd"));
    if (cliJs) return { exe: explicit, cliJs, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", VSCODE_DEV: "" } };
  }
  for (const root of windowsInstallRoots()) {
    const cmdPath = path.join(root, "bin", "code.cmd");
    const exe = path.join(root, "Code.exe");
    if (!exists(cmdPath) || !exists(exe)) continue;
    const cliJs = resolveCodeCmdPayload(cmdPath);
    if (cliJs) return { exe, cliJs, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", VSCODE_DEV: "" } };
  }
  return void 0;
}
function openFolder(folder, reuseWindow = false) {
  let isDirectory = false;
  try {
    isDirectory = fs.statSync(folder).isDirectory();
  } catch {
    isDirectory = false;
  }
  if (!isDirectory) {
    throw new Error("\u5DE5\u4F5C\u533A\u76EE\u5F55\u4E0D\u5B58\u5728\uFF0C\u65E0\u6CD5\u542F\u52A8 VS Code\uFF1A" + folder + "\uFF08--workspace \u5FC5\u987B\u662F VS Code \u8981\u6253\u5F00\u7684\u6587\u4EF6\u5939\uFF09");
  }
  const args = [reuseWindow ? "--reuse-window" : "--new-window", folder];
  if (process.platform === "win32") {
    const target = windowsLauncher();
    if (target) {
      const child3 = (0, import_child_process.spawn)(target.exe, [target.cliJs, ...args], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: target.env
      });
      child3.on("error", () => void 0);
      child3.unref();
      return { command: target.exe + " " + target.cliJs + " " + args.map((a) => '"' + a + '"').join(" "), pid: child3.pid };
    }
    const cmdPath = windowsInstallRoots().map((root) => path.join(root, "bin", "code.cmd")).find(exists);
    if (!cmdPath) {
      throw new Error(
        "\u627E\u4E0D\u5230 VS Code\uFF1A\u5DF2\u8BD5\u8FC7 " + windowsInstallRoots().join(" | ") + "\uFF1B\u53EF\u8BBE\u7F6E\u73AF\u5883\u53D8\u91CF VSAB_CODE_PATH \u6307\u5411 Code.exe\u3002"
      );
    }
    const child2 = (0, import_child_process.spawn)(cmdPath, args, { shell: true, detached: true, stdio: "ignore", windowsHide: true });
    child2.on("error", () => void 0);
    child2.unref();
    return { command: cmdPath + " " + args.map((a) => '"' + a + '"').join(" "), pid: child2.pid };
  }
  const exe = findCode();
  if (!exe) {
    throw new Error(
      "\u627E\u4E0D\u5230 VS Code\uFF1A\u5DF2\u8BD5\u8FC7 " + codeCandidates().slice(0, 5).join(" | ") + "\uFF1B\u53EF\u8BBE\u7F6E\u73AF\u5883\u53D8\u91CF VSAB_CODE_PATH \u6307\u5411 code \u53EF\u6267\u884C\u6587\u4EF6\u3002"
    );
  }
  const child = (0, import_child_process.spawn)(exe, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.on("error", () => void 0);
  child.unref();
  return { command: exe + " " + args.map((a) => '"' + a + '"').join(" "), pid: child.pid };
}
async function ensureBridge(workspace, channel, options) {
  const log = options.log ?? (() => void 0);
  if (await probeChannel(channel)) return { state: "already-running" };
  if (options.spawnMode === "never") {
    return {
      state: "unreachable",
      reason: diagnose(workspace, channel, 0) + "\n\uFF08--spawn never\uFF1A\u6309\u914D\u7F6E\u4E0D\u81EA\u52A8\u542F\u52A8 VS Code\uFF09"
    };
  }
  let launched;
  try {
    launched = openFolder(workspace, options.reuseWindow === true);
  } catch (err) {
    return { state: "unreachable", reason: err.message };
  }
  log("[vsab] \u6B63\u5728\u4E3A\u4F60\u542F\u52A8 VS Code\uFF1A" + launched.command);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const retryEveryMs = options.retryEveryMs ?? DEFAULT_RETRY_MS;
  const maxLaunches = Math.max(1, options.maxLaunches ?? DEFAULT_MAX_LAUNCHES);
  const startedAt = Date.now();
  let launches = 1;
  while (Date.now() - startedAt < timeoutMs) {
    await sleep(pollMs);
    if (await probeChannel(channel)) {
      log("[vsab] \u901A\u9053\u5DF2\u5C31\u7EEA\uFF08" + Math.round((Date.now() - startedAt) / 100) / 10 + "s\uFF09");
      return { state: "spawned", command: launched.command };
    }
    const elapsed = Date.now() - startedAt;
    if (launches < maxLaunches && elapsed >= launches * retryEveryMs) {
      try {
        launched = openFolder(workspace, options.reuseWindow === true);
        launches += 1;
        log("[vsab] " + Math.round(elapsed / 1e3) + "s \u5185\u901A\u9053\u4ECD\u65E0\u54CD\u5E94\uFF0C\u5DF2\u518D\u53D1\u4E00\u6B21\u6253\u5F00\u8BF7\u6C42\uFF1A" + launched.command);
      } catch (err) {
        launches = maxLaunches;
        log("[vsab] \u91CD\u8BD5\u6253\u5F00\u8BF7\u6C42\u5931\u8D25\uFF1A" + err.message);
      }
    }
  }
  const retried = launches > 1 ? "\n\u5DF2\u53D1\u51FA " + launches + " \u6B21\u6253\u5F00\u8BF7\u6C42\uFF08\u53EF\u80FD\u662F\u5F3A\u5236\u7ED3\u675F\u7559\u4E0B\u7684\u5B9E\u4F8B\u541E\u6389\u4E86\u8BF7\u6C42\uFF09\u3002" : "";
  return { state: "unreachable", reason: diagnose(workspace, channel, Date.now() - startedAt) + retried };
}

// src/transport/backend.ts
var Backend = class {
  constructor(channel, workspace, options) {
    this.channel = channel;
    this.workspace = workspace;
    this.options = options;
  }
  socket;
  buffer = "";
  pending = /* @__PURE__ */ new Map();
  attaching;
  lastCloseReason = "";
  get connected() {
    return !!this.socket && !this.socket.destroyed;
  }
  get closeReason() {
    return this.lastCloseReason;
  }
  /** Connect only if the channel already answers; never launches VS Code. */
  async tryConnect() {
    if (this.connected) return true;
    if (!await probeChannel(this.channel)) return false;
    try {
      await this.attach();
      return true;
    } catch {
      return false;
    }
  }
  /** Connect, launching VS Code when the configured mode allows it. */
  async ensure() {
    if (this.connected) return { state: "already-running" };
    if (await probeChannel(this.channel)) {
      await this.attach();
      return { state: "already-running" };
    }
    const outcome = await ensureBridge(this.workspace, this.channel, this.options);
    if (outcome.state === "unreachable") throw new Error(outcome.reason);
    await this.attach();
    return outcome;
  }
  attach() {
    if (this.connected) return Promise.resolve();
    if (this.attaching) return this.attaching;
    this.attaching = new Promise((resolve3, reject) => {
      const socket = net2.createConnection(this.channel);
      socket.setEncoding("utf8");
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        reject(err);
      };
      socket.once("error", (err) => fail(new Error("cannot reach VS Code at " + this.channel + ": " + err.message)));
      socket.once("connect", () => {
        if (settled) return;
        settled = true;
        socket.off("error", fail);
        this.socket = socket;
        socket.on("data", (chunk) => this.onData(chunk));
        socket.on("error", (err) => this.onGone("channel error: " + err.message));
        socket.on("close", () => this.onGone("channel closed (VS Code window closed or extension stopped)"));
        resolve3();
      });
    }).finally(() => {
      this.attaching = void 0;
    });
    return this.attaching;
  }
  onData(chunk) {
    this.buffer += chunk;
    let index = this.buffer.indexOf("\n");
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (line) this.dispatch(line);
      index = this.buffer.indexOf("\n");
    }
  }
  dispatch(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const key = message.id === void 0 || message.id === null ? void 0 : String(message.id);
    if (key === void 0) return;
    const entry = this.pending.get(key);
    if (!entry) return;
    this.pending.delete(key);
    clearTimeout(entry.timer);
    entry.resolve(message);
  }
  onGone(reason) {
    this.lastCloseReason = reason;
    this.socket = void 0;
    this.buffer = "";
    for (const [key, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      this.pending.delete(key);
    }
  }
  /** Forward one JSON-RPC request and resolve with the whole response frame. */
  request(id, method, params, timeoutMs) {
    return new Promise((resolve3, reject) => {
      const socket = this.socket;
      if (!socket || socket.destroyed) {
        reject(new Error("bridge is not connected" + (this.lastCloseReason ? ": " + this.lastCloseReason : "")));
        return;
      }
      const key = String(id);
      const timer = setTimeout(() => {
        this.pending.delete(key);
        reject(new Error("timed out after " + timeoutMs + "ms waiting for " + method));
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(key, { resolve: resolve3, reject, timer });
      socket.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n", (err) => {
        if (!err) return;
        const entry = this.pending.get(key);
        if (!entry) return;
        this.pending.delete(key);
        clearTimeout(entry.timer);
        reject(err);
      });
    });
  }
  /** Fire-and-forget (notifications such as notifications/cancelled). */
  notify(method, params) {
    if (!this.connected) return;
    this.socket?.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  }
  dispose() {
    const socket = this.socket;
    this.socket = void 0;
    if (!socket) return;
    try {
      socket.end();
    } catch {
    }
    setTimeout(() => socket.destroy(), 50).unref?.();
  }
};

// src/transport/pipe-name.ts
var crypto = __toESM(require("crypto"));
var os = __toESM(require("os"));
var path2 = __toESM(require("path"));
function workspaceKey(workspacePath) {
  const normalized = workspacePath.replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "linux" ? normalized : normalized.toLowerCase();
}
function channelHash(workspacePath) {
  return crypto.createHash("md5").update(workspaceKey(workspacePath)).digest("hex").slice(0, 8);
}
function pipePath(workspacePath) {
  const hash = channelHash(workspacePath);
  if (process.platform === "win32") {
    return "\\\\.\\pipe\\vscode-agent-bridge-" + hash;
  }
  if (process.platform === "darwin") {
    return path2.join(os.homedir(), "Library", "Application Support", "vscode-agent-bridge", "vsab-" + hash + ".sock");
  }
  const base = process.env.XDG_RUNTIME_DIR || path2.join(os.homedir(), ".local", "share", "vscode-agent-bridge");
  return path2.join(base, "vsab-" + hash + ".sock");
}

// src/transport/rpc.ts
var SERVER_NAME = "vscode-agent-bridge";
var manifest = require_package();
var SERVER_VERSION = manifest.version;
var PROTOCOL_VERSION = "2025-06-18";
var SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26"];

// src/tools/catalog-shape.ts
var DEFAULT_GROUP_ON = {
  sense: true,
  edit: true,
  run: true,
  collaborate: false
};
var TOOL_GROUPS = ["sense", "edit", "run", "collaborate"];
function catalogToolsList(entries, groups) {
  const enabled = (group) => groups ? groups.includes(group) : DEFAULT_GROUP_ON[group];
  return entries.filter((entry) => enabled(entry.group)).map((entry) => ({
    name: entry.name,
    title: entry.title,
    description: entry.description,
    inputSchema: entry.inputSchema
  }));
}
function parseGroups(raw) {
  const out = [];
  for (const part of raw.split(",")) {
    const name = part.trim();
    if (!name) continue;
    if (!TOOL_GROUPS.includes(name)) {
      throw new Error("unknown tool group: " + name + " (expected " + TOOL_GROUPS.join(", ") + ")");
    }
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

// src/cli.ts
var MAX_STDIN_BUFFER = 8 * 1024 * 1024;
var BACKEND_TIMEOUT_MS = 11e4;
var PROBE_TIMEOUT_MS = 6e4;
var COMMANDS = ["mcp", "call", "list", "doctor", "config"];
function usageError(message) {
  console.error(message);
  console.error("run with --help for usage");
  process.exit(2);
}
function flagValue(argv, i, flag) {
  const value = argv[i];
  if (value === void 0 || value.startsWith("-")) usageError(flag + " needs a value");
  return value;
}
function parseArgs(argv) {
  const opts = {
    command: "help",
    workspace: process.cwd(),
    args: {},
    format: "yaml",
    serverName: "vscode",
    spawn: "on-demand",
    spawnTimeoutMs: 9e4,
    reuseWindow: false
  };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--workspace" || a === "-w") {
      opts.workspace = flagValue(argv, ++i, a);
    } else if (a.startsWith("--workspace=") || a.startsWith("-w=")) {
      opts.workspace = a.slice(a.indexOf("=") + 1) || usageError(a + " needs a value");
    } else if (a === "--json" || a === "-j") {
      const raw = flagValue(argv, ++i, a);
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        usageError("invalid --json payload: " + err.message);
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        usageError("--json must be a JSON object, got " + JSON.stringify(parsed));
      }
      opts.args = parsed;
    } else if (a === "--format" || a === "-f") {
      const value = flagValue(argv, ++i, a);
      if (value !== "yaml" && value !== "json") usageError("invalid --format: " + value + " (expected yaml or json)");
      opts.format = value;
    } else if (a === "--approval-mode") {
      const value = flagValue(argv, ++i, a);
      if (value !== "always" && value !== "destructive-only" && value !== "never") {
        usageError("invalid --approval-mode: " + value + " (expected always, destructive-only or never)");
      }
      opts.approvalMode = value;
    } else if (a === "--server-name") {
      opts.serverName = flagValue(argv, ++i, a);
    } else if (a === "--spawn") {
      const value = flagValue(argv, ++i, a);
      if (value !== "never" && value !== "on-demand" && value !== "always") {
        usageError("invalid --spawn: " + value + " (expected never, on-demand or always)");
      }
      opts.spawn = value;
    } else if (a === "--no-spawn") {
      opts.spawn = "never";
    } else if (a === "--spawn-timeout") {
      const raw = flagValue(argv, ++i, a);
      const ms = Number(raw);
      if (!Number.isFinite(ms) || ms < 0 || ms > 6e5) usageError("invalid --spawn-timeout: " + raw + " (milliseconds, 0-600000)");
      opts.spawnTimeoutMs = ms;
    } else if (a === "--reuse-window") {
      opts.reuseWindow = true;
    } else if (a === "--groups") {
      try {
        opts.groups = parseGroups(flagValue(argv, ++i, a));
      } catch (err) {
        usageError(err.message);
      }
    } else if (a === "--version" || a === "-v") {
      console.log(SERVER_VERSION);
      process.exit(0);
    } else if (a === "--help" || a === "-h") {
      opts.command = "help";
      return opts;
    } else if (a.startsWith("-")) {
      usageError("unknown flag: " + a);
    } else {
      rest.push(a);
    }
  }
  const cmd = rest[0];
  if (cmd === void 0) return opts;
  if (!COMMANDS.includes(cmd)) usageError("unknown command: " + cmd);
  opts.command = cmd;
  if (cmd === "call") {
    opts.tool = rest[1];
    if (!opts.tool) usageError("usage: vscode-agent-bridge call <tool> --json '<args>'");
  }
  return opts;
}
function help() {
  console.log([
    "vscode-agent-bridge " + SERVER_VERSION + " \u2014\u2014 \u628A MCP \u5BA2\u6237\u7AEF\u6865\u63A5\u5230 VS Code \u667A\u80FD\u4F53\u6865\u6269\u5C55",
    "",
    "Usage:",
    "  vscode-agent-bridge mcp    [--workspace <dir>] [--approval-mode <mode>]",
    "                                                            run a stdio MCP server backed by the extension",
    "  vscode-agent-bridge call   <tool> [--json <args>] [--workspace <dir>]",
    "  vscode-agent-bridge list   [--workspace <dir>]",
    "  vscode-agent-bridge doctor [--workspace <dir>]",
    "  vscode-agent-bridge config [--format yaml|json] [--server-name <name>] [--workspace <dir>]",
    "                                                            print a ready-to-paste client entry",
    "                                                            (yaml = DSH profile bridge row, json = mcpServers)",
    "",
    "Editor startup:",
    "  --spawn on-demand   (default) answer the handshake and tools/list locally, and",
    "                      launch VS Code on this folder the first time a tool needs it",
    "  --spawn always      also warm the editor up right after initialize",
    "  --spawn never       never launch anything; the bridge stays offline instead",
    "  --no-spawn          same as --spawn never",
    "  --spawn-timeout <ms>  how long to wait for the channel after launching (default 90000;",
    "                      a cold start measured 70-110s on Windows)",
    "  --reuse-window      reuse the focused VS Code window instead of opening a new one",
    "",
    "  --groups sense,edit,run,collaborate   which groups the offline tool list exposes",
    "                                        (default: sense,edit,run)",
    "",
    "  --approval-mode <always|destructive-only|never>",
    "                      attach this to every forwarded tools/call, so a headless",
    "                      client never stalls on the editor's approval prompt; the",
    "                      editor still enforces workspaceOnly. Default: whatever",
    "                      `vsab.security.approvalMode` says.",
    "",
    "The workspace defaults to the current directory. It must match the folder that is open in VS Code,",
    "because the channel name is derived from the folder path."
  ].join("\n"));
}
function frameReader(onMessage, onJunk) {
  let buffer = Buffer.alloc(0);
  return (chunk) => {
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
    for (; ; ) {
      while (buffer.length && (buffer[0] === 10 || buffer[0] === 13)) buffer = buffer.subarray(1);
      if (!buffer.length) return;
      const nl = buffer.indexOf(10);
      if (nl >= 0) {
        const first = buffer.subarray(0, nl).toString("utf8").replace(/\r$/, "");
        if (/^content-length\s*:/i.test(first)) {
          const crlf = buffer.indexOf("\r\n\r\n");
          const lf = buffer.indexOf("\n\n");
          let end = -1;
          let sep = 0;
          if (crlf >= 0 && (lf < 0 || crlf <= lf)) {
            end = crlf;
            sep = 4;
          } else if (lf >= 0) {
            end = lf;
            sep = 2;
          }
          if (end < 0) {
            if (buffer.length > MAX_STDIN_BUFFER) {
              onJunk("header exceeds " + MAX_STDIN_BUFFER + " bytes; dropping it");
              buffer = Buffer.alloc(0);
            }
            return;
          }
          const header = buffer.subarray(0, end).toString("utf8");
          const match = /content-length\s*:\s*(\d+)/i.exec(header);
          if (!match) {
            buffer = buffer.subarray(end + sep);
            continue;
          }
          const length = Number(match[1]);
          if (!Number.isFinite(length) || length > MAX_STDIN_BUFFER) {
            onJunk("declared Content-Length " + match[1] + " exceeds " + MAX_STDIN_BUFFER + "; dropping the frame");
            buffer = Buffer.alloc(0);
            return;
          }
          const start = end + sep;
          if (buffer.length < start + length) return;
          onMessage(buffer.subarray(start, start + length).toString("utf8"));
          buffer = buffer.subarray(start + length);
          continue;
        }
      }
      if (nl < 0) {
        if (buffer.length > MAX_STDIN_BUFFER) {
          onJunk("frame exceeds " + MAX_STDIN_BUFFER + " bytes without a newline; dropping it");
          buffer = Buffer.alloc(0);
        }
        return;
      }
      const line = buffer.subarray(0, nl).toString("utf8").trim();
      buffer = buffer.subarray(nl + 1);
      if (!line) continue;
      if (line.startsWith("{") || line.startsWith("[")) onMessage(line);
      else onJunk(line);
    }
  };
}
function writeFrame(message) {
  process.stdout.write(message + "\n");
}
function okFrame(id, result) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}
function errorFrame(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}
function toolErrorFrame(id, text) {
  return okFrame(id, { content: [{ type: "text", text }], isError: true });
}
function initializeResult(params) {
  const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
  const negotiated = SUPPORTED_PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSION;
  return {
    protocolVersion: negotiated,
    capabilities: { tools: { listChanged: false } },
    serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
    instructions: "VS Code semantic backend. Prefer get_diagnostics over running a compiler, get_symbol_info over reading whole files, and propose_edit over blind writes when a human is watching. When VS Code is closed, tool calls start it on this folder automatically (unless --spawn never)."
  };
}
function offlineCatalog(groups) {
  const entries = typeof define_VSAB_CATALOG_default === "undefined" || !Array.isArray(define_VSAB_CATALOG_default) ? [] : define_VSAB_CATALOG_default;
  if (!entries.length) {
    console.error("[vsab] no build-time tool catalog available; tools/list is empty until VS Code answers");
    return [];
  }
  return catalogToolsList(entries, groups);
}
function ensureOptions(opts) {
  return {
    spawnMode: opts.spawn,
    timeoutMs: opts.spawnTimeoutMs,
    reuseWindow: opts.reuseWindow,
    log: (msg) => console.error(msg)
  };
}
async function runMcp(opts) {
  const workspace = path3.resolve(opts.workspace);
  const channel = pipePath(workspace);
  const backend = new Backend(channel, workspace, ensureOptions(opts));
  let warmedUp = false;
  const warmUp = () => {
    if (warmedUp) return;
    warmedUp = true;
    void backend.ensure().then((outcome) => {
      if (outcome.state === "spawned") console.error("[vsab] VS Code started for " + workspace);
    }).catch((err) => console.error("[vsab] " + err.message));
  };
  const forward = async (id, method, params, asTool) => {
    try {
      const response = await backend.request(String(id ?? ""), method, params, BACKEND_TIMEOUT_MS);
      if (response.error) {
        const message = response.error.message ?? "backend error";
        return asTool ? toolErrorFrame(id, message) : errorFrame(id, response.error.code ?? -32603, message);
      }
      return okFrame(id, response.result);
    } catch (err) {
      const message = err.message;
      return asTool ? toolErrorFrame(id, "vsab: " + message) : errorFrame(id, -32603, message);
    }
  };
  const handle = async (item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return errorFrame(null, -32600, "invalid request: expected an object");
    }
    const message = item;
    const id = message.id;
    const answer = id !== void 0 && id !== null;
    const method = typeof message.method === "string" ? message.method : "";
    const params = typeof message.params === "object" && message.params !== null ? message.params : {};
    if (!method) return answer ? errorFrame(id, -32600, "invalid request: missing method") : void 0;
    switch (method) {
      case "initialize":
        if (opts.spawn === "always") warmUp();
        return answer ? okFrame(id, initializeResult(params)) : void 0;
      case "notifications/initialized":
        return void 0;
      case "notifications/cancelled":
        backend.notify(method, params);
        return void 0;
      case "ping":
        if (backend.connected) return answer ? forward(id, method, params, false) : void 0;
        return answer ? okFrame(id, {}) : void 0;
      case "tools/list":
        if (await backend.tryConnect()) return answer ? forward(id, method, params, false) : void 0;
        return answer ? okFrame(id, { tools: offlineCatalog(opts.groups) }) : void 0;
      case "tools/call": {
        try {
          const outcome = await backend.ensure();
          if (outcome.state === "spawned") console.error("[vsab] VS Code started for " + workspace);
        } catch (err) {
          return answer ? toolErrorFrame(id, "vsab: " + err.message) : void 0;
        }
        const withMode = opts.approvalMode && params && typeof params === "object" ? { ...params, approvalMode: opts.approvalMode } : params;
        return answer ? forward(id, method, withMode, true) : void 0;
      }
      default:
        if (backend.connected) return answer ? forward(id, method, params, false) : void 0;
        return answer ? errorFrame(id, -32601, "method not found: " + method) : void 0;
    }
  };
  const dispatch = async (json) => {
    let parsed;
    try {
      parsed = JSON.parse(json);
    } catch (err) {
      writeFrame(JSON.stringify(errorFrame(null, -32700, "parse error: " + err.message)));
      return;
    }
    if (Array.isArray(parsed)) {
      if (!parsed.length) {
        writeFrame(JSON.stringify(errorFrame(null, -32600, "invalid request: empty batch")));
        return;
      }
      const responses = [];
      for (const entry of parsed) {
        const response2 = await handle(entry);
        if (response2 !== void 0) responses.push(response2);
      }
      if (responses.length) writeFrame(JSON.stringify(responses));
      return;
    }
    const response = await handle(parsed);
    if (response !== void 0) writeFrame(JSON.stringify(response));
  };
  const push = frameReader(
    (json) => {
      void dispatch(json);
    },
    (line) => console.error("[vsab] ignoring unparsable input line: " + line.slice(0, 120))
  );
  process.stdin.on("data", (chunk) => push(chunk));
  process.stdin.on("end", () => {
    backend.dispose();
    process.exit(0);
  });
  const shutdown = () => {
    backend.dispose();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
async function rpcOnce(opts, method, params, timeoutMs = PROBE_TIMEOUT_MS) {
  const workspace = path3.resolve(opts.workspace);
  const backend = new Backend(pipePath(workspace), workspace, ensureOptions(opts));
  try {
    const outcome = await backend.ensure();
    if (outcome.state === "spawned") console.error("[vsab] VS Code started: " + outcome.command);
    return await backend.request(1, method, params, timeoutMs);
  } finally {
    backend.dispose();
  }
}
function yamlScalar(value) {
  return /^[A-Za-z0-9_./-]+$/.test(value) ? value : "'" + value.replace(/'/g, "''") + "'";
}
function printConfig(opts) {
  const cliPath = path3.resolve(__filename);
  const workspace = path3.resolve(opts.workspace);
  const args = [cliPath, "mcp", "--workspace", workspace, "--spawn", opts.spawn];
  if (opts.format === "json") {
    console.log(JSON.stringify({ mcpServers: { [opts.serverName]: { command: process.execPath, args } } }, null, 2));
  } else {
    console.log([
      "- id: vsab-bridge",
      // The row MUST name the in-box MCP client plugin; without it the loader has
      // no plugin to mount and the row is silently ignored.
      '  name: "@deepseek-ai/dsh-mcp-client"',
      "  disabled: false",
      "  config:",
      "    serverName: " + yamlScalar(opts.serverName),
      "    transport: stdio",
      "    command: " + yamlScalar(process.execPath),
      "    args:",
      ...args.map((a) => "      - " + yamlScalar(a)),
      "    toolCallTimeoutMs: 120000",
      "    failOnStartupError: false",
      "    reconnect: { enabled: true, initialDelayMs: 500, maxDelayMs: 30000, maxAttempts: 10 }"
    ].join("\n"));
  }
  console.error("[vsab] channel " + pipePath(workspace));
  console.error("[vsab] tools will show up as mcp__" + opts.serverName + "__<ToolName>; VS Code is started on this folder when a tool first needs it (--spawn " + opts.spawn + ").");
}
function checkFailure(label, response) {
  const failure = response;
  if (failure?.error) {
    console.error(label + " failed: " + (failure.error.message ?? "unknown error"));
    process.exit(1);
  }
}
async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.command === "help") return help();
  if (opts.command === "mcp") {
    await runMcp(opts);
    return;
  }
  if (opts.command === "config") {
    printConfig(opts);
    return;
  }
  if (opts.command === "doctor") {
    const channel = pipePath(path3.resolve(opts.workspace));
    console.log("workspace : " + path3.resolve(opts.workspace));
    console.log("channel   : " + channel);
    console.log("spawn     : " + opts.spawn + (opts.spawn === "never" ? "" : " (timeout " + opts.spawnTimeoutMs + "ms)"));
    const init = await rpcOnce(opts, "initialize", { protocolVersion: PROTOCOL_VERSION, clientInfo: { name: "vsab-cli", version: SERVER_VERSION } });
    checkFailure("initialize", init);
    const info = init.result?.serverInfo;
    console.log("server    : " + (info ? JSON.stringify(info) : "none (the endpoint answered without serverInfo)"));
    if (!info) process.exit(1);
    const list = await rpcOnce(opts, "tools/list", {});
    checkFailure("tools/list", list);
    const count = list.result?.tools?.length ?? 0;
    console.log("tools     : " + count + " available");
    if (!count) process.exit(1);
    return;
  }
  if (opts.command === "list") {
    const list = await rpcOnce(opts, "tools/list", {});
    checkFailure("tools/list", list);
    for (const tool of list.result?.tools ?? []) {
      console.log(tool.name.padEnd(26) + (tool.title ?? ""));
    }
    return;
  }
  const res = await rpcOnce(opts, "tools/call", {
    name: opts.tool,
    arguments: opts.args,
    ...opts.approvalMode ? { approvalMode: opts.approvalMode } : {}
  }, BACKEND_TIMEOUT_MS);
  if (res.error) {
    console.error("error: " + res.error.message);
    process.exit(1);
  }
  const text = res.result?.content?.map((c) => c.text ?? "").join("\n") ?? "";
  console.log(text);
  process.exit(res.result?.isError ? 1 : 0);
}
main().catch((err) => {
  console.error("[vsab] " + err.message);
  process.exit(1);
});
//# sourceMappingURL=cli.js.map
