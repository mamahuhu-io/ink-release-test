# 文档

Markdown 文档是普通的 `.md` 文件。标题、文件名和目录位置由你决定。Ink 不会为新文档生成知识库元数据。

## 编辑与保存

富文本和源码是编辑同一份 Markdown 文件的两种方式。富文本适合写作和排版；源码适合精确语法或 YAML。已有 frontmatter 会作为用户内容保留。

打开的文档显示为标签页，未保存内容会有更改标记。需要让其他应用读取文件前，请先保存；Git 提交与保存是两项独立操作。

## 名称与链接

通过文件菜单重命名或另存副本。标题是正文内容；文件名是其他文件和工具使用的路径。标准 Markdown 链接让文档保持可移植：

```md
[Design notes](./design/overview.md)
```

文件操作详见[文档操作](/guides/work-with-documents)，链接详见[连接文档](/guides/link-documents)。
