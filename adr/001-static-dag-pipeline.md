# ADR-001: Replace Linear Pipeline with Static DAG

**Status:** ACCEPTED
**Date:** 2026-06-20
**Deciders:** Architecture Editor

---

## Context

Planx 4.0 currently defines pipelines as a linear chain:

```yaml
spec:
  source: { ... }
  processors:
    - { ... }
    - { ... }
  sink: { ... }
```

This model enforces a single sequential path through processors.
It cannot express:

1. **Fan-out**: One source feeding two parallel processor chains
2. **Fan-in**: Two processor chains converging into one sink
3. **Diamond**: Source → two processors → merge → sink

Users need these topologies for data pipelines:
- Ingest from one source, transform in parallel (validation + enrichment), then load
- Split data into hot/cold paths, process independently, merge for storage

The linear model is a **subset** of what a DAG can express.
A linear pipeline `S → P1 → P2 → T` is identical to DAG edges `S→P1, P1→P2, P2→T`.

---

## Decision

Replace the linear `source → processors[] → sink` model with a **static DAG**:

```yaml
spec:
  nodes:
    - id: src
      kind: source
      plugin: source-hello
    - id: proc-a
      kind: processor
      plugin: processor-a
    - id: snk
      kind: sink
      plugin: sink-stdout
  edges:
    - from: src
      to: proc-a
    - from: proc-a
      to: snk
```

**Key properties:**
- Nodes are identified by unique `id` strings
- Edges are directed, unconditional, unweighted
- Node `kind` determines handle constraints (source: no in, sink: no out)
- Cardinality: exactly 1 source, exactly 1 sink, 0..N processors
- Config remains opaque `map[string]any`

---

## Consequences

### Positive

- Linear pipelines are a trivial subset of DAG pipelines
- Fan-out and fan-in are first-class, not workarounds
- `model.Node` and `model.Edge` already exist in the codebase — the runtime model anticipated this
- ReactFlow naturally renders DAGs — Designer already uses `@xyflow/react`
- Validation becomes a standard DAG problem (Kahn's algorithm, BFS reachability)

### Negative

- PipelineSpec changes from 3 named fields to 2 arrays — parsers must be updated
- Designer must handle edge creation UX (drag from handle to handle)
- Resolver must now perform topological sort instead of iterating an array
- Existing pipeline YAML files must be rewritten (no backward compatibility — this is acceptable per requirements)

### Neutral

- Plugin protocol is unchanged
- Config opaqueness is unchanged
- Batch transport is unchanged

---

## Alternatives Considered

### A. Keep linear but add "parallel" processor block

```yaml
processors:
  - parallel:
      - { ... }
      - { ... }
  - { ... }  # sequential after parallel
```

**Rejected**: Nested structure. Fan-in not expressible without additional syntax.
Adds parsing complexity for a subset of what DAG handles naturally.

### B. DAG with conditional edges

```yaml
edges:
  - from: src
    to: proc-a
    condition: "payload.size > 1024"
```

**Rejected**: Conditional routing is explicitly out of scope.
Adds runtime complexity, non-determinism, and testing burden.

### C. DAG with edge weights

**Rejected**: Weights imply scheduling priorities. Planx is not a scheduler.

---

## References

- `planx-spec/dag-spec.md` — Canonical PipelineSpec schema
- `planx-spec/dag-runtime.md` — Execution semantics
- `planx-spec/dag-validation.md` — Validation rules
- `planx-spec/planx-spec.md` — Updated AI control rules
