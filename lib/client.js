// dsh-omnihands/client —— 左侧边栏控制面板（React，无构建期依赖）。
//
// 视觉语言：shadcn/ui（neutral base）+ Linear/Vercel 式侧栏密度。
// 为什么手写 CSS 而不是 Tailwind：DSH 的 client 插件是运行期加载的单文件模块，
// 没有构建链可以跑 PostCSS；把设计 token 写成 CSS 变量（--oh-*）后，
// 深色模式只换一组变量值，组件代码零改动。
//
// 三个 slot：
//   sidebar.panellist -> 侧栏图标入口
//   main              -> 点开后占据主区域的面板
//   plugins.row.config -> 插件管理页里的行配置（复用同一个面板，page 模式）
window.__ModuleLoader__.load({
  id: "dsh-omnihands",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    const react = require("react");
    const jsxRuntime = require("react/jsx-runtime");
    const h = react.createElement;
    const { useState, useEffect, useMemo, useCallback, useRef } = react;

    const CSS = ".oh-root{--oh-bg:hsl(0 0% 100%);--oh-fg:hsl(240 10% 3.9%);--oh-card:hsl(0 0% 100%);--oh-card-fg:hsl(240 10% 3.9%);\n--oh-muted:hsl(240 4.8% 95.9%);--oh-muted-fg:hsl(240 3.8% 46.1%);--oh-border:hsl(240 5.9% 90%);--oh-input:hsl(240 5.9% 90%);\n--oh-primary:hsl(240 5.9% 10%);--oh-primary-fg:hsl(0 0% 98%);--oh-ring:hsl(240 5% 64.9%);\n--oh-danger:hsl(0 72% 51%);--oh-danger-soft:hsl(0 86% 97%);--oh-success:hsl(142 71% 45%);--oh-success-soft:hsl(142 76% 96%);\n--oh-warn:hsl(32 95% 44%);--oh-warn-soft:hsl(38 100% 96%);--oh-accent:hsl(240 4.8% 95.9%);\n--oh-radius:.5rem;--oh-radius-sm:.375rem;--oh-radius-lg:.75rem;\n--oh-font:ui-sans-serif,-apple-system,BlinkMacSystemFont,\"Segoe UI Variable Text\",\"Segoe UI\",system-ui,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;\n--oh-mono:ui-monospace,SFMono-Regular,\"SF Mono\",Menlo,Consolas,\"Liberation Mono\",monospace;\n--oh-shadow:0 1px 2px 0 rgb(0 0 0/.05);--oh-shadow-md:0 4px 6px -1px rgb(0 0 0/.1),0 2px 4px -2px rgb(0 0 0/.1);\ncolor-scheme:light;font-family:var(--oh-font);color:var(--oh-fg);\n/* 高度链（这是「面板滚不动」的根因，见 CHANGELOG 1.2.5）：\n   宿主 .centerCol 是 overflow:hidden，.mainPanel 是 flex:1 的 flex 列 —— 高度确定。\n   但本插件根节点此前没有 height，于是 .oh2-app 的 height:100% 相对 auto 失效，\n   内容把根节点撑高、被宿主 overflow:hidden 直接裁掉：不显示，也滚不动。\n   所以根节点必须：a) 拿到 100% 高度；b) 自己成为 flex 列；c) overflow:hidden 把\n   滚动限制在自己的 .oh2-view 里，别让内容冒到宿主那一层被裁。 */\nheight:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;\n/* JS 兜底：入口页若父容器高度不确定，面板自己量一次可用高度写进 --oh-avail。 */\nmax-height:var(--oh-avail, none)}\n.oh-root.oh-dark{--oh-bg:hsl(240 10% 3.9%);--oh-fg:hsl(0 0% 98%);--oh-card:hsl(240 10% 5.9%);--oh-card-fg:hsl(0 0% 98%);\n--oh-muted:hsl(240 3.7% 15.9%);--oh-muted-fg:hsl(240 5% 64.9%);--oh-border:hsl(240 3.7% 15.9%);--oh-input:hsl(240 3.7% 15.9%);\n--oh-primary:hsl(0 0% 98%);--oh-primary-fg:hsl(240 5.9% 10%);--oh-ring:hsl(240 4.9% 83.9%);\n--oh-danger:hsl(0 62% 50%);--oh-danger-soft:hsl(0 30% 14%);--oh-success:hsl(142 60% 42%);--oh-success-soft:hsl(142 30% 12%);\n--oh-warn:hsl(38 85% 52%);--oh-warn-soft:hsl(38 40% 13%);--oh-accent:hsl(240 3.7% 15.9%);\n--oh-shadow:0 1px 2px 0 rgb(0 0 0/.4);--oh-shadow-md:0 4px 6px -1px rgb(0 0 0/.5),0 2px 4px -2px rgb(0 0 0/.4);\ncolor-scheme:dark;}\n@media (prefers-color-scheme:dark){.oh-root.oh-auto{--oh-bg:hsl(240 10% 3.9%);--oh-fg:hsl(0 0% 98%);--oh-card:hsl(240 10% 5.9%);\n--oh-card-fg:hsl(0 0% 98%);--oh-muted:hsl(240 3.7% 15.9%);--oh-muted-fg:hsl(240 5% 64.9%);--oh-border:hsl(240 3.7% 15.9%);\n--oh-input:hsl(240 3.7% 15.9%);--oh-primary:hsl(0 0% 98%);--oh-primary-fg:hsl(240 5.9% 10%);--oh-ring:hsl(240 4.9% 83.9%);\n--oh-danger:hsl(0 62% 50%);--oh-danger-soft:hsl(0 30% 14%);--oh-success:hsl(142 60% 42%);--oh-success-soft:hsl(142 30% 12%);\n--oh-warn:hsl(38 85% 52%);--oh-warn-soft:hsl(38 40% 13%);--oh-accent:hsl(240 3.7% 15.9%);\n--oh-shadow:0 1px 2px 0 rgb(0 0 0/.4);--oh-shadow-md:0 4px 6px -1px rgb(0 0 0/.5),0 2px 4px -2px rgb(0 0 0/.4);\ncolor-scheme:dark;}}\n.oh-root *,.oh-root *::before,.oh-root *::after{box-sizing:border-box}\n.oh-head{padding:20px 22px 0;flex:0 0 auto}\n.oh-titleRow{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}\n.oh-title{font-size:19px;font-weight:650;letter-spacing:-.01em;line-height:1.25;display:flex;align-items:center;gap:9px;margin:0}\n.oh-titleMark{width:22px;height:22px;border-radius:6px;background:var(--oh-primary);color:var(--oh-primary-fg);display:grid;place-items:center;flex:0 0 auto}\n.oh-sub{margin:5px 0 0;font-size:12.5px;color:var(--oh-muted-fg);line-height:1.5}\n.oh-actions{display:flex;align-items:center;gap:6px;flex:0 0 auto}\n.oh-iconBtn{width:30px;height:30px;display:grid;place-items:center;border:1px solid var(--oh-border);border-radius:var(--oh-radius-sm);\nbackground:var(--oh-card);color:color-mix(in srgb,var(--oh-fg) 72%,transparent);cursor:pointer;transition:background .13s,color .13s,border-color .13s;padding:0}\n.oh-iconBtn:hover{color:var(--oh-fg)}\n.oh-iconBtn:hover{background:var(--oh-accent);color:var(--oh-fg)}\n.oh-iconBtn:focus-visible{outline:2px solid var(--oh-ring);outline-offset:2px}\n.oh-iconBtn[aria-pressed=true]{background:var(--oh-primary);color:var(--oh-primary-fg);border-color:var(--oh-primary)}\n.oh-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:14px 0 0}\n.oh-stat{border:1px solid var(--oh-border);border-radius:var(--oh-radius);background:var(--oh-card);padding:10px 12px;min-width:0}\n.oh-statNum{font-size:20px;font-weight:650;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}\n.oh-statNum small{font-size:12px;font-weight:500;color:var(--oh-muted-fg);margin-left:2px}\n.oh-statLabel{font-size:11px;color:var(--oh-muted-fg);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.oh-toolbar{display:flex;gap:8px;align-items:center;margin:14px 0 0;flex-wrap:wrap}\n.oh-tabs{display:inline-flex;padding:3px;gap:2px;background:var(--oh-muted);border-radius:var(--oh-radius);flex:0 0 auto}\n.oh-tab{border:0;background:transparent;color:var(--oh-muted-fg);font:inherit;font-size:12.5px;font-weight:500;\npadding:5px 11px;border-radius:var(--oh-radius-sm);cursor:pointer;white-space:nowrap;transition:background .13s,color .13s}\n.oh-tab:hover{color:var(--oh-fg)}\n.oh-tab[aria-selected=true]{background:var(--oh-card);color:var(--oh-fg);box-shadow:var(--oh-shadow)}\n.oh-search{position:relative;flex:1 1 180px;min-width:140px}\n.oh-search input{width:100%;height:32px;border:1px solid var(--oh-input);border-radius:var(--oh-radius-sm);\nbackground:var(--oh-card);color:var(--oh-fg);font:inherit;font-size:12.5px;padding:0 10px 0 30px}\n.oh-search input::placeholder{color:var(--oh-muted-fg)}\n.oh-search input:focus{outline:2px solid var(--oh-ring);outline-offset:-1px;border-color:transparent}\n.oh-search svg{position:absolute;left:9px;top:50%;transform:translateY(-50%);color:var(--oh-muted-fg);pointer-events:none}\n.oh-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:14px 22px 20px;display:flex;flex-direction:column;gap:14px;scrollbar-gutter:stable}\n.oh-body::-webkit-scrollbar{width:9px}\n.oh-body::-webkit-scrollbar-thumb{background:var(--oh-border);border-radius:99px;border:2px solid var(--oh-bg)}\n.oh-surface{display:flex;flex-direction:column;gap:10px}\n.oh-surfaceHead{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}\n.oh-surfaceName{font-size:13px;font-weight:650;letter-spacing:-.01em}\n.oh-surfaceSub{font-size:11.5px;color:var(--oh-muted-fg)}\n.oh-group{border:1px solid var(--oh-border);border-radius:var(--oh-radius);background:var(--oh-card);overflow:hidden;box-shadow:var(--oh-shadow)}\n.oh-groupHead{display:flex;align-items:center;gap:9px;padding:9px 12px;cursor:pointer;user-select:none;\nbackground:var(--oh-card);transition:background .13s;border:0;width:100%;font:inherit;color:inherit;text-align:left}\n.oh-groupHead:hover{background:var(--oh-accent)}\n.oh-groupHead:focus-visible{outline:2px solid var(--oh-ring);outline-offset:-2px}\n.oh-chev{flex:0 0 auto;color:var(--oh-muted-fg);transition:transform .16s ease}\n.oh-chev.open{transform:rotate(90deg)}\n.oh-groupName{font-size:12.5px;font-weight:600;flex:0 0 auto}\n.oh-groupCount{font-size:11px;color:var(--oh-muted-fg);font-variant-numeric:tabular-nums;flex:0 0 auto}\n.oh-groupBlurb{font-size:11px;color:var(--oh-muted-fg);flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.oh-groupTools{border-top:1px solid var(--oh-border);display:flex;flex-direction:column}\n.oh-tool{display:flex;gap:11px;align-items:flex-start;padding:11px 12px;border-bottom:1px solid var(--oh-border);transition:background .13s}\n.oh-tool:last-child{border-bottom:0}\n.oh-tool:hover{background:var(--oh-accent)}\n.oh-toolMain{flex:1 1 auto;min-width:0}\n.oh-toolTop{display:flex;align-items:center;gap:7px;flex-wrap:wrap}\n.oh-toolName{font-size:12.5px;font-weight:600;letter-spacing:-.005em}\n.oh-toolId{font-family:var(--oh-mono);font-size:10.5px;color:var(--oh-muted-fg);background:var(--oh-muted);\npadding:1.5px 5px;border-radius:4px;letter-spacing:-.01em}\n.oh-toolDesc{font-size:11.5px;line-height:1.55;color:var(--oh-muted-fg);margin-top:4px;\ndisplay:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}\n.oh-tool.expanded .oh-toolDesc{-webkit-line-clamp:unset;display:block}\n.oh-toolMeta{display:flex;gap:10px;margin-top:5px;font-size:10.5px;color:var(--oh-muted-fg);flex-wrap:wrap}\n.oh-toolMeta b{font-weight:600;color:var(--oh-fg);font-variant-numeric:tabular-nums}\n.oh-badge{display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:600;line-height:1;\npadding:3px 6px;border-radius:999px;border:1px solid transparent;white-space:nowrap;letter-spacing:.01em}\n.oh-badge.danger{color:var(--oh-danger);background:var(--oh-danger-soft);border-color:color-mix(in srgb,var(--oh-danger) 25%,transparent)}\n.oh-badge.warn{color:var(--oh-warn);background:var(--oh-warn-soft);border-color:color-mix(in srgb,var(--oh-warn) 25%,transparent)}\n.oh-badge.ok{color:var(--oh-success);background:var(--oh-success-soft);border-color:color-mix(in srgb,var(--oh-success) 25%,transparent)}\n.oh-badge.muted{color:var(--oh-muted-fg);background:var(--oh-muted);border-color:var(--oh-border)}\n.oh-switch{position:relative;flex:0 0 auto;width:36px;height:20px;border-radius:999px;border:1px solid var(--oh-border);\nbackground:var(--oh-muted);cursor:pointer;padding:0;transition:background .16s,border-color .16s;margin-top:2px}\n.oh-switch:focus-visible{outline:2px solid var(--oh-ring);outline-offset:2px}\n.oh-switch .oh-thumb{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;\nbackground:var(--oh-card);box-shadow:0 1px 2px rgb(0 0 0/.25);transition:transform .16s ease,background .16s}\n.oh-switch[aria-checked=true]{background:var(--oh-primary);border-color:var(--oh-primary)}\n.oh-switch[aria-checked=true] .oh-thumb{transform:translateX(16px);background:var(--oh-primary-fg)}\n.oh-switch[data-mixed=true]{background:var(--oh-warn);border-color:var(--oh-warn)}\n.oh-switch[data-mixed=true] .oh-thumb{transform:translateX(8px);background:#fff}\n.oh-switch:disabled{opacity:.45;cursor:not-allowed}\n.oh-foot{flex:0 0 auto;border-top:1px solid var(--oh-border);background:var(--oh-card);\npadding:10px 22px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}\n.oh-status{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--oh-muted-fg);min-width:0}\n.oh-dot{width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:var(--oh-muted-fg)}\n.oh-dot.on{background:var(--oh-success);box-shadow:0 0 0 3px color-mix(in srgb,var(--oh-success) 18%,transparent)}\n.oh-dot.err{background:var(--oh-danger);box-shadow:0 0 0 3px color-mix(in srgb,var(--oh-danger) 18%,transparent)}\n.oh-dot.busy{background:var(--oh-warn);animation:oh-pulse 1.1s ease-in-out infinite}\n@keyframes oh-pulse{0%,100%{opacity:1}50%{opacity:.35}}\n.oh-spacer{flex:1 1 auto}\n.oh-btn{height:28px;padding:0 11px;border-radius:var(--oh-radius-sm);border:1px solid var(--oh-border);\nbackground:var(--oh-card);color:var(--oh-fg);font:inherit;font-size:11.5px;font-weight:500;cursor:pointer;\ndisplay:inline-flex;align-items:center;gap:5px;transition:background .13s,border-color .13s;white-space:nowrap}\n.oh-btn:hover{background:var(--oh-accent)}\n.oh-btn:focus-visible{outline:2px solid var(--oh-ring);outline-offset:2px}\n.oh-btn:disabled{opacity:.5;cursor:not-allowed}\n.oh-btn.primary{background:var(--oh-primary);color:var(--oh-primary-fg);border-color:var(--oh-primary)}\n.oh-btn.primary:hover{background:color-mix(in srgb,var(--oh-primary) 90%,transparent)}\n.oh-empty{padding:34px 16px;text-align:center;color:var(--oh-muted-fg);font-size:12.5px;\nborder:1px dashed var(--oh-border);border-radius:var(--oh-radius);background:color-mix(in srgb,var(--oh-card) 60%,transparent)}\n.oh-empty svg{margin:0 auto 10px;display:block;opacity:.5}\n.oh-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483000;\nbackground:var(--oh-fg);color:var(--oh-bg);font-size:12px;font-weight:500;padding:8px 14px;\nborder-radius:999px;box-shadow:var(--oh-shadow-md);pointer-events:none;animation:oh-toastIn .18s ease}\n@keyframes oh-toastIn{from{opacity:0;transform:translate(-50%,6px)}to{opacity:1;transform:translate(-50%,0)}}\n.oh-skel{height:56px;border-radius:var(--oh-radius);background:linear-gradient(90deg,var(--oh-muted) 25%,var(--oh-accent) 37%,var(--oh-muted) 63%);\nbackground-size:400% 100%;animation:oh-shimmer 1.3s ease infinite}\n@keyframes oh-shimmer{0%{background-position:100% 0}100%{background-position:-100% 0}}\n.oh-note{font-size:11px;color:var(--oh-muted-fg);line-height:1.6;border-left:2px solid var(--oh-border);padding-left:9px}\n@media (max-width:560px){.oh-head{padding:16px 14px 0}.oh-body{padding:12px 14px 16px}.oh-foot{padding:9px 14px}\n.oh-groupBlurb{display:none}.oh-stat{padding:9px 10px}.oh-statNum{font-size:18px}}\n@media (max-width:380px){.oh-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}\n\n.oh-risk{border:1px solid var(--oh-border);border-radius:var(--oh-radius);background:var(--oh-card);\npadding:10px 12px;display:flex;flex-direction:column;gap:7px}\n.oh-risk.danger{border-color:color-mix(in srgb,var(--oh-danger) 35%,transparent);background:var(--oh-danger-soft)}\n.oh-riskHead{display:flex;align-items:center;gap:6px;color:var(--oh-muted-fg)}\n.oh-risk.danger .oh-riskHead{color:var(--oh-danger)}\n.oh-riskTitle{font-size:12px;font-weight:600}\n.oh-riskLegs{margin-left:auto;font-size:11.5px;font-variant-numeric:tabular-nums;font-weight:600}\n.oh-riskLights{display:flex;gap:6px;flex-wrap:wrap}\n.oh-riskLight{display:inline-flex;align-items:center;gap:5px;font-size:11px;color:var(--oh-muted-fg);\nborder:1px solid var(--oh-border);border-radius:999px;padding:2.5px 8px;background:color-mix(in srgb,var(--oh-bg) 50%,transparent)}\n.oh-riskLight .oh-riskDot{width:6px;height:6px;border-radius:50%;background:var(--oh-border)}\n.oh-riskLight.on{color:var(--oh-fg);border-color:var(--oh-border)}\n.oh-riskLight.on .oh-riskDot{background:var(--oh-warn);box-shadow:0 0 0 2px color-mix(in srgb,var(--oh-warn) 20%,transparent)}\n.oh-risk.danger .oh-riskLight.on .oh-riskDot{background:var(--oh-danger);box-shadow:0 0 0 2px color-mix(in srgb,var(--oh-danger) 20%,transparent)}\n.oh-riskText{font-size:11px;line-height:1.55;color:var(--oh-muted-fg)}\n.oh-risk.danger .oh-riskText{color:var(--oh-danger)}\n.oh-riskTaint{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10.5px;color:var(--oh-warn);border-top:1px dashed var(--oh-border);padding-top:6px;margin-top:2px}\n.oh-riskTaint .oh-chip{height:22px;padding:0 9px;font-size:10.5px}\n\n.oh-recent{border:1px solid var(--oh-border);border-radius:var(--oh-radius);background:var(--oh-card);overflow:hidden}\n.oh-recentHead{display:flex;align-items:center;gap:7px;width:100%;padding:8px 12px;border:0;background:transparent;\nfont:inherit;color:inherit;cursor:pointer;text-align:left}\n.oh-recentHead:hover{background:var(--oh-accent)}\n.oh-recentTitle{font-size:12px;font-weight:600}\n.oh-recentCount{font-size:11px;color:var(--oh-muted-fg);font-variant-numeric:tabular-nums}\n.oh-recentClear{font-size:11px;color:var(--oh-muted-fg);padding:2px 6px;border-radius:4px}\n.oh-recentClear:hover{background:var(--oh-muted);color:var(--oh-fg)}\n.oh-recentList{border-top:1px solid var(--oh-border);display:flex;flex-direction:column}\n.oh-recentRow{display:grid;grid-template-columns:56px minmax(0,auto) auto 1fr auto;gap:8px;align-items:baseline;\npadding:5px 12px;font-size:11px;border-bottom:1px solid var(--oh-border)}\n.oh-recentRow:last-child{border-bottom:0}\n.oh-recentRow.bad{background:var(--oh-danger-soft)}\n.oh-recentTime{font-family:var(--oh-mono);font-size:10px;color:var(--oh-muted-fg)}\n.oh-recentTool{font-family:var(--oh-mono);font-size:10.5px;color:var(--oh-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}\n.oh-recentArgs{color:var(--oh-muted-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.oh-recentMs{font-family:var(--oh-mono);font-size:10px;color:var(--oh-muted-fg);font-variant-numeric:tabular-nums}\n\n.oh-presets{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:12px}\n.oh-presetLabel{font-size:11px;color:var(--oh-muted-fg);margin-right:2px}\n.oh-chip{height:26px;padding:0 11px;border-radius:999px;border:1px solid var(--oh-border);\nbackground:var(--oh-card);color:var(--oh-fg);font:inherit;font-size:11.5px;font-weight:500;cursor:pointer;\ntransition:background .13s,border-color .13s}\n.oh-chip:hover{background:var(--oh-accent)}\n.oh-chip:focus-visible{outline:2px solid var(--oh-ring);outline-offset:2px}\n.oh-chip:disabled{opacity:.5;cursor:not-allowed}\n\n.oh-recentTool.core{color:var(--oh-warn)}\n.oh-recentKind{font-size:9.5px;line-height:1;padding:2px 4px;border-radius:3px;color:var(--oh-warn);\nbackground:var(--oh-warn-soft);border:1px solid color-mix(in srgb,var(--oh-warn) 25%,transparent);white-space:nowrap;align-self:center}\n\n/* ============================================================\n * v2 布局层：宿主主题绑定 + 导航壳 + 视图卡片\n * 依据：DSH《Harness plugin practices》§UI —— 面板必须用 --dsw-alias-* token，\n * 不写死颜色；字面色只留给 artwork。以下 --oh-* 全部退化为宿主 token 的别名，\n * 宿主切深浅色时面板一起变，不再依赖自己的 .oh-dark。\n * ============================================================ */\n.oh-root,.oh-root.oh-dark,.oh-root.oh-light,.oh-root.oh-auto{\n--oh-bg:var(--dsw-alias-bg-base,hsl(0 0% 100%));\n--oh-card:var(--dsw-alias-bg-layer-1,hsl(0 0% 100%));\n--oh-card2:var(--dsw-alias-bg-layer-2,hsl(240 4.8% 95.9%));\n--oh-muted:var(--dsw-alias-bg-layer-2,hsl(240 4.8% 95.9%));\n--oh-accent:var(--dsw-alias-bg-layer-2,hsl(240 4.8% 95.9%));\n--oh-border:var(--dsw-alias-border-l1,hsl(240 5.9% 90%));\n--oh-border2:var(--dsw-alias-border-l2,hsl(240 5.9% 84%));\n--oh-input:var(--dsw-alias-border-l1,hsl(240 5.9% 90%));\n--oh-fg:var(--dsw-alias-label-primary,hsl(240 10% 3.9%));\n--oh-card-fg:var(--dsw-alias-label-primary,hsl(240 10% 3.9%));\n--oh-muted-fg:var(--dsw-alias-label-secondary,hsl(240 3.8% 46.1%));\n--oh-primary:var(--dsw-alias-brand-primary,hsl(240 5.9% 10%));\n--oh-primary-fg:var(--dsw-alias-bg-base,hsl(0 0% 98%));\n--oh-ring:var(--dsw-alias-brand-primary,hsl(240 5% 64.9%));\n--oh-danger:var(--dsw-alias-state-error-primary,hsl(0 72% 51%));\n--oh-success:var(--dsw-alias-state-success-primary,hsl(142 71% 45%));\n--oh-warn:var(--dsw-alias-state-warn-primary,hsl(32 95% 44%));\n--oh-idle:var(--dsw-alias-state-idle-primary,hsl(240 5% 64.9%));\n--oh-danger-soft:color-mix(in srgb,var(--oh-danger) 12%,transparent);\n--oh-success-soft:color-mix(in srgb,var(--oh-success) 12%,transparent);\n--oh-warn-soft:color-mix(in srgb,var(--oh-warn) 12%,transparent);\n}\n/* 手动主题：只有用户在设置里显式选了浅/深才生效（特异性 0-3-0，压过上面的绑定） */\n.oh-root.oh-manual.oh-light{--oh-bg:hsl(0 0% 100%);--oh-fg:hsl(240 10% 3.9%);--oh-card:hsl(0 0% 100%);\n--oh-card2:hsl(240 4.8% 97%);--oh-muted:hsl(240 4.8% 95.9%);--oh-muted-fg:hsl(240 3.8% 46.1%);\n--oh-border:hsl(240 5.9% 90%);--oh-border2:hsl(240 5.9% 84%);--oh-primary:hsl(240 5.9% 10%);--oh-primary-fg:hsl(0 0% 98%);\n--oh-accent:hsl(240 4.8% 95.9%);color-scheme:light}\n.oh-root.oh-manual.oh-dark{--oh-bg:hsl(240 10% 3.9%);--oh-fg:hsl(0 0% 98%);--oh-card:hsl(240 10% 5.9%);\n--oh-card2:hsl(240 4% 9%);--oh-muted:hsl(240 3.7% 15.9%);--oh-muted-fg:hsl(240 5% 64.9%);--oh-border:hsl(240 3.7% 15.9%);\n--oh-border2:hsl(240 3.7% 22%);--oh-primary:hsl(0 0% 98%);--oh-primary-fg:hsl(240 5.9% 10%);--oh-accent:hsl(240 3.7% 15.9%);\ncolor-scheme:dark}\n\n/* ---- 导航壳 ---- */\n.oh2-app{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;background:var(--oh-bg);color:var(--oh-fg)}\n.oh2-bar{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:12px 16px 10px;border-bottom:1px solid var(--oh-border);background:var(--oh-bg);position:relative;z-index:2;flex-wrap:wrap;row-gap:6px}\n.oh2-mark{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;flex:0 0 auto;background:var(--oh-primary);color:var(--oh-primary-fg)}\n/* 品牌不收缩：它是面板的身份，挤成 O… 比省一点宽度更糟。空间不够时让药丸换行。 */\n.oh2-brand{min-width:0;flex:0 0 auto;display:flex;flex-direction:column;gap:2px}\n.oh2-name{font-size:14.5px;font-weight:650;letter-spacing:-.01em;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.oh2-sum{font-size:11px;color:var(--oh-muted-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.oh2-barActions{margin-left:auto;display:flex;align-items:center;gap:6px;flex:0 1 auto;flex-wrap:wrap;justify-content:flex-end}\n.oh2-pill{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;border:1px solid var(--oh-border);\nfont-size:10.5px;font-weight:600;color:var(--oh-muted-fg);background:var(--oh-card);white-space:nowrap}\n.oh2-pill .oh-dot{width:6px;height:6px;border-radius:50%;background:var(--oh-idle)}\n.oh2-pill.ok{color:var(--oh-success);border-color:color-mix(in srgb,var(--oh-success) 40%,var(--oh-border))}\n.oh2-pill.ok .oh-dot{background:var(--oh-success)}\n.oh2-pill.warn{color:var(--oh-warn);border-color:color-mix(in srgb,var(--oh-warn) 40%,var(--oh-border))}\n.oh2-pill.warn .oh-dot{background:var(--oh-warn)}\n.oh2-pill.danger{color:var(--oh-danger);border-color:color-mix(in srgb,var(--oh-danger) 45%,var(--oh-border))}\n.oh2-pill.danger .oh-dot{background:var(--oh-danger)}\n.oh2-pill.busy .oh-dot{background:var(--oh-warn);animation:oh2pulse 1s ease-in-out infinite}\n@keyframes oh2pulse{0%,100%{opacity:.35}50%{opacity:1}}\n.oh2-progress{flex:0 0 auto;height:2px;background:transparent;overflow:hidden;position:relative}\n.oh2-progress.on{background:color-mix(in srgb,var(--oh-primary) 18%,transparent)}\n.oh2-progress.on::after{content:\"\";position:absolute;inset:0;width:40%;background:var(--oh-primary);animation:oh2slide 1.1s ease-in-out infinite}\n@keyframes oh2slide{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}\n\n/* ---- 导航 tab ---- */\n.oh2-tabs{flex:0 0 auto;display:flex;gap:2px;padding:0 12px;border-bottom:1px solid var(--oh-border);background:var(--oh-bg);overflow-x:auto}\n.oh2-tab{appearance:none;border:0;background:transparent;color:var(--oh-muted-fg);font:inherit;font-size:12.5px;font-weight:550;\npadding:10px 10px 9px;border-bottom:2px solid transparent;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}\n.oh2-tab:hover{color:var(--oh-fg)}\n.oh2-tab[aria-selected=true]{color:var(--oh-fg);border-bottom-color:var(--oh-primary);font-weight:650}\n.oh2-tab:focus-visible{outline:2px solid var(--oh-ring);outline-offset:-2px;border-radius:4px}\n.oh2-tab .oh2-count{font-size:10px;color:var(--oh-muted-fg);font-variant-numeric:tabular-nums}\n\n/* ---- 视图容器 ---- */\n.oh2-view{flex:1 1 auto;min-height:0;overflow:auto;padding:14px 16px 20px;display:flex;flex-direction:column;gap:12px}\n.oh2-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}\n.oh2-card{border:1px solid var(--oh-border);border-radius:var(--oh-radius-lg);background:var(--oh-card);padding:12px 14px;min-width:0}\n.oh2-cardHead{display:flex;align-items:center;gap:8px;margin-bottom:8px}\n.oh2-cardTitle{font-size:12.5px;font-weight:650;letter-spacing:-.005em}\n.oh2-cardSub{font-size:10.5px;color:var(--oh-muted-fg);margin-left:auto;white-space:nowrap}\n.oh2-kpi{font-size:24px;font-weight:680;letter-spacing:-.02em;line-height:1.1;font-variant-numeric:tabular-nums}\n.oh2-kpi small{font-size:11.5px;font-weight:500;color:var(--oh-muted-fg);margin-left:3px}\n.oh2-meter{height:6px;border-radius:999px;background:var(--oh-muted);overflow:hidden;margin-top:8px}\n.oh2-meterFill{height:100%;border-radius:999px;background:var(--oh-primary);transition:width .25s ease}\n.oh2-meterFill.warn{background:var(--oh-warn)}\n.oh2-meterFill.danger{background:var(--oh-danger)}\n.oh2-list{display:flex;flex-direction:column}\n.oh2-row{display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px dashed var(--oh-border);min-width:0}\n.oh2-row:last-child{border-bottom:0}\n.oh2-rowMain{min-width:0;flex:1 1 auto;display:flex;flex-direction:column;gap:2px}\n.oh2-rowName{font-size:12px;font-weight:600;display:flex;align-items:center;gap:6px;min-width:0}\n.oh2-rowSub{font-size:10.5px;color:var(--oh-muted-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.oh2-code{font-family:var(--oh-mono);font-size:10.5px;color:var(--oh-muted-fg);background:var(--oh-muted);\npadding:1px 5px;border-radius:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}\n.oh2-tag{display:inline-flex;align-items:center;height:17px;padding:0 6px;border-radius:4px;font-size:9.5px;font-weight:650;\nborder:1px solid var(--oh-border);color:var(--oh-muted-fg);background:var(--oh-card2);white-space:nowrap}\n.oh2-tag.danger{color:var(--oh-danger);border-color:color-mix(in srgb,var(--oh-danger) 40%,var(--oh-border))}\n.oh2-tag.warn{color:var(--oh-warn);border-color:color-mix(in srgb,var(--oh-warn) 40%,var(--oh-border))}\n.oh2-tag.ok{color:var(--oh-success);border-color:color-mix(in srgb,var(--oh-success) 40%,var(--oh-border))}\n\n/* ---- 控件 ---- */\n.oh2-seg{display:inline-flex;padding:2px;gap:2px;border-radius:999px;background:var(--oh-muted);border:1px solid var(--oh-border)}\n.oh2-segBtn{appearance:none;border:0;background:transparent;color:var(--oh-muted-fg);font:inherit;font-size:11.5px;font-weight:550;\npadding:4px 10px;border-radius:999px;cursor:pointer;white-space:nowrap}\n.oh2-segBtn[aria-pressed=true]{background:var(--oh-card);color:var(--oh-fg);box-shadow:var(--oh-shadow)}\n.oh2-searchRow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}\n.oh2-input{flex:1 1 180px;min-width:120px;height:30px;padding:0 10px;border-radius:var(--oh-radius-sm);border:1px solid var(--oh-border);\nbackground:var(--oh-card);color:var(--oh-fg);font:inherit;font-size:12px}\n.oh2-input:focus-visible{outline:2px solid var(--oh-ring);outline-offset:1px}\n.oh2-field{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px dashed var(--oh-border);min-width:0}\n.oh2-field:last-child{border-bottom:0}\n.oh2-fieldLabel{flex:0 0 auto;font-size:11.5px;color:var(--oh-muted-fg);min-width:88px}\n.oh2-fieldValue{flex:1 1 auto;min-width:0;font-size:11.5px;display:flex;align-items:center;gap:6px;justify-content:flex-end;text-align:right}\n.oh2-confirm{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:var(--oh-radius);border:1px solid color-mix(in srgb,var(--oh-warn) 45%,var(--oh-border));\nbackground:var(--oh-warn-soft);font-size:11.5px;color:var(--oh-fg);flex-wrap:wrap}\n.oh2-confirm .oh2-confirmText{flex:1 1 auto;min-width:140px}\n.oh2-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:32px 16px;color:var(--oh-muted-fg);\nfont-size:12px;text-align:center;border:1px dashed var(--oh-border);border-radius:var(--oh-radius-lg);background:var(--oh-card)}\n.oh2-empty strong{color:var(--oh-fg);font-size:12.5px}\n.oh2-foot{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:8px 16px;border-top:1px solid var(--oh-border);\nfont-size:10.5px;color:var(--oh-muted-fg);background:var(--oh-bg)}\n";

    const TAG_ID = "dsh-omnihands/panel.css";
    if (typeof document !== "undefined" && document.querySelector('style[data-plugin-css="' + TAG_ID + '"]') === null) {
      const tag = document.createElement("style");
      tag.dataset.plugin = "dsh-omnihands";
      tag.dataset.pluginCss = TAG_ID;
      tag.textContent = CSS;
      document.head.appendChild(tag);
    }

    // ---------------- 宿主通道 ----------------

    // ── i18n：跟随宿主语言（1.14.0） ─────────────────────────────────
    // DSH 0.2+ 的客户端提供 locale 服务（ctx.get("locale")）：getLocale() 返回当前语言，
    // ctx.on("locale/change") 在设置里切换语言时通知。拿不到（旧宿主 / 测试 mock）时退回
    // navigator.language，再退回中文（插件原有行为）。
    // 中文原文就是 key：zh 下 T(s) 原样返回；en 查 EN 表，缺项回退中文（不丢文案）。
    const EN = {
  "响应不是 JSON": "Response is not JSON",
  "请求失败": "Request failed",
  "破坏性": "Destructive",
  "只读": "Read-only",
  "接触外部": "Reaches outside",
  "编辑器": "Editor",
  "未注册": "Not registered",
  "（无描述）": "(no description)",
  "调用 ": "Calls ",
  "失败 ": "Errors ",
  "最近 ": "Last ",
  "关闭 ": "Disable ",
  "打开 ": "Enable ",
  "关闭": "Disable",
  "打开": "Enable",
  "分组 ": "Group ",
  "最近调用": "Recent calls",
  " 条": " items",
  "清空": "Clear",
  "宿主自带工具（不属本插件，但本插件仍观测到它）": "Host tool (not from this plugin, but observed here)",
  "宿主": "Host",
  "已保存": "Saved",
  "保存失败：": "Save failed: ",
  "成功": "Succeeded",
  "失败：": "Failed: ",
  "已连接 · ": "Connected · ",
  " 个工具": " tools",
  "连接中…": "Connecting…",
  "未连接 · ": "Disconnected · ",
  "未知原因": "Unknown reason",
  "未启动": "Not started",
  "最小": "Minimal",
  "这条腿已经断开了": "This leg is already cut",
  "清空记录": "Clear history",
  "读不到插件状态": "Cannot read plugin state",
  "重试": "Retry",
  "处理中": "Processing",
  "总览": "Overview",
  "能力": "Capabilities",
  "安全": "Security",
  "调用": "Calls",
  "设置": "Settings",
  "取消": "Cancel",
  "VS Code 已连接": "VS Code connected",
  "VS Code 连接中": "VS Code connecting",
  "VS Code 异常": "VS Code error",
  "VS Code 未启动": "VS Code not running",
  " 启用 · 本地 ": " enabled · local ",
  " + 编辑器 ": " + editor ",
  "已启用工具数": "Enabled tools",
  "VS Code 桥状态": "VS Code bridge",
  "外泄通道（能力面）": "Exfil channel (capability)",
  "风险 ": "Risk ",
  " 已点亮": " lit",
  " 未点亮": " unlit",
  "主题：": "Theme: ",
  "跟随宿主": "Follow host",
  "浅色": "Light",
  "深色": "Dark",
  "刷新状态": "Refresh",
  "OmniHands 视图": "OmniHands views",
  "VS Code 未连接：编辑器语义层的工具现在不可用。": "VS Code not connected: editor-semantic tools are unavailable.",
  "重连": "Reconnect",
  "宿主内已观测到外部内容摄入；确认处理完可以清除标记。": "External content ingested in this host; clear the mark once handled.",
  "清除外泄标记": "Clear exfil mark",
  "清除标记": "Clear mark",
  "有 ": " ",
  " 个工具被关掉，模型看不到它们。": " tools are disabled — the model cannot see them.",
  "全部打开": "Enable all",
  "本地手脚": "Local hands",
  " 启用": " enabled",
  "编辑器语义层": "Editor semantics",
  "未连接，工具清单为空": "Not connected — the tool list is empty",
  "外泄通道": "Exfil channel",
  "会话级判定": "Per-session verdict",
  " · 已点亮": " · lit",
  " · 未点亮": " · unlit",
  "详情": "Details",
  "下一步": "Next",
  "预设": "Presets",
  "影响数在安全页确认": "Impact counts are on the Security page",
  "全开": "All on",
  "会关闭 ": "Will disable ",
  " 个工具（需确认）": " tools (needs confirmation)",
  "需确认": "Needs confirmation",
  " · 关 ": " · off ",
  "调用统计": "Call stats",
  "含宿主自带工具": "Includes host tools",
  "共 ": "Total ",
  " 次 · 失败 ": " calls · failed ",
  " 次": " calls",
  "全部": "All",
  "已关闭": "Disabled",
  "高风险": "High risk",
  "搜索工具名、标题或描述（按 / 聚焦）": "Search tool name, title or description (press / to focus)",
  "搜索工具": "Search tools",
  "筛选": "Filter",
  "没有匹配的工具": "No matching tools",
  "试试更短的关键词，或把筛选切回「全部」。": "Try a shorter keyword, or switch the filter back to All.",
  "当前筛选下没有工具。": "No tools under the current filter.",
  "VS Code 未连接，清单为空": "VS Code not connected — list is empty",
  "读私有": "Reads private",
  "能读到本机私有数据": "Can read local private data",
  "看不可信": "Reads untrusted",
  "能把外部内容读进上下文": "Can pull external content into context",
  "可外传": "Can exfiltrate",
  "能把数据送出去": "Can send data out",
  "三件套": "Trifecta",
  " 个工具在开": " tools active",
  "（已断开）": " (cut)",
  "一次关掉这条腿上的所有工具（可随时重新打开）": "Disable every tool on this leg (reopen any time)",
  "断开": "Cut",
  "外部内容标记": "External content mark",
  "已点亮": "Lit",
  "未点亮": "Unlit",
  "宿主内已观测到外部内容摄入（": "External content ingested in this host (",
  "）。面板按进程统计，可能来自其他会话；确认处理完可以清除。": "). Counted per process and may come from other sessions; clear once handled.",
  "本宿主进程还没有读过外部内容（网页抓取 / 外部 MCP 资源 / ultra_http）。本地命令不算。": "This host process has not read external content yet (web fetch / external MCP resources / ultra_http). Local commands do not count.",
  "限流": "Rate limits",
  "每工具每分钟": "Per tool, per minute",
  "读类": "Read",
  "写类": "Write",
  "命令类": "Command",
  "按下前先说清影响": "Explain the impact before confirming",
  "切到「": "Switch to \"",
  "」将关闭 ": "\" will disable ",
  " 个工具，之后可随时打开。": " tools; you can re-enable any time.",
  "确认切换": "Confirm switch",
  "为什么「关一件」不管用": "Why disabling one tool is not enough",
  "机制说明": "How it works",
  "三条腿分别由 5–24 个工具撑着，关一两个工具消不掉。要真的降级，只能按整条腿断（上面的「断开」按钮），或换更小的预设。": "The three legs are each backed by 5–24 tools — turning off one or two does not remove a leg. To really downgrade, cut a whole leg (the Cut button above) or pick a smaller preset.",
  "统计": "Stats",
  "暂无调用": "No calls yet",
  " 次 · 只保留最近 200 条，参数已脱敏": " calls · last 200 kept, args redacted",
  "清空调用记录？只清面板里的流水，不影响任何工具状态。": "Clear call history? Only the panel log is cleared; tool state is untouched.",
  "确认清空": "Confirm clear",
  "还没有调用": "No calls yet",
  "模型调用工具后，这里会出现脱敏摘要。": "Redacted summaries appear here once the model calls a tool.",
  "状态与版本": "State and version",
  "状态文件": "State file",
  "(未知)": "(unknown)",
  "VS Code 工作区": "VS Code workspace",
  "(未解析)": "(unresolved)",
  "主题": "Theme",
  "刷新": "Refresh",
  "立即刷新": "Refresh now",
  "维护": "Maintenance",
  "连接与导出": "Connect and export",
  "重连 VS Code": "Reconnect VS Code",
  "刷新清单": "Refresh list",
  "刷新工具清单": "Refresh tool list",
  "导出能力快照": "Export capability snapshot",
  "打开状态目录": "Open state dir",
  "启动 VS Code": "Launch VS Code",
  "开关语义": "Toggle semantics",
  "为什么立刻生效": "Why it applies immediately",
  "开关不是改配置：关掉的工具会从工具表里摘掉（模型看不到也调不到），打开即刻挂回，不需要重载插件。事实存在 state.json，面板只读它。": "Toggling is not a config change: a disabled tool is removed from the tool table (the model cannot see or call it) and re-attached immediately on enable — no plugin reload needed. State lives in state.json; the panel only reads it."
};
    const I18N = { lang: "zh", listeners: new Set(), svc: null };
    // BUGFIX 1.17.46：面板挂载时主动再读一次宿主 locale。
    // 旧实现只在插件 apply(ctx) 时读一次；DSH 重启 / HMR 后面板重建，若当时 locale 服务尚未就绪
    // 或 locale/change 事件早于监听注册，就永久退回 navigator.language（英文系统 → 全英文界面）。
    // 这里把服务存模块级，供 Panel 挂载时同步；拿不到服务则不动（保持现有语言，不误切）。
    function syncLocaleFromHost() {
      try {
        const svc = I18N.svc;
        if (svc && typeof svc.getLocale === "function") setLang(hostLocaleToZh(svc.getLocale()));
      } catch { /* 宿主语言服务异常不影响面板 */ }
    }
    // 中文插件：宿主给什么语言都锁中文。setLang 保留 en 仅供测试显式切。
    const hostLocaleToZh = () => "zh"; // 中文插件：宿主/navigator 给什么语言都锁中文

    // 中文插件：宿主 locale 同步只认 zh*，非中文保持界面中文；
    // setLang 本身仍支持显式切 en（仅测试验证 I18N 表完整用）。
    function setLang(next) {
      const v = String(next || "").toLowerCase();
      if (!v || v === I18N.lang) return;
      I18N.lang = v;
      for (const fn of I18N.listeners) { try { fn(); } catch { /* 监听器失败不该影响切换 */ } }
    }
    function T(text) {
      if (!I18N.lang || I18N.lang.indexOf("zh") === 0) return text;
      const en = EN[text];
      return en === undefined ? text : en;
    }

    const PREFIX = "api/omnihands";
    const apiUrl = (endpoint) => {
      try { return new URL(PREFIX + "/" + endpoint, document.baseURI).toString(); }
      catch { return "/" + PREFIX + "/" + endpoint; }
    };
    async function apiGet(endpoint) {
      const response = await fetch(apiUrl(endpoint), { headers: { accept: "application/json" } });
      const body = await response.json().catch(() => ({ ok: false, message: T("响应不是 JSON") }));
      if (!body || body.ok !== true) throw new Error((body && body.message) || T("请求失败"));
      return body.value;
    }
    async function apiPost(endpoint, payload) {
      const response = await fetch(apiUrl(endpoint), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload || {}),
      });
      const body = await response.json().catch(() => ({ ok: false, message: T("响应不是 JSON") }));
      if (!body || body.ok !== true) throw new Error((body && body.message) || T("请求失败"));
      return body.value;
    }

    // ---------------- 图标（1.7px 描边，24 网格） ----------------
    const PATHS = {
      hand: [["path", { d: "M8 13V5.5a1.5 1.5 0 0 1 3 0V12" }], ["path", { d: "M11 11.5V4.5a1.5 1.5 0 0 1 3 0V12" }], ["path", { d: "M14 11.5v-2a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.2a5 5 0 0 1-3.9-1.9l-2.3-2.9a1.6 1.6 0 0 1 2.4-2.1L8 15" }]],
      search: [["circle", { cx: "11", cy: "11", r: "7" }], ["path", { d: "m16.5 16.5 4 4" }]],
      chevron: [["path", { d: "m9 6 6 6-6 6" }]],
      files: [["path", { d: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" }], ["path", { d: "M14 3v5h5" }]],
      terminal: [["path", { d: "m5 8 4 4-4 4" }], ["path", { d: "M12 16h7" }], ["rect", { x: "3", y: "4", width: "18", height: "16", rx: "2" }]],
      braces: [["path", { d: "M8 4c-2 0-2 3-2 4s0 4-2 4c2 0 2 3 2 4s0 4 2 4" }], ["path", { d: "M16 4c2 0 2 3 2 4s0 4 2 4c-2 0-2 3-2 4s0 4-2 4" }]],
      database: [["ellipse", { cx: "12", cy: "6", rx: "8", ry: "3" }], ["path", { d: "M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6" }], ["path", { d: "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" }]],
      globe: [["circle", { cx: "12", cy: "12", r: "9" }], ["path", { d: "M3 12h18" }], ["path", { d: "M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18" }]],
      bell: [["path", { d: "M18 8a6 6 0 1 0-12 0c0 6-2 7-2 7h16s-2-1-2-7" }], ["path", { d: "M10.3 20a2 2 0 0 0 3.4 0" }]],
      shield: [["path", { d: "M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" }], ["path", { d: "m9 12 2 2 4-4" }]],
      eye: [["path", { d: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7" }], ["circle", { cx: "12", cy: "12", r: "3" }]],
      pencil: [["path", { d: "M4 20h4l10-10-4-4L4 16z" }], ["path", { d: "m14 6 4 4" }]],
      play: [["path", { d: "M8 5v14l11-7z" }]],
      bug: [["rect", { x: "8", y: "6", width: "8", height: "12", rx: "4" }], ["path", { d: "M8 11H4M20 11h-4M8 16H5M19 16h-3M9 6 7 4M15 6l2-2" }]],
      refresh: [["path", { d: "M21 12a9 9 0 1 1-3-6.7" }], ["path", { d: "M21 4v5h-5" }]],
      power: [["path", { d: "M12 3v9" }], ["path", { d: "M6.5 6.5a8 8 0 1 0 11 0" }]],
      external: [["path", { d: "M14 4h6v6" }], ["path", { d: "M20 4 10 14" }], ["path", { d: "M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" }]],
      sun: [["circle", { cx: "12", cy: "12", r: "4" }], ["path", { d: "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" }]],
      moon: [["path", { d: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8" }]],
      auto: [["circle", { cx: "12", cy: "12", r: "9" }], ["path", { d: "M12 3v18" }], ["path", { d: "M12 8h6a4 4 0 0 1 0 8h-6" }]],
      wrench: [["path", { d: "M15 4a5 5 0 0 0-6.6 6.6L4 15l5 5 4.4-4.4A5 5 0 0 0 20 9l-3 3-3-3 1-5z" }]],
      plug: [["path", { d: "M9 3v6M15 3v6" }], ["path", { d: "M6 9h12v2a6 6 0 0 1-12 0z" }], ["path", { d: "M12 17v4" }]],
      pulse: [["path", { d: "M3 12h4l2-6 4 12 2-6h6" }]],
      settings: [["circle", { cx: "12", cy: "12", r: "3" }], ["path", { d: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" }]],
      x: [["path", { d: "M6 6l12 12M18 6 6 18" }]],
      folder: [["path", { d: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" }]],
      check: [["path", { d: "m5 13 4 4L19 7" }]],
      alert: [["path", { d: "M12 3 2 20h20z" }], ["path", { d: "M12 9v5M12 17.5v.5" }]],
    };
    function Glyph({ name, size = 16, stroke = 1.7, className, style }) {
      const paths = PATHS[name] || PATHS.wrench;
      return h(
        "svg",
        { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: stroke, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", className, style, focusable: "false" },
        paths.map((entry, index) => h(entry[0], Object.assign({ key: index }, entry[1]))),
      );
    }

    // ---------------- 基础控件 ----------------
    function Switch({ checked, mixed = false, disabled = false, onChange, label }) {
      return h("button", {
        type: "button",
        className: "oh-switch",
        role: "switch",
        "aria-checked": mixed ? "mixed" : checked ? "true" : "false",
        "aria-label": label,
        "data-mixed": mixed ? "true" : undefined,
        disabled,
        onClick: (event) => {
          event.stopPropagation();
          if (!disabled && typeof onChange === "function") onChange(!checked);
        },
      }, h("span", { className: "oh-thumb" }));
    }

    function Badge({ tone = "muted", children }) {
      return h("span", { className: "oh-badge " + tone }, children);
    }

    // ---------------- 工具行 ----------------
    function ToolRow({ tool, disabled, onToggle }) {
      const [expanded, setExpanded] = useState(false);
      const calls = (tool.stats && tool.stats.calls) || 0;
      const errors = (tool.stats && tool.stats.errors) || 0;
      return h(
        "div",
        { className: "oh-tool" + (expanded ? " expanded" : "") },
        h(
          "div",
          { className: "oh-toolMain", onClick: () => setExpanded((value) => !value), style: { cursor: "pointer" } },
          h(
            "div",
            { className: "oh-toolTop" },
            h("span", { className: "oh-toolName" }, tool.title || tool.name),
            h("code", { className: "oh-toolId" }, tool.name),
            tool.hints && tool.hints.destructiveHint ? h(Badge, { tone: "danger" }, T("破坏性")) : null,
            tool.hints && !tool.hints.destructiveHint && tool.hints.readOnlyHint ? h(Badge, { tone: "ok" }, T("只读")) : null,
            tool.hints && tool.hints.openWorldHint ? h(Badge, { tone: "warn" }, T("接触外部")) : null,
            tool.kind === "vscode" ? h(Badge, { tone: "muted" }, T("编辑器")) : null,
            !tool.registered && tool.enabled ? h(Badge, { tone: "warn" }, T("未注册")) : null,
          ),
          h("div", { className: "oh-toolDesc" }, tool.description || T("（无描述）")),
          calls > 0
            ? h(
                "div",
                { className: "oh-toolMeta" },
                h("span", null, T("调用 "), h("b", null, calls)),
                errors > 0 ? h("span", null, T("失败 "), h("b", null, errors)) : null,
                tool.stats && tool.stats.lastAt ? h("span", null, T("最近 "), new Date(tool.stats.lastAt).toLocaleString("zh-CN", { hour12: false })) : null,
              )
            : null,
        ),
        h(Switch, {
          checked: tool.enabled,
          disabled: disabled || !tool.enabled && false,
          onChange: (next) => onToggle(tool, next),
          label: (tool.enabled ? T("关闭 ") : T("打开 ")) + tool.name,
        }),
      );
    }

    // ---------------- 分组卡片 ----------------
    function GroupCard({ group, query, busy, onToggleGroup, onToggleTool, defaultOpen, expandAll = false }) {
      const [open, setOpen] = useState(defaultOpen);
      const tools = group.tools || [];
      const filtered = useMemo(() => {
        const q = String(query || "").trim().toLowerCase();
        if (!q) return tools;
        return tools.filter((tool) =>
          (tool.name + " " + (tool.title || "") + " " + (tool.description || "")).toLowerCase().includes(q),
        );
      }, [tools, query]);

      const enabledCount = tools.filter((tool) => tool.enabled).length;
      const mixed = enabledCount > 0 && enabledCount < tools.length;
      const allOn = tools.length > 0 && enabledCount === tools.length;
      const searching = String(query || "").trim() !== "";

      if (searching && filtered.length === 0) return null;

      return h(
        "section",
        { className: "oh-group" },
        h(
          "button",
          {
            type: "button",
            className: "oh-groupHead",
            onClick: () => setOpen((value) => !value),
            "aria-expanded": open,
          },
          h(Glyph, { name: "chevron", size: 14, className: "oh-chev" + (open || searching ? " open" : "") }),
          h(Glyph, { name: group.icon || "wrench", size: 15, style: { color: "hsl(var(--oh-muted-fg))", flex: "0 0 auto" } }),
          h("span", { className: "oh-groupName" }, group.label),
          h("span", { className: "oh-groupCount" }, enabledCount + "/" + tools.length),
          h("span", { className: "oh-groupBlurb" }, group.blurb || ""),
        ),
        h("div", { style: { padding: "0 12px 0", display: "flex", justifyContent: "flex-end", marginTop: "-4px" } },
          h(Switch, {
            checked: allOn,
            mixed,
            disabled: busy || tools.length === 0,
            onChange: (next) => onToggleGroup(group, next),
            label: (allOn ? T("关闭") : T("打开")) + T("分组 ") + group.label,
          }),
        ),
        open || searching || expandAll
          ? h(
              "div",
              { className: "oh-groupTools" },
              filtered.map((tool) =>
                h(ToolRow, {
                  key: tool.name,
                  tool,
                  disabled: busy || !group.enabled,
                  onToggle: (target, next) => onToggleTool(target, next),
                }),
              ),
            )
          : null,
      );
    }

    // ---------------- 最近调用 ----------------
    // MCP 客户端安全建议里有一条 SHOULD：把工具输入展示给人看。审批链本机是关的，
    // 所以退一步做"调用后可查"：谁、什么参数（已脱敏）、多久、成没成。
    function RecentCalls({ items, onClear, busy }) {
      const [open, setOpen] = useState(false);
      if (!items || items.length === 0) return null;
      const shown = open ? items.slice(0, 40) : items.slice(0, 5);
      return h(
        "section",
        { className: "oh-recent" },
        h(
          "button",
          { type: "button", className: "oh-recentHead", onClick: () => setOpen((v) => !v), "aria-expanded": open },
          h(Glyph, { name: "chevron", size: 13, className: "oh-chev" + (open ? " open" : "") }),
          h(Glyph, { name: "terminal", size: 13, style: { color: "hsl(var(--oh-muted-fg))" } }),
          h("span", { className: "oh-recentTitle" }, T("最近调用")),
          h("span", { className: "oh-recentCount" }, items.length + T(" 条")),
          h("span", { className: "oh-spacer" }),
          h(
            "span",
            {
              className: "oh-recentClear",
              role: "button",
              tabIndex: 0,
              onClick: (event) => { event.stopPropagation(); onClear(); },
              onKeyDown: (event) => { if (event.key === "Enter") { event.stopPropagation(); onClear(); } },
            },
            T("清空"),
          ),
        ),
        h(
          "div",
          { className: "oh-recentList" },
          shown.map((item) =>
            h(
              "div",
              { key: item.seq, className: "oh-recentRow" + (item.ok ? "" : " bad") },
              h("span", { className: "oh-recentTime" }, new Date(item.at).toLocaleTimeString("zh-CN", { hour12: false })),
              h("code", { className: "oh-recentTool" + (item.kind === "core" ? " core" : "") }, item.tool),
              item.kind === "core" ? h("span", { className: "oh-recentKind", title: T("宿主自带工具（不属本插件，但本插件仍观测到它）") }, T("宿主")) : null,
              h("span", { className: "oh-recentArgs", title: item.args || "" }, item.args || "—"),
              h("span", { className: "oh-recentMs" }, item.ms >= 1000 ? (item.ms / 1000).toFixed(1) + "s" : item.ms + "ms"),
            ),
          ),
        ),
      );
    }

    // ---------------- 主面板 ----------------
    function Panel({ page = false, expandAll = false }) {
      // 高度兜底：宿主 .mainPanel 在绝大多数入口页是确定高度，height:100% 够用；
// 但极少数页面模式下父容器高度不确定，百分比会失效 —— 那就量一次写进 --oh-avail。
// 这属于布局行为（官方《客户端组件规则》允许留在组件内），不是状态订阅。
const availRef = useRef(null);
  useEffect(() => {
    const el = availRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const parent = el.parentElement;
    if (!parent) return undefined;
    const apply = () => {
      const h = parent.getBoundingClientRect().height;
      if (h > 8) el.style.setProperty("--oh-avail", Math.floor(h) + "px");
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);
  // 语言变化 → 重渲染（I18N.listeners 由 apply 里的 locale 事件驱动）
  const [, setLangTick] = useState(0);
  useEffect(() => {
    const fn = () => setLangTick((n) => (n + 1) % 1000000);
    I18N.listeners.add(fn);
    return () => { I18N.listeners.delete(fn); };
  }, []);
  const [snapshot, setSnapshot] = useState(null);
      const [error, setError] = useState("");
      const [query, setQuery] = useState("");
      const [tab, setTab] = useState("all");
      const [busy, setBusy] = useState(false);
      const [toast, setToast] = useState(null);
      const [theme, setTheme] = useState("auto");
      // v2 导航状态：view 持久化（下次打开停在同一页），filter/confirm 只在内存。
      const [view, setViewState] = useState(() => {
        try { return localStorage.getItem("oh:view") || "overview"; } catch { return "overview"; }
      });
      const setView = useCallback((next) => {
        setViewState(next);
        try { localStorage.setItem("oh:view", next); } catch { /* 隐私模式下写不了，忽略 */ }
      }, []);
      const [filter, setFilter] = useState("all");
      const [confirm, setConfirm] = useState(null);
      const toastTimer = useRef(null);

      const showToast = useCallback((message) => {
        setToast(message);
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(null), 1800);
      }, []);

      const reload = useCallback(async () => {
        try {
          const value = await apiGet("state");
          setSnapshot(value);
          setError("");
          if (value && value.ui && value.ui.theme) setTheme(value.ui.theme);
        } catch (err) {
          setError(String((err && err.message) || err));
        }
      }, []);

      // 自适应轮询（1.17.48 修复自激回归）：
      // 旧实现依赖 [reload, snapshot]，而 reload 内 setSnapshot 每次都换对象引用 →
      // 每次请求返回都重跑 effect 并立刻再 reload，实测 33~66 次/秒（期望 1 次/秒），
      // 1s/15s 定时器被 cleanup 清掉、节流完全失效。
      // 修法：effect 只挂载一次（依赖 [reload]，reload 自身 useCallback([]) 稳定）；
      // 用 ref 读最新 snapshot 决定间隔，用 alive 标志阻止卸载后孤儿定时器递归。
      const snapshotRef = useRef(null);
      useEffect(() => { snapshotRef.current = snapshot; }, [snapshot]);
      useEffect(() => {
        syncLocaleFromHost(); // 中文插件：宿主语言不影响界面
        let alive = true;
        let timer = null;
        const schedule = () => {
          if (!alive) return;
          const cur = snapshotRef.current;
          const done = !!(cur && cur.counts && cur.counts.total >= 96);
          const delay = done ? 15000 : 1000;
          timer = setTimeout(async () => {
            if (!alive) return;
            try { await reload(); } catch { /* reload 内部已兜底，这里再防一层 */ }
            if (alive) schedule();
          }, delay);
        };
        void reload().then(schedule, schedule); // 首屏拉一次，之后按自适应间隔
        return () => { alive = false; if (timer) clearTimeout(timer); };
      }, [reload]);

      // 乐观更新：先改本地再发请求，失败则整份重拉。开关的手感比一致性更重要，
      // 但代价必须可回收 —— 所以失败路径一定是 reload() 而不是「猜一个状态」。
      const applyOps = useCallback(
        async (ops, optimistic) => {
          setBusy(true);
          if (optimistic) setSnapshot((current) => (current ? optimistic(current) : current));
          try {
            const value = await apiPost("mutate", { ops });
            if (value && value.snapshot) setSnapshot(value.snapshot);
            showToast(T("已保存"));
          } catch (err) {
            showToast(T("保存失败：") + String((err && err.message) || err));
            await reload();
          } finally {
            setBusy(false);
          }
        },
        [reload, showToast],
      );

      const toggleTool = useCallback(
        (tool, next) => {
          const ops = [];
          // BUGFIX 1.17.46：在关闭的组里启用单个工具时，服务端 snapshot 仍按
          // `state.vscode.groups[group] !== false` 判 disabled —— 只翻 disabledTools 会被组级开关
          // 覆盖，乐观更新亮一下后 reload 又弹回（用户看到的"点了启动开关不亮"）。
          // 修法：启用工具时若其所在组当前关闭，先追加一条启用该组的操作。
          if (next && tool.enabled === false) {
            const parent = (snapshotRef.current?.surfaces || [])
              .flatMap((s) => s.groups || [])
              .find((g) => (g.tools || []).some((t) => t.name === tool.name));
            if (parent && parent.enabled === false) {
              ops.push(tool.kind === "vscode"
                ? { op: "setVscodeGroup", group: parent.id, enabled: true }
                : { op: "setGroup", group: parent.id, enabled: true });
            }
          }
          ops.push(tool.kind === "vscode"
            ? { op: "setVscodeTool", name: tool.name, enabled: next }
            : { op: "setTool", name: tool.name, enabled: next });
          void applyOps(ops, (current) => {
            // 1.17.48：只点亮被连带启用的目标父组，不再把「所有组」都设成 true
            // （旧写法 enabled: next ? true : group.enabled 导致无关组闪亮后回落）。
            const parentId = (current.surfaces || [])
              .flatMap((s) => s.groups || [])
              .find((g) => (g.tools || []).some((t) => t.name === tool.name))?.id;
            const surfaces = current.surfaces.map((surface) => ({
              ...surface,
              groups: surface.groups.map((group) => ({
                ...group,
                enabled: (next && group.id === parentId) ? true : group.enabled,
                tools: group.tools.map((entry) => (entry.name === tool.name ? { ...entry, enabled: next } : entry)),
              })),
            }));
            const all = surfaces.flatMap((surface) => surface.groups.flatMap((group) => group.tools));
            return { ...current, surfaces, counts: { ...current.counts, enabled: all.filter((entry) => entry.enabled).length } };
          });
        },
        [applyOps],
      );

      const toggleGroup = useCallback(
        (group, next) => {
          const isVscode = (group.tools || []).some((tool) => tool.kind === "vscode");
          const op = isVscode
            ? { op: "setVscodeGroup", group: group.id, enabled: next }
            : { op: "setGroup", group: group.id, enabled: next };
          void applyOps([op], (current) => {
            const surfaces = current.surfaces.map((surface) => ({
              ...surface,
              groups: surface.groups.map((entry) =>
                entry.id === group.id && entry.label === group.label
                  // 1.17.48：只改组开关；组内单工具可能被显式关闭，交给快照纠正，不在这里全设 next
                  ? { ...entry, enabled: next }
                  : entry,
              ),
            }));
            const all = surfaces.flatMap((surface) => surface.groups.flatMap((entry) => entry.tools));
            return { ...current, surfaces, counts: { ...current.counts, enabled: all.filter((entry) => entry.enabled).length } };
          });
        },
        [applyOps],
      );

      const vscodeAction = useCallback(
        async (endpoint, label) => {
          setBusy(true);
          try {
            await apiPost(endpoint, {});
            showToast(label + T("成功"));
            await reload();
          } catch (err) {
            showToast(label + T("失败：") + String((err && err.message) || err));
          } finally {
            setBusy(false);
          }
        },
        [reload, showToast],
      );

      const cycleTheme = useCallback(() => {
        const order = ["auto", "light", "dark"];
        const next = order[(order.indexOf(theme) + 1) % order.length];
        setTheme(next);
        void applyOps([{ op: "setUi", patch: { theme: next } }]);
      }, [theme, applyOps]);

      // ---------- v2 数据派生与动作 ----------
      const counts = (snapshot && snapshot.counts) || { total: 0, enabled: 0, ops: 0, vscode: 0, registered: 0 };
      const vscode = (snapshot && snapshot.vscode) || { state: "idle", toolCount: 0, workspace: "" };
      const surfaces = (snapshot && snapshot.surfaces) || [];
      const history = (snapshot && snapshot.history) || null;
      const presets = (snapshot && snapshot.presets) || null;
      const risk = (snapshot && snapshot.risk) || null;
      const pluginVersion = (snapshot && snapshot.pluginVersion) || "";
      const allTools = surfaces.flatMap((surface) => surface.groups.flatMap((group) => group.tools));
      const opsEnabled = allTools.filter((tool) => tool.kind !== "vscode" && tool.enabled).length;
      const vscodeEnabled = allTools.filter((tool) => tool.kind === "vscode" && tool.enabled).length;
      const countsWithCalls = { ...counts, calls: (history && history.total) || 0 };
      // 宿主 token 接管颜色；只有用户手动选浅/深时才加 oh-manual（特异性更高，压过绑定）。
      const themeClass = theme === "auto" ? " oh-auto" : theme === "light" ? " oh-light oh-manual" : " oh-dark oh-manual";
      const vscodeLabel = vscode.state === "connected" ? T("已连接 · ") + vscode.toolCount + T(" 个工具")
        : vscode.state === "connecting" ? T("连接中…")
        : vscode.state === "error" ? T("未连接 · ") + (vscode.lastError || T("未知原因"))
        : T("未启动");

      // 预设：影响大的先确认。总览页不直接执行「只读/最小」，而是把确认带到安全页，
      // 让影响数字（会关掉几个）和确认按钮在同一屏出现。
      const runPreset = (mode) => {
        if (mode === "all") { void applyOps([{ op: "preset", mode }]); return; }
        setConfirm({ kind: "preset", mode, label: mode === "readonly" ? T("只读") : T("最小") });
        setView("security");
      };
      const runPresetOps = (ops) => {
        if (!ops || ops.length === 0) { showToast(T("这条腿已经断开了")); return; }
        void applyOps(ops);
      };
      const clearHistory = () => void vscodeAction("history/clear", T("清空记录"));

      // 键盘：/ 聚焦搜索（CTS 习惯）、1–5 切视图、Esc 逐层退出（确认条 → 搜索词 → 回总览）。
      useEffect(() => {
        const onKey = (event) => {
          const tag = (event.target && event.target.tagName) || "";
          const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
          if (event.key === "Escape") {
            if (confirm) { setConfirm(null); return; }
            if (query) { setQuery(""); return; }
            if (view !== "overview") setView("overview");
            return;
          }
          if (typing) return;
          if (event.key === "/") {
            event.preventDefault();
            const input = document.querySelector(".oh2-input");
            if (input && typeof input.focus === "function") input.focus();
            return;
          }
          const index = Number(event.key);
          if (Number.isInteger(index) && index >= 1 && index <= VIEWS.length) setView(VIEWS[index - 1].id);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [confirm, query, view, setView]);

      const body = error
        ? H("div", { className: "oh2-view" },
            H(EmptyState, {
              icon: "alert",
              title: T("读不到插件状态"),
              text: error,
              action: H("button", { type: "button", className: "oh-btn", onClick: () => void reload() }, T("重试")),
            }))
        : !snapshot
          ? H("div", { className: "oh2-view" },
              [0, 1, 2].map((index) => H("div", { key: index, className: "oh-skel" })))
          : view === "overview"
            ? H(ViewOverview, {
                counts, vscode, risk, presets, busy, recent: (snapshot && snapshot.recent) || [], history,
                opsEnabled, vscodeEnabled,
                vscodeAction, onGoto: setView, onPreset: runPreset, onClearHistory: clearHistory,
              })
            : view === "tools"
              ? H(ViewTools, {
                  surfaces, query, setQuery, filter, setFilter, busy, toggleTool, toggleGroup, expandAll, counts,
                })
              : view === "security"
                ? H(ViewSecurity, {
                    risk, counts, presets, limits: (snapshot && snapshot.limits) || null, busy, allTools,
                    onPreset: (mode) => void applyOps([{ op: "preset", mode }]),
                    onPresetOps: runPresetOps, vscodeAction, confirm, setConfirm,
                  })
                : view === "activity"
                  ? H(ViewActivity, {
                      recent: (snapshot && snapshot.recent) || [], history, busy, vscodeAction, confirm, setConfirm,
                    })
                  : H(ViewSettings, {
                      snapshot, theme, onCycleTheme: cycleTheme, busy, vscodeAction, onReload: reload, pluginVersion,
                    });

      return H("div", { className: "oh-root" + themeClass, ref: availRef },
        H("div", { className: "oh2-app" },
          H(AppBar, {
            counts, vscode, risk, busy, pending: busy ? T("处理中") : "",
            theme, onCycleTheme: cycleTheme, onReload: () => void reload(),
          }),
          H("div", { className: "oh2-progress" + (busy ? " on" : ""), "aria-hidden": "true" }),
          H(ViewTabs, { view, onChange: setView, counts: countsWithCalls }),
          body,
          H("footer", { className: "oh2-foot" },
            H("span", { className: "oh2-pill" + (vscode.state === "connected" ? " ok" : vscode.state === "error" ? " danger" : ""), title: vscodeLabel },
              H("span", { className: "oh-dot" }),
              "VS Code：" + vscodeLabel),
            H("span", { className: "oh-spacer" }),
            H("span", { title: snapshot ? String(snapshot.statePath || "") : "" },
              snapshot ? String(snapshot.statePath || "") : "")),
          toast ? H("div", { className: "oh-toast" }, toast) : null));
    }

    // ============================================================
    // v2 视图层（设计见 docs/UI-DESIGN.md）
    //
    // 为什么拆成"壳 + 五视图"：上一版把品牌、统计、预设、风险卡、最近调用、
    // 91 个工具、四个维护按钮塞进同一列，滚动到底才能看清一个工具；危险操作
    // 与日常开关同屏。现在 App bar 只负责"一行读完状态"，五个视图各自回答一个问题。
    // 颜色全部走宿主 --dsw-alias-*（见 ui.css 的绑定块），插件不再自己管深浅色。
    // ============================================================
    const H = react.createElement;

    const VIEWS = [
      { id: "overview", label: T("总览"), icon: "hand" },
      { id: "tools", label: T("能力"), icon: "wrench" },
      { id: "security", label: T("安全"), icon: "shield" },
      { id: "activity", label: T("调用"), icon: "pulse" },
      { id: "settings", label: T("设置"), icon: "settings" },
    ];

    /** 风险三态：不齐=idle，齐但未 taint=warn，已 taint=danger。 */
    function riskTone(risk) {
      const tri = risk && risk.trifecta;
      if (!tri || tri.complete !== true) return "idle";
      return tri.tainted ? "danger" : "warn";
    }

    function Pill({ tone = "idle", dot = true, children, title }) {
      return H("span", { className: "oh2-pill " + tone, title },
        dot ? H("span", { className: "oh-dot" }) : null,
        children);
    }

    function Meter({ value, total, tone }) {
      const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((value / total) * 100))) : 0;
      return H("div", { className: "oh2-meter", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 },
        H("div", { className: "oh2-meterFill" + (tone && tone !== "idle" ? " " + tone : ""), style: { width: pct + "%" } }));
    }

    function PanelCard({ title, sub, actions, children }) {
      return H("section", { className: "oh2-card" },
        H("div", { className: "oh2-cardHead" },
          H("span", { className: "oh2-cardTitle" }, title),
          sub ? H("span", { className: "oh2-cardSub" }, sub) : null,
          actions || null),
        children);
    }

    function Segmented({ label, options, value, onChange }) {
      return H("div", { className: "oh2-seg", role: "group", "aria-label": label },
        options.map((option) =>
          H("button", {
            key: option.id,
            type: "button",
            className: "oh2-segBtn",
            "aria-pressed": value === option.id,
            onClick: () => onChange(option.id),
          }, option.label + (option.count === undefined ? "" : " " + option.count))));
    }

    function ConfirmBar({ text, confirmLabel, onConfirm, onCancel, busy }) {
      return H("div", { className: "oh2-confirm", role: "alertdialog", "aria-label": text },
        H("span", { className: "oh2-confirmText" }, text),
        H("button", { type: "button", className: "oh-btn primary", disabled: busy, onClick: onConfirm }, confirmLabel),
        H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: onCancel }, T("取消")));
    }

    function EmptyState({ icon = "search", title, text, action }) {
      return H("div", { className: "oh2-empty" },
        H(Glyph, { name: icon, size: 22 }),
        title ? H("strong", null, title) : null,
        text || null,
        action || null);
    }

    function AppBar({ counts, vscode, risk, busy, pending, theme, onCycleTheme, onReload }) {
      const tri = (risk && risk.trifecta) || { legs: 0, complete: false, tainted: false };
      const tone = riskTone(risk);
      const vscodeTone = vscode.state === "connected" ? "ok" : vscode.state === "connecting" ? "busy" : vscode.state === "error" ? "danger" : "idle";
      const vscodeText = vscode.state === "connected" ? T("VS Code 已连接") : vscode.state === "connecting" ? T("VS Code 连接中") : vscode.state === "error" ? T("VS Code 异常") : T("VS Code 未启动");
      return H("header", { className: "oh2-bar" },
        H("span", { className: "oh2-mark" }, H(Glyph, { name: "hand", size: 15, stroke: 1.9 })),
        H("div", { className: "oh2-brand" },
          H("div", { className: "oh2-name" }, "OmniHands"),
          H("div", { className: "oh2-sum" },
            counts.enabled + "/" + counts.total + T(" 启用 · 本地 ") + counts.ops + T(" + 编辑器 ") + counts.vscode + (pending ? " · " + pending + "…" : ""))),
        H("div", { className: "oh2-barActions" },
          H(Pill, { tone: counts.enabled === counts.total ? "ok" : "idle", title: T("已启用工具数") }, counts.enabled + "/" + counts.total),
          H(Pill, { tone: vscodeTone, title: vscode.lastError || T("VS Code 桥状态") }, vscodeText),
          H(Pill, { tone, title: tri.verdict || T("外泄通道（能力面）") }, T("风险 ") + (tri.legs || 0) + "/3" + (tri.complete ? (tri.tainted ? T(" 已点亮") : T(" 未点亮")) : "")),
          H("button", { type: "button", className: "oh-iconBtn", title: T("主题：") + (theme === "auto" ? T("跟随宿主") : theme === "light" ? T("浅色") : T("深色")), onClick: onCycleTheme },
            H(Glyph, { name: theme === "dark" ? "moon" : theme === "light" ? "sun" : "auto", size: 15 })),
          H("button", { type: "button", className: "oh-iconBtn", title: T("刷新状态"), "aria-busy": busy ? "true" : "false", onClick: onReload },
            H(Glyph, { name: "refresh", size: 15 }))));
    }

    function ViewTabs({ view, onChange, counts }) {
      return H("nav", { className: "oh2-tabs", role: "tablist", "aria-label": T("OmniHands 视图") },
        VIEWS.map((entry) =>
          H("button", {
            key: entry.id,
            type: "button",
            role: "tab",
            className: "oh2-tab",
            "aria-selected": view === entry.id,
            onClick: () => onChange(entry.id),
          },
          H(Glyph, { name: entry.icon, size: 14 }),
          entry.label,
          entry.id === "tools" ? H("span", { className: "oh2-count" }, counts.enabled + "/" + counts.total) : null,
          entry.id === "activity" ? H("span", { className: "oh2-count" }, counts.calls || 0) : null)));
    }

    function ViewOverview({ counts, vscode, risk, presets, busy, vscodeAction, onGoto, onPreset, recent, history, onClearHistory, opsEnabled, vscodeEnabled }) {
      const tri = (risk && risk.trifecta) || { legs: 0, complete: false, verdict: "", detail: {} };
      const tone = riskTone(risk);
      const hints = [];
      if (vscode.state !== "connected") {
        hints.push({
          key: "vscode",
          text: T("VS Code 未连接：编辑器语义层的工具现在不可用。"),
          action: H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => void vscodeAction("vscode/reconnect", T("重连")) }, T("重连")),
        });
      }
      if (risk && risk.taint && risk.taint.active) {
        hints.push({
          key: "taint",
          text: T("宿主内已观测到外部内容摄入；确认处理完可以清除标记。"),
          action: H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => void vscodeAction("taint/reset", T("清除外泄标记")) }, T("清除标记")),
        });
      }
      if (counts.enabled < counts.total) {
        hints.push({
          key: "off",
          text: T("有 ") + (counts.total - counts.enabled) + T(" 个工具被关掉，模型看不到它们。"),
          action: H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => void onPreset("all") }, T("全部打开")),
        });
      }
      return H("div", { className: "oh2-view" },
        H("div", { className: "oh2-grid" },
          H(PanelCard, { title: T("本地手脚"), sub: "ultra_*" },
            H("div", { className: "oh2-kpi" }, opsEnabled === undefined ? counts.ops : opsEnabled, H("small", null, " / " + counts.ops + T(" 启用"))),
            H(Meter, { value: opsEnabled === undefined ? counts.ops : opsEnabled, total: counts.ops || 1 })),
          H(PanelCard, { title: T("编辑器语义层"), sub: "vscode_*" },
            H("div", { className: "oh2-kpi" }, vscodeEnabled === undefined ? counts.vscode : vscodeEnabled, H("small", null, " / " + counts.vscode + T(" 启用"))),
            vscode.state === "connected"
              ? H(Meter, { value: vscodeEnabled === undefined ? counts.vscode : vscodeEnabled, total: counts.vscode || 1 })
              : H("div", { className: "oh2-rowSub", style: { marginTop: 8 } }, T("未连接，工具清单为空") + (vscode.lastError ? "：" + vscode.lastError : ""))),
          H(PanelCard, { title: T("外泄通道"), sub: T("会话级判定") },
            H("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
              H(Pill, { tone }, (tri.legs || 0) + "/3" + (tri.complete ? (tri.tainted ? T(" · 已点亮") : T(" · 未点亮")) : "")),
              H("button", { type: "button", className: "oh-btn", onClick: () => onGoto("security") }, T("详情"))),
            H("div", { className: "oh2-rowSub", style: { marginTop: 8, whiteSpace: "normal" } },
              String(tri.verdict || "").slice(0, 120) + (String(tri.verdict || "").length > 120 ? "…" : "")))),
        hints.length
          ? H(PanelCard, { title: T("下一步"), sub: hints.length + T(" 条") },
              H("div", { className: "oh2-list" },
                hints.map((hint) => H("div", { key: hint.key, className: "oh2-row" },
                  H("div", { className: "oh2-rowSub", style: { whiteSpace: "normal", flex: "1 1 auto" } }, hint.text),
                  hint.action))))
          : null,
        H(PanelCard, { title: T("预设"), sub: T("影响数在安全页确认") },
          H("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
            [["readonly", T("只读")], ["minimal", T("最小")], ["all", T("全开")]].map(([mode, label]) =>
              H("button", {
                key: mode, type: "button", className: "oh-chip", disabled: busy,
                onClick: () => void onPreset(mode),
                title: mode === "all" ? T("全部打开") : (presets ? T("会关闭 ") + presets[mode] + T(" 个工具（需确认）") : T("需确认")),
              }, label + (presets && mode !== "all" ? T(" · 关 ") + presets[mode] : ""))))),
        recent && recent.length
          ? H(RecentCalls, { items: recent, busy, onClear: onClearHistory })
          : null,
        history && history.total
          ? H(PanelCard, { title: T("调用统计"), sub: T("含宿主自带工具") },
              H("div", { className: "oh2-rowSub" }, T("共 ") + history.total + T(" 次 · 失败 ") + (history.errors || 0) + T(" 次")))
          : null);
    }

    function ViewTools({ surfaces, query, setQuery, filter, setFilter, busy, toggleTool, toggleGroup, expandAll, counts }) {
      const q = String(query || "").trim();
      const filters = [
        { id: "all", label: T("全部") },
        { id: "off", label: T("已关闭") },
        { id: "risk", label: T("高风险") },
      ];
      const matches = (tool) => {
        if (filter === "off" && tool.enabled) return false;
        if (filter === "risk" && tool.danger !== true && !/破坏|外传|开放/.test(String(tool.riskLabel || ""))) return false;
        return true;
      };
      const visible = surfaces.map((surface) => ({
        ...surface,
        groups: surface.groups
          .map((group) => ({ ...group, tools: (group.tools || []).filter(matches) }))
          .filter((group) => group.tools.length > 0 || q === ""),
      })).filter((surface) => surface.groups.length > 0);
      return H("div", { className: "oh2-view" },
        H("div", { className: "oh2-searchRow" },
          H("input", {
            className: "oh2-input",
            type: "search",
            placeholder: T("搜索工具名、标题或描述（按 / 聚焦）"),
            value: query,
            onChange: (event) => setQuery(event.target.value),
            "aria-label": T("搜索工具"),
          }),
          H(Segmented, { label: T("筛选"), options: filters, value: filter, onChange: setFilter }),
          H("span", { className: "oh2-tag" }, counts.enabled + " / " + counts.total + T(" 启用"))),
        visible.length === 0
          ? H(EmptyState, { title: T("没有匹配的工具"), text: q ? T("试试更短的关键词，或把筛选切回「全部」。") : T("当前筛选下没有工具。") })
          : visible.map((surface) =>
              H("div", { key: surface.id, className: "oh-surface" },
                H("div", { className: "oh-surfaceHead" },
                  H("span", { className: "oh-surfaceName" }, surface.label),
                  H("span", { className: "oh-surfaceSub" }, surface.sub),
                  surface.id === "vscode" && surface.groups.every((group) => group.tools.length === 0)
                    ? H(Badge, { tone: "warn" }, T("VS Code 未连接，清单为空"))
                    : null),
                surface.groups.map((group, index) =>
                  H(GroupCard, {
                    key: surface.id + ":" + group.id,
                    group,
                    query: "",
                    busy,
                    defaultOpen: expandAll || index === 0 || q !== "" || filter !== "all",
                    expandAll,
                    onToggleGroup: toggleGroup,
                    onToggleTool: toggleTool,
                  })))));
    }

    function ViewSecurity({ risk, counts, presets, limits, busy, onPreset, onPresetOps, vscodeAction, confirm, setConfirm, allTools }) {
      const tri = (risk && risk.trifecta) || { legs: 0, complete: false, detail: {}, verdict: "" };
      const taint = (risk && risk.taint) || { active: false, tools: [] };
      const legs = [
        { key: "readsPrivate", label: T("读私有"), hint: T("能读到本机私有数据") },
        { key: "seesUntrusted", label: T("看不可信"), hint: T("能把外部内容读进上下文") },
        { key: "canExfiltrate", label: T("可外传"), hint: T("能把数据送出去") },
      ];
      const legTools = (key) => (tri.detail && tri.detail[key]) || [];
      const killLeg = (key) => (allTools || [])
        .filter((tool) => legTools(key).includes(tool.name) && tool.enabled)
        .map((tool) => (tool.kind === "vscode" ? { op: "setVscodeTool", name: tool.name, enabled: false } : { op: "setTool", name: tool.name, enabled: false }));
      return H("div", { className: "oh2-view" },
        H(PanelCard, { title: T("三件套"), sub: counts.enabled + T(" 个工具在开") },
          H("div", { className: "oh2-list" },
            legs.map((leg) => {
              const list = legTools(leg.key);
              return H("div", { key: leg.key, className: "oh2-row" },
                H("div", { className: "oh2-rowMain" },
                  H("div", { className: "oh2-rowName" },
                    H(Pill, { tone: list.length ? "warn" : "idle" }, leg.label),
                    H("span", { className: "oh2-rowSub" }, list.length + T(" 个工具"))),
                  H("div", { className: "oh2-rowSub", style: { whiteSpace: "normal" } },
                    leg.hint + (list.length ? "：" + list.slice(0, 6).join("、") + (list.length > 6 ? "…" : "") : T("（已断开）")))),
                H("button", {
                  type: "button", className: "oh-btn", disabled: busy || list.length === 0,
                  title: T("一次关掉这条腿上的所有工具（可随时重新打开）"),
                  onClick: () => onPresetOps(killLeg(leg.key)),
                }, T("断开")));
            })),
          H("div", { className: "oh2-rowSub", style: { marginTop: 8, whiteSpace: "normal" } }, String(tri.verdict || ""))),
        H(PanelCard, { title: T("外部内容标记"), sub: taint.active ? T("已点亮") : T("未点亮") },
          H("div", { className: "oh2-rowSub", style: { whiteSpace: "normal" } },
            taint.active
              ? T("宿主内已观测到外部内容摄入（") + (taint.tools || []).slice(-3).join("、") + T("）。面板按进程统计，可能来自其他会话；确认处理完可以清除。")
              : T("本宿主进程还没有读过外部内容（网页抓取 / 外部 MCP 资源 / ultra_http）。本地命令不算。")),
          H("div", { style: { marginTop: 8 } },
            H("button", { type: "button", className: "oh-btn", disabled: busy || !taint.active, onClick: () => void vscodeAction("taint/reset", T("清除外泄标记")) }, T("清除标记")))),
        H(PanelCard, { title: T("限流"), sub: T("每工具每分钟") },
          H("div", { className: "oh2-list" },
            [[T("读类"), (limits && limits.read) || 120], [T("写类"), (limits && limits.write) || 30], [T("命令类"), (limits && limits.exec) || 20]].map(([label, value]) =>
              H("div", { key: label, className: "oh2-field" },
                H("span", { className: "oh2-fieldLabel" }, label),
                H("span", { className: "oh2-fieldValue" }, H("span", { className: "oh2-code" }, value + T(" 次"))))))),
        H(PanelCard, { title: T("预设"), sub: T("按下前先说清影响") },
          confirm && confirm.kind === "preset"
            ? H(ConfirmBar, {
                text: T("切到「") + confirm.label + T("」将关闭 ") + (presets ? presets[confirm.mode] : 0) + T(" 个工具，之后可随时打开。"),
                confirmLabel: T("确认切换"),
                busy,
                onConfirm: () => { const mode = confirm.mode; setConfirm(null); void onPreset(mode); },
                onCancel: () => setConfirm(null),
              })
            : H("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
                [["readonly", T("只读")], ["minimal", T("最小")], ["all", T("全开")]].map(([mode, label]) =>
                  H("button", {
                    key: mode, type: "button", className: "oh-chip", disabled: busy,
                    title: mode === "all" ? T("全部打开") : T("会关闭 ") + (presets ? presets[mode] : "?") + T(" 个工具"),
                    onClick: () => {
                      if (mode === "all") { void onPreset("all"); return; }
                      setConfirm({ kind: "preset", mode, label });
                    },
                  }, label)))),
        H(PanelCard, { title: T("为什么「关一件」不管用"), sub: T("机制说明") },
          H("div", { className: "oh2-rowSub", style: { whiteSpace: "normal" } },
            T("三条腿分别由 5–24 个工具撑着，关一两个工具消不掉。要真的降级，只能按整条腿断（上面的「断开」按钮），或换更小的预设。"))));
    }

    function ViewActivity({ recent, history, busy, vscodeAction, confirm, setConfirm }) {
      return H("div", { className: "oh2-view" },
        H(PanelCard, { title: T("统计"), sub: history && history.total ? T("共 ") + history.total + T(" 次") : T("暂无调用") },
          H("div", { className: "oh2-rowSub" },
            T("失败 ") + ((history && history.errors) || 0) + T(" 次 · 只保留最近 200 条，参数已脱敏"))),
        confirm && confirm.kind === "clear-history"
          ? H(ConfirmBar, {
              text: T("清空调用记录？只清面板里的流水，不影响任何工具状态。"),
              confirmLabel: T("确认清空"),
              busy,
              onConfirm: () => { setConfirm(null); void vscodeAction("history/clear", T("清空记录")); },
              onCancel: () => setConfirm(null),
            })
          : H("div", null,
              H("button", {
                type: "button", className: "oh-btn",
                disabled: busy || !recent || recent.length === 0,
                onClick: () => setConfirm({ kind: "clear-history" }),
              }, T("清空记录"))),
        recent && recent.length
          ? H(RecentCalls, { items: recent, busy, onClear: () => setConfirm({ kind: "clear-history" }) })
          : H(EmptyState, { icon: "pulse", title: T("还没有调用"), text: T("模型调用工具后，这里会出现脱敏摘要。") }));
    }

    function ViewSettings({ snapshot, theme, onCycleTheme, busy, vscodeAction, onReload, pluginVersion }) {
      const vscode = (snapshot && snapshot.vscode) || { workspace: "" };
      return H("div", { className: "oh2-view" },
        H(PanelCard, { title: T("状态与版本"), sub: pluginVersion || "" },
          H("div", { className: "oh2-list" },
            H("div", { className: "oh2-field" },
              H("span", { className: "oh2-fieldLabel" }, T("状态文件")),
              H("span", { className: "oh2-fieldValue" }, H("code", { className: "oh2-code", title: String((snapshot && snapshot.statePath) || "") }, String((snapshot && snapshot.statePath) || T("(未知)"))))),
            H("div", { className: "oh2-field" },
              H("span", { className: "oh2-fieldLabel" }, T("VS Code 工作区")),
              H("span", { className: "oh2-fieldValue" }, H("code", { className: "oh2-code", title: String(vscode.workspace || "") }, String(vscode.workspace || T("(未解析)"))))),
            H("div", { className: "oh2-field" },
              H("span", { className: "oh2-fieldLabel" }, T("主题")),
              H("span", { className: "oh2-fieldValue" },
                H("button", { type: "button", className: "oh-chip", onClick: onCycleTheme }, theme === "auto" ? T("跟随宿主") : theme === "light" ? T("浅色") : T("深色")))),
            H("div", { className: "oh2-field" },
              H("span", { className: "oh2-fieldLabel" }, T("刷新")),
              H("span", { className: "oh2-fieldValue" },
                H("button", { type: "button", className: "oh-chip", disabled: busy, onClick: () => void onReload() }, T("立即刷新")))))),
        H(PanelCard, { title: T("维护"), sub: T("连接与导出") },
          H("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
            H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => void vscodeAction("vscode/reconnect", T("重连")) }, T("重连 VS Code")),
            H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => void vscodeAction("vscode/refresh", T("刷新清单")) }, T("刷新工具清单")),
            H("a", { className: "oh-btn", href: apiUrl("export.md"), download: "omnihands-capability-snapshot.md" }, T("导出能力快照")),
            H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => void vscodeAction("open-state-dir", T("打开状态目录")) }, T("打开状态目录")),
            H("button", { type: "button", className: "oh-btn", disabled: busy, onClick: () => void vscodeAction("vscode/launch", T("启动 VS Code")) }, T("启动 VS Code")))),
        H(PanelCard, { title: T("开关语义"), sub: T("为什么立刻生效") },
          H("div", { className: "oh2-rowSub", style: { whiteSpace: "normal" } },
            T("开关不是改配置：关掉的工具会从工具表里摘掉（模型看不到也调不到），打开即刻挂回，不需要重载插件。事实存在 state.json，面板只读它。"))));
    }

    // ---------------- slot 注册物（必须是模块作用域的稳定组件） ----------------
    // 官方《客户端组件规则》：注册进 slot 的值必须是在模块作用域声明的稳定 function
    // component。渲染期创建的内联箭头（例如 `(props) => h(Panel, props)`）每一轮都是
    // 新的组件类型，React 把变化的类型当作另一个组件 —— 它会卸载这棵子树再挂载一棵新的，
    // **展开的行、输入焦点与滚动位置随之重置**。
    //
    // 这条是我们实际踩过的：面板一旦被父级重渲（哪怕无关更新），滚动就跳回顶部。
    // 另外 props 也不能每次渲染都新建对象，否则内容没变也会向下传播重渲 ——
    // 所以这里用冻结常量，而不是 `slotProps || {}`。
    const EMPTY_PROPS = Object.freeze({});
    const EXPAND_PROPS = Object.freeze({ expandAll: true });

    function OmniHandsPanel(slotProps) {
      return slotProps && slotProps.expandAll ? h(Panel, EXPAND_PROPS) : h(Panel, EMPTY_PROPS);
    }

    function PanelIcon() {
      return h(Glyph, { name: "hand", size: 18, stroke: 1.8 });
    }

    // ---------------- 插件注册 ----------------
    const inject = ["slots"];

    function apply(ctx) {
      const label = () => "OmniHands";

      // 语言：宿主 locale 服务（可选）→ navigator.language → 中文（原行为）。
      // 用 ctx.get 而不是往 inject 里加 "locale"：服务不存在时面板照常启动（可选依赖不阻断）。
      try {
        let svc = null;
        try { svc = typeof ctx.get === "function" ? ctx.get("locale") : null; } catch { svc = null; }
        if (svc && typeof svc.getLocale === "function") {
          I18N.svc = svc; // BUGFIX 1.17.46：供 Panel 挂载时同步，修复重启/HMR 后偶发英文
          setLang(hostLocaleToZh(svc.getLocale()));
          try { ctx.on("locale/change", () => { try { setLang(hostLocaleToZh(svc.getLocale())); } catch {} }); } catch {}
        } else if (typeof navigator !== "undefined" && navigator.language) {
          setLang(hostLocaleToZh(navigator.language)); // 中文插件：英文系统也锁中文（1.17.47）
        }
      } catch {}

      ctx.slots.inject("sidebar.panellist", () =>
        ctx.slots.register({ name: "sidebar.panellist", id: "dsh-omnihands", order: 25, label }, PanelIcon),
      );

      ctx.slots.inject("main", () =>
        // 注册稳定的 OmniHandsPanel，而不是内联箭头 —— 见该函数上方的说明。
        ctx.slots.register({ name: "main", key: "dsh-omnihands" }, OmniHandsPanel),
      );

      // 只保留两处入口：侧边栏图标 + 主区域面板。
      // 之前还挂在 plugins.row.config / plugins.bundle.config 上（插件管理页里的行配置），
      // 那等于第二个 UI 入口 —— 与"只在左侧边栏加一个控制入口"的要求不符，已移除。
    }

    exports.apply = apply;
    exports.inject = inject;
    // 可测出口：T/setLang/I18N（测试与面板诊断用）
    exports.__i18n = { T, setLang, I18N, syncLocaleFromHost };
    return module.exports;
  },
});
