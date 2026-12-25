# Changes

## v0.1.0-preview.9 / Windows build correction

- Fix the [preview.8 hosted build failure](https://github.com/M-T-D-N/codex-ares-windows/actions/runs/51760840440). During source restoration, Git now treats link text as an ordinary working file and keeps mode `120000` in the index. The setting is scoped to restoration and the new source repository.
- Preserve quoted Visual Studio batch paths on Windows PowerShell and PowerShell 7. Stop if x64 initialization fails.
- Give Cargo a fresh short directory on the checked workspace drive and include its size in the Windows build report.
- Keep the native patch, Desktop target and runtime limitations of preview.8. This is a build correction only.

## v0.1.0-preview.8 / Codex 0.180.0

- Final independent reference for Windows x64 Desktop 26.1218.6710.0. Development ended with preview.6. Preview.7 corrected runtime behavior. Future versions are unsupported.
- Bind the installed Local Work CLI separately. Verify model and executor identities and recheck a late stock executor once. Registered Core suppression remains ([compatibility](docs/compatibility.md)).
- Distinguish source, build, bundle and Desktop checks. Add required-bundle doctor, a short Cargo path guard and a 32 GiB build budget. The native patch is unchanged.
- Record four live follow-up model results and a high → medium switch after a 66.6-second call. Document first-turn fallback, uncertain remote attribution and untested manual changes, Stop and compaction. See [validation](docs/validation.md).

## 0.1.0-preview.7 / Codex 0.180.0

- Keep the evaluator alive from the first ready capability query, even if native fallback skips every checkpoint. Release the hold when the authenticated socket closes. Idle retirement resumes after the last connection and evaluation finish.
- Respect manual effort before controller discovery and when a settings change races a failed refresh. Keep the existing task, policy and controller identity checks.
- Target only Windows x64 Desktop 26.1218.6710.0 with its measured CLI 0.180.0-alpha.5.1. The upstream source version, aliases and SQL bytes are unchanged. See [validation](docs/validation.md) for the separate preview.6 live trial and correction tests. This correction does not resume development.

## 0.1.0-preview.6 / Codex 0.180.0

- This is the final source preview for Desktop 26.1218.5643.0 x64. Development has ended. The existing releases remain available as historical sources.
- Adds Astra 6.3-Ares and retains Astra 6.2-Ares, Sol 6.2-Ares and Terra 6.1-Ares when supported by the provider. Choose a supported model when resuming a conversation that used a retired alias.
- Preserves managed settings and the SQL compatibility overlay. See [validation](docs/validation.md) and [known limits](docs/compatibility.md).

## Unreleased 0.171 draft

- Replace Astra Ares, Sol Ares and Sol 6.1-Ares with Astra 6.2-Ares and Sol 6.2-Ares. Terra 6.1-Ares remains available. Choose a current model when resuming a conversation with a retired selection.
- Port provider-scoped model selection and per-generation effort control to Desktop 26.1120.6357.0. Selection rechecks current availability and a late decision yields to user changes.
- Verify the Desktop → NodeService → candidate app-server chain before recording launch success. Status compares the launch and invocation identifiers in all three run records.
- Restore 10,470 regular source files, the materialized link and exact Git modes. Preserve 81 deployed SQL migration byte sequences. See [validation](docs/validation.md) for executed scenarios and limits.

## 0.1.0-preview.5 / Codex0.167.0-alpha.4.1 (2026-11-12)

Pinned upstream `d2c035639366e0bf2c316aa2065c24aabc12bcdc`, Desktop26.1106.6628.0 and source identity `b2c43e5c99f9d31e331224d0694f8bc22ebf7d059c7b65a45c3b24389629a2ab`. The cumulative patch preserves the modular sandbox repair, retained-reader guard, current provider/account-history contracts and Ares generation controls. Public source restoration passed for 9,930 regular files plus one materialized link, with exact contents, Git modes and restored tree. Default npm280/0/0, the public-lock cached five-binary build, bundle1561, fresh stable326/experimental474 proof, Doctor and preflight passed. Separate private same-native automatic restart and two authenticated service initializations passed; public-layout GUI/provider and fresh-PC acceptance remain unverified. Exact published-commit CI is NOT_RUN in the dated prepublication snapshot and is identified with the Release. Historical assets and source-validation records retain their identities.

## Historical 0.166 source preview — local checks

- Port the cumulative Ares patch to official0.166.0-alpha.5.1, upstream `f79b26ccbb3116b052544666a181012fb45dc49b`; native identity `f602eec364f061f64d513b1cb77208fcaaa707ecc1bf1c61d3d20bb1f48052ac`,180 patch paths and9,711 regular files plus one materialized link.
- Preserve current upstream response/image/tool/hook contracts and Ares owner, permission, cancellation and manual-effort boundaries. Classify the new error enum using static metadata without changing retry policy. Regenerate official protocol/SDK contracts and require the exact new Desktop/native companion matrix.
- Build CLI/four companions from the same fixed inputs. Local stable320/experimental466 proof, default npm244/0/0, SDK122, protocol317 plus separate generators, native-focused180 and other scoped checks passed. Bundle/Doctor/preflight1561 passed without app activation or model calls; see [validation](docs/validation.md) for boundaries and preserved failures.
- Observe a later manual taskbar launch using the same CLI hash. Current-candidate dedicated GUI effort, Stop/recovery, compaction/resume, provider qualification and fresh-PC setup remain unverified. Automatic restart failed in a separate private workflow; its helper is not distributed. Historical GUI evidence does not qualify these bytes.
- Version0.1.0-preview.4 is a source-only Technical Preview; the Release links the exact published-commit CI result. Executables and private runtime evidence are excluded. Full native-patch independent review remains incomplete.

## Historical 0.165 root-bound source — local review

The following entry retains its original source/checkpoint; its count-only change and observations do not describe the0.166 migration.

- Bind explicit storage roots while preserving owner, permission and manual-effort boundaries. Native identity `4cbf74d39c9072f013b0b0eb844b1ee7253e1eaefa222010ccc382b4d12596ff`; 180 patch paths (163 modified, 17 new), 9,523 regular files plus one materialized link.
- Correct only the stale lock summary from 176 to 180; patch/native/runtime/test bytes are unchanged. Whole-lock build evidence must be regenerated through the existing successful wrapper before a new bundle; historical build/proof records stay immutable.
- The preserved Desktop6621 layout has static320/460, default npm243 and preflight1561 results, plus observed manual taskbar startup/Main completions/Luna judgments. Automatic restart failed before operating snapshot creation; original inventory-drift cause UNKNOWN. GUI effort/Stop/recovery/compaction-resume and fresh-PC acceptance remain incomplete.
- Keep the earlier source341 and 0.163/0.164 results below in their original scopes. [Validation](docs/validation.md) distinguishes actual execution, synthetic checks and pending acceptance.

## Historical source341 checkpoint

The following text records its original time and source, not the current candidate.

## 0.1.0-preview.4 — corrected local Codex 0.165.0 candidate

- The fixed native source is `341dfcf3b3facb2fa99cc009b9b69f67c67f3fb99a9c090b357c979beaf248a7`:176 patch paths (160 modified,16 new),9,522 regular files plus one materialized link. Official upstream and Cargo.lock are unchanged.
- Correct the missing Ares startup prerequisite: only the dedicated Ares mode with configured TCP/token supplies a StepModelSwitching default before managed constraints. Ordinary defaults, explicit opt-outs and managed false values remain authoritative. ReasoningEffortOverride opt-outs are not enabled or overridden.
- Probe both effective native prerequisites in the actual Desktop child environment before starting Desktop. Missing/disabled/query-failure paths close owned services and fail closed; no policy, authentication or shared runtime changes.
- Corrected-source config17 and default-path mock RPC7 passed without fixture feature enables. Launcher startup18 and real CLI effective-config4 passed. Default npm test236/0/0 after offline locked dependency restore, new same-source five-file build, bundle/Doctor/preflight1560 and fresh stable320/experimental460 proof passed. Same-bundle SDK runtime46 passed in156.41s with mock transport.
- Broader native/SDK/storage regression results are reused by unchanged scope, not presented as fresh corrected-source runs. Counts overlap and must not be summed. SQL78 deployed CRLF/checksum bytes, dev/line-tables-only and no scrypt override remain.
- Preserve the predecessor888 diagnostic: real GUI/backend startup and one request attempt occurred with StepModelSwitching false, no native Ares trace or Luna evidence. User Stop produced an interrupted turn; native cancellation terminal proof was not established.
- Corrected-source GUI/provider, fresh-PC and remote-CI acceptance remain NOT_RUN. Before the next local restart, dot must review the exact candidate/diff/raw checks/apply/rollback, reply, and have findings resolved. This entry does not claim that review was requested or answered, nor any public push/tag/Release.

## Preserved earlier change records

The sections below retain their original checkpoints. “Current,” “unreleased” and “unpublished” there are historical wording, not corrected-candidate acceptance.

<details>
<summary>Preserved historical source snapshots (not current acceptance)</summary>

## Unreleased — 0.164 Terra source candidate

- Add explicit Terra 6.1-Ares while preserving plain Terra bypass and catalog-supported adaptive efforts.
- Bind a reviewed new source to an immutable historical contract reference; require fresh exact exports and a new local proof. Reject provenance/required-field/method/inventory/tampering drift.
- Reuse the fixed successful five-binary build; native90 and local static320/458, Doctor/preflight1560 passed. Compact/resume6 remains NOT_RUN due platform skip. See validation for final adapter results and limits.
- No operating activation, public GUI/provider acceptance, general quality equivalence or cost saving claim.

## Local0.164 review candidate — unpublished

Pinned official6905eced source,68-path patch, prepared Cargo.lock, Rust1.99.1 and V8152.2.0 now share one portable input set. Full regular-file identity and Git content/mode restoration are checked separately from physical symlink creation. Two synthetic fixture task IDs are anonymized; three TUI paths repair exact notification routing and baseline preservation after a real compile failure. CLI+four companions and static Desktop contracts require current-run evidence; old0.163 results are historical. No new GUI/provider acceptance, operating change or publication is claimed. [Validation scope](docs/validation.md).

## Historical0.163 preparation below

## Unreleased local review — startup-policy backport (HOLD)

Backport the real one-shot startup policy query and structured failures onto fixed Codex0.163 source d9affe0e. The portable launcher now rejects missing startup flags before activation, preserves relative imports/owned temp/lifetimes, and setup assigns TEMP/TMP/TMPDIR before restore. Full restore9,194, unit112, PowerShell105 each and reused-five-binary bundle/Doctor passed. Actual Desktop3705 preflight intentionally exits1; stable/experimental contract gaps remain. No public GUI, model call, native rebuild or publication is claimed. See [historical validation](docs/validation.md).

The preview.2 section below describes its historical predecessor.

## 0.1.0-preview.2 — Codex 0.163 source candidate

The native base advances to official Codex **0.163.0**, commit `83086188ae0614bd882818ff1aa23f3194962012`, with the cumulative Ares controls retained. This source-only preview excludes native executables.

| Trigger or problem | Change | Evidence and boundary |
|---|---|---|
| Desktop/backend advanced beyond the 0.162 base | Port the cumulative native changes to 0.163 and keep CLI/four companions tied to one locked source | Matching private-runtime functional evidence exists. Public restoration (9,193 files/modes), 95 tests, npm ci, bundle/Doctor and 1,557 preflight checks passed with reused native binaries; fresh public-layout GUI/provider acceptance is NOT_RUN. |
| Accepted task delivery and alias compaction/resume need the current request and model contract | Carry accepted delivery input into evaluation; preserve supported model behavior through compaction/resume | Delivery input was checked by isolated RPC. Matching fixed-native GUI Medium and compaction/resume passed; ordinary GUI generation of native task delivery was not observed. |
| A packaged launch could return without a trustworthy activation outcome | Use a unique GUID completion receipt, propagate packaged errors and confirm live Desktop/backend identity and candidate run continuity | Separate launch correctness checks support these mechanisms. The original PowerShell error cause and historical launch-manifest byte hash remain UNKNOWN. |
| Cancellation must stop the active request and allow later work | Retain cancellation/recovery behavior on the new native base | Private GUI Stop: cancelled request-log elapsed 452 ms (not click latency), no extra Main generation in the cancelled turn; same-conversation recovery completed in 3,001 ms with a visible marker. This is bounded runtime evidence. |

The observed Desktop is **26.1013.4894.0**. GPT-6 Luna/High app-server evaluation, selected Main, one-generation leases, ordinary Luna opt-out and composer-metadata exclusion remain. No general quality equivalence, savings or long-term stability claim follows from these checks or the small quality sample. No additional paid acceptance calls are part of source preparation.

See [validation](docs/validation.md), [compatibility](docs/compatibility.md), [build and lifecycle](docs/build.md), and [한국어](docs/changes.ko.md). Earlier entries below retain their original dates, source identities and validation boundaries.


## 2026-10-16 — source preview.1

The reviewed composer-metadata exclusion and cancellation/failure corrections are prepared for source preview publication. Public suite:82 passed with zero skips; exact native restoration:9,013 files. A new-output CLI/four-companion build and a real Sol6.1/Luna xhigh response completed in the existing Desktop26.1007.9446.0/Node environment; the operating launcher was restored. Fresh-PC installation, default unpackaged environment handoff, cost, quality and long-term stability are not established. Evaluator-evidence, compaction-alias and remote-messaging limits are recorded in docs/validation.md. Release documentation preserves tested code/patch/dependency inputs; native binaries and private runtime evidence are excluded.


## 2026-10-15 source candidate (unpublished)

- Exclude only accepted composer-prediction source/trigger metadata from Luna; retain ordinary user wording and normal Ares boundaries.
- Preserve independent evaluation failures when native cancellation races cleanup. Record bounded cancellation/failure categories without error bodies.
- Include 11 cancellation regressions in the normal suite and enable the Windows lifetime fixtures in CI.
- Refresh the full pinned native patch, source/mode manifest and Desktop compatibility to 26.1007.9446.0; preserve the selected Main and effort policy.
- Public-layout GUI/provider activation remains NOT_RUN. Local native evidence, portable checks and historical CI are distinct; see [validation](docs/validation.md).


## 2026-10-10 — Codex 0.162 source preview

The adapter now targets **Codex CLI 0.162.0-alpha.17.2** and the tested registered **Desktop 26.1007.2314.0**. This publication brings earlier local fixes into one complete patch. It does not introduce a new judging policy or a new paid pilot.

| Observed problem or update requirement | What changed | What was checked; remaining boundary |
|---|---|---|
| The previous public source targeted Codex 0.160, while Desktop and its backend had advanced. | Ported existing Ares/native changes onto the exact official 0.162 base. Added the fourth companion, `codex-windows-sandbox-service.exe`, to the build and release checks. | Existing 889 native regressions and CLI/four-companion builds reused. Complete public patch restored once with matching bytes and Git modes. Future Desktop versions are not covered. |
| Goal-driven turns could reach evaluation without the current goal, producing `required_evidence_missing`. | Collect the accepted current goal, including pending goal input, before sampling. Missing required evidence is rejected before allocating an evaluator thread. | Relevant local regressions and ordinary runtime chains verified. Missing real input still falls back; unrelated history is not used to invent a goal. |
| A fixed 28,000-token gate blocked whole current requests before the evaluator's actual capacity was considered. | Read the evaluator's resolved usable context window and reserve framing space. Keep current requests whole; bound optional historical/tool evidence and disclose omissions. | Synthetic capacity, over-budget, unavailable-capacity and recovery tests. No new paid long-input quality test. Actual capacity and transport limits still apply. |
| Interrupted tool history could panic in a dev build before Main sampling. | Use the existing recoverable prompt-copy normalization in dev builds. Persisted history stays unchanged. | Focused history regressions reused. Separate browser/MCP faults and every previously affected conversation are not declared fixed. |
| Clock-query cancellation could leave callbacks pending while queue admission or registration was delayed. | Apply the existing deadline across queue, registration and response; reclaim the exact cancelled callback. | Relevant outgoing/clock regressions reused. Approval waiting is not treated as a timeout. This is not proof of the cause of every stalled task. |
| Desktop launch lost MSIX package identity; a temporary launch host could take down the supervisor. | Preserve registered package activation and detach Desktop/supervisor lifetimes. Verify the registered package version and align the shutdown receipt with final log-flush failures. | Package/startup checks, natural-exit fixtures, public preflight and the running local native. A cold public-layout Desktop activation remains NOT_RUN. |
| Broad context-phase diagnostics produced large logs and did work on unrelated conversations. | Disable detailed context tracing by default; enable it for one exact UUID through the packaged start arguments. Keep Ares request/response/fallback and bounded AgentMemory-return telemetry. | Seven native tests, startup-option checks and synthetic package-boundary evidence reused. Current run has zero context-phase events. Speed and cost gains are UNKNOWN. |

The release keeps GPT-6 Luna/High through Codex app-server, one-generation leases, fresh evaluation and the selected Main model. Ordinary Luna stays outside Ares control. Trial budgets are not production call limits. There is no new Decisions API, Responses evaluator, Jev route or automatic model swap in this public update.

See [validation](docs/validation.md) for the evidence, [compatibility](docs/compatibility.md) for support boundaries, and [build](docs/build.md) before installing. [한국어 변경 안내](docs/changes.ko.md).

CI follow-up: the cold GitHub Windows runner exceeded the lifecycle fixture PowerShell/CIM 5-second budget. Fixture limits are now CIM15s, child30s and test60s. Parent-exit, child-survival, process-identity and natural-exit assertions remain; product/native inputs are unchanged.

</details>
