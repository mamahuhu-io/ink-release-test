# 主题文件夹与字体

## 文件夹结构

需要声明字体和受支持的编辑器 CSS 时，使用版本 2 主题文件夹。资源保持在一起，路径使用 ASCII 相对路径。最小主题包可以不包含字体，`fonts: []` 是有效配置。

```text
my-theme/
  theme.json
  editor.css
  LICENSE
```

以下 `theme.json` 可与下方样式表配合使用：

```json
{
  "schemaVersion": 2,
  "id": "my-folder-theme",
  "name": "My Folder Theme",
  "variants": {
    "light": { "colors": { "surface-editor": "#faf8f3" } },
    "dark": { "colors": { "surface-editor": "#242320" } }
  },
  "fonts": [],
  "styles": { "editor": "editor.css" },
  "editor": { "fontSize": 16, "lineHeight": 1.8 }
}
```

```css
.ink-content .ink-heading[data-level="2"] {
  border-bottom: 1px solid var(--border-default);
  padding-bottom: 0.5em;
}
.ink-content .ink-quote {
  border-left: 3px solid var(--accent-blue);
  padding: 10px 15px;
}
```

## 添加本地字体

将字体文件放入 `fonts/` 目录，并在清单中逐个声明。每项声明包含 `family`、`src`，可选的 `weight`（默认 400）和 `style`（normal 或 italic）。例如资源路径可以是 `fonts/regular.woff2`，但该文件必须真实存在。然后在 `editor.fontFamily` 或受支持的 CSS 中使用声明的字体名称，并为缺失字形提供系统回退字体。

支持 WOFF2、WOFF、TTF、OTF，不支持 TTC。注册主题字体不会将它安装到操作系统。中文仍可能使用系统回退字体。分享时应包含字体的再分发许可证，并保留作者和来源说明。

## 样式与外观

`styles.editor` 用于两种外观，可选的 `styles.light`、`styles.dark` 分别用于对应模式。顺序为应用默认值 → JSON 排版 → 通用编辑器 CSS → 当前外观 CSS。只接受公开 Ink 选择器和受支持的显示属性；请参考[样式说明](/docs/themes/reference/)，不要使用编辑器内部类名。

当前扩展约定使用 `schemaVersion: 2` 加 `contractVersion: 1`，支持按外观设置排版及更多显示元素。旧版本可能拒绝该字段。上方最小示例刻意不使用扩展能力；添加约定标记前，应先确认目标版本支持。

## 导入与分享

选择**导入主题文件夹**，选中包含 `theme.json` 的目录。导入会复制资源，修改原始文件夹不会更新已安装副本。在桌面应用中，可打开已安装主题文件夹，备份后编辑，再**重新加载主题**。同 ID 文件夹替换需要确认；文件夹不能替换相同 ID 的旧版 JSON 主题。

如果以 ZIP 分发，需要先解压，Ink 不支持直接导入 ZIP。不要打包无关文件或未获授权的字体。不支持网络字体、外部 URL、路径越界、符号链接和自动文件监听。主题 CSS 仅用于屏幕显示，不保证 PDF 外观完全相同。恢复方法见[使用指南](/docs/guides/manage-display-preferences/)。
