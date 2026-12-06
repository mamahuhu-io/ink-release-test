# Install Ink

Source: start/install.md
URL: /start/install

# Install Ink

Ink is currently available as a local source build. Public Ink downloads and package-manager distribution have not been configured.

## Run from source

Install the project prerequisites, then run:

```sh
pnpm install
pnpm tauri dev
```

For a local macOS application bundle:

```sh
pnpm tauri build --debug --bundles app
```

Ink uses application identifier `io.mamahuhu.ink`. Development builds use `io.mamahuhu.ink.dev` and separate settings.

## First launch

Open a document or folder from the welcome screen. Ink does not import Tolaria/Laputa settings, credentials or session state. Your existing Markdown files can be opened directly.

See [First Launch](/start/first-launch) for the document workflow.