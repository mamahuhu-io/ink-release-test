# 文档表达式

文档表达式让渲染内容读取 Ink 文档中的值。`{{...}}` 模板目前用于 HTML 块。表格公式在 `=` 公式内使用相同的 `[[note]].field` 引用形式，但计算仍使用 IronCalc 函数。

## 引用语法

| 表达式 | 结果 |
| --- | --- |
| `{{status}}` | 当前文档属性。 |
| `{{this.status}}` | 显式指定 `this` 的当前文档属性。 |
| `{{[[project-alpha]].status}}` | 另一篇文档的标量属性。 |
| `{{[[device]].power.watts}}` | 嵌套 frontmatter 标量路径。 |
| `{{[[essay]].has_notes}}` | 关系或数组属性，以逗号分隔文本显示。 |
| `{{[[essay]].title}}` | 被引用文档的标题。 |
| `{{[[budget]].B5}}` | 表格文档的一个单元格。 |
| `{{[[brief]].2}}` | 另一篇文档的第二行原始正文。 |

双链目标按普通 Ink 链接解析，可以使用无歧义的文件名、路径或文档标题。

行号从 1 开始，不包含 YAML frontmatter。`[[note]].A1` 表示网格或单元格访问，可能拆分逗号分隔的内容；`[[note]].1` 表示完整首行正文，并将逗号保留为文本。

## 值

属性可解析为字符串、数字、布尔值、`null`，或由字符串、数字、布尔值组成的数组。数组默认显示为逗号分隔文本，除非传入 `json(...)`。

无法解析的表达式会以转义占位符保留，例如 `{{missing_property}}`，让错误清晰可见，而不是静默显示错误数据。

表达式默认将输出作为文本转义。`<strong>Draft</strong>` 这样的属性值会显示为文字，不作为 HTML 执行。

## 格式辅助函数

| 函数 | 示例 |
| --- | --- |
| `upper(value)` | `{{upper(status)}}` |
| `lower(value)` | `{{lower(status)}}` |
| `title(value)` | `{{title(status)}}` |
| `trim(value)` | `{{trim(name)}}` |
| `truncate(value, length, suffix?)` | `{{truncate(summary, 120)}}` |
| `replace(value, from, to)` | `{{replace(status, "_", " ")}}` |
| `round(value, digits?)` | `{{round(score, 1)}}` |
| `formatNumber(value, digits?)` | `{{formatNumber(revenue, 0)}}` |
| `formatPercent(value, digits?)` | `{{formatPercent(conversion_rate, 1)}}` |
| `formatCurrency(value, currency, digits?)` | `{{formatCurrency(amount, "USD", 0)}}` |
| `formatDate(value, format?)` | `{{formatDate(publish_date, "long")}}` |
| `default(value, fallback)` | `{{default(status, "Draft")}}` |
| `isEmpty(value)` | `{{isEmpty(owner)}}` |
| `json(value)` | `{{json([[essay]].has_notes)}}` |

`formatDate` 支持 `short`、`medium`、`long` 和 `YYYY-MM-DD`。可用时使用应用当前语言区域进行格式化。

唯一的运算符是拼接文本的 `+`：

```html
<p>{{first_name + " " + last_name}}</p>
```

文档表达式不执行任意 JavaScript，不支持循环、修改数据、自定义函数、原始 HTML 插值或远程数据访问。

## 结构化 JSON

HTML 块脚本需要数据而非已渲染文本时，使用 `json(...)`：

```html
<script type="application/json" id="notes-data">
{{json([[essay]].has_notes)}}
</script>
```

标量返回对应 JSON 表示。双链或由双链构成的关系数组返回文档摘要对象：

```json
{
  "title": "Acceleration whiplash",
  "target": "acceleration-whiplash",
  "path": "/documents/acceleration-whiplash.md",
  "status": "Evergreened",
  "raw": "[[acceleration-whiplash]]",
  "deepLink": "ink://documents/acceleration-whiplash.md"
}
```

JSON 经过转义，不能关闭外层 script 标签。将其放在不可执行的 script 标签内，再从带有 `scripts="sandboxed"` 的 HTML 块中解析，以便用标准 DOM API 构建内容。

## 与表格公式一致的引用

同样的目标形式也能用于表格公式：

```txt
=[[newsletter-revenue]].B5
=[[project-alpha]].status
=[[launch-brief]].2
```

表格专用语法与 IronCalc 行为见[电子表格公式](/reference/spreadsheet-functions)。
