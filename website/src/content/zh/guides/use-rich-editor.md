# 使用富文本编辑器

Ink 提供块式富文本编辑，同时让文稿保持为可移植的 Markdown。下面的操作帮助你快速编辑，也能随时查看底层文件。

## 插入常用块

在空行输入 `/` 打开斜杠菜单。常用操作包括：

- 标题、列表、引用和分隔线。
- 待办块。
- 代码块。
- 表格。
- 当前日期。
- 当前时间。

macOS 按 `Cmd+T`，Windows 和 Linux 按 `Ctrl+T`，可将当前块在段落和待办之间切换。

## 选择与移动整块内容

编辑时按 `Esc` 选择当前块。块选择状态下：

- `Up`、`Down` 移动选区。
- `Shift+Up`、`Shift+Down` 扩展选区。
- `Enter` 返回文本编辑。
- macOS 使用 `Cmd+Shift+Up`、`Cmd+Shift+Down` 移动选中块；Windows 和 Linux 使用 `Ctrl+Shift+Up`、`Ctrl+Shift+Down`。
- 复制、剪切、粘贴和删除作用于选中块。

复制、剪切、删除或移动选中章节时，已折叠的标题内容会随标题一起处理。

## 折叠长章节

标题可折叠其后直到下一个同级或更高级标题之间的内容。使用标题旁的展开控件，或选中标题块后按 macOS 的 `Cmd+Enter`、Windows/Linux 的 `Ctrl+Enter`。

折叠仅改变编辑器显示，不会向 Markdown 添加私有折叠语法。

## 编写代码

通过斜杠菜单创建代码块，或输入三个反引号后按 `Enter`；也可以使用 macOS 的 `Cmd+Shift+Backtick`、Windows/Linux 的 `Ctrl+Shift+Backtick`。

在代码块控件中选择语言以启用语法高亮。行号只用于显示，不写入文档。

## 添加提示块

Ink 将 Obsidian 风格提示块和 GitHub 警告语法显示为可编辑块，同时保留 Markdown：

```md
> [!NOTE] Local-first
> This note stays readable outside Ink.
```

在提示类型后使用 `+` 或 `-` 指定初始折叠状态：

```md
> [!TIP]- Optional details
> This callout starts collapsed.
```

正文在富文本模式中仍可编辑。提示类型、标题和初始折叠标记可在源码模式修改。

## 高亮文字

选中文字后使用格式工具栏，或按 macOS 的 `Cmd+Shift+M`、Windows/Linux 的 `Ctrl+Shift+M`。高亮保存为 `==highlighted text==`。

## 检查 Markdown

macOS 按 `Cmd+\`，Windows 和 Linux 按 `Ctrl+\` 切换源码模式。适用于：

- 检查精确的 Markdown 表示。
- 编辑 YAML frontmatter。
- 修改提示块标记。
- 修复异常的粘贴内容。

无效 YAML 会被高亮，帮助你定位结构错误。

网页粘贴与文件预览见[使用媒体预览](/guides/use-media-previews)，长文导航见[使用大纲](/guides/use-table-of-contents)。
