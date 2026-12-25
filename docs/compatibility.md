# Windows Desktop compatibility

**v0.1.0-preview.9** is an independent source reference for Windows x64 Desktop `26.1218.6710.0`. The patched native base is Codex `0.180.0`. The installed reference CLI identified itself as `0.180.0-alpha.5.1`. The versions serve different roles. Treat any other Desktop package or binary as unqualified. Keep the standard launcher if Local Work is essential.

## Desktop contract

The [source lock](../patches/codex/upstream.lock.json) and [reference exports](../patches/codex/desktop-26.1218.6710.0.protocol.json) bind the source and protocol. Each local build must pass a fresh comparison against the installed CLI. The stock profiles contain 335 stable and 501 experimental schemas. Each comparison admits one new notification (`turn/reasoningEffort/updated`) and three related aggregate changes. Any other difference blocks qualification.

The launcher verifies the registered package, paths and hashes. The expected model chain is Desktop → NodeService → Ares `codex.exe app-server` in the same session. A direct-child model backend is diagnostic only. The startup check rejects a replacement chain, ambiguous executors, and mismatched identities. If Local Work was initially absent, a newly observed official executor must pass path and hash checks and retain its process identity through one extra observation. A subsequent PID, creation time or session change fails the check. An absent executor gives no evidence about remote commands.

## Local Work on the same PC

Ares sets `CODEX_CLI_PATH` for the model backend and overwrites `CODEX_TPP_LOCAL_EXECUTOR_CLI_PATH` with the verified installed `codex.exe` for Desktop's direct `exec-server` child. A missing or changed stock CLI blocks launch. Neither override is forwarded to Luna.

On 6710 a nonempty CLI override suppresses Registered Core initialization. Desktop clears `CODEX_WINDOWS_REGISTERED_CORE` and `CODEX_WINDOWS_SANDBOX_PACKAGE_FAMILY`. The stock executor path cannot restore that state. Status reports `registeredCoreSuppressedByCliOverride=true`. If a registered installation owns the sandbox accounts, the legacy provisioning path can refuse reprovisioning. See [openai/codex#60582](https://github.com/openai/codex/issues/60582).

An earlier Desktop 26.1120.6357.0 launch used the Ares executable for both roles and failed before remote PowerShell started. On 6710 the two executable identities were correct. A local Ares shell worked. Dot returned remote PowerShell output, including version 7.7.0, with a partly unreadable path. Neither the returned shell IDs nor the Desktop logs tied that command to the observed executor. No ownership error was seen in that trial. Reprovisioning and end-to-end remote execution remain unqualified.

## Model and recovery boundaries

A catalog entry depends on provider access. Standard model selections bypass Luna. Follow-up requests worked on all four aliases. First turns delivered by `codex_app::create_thread` fell back to native High. Stop, `/compact` and mid-turn manual changes were not retested on this build. See [measured results](validation.md).

The public launcher does not ship the operator's separate launch mutex, offline database capture, WAL recovery or restart orchestration. Avoid concurrent starts. Preserve existing recovery points. See [return to standard Codex](build.md#update-recovery-and-removal).
