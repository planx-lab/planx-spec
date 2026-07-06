# ADR-007: Edge Channel Contract

**Status:** ACCEPTED
**Date:** 2026-06-21
**Deciders:** Planx 4.0 Architecture Editor
**Complements:** ADR-006 §3, §6 (Scheduler / Edge Channel & Ownership)

---

## Context

ADR-006 froze the runtime architecture: goroutine-per-node + bounded-channel-per-edge is now the core runtime infrastructure. That ADR named the edge channel and its ownership rules at a high level, but three properties of the edge channel are load-bearing for correctness and memory safety, and must be frozen precisely:

1. **Element type** — value vs pointer. A wrong choice makes broadcast ownership ambiguous.
2. **Capacity** — default size and configurable range. Affects backpressure granularity and memory.
3. **Ownership / immutability** — who may mutate, and when. Broadcast shares one object across branches; a mutation by one branch corrupts the others.

This ADR freezes all three. It is the last freeze before Stage 5C implementation.

---

## Decision

### §1 Channel Element Type (FROZEN)

Every edge channel carries **pointers**, never values:

```
chan *RuntimeBatch   // ADOPTED
```

Rejected:

| Form | Reason |
|------|--------|
| `chan RuntimeBatch` (value) | Copying the struct on every send muddies ownership: the `Raw *pb.Batch` pointer is copied but the wrapper identity is not, so "who owns this" becomes ambiguous; broadcast cannot reason about a single shared object |
| `chan pb.Batch` | Copies the transport entity on send; diverges from "pb.Batch is the single immutable transport object" (ADR-006 §2) |

A pointer channel means every receiver of a broadcast holds the **same** `*RuntimeBatch`. Correctness then depends on immutability (§3), not on defensive copying.

### §2 Channel Capacity (FROZEN)

```
const DefaultEdgeBuffer = 16
```

`DefaultEdgeBuffer` is **hardcoded and frozen for Alpha**. There is no
configuration knob. Rationale: four independent flow-control parameters
(`EdgeBuffer`, `InFlight`, gRPC window, Source window) would entangle quickly;
until real workloads justify tuning, a single hardcoded edge buffer keeps the
flow-control surface minimal and predictable.

Edge buffer is **per-edge** capacity, distinct from the **InFlight limit**
(global in-flight RuntimeBatches, ADR-006 §5). Both bound memory; the edge
buffer bounds per-edge queueing, InFlight bounds total work in progress. In
practice the effective in-flight count is the smaller of the two.

Making `DefaultEdgeBuffer` configurable is deferred — it will require a
unified flow-control design, not an ad-hoc per-pipeline flag.

### §3 Channel Ownership & Immutability (FROZEN)

`RuntimeBatch` is **immutable after construction**. The producer-consumer contract:

| Role | Rule |
|------|------|
| Producer (upstream node goroutine) | Constructs the `*RuntimeBatch`; once sent on any out-channel, MUST NOT mutate `Raw`, `BatchID`, `TenantID`, or `ExecutionID` |
| Consumer (downstream node goroutine) | Treats the received `*RuntimeBatch` as read-only; MUST NOT mutate `Raw` or any field |
| Broadcast (fan-out) | The SAME `*RuntimeBatch` pointer is sent on every out-channel (ADR-005 §2, ADR-006 §6) |

Why this is mandatory — broadcast corruption scenario:

```
       ┌── B
A ─────┤
       └── C

B mutates batch.Raw.Payload
  → C (holding the same pointer) observes corruption
  → the downstream merge pairs B's mutated payload with C's view of the "same" batch
```

This is a silent data-corruption bug. The immutability rule makes it impossible by contract. Enforcement:

- The engine never mutates a `*RuntimeBatch` after it is sent.
- Plugins receive `Raw` via gRPC; protobuf serialization produces an independent
  copy in the plugin process, so plugin-side mutation cannot reach the engine's
  shared object (ADR-005 §2).
- Within the engine, no goroutine writes to a received `RuntimeBatch`.

### §4 Relationship to InFlight (cross-reference)

| Mechanism | Scope | Bounds |
|-----------|-------|--------|
| Edge buffer (this ADR) | One edge's queue | Per-edge memory |
| InFlight limit (ADR-006 §5) | All in-flight RuntimeBatches | Total work in progress; also bounds `map[BatchID]MergeState` |

Both are backpressure mechanisms (ADR-004 §6). A full edge channel blocks the producer goroutine; an exhausted InFlight semaphore blocks source emission. Neither drops.

---

## Consequences

### Positive

- **Unambiguous ownership**: pointer + immutability means every receiver of a broadcast is provably safe without copying
- **Tunable backpressure**: edge buffer is configurable per-pipeline without code change
- **Memory-bounded by design**: edge buffer (per-edge) + InFlight (global) bound all queueing memory

### Negative

- **Immutability is a contract, not a language guarantee**: Go cannot enforce "no mutation of a pointed struct". This is a code-review and convention obligation; a violation is a silent bug, not a compile error
- **Pointer channels + immutability requires discipline in merge**: MergeState stores `*RuntimeBatch` pointers in `Parts`; they must not be mutated between arrival and emit (ADR-006 §4)

### Neutral

- Plugin Protocol unchanged
- `pb.Batch` unchanged (still the only transport entity)

---

## References

- `ADR-006` — Stage 5B Runtime Architecture (RuntimeBatch, Scheduler, MergeState, InFlight, Edge Channel & Ownership)
- `ADR-005` — Batch Identity and Merge (broadcast preserves BatchID; immutable shared reference)
- `ADR-004` — Runtime Foundation (§6 backpressure: block, no drop, no unbounded queue)
