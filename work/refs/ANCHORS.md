# ANCHORS — OmniHands

### A-001 卡片正文时有时无 = summaryOf 参数命中与否（1.18.0）
- 触发词：卡片正文 / 工具卡片 / 时有时无 / summaryOf / content 空
- 事实：`lib/cards.js` 的 summaryOf 只看 9 个字段（action/op/mode/method/language/pattern/command/query/glob），未命中返回 undefined → presentCallOf generic 分支 content 变空 → 卡片只剩标题；1.18.0 加兜底（path/file/cwd/to/out/db/target → paths[0]/files[0] → 任意短字符串 → 键名枚举）并保证 content 永不为空。
- 关联锚点：A-002
- 文件：lib/cards.js:42 summaryOf；test/omnihands.test.mjs 卡片摘要 3 条；docs/RESEARCH-PERFORMANCE.md 第 82 节
- 反证条件：若某次调用带了 command 仍无正文，则 summaryOf 不是唯一原因（应查宿主卡片渲染）。

### A-002 已排除的四个插件（不改）
- 触发词：卡片正文 / 渲染 / dsh-cursor-ui / dsh-better-sidebar / dsh-free-search / dsh-toolbox
- 事实：dsh-cursor-ui（38-think-auto/39-step-auto 只切 aria-expanded + scrollTo）、dsh-better-sidebar（只读宿主汇总）、dsh-free-search、dsh-toolbox 均不写工具卡片正文。
- 关联锚点：A-001
- 文件：无（排除结论）
- 反证条件：若在这些插件源码里找到 textContent / removeChild / display:none 写工具卡片正文，则排除结论作废。
