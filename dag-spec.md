# Planx 4.0 DAG PipelineSpec

**Status:** Current contract; explicit input/enrichment amendment approved 2026-10-15
**Version:** v4
**Replaces:** Linear PipelineSpec (source → processors[] → sink)
**Scope:** Canonical declarative format for Planx pipelines

---

## 1. Purpose

This document defines the **Static DAG PipelineSpec** — the ONLY supported pipeline topology
in Planx 4.0.

A pipeline is a directed acyclic graph of nodes connected by edges.
Each node configures one builtin or external component.
Edges are unweighted and unconditional. Builtin data uses the public Typed Records
contract; external sessions retain their SDK/protocol boundary.

The linear `source → processors[] → sink` model is **replaced entirely**.
There is no backward compatibility requirement.

---

## 2. Resource Model

PipelineSpec follows Kubernetes-style resource conventions.

```yaml
apiVersion: planx/v4
kind: Pipeline
metadata:
  name: my-pipeline
  tenantId: tenant-01
spec:
  nodes:
    - id: src
      kind: source
      plugin_id: csv
      component_id: source
      config:
        connection_ref: incoming-files
        path: readings.csv
    - id: proc
      kind: processor
      plugin_id: processors
      component_id: passthrough
    - id: snk
      kind: sink
      plugin_id: postgres
      component_id: sink
      config:
        connection_ref: warehouse
        table: public.readings
        write_mode: insert
        columns: [value]
  edges:
    - from: src
      to: proc
    - from: proc
      to: snk
```

---

## 3. Field Reference

### 3.1 Top-Level Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `apiVersion` | string | YES | Must be `planx/v4` |
| `kind` | string | YES | Must be `Pipeline` |
| `metadata` | Metadata | YES | Pipeline metadata |
| `spec` | Spec | YES | Pipeline definition |

### 3.2 Metadata

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | YES | Unique pipeline identifier |
| `tenantId` | string | YES | Owning tenant identifier |

### 3.3 Spec

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `nodes` | []NodeSpec | YES | 1..N nodes |
| `edges` | []EdgeSpec | YES | 0..N edges |

### 3.4 NodeSpec

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | YES | Unique node identifier within pipeline |
| `kind` | string | YES | `source` \| `processor` \| `sink` |
| `plugin_id` | string | YES | Catalog connector identity |
| `component_id` | string | YES | Component identity within the connector |
| `input_mode` | string | NO | Processor/Sink: `single` (default) or explicit `append`; forbidden on Source |
| `config` | object | NO | Component-owned configuration; opaque to generic scheduling |

The input mode is one authored node field, separate from domain `config`.
`single` requires one incoming edge for execution. `append` accepts one or more;
multiple incoming edges require this explicit declaration. Unknown modes fail.
The field survives JSON/YAML, resolution, runtime-model conversion and Designer
history. A saved draft can remain incomplete; execution cannot infer or inject
`append`.

### 3.5 EdgeSpec

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `from` | string | YES | Source node ID |
| `to` | string | YES | Target node ID |

An edge MAY NOT carry:

| Forbidden | Reason |
|-----------|--------|
| `condition` | No conditional routing |
| `weight` | No weighted edges |
| `priority` | No priority-based scheduling |
| `retry` | No per-edge retry policy |
| `timeout` | No per-edge timeout |
| `metadata` | No edge metadata |

---

## 4. Cardinality Constraints

### 4.1 Graph Cardinality (node/edge counts)

| Constraint | Value |
|------------|-------|
| Minimum nodes | 2 (1 source + 1 sink) |
| Maximum nodes | Unbounded |
| Source nodes | Exactly 1 |
| Sink nodes | 1 or more (ADR-016) |
| Processor nodes | 0..N |
| Node ID uniqueness | Must be unique within pipeline |
| Edge `from` and `to` | Must reference existing node IDs |

A pipeline with only `source → sink` (zero processors) is valid. Multiple
terminal Sinks are valid fan-out (required broadcast, ADR-016): every reachable
Sink receives each BatchID.

### 4.2 Processor I/O Cardinality (data-flow contract)

Each Processor node has a strict **1 input → 1 output** contract:
for every batch received, the Processor emits exactly one batch.
This is frozen in `adr/005-batch-identity-and-merge.md` §1.

| Forbidden plugin behavior | Reason |
|---------------------------|--------|
| Split Processor (1 input → N outputs) | Breaks BatchID lineage; fan-out is graph topology only |
| Aggregate Processor (N inputs → 1 output) | Reintroduces windowing; fan-in is graph topology only |
| Zero-output Processor (1 input → 0 outputs) | Silent data loss; violates At Least Once |

Branching (fan-out) and convergence (fan-in) MUST be expressed as graph edges
(multiple out-edges / multiple in-edges on a node), never as Processor behavior.

---

## 5. Supported Topologies

### 5.1 Linear Chain

```
A(source) → B(processor) → C(sink)
```

### 5.2 Fan-Out (Broadcast)

```
           ┌── B
A(source)──┤
           └── C
```

A copies its output to B and C. B and C receive independent copies.

### 5.3 Fan-In (Explicit Append)

```
A──┐
   ├── C
B──┘
```

C must declare `input_mode: append`. It waits for the same BatchID from both A
and B, appends compatible typed record collections in declared edge order and
executes once. Duplicates remain separate records. This does not merge fields.

### 5.4 Diamond

```
           ┌── B ──┐
A(source)──┤        ├── E(sink)
           └── C ──┘
```

The receiving E node in this diamond must explicitly declare `input_mode: append`.
For independent lookups that supplement one original record, use the bounded
Lookup enrichment component rather than appending separate record copies.

### 5.5 Illegal Topologies

| Topology | Violation |
|----------|-----------|
| Zero source nodes | Cardinality |
| Zero sink nodes | Cardinality |
| Multiple source nodes | Cardinality |
| Cycle (A→B→C→A) | DAG constraint |
| Self-loop (A→A) | DAG constraint |
| Disconnected node | Reachability |
| Unreferenced node in edge | Referential integrity |

---

## 6. Config Opaqueness (UNCHANGED)

The `config` field is an **opaque JSON object**.

| Rule | Description |
|------|-------------|
| Generic scheduling keeps config opaque | Builtin domain factories and external plugins own their configuration semantics |
| Engine MUST serialize | Config is marshaled to `[]byte` for runtime delivery |
| Component MUST validate | Builtin factory or external plugin owns domain validation |
| Component MUST describe | The Catalog publishes configuration schema and capabilities |

Engine view:

```go
Config map[string]any `yaml:"config,omitempty"`
```

Runtime view:

```go
Config []byte // Opaque configuration
```

---

## 7. Serialization

PipelineSpec is **serialization-agnostic**:
- YAML is the preferred human-authoring format
- JSON is equivalent and fully supported
- No behavioral difference exists between formats

---

## 8. Authorship

PipelineSpec is **human-authored**:
- Users create and edit specifications directly
- Specifications are declarative intent, not execution instructions
- Tooling (UI, CLI, API) MAY generate specifications on behalf of users

---

## 9. Specification Lifecycle

```
Authoring Spec → Control Plane API → Runtime Plan → Executor
```

| Stage | Artifact | Owner |
|-------|----------|-------|
| Authoring | PipelineSpec (DAG) | User / Tooling |
| API Submission | CreatePipelineRequest | Control Plane |
| Resolution | RuntimePipelinePlan (DAG) | Resolver |
| Execution | Runtime instances and execution state | Runtime; SDK owns external sessions |

RuntimePipelinePlan preserves the authored DAG and input modes. The single
Resolver selects builtin factories or genuine external factories. Runtime edges
express data dependencies; they are not per-edge gRPC connections. SDK owns the
external process/session transport.

---

## 10. Forbidden Extensions

The following MUST NOT be added to PipelineSpec:

| Item | Reason |
|------|--------|
| Split Processor behavior (1 input → N outputs) | Violates 1:1 contract; fan-out is graph topology only (ADR-005 §1) |
| Aggregate Processor behavior (N inputs → 1 output) | Violates 1:1 contract; fan-in is graph topology only (ADR-005 §1) |
| Dynamic nodes (add/remove at runtime) | Static DAG only |
| Conditional edges | Broadcast only, no routing |
| Edge weights or priorities | Uniform execution |
| Retry policies | Out of scope |
| Circuit breakers | Out of scope |
| Cron or schedule triggers | Infrastructure concern |
| Loop constructs | DAG must be acyclic |
| Sub-pipelines or nested graphs | Flat DAG only |
| State machines | Out of scope |

---

## 11. Relationship to Previous Linear Model

| Aspect | Linear (deprecated) | DAG (current) |
|--------|---------------------|---------------|
| Topology | source → processors[] → sink | nodes[] + edges[] |
| Processor ordering | Implicit (array index) | Explicit (edge direction) |
| Fan-out | Not supported | Broadcast via multiple out-edges |
| Fan-in | Not supported | Explicit append and WaitAll via multiple in-edges |
| Validation | Implicit by struct | Explicit by DAG rules |
| Designer | Linear canvas | ReactFlow DAG canvas |
