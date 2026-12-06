# 电子表格文件格式

表格文档是带有 YAML frontmatter 和类 CSV 正文的 Markdown 文件。需要使用表格编辑器时，设置 `_display: sheet`；`type` 仍是普通语义元数据。

编辑流程见[使用电子表格](/guides/use-spreadsheets)，公式语法与函数参考见[电子表格公式](/reference/spreadsheet-functions)。

## 结构

```md
---
type: Project
_display: sheet
tags:
  - planning
_sheet:
  show_grid_lines: true
  frozen_rows: 1
  frozen_columns: 1
  columns:
    A:
      width: 180
  rows:
    "1":
      height: 32
  cells:
    E6:
      num_fmt: "0.00%"
      bold: true
---
Metric,January,February,March,Q1 Total
Subscriptions,1200,1350,1500,=SUM(B2:D2)
Expenses,650,700,760,=SUM(B3:D3)
Net,=B2-B3,=C2-C3,=D2-D3,=SUM(B4:D4)
Growth,,=(C4-B4)/B4,=(D4-C4)/C4,=(E4-B4)/B4
```

Frontmatter 保存文档元数据；正文保存行和单元格。没有 Markdown 表格外壳、围栏代码块或嵌入的工作簿二进制数据。

## Frontmatter

已有用户元数据可以继续保留，例如：

- `type`
- `status`
- `date`
- `tags`
- `url`
- `belongs_to`、`related_to` 和自定义双链属性等关系字段。

`_display: sheet` 是显示格式标记，普通文本可以省略。

`_sheet` 保留给表格显示元数据，与其他下划线前缀的 Ink 系统字段一样，可在源码中查看和编辑。当前文档界面没有知识库 Properties 编辑器。

## 正文

正文是类 CSV 文本：

- 换行分隔行。
- 逗号分隔单元格。
- 含逗号、引号或换行的单元格使用引号包围。
- 引号包围的内容中，双写引号以转义。
- 保存时可能省略末尾的空行和空列。

输入以 `=` 开头的单元格被当作公式，其他单元格作为字面值。

## `_sheet` 元数据

Ink 将显示状态作为普通 YAML 保存在 `_sheet` 下。

| 字段 | 含义 |
| --- | --- |
| `show_grid_lines` | 是否显示网格线。 |
| `frozen_rows` | 从顶部冻结的行数。 |
| `frozen_columns` | 从左侧冻结的列数。 |
| `columns.<column>.width` | 列宽，以 `A`、`BC` 等列字母为键。 |
| `rows."<row>".height` | 行高，以从 1 开始的行号为键。 |
| `cells.<cell>.num_fmt` | 数字格式代码。 |
| `cells.<cell>.bold` | 粗体。 |
| `cells.<cell>.italic` | 斜体。 |
| `cells.<cell>.underline` | 下划线。 |
| `cells.<cell>.strike` | 删除线。 |
| `cells.<cell>.font_size` | 字号。 |
| `cells.<cell>.font_color` | 文字颜色。 |
| `cells.<cell>.fill_color` | 填充色。 |
| `cells.<cell>.horizontal_align` | 水平对齐。 |
| `cells.<cell>.vertical_align` | 垂直对齐。 |
| `cells.<cell>.wrap_text` | 自动换行。 |
| `cells.<cell>.border_top` | 上边框。 |
| `cells.<cell>.border_right` | 右边框。 |
| `cells.<cell>.border_bottom` | 下边框。 |
| `cells.<cell>.border_left` | 左边框。 |

单元格元数据以 `A1`、`B12`、`AA30` 等 A1 风格地址为键。

边框值保存为样式名，可附带颜色，例如：

```yaml
border_bottom: "thin #d0d7de"
```

## 数字格式

数字格式在 `num_fmt` 中使用表格风格的格式代码：

| 格式 | 输出示例 |
| --- | --- |
| `#,##0` | `1,250` |
| `#,##0.00` | `1,250.50` |
| `0.00%` | `12.35%` |
| `$#,##0.00` | `$1,250.50` |
| `yyyy-mm-dd` | `2026-06-15` |

这些设置仅影响显示，不改变 CSV 正文中的原始输入。

## 导入 Markdown 样式

导入非公式 CSV 单元格时，简单的 Markdown 包裹符可设置初始样式：

| 单元格文本 | 保存值 | 样式 |
| --- | --- | --- |
| `**Revenue**` | `Revenue` | 粗体 |
| `_Estimate_` | `Estimate` | 斜体 |
| `***Total***` | `Total` | 粗斜体 |
| `~~Removed~~` | `Removed` | 删除线 |

保存后，样式进入 `_sheet` 元数据，正文保留去掉包裹符的文本。

## 双链

非公式单元格可以存放普通 Ink 双链：

```csv
Account,Source
Newsletter,[[newsletter-revenue]]
Sponsors,[[sponsorship-pipeline]]
```

公式可以通过跨表语法引用其他文档：

```txt
=[[newsletter-revenue]].B5
=ROUND([[business-plan]].$E$12, 2)
=[[device]].power.watts
=[[launch-brief]].2
```

跨表单元格引用先按双链目标找到表格文档，再读取一个 A1 单元格。Frontmatter 引用先定位文档，再读取点号后的标量属性路径。`[[launch-brief]].2` 等数字引用读取去掉 frontmatter 后的一行原始正文，保留逗号。缺失、有歧义、循环、层级过深或非标量引用视为无法解析，并显示表格错误。

## 代理与脚本编辑指南

程序化编辑时：

- 保留 YAML 分隔符和普通 Ink 字段。
- 需要表格显示时，保留 `_display: sheet`。
- 显示状态保存在 `_sheet`。
- 使用 CSV 解析与序列化，不要简单按每个逗号切分。
- 保留公式，包括 `[[sheet]].A1`、`[[note]].property.path` 和 `[[note]].1`。
- 不要把公式转换成显示值。
- 单元格含逗号、引号或换行时加引号。
- 不要在同一篇文档中加入工作簿标签；另建 `_display: sheet` 文档。
- 不要把不透明二进制工作簿状态存进 Markdown。

脚本无法安全保留 `_sheet` 时，应保持该块不变，仅编辑能够理解的 CSV 单元格。
