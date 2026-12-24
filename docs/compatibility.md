# Windows Desktop compatibility

The package version guard targets Desktop 26.1218.6710.0 x64. The native CLI and all four companions use Codex 0.180.0 and the [same build lock](../patches/codex/upstream.lock.json). An adjacent Desktop or system executable requires separate qualification.

The pinned Desktop reference exports 335 stable schemas and 501 experimental schemas. The Ares protocol comparison permits one additional notification, `turn/reasoningEffort/updated`, with its reviewed document and the corresponding entries in the existing aggregates. Every other schema must match. Each build must export both contracts from its own executable and check them against the installed Desktop before startup.

A current backend observation requires the same-session Desktop → NodeService → candidate app-server relationship, the expected executable hash and matching run identities. The historical direct-child shape is diagnostic on this version. A catalog entry establishes availability at lookup time. Selection rechecks the current provider and evaluator. [Validation](validation.md) records live observations separately from synthetic contracts.

## Local Work on the same PC

The Ares launcher passes its CLI path to the entire Desktop process. On Desktop 26.1120.6357.0, this also affected registered Core selection and the executable used for Local Work. In an earlier Ares run, the model app-server and the remote executor both ran the Ares CLI. Local Work connected, but its PowerShell command failed before the shell started. The preview.7 correction retains that launcher setting. This preview targets only 26.1218.6710.0. Local Work was not qualified on that version. A local shell or a successful Ares preflight does not test this remote path.

Keep the standard Desktop launcher for PCs that depend on Local Work. Qualifying this combination requires a supported way for Desktop to select the Ares app-server separately, followed by a real GUI model and effort selection, a reply in that turn, and a successful remote PowerShell command on the same launch.
