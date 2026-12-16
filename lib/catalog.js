// omnihands/catalog —— 工具的分类元数据（只描述，不实现）。
//
// 为什么要单独一张表：37 个 ultra_* 工具的定义分散在 lib/ops 的十几个模块里，
// 每个定义只知道自己的 name/description/parameters。UI 需要的是「分组 + 中文短名 +
// 是否写盘」，这些是展示层的知识，不该塞回工具定义里污染 host 侧。
//
// 分组 id 是稳定的契约：state.json 里的 groups 键、UI 的筛选、README 的表格都用它。

/** OPS 本地手脚的分组。order 决定 UI 里的排列顺序。 */
export const OPS_GROUPS = [
  {
    id: "fs",
    label: "文件与路径",
    icon: "files",
    order: 10,
    blurb: "读写、批量读、复制移动、元数据、diff、glob/grep、批量替换、编码行尾。",
  },
  {
    id: "exec",
    label: "命令与作业",
    icon: "terminal",
    order: 20,
    blurb: "跑命令与后台作业、压缩测试日志、监听文件变更、查进程与端口占用。",
  },
  {
    id: "code",
    label: "代码语义",
    icon: "braces",
    order: 30,
    blurb: "AST 结构搜索与重写、模块依赖图与循环依赖。",
  },
  {
    id: "data",
    label: "数据与格式",
    icon: "database",
    order: 40,
    blurb: "JSON/YAML/CSV、表格直读、SQLite、归档、哈希、编解码、Office/PDF、OCR。",
  },
  {
    id: "sys",
    label: "网络与系统",
    icon: "globe",
    order: 50,
    blurb: "HTTP 探测、TLS 证书与 DNS、PATH 与环境、端口、Git 语义操作。",
  },
  {
    id: "desk",
    label: "桌面与交互",
    icon: "bell",
    order: 60,
    blurb: "系统剪贴板、Windows 通知。",
  },
  {
    id: "govern",
    label: "治理与自检",
    icon: "shield",
    order: 70,
    blurb: "写者锁、操作审计、工具链自检、批量计划、有界结果引用。",
  },
];

/** 工具名 -> { group, title, danger }。title 是 UI 上的中文短名，danger 表示会改动磁盘或外部状态。 */
export const OPS_TOOL_META = {
  ultra_write: { group: "fs", title: "写入 / 精确编辑", danger: true },
  ultra_files: { group: "fs", title: "批量读文件", danger: false },
  ultra_pathop: { group: "fs", title: "复制 / 移动 / 删除", danger: true },
  ultra_stat: { group: "fs", title: "文件元数据", danger: false },
  ultra_diff: { group: "fs", title: "文本 diff", danger: false },
  ultra_glob: { group: "fs", title: "glob 查找", danger: false },
  ultra_grep: { group: "fs", title: "正则搜内容", danger: false },
  ultra_replace: { group: "fs", title: "批量替换", danger: true },
  ultra_regex: { group: "fs", title: "跨文件正则替换", danger: true },
  ultra_encoding: { group: "fs", title: "编码与行尾", danger: true },

  ultra_sh: { group: "exec", title: "命令与后台作业", danger: true },
  ultra_test: { group: "exec", title: "测试 / 构建日志压缩", danger: false },
  ultra_watch: { group: "exec", title: "文件变更监听", danger: false },
  ultra_proc: { group: "exec", title: "进程与端口占用", danger: true },

  ultra_search: { group: "code", title: "AST 结构搜索", danger: false },
  ultra_rewrite: { group: "code", title: "AST 结构重写", danger: true },
  ultra_graph: { group: "code", title: "模块依赖图", danger: false },

  ultra_json: { group: "data", title: "JSON / YAML / CSV", danger: true },
  ultra_table: { group: "data", title: "表格直读", danger: false },
  ultra_db: { group: "data", title: "SQLite 直连", danger: true },
  ultra_archive: { group: "data", title: "归档打包 / 解压", danger: true },
  ultra_hash: { group: "data", title: "哈希校验", danger: false },
  ultra_codec: { group: "data", title: "编解码", danger: false },
  ultra_doc: { group: "data", title: "Office / PDF 抽取", danger: false },
  ultra_ocr: { group: "data", title: "图片 OCR", danger: false },

  ultra_http: { group: "sys", title: "HTTP 探测", danger: false },
  ultra_tls: { group: "sys", title: "证书与 DNS", danger: false },
  ultra_env: { group: "sys", title: "PATH 与环境", danger: false },
  ultra_net: { group: "sys", title: "端口与连通性", danger: false },
  ultra_git: { group: "sys", title: "Git 语义操作", danger: false },

  ultra_clip: { group: "desk", title: "系统剪贴板", danger: true },
  ultra_notify: { group: "desk", title: "系统通知", danger: false },

  ultra_lock: { group: "govern", title: "写者锁", danger: true },
  ultra_audit: { group: "govern", title: "操作审计", danger: false },
  ultra_doctor: { group: "govern", title: "工具链自检", danger: false },
  ultra_batch: { group: "govern", title: "批量计划执行", danger: true },
  ultra_result: { group: "govern", title: "有界结果引用", danger: true },
};

/** VS Code 语义层的分组（与扩展侧的 ToolGroup 一一对应）。 */
export const VSCODE_GROUPS = [
  { id: "sense", label: "感知", icon: "eye", order: 110, blurb: "诊断、符号、引用、大纲、文件读取、Git 视图。" },
  { id: "edit", label: "编辑", icon: "pencil", order: 120, blurb: "diff 审阅、精确编辑、WorkspaceEdit、跨文件改名、断点。" },
  { id: "run", label: "运行", icon: "play", order: 130, blurb: "集成终端、任务、跑命令后比对诊断、语言服务重启。" },
  { id: "collaborate", label: "协同", icon: "bug", order: 140, blurb: "调试会话：断点、栈帧、变量、求值。默认关闭。" },
];

/** 面板分区的元信息。 */
export const SURFACES = [
  {
    id: "ops",
    label: "本地手脚",
    sub: "OPS Ultra · 37 个工具",
    order: 1,
    blurb: "直接作用于文件、进程与外部工具链，不依赖编辑器。",
  },
  {
    id: "vscode",
    label: "编辑器语义层",
    sub: "VS Code Bridge",
    order: 2,
    blurb: "借用 VS Code 的语言服务与调试器，做结构级改动。",
  },
];

export function groupMetaOf(groupId) {
  return OPS_GROUPS.find((g) => g.id === groupId) || VSCODE_GROUPS.find((g) => g.id === groupId) || null;
}

export function allGroupIds() {
  return [...OPS_GROUPS, ...VSCODE_GROUPS].map((g) => g.id);
}

/**
 * VS Code 工具的元数据（组 / 中文短名 / 是否写盘）。
 *
 * 为什么要有这张表：vsab 的 tools/list 只回 { name, title, description, inputSchema }，
 * 不带 group —— 分组信息在扩展内部，没暴露到协议层。UI 要按组开关就必须自己有一份。
 *
 * 权威来源是 projects/vsab/src/tools/{sense,edit,run,collaborate}.ts 的注册顺序；
 * 这里只收 0.7.0 的 CLI 实际返回的 54 个。扩展升级后新增的工具查不到就走 fallback
 * （group 默认 sense，title 用 MCP 给的），不会因为这张表过期而丢工具。
 */
export const VSCODE_TOOL_META = {
  // ---- sense 感知 ----
  get_diagnostics: { group: "sense", title: "获取诊断", danger: false },
  get_symbol_info: { group: "sense", title: "语义位置信息", danger: false },
  get_references: { group: "sense", title: "查找引用", danger: false },
  workspace_outline: { group: "sense", title: "文件大纲", danger: false },
  search_symbols: { group: "sense", title: "搜索工作区符号", danger: false },
  list_workspaces: { group: "sense", title: "列出 VS Code 窗口", danger: false },
  list_directory: { group: "sense", title: "列目录", danger: false },
  find_files: { group: "sense", title: "按 glob 找文件", danger: false },
  search_files: { group: "sense", title: "全工作区文本搜索", danger: false },
  get_file_info: { group: "sense", title: "文件元信息", danger: false },
  read_files: { group: "sense", title: "批量读文件", danger: false },
  get_diagnostics_for_symbol: { group: "sense", title: "按符号取诊断", danger: false },
  restart_language_server: { group: "sense", title: "重启语言服务", danger: false },
  get_git_diff: { group: "sense", title: "git diff", danger: false },
  get_blame: { group: "sense", title: "git blame", danger: false },
  list_conflicts: { group: "sense", title: "列出合并冲突", danger: false },
  get_symbol_documentation: { group: "sense", title: "符号文档与定义", danger: false },
  get_changed_files: { group: "sense", title: "列出改动文件", danger: false },
  get_call_hierarchy: { group: "sense", title: "调用层级", danger: false },
  get_signature_help: { group: "sense", title: "参数提示", danger: false },
  get_document_links: { group: "sense", title: "文件内链接", danger: false },
  workspace_symbols: { group: "sense", title: "全工作区符号检索", danger: false },
  get_usage_stats: { group: "sense", title: "工具调用统计", danger: false },

  // ---- edit 编辑 ----
  propose_edit: { group: "edit", title: "提议修改（人工确认）", danger: true },
  apply_edit: { group: "edit", title: "直接应用修改", danger: true },
  revert_file: { group: "edit", title: "丢弃缓冲并重载磁盘", danger: true },
  rename_symbol: { group: "edit", title: "重命名符号", danger: true },
  open_files: { group: "edit", title: "打开文件", danger: false },
  format_document: { group: "edit", title: "格式化文件", danger: true },
  read_file_range: { group: "edit", title: "读取文件片段", danger: false },
  create_file: { group: "edit", title: "新建文件", danger: true },
  rename_file: { group: "edit", title: "重命名 / 移动文件", danger: true },
  code_actions: { group: "edit", title: "快速修复 / 源码动作", danger: true },
  replace_symbol_body: { group: "edit", title: "按符号替换声明", danger: true },
  insert_after_symbol: { group: "edit", title: "在符号后插入", danger: true },
  insert_before_symbol: { group: "edit", title: "在符号前插入", danger: true },
  copy_file: { group: "edit", title: "复制文件", danger: true },
  git_stage: { group: "edit", title: "暂存 / 取消暂存", danger: true },

  // ---- run 运行 ----
  execute_command: { group: "run", title: "在集成终端执行", danger: true },
  get_terminal_output: { group: "run", title: "读取终端输出", danger: false },
  list_terminals: { group: "run", title: "列出终端", danger: false },
  run_and_check: { group: "run", title: "执行并自检诊断", danger: true },

  // ---- collaborate 协同（默认关闭） ----
  debug_state: { group: "collaborate", title: "调试状态", danger: false },
  debug_start: { group: "collaborate", title: "启动调试", danger: true },
  debug_stop: { group: "collaborate", title: "停止调试", danger: true },
  set_breakpoints: { group: "collaborate", title: "设置断点", danger: true },
  debug_continue: { group: "collaborate", title: "继续执行", danger: true },
  debug_pause: { group: "collaborate", title: "暂停程序", danger: true },
  clear_breakpoints: { group: "collaborate", title: "清除断点", danger: true },
  debug_threads: { group: "collaborate", title: "调试线程", danger: false },
  debug_stack: { group: "collaborate", title: "调用栈", danger: false },
  debug_evaluate: { group: "collaborate", title: "在帧上求值", danger: true },
  debug_scopes: { group: "collaborate", title: "调试作用域", danger: false },
  debug_variables: { group: "collaborate", title: "展开变量", danger: false },
  // 以下在 0.7.0 的构建快照里尚未出现，先登记以便扩展升级后立刻有正确分组。
  preview_url: { group: "collaborate", title: "预览 URL", danger: false },
  focus_editor: { group: "collaborate", title: "聚焦编辑器位置", danger: false },
  list_vscode_commands: { group: "collaborate", title: "列出 VS Code 命令", danger: false },
  execute_vscode_command: { group: "collaborate", title: "执行 VS Code 命令", danger: true },
  show_message: { group: "collaborate", title: "向人显示消息", danger: false },
};

/** 查 VS Code 工具的元数据。协议层没带 group 时靠这张表，查不到就退回感知组。 */
export function vscodeToolMeta(name) {
  return VSCODE_TOOL_META[name] || { group: "sense", title: String(name), danger: false };
}

// ============================================================
// 风险语义：MCP ToolAnnotations 四提示词 + Lethal Trifecta 三维
// ============================================================
//
// 来源与依据：
//   - MCP spec 2025-11-25《Tools》：ToolAnnotations { readOnlyHint, destructiveHint,
//     idempotentHint, openWorldHint }，四个都是**提示**，默认值刻意悲观
//     （无注释 = 非只读 / 可能破坏 / 不幂等 / 开放世界）。
//   - 官方博文《Tool Annotations as Risk Vocabulary》(2026-03-16)：四个 hint 各自
//     对应一种客户端行为 —— 跳过确认 / 弹警告 / 可安全重试 / 审查输出。
//   - 同一篇博文引入 Simon Willison 的 lethal trifecta：**私有数据 + 不可信内容 +
//     对外通信**三者同时可用，就等于数据外泄通道成立。关键一句：「一个工具本身不安全
//     也不危险，取决于会话里还有什么别的工具」—— 所以三维标签必须做会话级汇总，
//     而不能只贴在单个工具上。
//
// 现状约束：DSH 的 tools.register 契约里没有 annotations 字段。所以三处落地：
//   ① 写进工具 description（模型真实能读到，最可靠）；
//   ② 进 snapshot，控制面板显示"当前会话凑齐了几件套"；
//   ③ 供限流/门控等运行期判断使用。

/** 只读且幂等的工具：给模型"可以放心重复调"的信号。 */
const READ_ONLY_TOOLS = new Set([
  "ultra_stat", "ultra_diff", "ultra_glob", "ultra_grep", "ultra_files",
  "ultra_search", "ultra_graph", "ultra_hash", "ultra_codec", "ultra_table",
  "ultra_doc", "ultra_ocr", "ultra_env", "ultra_doctor",
  "ultra_git", "ultra_net", "ultra_tls", "ultra_watch",
]);
// 曾被误标为只读的：ultra_clip 有 write（覆盖用户剪贴板）、
// ultra_proc 有 kill（终止进程）、ultra_http 的 method 支持 POST/PUT/DELETE、
// ultra_test 跑测试会写临时文件。测试抓到后改的。
// 1.17.49：ultra_audit 移出只读 —— action=record（confirm:true）会写 .ops-ultra/audit.jsonl；
// 只读声明（readOnlyHint）会被 isConcurrencySafe 继承进入并行组，与写行为冲突。
// 与上面同一处理：默认 action=query 的只读语义不改变，但不该被声明为「只读可并行」。

/** 会改动磁盘或外部状态的工具。 */
const DESTRUCTIVE_TOOLS = new Set([
  "ultra_write", "ultra_pathop", "ultra_replace", "ultra_regex", "ultra_encoding",
  "ultra_rewrite", "ultra_sh", "ultra_db", "ultra_archive", "ultra_json",
  "ultra_batch", "ultra_result", "ultra_lock", "ultra_notify",
  "ultra_clip", "ultra_proc", "ultra_http", "ultra_test",
]);

/** 幂等的写：同一参数重复调用结果相同（覆盖写、格式化），与"追加"类区分。 */
const IDEMPOTENT_WRITE_TOOLS = new Set([
  "ultra_write", "ultra_encoding", "ultra_json", "ultra_batch", "ultra_lock", "ultra_clip",
]);

/** 会接触开放世界（网络 / 外部实体）的工具。 */
const OPEN_WORLD_TOOLS = new Set([
  "ultra_http", "ultra_tls", "ultra_net", "ultra_ocr", "ultra_doc",
]);

/** lethal trifecta 第一件：读私有数据。 */
const READS_PRIVATE = new Set([
  "ultra_files", "ultra_stat", "ultra_glob", "ultra_grep", "ultra_table",
  "ultra_db", "ultra_hash", "ultra_env", "ultra_proc", "ultra_clip",
  "ultra_doc", "ultra_ocr", "ultra_git", "ultra_audit", "ultra_search",
  "ultra_graph", "ultra_diff", "ultra_json", "ultra_encoding", "ultra_result",
  "ultra_watch", "ultra_test", "ultra_sh", "ultra_archive",
]);

/** lethal trifecta 第二件：接触不可信内容（网络、外部进程输出、网页/文档正文）。 */
const SEES_UNTRUSTED = new Set([
  "ultra_http", "ultra_tls", "ultra_sh", "ultra_test", "ultra_proc",
  "ultra_doc", "ultra_ocr", "ultra_watch",
]);

/** lethal trifecta 第三件：能把数据送出去（网络写、命令、剪贴板、通知）。 */
const CAN_EXFILTRATE = new Set([
  "ultra_http", "ultra_sh", "ultra_clip", "ultra_notify", "ultra_net",
]);

/**
 * 真正会把**外部内容**带进上下文的工具 —— 只有这些才点亮 taint。
 *
 * 2026-12-13 实测事故：taint 原来按「seesUntrusted 腿」判定，而那条腿为了提示词
 * 的悲观默认开得很宽（shell、run_code、subagent、连未知工具都算），于是最常见的
 * 两件事——跑一条 pwsh、看一眼 cordis_inspect——就把会话标成「已读过不可信内容」，
 * 红警报又变成常亮。撕裂点是概念混用：
 *   - 能力面（能不能接触不可信输入）→ 该宽，用于提示「路径是否连通」；
 *   - 事故面（是不是真的把外部内容读进来了）→ 该窄，只认真正的外部内容源。
 * Simon Willison 的 trifecta 里 "untrusted content" 指攻击者可控的内容（网页、邮件、
 * 第三方文件、外部 MCP 资源），本地命令的输出不属于这一类 —— 它来自本机，不是外部。
 */
export const TAINT_SOURCES = new Set([
  // 主机自带的外部内容获取
  "web_fetch", "web_search", "research", "platform_search", "video_search",
  "advanced_search", "multi_search", "domain_search", "weather",
  // 外部 MCP 资源（内容由第三方服务决定）
  "read_mcp_resource", "list_mcp_resources",
  // 自家对外抓取
  "ultra_http",
]);

/** 这个名字的调用是否意味着「外部内容进了上下文」。 */
export function taintsContext(name) {
  return TAINT_SOURCES.has(String(name ?? ""));
}


/** VS Code 侧：演示/调试/终端类外部通信能力。 */
const VSCODE_READ_ONLY = new Set([
  "get_diagnostics", "get_symbol_info", "get_references", "workspace_outline",
  "search_symbols", "list_workspaces", "list_directory", "find_files",
  "search_files", "get_file_info", "read_files", "get_diagnostics_for_symbol",
  "get_git_diff", "get_blame", "list_conflicts", "get_symbol_documentation",
  "get_changed_files", "get_call_hierarchy", "get_signature_help",
  "get_document_links", "workspace_symbols", "get_usage_stats",
  "read_file_range", "list_terminals", "get_terminal_output",
  "debug_state", "debug_threads", "debug_stack", "debug_scopes", "debug_variables",
]);
const VSCODE_SEES_UNTRUSTED = new Set([
  "execute_command", "get_terminal_output", "run_and_check", "read_files",
  "read_file_range", "search_files",
]);
const VSCODE_CAN_EXFILTRATE = new Set(["execute_command", "run_and_check", "debug_start", "preview_url"]);

/**
 * 一个工具的完整风险画像。
 * OPS 与 VS Code 两侧共用同一个返回形状，UI 不必分支。
 */
export function riskOf(name, { danger = false, kind = "ops" } = {}) {
  const bare = String(name).replace(/^vscode_/, "");
  const isVscode = kind === "vscode" || String(name).startsWith("vscode_");
  const readOnly = isVscode
    ? VSCODE_READ_ONLY.has(bare)
    : READ_ONLY_TOOLS.has(name);
  const destructive = isVscode ? !readOnly && danger : DESTRUCTIVE_TOOLS.has(name);
  const idempotent = readOnly || (isVscode ? !destructive : IDEMPOTENT_WRITE_TOOLS.has(name));
  const openWorld = isVscode ? VSCODE_CAN_EXFILTRATE.has(bare) : OPEN_WORLD_TOOLS.has(name);
  return {
    hints: {
      readOnlyHint: readOnly,
      destructiveHint: destructive,
      idempotentHint: idempotent,
      openWorldHint: openWorld,
    },
    trifecta: {
      readsPrivate: isVscode ? VSCODE_READ_ONLY.has(bare) || VSCODE_SEES_UNTRUSTED.has(bare) : READS_PRIVATE.has(name),
      seesUntrusted: isVscode ? VSCODE_SEES_UNTRUSTED.has(bare) : SEES_UNTRUSTED.has(name),
      canExfiltrate: isVscode ? VSCODE_CAN_EXFILTRATE.has(bare) : CAN_EXFILTRATE.has(name),
    },
  };
}

/** 一句话风险标签，写进工具 description 供模型读取。 */
export function riskLabel(risk) {
  const parts = [];
  if (risk.hints.readOnlyHint) parts.push("只读");
  if (risk.hints.destructiveHint) parts.push("破坏性");
  if (risk.hints.idempotentHint) parts.push("幂等可重试");
  if (risk.hints.openWorldHint) parts.push("接触外部");
  const t = [];
  if (risk.trifecta.readsPrivate) t.push("读私有");
  if (risk.trifecta.seesUntrusted) t.push("看不可信");
  if (risk.trifecta.canExfiltrate) t.push("可外传");
  return parts.join("·") + (t.length ? "｜" + t.join("/") : "");
}

/**
 * 会话级判定：三件套是否同时可用。
 *
 * 这是博文里最要紧的一条 —— 单个工具无害，组合才产生外泄通道。所以判定输入是
 * "当前启用的一组工具"，而不是任何一个工具。
 *
 * 2026-12-13 修正（实测事故）：判定只说了"能力面齐全"，UI 却按"你现在有外泄风险"
 * 上红警报。全开预设里 3/3 是必然结果，于是警报永远亮着 —— 永远亮的警报等于没有警报
 * （狼来了）。所以 verdict 分两句说：能力面齐全时先说明"尚未发生"，只有 taint
 * 真的点亮（本次会话读过不可信内容）才升级成红色警报。capability 与 incident 是两件事。
 */
export function trifectaOf(tools, taint = { active: false, tools: [] }) {
  const enabled = tools.filter((tool) => tool.enabled !== false);
  // 两种形状都接受：{ trifecta: {...} }（工具定义原样）与 {...trifecta}（snapshot 里摊平后）。
  const leg = (tool, key) => (tool.trifecta || tool)[key] === true;
  const legs = {
    readsPrivate: enabled.filter((tool) => leg(tool, "readsPrivate")).map((tool) => tool.name),
    seesUntrusted: enabled.filter((tool) => leg(tool, "seesUntrusted")).map((tool) => tool.name),
    canExfiltrate: enabled.filter((tool) => leg(tool, "canExfiltrate")).map((tool) => tool.name),
  };
  const count = Object.values(legs).filter((list) => list.length > 0).length;
  const tainted = taint?.active === true;
  const taintTools = tainted ? [...(taint.tools || [])].slice(-3) : [];
  const legSize = (key) => legs[key].length;
  return {
    complete: count === 3,
    legs: count,
    detail: legs,
    // 能力面 vs 现实路径：UI 只该对后者上红。
    tainted,
    taintTools,
    // 给 UI 的直接结论：缺哪一件、能力齐但未触发、或已经成真。
    //
    // 措辞纪律（2026-12-13 实测事故）：旧文案说"建议关掉其中一件"，但每条腿都由
    // 5~22 个工具撑着 —— 关一件根本关不掉（实测：用户按这句话去关，最后关了 22 个
    // OPS + 30 个 VS Code 工具，把插件关成了只读）。所以这里必须说清"关一件没用"
    // 以及真正的三个选项，不能给一条做不到的建议。
    verdict:
      count === 3
        ? tainted
          ? "三件套齐全，且宿主内已观测到外部内容摄入（" + taintTools.join(", ") + "）—— 外泄路径已经成立，不再是假设。注意：这个标记是**宿主进程级**的（面板拿不到会话 id），所以可能来自另一个会话；确认是你这条链路时，最有效的动作不是关外发工具，而是停止继续读入不可信内容，处理完点『清除标记』。"
          : "三件套齐全（能力面）：私有读 " + legSize("readsPrivate") + " 个工具 / 不可信输入 " + legSize("seesUntrusted") + " 个 / 外发通道 " + legSize("canExfiltrate") + " 个同时可用。这是「全开」类预设的结构性结果，关掉一两个工具消不掉。可选：① 接受它——本会话尚未读过不可信内容，路径只是通了、没有走；② 需要严格隔离时切「最小」预设；③ 真要断开，得关掉整条腿（例如全部『看不可信』工具）。"
        : "缺 " + count + "/3 件，外泄通道不完整。",
  };
}

/** 全部 VS Code 工具的 { name -> meta }，供批量操作（预设）使用。 */
export function vscodeToolMetaAll() {
  return VSCODE_TOOL_META;
}

/**
 * 语义预设：给定工具清单与模式，算出要关掉哪些。
 *
 * 抽成纯函数是为了能被单测直接跑，不必构造 HTTP 请求。
 * 模式含义：
 *   all       全开（关掉集合为空）
 *   readonly  只留只读工具 —— 想"看代码但不让模型动"时用
 *   minimal   只留只读且不接触外部的工具 —— 断网级最小面
 */
export function presetPlan(tools, mode) {
  const rows = tools.map((tool) => ({
    name: tool.name,
    kind: tool.kind || (String(tool.name).startsWith("vscode_") ? "vscode" : "ops"),
    risk: riskOf(tool.name, { danger: tool.danger === true, kind: tool.kind }),
  }));
  const keep = (risk) => {
    if (mode === "readonly") return risk.hints.readOnlyHint;
    if (mode === "minimal") return risk.hints.readOnlyHint && !risk.hints.openWorldHint;
    return true;
  };
  const disable = rows.filter((row) => !keep(row.risk)).map((row) => row.name);
  return { mode, disable, keep: rows.length - disable.length, total: rows.length };
}

// ============================================================
// 宿主自带工具（不属于本插件）的风险画像
// ============================================================
//
// 为什么本插件要管别人的工具：DSH 的工具执行流水线里有 tools/post-execute 接缝，
// 挂上去就能看见**整个会话**的工具流，包括 bash / pwsh / web_fetch 这些宿主自带的。
// 而它们恰恰是最大的风险面 —— 我们的 91 个工具再怎么加固，模型用一条 curl 就绕过去了。
//
// 这里只做**观测与声明**，不做裁决：裁决是 dsh-permission-rules 的领域（它在
// tools/pre-execute 上做 allow/deny/ask），两边抢同一个点会打架。
export const CORE_TOOL_RISK = {
  bash: { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: true } },
  pwsh: { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: true } },
  terminal: { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: true } },
  write: { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  edit: { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  read: { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } },
  glob: { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } },
  grep: { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } },
  web_fetch: { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  web_search: { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  research: { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  run_code: { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: true } },
  subagent: { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: false } },
  "bash_session": { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: true } },
  "cache_search": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } },
  "platform_search": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  "video_search": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  "weather": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  "advanced_search": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  "multi_search": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  "domain_search": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: false, seesUntrusted: true, canExfiltrate: false } },
  "list_agents": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: false } },
  "send_message": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: false } },
  "interrupt_agent": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: false } },
  "todo_write": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "ask_user_question": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "present": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "skill": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "job_list": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "job_output": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "job_kill": { hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "create_goal": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "get_goal": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "update_goal": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "schedule_create": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "schedule_edit": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "schedule_list": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "schedule_view": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "list_mcp_resources": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "list_mcp_resource_templates": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "read_mcp_resource": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } },
  "working_directory": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "load_workspace_dependencies": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "list_subagent_models": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "modlens_read_image": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: false, seesUntrusted: false, canExfiltrate: false } },
  "read_image": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } },
  "codebase_search": { hints: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, trifecta: { readsPrivate: true, seesUntrusted: false, canExfiltrate: false } },
  "wait_agent": { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: false } },
  subagent_fork: { hints: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }, trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: false } },
};

/** 查核心工具的画像；未知工具按 MCP 的最坏假设返回。 */
export function coreToolRisk(name) {
  const known = CORE_TOOL_RISK[name];
  if (known) return known;
  return {
    hints: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
    trifecta: { readsPrivate: true, seesUntrusted: true, canExfiltrate: true },
  };
}

/** 未知工具是否值得单独在 UI 上标出来（我们没见过它）。 */
export function isKnownCoreTool(name) {
  return Object.prototype.hasOwnProperty.call(CORE_TOOL_RISK, name);
}
