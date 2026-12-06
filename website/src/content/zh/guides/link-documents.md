# 连接文档

通过标准 Markdown 链接创建可移植的文档引用：

```md
Read the [design](./design.md) and the [review](./reviews/latest.md).
```

在富文本中选中文字，通过**格式 → 链接…（Format → Link…）**或 `Cmd/Ctrl+K` 输入 URL 或相对文档路径。源码模式可以直接编辑语法。

相对目标应与文件实际位置保持一致。在 Ink 外部移动文档或附件后，请检查受影响的链接。

## 已有双链

旧文件可能包含 `[[note]]` 链接或关系字段。Ink 保留扩展内容的兼容代码，但新文档不需要关系图谱。不要依照旧版说明在 Properties 面板创建关系；参阅[已有文档](/reference/existing-documents)。
