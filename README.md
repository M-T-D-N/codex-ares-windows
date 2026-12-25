# Codex Ares for Windows · v0.1.0-preview.9

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md)

**Final independent source reference with limited compatibility. No executables are included.**

Preview.9 fixes source restoration on GitHub-hosted `windows-2022` runners and shortens the CI Cargo path. The preview.8 runtime and limitations are unchanged.

Windows x64 · Codex Desktop `26.1218.6710.0` · Codex `0.180.0`

Ares keeps your selected Main model and lets Luna High recommend reasoning effort before each eligible generation in the same turn. If your provider offers the base model and Luna, choose an alias in the conversation’s model picker and select a starting effort.

- **Astra 6.3-Ares**
- **Astra 6.2-Ares**
- **Sol 6.2-Ares**
- **Terra 6.1-Ares**

Ordinary models bypass the Ares evaluator. Two standard `gpt-6.3-astra` replies produced zero Ares events. Luna can send task context to the provider and incur extra usage. Quality gains and token savings have not been established.

**Live results on 6710.** All four aliases returned replies with Luna High on follow-up turns. Astra 6.2 changed from `high → medium` across a 66.6-second Windows tool call. On Astra 6.3 the first generation changed from a `medium` checkpoint to `xhigh` and the next stayed at `xhigh`. The final launcher correction was checked against the running session without another restart.

**Known limits.** The first `codex_app::create_thread` turn fell back to native High on all four aliases (`required_evidence_missing`). This observation concerns app-delivered tasks. Stop, `/compact` and manual changes during a turn were not requalified on 6710. An initial `xhigh` choice was revised to `medium`.

**Local Work.** Ares sets `CODEX_TPP_LOCAL_EXECUTOR_CLI_PATH` to the verified official CLI. The backend override `CODEX_CLI_PATH` still suppresses Registered Core ([openai/codex#60582](https://github.com/openai/codex/issues/60582)). Remote PowerShell returned output, but we could not tie the command to that executor. Use standard Codex if you depend on Local Work.

The ZIP can rebuild the reference with external dependencies and a matching Desktop installation. It contains no private restart helpers, database backups or account data.

## Build and run

Use a fresh short directory, 32 GiB of free disk, Git, Node.js 22+ with npm, Visual Studio x64 C++ tools and rustup for Rust/Cargo 1.99.1. Use a dedicated absolute `CARGO_HOME` of 11 characters or fewer for V8. Run in a new PowerShell session from the extracted folder. Stop on any failure.

```powershell
$env:CARGO_HOME = Read-Host "Short absolute path for a new Ares Cargo cache"
$env:CARGO_INCREMENTAL = "0"
.\scripts\setup.ps1
.\scripts\doctor.ps1 --require-bundle
.\scripts\start.ps1 -PreflightOnly
```

Require `DESKTOP_CONTRACT_VERIFIED`, a verified bundle and successful preflight. Finish active work and quit Desktop normally. Run `.\scripts\start.ps1`, then `.\scripts\status.ps1` to check the live backend.

## Restore, return to Codex or remove

Rebuild in a separate folder from the verified ZIP. Keep recovery points until the new installation works. To revert, quit normally and launch standard Codex without Ares overrides. Check your conversations, restore any custom shortcut and remove only Ares-owned folders and caches. Keep Codex home, authentication, databases and shared tools.

Development ended with preview.6. Preview.7 corrected runtime behavior. Preview.8 records the final compatibility work. No future version support or security updates are planned. Most downstream work was produced with OpenAI Codex.

[Build](docs/build.md) · [Compatibility](docs/compatibility.md) · [Validation](docs/validation.md) · [Privacy](docs/privacy.md) · [License](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
