# PLANX 4.0 AI CONTROL RULES (MANDATORY)

Current integration scope is [ADR-017](adr/017-builtin-typed-data-integration.md) and its approved brief. This explicitly revises process-only/opaque-only execution, unconditional delivery guarantees and necessary frozen model/layout restrictions. Historical stage names do not establish implementation status.

## Authority Documents

Read the applicable clauses of these authorities for the affected subject.
Use the owning repository rules and source as the task entry; reread an authority
when it changes or a concrete conflict makes it relevant. An unrelated scoped
edit does not require a full reread of every document:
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
| `plugin_id` | string | YES | Connector/catalog identifier (builtin or external, must exist in registry) |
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
| Execution Model | ADR-017 approved brief (static DAG, one loop per node) |
| Parallelism | ADR-017 approved brief (independent nodes concurrent) |
| Delivery Guarantee | ADR-017 (verified Source/Sink capability-dependent) |
| Failure Policy | ADR-004 §4 (Fail Fast) |
| Tenant Isolation | ADR-004 §5 (Strict) |
| Backpressure | ADR-017 (bounded builtin operations and external SDK flow control) |
| Ordering | ADR-004 §7 (Per-path FIFO) |
| Batch Identity | ADR-005 §1 (Lineage ID, immutable) |
| Broadcast | ADR-005 §2 (Immutable Shared + gRPC copy) |
| Merge | ADR-005 and ADR-017 (WaitAll, compatible schemas and declared edge order) |
| ACK | ADR-017 (source-owned confirmation after required commits; unknown stays unknown) |

Exactly Once delivery is explicitly OUT OF SCOPE.

### Builtin RabbitMQ consumption

`stream` keeps the existing consumer alive while no messages are available and
waits on the execution context. Idle waiting emits no delivery or ACK.
`read_timeout_ms` applies only to `bounded` consumption and is rejected when
explicitly supplied for `stream`. Empty queues are never EOF. Connection,
protocol, ACK and cleanup deadlines remain independent; cancellation and actual
connection/channel failure retain the existing failure and unsafe rules.
This adds no automatic reconnection or replay recovery capability.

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
| Generic execution MUST NOT parse | API/Resolver/Executor do not interpret component business configuration |
| Engine MUST serialize | Config is marshaled to `[]byte` for runtime delivery |
| Component MUST validate | Builtin domain or external plugin validates and normalizes configuration |
| Component MUST describe | Builtin factory or external Discovery supplies ConfigSchema; docs explain its contract |

The generic Engine pipeline model carries config as:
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
| Tenant (isolation) | TenantID string — metadata/stores/sessions | FROZEN |
| Node (model.Node) | planx-engine | FROZEN |
| Edge (model.Edge) | planx-engine | FROZEN |

Any change to these models requires explicit user approval.

The approved ADR-017 implementation brief supplies that approval for necessary integration changes, with synchronized consumers and tests. It does not authorize unrelated model changes.

**Note:** In Planx 4.0 the tenant identity is the `TenantID string` propagated through metadata, stores, and sessions; there is no separate `Tenant` aggregate struct by design (YAGNI). The FROZEN status above refers to the tenant-isolation contract — all storage and execution paths are tenant-scoped — not to a struct.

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
3. Restructure directories outside the owner-approved scope and current repository layout
4. Introduce unapproved abstractions or a second Catalog, Resolver or Runtime
5. Remove active governance files or useful evidence as a shortcut; reviewed obsolete-document/repository cleanup is authorized
6. Repair unrelated environments or dependencies during a documentation task;
   necessary build/dependency fixes within approved implementation scope are allowed
7. Require code to compile during documentation tasks

---

## Feature Prohibitions

You MUST NOT add:

- A Planx login/IdP, user-management or RBAC system
- A general retry/circuit-breaker framework or blind retry of uncertain writes
- Schedulers or cron-like features
- User management
- Billing or metering
- Dynamic nodes or conditional edges
- Loop or state machine constructs

The existing integration scope still requires user-configured connection
credentials, secure local persistence and a trusted management/access entry.
Keep approved cancellation, finite reconnect and safe recovery behavior, with
uncertain writes left visible; these do not authorize a new login/RBAC system,
generic retry framework or whole-DAG replay policy. Follow ADR-017 and the
approved brief for their exact boundaries.

---

## Boundary Prohibitions

You MUST NOT:

- Merge Control Plane and Runtime logic
- Move external SDK session/protocol ownership into Engine
- Move runtime logic into Plugins
- Import SDK internal packages into Engine (the public typed-data/SPI contract is shared under ADR-017)

---

## Implementation Discipline

Implement the accepted ADR-017 scope using the owning canonical designs.
Preserve generic scheduling and external SDK responsibilities; do not use
historical stage freezes to block already-approved builtin changes.

Keep current source, approved decisions and actual verification evidence
separate. Resolve routine details within the approved principles. Escalate
substantive type/delivery conflicts, unsupported environments, destructive
operations and unapproved remote or infrastructure changes.

Correct obsolete active instructions and delete reviewed redundant recipes.
Retain the original brief, necessary decision history and useful regression
evidence. Synchronize affected consumers for approved contract changes.
