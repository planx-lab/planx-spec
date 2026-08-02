# Planx 4.0 DAG Validation Rules

**Status:** FROZEN
**Version:** v4
**Scope:** Validation rules for PipelineSpec at submission time

---

## 1. Purpose

This document defines the **complete and non-negotiable** set of validation rules
that a PipelineSpec MUST satisfy before it is accepted by the Control Plane.

Validation is **structural** — it verifies graph topology and referential integrity.
It does NOT verify plugin availability, config schema validity, or runtime behavior.

---

## 2. Validation Phases

```
Phase 1: Structural (this document)
Phase 2: Plugin Resolution (registry lookup)
Phase 3: Config Validation (plugin self-validates)
```

Only Phase 1 is frozen here. Phases 2 and 3 are plugin concerns.

---

## 3. Phase 1: Structural Validation

### V-001: Metadata Completeness

```
Rule: metadata.name must be non-empty
Rule: metadata.tenantId must be non-empty
Error: "metadata.{field} is required"
```

### V-002: API Version

```
Rule: apiVersion must be "planx/v4"
Error: "apiVersion must be planx/v4, got {value}"
```

### V-003: Kind

```
Rule: kind must be "Pipeline"
Error: "kind must be Pipeline, got {value}"
```

### V-004: Minimum Nodes

```
Rule: len(spec.nodes) >= 2
Error: "pipeline must have at least 2 nodes (1 source + 1 sink), got {count}"
```

Rationale: A pipeline with only a source or only a sink is meaningless.

### V-005: Source Cardinality

```
Rule: Exactly 1 node with kind = "source"
Error: "pipeline must have exactly 1 source, got {count}"
```

### V-006: Sink Cardinality

```
Rule: At least 1 node with kind = "sink"  (ADR-016: relaxed from exactly 1 to ≥1)
Error: "pipeline must have at least 1 sink, got {count}"
```

Multiple terminal Sinks are required fan-out: every reachable Sink receives
each BatchID (ADR-016). All Sinks are required — none is optional or
best-effort.

### V-007: Valid Node Kinds

```
Rule: Every node.kind must be one of: "source", "processor", "sink"
Error: "node {id}: unknown kind '{kind}'"
```

### V-008: Node ID Uniqueness

```
Rule: All node.id values must be unique within the pipeline
Error: "duplicate node id '{id}'"
```

### V-009: Node ID Format

```
Rule: node.id must match regex: ^[a-zA-Z][a-zA-Z0-9_-]*$
Rule: node.id length must be 1 ≤ len ≤ 64
Error: "node id '{id}' is invalid"
```

### V-010: Node Plugin Required

```
Rule: Every node.plugin must be non-empty
Error: "node {id}: plugin is required"
```

### V-011: Edge Referential Integrity

```
Rule: Every edge.from must reference an existing node.id
Rule: Every edge.to must reference an existing node.id
Error: "edge {from} → {to}: node '{id}' not found"
```

### V-012: No Self-Loops

```
Rule: No edge where from == to
Error: "self-loop detected: node '{id}' → '{id}'"
```

### V-013: No Duplicate Edges

```
Rule: No two edges with the same (from, to) pair
Error: "duplicate edge: {from} → {to}"
```

### V-014: Source In-Degree

```
Rule: The source node must have in-degree = 0
Error: "source node '{id}' has in-degree {degree}, must be 0"
```

Rationale: The source generates data; it cannot receive data from any node.

### V-015: Sink Out-Degree

```
Rule: The sink node must have out-degree = 0
Error: "sink node '{id}' has out-degree {degree}, must be 0"
```

Rationale: The sink consumes data; it cannot send data to any node.

### V-016: Source Out-Degree

```
Rule: The source node must have out-degree >= 1
Error: "source node '{id}' has out-degree 0, must connect to downstream"
```

Rationale: A source that connects to nothing produces data that goes nowhere.

### V-017: Sink In-Degree

```
Rule: The sink node must have in-degree >= 1
Error: "sink node '{id}' has in-degree 0, must receive data from upstream"
```

Rationale: A sink that receives nothing is unreachable.

### V-018: DAG — Cycle Detection

```
Rule: The graph must be acyclic
Method: Kahn's algorithm (topological sort)
Error: "cycle detected involving nodes: [{ids}]"
```

Algorithm:
1. Compute in-degree for each node
2. Enqueue all nodes with in-degree = 0
3. While queue is non-empty: dequeue, reduce in-degree of neighbors, enqueue newly zero
4. If processed count < total nodes: CYCLE EXISTS

The validator MUST return the IDs of all nodes involved in cycles,
not just "cycle detected: yes".

### V-019: Reachability — All Nodes Connected

```
Rule: Every node must be reachable from the source
Rule: Every node must be able to reach the sink
Error: "node '{id}' is not reachable from source"
Error: "node '{id}' cannot reach sink"
```

Method:
1. Forward BFS from source — all nodes must be visited
2. Reverse BFS from sink — all nodes must be visited
3. Nodes failing either check are unreachable

### V-020: Processor Connectivity

```
Rule: Every processor node must have in-degree >= 1 AND out-degree >= 1
Error: "processor node '{id}' has in-degree {degree}, must be >= 1"
Error: "processor node '{id}' has out-degree {degree}, must be >= 1"
```

Rationale: A processor that receives nothing is unreachable.
A processor that sends nothing is a dead end (unless it's the sink, which is covered by V-006).

---

## 4. Validation Execution

### 4.1 Order

Rules execute in fixed order. The first failure stops validation.

```
V-001 → V-002 → V-003 → V-004 → V-005 → V-006 → V-007 →
V-008 → V-009 → V-010 → V-011 → V-012 → V-013 → V-014 →
V-015 → V-016 → V-017 → V-018 → V-019 → V-020
```

### 4.2 Error Format

```json
{
  "valid": false,
  "errors": [
    {
      "code": "V-018",
      "message": "cycle detected involving nodes: [a, b, c]",
      "detail": "a → b → c → a"
    }
  ]
}
```

### 4.3 Success Format

```json
{
  "valid": true,
  "node_count": 4,
  "edge_count": 3,
  "levels": 3
}
```

---

## 5. What Validation Does NOT Check

| Concern | Validated by |
|---------|-------------|
| Plugin exists in registry | Plugin Registry (Phase 2) |
| Config matches plugin schema | Plugin self-validation (Phase 3) |
| Plugin binary is executable | Plugin Manager at runtime |
| gRPC endpoint is reachable | Plugin Manager at startup |
| Batch type compatibility between nodes | Plugin contract (developer responsibility) |

Validation is **structural only**. Type compatibility is a plugin design concern,
not a runtime enforcement.

---

## 6. Examples

### 6.1 Valid: Minimal Pipeline

```yaml
spec:
  nodes:
    - id: src
      kind: source
      plugin: source-hello
    - id: snk
      kind: sink
      plugin: sink-stdout
  edges:
    - from: src
      to: snk
```

Passes all rules. 2 nodes, 1 source, 1 sink, 1 edge, no cycles.

### 6.2 Valid: Diamond

```yaml
spec:
  nodes:
    - id: src
      kind: source
      plugin: source-hello
    - id: proc-a
      kind: processor
      plugin: processor-a
    - id: proc-b
      kind: processor
      plugin: processor-b
    - id: snk
      kind: sink
      plugin: sink-stdout
  edges:
    - from: src
      to: proc-a
    - from: src
      to: proc-b
    - from: proc-a
      to: snk
    - from: proc-b
      to: snk
```

### 6.3 Invalid: Cycle

```yaml
edges:
  - from: a
    to: b
  - from: b
    to: c
  - from: c
    to: a   # ← V-018: cycle
```

### 6.4 Invalid: Multiple Sources

```yaml
nodes:
  - id: src-1
    kind: source     # ← V-005
  - id: src-2
    kind: source     # ← V-005
```

### 6.5 Invalid: Disconnected Node

```yaml
nodes:
  - id: src
    kind: source
  - id: orphan
    kind: processor   # ← V-019: not reachable
  - id: snk
    kind: sink
edges:
  - from: src
    to: snk
```
