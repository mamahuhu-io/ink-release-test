# 使用电子表格

Ink 电子表格文档是包含 frontmatter 和类 CSV 正文的 Markdown 文件。已有文档包含 `_display: sheet` 时，会在保留的表格编辑器中打开。

模型需要行、列、计算或重复数字编辑时使用表格；主要内容是文字时使用普通文档。

## 打开已有表格

打开 frontmatter 带有 `_display: sheet` 的 Markdown 文件。保留的表格渲染器读取类 CSV 正文和 `_sheet` 显示元数据；源码模式显示底层文本。

当前界面不提供旧版 **New Sheet** 或 Properties 中的 **Display as** 控件。本指南介绍编辑已有表格，不是旧产品的新建流程。文件约定见[电子表格文件格式](/reference/spreadsheet-format)。

## 输入数值

点击单元格并输入。非公式值可以是文本、数字、日期或双链。

选中单元格后按 `Enter` 进入编辑；编辑中按 `Escape` 退出，焦点保留在表格。`Delete` 或 `Backspace` 清空选中单元格或范围。

## 输入公式

公式以 `=` 开头。

```txt
=B2+B3-B4
=SUM(B2:D2)
=ROUND(E6, 2)
=IF(E6>0, "Up", "Down")
```

输入时会显示行内公式补全，目录来自内置 IronCalc 引擎已实现的函数；计算仍由 IronCalc 执行。

语法、示例和完整 IronCalc 参考链接见[电子表格公式](/reference/spreadsheet-functions)。

## 选择与编辑范围

编辑器遵循表格惯例：

- 方向键移动活动单元格。
- `Shift` 配合方向键扩展选区。
- 拖动选择范围。
- 复制粘贴尽可能保留公式。
- 剪切粘贴移动公式并调整相对引用。
- 右键选中单元格或范围可设置格式。

右键操作作用于当前选区。需要同时格式化多个单元格时，先保持多单元格选区，再打开菜单。

## 单元格格式

通过右键菜单设置常用格式：

- 普通数字、货币和百分比等数字格式。
- 小数位数。
- 粗体和斜体。
- 可用时设置对齐或清除格式。

格式以普通 YAML 保存在 `_sheet` 下，不保存在不透明工作簿中。例如 `E6` 的百分比格式：

```yaml
_sheet:
  cells:
    E6:
      num_fmt: "0.00%"
```

完整存储模型见[电子表格文件格式](/reference/spreadsheet-format)。

## 添加双链

在单元格中输入 `[[` 打开文档补全。

```csv
Project,Owner,Status
[[website-redesign]],[[person/alice]],Active
[[sponsorship-pipeline]],[[person/matteo]],Review
```

非编辑状态下，双链像其他文档链接一样显示；编辑时显示原始 `[[wikilink]]` 语法。

按住 Command 点击表格中的双链可打开目标文档。

## 引用其他文档

公式可以通过 Ink 双链单元格语法读取另一篇表格文档：

```txt
=[[newsletter-revenue]].B5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=ROUND([[business-plan]].$E$12, 2)
```

`[[...]]` 内的目标按普通双链解析；点号后使用 A1 单元格地址。

复制公式时，可使用绝对引用标记：

| 引用 | 复制行为 |
| --- | --- |
| `[[revenue]].B5` | 行和列均可变化 |
| `[[revenue]].$B$5` | 行和列固定 |
| `[[revenue]].B$5` | 行固定，列可变化 |
| `[[revenue]].$B5` | 列固定，行可变化 |

目前跨表引用解析单个单元格，请将范围公式保留在同一篇表格文档。

公式可以通过点路径读取文档 frontmatter 标量属性：

```txt
=[[device]].power.watts
=[[project-alpha]].status
=[[book-notes/the-design-of-everyday-things.md]].rating
```

数字、布尔值和文本可用于公式。文档目标缺失或有歧义、属性缺失，以及列表或嵌套对象等非标量会显示表格错误。

公式也可以读取另一篇文档的一行原始 Markdown 正文：

```txt
=[[launch-brief]].1
=[[launch-brief]].2
```

行号从 1 开始，不包含 YAML frontmatter。`[[note]].A1` 保持网格或单元格语义；`[[note]].1` 返回整行正文并保留逗号。

## 编辑原始文件

表格文件仍是可读文本：

```md
---
type: Project
_display: sheet
status: Draft
belongs_to:
  - "[[business-plan]]"
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 180
---
Metric,January,February,March,Q1 Total
Subscriptions,1200,1350,1500,=SUM(B2:D2)
Services,800,900,750,=SUM(B3:D3)
Expenses,650,700,760,=SUM(B4:D4)
Net,=B2+B3-B4,=C2+C3-C4,=D2+D3-D4,=SUM(B5:D5)
```

通过脚本或 AI 代理编辑时，将正文按 CSV 解析，并保留公式，不要用显示值替换公式。
