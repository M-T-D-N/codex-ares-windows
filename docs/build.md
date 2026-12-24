# Build, update and recover Ares on Windows

## Reconstruct the source

The [source lock](../patches/codex/upstream.lock.json) pins the [Codex 0.180.0 source](https://github.com/openai/codex/tree/cc8ab2ea5654c15673ca3095fee461c88429a0c3), archive and Cargo checksums. Restoration applies the [Ares patch](../patches/codex/PATCH_MAP.md), restores 81 deployed SQL byte sequences, and checks file content and Git modes. Choose an empty destination. Use the following commands only for a separate source check with an existing archive.

```powershell
.\scripts\setup.ps1 -RestoreOnly -Archive .\build\codex-base.tar.gz -SourceDir .\build\source
node scripts/verify-native-source.mjs .\build\source
```

## Build and check the installed Desktop

Use Windows x64, Git, Node 22+ with npm, Visual Studio x64 C++ tools, and the locked Rust and Cargo 1.99.1 toolchain. The build uses the default Windows host, dev profile, two Cargo jobs and disabled incremental compilation. The V8 release is 152.2.0. The build wrapper verifies the source before and after compilation, then records hashes for the CLI and its four companions.

Keep both paths short. A deep Cargo cache can fail while Git checks out the V8 libc++ tests, even with a prebuilt V8 library. Use a short project-owned CARGO_HOME and the exact Rust 1.99.1 toolchain in the shell. If the compiler differs, setup needs rustup and installs the pinned compiler in the checkout. Online setup contacts the upstream sources and package registries. The offline flag on build-native only controls native dependencies.

For a new checkout use `npm run setup`. It creates project-local tool and dependency caches as needed. For a retry with an already verified source tree and existing offline Cargo and V8 inputs, use the following sequence from the project directory in an x64 developer shell.

```powershell
.\scripts\build-native.ps1 -SourceDir .\build\source -TargetDir .\build\target -Offline -IncludeCompanions -SkipBundle
node scripts/bundle.mjs --target .\build\target
.\scripts\verify-desktop-protocol.ps1 -SourceDir .\build\source
.\scripts\doctor.ps1
.\scripts\start.ps1 -PreflightOnly
```

Use a separate checkout for a successor so the accepted bundle and its proof remain available. Doctor can also inspect source alone. For a runnable installation, check that the bundle exists, its five hashes match and a fresh Desktop protocol proof passes. The contract comparison accepts the specific Ares effort notification and checks the rest of both stable and experimental exports against the pinned Desktop. [Compatibility](compatibility.md)

## Run source tests

Install the locked Node dependency with `npm ci --ignore-scripts --no-audit --no-fund`, then run `npm test`. The Windows process tests require Windows PowerShell, PowerShell 7 and Python. CI sets `ARES_TEST_PYTHON` to the Python executable and `ARES_TEST_TEMP`, `TEMP`, `TMP`, and `TMPDIR` to a writable test directory. These fixtures use synthetic inputs.

## Update, recovery and removal

If this PC serves remote Local Work commands, keep the standard Desktop launcher in use and defer the switch. [Windows compatibility](compatibility.md) describes the executor failure and the conditions for retesting.

Prepare a new version in its own folder. Keep the working version, its local bundle and any private recovery point until the new version passes preflight and a real Desktop turn. Before switching, finish other work and use Desktop's normal Quit action. Run the chosen checkout's `scripts/start.ps1`, then `scripts/status.ps1` to identify the live backend.

If startup fails, keep the error and receipt. After confirming the new instance has exited, use the previously verified launcher if it supports the installed Desktop, or open the standard Codex application. An older checkout can support a different Desktop version. To remove Ares, quit its running instance, restore any shortcut you configured, and remove only its checkout and local build caches once you have retained the needed diagnostics. Keep Codex home, accounts, conversation databases and recovery points separate.
