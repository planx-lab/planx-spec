# Planx 4.0 DAG PipelineSpec

**Status:** FROZEN
**Version:** v4
**Replaces:** Linear PipelineSpec (source → processors[] → sink)
**Scope:** Canonical declarative format for Planx pipelines

---

## 1. Purpose

This document defines the **Static DAG PipelineSpec** — the ONLY supported pipeline topology
in Planx 4.0.

A pipeline is a directed acyclic graph of nodes connected by edges.
Each node wraps exactly one plugin.
Edges are unweighted, unconditional, and carry opaque batch data.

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
      plugin_id: source-hello
      component_id: source
      config:
        interval: 5s
    - id: proc
      kind: processor
      plugin_id: processor-transform
      component_id: processor
      config:
        field: value
    - id: snk
      kind: sink
      plugin_id: sink-stdout
      component_id: sink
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
| `plugin` | string | YES | Plugin name resolved from registry |
| `config` | object | NO | Plugin-specific configuration (opaque) |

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

### 5.3 Fan-In (Merge)

```
A──┐
   ├── C
B──┘
```

C waits until it receives a batch from both A and B, then executes once.

### 5.4 Diamond

```
           ┌── B ──┐
A(source)──┤        ├── E(sink)
           └── C ──┘
```

### 5.5 Illegal Topologies

| Topology | Violation |
|----------|-----------|
| Zero source nodes | Cardinality |
| Zero sink nodes | Cardinality |
| Multiple source nodes | Cardinality |
| Multiple sink nodes | Cardinality |
| Cycle (A→B→C→A) | DAG constraint |
| Self-loop (A→A) | DAG constraint |
| Disconnected node | Reachability |
| Unreferenced node in edge | Referential integrity |

---

## 6. Config Opaqueness (UNCHANGED)

The `config` field is an **opaque JSON object**.

| Rule | Description |
|------|-------------|
| Engine MUST NOT parse | Config contents are never interpreted by planx-engine |
| Engine MUST serialize | Config is marshaled to `[]byte` for runtime delivery |
| Plugin MUST validate | Schema validation is the plugin's responsibility |
| Plugin MUST document | Config schema lives in plugin documentation |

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
| Execution | Session state | Executor |

RuntimePipelinePlan preserves the DAG structure: nodes resolve to plugin binary paths,
edges resolve to gRPC connections.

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
| Fan-in | Not supported | WaitAll via multiple in-edges |
| Validation | Implicit by struct | Explicit by DAG rules |
| Designer | Linear canvas | ReactFlow DAG canvas |
