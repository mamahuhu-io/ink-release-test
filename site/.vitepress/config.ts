import process from "node:process";
import { defineConfig } from "vitepress";

const base = process.env.VITEPRESS_BASE ?? "/";

export default defineConfig({
  title: "Ink",
  description:
    "Ink is a local-first Markdown document editor with optional AI assistance.",
  base,
  vite: {
    optimizeDeps: {
      esbuildOptions: {
        target: "esnext",
      },
    },
    build: {
      target: "esnext",
    },
  },
  ignoreDeadLinks: [/^\/download\/?(?:index)?$/, /^\/releases\/?(?:index)?$/],
  cleanUrls: true,
  head: [
    ["link", { rel: "icon", type: "image/png", href: `${base}landing/favicon.png` }],
    ["meta", { property: "og:title", content: "Ink" }],
    [
      "meta",
      {
        property: "og:description",
        content:
          "A local Markdown document editor with files, folders, Git and optional AI.",
      },
    ],

  ],
  themeConfig: {
    logo: { src: "/landing/ink-icon.png", alt: "Ink" },
    nav: [
      { text: "Start", link: "/start/install" },
      { text: "Concepts", link: "/concepts/files-and-folders" },
      { text: "Guides", link: "/guides/create-document" },
      { text: "Downloads", link: "/download/", target: "_self", noIcon: true },
    ],
    search: {
      provider: "local",
    },
    sidebar: [
      {
        text: "Start Here",
        items: [
          { text: "Install Ink", link: "/start/install" },
          { text: "First Launch", link: "/start/first-launch" },
          { text: "Example Documents", link: "/start/example-documents" },
          { text: "Open Files And Folders", link: "/start/open-files-and-folders" },
        ],
      },
      {
        text: "Concepts",
        items: [
          { text: "Files And Folders", link: "/concepts/files-and-folders" },
          { text: "Documents", link: "/concepts/documents" },
          { text: "Editor", link: "/concepts/editor" },
          { text: "Spreadsheets", link: "/concepts/spreadsheets" },
          { text: "Files And Media", link: "/concepts/files-and-media" },
          { text: "Git", link: "/concepts/git" },
          { text: "AI", link: "/concepts/ai" },
        ],
      },
      {
        text: "Guides",
        items: [
          { text: "Create A Document", link: "/guides/create-document" },
          { text: "Link Documents", link: "/guides/link-documents" },
          { text: "Use The Rich Editor", link: "/guides/use-rich-editor" },
          { text: "Use HTML Blocks", link: "/guides/use-html-blocks" },
          { text: "Use Spreadsheets", link: "/guides/use-spreadsheets" },
          { text: "Connect A Git Remote", link: "/guides/connect-a-git-remote" },
          { text: "Manage Git", link: "/guides/commit-and-push" },
          { text: "Use The AI", link: "/guides/use-ai-panel" },
          { text: "Configure AI Models", link: "/guides/configure-ai-models" },
          { text: "Use The Table Of Contents", link: "/guides/use-table-of-contents" },
          { text: "Use Media Previews", link: "/guides/use-media-previews" },
          { text: "Manage Display Preferences", link: "/guides/manage-display-preferences" },
          { text: "Use The Command Palette", link: "/guides/use-command-palette" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "Supported Platforms", link: "/reference/supported-platforms" },
          { text: "File Layout", link: "/reference/file-layout" },
          { text: "Frontmatter Fields", link: "/reference/frontmatter-fields" },
          { text: "Document Expressions", link: "/reference/document-expressions" },
          { text: "Spreadsheet File Format", link: "/reference/spreadsheet-format" },
          { text: "Spreadsheet Formulas", link: "/reference/spreadsheet-functions" },
          { text: "Keyboard Shortcuts", link: "/reference/keyboard-shortcuts" },
          { text: "Release Channels", link: "/reference/release-channels" },
          { text: "Contribute", link: "/reference/contribute" },
          { text: "Existing Documents", link: "/reference/existing-documents" },
          { text: "Docs Maintenance", link: "/reference/docs-maintenance" },
        ],
      },
      {
        text: "Troubleshooting",
        items: [
          { text: "File Or Folder Not Loading", link: "/troubleshooting/file-or-folder-not-loading" },
          { text: "Git Authentication", link: "/troubleshooting/git-auth" },
          { text: "AI Agent Not Found", link: "/troubleshooting/ai-agent-not-found" },
          { text: "Model Provider Connection", link: "/troubleshooting/model-provider-connection" },
          { text: "Sync Conflicts", link: "/troubleshooting/sync-conflicts" },
        ],
      },
    ],
    footer: {
      message: "Free and open source. Local-first, Git-first, and Markdown-based.",
      copyright:
        "Ink derives from Tolaria. Source code: AGPL-3.0-or-later.",
    },
  },
});
