// omnihands/export —— 把会话能力快照渲染成 markdown。
//
// 为什么需要：生态里有一整类插件在做"装机前的静态能力披露"（dsh-vet / dsh-trust-check），
// 但那是**包**级别的。真正需要披露的是**会话**级别 —— 同一个包开了哪些工具、带着哪些
// 风险，才是当时的攻击面。这份导出就是给审计、给贴进 issue、给三天后的自己看的。

const TICK = String.fromCharCode(96); // 反引号单独取，避免模板里反复转义

export function renderSnapshotMarkdown(snap) {
  const out = [];
  const push = (...items) => out.push(...items);
  push("# OmniHands 能力快照", "");
  push("- 生成时间：" + new Date().toISOString());
  push("- 插件：" + (snap.plugin || "?") + " v" + (snap.version || "?"));
  const counts = snap.counts || {};
  push("- 工具：开 " + (counts.enabled ?? 0) + "/" + (counts.total ?? 0) + "（本地 " + (counts.ops ?? 0) + " + 编辑器 " + (counts.vscode ?? 0) + "）");
  push("- 状态文件：" + (snap.statePath || "?"));
  push("");
  push("## 外泄通道（Lethal Trifecta）", "");
  const tri = snap.risk && snap.risk.trifecta;
  if (tri) {
    push("判定：**" + tri.legs + "/3**" + (tri.complete ? " —— 三件齐全" : ""));
    push("");
    push("| 腿 | 可用工具 |");
    push("|---|---|");
    const LABELS = [["readsPrivate", "读私有数据"], ["seesUntrusted", "看不可信内容"], ["canExfiltrate", "可对外发送"]];
    for (const [key, label] of LABELS) {
      const list = (tri.detail && tri.detail[key]) || [];
      const shown = list.length > 6 ? list.slice(0, 6).join(", ") + " …共 " + list.length : list.join(", ");
      push("| " + label + " | " + (shown || "无") + " |");
    }
    push("");
    push("> " + (tri.verdict || ""));
  }
  const taint = snap.risk && snap.risk.taint;
  if (taint && taint.active) {
    push("");
    push("**taint**：本会话已读过不可信内容（" + (taint.tools || []).join(", ") + "）。");
  }
  push("");
  push("## 工具清单", "");
  push("| 工具 | 状态 | 风险 | 调用 | 失败 |");
  push("|---|---|---|---|---|");
  for (const surface of snap.surfaces || []) {
    for (const group of surface.groups || []) {
      for (const tool of group.tools || []) {
        const stats = tool.stats || {};
        push("| " + TICK + tool.name + TICK + " | " + (tool.enabled ? "开" : "关") + " | " + (tool.riskLabel || "") + " | " + (stats.calls || 0) + " | " + (stats.errors || 0) + " |");
      }
    }
  }
  push("");
  push("## 编辑器语义层", "");
  push("- 状态：" + (snap.vscode && snap.vscode.state || "unknown") + (snap.vscode && snap.vscode.lastError ? "（" + snap.vscode.lastError + "）" : ""));
  push("- 工作区：" + (snap.vscode && snap.vscode.workspace || "未解析"));
  push("- 工具数：" + (snap.vscode && snap.vscode.toolCount || 0));
  push("");
  return out.join("\n");
}
