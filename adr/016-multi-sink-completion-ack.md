# ADR-016: Multi-Sink Fan-Out Completion, ACK, and InFlight Semantics

**Status:** ACCEPTED
**Amended:** [ADR-017](017-builtin-typed-data-integration.md), 2026-09-08, supersedes unconditional at-least-once, replay-stable BatchID and conflation of batch completion, source acknowledgment and InFlight release. Required-terminal-sink topology is retained. The original decision below is historical context for those amended provisions.
**Date:** 2026-08-02
**Deciders:** Execution-Chain Architect
**Extends:** ADR-005 §4 (ACK), ADR-006 §5 (InFlight)
**Related:** ADR-001 (Static DAG), ADR-004 §4 (Fail Fast), ADR-007 (Edge Channel Contract)

---

## Context

ADR-001 froze the static DAG with **exactly one Source and exactly one Sink**. The runtime (ADR-004/005/006/007) couples three concerns in a single place — `runSinkNode.writeOne`: a successful `Sink.WriteBatch` immediately (1) ACKs the Source, (2) releases the one InFlight token acquired at Source emission. With a single sink, "this sink wrote the batch" ⟺ "the batch is fully sunk", so the coupling is correct.

Users need **fan-out to multiple terminal Sinks** (e.g. CDC → warehouse + Kafka + archive) without reading the source three times. This requires relaxing Sink cardinality to ≥1. With N sinks, a batch is broadcast to N sink channels; each sink independently succeeds or fails. The single-sink coupling breaks: ACK would fire N× and the InFlight token would be released N×, violating the frozen 1-acquire/1-release cardinality invariant (ADR-006 §5) and the batch-scoped ACK contract (ADR-005 §4).

This ADR generalizes the completion/ACK/InFlight model to N required terminal Sinks. It **extends** ADR-005 §4 and ADR-006 §5 — the N=1 case is unchanged.

---

## Decision

### §1 Sink Cardinality

A DAG has **1 Source** (unchanged, ADR-001) and **≥1 Sink**. Each terminal Sink is **required**. Multi-Sink is **required broadcast/fan-out**: for each BatchID, every reachable terminal Sink must receive the batch. There are:

- no optional Sinks
- no best-effort Sinks
- no round-robin / load-balanced Sink mode
- no partial ACK
- no Sink selection or conditional routing

The DAG topology fully determines delivery. This is fan-out, not workflow.

### §2 Completion Model

For each BatchID, the engine tracks per-Sink write completion in an engine-internal **per-batch completion ledger** (keyed by BatchID, never on the wire). A batch is **complete** when **every required terminal Sink** has written it successfully. The "required sinks" set is the set of all Sink nodes (computed once at DAG build time).

### §3 ACK (extends ADR-005 §4)

The Source ACK is emitted **once**, only after the batch is complete (all required Sinks written). With N sinks, ACK fires at completion, not per-sink-write. The count/window values remain `(1, 1)`. ACK stays non-blocking and batch-scoped.

> ADR-005 §4 reads unchanged for N=1. For N>1, "the batch is durably sunk" means "all required Sinks have written it", not "any Sink has written it".

### §4 InFlight Release (extends ADR-006 §5)

The single InFlight token acquired at Source emission is released **once**, exactly when the batch becomes complete (§2). This generalizes the 1-acquire/1-release invariant from "1 release per sink-write" to "1 release per all-required-sinks-written". The default (64) and range (16..1024) are unchanged.

### §5 Failure — Fail Fast (ADR-004 §4, unchanged)

Any Sink write failure fails the entire run: the run context is cancelled, sibling goroutines stop, **no ACK is emitted for the failed BatchID**, the InFlight token is released in the cancellation path (not via completion). There is no partial ACK and no "continue with remaining Sinks".

### §6 Replay & Idempotency (consequence of At-Least-Once)

Delivery is **At-Least-Once** (ADR-004 §3). Multi-Sink amplifies its consequence:

> If Sinks A and B succeed for a BatchID and Sink C fails, the run fails with no ACK for that BatchID. On replay, A and B **will receive the same BatchID again**.

**Therefore every Sink component MUST implement idempotent side-effects.** Planx does NOT provide:
- cross-Sink atomic commit
- distributed transaction
- exactly-once multi-Sink delivery
- persistent per-Sink completion recovery

### §7 Backpressure (ADR-004 §6, ADR-007 — unchanged mechanisms)

A slow required Sink backpressures the Source through the existing frozen chain:

```
slow Sink: WriteBatch blocks
  → its in-channel (cap = DefaultEdgeBuffer = 16, ADR-007 §2) fills
  → the upstream node blocks in send()
  → InFlight tokens (default 64, ADR-006 §5) are not released for stuck batches
  → InFlight semaphore fills → Source emission blocks
  → no ACK → Source flow window exhausts → Source ReadBatch blocks
```

Bounded at every hop. No drops, no unbounded buffering, no bypassing a slow required Sink, no ACK before all required Sinks complete.

### §8 Completion Ledger Lifetime

- Created when the Source emits a batch (seeded with the required-sinks set).
- Each successful Sink write removes that Sink from the batch's remaining set.
- Deleted when `remaining` is empty (complete → ACK + InFlight release).
- On Fail-Fast cancellation, abandoned ledgers are not completed — their InFlight tokens are released by the run-teardown path (ctx cancellation), never via the completion path. A `released` guard prevents double-release.

---

## Consequences

- **Engine:** `runSinkNode.writeOne` is refactored — WriteBatch no longer ACKs/releases directly; it marks the Sink done in the completion ledger, and ACK+release fire at completion. A new `batchCompletion` ledger is added (engine-internal).
- **Validators:** Sink cardinality rule V-006 relaxes from `== 1` to `>= 1` (one line in three validators). V-019 reachability reverse-BFS seeds from the sink *set*.
- **Designer:** allows ≥1 sinks on the canvas (validation + `addNode` append instead of replace).
- **Proto / SDK / SPI:** unchanged. Each Sink is already a distinct session; BatchID is engine-internal; `WriteBatch` already returns success/failure. No new RPC, no new message.
- **PipelineSpec / RuntimePipelinePlan / RuntimeError structs:** unchanged. Only the V-006 validation rule text changes.
- **Users:** gain multi-Sink fan-out. Must make Sinks idempotent (§6).

### Why this is not a general workflow engine

Multi-Sink adds only required broadcast to terminal nodes. It introduces zero routing logic, zero conditional edges, zero Sink selection, zero partial success. The DAG topology fully determines delivery. This is the minimum generalization of "one sink" to "N sinks, all required".
