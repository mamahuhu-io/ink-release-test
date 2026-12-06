# 电子表格公式

公式单元格以 `=` 开头，由 Ink 表格编辑器中的 IronCalc 计算。

Ink 在普通表格公式模型之上增加跨文档引用，其他行为应视为 IronCalc 公式行为。IronCalc 以 Excel 兼容为目标，但仍在演进；精度重要时，请根据 IronCalc 文档核实高级公式。

相同的 `[[note]].field` 目标形式也适用于 HTML 块文档表达式。`{{...}}` 语法与 HTML 格式辅助函数见[文档表达式](/reference/document-expressions)。

## 基本语法

| 语法 | 含义 |
| --- | --- |
| `=B2+B3-B4` | 单元格算术。 |
| `=SUM(B2:D2)` | 对范围调用函数。 |
| `=ROUND(E6, 2)` | 带参数的函数调用。 |
| `=IF(E6>0, "Up", "Down")` | 条件表达式。 |
| `=$B$2` | 行列均绝对引用。 |
| `=B$2` | 列相对，行绝对。 |
| `=$B2` | 列绝对，行相对。 |
| `=B2:D10` | 当前表格文档中的范围。 |
| `="Q" & 1` | 文本拼接。 |

依赖运算优先级时，使用括号：

```txt
=(B2+B3-B4)/B5
```

## Ink 文档引用

通过双链单元格引用读取其他表格文档的值：

```txt
=[[newsletter-revenue]].B5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=ROUND([[business-plan]].$E$12, 2)
=[[launch-brief]].2
```

`[[...]]` 目标按普通 Ink 双链解析，点号后的单元格地址使用 A1 记法。

绝对引用标记遵循表格复制行为：

| 引用 | 复制行为 |
| --- | --- |
| `[[revenue]].B5` | 行列均可变化 |
| `[[revenue]].$B$5` | 行列固定 |
| `[[revenue]].B$5` | 行固定，列可变化 |
| `[[revenue]].$B5` | 列固定，行可变化 |

目前跨表引用解析单个单元格。明确支持跨文档范围前，请将范围公式保留在同一篇表格中。

公式也可读取指定文档的 frontmatter 标量属性：

```txt
=[[device.md]].power.watts
=[[project-alpha]].status
=[[book-notes/the-design-of-everyday-things.md]].rating
```

目标按双链解析，点路径读取嵌套 frontmatter 键。数字、布尔值和字符串转为公式字面值。文档缺失、目标有歧义、属性缺失，以及数组、映射和其他非标量解析为 `#N/A`。

第一段如果看起来像 `B2` 这样的 A1 地址，会作为跨表单元格引用。Frontmatter 公式中的属性名应避免与 A1 记法冲突。

公式可通过数字点路径读取任意文档的一行 Markdown 原始正文：

```txt
=[[launch-brief]].1
=[[launch-brief]].2
```

行号从 1 开始，不含 YAML frontmatter，并保留逗号。`[[note]].A1` 仍为网格／单元格访问，可能拆分逗号内容；`[[note]].1` 则返回完整首行正文。

## 函数自动补全

自动补全来自内置 IronCalc 引擎已实现的目录，当前目录包含 195 个函数。

输入时，下拉列表显示少量按相关性排序的匹配项，继续输入可缩小范围。支持 `BIN2DEC`、`ERFC.PRECISE` 等带数字和点号的函数名。

### 逻辑

`AND`, `FALSE`, `IF`, `IFERROR`, `IFNA`, `IFS`, `NOT`, `OR`, `SWITCH`, `TRUE`, `XOR`

### 数学与三角函数

`ABS`, `ACOS`, `ACOSH`, `ASIN`, `ASINH`, `ATAN`, `ATAN2`, `ATANH`, `COS`, `COSH`, `PI`, `POWER`, `PRODUCT`, `RAND`, `RANDBETWEEN`, `ROUND`, `ROUNDDOWN`, `ROUNDUP`, `SIN`, `SINH`, `SQRT`, `SQRTPI`, `SUM`, `SUMIF`, `SUMIFS`, `TAN`, `TANH`, `SUBTOTAL`

### 查找与引用

`CHOOSE`, `COLUMN`, `COLUMNS`, `HLOOKUP`, `INDEX`, `INDIRECT`, `LOOKUP`, `MATCH`, `OFFSET`, `ROW`, `ROWS`, `VLOOKUP`, `XLOOKUP`

### 文本函数

`CONCAT`, `CONCATENATE`, `EXACT`, `FIND`, `LEFT`, `LEN`, `LOWER`, `MID`, `REPT`, `RIGHT`, `SEARCH`, `SUBSTITUTE`, `T`, `TEXT`, `TEXTAFTER`, `TEXTBEFORE`, `TEXTJOIN`, `TRIM`, `UNICODE`, `UPPER`, `VALUE`, `VALUETOTEXT`

### 信息

`ERROR.TYPE`, `FORMULATEXT`, `ISBLANK`, `ISERR`, `ISERROR`, `ISEVEN`, `ISFORMULA`, `ISLOGICAL`, `ISNA`, `ISNONTEXT`, `ISNUMBER`, `ISODD`, `ISREF`, `ISTEXT`, `NA`, `SHEET`, `TYPE`

### 统计

`AVERAGE`, `AVERAGEA`, `AVERAGEIF`, `AVERAGEIFS`, `COUNT`, `COUNTA`, `COUNTBLANK`, `COUNTIF`, `COUNTIFS`, `GEOMEAN`, `MAX`, `MAXIFS`, `MIN`, `MINIFS`

### 日期与时间

`DATE`, `DAY`, `EDATE`, `EOMONTH`, `MONTH`, `NOW`, `TODAY`, `YEAR`

### 财务

`CUMIPMT`, `CUMPRINC`, `DB`, `DDB`, `DOLLARDE`, `DOLLARFR`, `EFFECT`, `FV`, `IPMT`, `IRR`, `ISPMT`, `MIRR`, `NOMINAL`, `NPER`, `NPV`, `PDURATION`, `PMT`, `PPMT`, `PV`, `RATE`, `RRI`, `SLN`, `SYD`, `TBILLEQ`, `TBILLPRICE`, `TBILLYIELD`, `XIRR`, `XNPV`

### 工程

`BESSELI`, `BESSELJ`, `BESSELK`, `BESSELY`, `BIN2DEC`, `BIN2HEX`, `BIN2OCT`, `BITAND`, `BITLSHIFT`, `BITOR`, `BITRSHIFT`, `BITXOR`, `COMPLEX`, `CONVERT`, `DEC2BIN`, `DEC2HEX`, `DEC2OCT`, `DELTA`, `ERF`, `ERF.PRECISE`, `ERFC`, `ERFC.PRECISE`, `GESTEP`, `HEX2BIN`, `HEX2DEC`, `HEX2OCT`, `IMABS`, `IMAGINARY`, `IMARGUMENT`, `IMCONJUGATE`, `IMCOS`, `IMCOSH`, `IMCOT`, `IMCSC`, `IMCSCH`, `IMDIV`, `IMEXP`, `IMLN`, `IMLOG10`, `IMLOG2`, `IMPOWER`, `IMPRODUCT`, `IMREAL`, `IMSEC`, `IMSECH`, `IMSIN`, `IMSINH`, `IMSQRT`, `IMSUB`, `IMSUM`, `IMTAN`, `OCT2BIN`, `OCT2DEC`, `OCT2HEX`

## 示例

### 求和

```txt
=SUM(B2:D2)
=B2+B3-B4
=SUM(B2:D2)-SUM(B4:D4)
```

### 增长率与百分比

```txt
=(C5-B5)/B5
=IF(B5=0, 0, (C5-B5)/B5)
=ROUND((C5-B5)/B5, 4)
```

通过 `0.00%` 等单元格 `num_fmt` 将结果显示为百分比。

### 条件逻辑

```txt
=IF(E5>10000, "On track", "Review")
=IFS(E5>10000, "High", E5>5000, "Medium", TRUE, "Low")
=IFERROR(B5/B4, 0)
```

### 日期

```txt
=TODAY()
=DATE(2026, 6, 15)
=YEAR(TODAY())
=MONTH(TODAY())
```

### 文本

```txt
=CONCAT(A2, " - ", B2)
=UPPER(A2)
=TRIM(A2)
=TEXT(B2, "$#,##0.00")
```

### 查找

```txt
=INDEX(B2:E10, 3, 2)
=MATCH("Revenue", A2:A20, 0)
=VLOOKUP("Revenue", A2:E20, 5, FALSE)
=XLOOKUP("Revenue", A2:A20, E2:E20)
```

### 跨表模型

```txt
=[[newsletter-revenue]].E5
=SUM(B2:D2)+[[sponsorship-pipeline]].E12
=IF([[business-plan]].$E$12>0, [[business-plan]].$E$12, 0)
=[[launch-brief]].2
```

## IronCalc 函数分类

下列上游文档提供详细语法与示例。它们可能包含 Ink 内置 IronCalc 版本尚未提供的新函数。

| 分类 | 文档 |
| --- | --- |
| 查找与引用 | [IronCalc 查找与引用](https://docs.ironcalc.com/functions/lookup-and-reference.html) |
| 财务 | [IronCalc 财务](https://docs.ironcalc.com/functions/financial.html) |
| 工程 | [IronCalc 工程](https://docs.ironcalc.com/functions/engineering.html) |
| 数据库 | [IronCalc 数据库](https://docs.ironcalc.com/functions/database.html) |
| 统计 | [IronCalc 统计](https://docs.ironcalc.com/functions/statistical.html) |
| 文本 | [IronCalc 文本](https://docs.ironcalc.com/functions/text.html) |
| 数学与三角函数 | [IronCalc 数学与三角函数](https://docs.ironcalc.com/functions/math-and-trigonometry.html) |
| 逻辑 | [IronCalc 逻辑](https://docs.ironcalc.com/functions/logical.html) |
| 日期与时间 | [IronCalc 日期与时间](https://docs.ironcalc.com/functions/date-and-time.html) |
| 信息 | [IronCalc 信息](https://docs.ironcalc.com/functions/information.html) |

另见[值类型](https://docs.ironcalc.com/features/value-types.html)、[错误类型](https://docs.ironcalc.com/features/error-types.html)、[可选参数](https://docs.ironcalc.com/features/optional-arguments.html)和[值格式](https://docs.ironcalc.com/features/formatting-values.html)。

上游限制见[尚未支持的功能](https://docs.ironcalc.com/features/unsupported-features.html)。
