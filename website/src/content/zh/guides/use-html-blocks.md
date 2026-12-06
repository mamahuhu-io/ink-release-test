# 使用 HTML 块

HTML 块把围栏中的 `html` 代码渲染为文档内的沙箱预览，适合本地仪表盘、报告片段、小型自定义布局和需要以 Markdown 保留的展示内容。

## 创建 HTML 块

通过斜杠菜单插入 HTML 块，或在源码模式编写 `html` 围栏：

````md
```html height="360"
<style>
  .metric { font-weight: 700; }
</style>

<section>
  <h2>Project status</h2>
  <p class="metric">{{status}}</p>
</section>
```
````

`height` 属性控制预览高度，也可以在富文本编辑器中拖动调整大小。源码编辑在源码模式完成，富文本预览保持只读。

## 加入实时文档值

HTML 源码可在 `{{...}}` 中使用文档表达式。Ink 先解析表达式，再净化并渲染 HTML。

```html
<p>Status: {{status}}</p>
<p>Published: {{formatDate(publish_date, "long")}}</p>
<p>Owner: {{[[project-alpha]].owner}}</p>
<p>Budget: {{formatCurrency([[project-budget]].B2, "USD", 0)}}</p>
<p>Summary line: {{[[launch-brief]].2}}</p>
```

直接使用 `{{status}}` 等当前文档属性，或通过 `{{this.status}}` 明确指定。使用 `[[note]].property`、`[[note]].A1` 或 `[[note]].2` 读取其他文档的属性、表格单元格或原始正文行。

完整语法与格式辅助函数见[文档表达式](/reference/document-expressions)。

## 设置预览样式

支持内联 `style` 和 `<style>` 标签。Ink 将净化后的样式块放入 iframe 的 head，使 CSS 作用于整个预览。

远程加载会被阻止。外部样式表、CSS `@import`、CSS `url(...)`、远程脚本、嵌套框架、worker、表单和网络请求会被移除或由沙箱阻止。

## 运行本地脚本

默认禁止脚本。只有需要在本地通过 DOM 渲染时，才明确启用不透明来源的脚本沙箱：

````md
```html height="520" scripts="sandboxed"
<div id="notes"></div>

<script type="application/json" id="notes-data">
{{json([[essay]].has_notes)}}
</script>

<script>
  const notes = JSON.parse(document.getElementById("notes-data").textContent || "[]");
  const list = document.createElement("ul");

  for (const note of notes) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = note.deepLink || "#";
    link.textContent = note.title;
    item.append(link);
    list.append(item);
  }

  document.getElementById("notes").replaceChildren(list);
</script>
```
````

`json(...)` 返回经过安全转义的 JSON。值是双链或双链关系列表时，Ink 会补充 `title`、`status`、`path`、`target`、`raw` 和 `deepLink` 等文档信息。

脚本沙箱仍受限制：可使用预览内的标准 DOM API，但不能访问父级 Ink 窗口、Tauri API、同源存储、远程网络数据、外部脚本文件、worker、表单或嵌套框架。

## 故障排查

`{{...}}` 仍然可见时，说明 Ink 无法解析或求值。检查文档目标、属性名、函数参数，以及引用是否存在歧义。

脚本没有运行时，确认围栏带有 `scripts="sandboxed"` 且脚本为内联。外部 `src` 脚本不受支持。

样式未生效时，将 CSS 放入 `<style>` 或内联 `style`，不要使用远程 CSS 导入或 `url(...)` 资源。
