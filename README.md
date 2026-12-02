# Codex Ares for Windows

Ares adds adaptive reasoning effort to three choices in Codex Desktop on Windows. Select **Astra 6.2-Ares**, **Sol 6.2-Ares** or **Terra 6.1-Ares** when your provider offers the corresponding base model and the Luna High evaluator. Each choice keeps the selected Main model. Before an eligible generation, Luna can recommend a supported effort. An accepted manual effort change takes precedence over a late recommendation.

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

**If you use Local Work to run PowerShell on this PC, keep using the standard Desktop launcher.** An Ares launch on the tested Desktop also selected the Ares CLI for Local Work, and a remote command failed before PowerShell started. The preflight below checks the model backend. See [Windows compatibility](docs/compatibility.md) before switching.

## Install and start

This source preview targets **Codex Desktop 26.1120.6357.0 x64** and native **0.171.0-alpha.13.2**. Use Windows x64, Git, Node 22 or later with npm, and the x64 Visual Studio C++ tools. The build uses pinned Rust and Cargo 1.99.1. From the extracted project directory, run these commands in PowerShell.

```powershell
npm run setup
.\scripts\doctor.ps1
.\scripts\start.ps1 -PreflightOnly
```

Setup restores and checks the source, builds the CLI and four companion executables, creates the local bundle and verifies its protocol against the installed Desktop. After those checks pass, finish other Codex work and quit Desktop normally. Start Ares with `.\scripts\start.ps1`. Use `.\scripts\status.ps1` to check which backend the open Desktop actually uses. See the [build, update and recovery guide](docs/build.md) for offline inputs and removal.

## What the checks cover

The [source lock](patches/codex/upstream.lock.json) identifies the upstream commit, patch, dependency locks and restored tree. The Windows restore verifies 10,470 regular files and separately checks one materialized link and its Git mode. It preserves the exact deployed bytes of 81 SQL migrations. [Validation](docs/validation.md) identifies which source, binary, Desktop and service paths were exercised.

Main and Luna use your configured provider. Luna evaluation may send task context and consume additional tokens. A completed response or an effort notification does not measure provider-internal reasoning, answer quality or savings. The source distribution excludes built executables, account data, conversations, logs and recovery copies. [Privacy](docs/privacy.md) · [Compatibility](docs/compatibility.md) · [Changes](CHANGELOG.md) · [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

Most downstream work was produced with OpenAI Codex. This project is independently maintained.
