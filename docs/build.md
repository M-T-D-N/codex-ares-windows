# Build and recover v0.1.0-preview.9 on Windows

## Reconstruct the source

Verify the source ZIP before extraction. Compare `Get-FileHash -Algorithm SHA256 .\codex-ares-windows-0.1.0-preview.9-source.zip` with the entry in `SHA256SUMS.txt` from a trusted release. Extract to a new short path. The ZIP contains source and a self-excluding publication manifest. It does not contain a toolchain, upstream archive, compiled bundle or a user profile.

The [source lock](../patches/codex/upstream.lock.json) pins [Codex 0.180.0](https://github.com/openai/codex/tree/cc8ab2ea5654c15673ca3095fee461c88429a0c3), Cargo and npm inputs, rusty_v8 152.2.0 and its archive. Restoration applies the [patch](../patches/codex/PATCH_MAP.md), restores 81 deployed SQL byte sequences, and checks 11,367 regular files plus one materialized Git link and its mode. The 85 migration rows in the live database check count deployed databases separately.

## Build and check the installed Desktop

Use Windows x64 with Desktop `26.1218.6710.0`, Git, Node.js 22+ and npm, x64 MSVC C++ tools, the Windows SDK, CMake and rustup or the locked Rust/Cargo 1.99.1 MSVC toolchain. Online setup needs access to the pinned sources, registries and V8 download. Use a fresh PowerShell session and an empty project-owned Cargo home. Keep the checkout short too.

Budget **32 GiB free**. The measured run used 25.77 GiB allocated and 29.05 GiB logical across the six working directories. File allocation, retained failed attempts and concurrent work can increase this. The build used two jobs, the dev profile and no incremental compilation.

Use an absolute `CARGO_HOME` of **11 characters or fewer**, including drive and separators. The first V8 libc++ failure involved a 206-character suffix. The longest locked checkout suffix takes 248 characters, leaving `260 - 1 - 248 = 11` for the prefix. The guard rejects longer paths on Windows unless `LongPathsEnabled=1`. Even then Git libraries may fail. A short, dedicated drive mapping can help. Keep the mapping available for the whole build.

Run each step from the extracted folder. Stop at the first error.

```powershell
$env:CARGO_HOME = Read-Host "Short absolute path for a new Ares Cargo cache"
$env:RUSTUP_HOME = Join-Path $PWD 'build/rustup'
$env:CARGO_TARGET_DIR = Join-Path $PWD 'build/target'
$env:npm_config_cache = Join-Path $PWD 'build/npm'
$env:CARGO_INCREMENTAL = "0"
$env:CARGO_BUILD_JOBS = "2"
.\scripts\setup.ps1
.\scripts\doctor.ps1 --require-bundle
.\scripts\start.ps1 -PreflightOnly
```

Setup checks the locked compiler before installing one and restores npm dependencies. The full build verifies the source again, bundles the CLI and four companions, then checks both Desktop protocol profiles. Inspect `ares-native-build.json` in the target directory.

| Last stage | What it establishes |
| --- | --- |
| `SOURCE_VERIFIED_ONLY` | `setup.ps1 -RestoreOnly` restored the source. |
| `NATIVE_BUILT_ONLY` | Native compilation finished without a verified bundle. |
| `BUNDLE_VERIFIED_DESKTOP_NOT_RUN` | `setup.ps1 -BuildOnly` skipped Desktop verification. |
| `DESKTOP_CONTRACT_VERIFIED` | The installed Desktop contract passed. |

Require the last state, `postBuild=bundled_contract_verified`, `cargoIncremental=0` and `sourceVerifiedAfterBuild=true`. Doctor must report `bundle=verified` and `codex-cli 0.180.0`. Without `--require-bundle`, `not_built` is a valid source-only result. Preflight must report `preflight_only` and `desktopStarted=false`. None of these checks calls a model.

For a source check only, set the short Cargo home first and use `.\scripts\setup.ps1 -RestoreOnly -Archive .\build\codex-base.tar.gz` with a verified archive and empty source destination. For an offline native retry with prepared source, the exact compiler, npm dependencies and populated Cargo and V8 caches, use `.\scripts\build-native.ps1 -SourceDir .\build\source -TargetDir .\build\target -Offline -IncludeCompanions`. Repeat doctor and preflight. The offline build flag alone cannot supply missing inputs.

## Run source tests

Use Windows PowerShell 5.1, PowerShell 7 and Python. Set `ARES_TEST_PYTHON` to the Python executable. Point `ARES_TEST_TEMP`, `TEMP`, `TMP` and `TMPDIR` at a writable test folder. Run `npm ci --ignore-scripts --no-audit --no-fund` and `npm test`. These are local regressions. The [Windows build workflow](../.github/workflows/build-windows.yml) defaults to 32 GiB workspace free space, 8 GiB visible RAM, two jobs and a 300-minute timeout. Its `BUILD_ONLY_PASS` marker covers the five-file bundle. On the disposable Windows runner, preview.9 creates a short Cargo home named `ares-c` at the root of the checked workspace drive. The report includes it separately from the build directory. Local builds should use a fresh dedicated path. See [validation](validation.md) for the earlier hosted failure.

## Update, recovery and removal

1. Keep the previous checkout, personal data and independent backups until the new installation works. The public package omits private restart and database recovery helpers. A source ZIP alone cannot restore conversations.
2. After preflight, finish other work and quit Desktop normally. Start once with `.\scripts\start.ps1`. Use `.\scripts\status.ps1` to check `modelBackend.identity=ares-candidate`. Expect `localExecutor.identity=installed-stock` when running. See [compatibility](compatibility.md) before using Local Work.
3. If startup is uncertain, preserve the diagnostics and inspect status before retrying. To return to standard Codex, quit normally and open the installed application from a clean environment without Ares overrides. Confirm your conversations are accessible.
4. Restore any custom shortcut. Remove only dedicated Ares checkouts, bundles and caches after all consumers exit. Keep the Codex home, credentials, databases, conversations, backups and shared runtimes. To reconstruct Ares, start with a new directory and repeat all checks.
