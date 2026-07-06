# SUPERSEDED by ADR-005 — Batch Identity and Merge

# ADR-002: Batch Alignment at Merge Nodes — WaitAll with FIFO Pairing

**Status:** SUPERSEDED by ADR-005
**Date:** 2026-06-20
**Deciders:** Architecture Editor

---

## Context

In a DAG with fan-in (merge), a node receives batches from multiple upstream nodes:

```text
A──┐
   ├── C
B──┘
```

If A produces 100 batches and B produces 3 batches, how does C pair them?

This is the **most consequential runtime decision** in the DAG architecture.
The alignment strategy determines:

- Memory behavior (buffering)
- Determinism guarantees
- Plugin complexity (does the plugin need to understand alignment?)
- Whether batches from the same source "round" are processed together

---

## Decision

**WaitAll with FIFO pairing.**

C maintains one FIFO input queue per incoming edge.
C executes ONLY when ALL input queues are non-empty.
Each execution dequeues exactly one batch from each queue.
The dequeued batches are concatenated in edge-definition order and passed to the plugin.

```
C execution loop:
  block until all N queues have len > 0
  for each queue q in [q_0, q_1, ..., q_N-1]:
    batch_i = q.dequeue()
  merged = concat(batch_0, batch_1, ..., batch_N-1)
  plugin.Process(merged)
```

**No explicit alignment key.** No BatchID matching. No timestamp. No sequence number.

---

## Rationale

### Why FIFO Pairing?

| Approach | Problem |
|----------|---------|
| BatchID matching | Each processor creates a new BatchID. Batches from A→C and B→C have different IDs. Matching by ID is impossible. |
| Timestamp alignment | Requires clock synchronization across OS processes. Adds infrastructure dependency. Violates simplicity. |
| Global sequence number | Requires a sequencer service. Adds infrastructure dependency. |
| Arbitrary interleaving (any batch) | Non-deterministic. Breaks the determinism guarantee. |
| **FIFO pairing** | Natural queue behavior. No coordination overhead. Deterministic: given the same input timing, output is identical. |

### Why Block (WaitAll) vs Partial?

| Approach | Problem |
|----------|---------|
| Process with partial input (WaitAny) | Plugin must handle variable input sizes. Non-deterministic. |
| Process after timeout | Adds timeout infrastructure. Non-deterministic. |
| **WaitAll** | Plugin always receives N batches. Simple, deterministic, predictable. |

---

## Consequences

### Positive

- Zero coordination overhead between upstream nodes
- Plugin receives a deterministic number of input batches (always N)
- Imbalance is handled naturally: fast upstreams buffer, slow upstreams are not rushed
- No clock synchronization, no global sequencer, no timeout infrastructure

### Negative

- Fast upstreams can get far ahead, consuming memory in edge buffers
- Entire pipeline stalls if one upstream is permanently stuck
- No partial processing — a slow upstream blocks all downstream work
- Edge buffer size is unbounded in theory (bounded in practice by gRPC flow control)

### Mitigations

| Risk | Mitigation |
|------|-----------|
| Memory from fast upstream | gRPC flow control window bounds edge buffer size; fast upstream blocks on send when buffer is full |
| Stuck upstream blocks pipeline | Static DAG guarantees all paths are finite; no loops, no infinite waits by design |
| Slow upstream = low throughput | Acceptable tradeoff. Planx prioritizes correctness over throughput |

---

## Alternatives Considered

### A. Keyed Alignment

Each batch carries a key (round number). C matches batches with the same key.

**Rejected**: Requires the source to stamp batches with keys, each processor to propagate keys, and the engine to manage key state. Adds infrastructure for a problem FIFO solves trivially.

### B. Timestamp Alignment (Window)

C collects batches within a time window (e.g., 1 second) and processes them together.

**Rejected**: Requires clock synchronization. Adds timeout infrastructure. Non-deterministic.

### C. Batch Quota (N-from-each)

C waits for N batches from each upstream, then processes a group.

**Rejected**: Adds configuration complexity. Unclear what N should be. Plugin must handle variable group sizes.

---

## References

- `planx-spec/dag-runtime.md` §4 — Merge (Fan-In) semantics
- `planx-spec/dag-validation.md` — Validation does not check alignment (it's a runtime concern)
- ADR-003 — Broadcast semantics (the corresponding fan-out decision)
