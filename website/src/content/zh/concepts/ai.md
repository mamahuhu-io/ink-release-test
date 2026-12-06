# AI 工作区

Ink 提供两条 AI 路径：编码代理可以通过工具检查和编辑本地文档；直连模型基于文档上下文，以聊天模式回答问题。

## 编码代理

AI 面板通过统一事件层接收本地 CLI 代理的流式输出。目前包括：

- Claude Code
- Codex
- GitHub Copilot
- OpenCode
- Pi
- Antigravity CLI
- Kiro
- Hermes Agent

Ink 检测本机已安装的代理。每个代理仍负责自己的身份验证、可用工具与运行行为。

编码代理提供以下模式：

- **安全（Safe）**：使用所选代理支持的工具限制。
- **高级用户（Power User）**：对支持 shell 的代理可以允许本地 shell 命令；实际访问能力由 CLI 和操作系统决定。

## 代理模型

能提供可靠模型目录的代理，可在 AI 面板显示模型选择器。Ink 当前能够发现 Codex 模型，并提供 Claude Code 文档中的模型别名；其他代理继续使用自己的默认模型。

模型偏好按代理分别保存在当前设备。切换代理会恢复该代理上次的选择；选择**代理默认（Agent default）**时，由 CLI 决定模型。

## 直连模型

直连模型在聊天模式中工作，接收文档上下文和对话历史，但不获得写文件工具或 shell 权限。

支持的提供商形式包括：

- 通过 Ollama 或 LM Studio 使用的本地模型。
- OpenAI、Anthropic、Gemini、OpenRouter 等托管服务。
- 自定义 OpenAI 兼容端点。

## 外部 MCP 连接

Ink 也提供桌面 MCP 服务，让外部 AI 工具操作明确授权的文档。这与在 Ink 内聊天是不同路径：不会因为 MCP 可用，就给直连模型聊天附加文件写入工具。

当前文档工具包括 `search_documents`、`get_document`、`create_document`、`update_document`、`append_to_document`。`update_document` 接受 `get_document` 返回的可选 `expectedMtime`，在文件已被磁盘上的其他更改修改后拒绝更新。这只检查磁盘变化，不保证可以安全覆盖编辑器中尚未保存的缓冲内容。`open_document` 等界面操作需要 Ink 桌面界面桥接可用。

配置流程可为 Claude Code、Antigravity CLI、Cursor、通用 MCP 配置路径写入 Ink 条目，并支持 OpenCode 的独立配置格式。其他兼容客户端可能需要手动设置。应使用 Ink 实际生成的配置，而不是网站上的固定示例。确认连接才会写入第三方配置；直接关闭对话框不会修改配置。

MCP 读取授权和写入授权相互独立，在服务启动时确定。读取文件或选择文件夹作为 AI 上下文，不会授予写入权限。浏览另一个文件夹不会扩大授权，这些授权也不会将外部代理自身的 shell 变成沙箱。这套本地子进程集成属于桌面能力，不是 iOS/iPad 功能。外部 AI 服务可能接收到请求使用的文档内容；文件保存在本机，不代表所有 AI 处理都留在设备内。

继续阅读[连接外部 AI 工具](/docs/guides/connect-external-ai/)、[工具与权限](/docs/reference/mcp/)和[连接排错](/docs/troubleshooting/mcp-connection/)。

## AI 为什么需要 Git

AI 生成的修改应当可以检查。Git 提供差异、历史、回退，以及建议内容与已提交工作之间的清晰边界。
