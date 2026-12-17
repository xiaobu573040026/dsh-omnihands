// omnihands/cards —— 工具在对话里的卡片投影（presentCall / presentResult）。
//
// 依据：DSH 官方《工具编写参考》(docs/cookbook/adding-a-tool.zh.md)「工具在 UI 中的渲染方式」：
//   output.render      给**模型**看的内容
//   presentCall        PENDING 卡片（调用发起时）
//   presentResult      完成后的卡片
//   presentationMeta   可回放的持久化卡片数据
//   没有这些方法的工具会回退到通用卡片（标题 = 工具名，原始 args 当输入）。
//
// 本插件此前 91 个工具全部没有卡片方法 —— 对话里就是一堆原始 JSON。
// 这一层把它们投影成宿主原生的几种卡片：terminal / diff / read / search / generic。
//
// 硬性规则（官方原文，违反会出问题）：
//   1. 纯函数 —— 实时流式与会话回放都会调用，不许做 I/O、不读会话状态、不用时钟/随机数；
//   2. UI 格式不进模型结果 —— 围栏、diff、相对路径不能为了 UI 混进规范值；
//   3. 展示方法出错只能退化成通用卡片，绝不能抛异常让回放崩掉。
// 这里第 3 条由 defineSafe 兜住：任何异常都返回 undefined（宿主用通用卡片）。

/** 从参数里尽量取出涉及的文件路径，让编辑器能跟随/跳转。 */
function locationsOf(args) {
  if (!args || typeof args !== "object") return undefined;
  const out = [];
  const push = (value, line) => {
    if (typeof value !== "string" || value === "") return;
    if (out.length >= 12) return;
    out.push(line === undefined ? { path: value } : { path: value, line: Number(line) || undefined });
  };
  for (const key of ["path", "file", "cwd", "to", "out", "db", "target"]) push(args[key]);
  if (Array.isArray(args.paths)) for (const p of args.paths.slice(0, 8)) push(p);
  if (Array.isArray(args.files)) {
    for (const f of args.files.slice(0, 8)) {
      if (typeof f === "string") push(f);
      else if (f && typeof f === "object") push(f.path || f.file, f.startLine || f.line);
    }
  }
  if (args.filePaths && Array.isArray(args.filePaths)) for (const p of args.filePaths.slice(0, 8)) push(p);
  if (typeof args.line === "number" && out.length === 0) return undefined;
  return out.length ? out : undefined;
}

/** 截断成短文本（纯函数）。 */
function clip(text, max) {
  const s = String(text);
  return s.length > max ? s.slice(0, max) + "…" : s;
}

/** 一句短摘要：卡片标题下面那行。 */
function summaryOf(args) {
  if (!args || typeof args !== "object") return undefined;
  const bits = [];
  for (const key of ["action", "op", "mode", "method", "language", "pattern", "command", "query", "glob"]) {
    const value = args[key];
    if (value === undefined || value === null) continue;
    const text = Array.isArray(value) ? value.slice(0, 3).join(", ") : String(value);
    bits.push(key + " " + clip(text, 60));
    if (bits.length >= 3) break;
  }
  if (bits.length) return bits.join(" · ");

  // 1.17.55 兜底：模型这次没带上面 9 个字段（只给了 path / files 之类）时，
  // 卡片正文不能是空的 —— 此前 summaryOf 返回 undefined，卡片只剩标题，
  // 同一会话里传了 command / query 的调用又有正文，看起来就是「时有时无」。
  // 顺序：路径类字段 → paths[0]/files[0] → 任意短字符串 → 键名枚举 → undefined。
  for (const key of ["path", "file", "cwd", "to", "out", "db", "target"]) {
    const value = args[key];
    if (typeof value === "string" && value !== "") return key + " " + clip(value, 60);
  }
  if (Array.isArray(args.paths) && typeof args.paths[0] === "string" && args.paths[0] !== "") {
    return "paths " + clip(args.paths[0], 60);
  }
  if (Array.isArray(args.files) && args.files.length > 0) {
    const first = args.files[0];
    const value = typeof first === "string" ? first : (first && typeof first === "object" ? (first.path || first.file) : undefined);
    if (typeof value === "string" && value !== "") return "files " + clip(value, 60);
  }
  // 任意短字符串值（跳过超长内容，避免把整篇正文当摘要）
  for (const key of Object.keys(args)) {
    const value = args[key];
    if (typeof value === "string" && value !== "" && value.length <= 200) return key + " " + clip(value, 60);
  }
  // 键名枚举：实在没有字符串就列出前 3 个键
  const keys = Object.keys(args).slice(0, 3);
  const shown = keys
    .filter((k) => args[k] !== undefined && args[k] !== null)
    .map((k) => k + " " + clip(typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k], 40));
  if (shown.length) return shown.join(" · ");
  return undefined;
}

/**
 * 把一次调用投影成卡片视图。
 * 返回 undefined 表示"用通用卡片"（宿主会自己兜底），这是合法输出。
 */
export function presentCallOf(name, args) {
  try {
    const locations = locationsOf(args);
    const summary = summaryOf(args);
    // 1.17.55：content 永不为空字符串 —— 宿主卡片正文空了就只剩标题。
    const base = name.replace(/^ultra_/, "");
    const content = summary || base;

    // shell 类：宿主有原生终端卡片，标题就是命令
    if (name === "ultra_sh") {
      const command = typeof args?.command === "string" ? args.command : typeof args?.script === "string" ? args.script.split("\n")[0] : "";
      return {
        card: "terminal",
        title: command || "运行命令",
        description: typeof args?.cwd === "string" ? "cwd: " + args.cwd : undefined,
        cwd: typeof args?.cwd === "string" ? args.cwd : undefined,
      };
    }

    // 写文件类：diff 卡片（调用时还没有旧内容，官方示例 write 用 oldText: null）
    if (name === "ultra_write" && typeof args?.path === "string" && typeof args?.content === "string") {
      return {
        card: "diff",
        title: "写入 " + args.path,
        diffs: [{ path: args.path, oldText: null, newText: args.content.slice(0, 4000) }],
        locations,
      };
    }

    // 搜索类：search 卡片
    if (name === "ultra_grep" || name === "ultra_glob" || name === "ultra_replace" || name === "ultra_regex") {
      return { card: "generic", kind: "search", title: (summary || base).slice(0, 80), content, locations };
    }

    // 读文件类：read 卡片（pending 状态官方也建议 generic，内容执行后才有）
    if (name === "ultra_files" || name === "ultra_table" || name === "ultra_doc") {
      return { card: "generic", kind: "read", title: (summary || base).slice(0, 80), content, locations };
    }

    // 网络类：kind 只取官方枚举里的 read/search，web 是 **card** 类型不是 kind，
    // 传错会被当成未知 kind 而丢掉图标。
    if (name === "ultra_http" || name === "ultra_tls" || name === "ultra_net") {
      return { card: "generic", title: (summary || base).slice(0, 80), content, locations };
    }

    return { card: "generic", title: base, content, locations };
  } catch {
    return undefined; // 展示绝不能导致回放崩溃
  }
}

/** 完成后的卡片。只有拿得到确定数据时才升级卡片类型。 */
export function presentResultOf(name, args, result) {
  try {
    const isError = result && result.isError === true;
    const content = Array.isArray(result && result.content) ? result.content : [];
    const text = content.filter((b) => b && b.type === "text").map((b) => b.text).join("\n");
    // 1.17.55：结果正文为空时回退到参数摘要 / 工具短名，避免卡片只剩标题。
    const fallback = summaryOf(args) || name.replace(/^ultra_/, "");

    if (isError) return { card: "generic", title: name.replace(/^ultra_/, "") + " 失败", content: text.slice(0, 2000) || fallback };

    // shell：终端卡片，带原始输出
    if (name === "ultra_sh") {
      return {
        card: "terminal",
        title: typeof args?.command === "string" ? args.command : "运行命令",
        content: text.slice(0, 8000) || fallback,
      };
    }
    // 搜索类：search 结果
    if (name === "ultra_grep" || name === "ultra_glob") {
      return { card: "search", title: name.replace(/^ultra_/, ""), content: text.slice(0, 4000) || fallback };
    }
    // 读类：read 结果
    if (name === "ultra_files" || name === "ultra_table") {
      return { card: "read", title: name.replace(/^ultra_/, ""), content: text.slice(0, 6000) || fallback };
    }
    return { card: "generic", title: name.replace(/^ultra_/, ""), content: text.slice(0, 3000) || fallback };
  } catch {
    return undefined;
  }
}

/**
 * 可回放的卡片数据（官方 presentationMeta）。
 *
 * 官方原文：从同一个规范值派生可回放的 JSON，核心把它持久化在 tool/result 上并传给
 * presentResult，因此需要结果期事实的卡片（例如 write 的已应用 hunk）无需持久化
 * 规范值也能在回放中重现。
 *
 * 我们只对 write 做：args 里已经带了 path 与 content，回放时能重建同一条 diff；
 * 其他工具的卡片内容都来自 result.content，本来就在日志里。
 */
export function presentationMetaOf(name, args, value) {
  try {
    if (name === "ultra_write" && value && value.ok === true && Array.isArray(value.files)) {
      const diffs = value.files
        .filter((f) => f && typeof f.path === "string")
        .map((f) => ({ path: f.path, oldText: null, newText: typeof args?.content === "string" ? args.content.slice(0, 4000) : "" }));
      if (diffs.length) return { diffs };
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** 完成卡片优先用持久化的 meta（回放时 args 可能已经不在上下文里）。 */
export function presentResultFromMeta(name, args, result) {
  try {
    if (name === "ultra_write" && result && result.meta && Array.isArray(result.meta.diffs)) {
      return { card: "diff", title: "已写入 " + result.meta.diffs.map((d) => d.path).join(", "), diffs: result.meta.diffs };
    }
    return presentResultOf(name, args, result);
  } catch {
    return undefined;
  }
}
