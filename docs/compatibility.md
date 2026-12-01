# Windows Desktop compatibility

The package version guard targets Desktop 26.1120.6357.0 x64. The native CLI and all four companions use Codex 0.171.0-alpha.13.2 and the [same build lock](../patches/codex/upstream.lock.json). An adjacent Desktop or system executable requires separate qualification.

The pinned Desktop reference exports 331 stable schemas and 483 experimental schemas. The Ares protocol comparison permits one additional notification, `turn/reasoningEffort/updated`, with its reviewed document and the corresponding entries in the existing aggregates. Every other schema must match. Each build must export both contracts from its own executable and check them against the installed Desktop before startup.

A current backend observation requires the same-session Desktop → NodeService → candidate app-server relationship, the expected executable hash and matching run identities. The historical direct-child shape is diagnostic on this version. A catalog entry establishes availability at lookup time. Selection rechecks the current provider and evaluator. [Validation](validation.md) records live observations separately from synthetic contracts.
