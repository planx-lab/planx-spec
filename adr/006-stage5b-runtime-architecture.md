# ADR-006: Stage 5B Runtime Architecture Freeze

**Status:** ACCEPTED
**Date:** 2026-06-21
**Deciders:** Planx 4.0 Architecture Editor
**Implements (at runtime layer):** ADR-004, ADR-005
**Anti-pattern record:** rejects the parallel `dagEngine` experiment (Stage 5A)

---

## Context

Stage 5A produced a second, parallel runtime (`dagEngine` + `engineNode` +
`sourceNode`/`processorNode`/`sinkNode` fakes) alongside the existing
`Runtime → dagExecutor → NodeInstance` runtime that already drives real plugin
processes over gRPC.

**This is rejected.** Planx has exactly ONE runtime. DAG is not a second
runtime — it is a **scheduling upgrade to the existing Executor**.

This ADR freezes the structural contracts that the Stage 5C upgrade of the
existing `dagExecutor` MUST satisfy. No code is written here. Stage 5C will
upgrade `dagExecutor` (and only `dagExecutor`) to honor these contracts and
will delete any parallel-runtime artifacts.

The existing runtime already provides the integration substrate:
- `Runtime.Start` → bootstraps plugin processes, dials gRPC, creates sessions
- `NodeInstance` → per-node gRPC clients (`SourceClient`/`ProcessorClient`/`SinkClient`)
- `SourceRuntime` → `NextBatch()` / `Ack()`
- `dagExecutor` → `topologicalSort` (Kahn) + `computeLevels`, currently driven
  round-based via `executeLoopStep` with sequential-chaining merge

Stage 5C reworks the **execution driver** inside `dagExecutor` only.

---

## Decision

### §1 Single Runtime Principle (FROZEN)

DAG execution lives **inside the existing `dagExecutor`**. There is no
`dagEngine`, no second node abstraction, no fake-driven parallel core.

```
Runtime
└── Executor (dagExecutor)
      ├── Scheduler           (NEW — Kahn levels → goroutine-per-node)
      ├── NodeInstance map    (existing — real gRPC clients)
      ├── RuntimeBatch        (NEW — lineage wrapper, see §2)
      ├── MergeState          (NEW — BatchID join, see §4)
      └── InFlight limiter    (NEW — see §5)
```

What changes in Stage 5C: the `executeLoopStep` round-based driver is replaced
by a goroutine-per-node, bounded-channel-per-edge driver. What does NOT
change: `Runtime`, `NodeInstance`, `SourceRuntime`, gRPC clients, process
pool, session lifecycle, bootstrap, `CloseSessions`.

---

### §2 RuntimeBatch (FROZEN)

`pb.Batch` (v4/common.proto) is the **only** transport entity. The Plugin
Protocol is frozen and a plugin never sees a BatchID.

The engine wraps `pb.Batch` with engine-internal lineage metadata. There is
no new batch type, no payload extraction, no `pb.Batch ↔ batch` conversion.

```
RuntimeBatch {
    BatchID     string      // lineage ID (UUID v7), assigned at source receipt
    TenantID    string      // tenant scoping (ADR-004 §5)
    ExecutionID string      // pipeline-run scoping
    Raw         *pb.Batch   // the frozen transport entity; immutable pointer
}
```

`BatchID`, `TenantID`, `ExecutionID` are fixed fields. Trace, Metric, Replay,
Dead-Letter, and Debug-Snapshot subsystems all key on this triple, so it is
frozen now to avoid future structural churn.

**Three-Layer Batch Model.** `RuntimeBatch` is the Runtime layer of a frozen
three-layer model (declared in ADR-005 §1):

- **Transport** (`pb.Batch{payload}`) — the only network entity; plugins see only this
- **Runtime** (`RuntimeBatch`) — engine-internal; this type
- **Logical** (`Batch{ID, ParentID, Payload, Metadata}`) — conceptual / spec only; NOT materialized in Stage 5C

`RuntimeBatch.BatchID` ↔ Logical `ID`; `RuntimeBatch.Raw.Payload` ↔ Logical
`Payload`. `TenantID` / `ExecutionID` are engine-scope fields promoted out of
Logical `Metadata` for direct indexing. `ParentID` and `Metadata` are OUT OF
SCOPE for Stage 5C (ADR-005 §1) — deferred to when Trace/Replay/DLQ are built.

| Rule | Description |
|------|-------------|
| `Raw` is never unwrapped | The payload stays inside `*pb.Batch`; the engine passes `Raw` to gRPC calls verbatim |
| `BatchID` is engine-internal | Assigned once when `SourceRuntime.NextBatch` returns; carried in `RuntimeBatch`, never serialized into `pb.Batch` |
| One wrapper, one transport type | No `batch` struct aliasing payload; no parallel type hierarchy |

Rejected: a standalone `batch{id, payload}` type that detaches payload from
`pb.Batch` (creates a conversion boundary and drifts from the frozen
transport).

---

### §3 Scheduler (FROZEN)

Topological scheduling integrated into `dagExecutor`:

```
1. Kahn topological sort (existing topologicalSort) → validates DAG
2. computeLevels (existing) → execution levels (for bootstrap/teardown order)
3. One goroutine per node
4. One bounded channel per directed edge
5. Data dependency via channels: a node processes a RuntimeBatch only after
   its predecessor sent it
```

| Property | Rule |
|----------|------|
| Goroutine per node | One goroutine per `NodeInstance`; single-threaded per node (ADR-004 §2) |
| Bounded channel per edge | Each `Edge{from,to}` gets one `chan *RuntimeBatch` of capacity = `DefaultEdgeBuffer` (ADR-007 §2); distinct from the InFlight limit (§5) |
| Parallel branches | Independent nodes run concurrently (ADR-004 §2) |
| FIFO per node | A node emits in the order it receives (ADR-004 §2) |

The `computeLevels` output is used for **bootstrap and `CloseSessions` ordering**
(existing `dagExecutor.CloseOrder`), not as a global execution barrier. Across
batches the engine is pipelined (ADR-005 §4: ACK does not block the next
emission). Within a single RuntimeBatch, topological data-dependency order is
preserved by the channels.

---

### §4 MergeState (FROZEN)

Merge aligns by **BatchID equality**, not by lockstep round or arrival timing.

Each node with in-degree > 1 maintains `map[BatchID]*MergeState`:

```
MergeState {
    BatchID   string
    Expected  int                  // = in-degree of the node
    Arrived   int                  // count of edges that delivered this BatchID
    Parts     []*RuntimeBatch      // indexed by incoming edge order; nil until filled
}
```

Algorithm:

```
on arrival of RuntimeBatch{BatchID} on edge i:
    st := states[BatchID]           // create if absent (Parts len = Expected)
    st.Parts[i] = batch
    st.Arrived++
    if st.Arrived == st.Expected:
        delete(states[BatchID])     // free memory promptly
        release inflight token      // memory bounded by construction
        merged = concat(st.Parts in slice order)
        invoke node.Process / Sink.Write with merged (BatchID preserved)
```

| Property | Rule |
|------|------|
| Alignment key | `BatchID` exact equality (ADR-005 §3) |
| No timing dependence | A fast branch does not block on a slow branch's *current* batch; it accumulates parts per BatchID independently |
| Memory | `states` map size is bounded by InFlight limit (§5): at most InFlight distinct BatchIDs in flight |
| Emit | Exactly one merged RuntimeBatch per completed BatchID (WaitAll) |
| No partial merge | A BatchID is emitted only when `Arrived == Expected`; never N-1 |
| No timeout | Indefinite wait per BatchID (ADR-005 §3 Out-of-Scope) |
| Caller guarantees (`add`) | (1) `0 <= edgeIndex < Expected`; (2) each edge contributes AT MOST ONCE per BatchID. Violation is a programming error (fail fast) |

Rejected: lockstep blocking-receive (depends on every edge delivering the same
BatchID in the same round — an ordering assumption; breaks under asymmetric
branch latency).

---

### §5 ACK & InFlight Limit (FROZEN)

ACK is **batch-scoped** and **non-blocking**, bounded by an in-flight limit.

```
ack(BatchID) is recorded AFTER:
  1. Sink.Write(Raw) for BatchID returns success
  2. All MergeStates for BatchID have completed (Arrived == Expected)
  3. All descendant paths of BatchID terminated
```

The source MAY emit the next RuntimeBatch before the previous is acknowledged
(ADR-005 §4). The number of unacknowledged RuntimeBatches is bounded by the
**InFlight limit**:

| Parameter | Value |
|-----------|-------|
| Default InFlight | 64 |
| Configurable range | 16 .. 1024 |
| Enforcement | Source emission gated by a semaphore of size InFlight |

> **Multi-Sink (ADR-016 §4):** the InFlight token is released **once per batch**,
> at completion (all required terminal Sinks written), not once per Sink write.
> The 1-acquire/1-release invariant is preserved — generalized from "per write"
> to "per all-sinks-written". Default and range unchanged.

Backpressure chain (ADR-004 §6):

```
InFlight exhausted
  → SourceRuntime.NextBatch blocks (semaphore acquire)
  → bounded edge channels fill
  → upstream nodes block on channel send
```

| Rule | Description |
|------|-------------|
| Bounded `map[BatchID]MergeState` | At most InFlight entries (§4); no OOM from a slow merge branch |
| No drop | Blocked, never discarded (ADR-004 §6) |
| ACK ≠ backpressure signal | ACK records completion; the InFlight semaphore is the backpressure mechanism |

Rejected: unbounded in-flight (source emits faster than merge drains →
`map[BatchID]` grows without bound → OOM).

---

### §6 Edge Channel & Memory Ownership (FROZEN)

| Aspect | Rule |
|--------|------|
| Edge channel | `chan *RuntimeBatch`, capacity = `DefaultEdgeBuffer` (16, ADR-007 §2); distinct from the InFlight limit (§5) |
| Engine-internal sharing | Broadcast sends the **same `*RuntimeBatch` pointer** to every out-edge (ADR-005 §2); the struct is immutable |
| `pb.Batch` immutability | `RuntimeBatch.Raw` is never mutated; plugins receive the protobuf as-is |
| Cross-process copy | Arises only at the gRPC boundary via protobuf serialization; the engine performs no manual `copy()` |
| Ownership | The producing node's goroutine owns the `RuntimeBatch` until it is sent on all out-channels; receivers treat it read-only |

---

## Consequences

### Positive

- **One runtime**: DAG is a scheduling upgrade to `dagExecutor`; no parallel
  core to drift, no fake/real divergence
- **`pb.Batch` stays canonical**: no transport-type proliferation
- **Memory-bounded merge**: `map[BatchID]MergeState` capped by InFlight limit
- **Correctness by construction**: MergeState joins on BatchID equality, not
  timing — survives asymmetric branch latency (the LLM-slow-branch case)
- **Reuses existing substrate**: `topologicalSort`, `computeLevels`,
  `NodeInstance`, `SourceRuntime`, bootstrap, `CloseSessions` are preserved

### Negative

- **Stage 5C touches the live executor**: `dagExecutor.executeLoopStep` (and
  its sequential-chaining merge) is replaced; this is the highest-risk change
  in the runtime and needs careful migration
- **InFlight default is a guess**: 64 is a starting point; real workloads may
  need tuning (configurable 16..1024)
- **ACK reordering**: with pipelining, `ack(s2)` may precede `ack(s1)`;
  monitoring must track by BatchID

### Neutral

- Plugin Protocol unchanged (`pb.Batch` untouched)
- `model.Pipeline` / `model.Node` / `model.Edge` unchanged
- Config opaqueness unchanged

---

## Anti-Pattern Record: dagEngine (REJECTED)

Stage 5A introduced a parallel runtime (`dagEngine`, `engineNode`,
`sourceNode`/`processorNode`/`sinkNode` interfaces, fake-driven, with a
detached `batch{id, payload}` type and lockstep merge). It has been **deleted**.

Why rejected:

| Defect | Reason |
|--------|--------|
| Second runtime | Violates the Single Runtime Principle (§1) |
| Detached batch type | `batch{id, payload}` unwraps `pb.Batch`, creating a conversion boundary against the frozen transport (§2) |
| Lockstep merge | Depends on every edge delivering the same BatchID in the same round — an ordering assumption that breaks under asymmetric latency (§4) |
| Fake-driven core | A parallel core validated only by fakes diverges from the real gRPC substrate; integration risk is deferred, not removed |
| No InFlight bound | Unbounded source emission vs bounded merge → OOM (§5) |

Do NOT reintroduce a parallel DAG runtime. Upgrade `dagExecutor` only.

---

## Stage 5C Scope (for reference — NOT implemented in this ADR)

Stage 5C executes this freeze by upgrading `dagExecutor`:

1. Replace `executeLoopStep` with a goroutine-per-node / bounded-channel driver
2. Introduce `RuntimeBatch` wrapper around `*pb.Batch`
3. Replace sequential-chaining merge with `map[BatchID]*MergeState`
4. Add InFlight semaphore gating `SourceRuntime.NextBatch`
5. Upgrade `SourceRuntime.Ack` from placeholder to batch-scoped completion ACK
6. Keep `Runtime`, `NodeInstance`, `bootstrap`, `CloseSessions`, gRPC clients unchanged

Stage 5C acceptance: real plugin integration (not fakes) for the three Stage 5A
topologies (linear / broadcast / merge), with race-clean tests.

---

## References

- `ADR-004` — Runtime Foundation (execution, parallelism, delivery, failure, tenant, backpressure, ordering)
- `ADR-005` — Batch Identity and Merge (BatchID lineage, broadcast, merge, ACK)
- `ADR-001` — Linear → DAG topology
- `dag-runtime.md` — Runtime semantics summary
- `planx-architecture.md` §1.2 — Process Isolation
- `planx-architecture.md` §1.4 — Batch-Only Transport
