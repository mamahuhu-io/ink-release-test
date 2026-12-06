# 主题样式参考

## 清单与颜色字段

版本 1 是 JSON 主题，版本 2 增加声明的字体和样式表。两者都需要 ID、名称，以及至少一个包含 `colors` 的浅色或深色变体。版本 2 必须包含 `fonts` 数组，可以为空。扩展的 `contractVersion: 1` 标记需要 schema 版本 2，并要求 Ink 版本兼容。

ID 以 ASCII 小写字母开头，仅使用小写字母、数字和连字符，最长 64 字符。`default`、`ink-paper`、`ink-midnight` 是保留 ID。名称必须包含有效文字，最长 80 字符。颜色使用 3、4、6、8 位十六进制值，不接受任意 CSS 表达式。

常用角色包括 `surface-app`、`surface-editor`、`surface-sidebar`、`surface-panel`、`text-primary`、`text-heading`、`accent-blue` 和 `border-default`。完整的当前颜色列表以仓库中的 `src/lib/themes/colorTokens.json` 为准。未知字段会被拒绝，缺省值继承当前外观的默认配置。

## 排版与数值范围

JSON 排版分组包括 `editor`、`headings`、`lists`、`checkboxes`、`inlineStyles`、`blockquote`、`table`、`horizontalRule`；文件夹主题还可以使用 `sourceEditor`。只填写受支持的属性，嵌套字段对应仓库中的 `src/theme.json`。标题主题字段覆盖 h1–h4。

| 设置 | 接受范围 |
| --- | --- |
| 字号 | 8–96 px |
| 行高 | 1–3 |
| 字重 | 100–900 |
| 编辑区最大宽度 | 320–2400 px |
| 字间距 | −4–12 px |
| 其他数字间距 | 0–160 px |

显式的宽文档设置优先于主题宽度。源码模式有独立排版设置；富文本编辑器 CSS 不是通用的源码编辑器样式接口。

## 公开编辑器 CSS

每个选择器都以 `.ink-content` 开头，这是会被编译到 Ink 编辑器的公开虚拟根节点。常用角色包括 `.ink-paragraph`、`.ink-heading`、`.ink-quote`、`.ink-link`、`.ink-wikilink`、`.ink-inline-code`、`.ink-code-block`、`.ink-table`、`.ink-list-item`、`.ink-task-item`、`.ink-image` 和 `.ink-divider`。

受支持的显示属性包括颜色、字体、字号、字重、字形、行高、文本对齐和装饰、边框、内外边距及最大宽度。使用简单后代规则；不接受任意选择器、内部类名、嵌套规则、伪元素、布局定位和 at-rule，也不接受 URL、远程资源及 `!important`。精确的版本化列表位于 `src/lib/themes/themeContract.json`，新增选择器需要目标版本支持。

颜色自定义属性以 `--theme-` 开头，值为十六进制颜色。`var()` 可以引用这些属性或公开的 Ink 颜色变量。完整可用示例见[主题文件夹](/docs/themes/packages/)。

## 资源限制与兼容性

| 资源 | 限制 |
| --- | --- |
| 清单 | 128 KiB |
| 每个 CSS 文件 | 128 KiB |
| 每个字体文件 | 30 MiB |
| 整个主题包 | 100 MiB |
| 声明的字体面 | 32 |

Ink 会校验导入数据和声明资源。字体外观取决于字形覆盖和回退字体。CSS 可以设置代码块外壳，但不代表可以任意修改语法高亮色板；渲染器内部也不是公开 CSS 目标。主题 CSS 不会原样复现到 PDF 导出。不支持任意 Typora CSS、直接导入 ZIP 或在线字体。

分享前，请使用目标 Ink 版本检查两种外观、导入、排版和具有代表性的文档。保留来源说明和字体许可证。具体步骤见[主题制作入门](/docs/themes/create/)或[使用指南](/docs/guides/manage-display-preferences/)。
