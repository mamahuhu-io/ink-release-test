# 电子表格

Ink 电子表格也是文档，遵循相同的文件优先模型。带有 `_display: sheet` 的文件会在电子表格编辑器中打开，而不是富文本编辑器。当前文档界面不通过类型组织内容。

持久化文件仍是包含 YAML frontmatter 的 Markdown。正文是保存输入值和公式的类 CSV 文本；显示状态作为普通 YAML 存放在 `_sheet` 下。

表格渲染器用于兼容已有 `_display: sheet` 文件。当前界面不提供旧版 New Sheet 或 Properties → Display as 工作流程。另见[已有文档](/reference/existing-documents)。

## 继续阅读

- [使用电子表格](/guides/use-spreadsheets)：编辑流程。
- [电子表格文件格式](/reference/spreadsheet-format)：纯文本存储约定。
- [电子表格公式](/reference/spreadsheet-functions)：公式语法、自动补全与 IronCalc 函数分类。

## 为什么使用表格文档

当信息更适合行、列和公式，而不是段落时，可以使用表格，例如预算、收入模型、库存、内容日历、轻量跟踪和分析草稿。

Ink 不把表格存为不透明的工作簿二进制文件。表格应当：

- 可以在文本编辑器中阅读。
- 可以在 Git 中比较差异。
- 可以由人和 AI 代理编辑。
- 离线可用。
- 与其他本地文档放在一起。

## 一篇文档，一张表

每篇表格文档只有一张表，Ink 不在同一篇文档内提供多个工作表标签。

模型需要多张表时，创建多篇表格文档，通过双链或跨表公式连接，让每个文件保持小巧、清晰，便于在磁盘上检查。例如：

- `newsletter-revenue.md`
- `sponsorship-pipeline.md`
- `refactoring-business-plan.md`

每篇都可以是普通的 `_display: sheet` 文档，并通过 Ink 双链单元格语法引用其他表格。

## 编辑

交互式表格编辑器基于 IronCalc。Ink 使用其表格行为与公式计算，再将工作簿转换回 Ink 的纯文本文档格式。

在表格编辑器中：

- 以 `=` 开头的输入是公式。
- 非公式单元格可包含普通文本、数字、日期或 `[[双链]]`。
- 输入 `[[` 可打开文档自动补全。
- 输入公式函数名会显示内置 IronCalc 函数目录的补全。
- 右键选区可进行数字格式、小数位数、粗体、斜体和清除格式等操作。

基本快捷键遵循表格惯例：

- 方向键移动活动单元格。
- `Shift` 配合方向键扩展选区。
- `Enter` 开始编辑活动单元格。
- `Escape` 退出单元格编辑，焦点保留在表格中。
- `Delete` 或 `Backspace` 清空选区。
- 复制粘贴应保留公式，包括 Ink 跨表引用。

## 单元格中的双链

非公式单元格里的双链按普通 Ink 双链保存：

```csv
Project,Owner,Status
[[website-redesign]],[[person/alice]],Active
[[sponsorship-pipeline]],[[person/matteo]],Review
```

单元格仍按表格单元格工作，同时值保持为 Ink 能识别的文档链接。

## 文档引用公式

Ink 在 IronCalc 公式之上增加表格文档引用语法：

```txt
=[[newsletter-revenue]].B5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=[[refactoring-business-plan]].$C$18
```

点号前是普通 Ink 双链目标；对另一篇表格文档，点号后是 A1 风格的单元格地址。

复制时，相对和绝对引用遵循表格规则：

- `[[revenue]].B5`：行列均可变化。
- `[[revenue]].$B$5`：行列固定。
- `[[revenue]].B$5`：行固定。
- `[[revenue]].$B5`：列固定。

这是引用文件夹内其他表格文档的 Ink 专用语法，不等于 IronCalc 工作簿标签引用。

目前跨表公式解析单个单元格，跨文档范围尚不是稳定的文件格式功能。请组合明确的单元格引用，或把范围公式保留在同一篇表格文档中。

表格公式也能读取文档 frontmatter 的标量属性：

```txt
=[[device]].power.watts
=[[project-alpha]].status
```

这样无需保存视图或查询，就能连接普通 Ink 元数据。无法解析、存在歧义或非标量属性会显示表格错误。

公式也能读取另一篇文档的 Markdown 原始正文行：

```txt
=[[launch-brief]].2
```

普通文本作为事实来源时，这很有用。`[[note]].A1` 保持网格或单元格语义；`[[note]].1` 返回完整的首行正文，并将逗号保留为文本。

## 存储

最小表格文档示例：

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
  cells:
    E6:
      num_fmt: "0.00%"
---
Metric,January,February,March,Q1 Total
Subscriptions,1200,1350,1500,=SUM(B2:D2)
Services,800,900,750,=SUM(B3:D3)
Expenses,650,700,760,=SUM(B4:D4)
Net,=B2+B3-B4,=C2+C3-C4,=D2+D3-D4,=SUM(B5:D5)
Growth,,=(C5-B5)/B5,=(D5-C5)/C5,=(E5-B5)/B5
```

普通 frontmatter 仍是普通 Ink 元数据。`_sheet` 是表格编辑器的系统元数据，不在常规属性编辑中显示。

完整存储约定详见[电子表格文件格式](/reference/spreadsheet-format)。

## 公式

Ink 将公式计算交给 IronCalc。IronCalc 以 Excel 兼容为目标，其项目文档仍将它描述为持续开发中的项目。Ink 专用公式行为与自动补全函数目录见[电子表格公式](/reference/spreadsheet-functions)。
