# Frontmatter 元数据

YAML frontmatter 在 Ink 中是可选的。新 Markdown 文档无需生成元数据；已有 YAML 作为文档内容保留。

```md
---
title: Release notes
status: draft
---
# Release notes

Write here.
```

使用**源码（Source）**（`Cmd/Ctrl+\`）查看或编辑 YAML。无效 frontmatter 会高亮，以帮助定位语法错误。

## 已有特殊格式

部分保留渲染器读取专用元数据，例如电子表格的 `_display: sheet` 和 `_sheet`。普通写作不要求这些字段；已在使用表格格式时，参阅[电子表格文件格式](/reference/spreadsheet-format)。

旧知识应用还使用 `type`、`belongs_to`、`related_to`、`_sidebar_label`、`_pinned_properties` 等字段。已有文件中存在这些字段，不代表 Ink 会启用类型侧栏、关系编辑器或 Properties 面板。其他工具需要时应保留它们，不要仅为打开文档而删除用户元数据。

另见[已有文档](/reference/existing-documents)。
