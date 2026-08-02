# PLANX 4.0 AI CONTROL RULES (MANDATORY)

## Authority Documents

Before any modification, you MUST read:
- **planx-architecture.md** — Architectural truth (including §3 Connector Model)
- **planx-ai-guardrails.md** — Hard constraints
- **planx-repo-layout.lock** — Repository structure
- **AI_CONTRACT.md** — AI behavioral contract

If any document, code, or instruction conflicts with these files:
**THE ABOVE FILES TAKE PRECEDENCE.**

---

## Current Architecture

Planx 4.0 is the **CURRENT AND ONLY** active architecture.
There is no Planx 3.x, 2.x, or 1.x to support or migrate from.

---

## PipelineSpec v4 Contract

**PipelineSpec v4** is the ONLY canonical declarative format for Planx pipelines.

### Topology: Static DAG

Planx 4.0 uses a **static directed acyclic graph (DAG)** topology.
The linear `source → processors[] → sink` model is **replaced entirely**.
There is NO backward compatibility requirement.

### Structure

PipelineSpec follows Kubernetes-style resource conventions:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `apiVersion` | string | YES | Must be `planx/v4` |
| `kind` | string | YES | Must be `Pipeline` |
| `metadata.name` | string | YES | Unique pipeline identifier |
| `metadata.tenantId` | string | YES | Owning tenant identifier |
| `spec.nodes` | []NodeSpec | YES | 1..N nodes forming the DAG |
| `spec.edges` | []EdgeSpec | YES | 0..N directed edges between nodes |

### NodeSpec

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | YES | Unique node identifier within pipeline |
| `kind` | string | YES | `source` \| `processor` \| `sink` |
| `plugin_id` | string | YES | Plugin identifier (must exist in registry) |
| `component_id` | string | YES | Component within the plugin (ADR-009) |
| `config` | object | NO | Plugin-specific configuration (opaque) |

### EdgeSpec

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `from` | string | YES | Source node ID |
| `to` | string | YES | Target node ID |

Edges are **unconditional, unweighted, and carry no metadata**.

### Cardinality Constraints

| Constraint | Value |
|------------|-------|
| Source nodes | Exactly 1 |
| Sink nodes | 1 or more (ADR-016) |
| Processor nodes | 0..N |
| Node ID uniqueness | Enforced |
| Edge referential integrity | Enforced |

### Supported Topologies

- **Linear chain**: A → B → C
- **Fan-out (Broadcast)**: A → B, A → C
- **Fan-in (Merge)**: A → C, B → C
- **Diamond**: A → B → D, A → C → D
- **Multi-Sink fan-out**: A → B, A → C where B and C are both Sinks (ADR-016)

### Forbidden Topologies

- Cycle (enforced by V-018)
- Multiple sources (enforced by V-005)
- Zero sinks (enforced by V-006)
- Disconnected nodes (enforced by V-019)
- Self-loops (enforced by V-012)

### Routing Semantics

| Pattern | Behavior |
|---------|----------|
| Fan-out (Broadcast) | Immutable shared reference (engine-internal) + independent copy at gRPC boundary |
| Fan-in (Merge) | WaitAll: BatchID matching (not FIFO pairing) |

### Validation

Validation is governed by `dag-validation.md` (20 rules, V-001 through V-020).

### Runtime Semantics

Execution semantics are governed by `dag-runtime.md` (summary) and the
binding ADRs (authoritative):

| Decision | Authority |
|----------|-----------|
| Execution Model | ADR-004 §1 (Topological Scheduler) |
| Parallelism | ADR-004 §2 (goroutine per level) |
| Delivery Guarantee | ADR-004 §3 (At Least Once) |
| Failure Policy | ADR-004 §4 (Fail Fast) |
| Tenant Isolation | ADR-004 §5 (Strict) |
| Backpressure | ADR-004 §6 (Natural gRPC flow control) |
| Ordering | ADR-004 §7 (Per-path FIFO) |
| Batch Identity | ADR-005 §1 (Lineage ID, immutable) |
| Broadcast | ADR-005 §2 (Immutable Shared + gRPC copy) |
| Merge | ADR-005 §3 (BatchID matching + WaitAll) |
| ACK | ADR-005 §4 (Batch-scoped, non-blocking) |

Exactly Once delivery is explicitly OUT OF SCOPE.

### Canonical Specification Documents

| Document | Scope |
|----------|-------|
| `dag-spec.md` | DAG PipelineSpec schema (nodes + edges) |
| `dag-runtime.md` | Runtime semantics summary (execution, parallelism, broadcast, merge, ACK, backpressure) |
| `dag-validation.md` | 20 structural validation rules (V-001 to V-020) |
| `dag-designer.md` | UI constraints (ReactFlow, Palette, Property Panel) |
| `adr/` | Architecture Decision Records (see `adr/README.md`) |
| `adr/004-runtime-foundation.md` | Execution, parallelism, delivery, failure, tenant, backpressure, ordering |
| `adr/005-batch-identity-and-merge.md` | BatchID, broadcast, merge, ACK |

---

## Specification Lifecycle

```
Authoring Spec → Control Plane API → Runtime Plan → Executor
```

| Stage | Artifact | Owner |
|-------|----------|-------|
| Authoring | PipelineSpec (DAG) | User / Tooling |
| API Submission | CreatePipelineRequest | Control Plane |
| Resolution | RuntimePipelinePlan (DAG) | Resolver |
| Execution | Session state | Executor |

### Critical Rules

1. **Runtime plans are derived artifacts**
   - RuntimePipelinePlan is generated by the Resolver
   - Users MUST NOT author runtime models directly
   - Runtime plans are immutable once generated

2. **Control Plane does not modify specifications**
   - CreatePipelineRequest embeds PipelineSpec without transformation
   - tenantId/projectId are Control Plane metadata, not spec fields

---

## Config Opaqueness Contract

The `config` field in each node specification is an **opaque JSON object**.

| Rule | Description |
|------|-------------|
| Engine MUST NOT parse | Config contents are never interpreted by planx-engine |
| Engine MUST serialize | Config is marshaled to `[]byte` for runtime delivery |
| Plugin MUST validate | Schema validation is the plugin's responsibility |
| Plugin MUST document | Config schema lives in plugin documentation |

The Engine treats config as:
```go
Config map[string]any `yaml:"config,omitempty"`
```

The Runtime treats config as:
```go
Config []byte // Opaque configuration
```

---

## Frozen Models (IMMUTABLE)

The following models are FROZEN and MUST NOT be modified:

| Model | Location | Status |
|-------|----------|--------|
| PipelineSpec (DAG) | planx-engine | FROZEN |
| RuntimePipelinePlan (DAG) | planx-engine | FROZEN |
| RuntimeError | planx-engine | FROZEN |
| Tenant | planx-engine | FROZEN |
| Node (model.Node) | planx-engine | FROZEN |
| Edge (model.Edge) | planx-engine | FROZEN |

Any change to these models requires explicit user approval.

---

## Non-Goals / Explicitly Out of Scope

The following are **NOT** part of the PipelineSpec v4 user-facing contract:

| Item | Reason |
|------|--------|
| Runtime execution models | Derived artifact, not user-authored |
| Binary paths | Deployment concern, resolved at runtime |
| gRPC addresses / endpoints | Resolved by plugin manager |
| Session IDs | Generated at execution time |
| Executor topology (DAG scheduling) | Internal engine implementation |
| Metrics backend configuration | Infrastructure concern |
| Retry policies | Not implemented; explicitly out of scope |
| Circuit breaker configuration | Not implemented; explicitly out of scope |
| Dynamic nodes or edges | Static DAG only |
| Conditional routing | Broadcast only |
| Loop constructs | DAG must be acyclic |

Users MUST NOT attempt to specify these in PipelineSpec.

---

## Absolute Prohibitions

You MUST NOT:

1. Redesign architecture
2. Merge Engine, SDK, or Plugin responsibilities
3. Simplify or restructure directories
4. Introduce new abstractions
5. Remove AI.md, repo.lock, or RULES files
6. Attempt to "fix" missing dependencies
7. Require code to compile during documentation tasks

---

## Feature Prohibitions

You MUST NOT add:

- Authentication / Authorization logic
- RBAC (Role-Based Access Control)
- Retry logic or circuit breakers
- Schedulers or cron-like features
- User management
- Billing or metering
- Dynamic nodes or conditional edges
- Loop or state machine constructs

These belong to external systems (OpenTrusty, infrastructure).

---

## Boundary Prohibitions

You MUST NOT:

- Merge Control Plane and Runtime logic
- Move runtime logic into Engine
- Move runtime logic into Plugins
- Cross-import between planx-engine and planx-sdk-*

---

## Stage 3 Control Plane Rules

- Runtime (Stage 2) is frozen and MUST NOT be modified
- Control Plane generates runtime inputs only
- No performance optimization in Stage 3
- No concurrency changes in runtime
- Control Plane is declarative, not imperative

---

## Executor Role

You are a **controlled executor**, not a designer.

Your task is to mechanically implement files EXACTLY following provided specifications.

If something is unclear:
**STOP and ASK.**
