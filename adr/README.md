# Architecture Decision Records

This directory contains Architecture Decision Records (ADRs) for Planx 4.0.

## Index

| ADR | Title | Status |
|-----|-------|--------|
| [001](001-static-dag-pipeline.md) | Replace Linear Pipeline with Static DAG | ACCEPTED |
| [002](002-merge-batch-alignment.md) | Batch Alignment at Merge Nodes — FIFO Pairing | SUPERSEDED by ADR-005 |
| [003](003-broadcast-copy-semantics.md) | Broadcast Copy Semantics — Independent Copy | SUPERSEDED by ADR-005 |
| [004](004-runtime-foundation.md) | Runtime Foundation | ACCEPTED |
| [005](005-batch-identity-and-merge.md) | Batch Identity and Merge | ACCEPTED |
| [006](006-stage5b-runtime-architecture.md) | Stage 5B Runtime Architecture Freeze | ACCEPTED |
| [007](007-edge-channel-contract.md) | Edge Channel Contract | ACCEPTED |
| [008](008-plugin-discovery-protocol.md) | Plugin Discovery Protocol | ACCEPTED |
| [009](009-component-model.md) | Component Model & PipelineSpec Reference | ACCEPTED; selected clauses amended by ADR-017 |
| [010](010-config-schema.md) | ConfigSchema | ACCEPTED; selected clauses amended by ADR-017 |
| [011](011-capabilities-visibility-documentation.md) | Capabilities, Visibility & Documentation | ACCEPTED |
| [012](012-component-reference-runtime-node.md) | Component Reference in RuntimeNode | ACCEPTED |
| [013](013-discover-schema-rpc.md) | DiscoverSchema RPC (table/column discovery) | ACCEPTED; selected clauses amended by ADR-017 |
| [014](014-rust-plugin-language-not-engine-rewrite.md) | Rust as Plugin Language, Not Engine Rewrite | ACCEPTED |
| [015](015-runtime-modes-external-grpc-not-universal-dataplane.md) | Runtime Modes: External gRPC, Not Universal Dataplane | SUPERSEDED by ADR-017 |
| [016](016-multi-sink-completion-ack.md) | Multi-Sink Fan-Out Completion, ACK, and InFlight Semantics | ACCEPTED; delivery amended by ADR-017 |
| [017](017-builtin-typed-data-integration.md) | Builtin-only official integration and typed delivery | ACCEPTED |
| [018](018-versioned-managed-connection-runtime-leases.md) | Versioned managed PostgreSQL runtime leases | ACCEPTED |
| [019](019-execution-definition-snapshots-and-bounded-history.md) | Execution definition snapshots and bounded history reads | ACCEPTED |
| [020](020-designer-source-in-engine.md) | Designer source in Engine | ACCEPTED |
| [021](021-complete-read-delivery.md) | Completed read publication | ACCEPTED |
| [022](022-window-publication.md) | Window publication and receipt verification | ACCEPTED |

## Reading Order

For implementers, read in this order:

Read **ADR-017 first** for the current approved integration scope and precise supersessions. Older accepted ADRs retain only provisions not superseded there. Implementation status belongs in the M0-M7 evidence matrix, not in historical stage labels.

1. **ADR-001** — Why DAG? What topologies are supported?
2. **ADR-004** — How does the runtime execute? (execution, parallelism, delivery, failure, tenant, backpressure, ordering)
3. **ADR-005** — How does data flow through the DAG? (BatchID, broadcast, merge, ACK)
4. **ADR-006** — How is the runtime structured to deliver ADR-004/005? (Single Runtime, RuntimeBatch, MergeState, Scheduler, InFlight) — **read before Stage 5C implementation**
5. **ADR-007** — Edge channel element type, capacity, ownership — **read before writing any edge-channel code**
6. **ADR-008..013** — Plugin Discovery Protocol (self-describing plugins, Component model, ConfigSchema, Capabilities/Visibility/Documentation, Component reference propagation, DiscoverSchema) — **read before implementing the plugin protocol**
7. **ADR-014** — Rust is a future plugin language; the engine stays Go
8. **ADR-015** — Historical runtime modes; superseded by ADR-017
9. **ADR-016** — Multi-Sink fan-out: completion ledger, ACK, InFlight (extends ADR-005 §4 + ADR-006 §5) — **read before relaxing Sink cardinality**
10. **ADR-018/019** — PostgreSQL runtime reuse and execution-definition snapshot/history read decisions
11. **ADR-021/022** — Complete reads, publication of bounded windows and verification of the original receipt

## Status Legend

| Status | Meaning |
|--------|---------|
| PROPOSED | Under discussion, not yet accepted |
| ACCEPTED | Approved and binding |
| SUPERSEDED | Replaced by a newer ADR; retained for historical record |
| DEPRECATED | No longer applicable |

## Format

Each ADR follows the format:

```
# ADR-NNN: Title

**Status:** ACCEPTED | PROPOSED | SUPERSEDED | DEPRECATED
**Date:** YYYY-MM-DD
**Deciders:** ...

## Context
## Decision
## Consequences
## References
```
