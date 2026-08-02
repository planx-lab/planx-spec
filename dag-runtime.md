# Planx 4.0 DAG Runtime Semantics

**Status:** FROZEN
**Version:** v4
**Source of Truth:** ADR-004, ADR-005

---

## 1. Purpose

This document summarizes the frozen DAG runtime semantics for Planx 4.0.
It is a **summary only**. The authoritative source for each decision is the
referenced ADR section.

---

## 2. Execution Model

**Topological Scheduler.** The DAG is sorted into execution levels via Kahn's
algorithm. Level N+1 starts only after level N drains. Nodes at the same level
MAY execute concurrently via separate goroutines.

> **Authority:** ADR-004 §1, §2

---

## 3. Parallelism

**goroutine per node within the same level.** No worker pool. No actor model.
Single-threaded per node: one batch at a time, FIFO input, FIFO output.

```
Level 1: B and C execute concurrently (goroutines)
Level 2: E executes after B and C both complete
```

> **Authority:** ADR-004 §2

---

## 4. Delivery Guarantee

**At Least Once.** Every batch reaches the Sink at least once.
On failure, the Source MAY re-emit with the same BatchID.
Plugins MUST be idempotent.

**Exactly Once is OUT OF SCOPE.**

> **Authority:** ADR-004 §3

---

## 5. Failure Policy

**Fail Fast.** Any node error → cancel siblings → stop Source → no ACK → close
sessions (sink → processor → source order). No retry. No partial recovery.

> **Authority:** ADR-004 §4

---

## 6. Broadcast

**Immutable Shared (engine-internal) + Independent Copy (gRPC boundary).**

```
Engine-internal: goroutines share read-only Batch reference
gRPC boundary:   protobuf serialization creates independent []byte per stream
```

> **Authority:** ADR-005 §2
> **Supersedes:** ADR-003

---

## 7. Merge

**BatchID matching + WaitAll.**

Merge node maintains one FIFO queue per incoming edge. Dequeues from all
queues when heads share the same BatchID. Blocks until matching IDs arrive.
No timeout. Concatenation order is deterministic (edge definition order).

> **Authority:** ADR-005 §3
> **Supersedes:** ADR-002

---

## 8. Batch Identity

**BatchID is a Lineage ID.** Assigned by Source. Immutable. Processor MUST NOT
change it. Broadcast preserves it. Merge matches by it. Sink preserves it.

| Field | Semantics |
|-------|-----------|
| `ID` | Lineage ID (UUID v7, Source-assigned, immutable; time-ordered for observability) |
| `ParentID` | Immediate upstream BatchID |
| `Payload` | Opaque bytes (immutable) |
| `Metadata` | Readonly string→string map |

> **Authority:** ADR-005 §1

---

## 8a. Processor Cardinality

**1 input : 1 output.** A Processor MUST emit exactly one batch per input.
Output preserves BatchID.

- **Split Processor** (1 → N) is OUT OF SCOPE. Branching is graph topology only.
- **Aggregate Processor** (N → 1) is OUT OF SCOPE. Convergence is graph topology only.

> **Authority:** ADR-005 §1

---

## 9. ACK Propagation

**Batch-scoped. Non-blocking.**

```
ack(batchID) emitted after:
  1. Sink.WriteBatch(batchID) succeeds
  2. All merge nodes confirm batchID processed
  3. All descendant paths terminated
```

Source MAY emit batchID=s2 before ack(s1) returns. Multiple batchIDs in flight
simultaneously. ACK order NOT guaranteed to match emission order.

> **Authority:** ADR-005 §4

---

## 10. Backpressure

**Natural backpressure via gRPC flow control.**

Sink slow → upstream blocks on gRPC send → propagates to Source. No drop.
No unbounded queue. No ACK before completion.

> **Authority:** ADR-004 §6

---

## 11. Tenant Isolation

**Strict.** goroutine pool and metrics MAY be shared (tagged by tenantId).
Execution queue, gRPC sessions, plugin state, cache, and execution state
MUST NOT be shared.

> **Authority:** ADR-004 §5

---

## 12. Ordering

**Per-path FIFO guaranteed. Cross-path ordering NOT guaranteed.**

Merge correctness is preserved by BatchID matching, not by arrival order.

> **Authority:** ADR-004 §7

---

## 13. Explicit Runtime Limitations

Planx 4.0 DAG Runtime does NOT support:

- Exactly Once delivery
- Distributed transactions
- Retry policies
- **Merge Timeout** (Engine waits indefinitely for all branches of a BatchID)
- **Split Processor** (1 input → N outputs)
- **Aggregate Processor** (N inputs → 1 output)
- Dynamic nodes or edges (add/remove at runtime)
- Conditional routing (broadcast only)
- Loop constructs
- Schedules or cron triggers
- Partial failure recovery
- Partial merge (proceed with N-1 inputs)
- Dead-letter queues
- Adaptive backpressure
- Auto-scaling of plugin processes

> **Authority:** ADR-004 Out-of-Scope Summary; ADR-005 §1, §3

---

## 13a. Runtime Structure (Stage 5B)

DAG is delivered by upgrading the **existing `dagExecutor`** — there is ONE
runtime, not a parallel DAG core. The structural contracts (read before any
runtime implementation work):

| Contract | Description | Authority |
|----------|-------------|-----------|
| Single Runtime | DAG = Executor scheduling upgrade; no second runtime | ADR-006 §1 |
| `RuntimeBatch` | Wraps `*pb.Batch` + lineage BatchID; `pb.Batch` stays the only transport entity | ADR-006 §2 |
| Scheduler | Kahn levels + goroutine-per-node + bounded-channel-per-edge, inside `dagExecutor` | ADR-006 §3 |
| `MergeState` | `map[BatchID]*MergeState` join by BatchID equality (not lockstep) | ADR-006 §4 |
| ACK & InFlight | Batch-scoped ACK; InFlight limit default 64 (16..1024) bounds merge memory | ADR-006 §5 |
| Edge Channel & Ownership | `chan *RuntimeBatch` cap=`DefaultEdgeBuffer` (16, ADR-007 §2); immutable shared pointer; copy only at gRPC | ADR-006 §6 |

---

## 14. Decision Map

| Decision | ADR § |
|----------|-------|
| Execution Model | ADR-004 §1 |
| Parallelism | ADR-004 §2 |
| Delivery Guarantee | ADR-004 §3 |
| Failure Policy | ADR-004 §4 |
| Tenant Isolation | ADR-004 §5 |
| Backpressure | ADR-004 §6 |
| Ordering | ADR-004 §7 |
| Batch Identity | ADR-005 §1 |
| Processor Cardinality (1:1) | ADR-005 §1 |
| Broadcast | ADR-005 §2 |
| Merge | ADR-005 §3 |
| Merge Timeout (OUT OF SCOPE) | ADR-005 §3 |
| ACK | ADR-005 §4 |
| Runtime structure (Stage 5B) | ADR-006 §1–§6 |
