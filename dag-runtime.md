# Planx 4.0 DAG Runtime Semantics

**Status:** Current implementation summary (updated 2026-10-15)
**Version:** v4
**Source of Truth:** ADR-017 and its approved implementation brief, then applicable ADR-004/005/006 clauses

---

## 1. Purpose

This document summarizes the current static DAG runtime semantics for Planx 4.0.
It is a **summary only**. The authoritative source for each decision is the
referenced ADR section and the owner-approved
explicit input/enrichment amendment.

---

## 2. Execution Model

The validated static DAG is executed by one loop per node, connected by bounded
edge channels. Independent nodes may run concurrently; there is no global level
drain barrier. Topological analysis establishes dependencies and lifecycle order.

> **Authority:** ADR-017 and approved builtin integration brief § static DAG runtime.

---

## 3. Parallelism

Each node handles one batch at a time and preserves per-path FIFO. Separate
branches may execute concurrently. The graph does not imply configurable workers,
record partitioning or exclusive routing. A Filter keeps matching records on its
own branch; overlapping parallel predicates can retain the same source record.

---

## 4. Delivery Guarantee

Delivery and recovery guarantees depend on the verified Source/Sink capabilities.
All required Sink commits for a source-owned delivery precede source confirmation.
A target commit, source ACK, checkpoint persistence and resource release are
separate outcomes. Unknown results remain unknown; no global exactly-once or
cross-target atomicity is promised.

> **Authority:** ADR-017 and approved delivery/recovery contracts.

---

## 5. Failure Policy

A node failure cancels the run and triggers bounded cleanup. The affected
uncompleted delivery is not acknowledged as successful. A sibling target may
already have committed; cancellation cannot roll that commit back. Automatic
retry is absent. Only explicitly supported recovery candidates are eligible.
[ADR-022](adr/022-window-publication.md) allows one separate check of the
original window receipt. The check may confirm the original checkpoint.
It cannot publish data or read the next window.

---

## 6. Broadcast

Every successor receives the same input records. Engine-local batches are shared
read-only; processors produce independent outputs. External components use the
SDK/protocol boundary. Broadcasting does not split the records among consumers.
There are no conditional output ports in the current contract.

---

## 7. Explicit Record Append and Enrichment

Processor/Sink nodes default to `input_mode: single`; multiple incoming edges
require authored `input_mode: append`. Source accepts no mode. The same structural
check runs before resource resolution/Open for Spec, direct Plan and runtime
model entry points, regardless of schema knowledge or analysis budget.

For explicit append, the runtime waits for the same BatchID on every incoming
edge, then appends typed
records in edge declaration order before invoking the receiving Processor/Sink.
All field structures must match, including order, kinds, nullability, precision
and nested metadata. Duplicate rows are retained. This is neither keyed join nor
positional field merging. Bounded Lookup enrichment can supplement each original
record with independent lookup results while preserving record count and order.
Dependent operations remain serial DAG nodes.

A source-owned write identity does not collapse matching records. In PostgreSQL
upsert mode, two appended rows with the same source identity and conflict key
can both be applied; the later row updates the earlier payload in declared edge
order. Different source identities are a separate protected-write conflict.
Use explicit field enrichment for independent lookups, or connect dependent
processors in series. Neither operation infers deduplication from source identity.

Empty batches participate in completion and retain their schemas. They are not
EOF and cannot be omitted to implement an unselected branch. The configuration
analyzer diagnoses proved incompatibility at the actual merge node before Open;
unknown schemas still require runtime checks. Exhausting the bounded configuration
analysis budget does not prove a conflict or lower the runtime graph capacity.
Generic stream joins remain deferred.

`lookup/parallel-enrich` is one ordinary Processor containing 2..4 fixed Lookup
configurations, not a nested DAG. Every lookup reads the same original Batch;
only declared new fields are copied back in configuration order. Concurrency is
bounded and names lookup items, not records or graph workers. All items are
required: failure cancels and joins siblings, publishes no partial output and
cannot report source confirmation. Other DAG Sinks may already have committed.
Missing/NULL/empty and exact typed values retain existing Lookup semantics;
lookup snapshots do not imply one shared database time. The parent keeps
conservative identity/recovery eligibility and owns bounded aggregate memory,
preview and cleanup. Full bounds and lifecycle are in the approved amendment.

---

## 8. Batch Identity

**Runtime BatchID is execution-local lineage.** Engine assigns a UUID v7 on
source receipt and preserves it through processors, broadcast and merge. It is
not a durable source cursor, record key or deduplication identity. The external
SDK envelope remains a separate boundary contract.

| Field | Semantics |
|-------|-----------|
| `BatchID` | Execution-local lineage assigned at source receipt |
| `Data` | Immutable public typed record batch for builtin processing |
| `Raw` | External protocol envelope at the compatibility boundary |
| `WriteIdentity` | Separate source-owned write identity; unknown remains unknown |

> **Authority:** ADR-017; ADR-005 §1 applies to the external envelope.

---

## 8a. Processor Cardinality

**1 input : 1 output.** A Processor MUST emit exactly one batch per input.
Output preserves BatchID.

Record cardinality may change: Filter produces zero or more rows and JSONExpand
can expand rows. Both still return one batch with the same lineage.

- **Split Processor** (1 → N batches) is OUT OF SCOPE. Branching is graph topology only.
- **Aggregate Processor** (N → 1) is OUT OF SCOPE. Convergence is graph topology only.

> **Authority:** ADR-005 §1

---

## 9. ACK Propagation

A builtin Source owns a Delivery containing one or more batches and an opaque
confirmation token. Every batch must finish all required Sinks before ACK. The
builtin source loop waits for that delivery's confirmation before reading the
next delivery. External sessions retain their SDK-owned bounded flow control.
A node's output count is not a target commit or source confirmation.

> **Authority:** ADR-017; external envelope lineage remains governed by ADR-005.

---

## 10. Backpressure

Bounded per-edge channels and runtime admission/accounting bound local work.
External sessions use SDK/gRPC flow control. Domain operations retain deadlines
and size limits. Slow downstream work blocks upstream progress; no successful
ACK is manufactured by dropping a batch.

---

## 11. Tenant Isolation

**Strict.** goroutine pool and metrics MAY be shared (tagged by tenantId).
Execution queue, gRPC sessions, plugin state, cache, and execution state
MUST NOT be shared.

> **Authority:** ADR-004 §5

---

## 12. Ordering

**Per-path FIFO guaranteed. Cross-path ordering NOT guaranteed.**

Append inputs are correlated by BatchID, independently of arrival order.

> **Authority:** ADR-004 §7

---

## 13. Explicit Runtime Limitations

Planx 4.0 DAG Runtime does NOT support:

- Exactly Once delivery
- Distributed transactions
- Retry policies
- **Merge Timeout** (no separate merge timer; the run still observes cancellation and branch failure)
- **Split Processor** (1 input → N outputs)
- **Aggregate Processor** (N inputs → 1 output)
- Dynamic nodes or edges (add/remove at runtime)
- Conditional routing (broadcast only)
- Loop constructs
- Schedules or cron triggers
- Generic partial failure recovery (approved connector-specific local checkpoint
  and safe recovery contracts remain separate)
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
| `RuntimeBatch` | Carries lineage plus public typed builtin data or the external envelope | ADR-017 |
| Scheduler | One loop per node and bounded channels per authored edge | ADR-017 approved brief |
| `MergeState` | `map[BatchID]*MergeState` join by BatchID equality (not lockstep) | ADR-006 §4 |
| ACK & InFlight | Batch completion releases capacity; all batches in a builtin Delivery must finish before its ACK. Local InFlight cap is 64; byte budgets apply separately. | ADR-017 |
| Edge Channel & Ownership | `chan *RuntimeBatch` cap=`DefaultEdgeBuffer` (16, ADR-007 §2); immutable shared input; processors allocate changed outputs | ADR-006 §6 |

---

## 14. Decision Map

| Decision | ADR § |
|----------|-------|
| Execution Model | ADR-017 approved brief |
| Parallelism | ADR-017 approved brief |
| Delivery Guarantee | ADR-017 |
| Failure Policy | ADR-004 §4 |
| Tenant Isolation | ADR-004 §5 |
| Backpressure | ADR-004 §6 |
| Ordering | ADR-004 §7 |
| Batch Identity | ADR-005 §1 |
| Processor Cardinality (1:1) | ADR-005 §1 |
| Broadcast | ADR-005 §2 |
| Explicit append | ADR-005 §3 and the approved input/enrichment amendment |
| Merge Timeout (OUT OF SCOPE) | ADR-005 §3 |
| ACK | ADR-005 §4 |
| Runtime structure (Stage 5B) | ADR-006 §1–§6 |
