# 制作第一个主题

## 从一个小 JSON 文件开始

Ink 主题改变显示方式，不改变 Markdown 内容。只需配色和排版时，可以从版本 1 JSON 文件开始；需要打包字体或编辑器 CSS 时，再使用[主题文件夹](/docs/themes/packages/)。

将以下 UTF-8 示例保存为 `my-writing-theme.json`。示例 ID 特意避开了内置 Ink、Paper、Slate 的保留 ID。

```json
{
  "schemaVersion": 1,
  "id": "my-writing-theme",
  "name": "My Writing Theme",
  "variants": {
    "light": { "colors": { "surface-editor": "#faf8f3", "text-primary": "#36332e", "accent-blue": "#8b5c2a" } },
    "dark": { "colors": { "surface-editor": "#242320", "text-primary": "#e7e2d9", "accent-blue": "#d8b078" } }
  },
  "editor": { "fontSize": 16, "lineHeight": 1.8, "maxWidth": 800 }
}
```

未填写的值继承 Ink 当前外观的默认值。缺少深色变体时，深色模式不会直接复用浅色配色。一个主题可以包含两种外观，不必拆成两个名字不同的主题。

## 导入并检查

在设置 → 外观中选择**导入 JSON 主题**。选择文件，导入成功后会应用该主题。使用临时文档，分别检查浅色和深色，内容应包含标题、链接、列表、代码和表格。除了背景色，也要检查对比度与中英文长文本。

JSON 中的字体名称引用设备上可用的字体及其回退字体，不会安装或下载字体。导入与恢复的具体步骤见[使用指南](/docs/guides/manage-display-preferences/)。

## 修改主题，不修改文稿

应用会把导入内容复制到当前安装的主题库，修改原始下载文件不会更新这份副本。在桌面应用中，可通过**打开主题文件夹**找到已安装 JSON，保留 ID 进行编辑，然后**重新加载主题**。编辑前请保留备份。重复导入相同 JSON ID 会被拒绝；想保留为另一个主题时应使用新 ID。

**恢复默认主题**会选择 Ink，不会删除文稿，也不会移除已导入主题。分享 Markdown 文件时，不会自动携带它的主题。

## 下一步

完整主题包见[主题文件夹与字体](/docs/themes/packages/)，字段与限制见[主题样式参考](/docs/themes/reference/)。其他编辑器的主题需要先适配，Ink 不能直接导入任意 Typora CSS。本文介绍当前实现，分享主题前应确认与你使用的 Ink 版本兼容。

制作之前，也可以先[浏览内置主题](/themes/)，比较 Ink、Paper 和 Slate 的效果。
