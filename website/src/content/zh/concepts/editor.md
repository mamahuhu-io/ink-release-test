# 编辑器

富文本和源码编辑同一份 Markdown 文档。使用文档栏中的模式控件或 `Cmd/Ctrl+\` 切换。不同文本格式和预览支持的操作可能不同。

## 富文本

在文件仍保持文本格式的前提下，使用标题、列表、任务列表、表格、代码块、提示块、图片、Mermaid 图和数学公式。斜杠菜单用于插入块；**段落（Paragraph）**和**格式（Format）**菜单提供文档格式操作。

标题和列表支持折叠。块选择支持移动、复制和删除整块。具体流程见[使用富文本编辑器](/guides/use-rich-editor)。

## 源码

源码模式直接显示文件文本，适合精确编辑 Markdown、可选 YAML、围栏代码块和需要手动检查的内容。无效 YAML 会高亮提示。当前模式不适用的富文本格式命令会被禁用。

## 导航与搜索

通过文档标签页切换文件，通过**大纲（Outline）**跳转标题。`Cmd/Ctrl+F` 搜索当前文档；当前编辑器支持时，通过**编辑 → 替换（Edit → Replace）**进行替换。文件夹正文搜索使用 `Cmd/Ctrl+Shift+F`。

## 外观与统计

[外观设置](/guides/manage-display-preferences)提供主题模式、Ink JSON 自定义主题和写作宽度。文档状态区域提供字数等统计；选中文字时，统计针对选区而非整篇文件。

## 扩展内容

已有电子表格文件与 HTML 块保留专用渲染器，不依赖类型侧栏或关系系统。另见[已有文档](/reference/existing-documents)、[电子表格](/concepts/spreadsheets)和 [HTML 块](/guides/use-html-blocks)。
