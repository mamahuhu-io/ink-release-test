# 文件布局

使用普通文件夹和 Markdown 文件即可开始写作，不需要特殊目录、类型定义或已保存视图文件。

```text
writing/
  draft.md
  projects/
    design.md
    review.md
  attachments/
    diagram.png
    reference.pdf
```

文件侧栏同时显示嵌套文件夹和文件。文件名与相对链接应在 Ink 以外也能理解和使用。

## 附件

编辑器导入的图片以文件保存，并从 Markdown 引用。移动或分享文件夹时，请把链接附件与文档一起带走。受支持媒体可以预览，其他文件可通过系统应用打开。

## 已有元数据

原有 YAML 会保留在文档中。Ink 不要求 `type`、`belongs_to`、类型定义文档或 `views/` 目录。参考旧知识库教程前，先阅读[已有文档](/reference/existing-documents)。

## 本地设置与 Git

窗口、会话偏好和自定义主题属于当前安装。`.git/` 保存仓库元数据，不是文档文件夹。Git 可选；打开的文件夹也可以位于更大的仓库中。仓库操作范围见 [Git](/concepts/git)。
