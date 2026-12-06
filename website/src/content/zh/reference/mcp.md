# MCP 工具与权限

## 当前工具清单

Ink 当前服务提供以下工具。名称和参数可能随应用演进，应检查已安装服务实际提供的工具，不要依赖客户端的旧缓存。

| 工具 | 用途与边界 |
| --- | --- |
| `search_documents` | 在可读授权内搜索标题和正文，返回匹配路径与摘要。 |
| `get_document_context` | 查看授权上下文、文档数量和范围内的目录指引。 |
| `list_document_roots` | 列出本次会话启动时确定的规范化文件或目录读取授权。 |
| `get_document` | 读取文档内容、frontmatter 和修改时间。 |
| `create_document` | 在可写授权内创建 Markdown 文档，不覆盖已有文件。 |
| `update_document` | 替换已有文档的完整内容，可附带修改时间保护。 |
| `append_to_document` | 向已有文档追加内容。 |
| `register_folder` | 将已授权文件夹加入最近位置，不扩大授权。 |
| `clone_repository` | 克隆到已授权且尚不存在的可写目标，按需依赖 Git 和网络访问。 |
| `open_document` | 请求 Ink 在标签页打开已授权文档。 |
| `highlight_editor` | 请求临时高亮支持的 Ink 界面区域。 |
| `refresh_documents` | 请求 Ink 刷新文档。 |

最后三项是界面请求，需要桌面桥接正常才能观察到效果。写入操作也会发送文件变化通知，创建操作会请求打开新文稿。磁盘操作成功本身不代表界面通知已经送达。

## 读取与写入授权

每个服务在启动时确定规范化的读写授权，可写根必须位于可读根内。只读授权允许读取，不允许写入文稿。普通连接对话框生成的是目录读写授权，不是只读开关界面。

生成配置通过 `INK_ALLOWED_ROOTS` 声明读取路径，通过 `INK_WRITABLE_ROOTS` 声明写入路径，`INK_DOCUMENT_ROOT_PATH` 仅提供上下文。上下文本身不授予访问权。精确文件授权不包括相邻文件或父目录指引。最近文件夹记录、注册已授权文件夹和切换当前文件夹都不会扩大运行中服务的授权。范围变化时，应重新配置并重启外部服务。

这些检查约束 Ink MCP 工具，不限制外部客户端自己的文件工具、shell、提供商策略或操作系统权限。较窄的 MCP 授权不是整个 AI 进程的沙箱。外部模型提供商可能收到工具辅助对话使用的内容。

## 更稳妥地更新文档

替换内容前，先使用 `get_document` 读取。将返回的 `mtimeMs` 作为 `update_document` 的 `expectedMtime`，如果文件已经变化，更新会失败，避免直接覆盖新版本。此保护是可选参数，不是自动加锁或合并系统。

更新会替换提供的完整内容，包括 frontmatter 与正文，请保留需要保留的部分。只增加记录时可使用 `append_to_document`，新文件使用 `create_document`。当前清单不提供删除、任意 shell 执行、Git 提交或 Git 推送工具。克隆属于单独的可联网操作。

## 运行时与界面范围

这套集成以本地桌面 MCP 子进程运行，stdio 承载客户端工具调用，桌面桥接传递界面通知。它不是公开 Web API，也不是移动端 Node 服务。需要界面联动时，请保持 Ink 打开并使文档界面可用。

配置对话框会根据当前安装生成运行时、服务路径及客户端配置。标准 `mcpServers` JSON 与 OpenCode 的顶层 `mcp` 格式不同。请使用[连接指南](/docs/guides/connect-external-ai/)，不要照搬其他设备的路径。失败处理见[MCP 排错](/docs/troubleshooting/mcp-connection/)。
