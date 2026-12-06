# 安装 Ink

Ink 目前通过本地源码构建使用。公共下载渠道和包管理器分发尚未配置。

## 从源码运行

安装项目所需的开发环境后，运行：

```sh
pnpm install
pnpm tauri dev
```

如需生成本地 macOS 应用包：

```sh
pnpm tauri build --debug --bundles app
```

正式版应用标识为 `io.mamahuhu.ink`。开发版本使用 `io.mamahuhu.ink.dev`，并采用独立设置。

## 首次启动

从欢迎界面打开文档或文件夹。Ink 不会导入 Tolaria/Laputa 的设置、凭据或会话状态，可以直接打开已有的 Markdown 文件。

请继续阅读[首次使用](/start/first-launch)，了解文档工作流程。
