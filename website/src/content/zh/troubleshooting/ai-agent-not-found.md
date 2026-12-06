# 找不到 AI 代理

Ink 只能启动已安装且能够发现的本地 CLI 代理。

## 常见表现

- AI 面板提示没有受支持的代理。
- Claude Code 或其他代理在某个 shell 中正常，但在 Ink 中不可用。

## 检查步骤

打开终端，直接运行代理命令。例如 Claude Code：

```bash
claude --version
```

命令失败时，先安装或修复代理。

## 路径问题

桌面应用继承的 `PATH` 可能与交互式 shell 不同。Ink 会检查常见安装位置，但 shell 配置仍可能存在差异。优先安装在标准位置，或确保登录 shell 可以找到 CLI 工具。
