# Platform Targets

Source: reference/supported-platforms.md
URL: /reference/supported-platforms

# Platform Targets

Ink is built with Tauri. The repository includes desktop targets for macOS, Windows and Linux, but public Ink installers and an official download service are not configured. A build target is not evidence of a published or fully validated release.

| Target | Current status |
| --- | --- |
| macOS | Main local development environment; source builds use the Ink application identity. |
| Windows | Retained desktop build target; packaging and native behavior need validation for each release. |
| Linux | Retained desktop build target; system dependencies and WebKitGTK behavior vary by distribution. |
| iOS / iPad | Retained development target, minimum iOS 15; requires Apple tooling and device/simulator validation. It is not a public mobile release. |

See [Install Ink](/start/install) for source-build instructions. Desktop Git/CLI-agent workflows should not be assumed available on mobile.

For a platform issue, include the build revision, OS version, CPU architecture, steps to reproduce and whether the folder uses Git. Remove private document contents and credentials from diagnostics.