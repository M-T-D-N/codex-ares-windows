# Windows 0.180.0 validation

# Windows 0.180.0 validation

## v0.1.0-preview.9 build correction

The [preview.8 Windows run](https://github.com/M-T-D-N/codex-ares-windows/actions/runs/51760840440) passed the disk and memory checks but stopped at `git update-index --refresh` before native compilation. The materialized `codex-rs/vendor/bubblewrap/LICENSE` entry reported `needs update`. The same error reproduced with `core.symlinks=true`.

The correction sets `core.symlinks=false` for the restore commands and the newly initialized source repository. A regression uses a real Git archive, a mode-120000 entry and a patch. A separate local restore with an inherited true setting verified all 11,367 regular files, Git modes and the original restored tree. The Windows workflow now uses a short isolated Cargo home. The [next Windows run](https://github.com/M-T-D-N/codex-ares-windows/actions/runs/51762600803) passed source restoration but failed to invoke the Visual Studio batch file under a path containing spaces. The build wrapper now passes the quoted command directly to the Windows command interpreter and checks its exit status and x64 environment before compilation. A hosted build exercises `-BuildOnly` and cannot establish a Desktop or provider result. The runtime observations below still refer to the preview.8 work.

## v0.1.0-preview.8 reference scope

**Limited compatibility on Windows x64 Desktop 26.1218.6710.0.** These observations distinguish the source revision used for compilation, the launcher used in the live session and the subsequent launcher fix. The release contains source only. No hosted build, fresh launch of this final ZIP or future Desktop support is claimed.

### Build and regression evidence

- Gate 2. `ab47d086` separated the executable roles and introduced required-bundle checks (370 tests). `478663954b66d65e1391073de4f3806778a0ab17` recognized Desktop feature flags and tightened identity checks (379 tests, zero failures or skips). Required-bundle doctor rejected a missing bundle.
- Gate 3. An archive of `47866395` verified 116 of 116 manifest entries. The first attempt failed on a long V8 path after 137.53 seconds. The successful isolated setup used a short Cargo home and took 1,512.23 seconds, including 1,449.37 seconds of native compilation. The previous target inventory was unchanged. Logical size was 29.05 GiB and allocated space was 25.77 GiB across the working directories. Incremental data was zero bytes. Doctor verified five executables and preflight did not start Desktop. The extracted source passed 379 tests with no failures or skips.
- Gate 4. `d4fc91262e3531a67f4c92bc34931da2eab67a31` added the path guard and 32 GiB budget. The live candidate paired these scripts with the Gate 3 binaries. Two preparation runs each reported a test failure before a clean 383-test run. The final startup recheck fix `1b95e9b26bbb88e3ed3d00e27929e281be34f388` passed 383 npm tests, zero failures and zero skips. The native patch stayed unchanged.
- Windows PowerShell 5.1 and PowerShell 7 each passed 172 startup, 154 discovery and 18 serialization checks. Separate operator fixtures passed 97 installed restart, 158 external restart and 17 wrapper checks per shell. The 1,232 checks include private fixtures outside this ZIP. Some public checks also run under npm. Do not add these totals as independent trials.

| Gate 3 executable | Bytes | SHA-256 of the measured build |
| --- | ---: | --- |
| `codex.exe` | 418061824 | `ff6c1c98ba4e4e813f86acbefe1d7ec834296334b23bb7530534303369091128` |
| `codex-code-mode-host.exe` | 93905408 | `cc4895dae23bb449d865909dc5c8d50050c2e78021ab0456a95fa3acda2840e8` |
| `codex-command-runner.exe` | 8621056 | `4b22634b5fd4ffd85991e675c0011f9371fd6cf59e5c257ee274ff9b3ad16193` |
| `codex-windows-sandbox-setup.exe` | 22920192 | `a52988c9aeac41d0077d84295f517db3a02b97c73d0f1d76c2f72e051de01e02` |
| `codex-windows-sandbox-service.exe` | 108736512 | `a9657703c0dea7bf920bd93dcf4dc1d15f8f41e7facf8e0fda0d564a4706204f` |

The dev hashes describe one build. Rebuilds may differ. The installed CLI SHA-256 was `354298e06c4272b6e5413bfd0554bc8f35e7862bc0dabe432909948964751beb`. Both profiles passed (335 stable, 501 experimental, one additional notification and three aggregate updates per profile, zero other differences). Local protocol proof SHA-256: `0a28d5bd528b0d545e3f6c2d4cae75bf5da1a384b45a52a588340f625ce98f97`. See the [build procedure](build.md).

### Live session on 6710

Five test conversations used the Desktop app tools and the configured provider. Route, Luna and native events were correlated with conversation records, including actual response completion. Of 16 Ares generations, 11 completed a Luna High evaluation and 5 used native fallback. Two additional standard `gpt-6.3-astra` replies had zero matching Ares events. The table samples one completed follow-up per alias. Counts include input and output tokens.

| Main alias | Luna High tokens | Main tokens | Applied effort |
| --- | ---: | ---: | --- |
| Astra 6.3-Ares | 19,728 | 31,298 | medium |
| Astra 6.2-Ares | 19,315 | 32,852 | medium |
| Sol 6.2-Ares | 19,293 | 30,671 | medium |
| Terra 6.1-Ares | 19,381 | 29,599 | medium |

- Astra 6.2 ran a 65-second wait and a calculation in a Windows tool call lasting 66.6 seconds. Step 1 used high (19,986 Luna / 33,829 Main tokens). Step 2 used medium (20,431 / 33,872). Both updates and both responses were recorded in one turn.
- Astra 6.3 changed a medium checkpoint to xhigh before the first generation. Both generations used xhigh across a 66.5-second call. Another 66.6-second run stayed at medium and returned a local working directory, PowerShell 7.7.0 and a completion marker.
- First turns delivered through `codex_app::create_thread` produced `required_evidence_missing` on every alias, including two generations in one turn. Native High supplied the fallback. The task-evidence filter recognizes `send_message_to_thread` with matching host metadata and does not admit `create_thread` by name. Follow-ups succeeded. Direct GUI first-message behavior was not established by these tests.
- Initial xhigh was revised to medium in one request. No mid-turn manual override was exercised. Ordinary marker recall succeeded. Stop, zero requests after Stop and recovery after actual `/compact` were not retested on 6710. No quality, cost or provider-internal reasoning conclusions follow.
- The first launch check exited with an unknown identity result. The official executor appeared after the model chain was recorded. The exact pair of observations was not logged. Nine synthetic transition cases cover late startup and rejection of changed identities. The corrected function verified the running session using its receipts without a fresh restart.
- The installed Local Work executor connected. Dot returned remote PowerShell output without a recorded ownership error. The remote process could not be attributed to that executor. [Registered Core limitations](compatibility.md#local-work-on-the-same-pc) remain.
- Read-only checks passed for seven operational databases, all 85 migration entries and the separate turn metadata database. This did not test disaster recovery or accept a rollback snapshot.

The following sections preserve earlier results. Their binaries, launchers and trial scopes belong to their respective revisions.

## Historical preview.7 correction on Windows

The [source lock](../patches/codex/upstream.lock.json) binds this patch to the [6710 comparison](../patches/codex/desktop-26.1218.6710.0.protocol.json). Only Windows x64 Desktop 26.1218.6710.0 and its bundled CLI 0.180.0-alpha.5.1 qualify. The earlier 5643 reference remains historical. A new local comparison is required for each build. Restoration matched 11,367 regular files plus one Git link represented by its index mode and target text. The offline dev build produced the CLI and four companions with Rust and Cargo 1.99.1. The local CLI SHA-256 was `cc3ffbfe0117e962d6b648376bdb1297c7468be50b6fd1998fb25c73cf197c1e`. The public build reused the target. Doctor verified the bundle. Both schema profiles passed against Desktop 26.1218.6710.0. Its 335 stable and 501 experimental exports matched the earlier Desktop inventories byte for byte. Ares adds the effort notification and updates three aggregate documents in each profile. Isolated mock turns and cross-version resumes used disposable profiles. The previous launcher and the first correction pinned to 5643 rejected 6710 as expected. Windows PowerShell preflight checked 1,565 files without starting Desktop.

- A loopback bridge with a simulated evaluator used the default 60-second timer. On preview.6 the second capability check failed after the idle interval for unsupported effort and missing evidence. The normal decision path survived in that run. With the fix all three connections remained ready after 60.5 seconds. The two skipped cases returned the same fallback reasons with zero evaluations. The normal case made one decision per step. Timer tests cover disconnect, the last concurrent owner, child replacement and repeat release.
- A further review found a path with no checkpoint. With an empty environment list, the native controller can select High before the bridge receives any checkpoint. The preview.6 CLI and adapter reproduced the failure with a loopback provider and a simulated evaluator. After the idle interval a replacement evaluator changed the controller identity, blocking generation two. The correction retains the child from the first successful authenticated capability query until that socket closes. Discovery-only clients release the hold on disconnect. The corrected CLI and adapter completed both generations of one turn 60.678 seconds apart with the same child, no checkpoint and no evaluation. The first request included a High update. The second continued the previous response. Both normal completion and a separate interruption released the hold.
- The standard npm suite passed 355 tests with zero skips, including a late reply with reused thread and turn IDs across evaluator generations. The first 6710 run passed 353 and failed two startup fixtures that still simulated an obsolete package. The success fixtures now supply the measured package. Negative tests reject 5643, adjacent packages and a direct-child backend. The earlier runs passed 352 and 353 tests before adding the pre-checkpoint cases. The first run had 332 passes, 19 failures and one skip. PowerShell 7 was missing from the test process PATH and the predecessor reference needed an explicit source binding. Both were corrected without changing machine settings or the old reference.
- Focused Rust tests passed 81 core cases and six protocol cases. They include manual effort before unavailable controller discovery and a manual setting arriving during a failed refresh. The first core run had 13 passes and 68 setup failures because the temporary profiles did not match the inherited launcher storage contract. The repeat used a separate test home. The operating profile and storage guard were unchanged.
- The compiled CLI passed 12 loopback checks across the four aliases (adaptive, user-disabled, ordinary). A separate interruption produced no extra generation in the next 1.2 seconds. Recovery on the same thread, V2 compaction and two process resumes passed. Simulated HTTP 429 recovered on 200 and stopped at the configured limit on another 429.

These are local checks with simulated services. This correction has no new live GUI or provider trial, clean-machine installation, managed-policy host test or full independent native patch audit. It makes no claim about other Desktop versions, provider-internal reasoning, quality or savings.

## Historical preview.6 local Windows results

Restoration matched 11,367 regular files and the Git link mode and target text. Physical Windows symlink creation was not tested in this restoration. The offline CLI and four companions built using Rust and Cargo 1.99.1. The project build and the public build entry point produced the same five file hashes on this machine, reusing the same target. The CLI SHA-256 was `24845fdf45684d62c2d6f7c6d42987d96eda47afd5950e98b643d4fbf083ed09`. This comparison cannot establish reproducibility on another machine.

The installed Desktop was 26.1218.5643.0 x64, with CLI 0.180.0-alpha.5. The 0.180.0 candidate exported 336 stable and 502 experimental schemas. The installed exports contained 335 and 501. Only the effort notification and its three aggregate references differed in each profile. Both the public bundle and the profile-bound staging bundle passed the local contract comparison and checked 1,565 artifacts in preflight.

The standard npm suite passed 348 tests with no skips. Windows PowerShell 5.1 and PowerShell 7.7 each passed 166 startup checks, 100 backend discovery checks and 18 start serialization checks. Focused Rust tests passed for the controller and diagnostics (79), SQLite (10), and selection and shell environment (6). The SQLite tests covered line-ending differences and unrelated checksum failures. The separate upstream network-gated compact and HTTP retry cases were not counted because the host retained its network restriction marker.

The compiled CLI ran against a local mock provider and controller. The first test supplied an empty environment list. Effort reached High through fallback with zero controller checkpoints, so the adaptive test failed. Using the default local workspace, all four aliases passed three scenarios each. The adaptive case correlated the controller capture, notification and request at High in one turn. Disabling the feature rejected the alias. The ordinary model kept Medium. These twelve cases measure local routing with synthetic responses. They do not establish real-provider quality, billing, administrator-policy enforcement or fresh-PC installation.

## Historical preview.6 isolated CLI lifecycle and HTTP retry

The same CLI used a fresh test profile, a loopback provider and a mock controller. After the provider received a generation, the test held its response and sent `turn/interrupt`. The CLI emitted one interrupted terminal. No additional generation appeared in the following 1.2 seconds. The delayed reply did not appear in the thread. Recovery completed on the same thread. V2 compaction installed a synthetic marker. Two successive new CLI processes resumed using just the thread ID, returned Astra 6.3-Ares as the selection and sent that marker in their next requests. This checks persistence and routing. It does not measure summary quality or the GUI Stop button.

A loopback HTTP server returned 429 followed by 200, then 429 followed by 429 in a separate session. With one stream retry and no request retries, the first turn completed and the second failed at the configured limit. Each of the four attempts had one terminal. The 429 events recorded the HTTP status, stage and error class without the test error body. The initial test asserted the wrong transport name and expected an error class on success. Correcting those test expectations required no CLI change. These cases exercise the compiled executable separately from the network-gated Rust suite. No live provider was rate-limited.

## Historical preview.6 verification boundary

Desktop 26.1218.5643.0 initially ran its bundled app-server. After a manual launch from the Ares taskbar shortcut, the live Desktop, NodeService and Ares app-server matched the new launch receipt, creation times and executable paths. The app-server used the 0.180.0 CLI hash listed above. The manual launch occurred during an offline recovery copy. The writer check stopped the copy and the restart helper did not launch another instance. That incomplete copy cannot be used for recovery.

The running profile matched the locally built public candidate for the CLI, four companions, 14 sidecar files and 1,546 dependencies. The 39 current source, script, patch and package files checked against the publication index also matched. Nine older protocol references are retained in the source archive only. The runtime comparison covers this Windows profile only.

## Historical preview.6 live Desktop and provider check

On 24 December 2026 (Korea time), a user selected Astra 6.3-Ares and Medium in Desktop 26.1218.5643.0. An earlier test on the ordinary Astra entry had no adaptive trace. On the Ares entry, the evaluator requested Luna High and recommended Medium. The controller captured Medium and the Main request to gpt-6.3-astra completed in the same turn with the expected short answer. The recommendation kept the baseline effort. The change to High described above was a mock test.

The user stopped a second request after dispatch. The native trace recorded one cancellation and the thread recorded an interruption. There was no later Main request for that turn through the recovery check. A message containing the word /compact had previously been treated as text. Running the command separately produced a completed compaction event. In the same conversation, a subsequent answer recovered the marker without the full marker in the question. After a normal exit and automatic relaunch, a new Desktop and NodeService connected to the same CLI build. The conversation retained the Ares selection and Medium, and the next response recovered the marker again.

The local restart helper is separate from this distribution. Earlier local attempts stopped during recovery checks, including one that detected a new SQLite shared-memory file. After a local recovery fix, the final transition verified seven database copies, 85 migration records and the memory directories offline before starting Desktop. The recovery files, helper and private logs are excluded from this source release.

The upstream lock records pre-build HOLD and NOT_RUN states. Each checkout needs fresh binary-bound protocol evidence before starting. The live check covers one Windows profile and one Ares alias. It does not establish provider-internal effort, costs, comparative quality, clean-machine installation, live behavior of the other aliases, or compatibility with later Desktop versions. An independent line-by-line review of the entire native patch was not completed.

## Earlier 0.171 validation (historical)

## 6.2 model update on Windows

Restoration from the pinned archive reproduced Git tree `6b2b7818f3bf1d96b83f8d29625e4151b28a1226`, all 10,470 regular files, the link text and modes, and the 81 SQL migration byte sequences. The CLI and its four companions were built offline with the locked toolchain. The CLI SHA-256 is `e057c47ecf7969ff76422bab9730fc13d759de6226ce3e254408a7d991cd7df3`. On Desktop 26.1120.6357.0 the local protocol comparison and Doctor passed. Both public and profile-bound preflight runs checked 1,565 inputs each.

The documented Windows npm suite passed 323 of 323 checks. With a loopback catalog offering only ordinary Sol 6.1 and Luna High, the launcher service initialized with zero eligible aliases. The compiled CLI completed one ordinary Sol 6.1 turn at Medium, with zero controller bindings and zero evaluator turns. Catalog and provider discovery errors still fail startup. For each new alias, the compiled CLI ran three loopback-provider scenarios. With Ares selected, the generating request stayed on its 6.2 base and applied High over a Medium baseline. With Ares explicitly disabled, alias selection was rejected. Choosing the ordinary base also completed at Medium without a controller checkpoint. The live Desktop picker and a real-provider response for these bytes require separate verification.

In a separate catalog-only test, the installed CLI used the same loopback Astra input as the Ares positive control. With both step model switching and effort override enabled, it returned only the base model and opened no Ares controller connection. The Ares control returned both the base and its Ares alias. Neither catalog lookup sent a model request. The installed CLI also supports settings updates on an active turn, but its protocol specifies that a step already captured keeps its settings. See [Local Work on the same PC](compatibility.md#local-work-on-the-same-pc).

## December 1 build before the 6.2 model update

The Windows source reconstruction on 2026-12-01 matched all 10,470 regular files, the materialized link, Git modes and tree `1655bda41866fc5da61efd4e1c00095471540080`. The CLI source tests passed 18 controller scenarios, 11 attempt/stream tracing scenarios and one launch-preference scenario. These tests exercise real Rust code with local fixtures.

The startup regression checks on Windows PowerShell and PowerShell 7 exercised a direct child, a hash mismatch and the expected NodeService chain. Source review verified that the launcher checks backend identity before recording success, and checks the same launch and invocation IDs across the pointer, receipt and status. For normal use, follow the README on a supported Windows PC with its existing settings. A separate test checks whether the CLI honors an explicit administrator block. We have not observed the final CLI under that machine policy.

The first compiled CLI emitted the new notification over stdio but exported the upstream static schemas. Its local protocol verification failed before startup. Both CLI export commands read compressed archives embedded at compile time. The upstream generator regenerated those archives, the stable fixtures and Python SDK types. Compared with the installed Desktop, each regenerated profile adds the effort notification document and updates exactly three JSON aggregates. The generated Python model accepted the expected payload and associated it with its turn. Four invalid payloads were rejected.

The installed Windows Desktop was also observed launching its app-server with a global configuration argument before the subcommand. The launcher now recognizes this form. On the running stock installation it identified the Desktop process, its NodeService child and that child's app-server. The stock executable matched the SHA-256 below. The standard Windows npm suite passed all 323 tests after the fix. This observation did not start an Ares Desktop session.

## December 1 Windows CLI and SDK

The Windows CLI SHA-256 is `ccbd9aff799f0e27a8b7d46eac0709f03db190dcefc83cf83b3f393d03c80881`. The installed Desktop's corresponding executable is `2a1ec3f1dd463fd30224be4c0c67d3fe83d3d863a3d7539ccad366952436d2aa`. The standard public npm test command passed all 323 tests on the local Windows host, with zero skipped or cancelled.

Fresh TypeScript exports from both executables contained 798 versus 799 stable files and 968 versus 969 experimental files. Each candidate export added the notification type, its entries in two notification unions and its index export. Removing those insertions reproduced all other Desktop TypeScript bytes. In the internal JSON export, removing the one added event variant reproduced the full Desktop rollout schema, including the original compaction description and variant order. An intermediate build exposed a misplaced description. The final source attaches each description to its own event.

The final executable passed the three local-provider scenarios described below. The locked Python SDK parsed the new notification from the positive turn and preserved the actual turn identifier and Medium-to-High change. Separate fixture inputs checked nullable `fromEffort`, the existing compaction notification and rejection of four invalid payloads. GUI and real-provider qualification require separate observations.

The final CLI and four companions were bundled together from the verified build. Doctor and the Windows startup preflight passed with 1,565 verified inputs. The fresh stable JSON exports had 331 Desktop and 332 candidate schemas. The experimental exports had 483 and 484. Both profiles added the effort notification and changed three notification aggregates. Four upstream Rust regressions checked the generated fixtures and embedded exports. A separate GUI test bundle ran preflight with the same executable. The executable reported its Codex home, SQLite home, log directory and log database under the isolated test directory. No Desktop was started by either preflight.

## Earlier CLI with a local synthetic provider

The same 383,187,456-byte Windows CLI (SHA-256 `ce0a287559bf423ed76d981c5d004abfbcd8b0f47ecd0992bc8cecb9532e801e`) ran each scenario through its real stdio app-server with isolated data and a loopback provider and controller. All three returned a completed response and exited normally.

| Scenario | Model selection | Observed generation |
|---|---|---|
| Ares enabled | The base and Sol 6.1-Ares both appeared. The alias was accepted. | One controller checkpoint and one applied capture. The notification and the effective outgoing request both selected High on that turn. |
| Explicit user false | Only the base appeared. An explicit request for the Ares alias was rejected. | The base request completed at Medium with zero controller checkpoints. |
| Ordinary model with Ares available | The base and alias appeared. The ordinary base was selected. | The ordinary request completed at Medium with no generation-time Ares contact. |

The first positive check read the WebSocket warmup and generating request's top-level Medium baseline. Its assertion failed. The raw generating request carried a High `configuration_update`, matching the capture and the notification. The corrected fixture excludes `generate=false`, processes structured input updates in order and rejects ambiguous or uncorrelated response chains. This evidence covers the local wire protocol. It does not measure live provider internals, GUI selection or answer quality.

## Historical source-preparation checkpoint (2026-12-01)

At this checkpoint the preliminary input covered storage, protocol and tracing. Official upstream `ad9d659a8491fc5169a00dcf7b7e6ca8a87adf69`, patch `462193249bf9baeb664fb854f75b8f1eba135c196822ca8b668024b282f76665` and the 81-file CRLF overlay produce source identity `b920051fdc6906cb0330eff31993ae954dee1c6cea5f9f3632e3986f4291b532`. The complete Ares controller/model-selection port is not established. The following scopes are not interchangeable.

| Scope | Result at source-preparation checkpoint |
|---|---|
| Existing public source restoration entrypoint | PASS: pinned official archive,10 patch paths,81 overlay files;10,462 regular files +1 materialized link; exact file contents/modes/tree `2f503f04fa1a59fe2dde3306b97f4a0d2b2e6810` |
| New overlay/exact-protocol/companion focused regressions | 42 PASS/0 FAIL, synthetic/local; overlaps the default suite |
| Default npm suite before pending launcher integration | 263 PASS/25 FAIL/0 SKIP (288 total);22 Windows PowerShell execution-policy refusals,2 CIM access-denied lifecycle fixtures,1 stale Desktop-version fixture; full suite is FAIL |
| F979 predecessor CLI build | Historical private receipt: exit0,unchanged lock,F9790473…; separate from a build bound to this public whole lock |
| Four companions | Historical private receipt belongs to earlier F150 CLI; same-final-source public qualification remains NOT_RUN |
| Installed26.1120.6357 / F979 static contracts | Historical private reference: stable331/experimental483 exact equality; public rebuilt-binary binding NOT_RUN |
| Full Ares feature port and same-turn control | NOT_RUN / not established by this preliminary source |
| Public-lock five-binary wrapper/build/bundle | NOT_RUN |
| Current public-layout GUI/model/provider/operating switch | NOT_RUN |
| Exact new public-commit CI and new release/assets | NOT_RUN / no new release assigned |
| Fresh-PC and physical Windows symlink support | NOT_RUN |

Public regression results belong in the producing task evidence and must be updated only from actual runs of the final changed inputs. No general quality,latency,cost savings,binary reproducibility or independent full security-audit claim follows. Historical0.167 results below retain their source/date and do not qualify these bytes.

## Historical 0.167 source preview — local snapshot (2026-11-12)

Pinned upstream `d2c035639366e0bf2c316aa2065c24aabc12bcdc`, regular-file identity `b2c43e5c99f9d31e331224d0694f8bc22ebf7d059c7b65a45c3b24389629a2ab` and cumulative patch199paths/178modified/21new. Public source restoration passed for 9,930 regular files plus one separately checked materialized link, with exact contents, Git modes and restored tree `f9fc801dccf3f4de594c67250a353d817d77c178`. Physical Windows symlink creation is not established. Private Git history and build/runtime receipts are excluded.

The frozen lock's `candidateAcceptance` describes the earlier preparation checkpoint, not a rolling operating receipt. This dated validation record describes the later scoped results. Whole-lock build binding remains strict; historical receipts are not rewritten to change their source/lock identity.

| Evidence | Result | Boundary |
|---|---|---|
| Locked npm restore | PASS, exit0 | Node24.22.1 /npm12.2.1, offline existing cache, gpt-tokenizer4.0.0 |
| First default npm test |250 PASS /24 FAIL /0 SKIP | Preserved initial stale-schema fixture and GUI NOT_RUN label failures |
| Corrected protocol/startup subset |71 PASS /0 FAIL /0 SKIP | Separate overlapping regression scope,14.345s |
| Final default npm test |280 PASS /0 FAIL /0 SKIP, exit0 | Official `npm test`, default concurrency,16.652s |
| Source-only Doctor before local build |PASS, exit0 /bundle:not_built | Historical checkpoint before the local build below |
| Public-lock-bound native build |CLI and companion stages exit0; all five binary hashes unchanged | Official wrapper, same verified source/pooled target, locked/offline; 2,010 Fresh lines and no Compiling lines; source checked before/after |
| Local bundle and fresh Desktop proof |1,561 artifacts; stable326 /experimental474; exit0 | Current public lock and actual local CLI; static contract proof, not GUI/provider acceptance |
| Bundled Doctor and supported preflight |Both exit0; bundle verified /1,561 inputs checked | These commands did not start Desktop or read credentials/request a model |
| Public source restoration |PASS:9,930 regular files +1 materialized link | Complete contents/Git modes/tree check;9,931 total entries, not9,931 regular files |
| Private same-native automatic restart |Normal-console, capture, verify and start: all four exit0 | New run/native identity confirmed; prior run recorded normal Desktop exit, code0, cleanup confirmed and no failures |
| Protected private operating recovery |7 databases quick_check ok;80 migration checks; both memory namespaces preserved | Capture and verification passed; no private DB, namespace contents or recovery set is distributed |
| Authenticated service initialization after restart |Two invocations exit0; before/after audits ALREADY_REPAIRED | Running SCM service and signed configured image verified; root file identity,39-child inventory, DACL and config/marker bytes preserved; owned children exited naturally |
| Ordinary sandbox entrypoints |Shell and builtin-patch create/edit/delete PASS | Actual local operating entrypoints; no policy relaxation or new provider/model qualification |
| Exact published-commit CI |NOT_RUN at this prepublication snapshot | The Release identifies the actual published commit and exact-commit CI result |

The first failures came from minimal old `{}`/threadId-only protocol fixtures and a label inconsistent with the existing GUI non-acceptance consumer. Production guards were not weakened. The corrected fixture independently captures the pinned generated0.167 extension shapes. Negative controls reject scalar-type, nested-definition, notification-position/inventory, provider-required-field, currentAccountOnly-type and unreviewed optional-voice-input drift. Existing runtime inventory/bootstrap tampering, default/manual ownership, cancellation and launcher-lifetime tests remain in the full default suite. These mock/static tests do not validate a real provider or installed service.

Private operating qualification used the same native inputs, not an independently accepted public-layout GUI/provider run. The automatic sequence confirmed the new process lineage and native hashes, then restored the exact temporary hook and confirmed watcher release, helper absence and removal of the one-shot scheduled task. Its scheduler/recovery helper and private operating evidence are not shipped; the public build/normal-Quit/start procedure remains in the [build guide](build.md).

Earlier private attempts held before the affected action on an invalid installed-alias binding and on a changed frozen configuration digest. Neither was automatic-restart or service-call success. The alias preparation was corrected to use the actual open-handle final path and full member identity/image preflight before helper dispatch; failed records remain preserved privately. The later automatic sequence and two authenticated initializations above are separate executions. Historical failures and UNKNOWN causes below retain their original scope.

The service's actual mapped image query was denied and remains UNKNOWN; a verified signed SCM configured image is not substituted for that observation. The repeated successful checks do not establish a permanent repair under every future stock runtime or external writer. Config/marker bytes and audited ACL state were preserved in the observed runs; no service replacement, forced termination or automatic retry is inferred.

This is source-only Technical Preview0.1.0-preview.5. The Release identifies its actual published commit, exact-commit CI result and source-asset checksums separately from this local snapshot. Prior releases/assets and dated source-validation records remain unchanged. Public-layout GUI/provider, fresh-PC setup, physical Windows symlink creation, ordinary GUI native_task_delivery, provider-internal effort, general answer quality/cost savings and full independent security/binary-redistribution audits remain unverified.

## Historical 0.166 source preview — prepublication local snapshot (2026-10-30)

The fixed native source is `f602eec364f061f64d513b1cb77208fcaaa707ecc1bf1c61d3d20bb1f48052ac`, based on official upstream `f79b26ccbb3116b052544666a181012fb45dc49b`; patch `05016f6a951ed208895373ac1a0f82dd763026c4ff630b3f156e34224b904d49`, restored tree `acf7459e72cef50d8daadb8dfa9b640ed73e6878`. Restoration verified 9,711 regular files plus one materialized link and exact Git modes/tree. Physical Windows symlink creation is not established. Exact dependency inputs remain in the [lock](../patches/codex/upstream.lock.json).

| Executed scope | Recorded result and boundary |
|---|---|
| Protocol generation/unit checks | Stable and experimental generators separately executed;317 PASS, one generator ignored by the ordinary unit command |
| Python SDK |122 PASS,0 FAIL,0 SKIP: generation/drift, API/runtime and RPC serialization; no real provider calls |
| Native focused regressions |180 PASS with local fixtures; launch defaults17 and startup/model63+6 passed in their separate scopes |
| App-server effort integration |7 PASS using the actual compiled executor and local HTTP/WebSocket mocks; not GUI/provider acceptance |
| Default npm test |244 PASS,0 FAIL,0 SKIP with the standard command and concurrency |
| Launcher focused checks |18 PASS across Windows PowerShell/PowerShell7 and exact-companion counterexamples; no app activation |
| CLI plus four companions |Both build stages exit0 with source verified before/after; locked/offline, Rust1.99.1, dev/line-tables-only, jobs2, incremental0 |
| Actual local binary contracts |Desktop26.1027.3384.0 / native0.166.0-alpha.5.1; stable320/experimental466 exports and fresh proof |
| Bundle/Doctor/preflight |1561 inputs, exit0; no Desktop activation or model calls |

The tested CLI SHA-256 is `456a494b3b663b659a15673622d6429f92b8eb63483a7d046790e96c8df2fd2d`. A later manual taskbar launch was observed with that same hash. This does not establish dedicated current-candidate GUI effort, Stop/recovery, compaction/resume or provider qualification; those remain **NOT_RUN**. Automatic restart failed before creating a new recovery capture in a separate local workflow. Its subsequent helper correction and synthetic checks do not prove successful restart, and that private helper is not shipped here.

Initial lock mismatch, compile/API failures and npm attempts121/120/2,221/23/0 and242/2/0 remain preserved privately. The respective npm causes were a missing task-owned fixture-temp variable, sandbox PowerShell refusals and stale Desktop-version fixtures; the final244/0/0 followed correction without changing policy, ACLs or security settings. Counts from overlapping scopes are not added into a product-quality total.

Fresh-PC/setup-installer acceptance, ordinary GUI `native_task_delivery` and exact published-commit CI remain unverified. Earlier0.165 GUI results do not transfer to these bytes. A metadata comparison of80 migration checksums across seven private databases does not establish database integrity, a new recovery capture or restoration. The patch itself contains78 SQL paths preserving deployed checksum bytes, a different count.

The full native patch has not completed independent review. No full independent security audit, bit-identical rebuild, provider-internal effort, general quality/savings or long-term reliability is claimed. The original historical PowerShell failure cause and launch-manifest byte hash remain UNKNOWN; the historical452ms request elapsed is not UI-click latency. Small private quality samples retain their limits.

This record covers local checks performed before publication of source preview `0.1.0-preview.4`; it is not the live status of remote CI. The Release identifies its actual published commit and exact-commit CI result. The prepared public source copy independently passed the same default npm244/0/0 command, complete9,711-file source verification and source-only Doctor (`bundle:not_built`); the earlier bundle/proof remain separate immutable evidence. The [build guide](build.md) describes local reconstruction; executables and private runtime/recovery evidence are excluded. The0.163/0.164/0.165 machine-readable snapshots retain their original identities and are historical evidence.

## Historical 0.165 root-bound source and Desktop 6621 — local snapshot

Native identity `4cbf74d39c9072f013b0b0eb844b1ee7253e1eaefa222010ccc382b4d12596ff`, patch `36d2595f5ed124146c023abb3ba05fe64c35bfed45010640d6967c4614754345`, restored content/mode tree `e5e2d55d8614efd7cb829938bd4423d5f5431d35`: 180 delta paths (163 modified, 17 added), 9,523 regular files and one materialized link. Official upstream and Cargo.lock remain fixed by the [lock](../patches/codex/upstream.lock.json). The stale 176-path lock summary is corrected in this public source copy; native patch, file manifests, runtime and test code are unchanged.

The existing five-file build includes CLI `a8d1bf393335df40a534b035b22271087e3bbd81baf7447f0204dba3c13f915a`. The Desktop-only refresh to 26.1023.6621.0 reused those binaries, with fresh stable320/experimental460 contract exports, default npm test243/0/0, Doctor verified and PreflightOnly1561 PASS. These checks belong to the preserved pre-count-correction lock/bundle, not a newly built bundle of this source copy. Whole-lock build binding remains strict: use the supported wrapper, bundle and fresh proof sequence for any new bundle; do not rewrite the historical record.

The user's taskbar launch and subsequent Main response completions and Luna judgments were observed on that existing layout. Automatic restart stopped before snapshot creation with `memory_source_changed_before_capture`; the original changed fields remain UNKNOWN. Private restart diagnostics, not shipped in this source preview, retain strict source comparison and record non-sensitive change kinds/counts. Their new synthetic memory39 and adapter52 checks passed; they do not demonstrate operating capture or restart. Dedicated 0.165 GUI effort/Stop/recovery/compaction-resume, fresh-PC setup and exact-publication CI remain unaccepted. Historical 0.163 GUI evidence is not promoted to this candidate.

This is a prepublication local snapshot. Exact published-commit CI must be linked from the eventual Release; none is claimed here. Current source-only documentation/count changes do not create a new native build, proof, GUI test or public release. Original failures, immutable build/proof records and recovery points are retained privately. See [build/provenance](build.md) and [compatibility](compatibility.md).



## Historical source341 / Desktop 6123 snapshot

At that checkpoint, native identity was `341dfcf3b3facb2fa99cc009b9b69f67c67f3fb99a9c090b357c979beaf248a7`, patch `6401f12a013dbeda4f48d29ddbd70f324ed602fb1e6f99a29200802107621910`, restored tree `46506a2e270b9ee75bdbabc38ed195f18f3142ee`. Official upstream remains `360319d8dee62d87e2d59fc0c21805d79519cfed`; the then-current lock owned those historical inputs, while the [current lock](../patches/codex/upstream.lock.json) describes the successor above. These are local checks, not release or live acceptance.

### Executed after the prerequisite correction

| Scope | Observed result |
|---|---|
| Restore |9507 base entries;176 delta paths (160 modified,16 new);9522 regular files plus one materialized link. Full contents/Git modes/tree PASS; physical symlink support not established |
| Native config/default binding |17 PASS: dedicated mode/bridge boundaries, ordinary defaults, explicit opt-outs and managed false |
| Default-path effort integration |7 PASS without fixture feature enables, including High→XHigh→High, pinned baseline, notification/capture agreement and late-decision/manual precedence; mock transport |
| Launcher startup protection |18 PASS including false/missing/query failures and cleanup/no-Desktop paths |
| Actual effective native config |4 PASS: ordinary step=false; Ares step=true; explicit step=false preserved; explicit effort=false preserved. No controller connection or Desktop start |
| Adapter |Offline locked npm restore; unmodified default npm test236 PASS,0 FAIL,0 SKIP |
| Five-file build |Actual wrapper exit0 after source recheck, CLI SHA `82b99555e35124b98d7e9e4d9c4e34e5bbe8cb5f6cb785a032125564f08e03bf`, four companion hashes captured in the build record. Rust1.99.1/dev/line-tables-only/jobs2/incremental0; no scrypt override |
| Separate bundle/proof/checks |1560-artifact bundle, Doctor verified, actual PreflightOnly1560 PASS; fresh stable320/experimental460 exact local protocol proof. The build record says bundle_not_run because bundling/proof ran separately afterward |
| Same-bundle SDK runtime |46 PASS across eight files in156.41s, exit0, using the corrected bundled CLI; localhost mocks, no paid calls |

### Reused prior scopes — not rerun on source341

Prior source888 evidence is reused only for unchanged areas: controller22, activation40, trace12; executor mock HTTP9, model-manager54, protocol33, dispatch3; code-mode gRPC24, history95, hooks22, clock8, storage255, compression26, recorder1 and cold V8 process1; native WebSocket7/compact2; local startup4/cloud2 functions (six scenarios). The earlier SDK non-live272 includes nested MCP239 and leaves three platform cases unexecuted (Windows physical symlink2 with WinError1314; unavailable FIFO1). Six private readonly DB checks retain quick_check=ok and78 exact migrations/additional0; no DB update occurred. These are scoped reuse, not a fresh full native/SDK run or additional tests to sum.

### Preserved failed diagnostic on predecessor888

The predecessor `88886d7b8e97cca63813a984dcf7fc13bcbd7d3f22e88bda34e3a2e1a969b2a8` actually started GUI/backend and attempted one request. StepModelSwitching was false; no native Ares trace or Luna evidence was observed. The user clicked Stop and the turn was interrupted. Native cancellation terminal proof was not established. This is a failed Ares diagnostic, not successful end-to-end control. Corrected-source GUI/provider acceptance remains **NOT_RUN**; that status does not erase the earlier attempt.

### Restart review and remaining limits

Before the next local restart, dot must review the exact corrected candidate/diff/raw tests/apply/rollback, reply, and have findings resolved. Review request and reply are not claimed in this snapshot. Fresh-PC and exact-candidate remote CI remain NOT_RUN. No public push, tag or Release is claimed.

The [machine-readable snapshot](source-validation-165.json) separates these scopes. Earlier adapter failures227/2 and109/118/2, later predecessor229/0/0, compile/invocation failures and historical snapshots remain preserved; they are not changed into corrected-source passes. SQL78 retains deployed CRLF checksum bytes despite matching upstream LF SQL content. No full independent security audit, bit-reproducible build, provider-internal effort, general quality/savings or latency claim follows. Ordinary GUI native_task_delivery remains unobserved. The original historical PowerShell cause and launch-manifest byte hash remain UNKNOWN; historical452ms request elapsed was not UI-click latency.

## Preserved historical records

The details below retain the original0.164/0.163 snapshot wording verbatim. “Current” there refers to its own checkpoint.

<details>
<summary>Preserved historical source snapshots (not current acceptance)</summary>

# What was verified

**Current 0.164 Terra local candidate:** The fixed source was built as CLI plus four companions. Fresh stable320/experimental458 exports, local proof, Doctor and1560-input preflight passed without Desktop activation or model calls. The final direct Node package-script body passed196/196 tests (npm wrapper unavailable). Native models63/controller22/dispatch5 passed; compact/resume6 returned through the platform network-skip guard and remain NOT_RUN. Publication/operating activation are HOLD pending final review. Historical results below remain tied to their original sources.

The lock's `sourcePreparation.sourcePreparation` text records the initial preparation checkpoint; it is preserved provenance, not the current execution result. Current machine-readable results are in [source-validation-164.json](source-validation-164.json). The first full adapter run had194 PASS/2 FAIL from an obsolete startup fixture assertion. Its correction accepts the explicit new preparation status only with GUI NOT_RUN and exact reviewed-source binding; production guards were not relaxed. The final196/196 run supersedes that fixture result without deleting its failure logs.

## Revision 4: local build contract binding — 2026-10-26

The native source and five compiled binaries are unchanged from revision 3. The public build path now validates full prepared source before/after compilation and runs the exact local contract verifier after bundling. Its historical proof is preserved. See [the supported procedure](build.md#build-and-check-the-installed-desktop).

- Final default package-script body: **158 PASS, 0 FAIL/skip**, including 21 local-proof regressions and 24 real setup/build-wrapper cases with synthetic tools (12 per PowerShell host). The existing startup fixture remains 106 checks per host. These counts overlap; do not sum them as separate full suites.
- The local-proof fixtures cover a different binary SHA of the same synthetic source, rejection before validation, wrong source/upstream/version/Desktop identity, required-field/method changes, incomplete exports, export errors, candidate mutation, evidence conflict/tampering and the actual start function's rejection in both PowerShell hosts.
- Actual existing CLI and installed Desktop CLI directly exported stable **320** / experimental **458** schemas and passed complete inventory plus allowed-extension comparison; no native rebuild or model call. A fresh local binding is tied to the exact candidate/bundle/lock/proof hashes. This does not test a second independently compiled real binary.
- Setup/build/installer invocation ordering and failure propagation were exercised through the real scripts with synthetic Rust/Cargo/npm/Node/Appx/V8 commands. The first 24-case fixture run failed because the harness inherited the wrong utility module and used nested script scope; those harness failures were corrected and preserved separately. A preparation helper's UTF-8 read error was also preserved. No actual tool installation, full native build wrapper or current-user registration acceptance is claimed.
- Actual bundle/Doctor verification uses the existing five hash-matched binaries and existing tokenizer. The current user's registration query, actual preflight, GUI/provider, fresh-PC and remote CI remain NOT_RUN in this revision. The direct file-level comparison is not their substitute.

Fallback prose now describes the existing native behavior: retain matching supported last xhigh/max, else supported High, yield to manual ownership, and disable adaptation for invalid catalog/no valid fallback. No native behavior changed.

## Preserved revision 3 local review — 2026-10-26

**Local source/build/static-contract scope passed; operating activation and publication remain HOLD.** This candidate is official 0.164 commit `6905ecede7816e91373e9eabda3f6b0368fc747b` plus the selected 68-path patch, not the historical 0.163 startup backport. Native source `1cd0679d81f0e4d34fc9212ed5f3089fc072b4591a9f460cbfdff4aacd55d7ca` contains 9,455 regular files; the archive symlink is verified separately as link text/Git mode120000.

| Actual revision 3 check | Result / boundary |
|---|---|
| Public `setup.ps1 -RestoreOnly` from the pinned archive into an empty path | PASS: all 9,455 regular-file hashes, one link-text entry, Git modes/tree; patch applied once |
| Direct package-script body `node --test tests/unit/*.test.mjs` | 113 PASS, 0 FAIL/skip, Node24.19.0. npm executable unavailable; wrapper/npm ci NOT_RUN |
| Public startup fixtures | Windows PowerShell106 and PowerShell7 106 checks PASS; synthetic, no app launch |
| Anonymized delivery fixtures | 3 actual native tests PASS on the ccaf predecessor; two private test IDs replaced with a synthetic UUID |
| TUI repair | 3 actual native regressions PASS on the final source: thread routing/invalid ID and unchanged selected effort/no outbound settings |
| Offline final CLI + four companions | All five newly built from the same final source; Rust1.99.1, V8152.2.0, dev, jobs2, incremental0; no download/install |
| Public bundle + Doctor | 1557 artifacts verified; actual CLI version `codex-cli 0.164.0-alpha.11.1`; no Desktop/model/credential query |
| Exact installed Desktop CLI contract | Stable320 / experimental458 schema files PASS with one additional Ares notification schema each. Four raw schema files differ; they match after the existing optional Ares projection. Comparator rules unchanged |

The first CLI build failed with two non-exhaustive TUI notification matches (exit101). Its stderr/source inputs remain separate. The final repair routes the exact thread and does not persist a generation-local lease as the user's baseline. No full legacy TUI indicator support is claimed. Final build success does not erase the original failure.

Earlier core149/RPC23/SDK146 checks are reused within their unchanged source scope; they were not rerun or counted as new final-binary checks. The selected native patch and installed-file schema comparison are not universal behavioral compatibility. See [patch scope](../patches/codex/PATCH_MAP.md).

The exact installed Desktop CLI file is version0.164.0-alpha.11.1, SHA `1103e9e09c71fa2cd0afd6d8f3b9a2d63174fe8efd7cb5bd09f1cb14ef58a098`, under package26.1021.3705.0. Current-user package registration could not be re-read in the default sandbox (access denied). No fresh actual start.ps1 preflight or GUI activation is claimed. A missing/mismatched lock/proof/binary still fails closed.

The existing fixed Cargo collector was used instead of executing the full public build-native wrapper, so its rich cache record was not overwritten. The wrapper's equivalent arguments/source connection were reviewed; a full fresh setup is NOT_RUN. The verified existing tokenizer and V8 pair were reused. Original SDK CRLF patch warnings and Windows WinError1314 physical-symlink limitation remain visible.

Exact-candidate CI, fresh-PC install, live GUI/provider acceptance, full independent native patch review and unported historical behavior remain NOT_RUN/REVIEW_PENDING. No push/tag/Release, operating replacement, DB/auth/ACL change or model request occurred. [Machine-readable scope](startup-policy-qualification.json) and [compatibility](compatibility.md) separate these boundaries.

The historical d9 startup-backport candidate remains preserved: its stable319/320 and experimental453/458 comparison FAILED and its actual guard rejected Desktop3705. Those are not failures or passes of this new source. The original earlier PowerShell failure cause and historical launch-manifest byte hash remain UNKNOWN.

## Local source checks on 2026-10-22

Source `08fe5b09021c717e28b516e4f3c993d976413e2d` completed all 96 unit tests
with zero failures or skips, and Node syntax checks for all 27 tracked `.mjs`
files. Existing Node 24.19.0 ran the exact `node --test tests/unit/*.test.mjs`
package-script body with the documented isolated test temp/Python settings.
The npm executable was unavailable, so the npm wrapper and `npm ci` were not
run; existing locked gpt-tokenizer 4.0.0 was used and no tool was installed.

`node scripts/doctor.mjs` passed with `bundle: not_built`, no native version
execution, no credential read, no Desktop start and no model calls. This verifies
the source lock checks performed by Doctor, not a newly built bundle or GUI.
The subsequent publication-manifest/document-only commit retains the tested
code bytes. Its sorted source inventory excludes the manifest itself and keeps
native/GUI preparation statuses unchanged. Exact-commit remote CI and final
artifact acceptance remain separate; nothing was pushed or published.

## Desktop 26.1016.6573.0 integration observation

The [2026-10-22 record](integration-20261022.md) describes one real GUI user turn
in an existing synthetic Codex conversation on source `92d57592`. It includes
Luna evaluation, native medium effort application, Main completion, matching
native/canonical user and assistant digests, exact search IDs and automatic
local Qwen graph provenance. It is separate from the historical preparation
and release snapshots below. It does not qualify later source revisions or
new-draft Ares selection, and it is not a general quality or latency claim.

## Historical 0.1.0-preview.2 preparation snapshot

The native base is official Codex **0.163.0**, commit `83086188ae0614bd882818ff1aa23f3194962012`; the observed registered Desktop is **26.1013.4894.0**. The original release source lock owns that historical identity; the current lock describes the separate 0.164 candidate.

**Exact-public restoration: 9,193 files/modes; adapter tests: 95 PASS. Isolated npm ci, bundle/Doctor and 1,557 preflight checks PASS using the five hash-matched existing binaries; no native rebuild. Fresh exact-public GUI/provider acceptance is NOT_RUN.** Private-runtime evidence is separate. This is a prepublication local validation snapshot: remote CI was not run at this snapshot. The Release links the exact published commit CI result; this snapshot does not describe later CI status. Preparation adds no paid calls.

| Existing observation | Result | Boundary |
|---|---|---|
| Private-runtime GUI Stop on fixed 0.163 native | Cancelled request-log elapsed 452 ms; not measured click latency; extra Main generations in the cancelled turn: 0 | Observed cancellation, not proof about every provider/tool interruption |
| Same-conversation recovery | Subsequent response completed in 3,001 ms; expected visible marker observed | One bounded recovery sequence, not a latency guarantee |
| Earlier GUI Medium and compaction/resume | Passed on the same fixed native source | Distinct from a fresh public-layout run |
| Accepted native task delivery | Supported by isolated RPC checks | Ordinary GUI generation of this delivery path was not observed |
| GUID completion/error propagation and backend continuity | Separate corrective evidence supports unique launch completion and full live process identity checks | Does not identify the original PowerShell error cause |

The original PowerShell error cause and historical launch-manifest byte hash remain **UNKNOWN**. New receipts do not reconstruct old failures or prove old input bytes.

The small later three-task comparison does not establish general quality equivalence or savings. No general cost, quality, response-version, throughput or long-term stability conclusion follows from the functional checks. Billed cost is unmeasured.

### Known issues and unverified behavior

- Fresh-PC setup and the project-local Rust installer branch remain unaccepted.
- Default-launch implementation checks and private-runtime observations do not establish GUI/provider acceptance of the exact public folder.
- Ordinary GUI generation of native task-delivery input was not observed; isolated RPC coverage has a narrower scope.
- Prior evaluator-input failures/timeouts are not all declared fixed. Missing or unavailable evaluation still needs correct baseline fallback; one successful delivery path does not prove every input source.
- Compaction/resume acceptance covers the matching fixed native source and observed cases, not every alias, historical conversation or future Desktop version.
- A prior remote cross-host task-message parsing failure remains unresolved; this preview claims no universal messaging repair.
- Provider stream failures may recover later in a turn. Availability and zero latency are not guaranteed.

Public evidence excludes conversations, auth, databases, machine paths, process command lines and raw private logs. Source hashes support identity checks, not semantic reproducibility of private workload trials. See [privacy](privacy.md).

## Historical preview.1 acceptance — 2026-10-16

The previous source preview used reviewed candidate `5b5b477d13521dd5286017bd14f4425a36ac2634`, native **0.162.0-alpha.17.2**, and registered Desktop **26.1007.9446.0**. These observations belong to that earlier candidate and are not 0.163 test counts.

| Check | Historical result |
|---|---|
| Exact native restoration | 9,013 files; matching contents and Git modes/tree. Content SHA-256 `df43b9cd4e6364a46a07d6d4985d1d8d4249c5f8e147485e0b4ffb03c17baa0e`; tree `c66dbe4b5edc376cd2c8e428959de43f1a36aeb0` |
| Dependencies/tests | Actual npm ci; full suite 82 passed, zero failed/skipped |
| New-output build | CLI and four companions; existing compiler/download/source caches available, incremental OFF |
| Doctor/preflight | Passed; 1,557 input checks. Local native SHA-256 `51b0fe22f934145e363b29c3c05ebaf08549d46cc771aa7d7028082aa3f581cf` |
| GUI/provider | Existing registered MSIX/Node, explicit packaged launch; scheduled same-conversation follow-up completed a real GPT-6.1 Sol response with Luna recommendation/capture/request effort xhigh |
| Return | Normal exit, original operating launcher and completed operating Main response |
| Release CI | [Run 38833918204](https://github.com/M-T-D-N/codex-ares-windows/actions/runs/38833918204) passed for `fa128fc50e095eb26251665eb3e4978874f80901` |

The immutable `v0.1.0-preview.1` tag/assets retain their original identity. Later documentation/startup changes and CI runs are separate. The old GUI trial was not a fresh-PC setup or an independent default environment-handoff test. Initial test runs had missing dependency/temp configuration and sandbox failures before the final accepted run; these failures are not counted as passes.

## Historical local runtime aggregate — 2026-10-10

[runtime-validation.json](runtime-validation.json) retains the fixed-cutoff 0.162/Desktop26.1007.2314.0 aggregate: 173 fully linked Luna→capture→send→completed-response→cleanup generations, zero effort mismatches among those chains, 49 completed baseline fallback responses and eight turns with later successful judgments. One inherited-effort case lacked prior-response evidence and remains UNKNOWN. These are generation/turn observations, not 173 completed user tasks.

Request effort follows the last transmitted configuration update, otherwise the previous response chain; baseline is initial only without a prior response. In-flight, cancelled, stale and incomplete chains are excluded from linked success. Historical zero context-phase events are not a measured speedup. [Pilot results](pilot-results.md) preserve the earlier task comparisons and negative Jev results; none establish a general cost/quality advantage.

## Historical default-command follow-up

On the same allowed Windows host/isolated layout, unmodified `npm test` passed 95/95 on 8f853a6 and again after the review fixes, without concurrency overrides. The earlier sandbox 80 PASS/15 FAIL and serial host 95 PASS remain distinct. No serial policy is adopted; package/CI/docs retain `npm test`. Public-source launch fixtures passed 84 checks in each Windows PowerShell and PowerShell 7 host; these are function/contract tests, not an actual Desktop launch. The cancelled request elapsed starts at native attempt preparation, not the UI click.

## Historical exact-commit CI failure and local correction

The submitted 090221c6b48b77708a5bbc5d5614b1e884e46628 failed [CI run 39348719107](https://github.com/M-T-D-N/codex-ares-windows/actions/runs/39348719107): npm ci passed, but both startup fixtures failed because multiple Node application paths were coerced into one string. No tag/Release was created. The launcher now selects the first application; a two-Node PATH fixture reproduces the old failure and passes after the fix. Local default npm test: 95 PASS; both PowerShell hosts: 86 checks PASS. At that historical snapshot, the correction awaited review and exact-commit remote CI; this is not the current remote status.

</details>
