# Ares patch for Codex 0.180.0

[Upstream source](https://github.com/openai/codex/tree/cc8ab2ea5654c15673ca3095fee461c88429a0c3) | [Source lock](upstream.lock.json) | [Build instructions](../../docs/build.md)

## Reconstruct and verify

Use the pinned archive and the supplied setup script. The [cumulative patch](native.patch) changes 48 existing files and adds 10 files. [The line-ending overlay](crlf-overlay-evidence.json) separately preserves 81 deployed SQL migration byte sequences. Both steps are needed to match the [file inventory](modified-files.json). Check the [base inventory](base-files.json) before applying either step. The restored Git tree is `124b2972e2dd887a17589499d90e0a64926c3601`.

## Code paths

- Under `codex-rs/models-manager`, the provider catalog, controller capabilities and account availability determine which model aliases appear. The alias table in `protocol/src/openai_models.rs` corresponds to [the adapter selection table](../../src/selection/selection.mjs).
- Under `codex-rs/core/src/session`, input provenance, ownership checks, cancellation, effort updates and capture run at the sampling boundary. The step controller verifies the selected model and effort before acknowledging application. The trace and client changes classify transport outcomes.
- The app server exposes the effort update and resolved storage paths. The protocol schemas, compressed exports, notification consumers and Python SDK reflect the update. The [reference exports](desktop-26.1218.6710.0.protocol.json) record a static comparison. The local verification step also checks the binaries you built.
- `codex-rs/protocol/src/shell_environment.rs` keeps inherited Git configuration pairs contiguous after environment filtering. The lockfile and model manager dependency changes support this release's build.
- The [compatibility limits](../../docs/compatibility.md) include Windows Local Work. Ares does not install a replacement sandbox or change managed policy.
