# Codex Ares for Windows

**0.1.0-preview.7 is a maintenance correction to the final source preview.** It protects long turns while Main runs tools and honors manual effort when Luna is unavailable. Install it in a separate directory and rebuild. The [live Desktop results](docs/validation.md) apply to preview.6. The correction has local tests with a simulated provider. Development remains closed.

This version targets one Windows Desktop package. Future Codex updates may stop Ares from starting. Use the standard Codex launcher if you update Desktop. There are no planned compatibility or security updates.

Ares adds adaptive reasoning effort to four choices in Codex Desktop on Windows. Select **Astra 6.3-Ares**, **Astra 6.2-Ares**, **Sol 6.2-Ares** or **Terra 6.1-Ares** when your provider offers the corresponding base model and the Luna High evaluator. Each choice keeps the selected Main model. Before an eligible generation, Luna can recommend a supported effort. An accepted manual effort change takes precedence over a late recommendation.

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

**If you use Local Work to run PowerShell on this PC, keep using the standard Desktop launcher.** An earlier Ares launch on Desktop 26.1120.6357.0 also selected the Ares CLI for Local Work, and a remote command failed before PowerShell started. The preflight below checks the model backend. See [Windows compatibility](docs/compatibility.md) before switching.

## Install and start

This source preview targets **Codex Desktop 26.1218.5643.0 x64** and native **0.180.0**. Use Windows x64, Git, Node 22 or later with npm, and the x64 Visual Studio C++ tools. The build uses pinned Rust and Cargo 1.99.1. Use a short checkout and Cargo cache path as described in the [build guide](docs/build.md). From the extracted project directory, run these commands in PowerShell.

```powershell
npm run setup
.\scripts\doctor.ps1
.\scripts\start.ps1 -PreflightOnly
```

Setup restores and checks the source, builds the CLI and four companion executables, creates the local bundle and verifies its protocol against the installed Desktop. After those checks pass, finish other Codex work and quit Desktop normally. Start Ares with `.\scripts\start.ps1`. Use `.\scripts\status.ps1` to check which backend the open Desktop actually uses. See the [build, update and recovery guide](docs/build.md) for offline inputs and removal.

## Select Ares in a conversation

Open the model picker in the conversation you want to use. Choose a name ending in `-Ares`, such as **Astra 6.3-Ares**, then select a starting effort such as **Medium**. The ordinary Astra 6.3 entry runs without Luna. If the alias is missing, check the backend with `.\scripts\status.ps1` and review [compatibility](docs/compatibility.md) before sending a test message.

## What the checks cover

The [source lock](patches/codex/upstream.lock.json) identifies the upstream commit, patch, dependency locks and restored tree. The Windows restore verifies 11,367 regular files and separately checks one materialized link and its Git mode. It preserves the exact deployed bytes of 81 SQL migrations. [Validation](docs/validation.md) identifies which source, binary, Desktop and service paths were exercised.

Main and Luna use your configured provider. Luna evaluation may send task context and consume additional tokens. A completed response or an effort notification does not measure provider-internal reasoning, answer quality or savings. The source distribution excludes built executables, account data, conversations, logs and recovery copies. [Privacy](docs/privacy.md) · [Compatibility](docs/compatibility.md) · [Changes](CHANGELOG.md) · [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

Most downstream work was produced with OpenAI Codex. This is an independent project.
