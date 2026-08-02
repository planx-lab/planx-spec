# Execution Chain Enhancement Plan — Multi-Sink Fan-Out, Serial Processors, Branch Parallelism

**Status:** PLAN (no code changed). Awaiting review.
**Date:** 2026-08-02
**Author:** Execution-Chain Architect
**Authority consulted:** ADR-001, ADR-004, ADR-005, ADR-006, ADR-007, ADR-009, ADR-012, ADR-015; dag-spec.md, dag-validation.md, dag-runtime.md, planx-architecture.md, planx-ai-guardrails.md, AI_CONTRACT.md.

---

## 0. Executive Summary

This plan adds **three useful execution-chain capabilities** to Planx 4.0 without turning it into a general workflow engine:

1. **Multi-Sink fan-out (P0)** — a DAG may terminate in one *or more* required Sink nodes; every reachable terminal Sink must receive each BatchID (broadcast, At-Least-Once).
2. **Serial Processor chains (already supported)** — `P1 → P2 → P3`; the runtime already does this. We formalize and test it.
3. **Branch parallelism across independent Processor branches (already supported)** — the runtime already fans out via broadcast. We formalize and test it.

**The single hard engineering problem is #1.** The runtime already executes arbitrary DAG topologies (multi-processor, branch fan-out, fan-in merge) — *except* it hard-enforces exactly-one Sink at three layers and couples Source ACK + InFlight-token release to a single sink's write. Multi-Sink requires decoupling "per-sink write" from "per-batch completion (all required sinks written)".

**Scope discipline (what this plan is NOT):**
- NOT multiple Sources (frozen out — ADR-001, V-005).
- NOT per-node worker parallelism / partitioning / reorder buffers / multiple component instances (deferred — §11).
- NOT cross-Sink atomic commit, distributed transaction, exactly-once multi-Sink delivery, or persistent per-Sink recovery (explicitly out of scope — ADR-004 §3).
- NOT conditional edges, edge weights, retries, DLQ, schedules, loops, sub-pipelines (forbidden — dag-spec §10).

One new ADR is required (**ADR-016: Multi-Sink Completion & ACK**). It extends ADR-005 §4 (ACK) and ADR-006 §5 (InFlight) — it does **not** supersede them. No duplicate specs are created; existing ADRs and the DAG spec are amended in place where frozen rules change (Sink cardinality V-006).

---

## 1. Current-State Audit

### 1.1 What already works (do not re-build)

| Capability | Status | Evidence |
|---|---|---|
| Static DAG topology (`nodes[]`+`edges[]`) | ✅ Frozen, working | ADR-001; `spec.go`, `dag_executor.go` |
| **Serial Processor chains** (`src→P1→P2→snk`) | ✅ **Already works** | Each processor is its own goroutine draining an in-channel, calling `Process`, forwarding on its out-channel (`dag_run.go:229-256`). BatchID preserved, `Raw` replaced. |
| **Branch fan-out** (broadcast to ≥2 successors) | ✅ **Already works** | `send()` broadcasts the SAME immutable `*RuntimeBatch` pointer to every out-channel (`dag_run.go:152-163`, ADR-005 §2, ADR-007 §3). |
| **Branch parallelism** (independent branches run concurrently) | ✅ **Already works** | goroutine-per-node (`dag_run.go:106-123`); a fan-out node's successors run concurrently, each single-threaded. ADR-004 §2. |
| Fan-in merge by BatchID | ✅ Works | `mergeAndProcess` + `MergeState` (`dag_run.go:344+`, `mergestate.go`). |
| Bounded backpressure | ✅ Works | edge buffer = 16 (ADR-007 §2), InFlight = 64 (ADR-006 §5), source flow window (SDK `flow.Window`). |

**Conclusion:** Serial composition (A) and branch parallelism (B) from the product brief are *already implemented and frozen*. The plan's contribution for A and B is **formalization + test coverage + documentation**, not new runtime code.

### 1.2 What blocks Multi-Sink (the one hard problem)

Three layers hard-enforce **exactly-one Sink**:

1. **Spec validator** — `validate_dag.go:66-68`: `if sinks != 1 { return error }` (rule V-006).
2. **Plan validator** — `plan/validate.go:46-48`: re-asserts `sinks != 1`.
3. **Runtime** — `dag_executor.go:56-75`: asserts a third time.

And the runtime couples three concerns in **one place** — `runSinkNode.writeOne` (`dag_run.go:288-318`):

```
per successful WriteBatch(rb):
    1. ack(source)           ← Source learns "this batch is done"
    2. <-inflight             ← release the ONE token acquired at source emission
```

With one sink, "this sink wrote rb" ⟺ "rb is fully sunk". With N sinks, `rb` is broadcast to N sink in-channels; **each sink independently calls writeOne** → the source would be ACKed N× and the single InFlight token released N×. The cardinality invariant "1 acquire per emission, 1 release per write" (`dag_run.go:310-314`) is **structurally incompatible** with broadcast-to-N-sinks.

This coupling is the entire engineering task.

### 1.3 The Designer also hard-enforces exactly-one Sink

- `lib/validation.ts:31-32`: `if (sinks !== 1) errors.push('Exactly 1 sink required')`.
- `usePipelineStore.ts:118-128` (`addNode`) and `:154-164` (`addNodeAt`): adding a sink **silently replaces** any existing sink rather than appending. So the canvas *cannot* show two sinks today even before validation.

### 1.4 Proto/SDK/transport: no change needed for Multi-Sink

The audit confirmed the plugin protocol is unaffected:
- Each Sink is a **distinct session** with a distinct `SinkSPI` instance (`session_service.go:16-63`). N sinks = N sessions = N independent `WriteBatch` calls. They are already concurrency-safe by construction (separate processes, separate gRPC streams).
- `WriteBatch(batch) error` is synchronous/blocking and returns OK or error — sufficient for fail-fast.
- BatchID is **engine-internal** (`RuntimeBatch.BatchID`, UUIDv7) and never crosses the wire (`batch.proto:11-14`, `runtimebatch.go:7-11`). Completion tracking stays engine-internal. **No proto change.**
- `AckResponse` is empty today and stays empty — the ACK count semantics don't change (still count=1, window=1 per fully-completed batch).

### 1.5 Pre-existing doc discrepancy to reconcile

`dag-runtime.md:203` says edge channel `cap=InFlight`; **ADR-007 §2 freezes `cap=DefaultEdgeBuffer=16`** (InFlight=64 is a *separate* global bound). ADR-007 is authoritative. This plan corrects line 203 as part of the spec housekeeping — it is a pre-existing bug, not introduced by this work.

---

## 2. User-Value Analysis

### 2.1 Multi-Sink fan-out — HIGH value

**User scenario:** "Read changed rows from Postgres (CDC), then **write to a data warehouse (Snowflake) AND publish to a Kafka topic AND archive to S3**." Today this requires three separate pipelines reading the same source three times — triple source load, triple connection cost, no consistency. Multi-Sink makes it one pipeline.

**What the user gets:**
- One source read → N downstream effects. The expensive/limited resource (the source, often a CDC log or poll against a production DB) is read **once**.
- Topological clarity: the canvas shows "these N sinks all depend on this one transform" — the dependency is explicit, not implied by running N pipelines.
- No new concepts to learn: it's still a DAG with one Source. The fan-out is just "more terminal nodes", which the DAG model already expresses.

**What the user does NOT get (and must be documented plainly):**
- No atomicity across sinks. If Snowflake succeeds and Kafka fails, replay re-delivers to Snowflake. **Sink components MUST be idempotent.** This is the price of At-Least-Once + fan-out.
- No partial ACK. There is no "2 of 3 sinks done" success state.

### 2.2 Serial Processors — MEDIUM value (mostly formalization)

**User scenario:** "Decode → Validate → Enrich → Filter → Encode" as a chain of single-purpose processors. Today this *runs* but is **not tested as a contract** and the Designer's processor model is a placeholder. Formalizing it (tests + clear Processor SPI contract) lets users compose the built-in processors (`planx-plugin-processors`: filter/field-mapper/json-transform/regex-replace) confidently.

### 2.3 Branch parallelism — MEDIUM value (mostly formalization)

**User scenario:** "After enrichment, branch into a 'fast path' (lightweight filter → Kafka) and a 'slow path' (heavy transform → warehouse)." Today this *runs* (broadcast + concurrent goroutines), but is untested and undocumented as a guarantee. Formalizing it lets users rely on it.

---

## 3. Required ADR / Spec Changes

### 3.1 NEW: ADR-016 — Multi-Sink Completion & ACK

**Title:** Multi-Sink Fan-Out Completion, ACK, and InFlight Semantics
**Status:** PROPOSED (this plan).
**Extends:** ADR-005 §4 (ACK), ADR-006 §5 (InFlight). **Does NOT supersede them** — single-sink behavior is the N=1 case of the new rule.

**Decision:**

**§1 Sink cardinality.** A DAG has **1 Source** (unchanged) and **≥1 Sink**. Each terminal Sink is **required** — there are no optional or best-effort Sinks. Multi-Sink = required broadcast/fan-out.

**§2 Completion model.** For each `BatchID`, the engine tracks per-Sink write completion in a **per-batch completion ledger** (engine-internal, keyed by BatchID). A batch is *complete* when **every required terminal Sink** has acknowledged its write of that BatchID. The Source ACK is emitted **once**, only after the batch is complete (all required sinks written).

**§3 InFlight release.** The single InFlight token acquired at Source emission (`runSourceNode`, `dag_run.go:175-181`) is released **once**, exactly when the batch becomes complete (§2). This preserves the 1-acquire/1-release invariant — generalized from "1 release per sink-write" to "1 release per all-sinks-written".

**§4 Failure (Fail-Fast, unchanged from ADR-004 §4).** Any Sink write failure fails the entire run: the run context is cancelled, sibling goroutines stop, no ACK is emitted for the failed BatchID. There is no partial ACK and no "continue with remaining sinks".

**§5 Replay & idempotency (consequence of At-Least-Once).** If sinks A and B succeed for a BatchID and sink C fails, the failed run emits no ACK. On retry/replay, A and B **will receive the same BatchID again**. Therefore **every Sink component MUST implement idempotent side-effects** (e.g., upsert by natural key, dedup by BatchID). Planx provides NO cross-Sink atomic commit, distributed transaction, exactly-once multi-Sink delivery, or persistent per-Sink completion recovery.

**§6 Backpressure (unchanged from ADR-004 §6 + ADR-007).** A slow required Sink backpressures the Source through: bounded edge channels (cap=16, ADR-007 §2) → bounded InFlight (64, ADR-006 §5) → Source emission blocks on `inflight <- struct{}{}` → no ACK → Source flow window exhausted → Source blocks. No drops, no unbounded buffering, no bypassing a slow required Sink, no ACK before all required Sinks complete.

**§7 Why this is not a general workflow engine.** Multi-Sink is *only* required broadcast to terminal nodes. It adds zero routing logic: no conditional edges, no Sink selection, no load balancing, no round-robin, no optional sinks, no partial success. The DAG topology fully determines delivery. This is the minimum generalization of "one sink" to "N sinks, all required" — it adds fan-out, not workflow.

### 3.2 AMEND: dag-spec.md §4.1 + dag-validation.md V-006 (Sink cardinality)

**Frozen-model change — requires explicit user approval** (AI_CONTRACT §"Frozen means frozen").

Change:
```
| Sink nodes | Exactly 1 |          ← today (V-006)
```
to:
```
| Sink nodes | 1 or more |          ← proposed (V-006')
```

All other validation rules are **unchanged or strengthened** (§4 of this plan). V-005 (Source = exactly 1) is untouched.

> **Note:** This is the *only* frozen-model change in the entire plan. PipelineSpec Go structs, RuntimePipelinePlan, RuntimeError, and the proto are NOT modified. The cardinality change is a validation-rule relaxation (one line in three validators), not a schema change — NodeSpec/EdgeSpec already represent ≥1 sink without modification.

### 3.3 AMEND: ADR-005 §4 (ACK) — add the multi-sink clause

Add a sentence: "When ≥1 Sink exists, the batch-scoped ACK is emitted once after *all* required terminal Sinks have written the batch (ADR-016 §2). The count/window values remain (1, 1)." This is an extension, not a contradiction — the single-sink case is unchanged.

### 3.4 AMEND: ADR-006 §5 (InFlight) — add the multi-sink release clause

Add: "The InFlight token is released once per batch, at completion (all required Sinks written), not once per Sink write (ADR-016 §3)." The default (64) and range (16..1024) are unchanged.

### 3.5 HOUSEKEEPING: fix dag-runtime.md:203

Correct `cap=InFlight` → `cap=DefaultEdgeBuffer (16)` to match ADR-007 §2 (the authoritative freeze). Pre-existing doc bug.

### 3.6 What is NOT amended

- ADR-001 (Static DAG) — unchanged. Multi-Sink is a valid static DAG.
- ADR-004 §1/§2 (Topological Scheduler, goroutine-per-node) — unchanged. Multi-Sink adds one goroutine per extra sink.
- ADR-007 (Edge Channel Contract) — unchanged. Each Source/Processor→Sink edge gets its own cap-16 channel; broadcast immutability already holds.
- ADR-009/012 (Component Model) — unchanged.
- PipelineSpec / RuntimePipelinePlan / RuntimeError Go structs — unchanged.
- Proto (`batch.proto`, `session.proto`, `plugin.proto`) — unchanged.

---

## 4. PipelineSpec & Graph-Validation Impact

### 4.1 The cardinality relaxation (only structural change)

V-006 changes from "exactly 1 sink" to "≥1 sink". One line, in three validators:

| Location | Today | After |
|---|---|---|
| `spec/validate_dag.go:66-68` | `if sinks != 1` | `if sinks < 1` |
| `plan/validate.go:46-48` | `if sinks != 1` | `if sinks < 1` |
| `runtime/dag_executor.go:56-75` | asserts exactly-1 | asserts ≥1 |

Error messages update: `"pipeline must have exactly 1 sink, got %d"` → `"pipeline must have at least 1 sink, got %d"`.

### 4.2 Rules that are ALREADY correct and need NO change

These were written for the general DAG and already hold for multi-sink — the audit confirmed each:

| Rule | Why it needs no change |
|---|---|
| V-004 (≥2 nodes) | Still true (≥1 source + ≥1 sink). |
| V-005 (exactly 1 source) | Untouched. |
| V-007 (valid kinds) | Untouched. |
| V-008/V-009 (id/format) | Untouched. |
| V-010 (plugin+component req) | Untouched. |
| V-011 (edge ref integrity) | Untouched. |
| V-012 (no self-loop) | Untouched. |
| V-013 (no dup edge) | Untouched. |
| V-014 (source in-degree 0) | Untouched. |
| V-015 (sink out-degree 0) | **Strengthens multi-sink**: every terminal sink is a true terminal. Already enforced per-sink. |
| V-016 (source out-degree ≥1) | Untouched. |
| V-017 (sink in-degree ≥1) | **Already per-sink**: each sink must be reachable. Holds for N sinks. |
| V-018 (acyclic, Kahn) | Untouched. |
| V-020 (processor in≥1, out≥1) | Untouched. |

### 4.3 Rule V-019 (reachability) — already correct, restate for clarity

V-019 requires: every node reachable from Source **and** every node can reach a Sink. Today's reverse-BFS targets "the (single) sink". With N sinks, the reverse-BFS must target **any sink** (a node is valid if it can reach *at least one* terminal sink). 

**Audit finding:** the current `reachableFrom` (`validate_graph.go:36-55`) does reverse-BFS from sink nodes. With the cardinality relaxation, this becomes "reverse-BFS from the *set* of sink nodes" — which is a one-line change (seed the BFS queue with all sinks instead of one). The reachability *semantics* ("every node reaches some sink") are already what we want; only the seed set grows. No new rule.

### 4.4 "No dangling Processor branches" — already enforced

A Processor branch that doesn't reach any Sink violates V-019 (can't reach sink). A Sink-only branch off the source is valid (source→sink2). There is no new "dangling branch" rule — V-019 covers it.

### 4.5 Designer validation mirrors engine

`lib/validation.ts:31-32` changes `!== 1` → `< 1` for sinks. `addNode`/`addNodeAt` (`usePipelineStore.ts:118-128, 154-164`) change from "replace existing sink" to **"append"** (sinks are no longer single-cardinality). The reverse-BFS reachability seed (`validation.ts:88-101`) seeds from all sinks.

---

## 5. Runtime Completion / ACK Model for Multiple Terminal Sinks

### 5.1 The per-batch completion ledger (new, engine-internal)

A new struct tracks, per BatchID, which required Sinks have written:

```go
// batchCompletion tracks per-batch sink-write completion. Engine-internal;
// never crosses the wire. One entry per in-flight BatchID.
type batchCompletion struct {
    batchID   string
    remaining map[string]struct{}  // sink node IDs not yet written
    // released bool                  // InFlight released + ACK emitted (guard)
}
```

- Populated when the Source emits a batch: `remaining` = the set of **terminal Sink node IDs reachable from the Source** (computed once at DAG build time — the "required sinks" set).
- A sink's successful `WriteBatch` removes its node ID from `remaining`.
- When `remaining` becomes empty → **batch complete**: emit the single Source ACK (count=1, window=1) and release the single InFlight token.
- Guarded by the BatchID so cancellation/fail-fast can't double-release.

### 5.2 The "required sinks" set (computed once)

At `dagExecutor` construction, compute `requiredSinks []string` = all nodes with `PluginKind=="sink"` (they are all required by §1). This set is the seed for every batch's `remaining`. Complexity: O(nodes) once.

### 5.3 Execution flow (per batch, multi-sink)

```
Source emits rb (BatchID = B):
    acquire InFlight token
    completion[B] = { remaining: {snk-a, snk-b, snk-c} }
    broadcast rb to all out-channels  (send(): same immutable pointer)

  [each sink goroutine, independently]
  snk-a: WriteBatch(rb) ok → completion[B].remaining -= "snk-a"
  snk-b: WriteBatch(rb) ok → completion[B].remaining -= "snk-b"
  snk-c: WriteBatch(rb) ok → completion[B].remaining -= "snk-c"
                              ↓ remaining empty → batch B complete
                              ack(source, 1, 1)
                              release InFlight token
                              delete completion[B]
```

### 5.4 What changes in `runSinkNode`

`writeOne` (today: WriteBatch → ack → release) becomes: **WriteBatch → mark this sink done in completion[B] → if complete, ack+release**. The ACK and InFlight release move *out* of the per-sink path and into the *completion-check* path. This is the decoupling the audit identified as necessary.

### 5.5 N=1 is the degenerate case

With one sink, `remaining` has one entry; the first (only) write completes it; ack+release fire immediately. Behavior is identical to today. This is why ADR-016 *extends* rather than *supersedes* ADR-005/006.

---

## 6. Failure, Replay & Idempotency Semantics

### 6.1 Failure modes

| Failure | Behavior | ACK? | InFlight token |
|---|---|---|---|
| Sink A write fails (B,C pending/done) | **Fail-Fast** (ADR-004 §4): cancel run ctx, all goroutines exit. | **No ACK** for this BatchID | Released at run teardown (ctx cancellation path), not via completion |
| Source read fails | Fail-Fast, no ACK for the failed batch | No | Released in source error path (`dag_run.go:199`) |
| ACK RPC itself fails | Fail-Fast (`dag_run.go:305-309`) | n/a | Fail the run |
| One sink slow, others done | No failure. Slow sink holds its edge channel + its `remaining` slot. Backpressure propagates (§7). Source blocks on InFlight. | No ACK until slow sink done | Held until completion |

### 6.2 Replay semantics (the hard truth, must be documented in ADR-016 §5)

Delivery is **At-Least-Once** (ADR-004 §3). Multi-Sink does not change this — it *amplifies* its consequence:

> If sinks A and B succeed for BatchID X and sink C fails, the run fails with no ACK for X. On retry, the source re-emits X, and **A and B will receive X again**. Planx provides no cross-Sink atomic commit and no exactly-once multi-Sink delivery.

**Mandatory mitigation:** every Sink component MUST be idempotent. The plugin discovery descriptor's `Capabilities` (ADR-011) SHOULD declare this, and the Designer/Docs SHOULD surface an idempotency requirement when multiple sinks are configured. This plan does not *enforce* idempotency (it cannot — side effects are external), but ADR-016 §5 makes it a documented hard requirement on Sink authors.

### 6.3 RuntimeError — no new code needed (audit-confirmed)

The audit confirmed RuntimeError (`errors.go:8-50`) already has `CodePluginFailed` with `StageType` including `StageSink`. A sink write failure is already `CodePluginFailed`/`StageSink`. **No frozen-model change to RuntimeError.** The completion ledger is engine-internal and fails via the existing `fail(err)` path. We do NOT add a "partial completion" error code — Fail-Fast means there is no partial-success state to report; the run is FAILED with the first sink's error.

---

## 7. Backpressure & Memory-Bound Guarantees

### 7.1 The backpressure chain (unchanged mechanisms, multi-sink-aware)

A slow required Sink backpressures through the **existing** frozen mechanisms — no new mechanism is invented:

```
slow snk-c: WriteBatch blocks
  → snk-c's in-channel (cap=16, ADR-007 §2) fills
  → the processor/source feeding snk-c blocks in send() (dag_run.go:154-163)
  → that branch stalls
  → InFlight tokens (cap=64, ADR-006 §5) are not released for batches stuck behind snk-c
  → InFlight semaphore fills → source's `inflight <- struct{}{}` blocks (dag_run.go:180)
  → no ACK → Source flow window (SDK flow.Window) exhausts
  → Source ReadBatch blocks
```

Every link is bounded, nothing is dropped, no sink is bypassed, no ACK fires early. **All four frozen backpressure mechanisms compose correctly under multi-sink without change.**

### 7.2 Memory bound (unchanged)

Worst-case in-flight memory = `DefaultInFlight (64)` × batch-size, independent of sink count. The completion ledger adds `O(sinks)` map entries per in-flight batch — negligible (a few pointers per batch). Edge channels multiply by sink count only on the *fan-out edges* (source/processor → each sink), each capped at 16 — bounded.

### 7.3 What is forbidden (restated, unchanged)

- Dropping batches ❌
- Unbounded buffering ❌
- Bypassing a slow required Sink ❌
- ACK before all required Sinks complete ❌
- Per-sink worker pools / partitioning ❌ (deferred, §11)

---

## 8. Designer Impact

### 8.1 Validation relaxation

`lib/validation.ts:31-32`: `sinks !== 1` → `sinks < 1`. Error text: "At least 1 sink required (got N)." Reachability reverse-BFS seeds from all sinks (one-line change to the seed set).

### 8.2 Canvas allows multiple sinks

`usePipelineStore.addNode`/`addNodeAt` (`:118-128, :154-164`): remove the "replace existing sink" branch for `type === 'sink'` — sinks append like processors. **Source keeps its replace-single semantics** (cardinality unchanged). The `nodeType` comment in `types/node.ts:7` ("determines position constraints in the linear chain") is a pre-DAG vestige — update it to reflect the DAG model.

### 8.3 Visual feedback for fan-out (minimal)

The canvas already renders arbitrary edges (it's ReactFlow). No new node type. The one UX addition worth considering (Phase 2, not blocking): when a second sink is added, a subtle hint that "all sinks receive every batch (broadcast)" — but this is documentation, not mechanism. The Processor-only fan-out (branch parallelism) already works visually without changes.

### 8.4 Plugin palette / Capabilities

The audit found the Designer's `PluginInfo`/`ComponentInfo` types (`types/plugin.ts:30-45`) do **not** surface `Capabilities` (delivery semantics, parallelism) even though the proto defines them. **Out of scope for this plan** — but flagged: when multi-sink ships, a Sink's `DeliverySemantics` (AT_LEAST_ONCE vs EXACTLY_ONCE) becomes user-relevant for the idempotency warning (§6.2). A follow-up to surface Capabilities in the Designer is recommended but not required for Multi-Sink to function.

---

## 9. Observability Changes

### 9.1 Per-Sink status (already plumbed, extend the metric)

`emit(nodeId, status, errStr)` (`dag_run.go:18-27`) already reports per-node status → `coordinator.go:154-156` → `NodeStatusCallback`. With N sinks, each sink reports independently. The `nodeStatuses` JSON the toolbar reads (`controlPlane.ts:96-104`) already supports N entries. **No change needed** — multi-sink status "just works" because node status is per-node, not per-pipeline.

### 9.2 New metric: per-batch completion latency (recommended)

Add a metric/histogram: time from Source emission to batch-completion (all sinks written), per BatchID. This is the multi-sink "critical path" latency and the key signal for "which sink is the bottleneck". The completion ledger (§5.1) is the natural instrumentation point. Existing telemetry (`commontel.RecordAckLatency`) records ACK latency; multi-sink makes ACK latency = slowest-sink latency, which is exactly the right thing to surface.

### 9.3 Existing metrics that remain valid

`UpdateInFlightBatches`, `RecordBatchSent`/`RecordBatchReceived`, `RecordStageLatency`, `RecordError` — all per-node and remain correct. `RecordBatchReceived` on the sink will fire N× per batch (once per sink) — this is correct and desirable (it shows per-sink throughput).

---

## 10. E2E Acceptance-Test Matrix

Test naming: `MS-` (multi-sink), `SP-` (serial processors), `BP-` (branch parallelism).

### 10.1 Functional correctness

| ID | Topology | Assertion |
|---|---|---|
| MS-1 | `src → snk-a, snk-b` (2 sinks, direct from source) | Both sinks receive every batch; ACK after both; InFlight released once per batch |
| MS-2 | `src → P → snk-a, snk-b` (shared processor, 2 sinks) | Both sinks receive P's output; broadcast is the same pointer pre-gRPC |
| MS-3 | `src → snk-a, snk-b, snk-c` (3 sinks) | All three receive every batch; completion = all three |
| MS-4 | `src → snk-a` (N=1 degenerate) | Identical behavior to today (regression guard) |
| SP-1 | `src → P1 → P2 → P3 → snk` (3 serial processors) | Each P transforms 1:1, BatchID preserved end-to-end |
| SP-2 | `src → P1 → P2 → snk` with P2 returning error | Fail-Fast, no ACK, run FAILED |
| BP-1 | `src → {P1→snk-a, P2→snk-b}` (2 independent branches) | Both branches run concurrently; both sinks receive every batch |
| BP-2 | `src → {P1, P2} → merge → snk` (diamond) | Merge by BatchID; snk receives once per batch (existing fan-in) |

### 10.2 Validation rules

| ID | Spec | Expected |
|---|---|---|
| V-006' | 0 sinks | Reject: "at least 1 sink" |
| V-006' | 2 sinks | Accept |
| V-006' | 1 sink | Accept (N=1) |
| V-019' | `src → P(dangling)`, `src → snk` | Reject P (can't reach sink) |
| V-019' | `src → {snk-a, snk-b}` both reachable | Accept |

### 10.3 Failure & backpressure

| ID | Scenario | Assertion |
|---|---|---|
| MS-F1 | snk-a succeeds, snk-b fails on batch X | Run FAILS; no ACK for X; on retry both re-receive X (demonstrate idempotency need) |
| MS-F2 | snk-b slow (sleep 500ms/batch), snk-a fast | Source backpressures; InFlight fills; no ACK until snk-b done; no drops |
| MS-F3 | ACK RPC fails | Run FAILS (existing path, regression) |
| MS-BP1 | InFlight=2, 3 sinks, batches pile | Source blocks after 2 in-flight; resumes as sinks complete |

### 10.4 Concurrency invariants

| ID | Assertion |
|---|---|
| MS-C1 | With `go test -race`: no data race in completion ledger under N sinks |
| MS-C2 | InFlight token released exactly once per batch (no double-release deadlock, no leak) |
| MS-C3 | ACK called exactly once per batch (count by BatchID) |
| BP-C1 | Branch parallelism: two branches make progress concurrently (timing test with sleeps) |

---

## 11. Benchmark Plan for Future Intra-Node Parallelism (Deferred)

### 11.1 Why intra-node parallelism (C) is deferred

The product brief distinguishes:
- **A. Serial composition** — done (§2.2).
- **B. Branch parallelism** — done (§2.3).
- **C. Intra-node parallelism** — one Processor processing multiple batches concurrently — **deferred**.

C is deferred because it breaks a frozen invariant and the payoff is unmeasured:

1. **Breaks single-threaded-per-node** (ADR-004 §2). A node today is a single goroutine draining its in-channel sequentially — this guarantees per-path FIFO (ADR-004 §7) and simplifies plugin authoring (no concurrency in the SPI). Concurrent batches in one node requires either (a) the plugin to be thread-safe (new SPI contract burden) or (b) N component instances (new session/pool model).
2. **Breaks per-path FIFO** unless a reorder buffer is added — which the product brief explicitly forbids in this phase.
3. **Unmeasured payoff.** Processors are typically I/O-light (the audit's processor plugin is filter/mapper/regex — CPU-bound, microsecond-scale). Intra-node parallelism helps only when one Processor is the bottleneck *and* is CPU-bound *and* is thread-safe. We have no data showing this.

### 11.2 Measurements required before C may be reconsidered

Before any intra-node parallelism proposal, collect:

| Metric | Why |
|---|---|
| Per-node CPU vs wall-clock ratio (per Processor kind) | Is the Processor actually CPU-bound, or waiting on I/O? |
| Per-node throughput (batches/sec) vs Source throughput | Is any single Processor the bottleneck? |
| Batch latency p50/p99 per Processor | How much headroom is there? |
| Branch utilization (are other branches idle waiting on the slow one?) | Does branch parallelism (B) already solve the bottleneck without C? |
| Plugin thread-safety survey | How many existing Processors would break under concurrent Process? |

**Decision gate:** C is reconsidered only if (a) a real workload shows a single CPU-bound Processor bottlenecking the pipeline, AND (b) branch parallelism (B) cannot resolve it (the dependency is serial), AND (c) the Processor is proven thread-safe or the SPI is extended with a concurrency contract. Until then, A+B cover the useful parallelism.

### 11.3 Future optimization path: operator chaining/fusion (assess, do not implement)

**Idea:** adjacent lightweight builtin Processors (`filter → field-mapper`) could be *fused* into a single component invocation to avoid the gRPC round-trip and channel hop between them.

**Assessment:**
- This aligns with ADR-015's reserved `BUILTIN` runtime mode (in-process, no serialization) — fusion is the natural use case for BUILTIN.
- The payoff is real only for chains of *builtin* processors (external gRPC processors already pay the round-trip per node; fusion across process boundaries is a different, harder problem).
- Risk: fusion changes the per-node single-threaded and per-path FIFO model if done naively (a fused node still must preserve BatchID 1:1).

**Recommendation:** do NOT implement now. After Multi-Sink ships, benchmark a chain of 3 builtin processors (filter→mapper→regex) with and without a prototype fusion path. If the channel-hop + gRPC overhead is >20% of end-to-end latency, propose an ADR for BUILTIN-mode fusion. Until then it is speculative (YAGNI — guardrails §"minimum code").

---

## 12. Phased Implementation Plan (Independent Review Gates)

Each phase is independently reviewable and shippable. No phase modifies the proto, SDK SPI, or frozen Go structs (except the one-line V-006 relaxation in §3.2, gated behind Phase 0 approval).

### Phase 0 — Spec & ADR (REVIEW GATE — no code)

**Deliverables:**
- ADR-016 (new, §3.1) — written, status PROPOSED.
- ADR-005 §4 / ADR-006 §5 amendments (§3.3, §3.4).
- dag-spec.md §4.1 + dag-validation.md V-006 amendment (§3.2) — **the frozen-model change, requires explicit user approval.**
- dag-runtime.md:203 fix (§3.5).
- Update dag-designer.md if it asserts single-sink (audit did not confirm; check).

**Gate:** User approves ADR-016 + the V-006 cardinality relaxation. No runtime/designer/proto change until this gate passes.

### Phase 1 — Validation relaxation + Designer (REVIEW GATE — no runtime change)

**Deliverables:**
- Engine: V-006 `!= 1` → `< 1` in `validate_dag.go`, `plan/validate.go`, `dag_executor.go` (the assert). V-019 reverse-BFS seeds from sink *set*.
- Designer: `validation.ts:31-32` sink `< 1`; `addNode`/`addNodeAt` append sinks; reachability seed from all sinks.
- Tests: V-006' validation matrix (§10.2), Designer allows 2 sinks on canvas.

**Gate:** A pipeline with 2 sinks *validates* (engine + designer). Runtime does NOT yet execute multi-sink (the old ACK/InFlight coupling still asserts/behaves for N=1; N>1 will misbehave — that's Phase 2). **Phase 1 must not be shipped standalone to users** — it is a review checkpoint, gated behind Phase 2.

### Phase 2 — Multi-Sink runtime (REVIEW GATE — the hard part)

**Deliverables:**
- `batchCompletion` ledger (§5.1) + `requiredSinks` set (§5.2).
- Refactor `runSinkNode.writeOne`: WriteBatch → mark sink done → completion-check → (if complete) ack+release. The ack/release move out of the per-sink path.
- `runDAG`: the single `sourceRT`/`ack` closure stays (one source), but ack is invoked from the completion-check, not from writeOne directly.
- Tests: MS-1..MS-4, MS-F1..MS-F3, MS-BP1, MS-C1..MS-C3 (§10.1, §10.3, §10.4) under `-race`.
- Observability: per-batch completion-latency metric (§9.2).

**Gate:** Full MS test matrix green under `-race`. Browser E2E: build a 2-sink pipeline (e.g., `csv-source → {sink-stdout, sink-stdout}` or a second sink plugin) and verify both receive every batch. This is the gate that makes Multi-Sink shippable.

### Phase 3 — Serial Processor & Branch Parallelism formalization (REVIEW GATE)

**Deliverables:**
- Tests: SP-1, SP-2, BP-1, BP-2, BP-C1 (§10.1, §10.4) — these capabilities *already run*; this phase adds the contract tests that prevent regression.
- Docs: dag-runtime.md gains explicit "Serial Composition" and "Branch Parallelism" sections citing the test IDs as the contract.
- processors-design.md: confirm the builtin processors preserve BatchID 1:1 (they do — audit).

**Gate:** SP/BP tests green. These capabilities are now *guaranteed* by test, not just *present* by implementation.

### Phase 4 — Idempotency documentation & Capabilities surfacing (REVIEW GATE)

**Deliverables:**
- ADR-016 §5 idempotency requirement surfaced in: plugin README template, Designer Sink config (a note when ≥2 sinks), SDK Sink doc.
- (Recommended, separable) Surface `Capabilities.DeliverySemantics` in Designer `PluginInfo` so users see AT_LEAST_ONCE sinks alongside the multi-sink idempotency warning (§8.4).

**Gate:** A user adding a second sink sees a clear warning that sinks must be idempotent. No behavior change.

### What is explicitly NOT in any phase

- Multiple Sources.
- Per-node worker parallelism / partitioning / reorder buffers (§11).
- Operator fusion / BUILTIN mode (§11.3).
- Cross-sink atomicity / exactly-once / per-sink persistent recovery.
- Proto changes.

---

## 13. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Completion ledger race/deadlock under Fail-Fast cancellation | Medium | High (hang) | Design ledger operations under a mutex with ctx.Done() guards; MS-C1..C3 `-race` tests; Fail-Fast releases InFlight in the cancellation path, not via completion |
| Double ACK or double InFlight release on the N=1→N boundary | Medium | High (deadlock or source stall) | `batchCompletion.released` guard flag; MS-C2/C3 assert exactly-once per BatchID |
| Existing single-sink pipelines regress | Low | High | MS-4 regression test (N=1 identical behavior); Phase 2 runs the *full existing* test suite unchanged |
| Users assume multi-sink is atomic | Medium | Medium (data dup) | ADR-016 §5 + Phase 4 Designer warning; README |
| V-019 reachability seed change has an edge case | Low | Medium (accepts bad graph) | V-019' tests (§10.2); the change is "seed BFS from sink set" — semantics unchanged |
| Frozen-model approval for V-006 not granted | — | Blocks plan | Phase 0 is a review gate; no code proceeds without it |

---

## 14. Summary of Touched Files (preview — NOT executed)

**Engine (Phase 1+2):**
- `internal/pipeline/spec/validate_dag.go` — V-006 one line; V-019 seed.
- `internal/pipeline/plan/validate.go` — V-006 one line.
- `internal/pipeline/runtime/dag_executor.go` — assert ≥1; compute `requiredSinks`.
- `internal/pipeline/runtime/dag_run.go` — `runSinkNode.writeOne` refactor; completion ledger wired in `runDAG`.
- `internal/pipeline/runtime/completion.go` — NEW: `batchCompletion` ledger.
- `internal/pipeline/runtime/*_test.go` — MS/SP/BP tests.

**Specs (Phase 0):**
- `planx-spec/adr/016-multi-sink-completion-ack.md` — NEW.
- `planx-spec/adr/005-*.md`, `006-*.md` — amendment clauses.
- `planx-spec/dag-spec.md` §4.1, `dag-validation.md` V-006, `dag-runtime.md:203`.

**Designer (Phase 1):**
- `src/lib/validation.ts` — sink `< 1`; reachability seed.
- `src/stores/usePipelineStore.ts` — `addNode`/`addNodeAt` append sinks.
- `src/types/node.ts` — comment fix.

**Proto / SDK:** NONE.

**Frozen structs (PipelineSpec / RuntimePipelinePlan / RuntimeError / Tenant):** NONE modified (V-006 is a validation rule, not a struct field).

---

**END OF PLAN. No code was modified. Awaiting review of Phase 0 (ADR-016 + V-006 cardinality relaxation) before any implementation.**
