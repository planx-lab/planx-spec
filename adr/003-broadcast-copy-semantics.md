# SUPERSEDED by ADR-005 — Batch Identity and Merge

# ADR-003: Broadcast Copy Semantics — Independent Copy via gRPC Serialization

**Status:** SUPERSEDED by ADR-005
**Date:** 2026-06-20
**Deciders:** Architecture Editor

---

## Context

When a node has out-degree > 1 (fan-out / broadcast):

```text
      ┌── B
A ────┤
      └── C
```

A produces one Batch. B and C each receive it.

The question: does B and C receive a **copy** or a **reference**?

This decision determines:
- Memory safety (can B and C mutate their batch without affecting each other?)
- Thread safety (does the engine need synchronization between B and C?)
- Performance (is the data duplicated in memory?)
- Plugin contract simplicity

---

## Decision

**Independent Copy via gRPC serialization.**

Each out-edge is a separate gRPC stream. When A produces a batch,
the engine serializes it to each downstream stream independently.

```text
A produces Batch{X}
  ↓
Engine serializes Batch{X} → gRPC stream → B (B gets independent copy)
Engine serializes Batch{X} → gRPC stream → C (C gets independent copy)
```

B and C receive **independent `[]byte` slices**. B can mutate its slice
without affecting C. C can mutate its slice without affecting B.

**This is NOT a deliberate copy operation.**
It is a natural consequence of gRPC serialization over separate streams.

---

## Rationale

### Architecture Requirement

Planx plugins are **independent OS processes**. There is no shared memory.

| Constraint | Implication |
|------------|-------------|
| Process Isolation (§1.2) | Plugins cannot share memory |
| gRPC transport | All data moves via serialized messages |
| Opaque `[]byte` | Engine cannot deduplicate by content |

Given process isolation + gRPC transport, **copy is the only possible semantics**.

### Why NOT Reference?

Reference (shared memory) between processes is impossible without:
- `mmap` shared memory regions (adds OS-specific code, complexity)
- A shared memory service (adds infrastructure dependency)
- In-process plugins (violates Process Isolation principle)

In-process reference (`*[]byte` sharing) within the engine is possible,
but plugins consume data via gRPC deserialization, which creates a new `[]byte` by definition.

---

## Consequences

### Positive

- **Memory safety**: No shared mutable state between branches
- **Thread safety**: No synchronization needed between branches
- **Plugin simplicity**: Each plugin receives a mutable copy — no "read-only" contract needed
- **Natural consequence**: Arises automatically from gRPC + process isolation; nothing extra to build

### Negative

- **Memory overhead**: N downstream edges = N copies of the batch in memory
- **Serialization overhead**: N gRPC serialization operations per broadcast
- **Latency**: Each serialization adds CPU time

### Acceptability Analysis

For typical Planx workloads:
- Batch sizes: KB to low MB
- Fan-out: typically 2-4 branches
- Memory overhead: 2-4× batch size, bounded by gRPC flow control windows

The overhead is acceptable. Planx is not designed for GB-scale batch streaming
or high-fanout pub/sub (those belong to Kafka, not Planx).

### Edge Case: Single Downstream

When out-degree = 1 (the common case), there is exactly one copy.
This is identical to the linear pipeline model. No regression.

---

## Alternatives Considered

### A. Reference with Copy-on-Write

Engine shares a reference. On first mutation, the plugin's SDK copies.

**Rejected**: SDK cannot detect mutation on opaque `[]byte` without
instrumenting every byte access. Go does not support hardware page-level
copy-on-write for user-space slices. Requires unsafe pointer tracking.

### B. Zero-Copy via Shared Memory

Single `[]byte` in shared memory, plugins read via offset.

**Rejected**: Requires `mmap`, cross-process synchronization, and a shared memory
manager. Violates Process Isolation. Adds OS-specific code.

### C. Lazy Copy (Serialize Only on Send)

Delay serialization until the downstream's gRPC stream has capacity.

**Rejected**: This is an implementation optimization, not an architectural decision.
The semantics (independent copy) are identical. Lazy send is a valid runtime optimization
that does not change the architectural contract.

---

## References

- `planx-spec/dag-runtime.md` §3 — Broadcast (Fan-Out) semantics
- `planx-spec/planx-architecture.md` §1.2 — Process Isolation
- `planx-spec/planx-architecture.md` §1.4 — Batch-Only Transport
- ADR-002 — Merge semantics (the corresponding fan-in decision)
