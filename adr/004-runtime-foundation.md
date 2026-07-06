# ADR-004: Runtime Foundation

**Status:** ACCEPTED
**Date:** 2026-06-20
**Deciders:** Planx 4.0 Architecture Editor

---

## Context

Planx 4.0 is upgrading from a linear `source → processors[] → sink` pipeline
to a static DAG topology. Before DAG implementation can proceed, the runtime
foundation must be frozen: execution model, parallelism, delivery guarantees,
failure policy, tenant isolation, backpressure, and ordering guarantees.

These decisions form the non-negotiable runtime contract. Every future
implementation — Executor, Scheduler, Merge Coordinator — MUST conform.

---

## Decision

### §1 Execution Model

**Topological Scheduler.**

The DAG is topologically sorted into execution levels using Kahn's algorithm.
Nodes at level 0 have no dependencies. Nodes at level N depend only on nodes
at levels < N. Execution proceeds level by level.

```
Level 0: source (in-degree = 0)
Level 1: nodes reachable from level 0
Level N: nodes reachable from level N-1
```

Level N+1 starts ONLY after all nodes at level N have completed.
Within a level, independent nodes MAY execute concurrently.

**Rationale:**

| Candidate | Verdict | Reason |
|-----------|---------|--------|
| Topological Scheduler | **ADOPTED** | Deterministic; level-synchronous; compatible with merge; each node receives a well-defined input set; telemetry traces map 1:1 to levels |
| Recursive Traversal | Rejected | Stack depth unbounded for deep DAGs; difficult to cancel siblings on error; no natural parallelism |
| Worker Pool | Rejected | Adds scheduling complexity (queue, dispatch, backpressure) without benefit for static DAG; typical pipeline has 2-20 nodes |
| Actor Model | Rejected | Overkill for static topology; message-passing overhead; actors imply dynamic lifecycle which Planx prohibits |

**Determinism guarantee:** Given the same DAG topology, same plugins, same
config, and same source emission order, the execution produces identical output
in identical order. Relative timing between concurrent nodes at the same level
is NOT guaranteed — but this affects only latency, not correctness.

---

### §2 Parallelism

**goroutine per node within the same topological level.**

```
Level 1: B and C execute via separate goroutines.
         No shared mutable state between goroutines.
         Standard context.WithCancel for sibling cancellation on error.
```

| Constraint | Rule |
|------------|------|
| Single-threaded per node | A node processes one batch at a time. FIFO input, FIFO output. |
| Concurrent siblings | Nodes at same level MAY run in parallel goroutines. |
| Input order preserved | A node emits batches in the same order it receives them. |
| Sequential level barrier | Level N+1 starts only after level N drains. |

**Rationale:** goroutines are the Go-native concurrency primitive. No external
scheduler, no worker pool, no queue infrastructure needed. Context cancellation
provides clean error propagation. For typical DAG sizes (2-20 nodes), goroutine
overhead is negligible.

---

### §3 Delivery Guarantee

**At Least Once.**

Every batch produced by the Source is guaranteed to reach the Sink at least
once. In the event of failure, the Source MAY re-emit the same batch.

**Exactly Once is explicitly OUT OF SCOPE.**

Planx 4.0 will NOT implement:

| Out of Scope | Reason |
|--------------|--------|
| Exactly Once | Requires distributed transactions across independent OS processes |
| Transactional Delivery | No two-phase commit between gRPC-connected plugins |
| Distributed Transaction | Plugins are polyglot; no common transaction protocol |
| Idempotency enforcement | Idempotency is a PLUGIN responsibility, not an engine guarantee |

**Plugin Contract:** Plugins MUST be idempotent. Given the same input batch
(same BatchID, same Payload), a plugin MUST produce the same output with the
same side effects. This is the plugin author's responsibility. The engine does
NOT detect or enforce idempotency violations.

**Why At Least Once is correct for Planx:**

1. gRPC between independent OS processes — message loss is rare but possible
2. Multi-plugin fan-out — each branch is an independent gRPC stream
3. Merge nodes — two independent streams must both succeed
4. "At Most Once" would silently drop data on any transient failure
5. "Exactly Once" requires infrastructure Planx explicitly rejects

---

### §4 Failure Policy

**Fail Fast.**

```
Any node returns error
  ↓
Cancel sibling goroutines (context.WithCancel)
  ↓
Stop pulling from Source
  ↓
Do NOT ACK the failed batchID
  ↓
Close gRPC sessions (sink → processor → source order)
  ↓
Execution marked FAILED
```

| Aspect | Rule |
|--------|------|
| Error detection | Any gRPC error or plugin-returned error |
| Sibling cancellation | context propagation; running goroutines exit |
| Source behavior | Stop.Produce() is not called again for this pipeline run |
| ACK behavior | No ACK for the failed batchID or any subsequent batchID |
| Session cleanup | Close order: sink → processors (sorted) → source |
| Partial success | NOT supported. One node failure = entire pipeline run failed |
| Recovery | Source MAY re-emit (At Least Once). Re-emission carries same BatchID |

**Explicitly rejected:**

| Approach | Reason |
|----------|--------|
| Retry | Out of scope. Adds complexity, state tracking, timeout infrastructure |
| Best Effort | Silently drops data on failure — violates At Least Once |
| Partial degradation | Static DAG = all paths required; no optional branches |

---

### §5 Tenant Isolation

**Strict per-tenant isolation.**

```
Tenant A  ⟂  Tenant B
```

| Resource | Shared? | Rule |
|----------|---------|------|
| goroutine pool | **YES** | Engine-wide pool; goroutines multiplexed by tenant context. No data leakage between tenants. |
| metrics registry | **YES** | Single registry tagged by `tenantID`. Tenant A cannot read Tenant B's metrics labels. |
| execution queue | **NO** | Per-tenant, per-pipeline queue. Tenants never contend for queue slots. |
| gRPC session | **NO** | Each session is bound to exactly one tenant via `x-planx-tenant-id` metadata. |
| plugin process state | **NO** | Plugin processes carry per-tenant session state. Tenant A's session state is invisible to Tenant B. |
| cache | **NO** | Per-tenant namespace. Cache keys include `tenantID`. |
| execution state | **NO** | `tenantID` is the partition key for all execution state (batches in flight, merge buffers, session tracking). |

**Boundary enforcement:** The `tenantID` from `metadata.tenantId` in PipelineSpec
is carried through every gRPC call, every log line, every metric label. No
cross-tenant data path exists. Tenant A MUST NOT observe or affect Tenant B's
execution in any way.

---

### §6 Backpressure

**Natural Backpressure via gRPC flow control.**

```
Sink slow
  → Sink's inbound gRPC stream window exhausts
  → Sink's upstream Processor blocks on gRPC send
  → Processor stops consuming from its inbound gRPC streams
  → Backpressure propagates to Source
  → Source's Produce() blocks on gRPC send
  → Source plugin experiences backpressure as slow Produce() return
```

| Rule | Description |
|------|-------------|
| Block upstream | Standard gRPC flow control. Sender blocks when receiver's window is full. |
| No drop | Batches are NEVER silently dropped. Blocking preserves all data. |
| No unbounded queue | Edge buffers are bounded by gRPC flow control window size. Full window = block. |
| No ACK before completion | ACK is emitted only after Sink success. ACK is never used as a backpressure signal. |
| Per-edge independence | Backpressure on edge A→C does NOT affect edge A→B. Independent gRPC streams. |

**This is NOT an active backpressure system.** Planx does not implement
credit-based flow control, watermark-based throttling, or adaptive buffering.
It relies entirely on gRPC's built-in HTTP/2 flow control. This is sufficient
for Planx's design point (KB-to-MB batches, 2-20 node DAGs, single pipeline
per tenant).

---

### §7 Ordering Guarantees

**Per-path FIFO. Cross-path ordering NOT guaranteed.**

```
       ┌── B ──┐
A ─────┤        ├── D
       └── C ──┘
```

| Path | Guarantee |
|------|-----------|
| A → B → D | Batches arrive at D in the order B emitted them. B emitted in the order A emitted to B. |
| A → C → D | Batches arrive at D in the order C emitted them. C emitted in the order A emitted to C. |
| B vs C (cross-path) | **No ordering guarantee.** B may process batch_2 while C is still processing batch_1. D receives from B and C in unknown relative arrival order. |

**Merge correctness:** Despite cross-path ordering being unguaranteed, merge
correctness is preserved by BatchID matching (see ADR-005 §3). D matches
batches from B and C by lineage ID, not by arrival order. As long as B and C
preserve BatchID (ADR-005 §1), the merge is deterministic regardless of
cross-path timing.

---

## Consequences

### Positive

- **Deterministic**: Topological scheduler + BatchID merge = reproducible runs
- **Simple**: goroutines + gRPC flow control, zero additional infra
- **Isolated**: Tenant boundary is explicit and enforceable
- **Safe**: Fail Fast prevents partial data corruption; At Least Once + idempotent plugins prevent data loss

### Negative

- **No partial recovery**: One node failure = full pipeline abort
- **No backpressure configuration**: Relies entirely on gRPC defaults
- **Cross-path non-determinism**: Timing differences between branches affect
  trace timelines but not correctness

### Neutral

- Plugin protocol is unchanged
- Batch transport is unchanged
- Config opaqueness is unchanged

---

## Runtime Out-of-Scope Summary

The following are explicitly OUT OF SCOPE for the Planx 4.0 DAG runtime.
Each is frozen as "not implemented" — not deferred, not future work.

| Item | Frozen reason | Authority |
|------|---------------|-----------|
| Exactly Once delivery | Requires distributed transactions | §3 |
| Transactional / Distributed Transaction | No 2PC across polyglot plugins | §3 |
| Retry (any node, any edge) | Adds state tracking + timeout infra | §4 |
| Best Effort / partial degradation | Silent data loss; violates At Least Once | §4 |
| Dead-letter queue | Silent data diversion | §4, ADR-005 §3 |
| **Merge Timeout** | Adds a clock + timeout infra; non-deterministic | ADR-005 §3 |
| Partial merge (proceed with N-1 inputs) | Breaks 1:1 merge contract | ADR-005 §3 |
| Split Processor (1 input → N outputs) | Breaks BatchID lineage + merge count prediction | ADR-005 §1 |
| Aggregate Processor (N inputs → 1 output) | Reintroduces windowing/buffering; violates 1:1 | ADR-005 §1 |
| Drop on backpressure | Silent data loss | §6 |
| Unbounded queue | Memory leak | §6 |
| ACK before completion | Delivery guarantee violation | §6, ADR-005 §4 |
| Dynamic nodes / edges / conditional routes / loops | Static DAG only | ADR-001 |
| Cron / schedule triggers | Infrastructure concern | ADR-001 |

---

## References

- `ADR-005` — Batch Identity and Merge (completes the runtime picture)
- `ADR-001` — Linear → DAG topology
- `dag-runtime.md` — Summary of all runtime decisions
- `planx-architecture.md` §1.2 — Process Isolation
- `planx-architecture.md` §1.6 — Multi-Tenant by Default
