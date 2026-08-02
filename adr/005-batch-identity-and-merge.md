# ADR-005: Batch Identity and Merge

**Status:** ACCEPTED
**Date:** 2026-06-20
**Deciders:** Planx 4.0 Architecture Editor
**Supersedes:** ADR-002 (Merge — FIFO Pairing), ADR-003 (Broadcast — Independent Copy)

---

## Context

ADR-004 froze the runtime foundation: topological scheduler, goroutine parallelism,
At Least Once delivery, Fail Fast, tenant isolation, backpressure, and ordering.

This ADR freezes the remaining four interconnected decisions that depend on a
single shared concept: the Batch identity model. Broadcast, Merge, and ACK all
hinge on what a BatchID is and how it flows through the DAG.

---

## Decision

### §1 Batch Identity

**BatchID is a Lineage ID. Immutable after Source assignment.**

The **Logical Batch** below is a *conceptual* model only — it describes the
data unit at the specification layer. It is:

- NOT a runtime structure (the engine uses `RuntimeBatch`, ADR-006 §2)
- NOT a protobuf contract (the wire uses `pb.Batch`, transport layer)
- NOT required to exist in memory in this shape

It exists to reason about lineage for future Trace, Replay, Debug, Lineage,
and DLQ subsystems. Stage 5C does NOT materialize `ParentID` or `Metadata`
(see Out-of-Scope below).

| Field | Type | Semantics |
|-------|------|-----------|
| `ID` | string (UUID v7) | Lineage ID. Assigned once by Source. Never rewritten. |
| `ParentID` | string | Immediate upstream BatchID. Empty for a Source-emitted batch. *(conceptual)* |
| `Payload` | opaque bytes | Immutable. Engine never inspects content. |
| `Metadata` | map of string → string | Readonly tags. *(conceptual)* |

**Three-Layer Batch Model (frozen — see ADR-006 §2 for the Runtime layer):**

| Layer | Type | Scope | Authority |
|-------|------|-------|-----------|
| Transport | `pb.Batch{payload}` | network / gRPC; plugin-visible | v4/common.proto (FROZEN) |
| Runtime | `RuntimeBatch{BatchID, TenantID, ExecutionID, Raw}` | engine-internal only | ADR-006 §2 (FROZEN) |
| Logical | `Batch{ID, ParentID, Payload, Metadata}` | conceptual / spec only | this section |

Plugins see only the Transport layer. The engine operates on the Runtime
layer. The Logical layer guides future SDK/tracing design and is not
materialized in code.

| Rule | Description |
|------|-------------|
| Source assigns ID | Source plugin's SDK generates UUID v7 on each `Produce()` call |
| Processor MUST NOT change ID | Input BatchID → Process → Output carries same BatchID |
| Broadcast preserves ID | All downstream edges receive same BatchID |
| Merge matches by ID | Merge node dequeues from all input queues, groups by matching BatchID |
| Sink preserves ID | Sink receives the original Source-assigned BatchID |
| ID is NEVER rewritten | No node may modify BatchID after Source assignment |

**Stage 5C Out-of-Scope (Logical Batch fields NOT materialized in `RuntimeBatch`):**

| Item | Reason |
|------|--------|
| `ParentID` | Fan-in lineage (D's parent = B? C? A? [B,C]?) pulls in lineage-graph, causal-chain, and trace-span-hierarchy concerns — a large subproject, deferred |
| `Metadata` (schema-free map) | Unstructured `map[string]any` lets metrics/trace/debug each invent keys → uncontrolled sprawl; redesign when Trace/Replay/DLQ are actually built |
| Replay / Lineage Tree / Trace Graph | Depend on `ParentID` + `Metadata`; deferred with them |

These remain part of the Logical model for future design. Stage 5C carries
only `RuntimeBatch{BatchID, TenantID, ExecutionID, Raw}` (ADR-006 §2).
`TenantID` is a top-level Runtime field — promoted out of conceptual
`Metadata` for direct indexing — not a Metadata entry.

**Why Lineage ID (not Emission ID):**

Without a lineage ID, merge has no alignment key. If each Processor generates
a new BatchID on emission, two branches from the same Source batch produce
batches with unrelated IDs. The merge node cannot determine which belong
together. Timestamp alignment requires clock sync. Sequence numbers require a
global sequencer. FIFO pairing (ADR-002) fails when branches have asymmetric
processing latency (e.g., one branch has an LLM node that takes 30s while
another takes 50ms).

Lineage ID solves this: the ID is a causal trace. Every batch in the DAG
carries the Source-assigned ID of the emission that produced it. Merge matches
on this ID trivially.

**Why UUID v7 (not v4):**

BatchID uses UUID **v7**, not v4. UUID v7 prefixes a 48-bit millisecond
timestamp, so its string form sorts monotonically by generation time. Source
is a single-threaded pull-based emitter (ADR-004 §2), so BatchID generation is
a naturally ordered event stream — v7 matches that semantics directly.

| Benefit | Effect |
|---------|--------|
| Time-ordered by string sort | Logs, metrics, and traces sort BatchIDs into emission order without a separate timestamp field |
| Debuggability | In LLM-style asymmetric branches (one path 30s, another 50ms), an operator can immediately tell which batch is stale by ID ordering |
| Collision resistance | Same as v4 (122 random bits within a millisecond); collisions are negligible |

**v7's ordering does NOT change merge semantics.** Merge matches on exact ID
equality (§3). It does NOT perform ahead/behind arithmetic or timeout on the
time-ordered IDs. The ordering value is observability, not algorithmic input.
A future merge enhancement MAY exploit ordering (e.g., detecting a branch that
can never catch up), but that is OUT OF SCOPE today.

**BatchID vs ParentID:**

| Field | Purpose | Set by |
|-------|---------|--------|
| `ID` | Lineage — traces back to Source emission | Source (once) |
| `ParentID` | Direct upstream — for tracing/debugging | SDK (each emission) |

`ID` answers "which Source emission produced this data?" `ParentID` answers
"which immediate upstream node produced this batch?" For a Source batch,
`ParentID` is empty. For a linear chain A→B→C, C's batch has `ID=A_id`,
`ParentID=B_id`.

**Processor Cardinality (1 input : 1 output):**

A Processor MUST emit **exactly one** output batch for each input batch it
consumes. The contract is strictly 1:1.

| Rule | Description |
|------|-------------|
| 1 input → 1 output | For every batch received, the Processor emits exactly one batch |
| Output preserves BatchID | The output batch carries the same lineage ID as the input |
| Deterministic count | The engine relies on 1:1 to predict downstream batch counts for merge alignment |

**Split Processor is OUT OF SCOPE.** A Processor MAY NOT emit multiple batches
from a single input (no fan-out from within a plugin). Branching is achieved
only via graph topology (a node with multiple out-edges — broadcast, §2), never
by a Processor splitting a batch into many.

**Aggregate Processor is OUT OF SCOPE.** A Processor MAY NOT consume multiple
batches before emitting one (no windowing, no buffering, no reduce-within-plugin).
Convergence is achieved only via graph topology (a node with multiple in-edges —
merge, §3), never by a Processor accumulating inputs.

| Forbidden | Reason |
|-----------|--------|
| Split Processor (1 → N) | Breaks BatchID lineage (which child carries the ID?); breaks merge count prediction |
| Aggregate Processor (N → 1) | Requires windowing/buffering; reintroduces timeout infra; violates 1:1 determinism |
| Zero-output Processor (1 → 0) | Drops data silently; violates At Least Once (ADR-004 §3) |

Any fan-out or fan-in MUST be expressed as graph edges, never as plugin
behavior. This keeps the topology static, the BatchID lineage intact, and the
merge alignment predictable.

---

### §2 Broadcast Semantics

**Immutable Shared (engine-internal) + Independent Copy (gRPC boundary).**

```
       ┌── B
A ─────┤
       └── C
```

**Engine-internal (within the Go process):**

A produces `Batch{ID=s1, Payload=[]byte{...}}`. The scheduler stores this
batch once. goroutine_B and goroutine_C receive a **shared reference** to the
same Batch struct. Batch is immutable — no goroutine may modify Payload or
Metadata. Read-only sharing is safe without synchronization.

**gRPC boundary (engine → plugin process):**

When the engine sends the batch to plugin B via gRPC, protobuf serialization
creates an independent `[]byte`. Plugin B receives its own copy. Plugin C
receives its own copy via a separate gRPC stream. B and C may freely mutate
their copies without affecting each other or the engine's shared reference.

```
Engine Go process:
  Batch{s1, []byte}  ← single allocation
    ↓ (gRPC serialize)     ↓ (gRPC serialize)
  Plugin B (own []byte)   Plugin C (own []byte)
```

**This is NOT a deliberate copy operation.** The engine does not call `copy()`.
The copy arises naturally from protobuf serialization over independent gRPC
streams. This is the only semantics compatible with Process Isolation
(`planx-architecture.md` §1.2).

**Rationale:**

| Approach | Verdict | Reason |
|----------|---------|--------|
| Immutable Shared (internal) + Copy (boundary) | **ADOPTED** | Zero-copy within engine; safety across processes; natural consequence of gRPC |
| Full Copy (ADR-003) | Superseded | Engine-internal copy is wasteful; goroutines reading immutable data need no copy |
| Full Shared Memory | Rejected | Cross-process shared memory violates Process Isolation; requires mmap infrastructure |

**Memory guarantee:** Each downstream plugin receives an independent `[]byte`.
Plugin B's mutations cannot affect Plugin C. The engine's shared reference is
read-only and released after all sibling goroutines complete.

---

### §3 Merge Semantics

**BatchID matching + WaitAll.**

```
A ──┬── B ──┬── D
    └── C ──┘
```

Merge node D has in-degree 2. It maintains one FIFO input queue per incoming
edge: `Q_B` (from B) and `Q_C` (from C).

**Algorithm:**

```
D execution loop:
  block until Q_B.len > 0 AND Q_C.len > 0
  peek head of Q_B → batch_B
  peek head of Q_C → batch_C
  if batch_B.ID == batch_C.ID:
    dequeue both
    merged = concat(batch_B.Payload, batch_C.Payload)
    result = plugin.Process(merged)   // carries same BatchID
    emit result to downstream
  else:
    // IDs differ: one branch is ahead. The ahead branch waits.
    // No retry, no fallback. Block until the matching ID arrives.
    block (wait for the slower branch's queue head to match)
```

**BatchID comparison semantics:** BatchID is a UUID v7 string. Although v7
IDs carry time-ordering (§1), merge uses **exact match only** — it performs no
ahead/behind arithmetic on the ordering. If the two queue heads have different
IDs, the merge simply blocks until the ID that is present on both queues
reaches both heads. The v7 ordering is an observability aid, not a merge input.

**Imbalance example:**

```
B produces: [s1, s2, s3]
C produces: [s1, s2]

Round 1: Q_B has s1, Q_C has s1 → match → dequeue → Process
Round 2: Q_B has s2, Q_C has s2 → match → dequeue → Process
Round 3: Q_B has s3, Q_C is empty → BLOCK
         D waits for C to produce batch with ID=s3
```

**Concatenation order:** When merging N batches, the order is determined by
edge definition order in PipelineSpec. The merged payload is:

```
merged = edge_0_batch.Payload + edge_1_batch.Payload + ... + edge_N-1_batch.Payload
```

The plugin receives a single contiguous `[]byte`. The plugin author MUST design
their merge logic to parse this concatenation correctly.

**Merge Timeout is OUT OF SCOPE.**

The Engine waits indefinitely for all branches of a BatchID to arrive. The
following are explicitly NOT implemented:

| Forbidden | Reason |
|-----------|--------|
| Merge timeout | Adds a clock + timeout infrastructure; non-deterministic |
| Retry on merge stall | Out of scope (ADR-004 §4 — no retry anywhere) |
| Dead-letter queue | Silent data diversion; violates At Least Once |
| Partial merge (proceed with N-1 inputs) | Breaks the 1:1 merge contract; non-deterministic |

If one branch is permanently stuck, the entire pipeline stalls. This is by
design: Planx prioritizes correctness over liveness. A stuck branch is a
plugin failure, surfaced and terminated by Fail Fast (ADR-004 §4). There is no
silent degradation.

**Rejected alternatives:**

| Approach | Reason |
|----------|--------|
| FIFO pairing (ADR-002) | Non-deterministic under asymmetric latency; B's batch_2 may pair with C's batch_1 |
| Timestamp alignment | Requires clock synchronization across OS processes |
| Window-based merge | Requires timeout infrastructure; non-deterministic |
| Sequence number | Requires global sequencer; single point of coordination |

---

### §4 ACK Propagation

**Batch-scoped ACK. Non-blocking.**

```
ack(batchID) is emitted AFTER:
  1. Sink.WriteBatch(batchID) returns success
  2. All merge nodes in the DAG confirm batchID has been processed
  3. All descendant paths of batchID have terminated successfully
```

> **Multi-Sink (ADR-016 §3):** when ≥1 Sink exists, "Sink.WriteBatch returns success"
> means **every required terminal Sink** has written the batch, not any single Sink.
> ACK is still emitted once, at batch completion; count/window remain (1, 1).
> The N=1 case is unchanged by this clause.

**ACK chain:**

```
Source emits s1
  ↓
DAG executes s1 through all paths
  ↓
Sink.WriteBatch(s1) returns success
  ↓
Merge nodes (if any) confirm all branches of s1 completed
  ↓
dagExecutor emits ack(s1)
  ↓
Source receives ack(s1)
```

**ACK is NON-BLOCKING.** The Source MAY emit `s2` before `ack(s1)` returns.
Multiple batchIDs may be in flight simultaneously. The number of in-flight
batches is bounded by gRPC flow control windows (natural backpressure,
ADR-004 §6).

```
Source timeline:
  emit(s1) ────→ DAG processes s1 ────→ ack(s1)
  emit(s2) ──→ DAG processes s2 ──→ ack(s2)
  emit(s3) ─→ DAG processes s3 ─→ ack(s3)
```

ACK order is NOT guaranteed to match emission order. `ack(s2)` MAY arrive
before `ack(s1)` if s2's DAG traversal is faster (e.g., s2's merge matched
immediately while s1's merge waited).

**On failure:** If any node fails for batchID, `ack(batchID)` is NEVER emitted.
The Source MAY re-emit the batch with the same BatchID (At Least Once,
ADR-004 §3). Re-emission is the Source plugin's responsibility.

**ACK is per-batch, not per-pipeline.** There is no "pipeline run completed"
ACK. Each batchID is acknowledged independently.

---

## Consequences

### Positive

- **Deterministic merge**: BatchID matching ensures correct pairing regardless of branch latency
- **Zero-copy broadcast**: Engine-internal goroutines share immutable batch without allocation
- **Non-blocking ACK**: Pipeline throughput is not serialized on ACK latency
- **Natural boundary**: gRPC serialization provides process isolation without extra code

### Negative

- **Merge blocking**: A stuck branch blocks all downstream work indefinitely (by design — no timeout)
- **Lineage ID requirement**: Processor plugins must preserve BatchID; any plugin that changes it breaks merge correctness
- **1:1 Processor contract**: Plugins must emit exactly one batch per input; no split/aggregate semantics
- **Concatenation burden**: Merge plugin authors must parse concatenated payloads
- **ACK reordering**: Monitoring tools must handle out-of-order ACK events

### Mitigations

| Risk | Mitigation |
|------|-----------|
| Plugin changes BatchID | Plugin contract: BatchID is readonly; SDK enforces (plugin API receives Batch, returns Batch with same ID) |
| Plugin violates 1:1 (split/aggregate) | SDK enforces: Process() returns exactly one batch; violating plugins fail (Fail Fast, ADR-004 §4) |
| Merge blocks indefinitely | Fail Fast (ADR-004 §4) terminates stuck branches on node error; no timeout, no silent degradation |
| Concatenation parsing errors | Plugin author responsibility; documented in plugin development guide |
| Out-of-order ACK | ACK carries BatchID; consumers track by ID, not by arrival order |

---

## References

- `ADR-004` — Runtime Foundation (execution, parallelism, delivery, failure, tenant, backpressure, ordering)
- `ADR-001` — Linear → DAG topology
- `dag-runtime.md` — Summary of all runtime decisions
- `dag-spec.md` — PipelineSpec schema (nodes + edges)
- `planx-architecture.md` §1.2 — Process Isolation
- `planx-architecture.md` §1.4 — Batch-Only Transport
