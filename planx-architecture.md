# Planx Architecture – v4.0

## 0. Purpose

Planx 4.0 is a **high-performance, multi-tenant data integration platform with builtin official components and external extensions**.

Its product purpose is continuous collection and transformation. A configured
Pipeline must support ongoing collection through its Source's declared protocol:
long-lived consumption or repeated bounded reads under the existing automatic
run intent. A successful one-shot adapter or execution does not complete that
product workflow. See the [source contracts](db-connectors-design.md).

The current approved direction is [ADR-017](adr/017-builtin-typed-data-integration.md). Historical process-only and opaque-only provisions are superseded explicitly by that decision.

This document defines the **non-negotiable architectural truths** of Planx.
Any implementation, human or AI-generated, MUST comply.

---

## 1. Core Architecture Principles

1. **Component-Based**
   - Official integrations and record processing live in trusted Engine builtin domains.
   - One Catalog, Resolver and DAG Runtime serve builtin and genuine external components.
   - The generic Executor is domain-agnostic.

2. **Explicit Execution Boundary**
   - External plugins use independent OS processes and the SDK protocol.
   - Builtin components are statically registered and directly called, without processes or loopback RPC.
   - Official builtin capabilities have no duplicate external implementation.

3. **SDK-Managed Runtime**
   - Plugins do NOT implement gRPC, sessions, concurrency, or flow control.
   - External sessions and protocol flow control live in SDKs; Engine owns its DAG and builtin lifecycle.

4. **Batch-Only Transport**
   - All data moves as `Batch`.
   - No single-record APIs.

5. **Typed Business Data**
   - Schema, Typed Records and Batch preserve exact numeric, time and presence semantics.
   - Encoding occurs at external boundaries; scheduling does not interpret fields.
   - Execution identity, source confirmation and memory ownership are separate contracts.

6. **Multi-Tenant by Default**
   - A single plugin process may serve multiple tenants concurrently.
   - Tenant isolation is enforced via sessions.

---

## 2. System Components

### 2.1 planx-engine
Responsibilities:
- Pipeline orchestration (DAG)
- Plugin process lifecycle
- Session orchestration
- Flow-control decisions
- YAML / TOML pipeline parsing

MUST NOT:
- Import external plugin implementations or SDK internal packages
- Hardcode component algorithms in the generic Executor
- Mix source acknowledgment, target commit and local resource release

Trusted builtin business logic resides in Engine domain packages. The public SDK data contract may be imported. CEL and Lookup follow ADR-017 and the approved brief.

Designer source lives in `planx-engine/web/` under [ADR-020](adr/020-designer-source-in-engine.md).
Its independent frontend build consumes the HTTP control plane; Engine embeds
its static assets. Source consolidation does not move frontend logic into Go.

---

### 2.2 planx-sdk-*

Responsibilities:
- gRPC server implementation
- Session registry
- Flow control enforcement (window blocking)
- Batch packing / unpacking
- Observability (metrics, logs, tracing)

SDK is the **external plugin runtime authority**. It also owns the public transport-independent typed-data contract, without database drivers or Engine component algorithms.

---

### 2.3 Plugins (Source / Processor / Sink)

Characteristics:
- Standalone executable artifacts
- Use SDK only
- Implement minimal SPI interfaces
- Contain business logic only

Plugins MUST NOT:
- Implement gRPC services
- Manage sessions
- Control concurrency
- Access engine internals

---

## 3. Connector Model

A connector is a logical Catalog grouping, not a requirement for a repository
or an OS process. A pipeline selects a component using the existing pair
`plugin_id` and `component_id`, for example `postgres` and `source`.

A Pipeline is the single authored static DAG. A node is a component configuration;
a runtime instance belongs to an Execution. Broadcast sends records to every
successor. Explicit Append combines record collections and retains duplicates;
Enrichment explicitly maps lookup results back to original records. Concurrency
settings name their work unit. The owner-approved
input/enrichment plan adds bounded
Lookup composition within one ordinary Processor, without nested graphs or a
second workflow model.

### 3.1 Official builtin connectors

Official implementations live in Engine domain packages. Their descriptors
and factories register in the single Catalog and execute through direct calls.
Source and Sink components for the same database share the SQL domain where
appropriate. Drivers, SQL dialects and type conversion do not enter the generic
Executor. [ADR-021](adr/021-complete-read-delivery.md) adds an optional,
explicitly accounted end-of-run write for an eligible complete read. Only the
owner interprets its configuration. Cleanup never publishes a receipt.
[ADR-022](adr/022-window-publication.md) defers only the terminal window ACK
until after the receipt. The resource lease binds a pending publication to the
original batch and both positions. A separate recovery execution may verify
that batch through its Sink and resume only its Source confirmation. Unresolved
publication cannot authorize another write.

There is no separate official external implementation, per-database runtime,
loopback RPC or required `planx-plugin-{database}` repository.

### 3.2 Genuine external connectors

An external connector uses the existing SDK, template and protocol. Its
`planx-plugin-{connector}` repository ships one self-describing binary containing
one or more Source, Processor or Sink components. The binary exposes
PluginDescriptor and ComponentDescriptor through Discover (ADR-008/009).
Do not split it into one process artifact per component or add YAML manifests.
SDK retains external session and protocol runtime ownership.

### 3.3 Capabilities and connection resources

The UI consumes the same Catalog for builtin and external work. A connector
need not implement every role or optional operation. Configuration validity,
connection health, metadata discovery, target compatibility and verified
delivery are distinct; names or badges do not prove support.

Connection resources are tenant-scoped references reused by supported Source,
Sink and Lookup roles. Lookup is auxiliary, not a second main Source.

Current SQL scope is in [db-connectors-design.md](db-connectors-design.md);
verification is in the [acceptance matrix](plans/2026-09-08-builtin-acceptance-matrix.md).
The [repository layout](planx-repo-layout.lock) records retained repositories and
completed local retirement. A marketplace is not part of this scope.

---

## 4. Component Catalog and External Discovery

Builtin descriptions and factories are registered locally without opening resources. External Discovery adds descriptors to the same Catalog. Duplicate identities are rejected; availability, configuration validity, connection health and execution status are distinct.

Planx 4.0 uses a **Self-Describing Plugin Model** (ADR-008).

- The engine discovers plugins via filesystem directories; each plugin
  subdirectory contains one executable artifact (`<root>/<id>/plugin`).
- At startup the engine spawns each plugin briefly, calls the `Discover` RPC,
  and caches the returned `PluginDescriptor` (identity, components,
  ConfigSchema, capabilities). The probe process is then killed; runtime
  processes are managed separately by the pool.
- There are **no `manifest.yaml` files** — the binary is the single source of
  truth. (Supersedes the earlier manifest-first loader; see ADR-008.)

---

## 5. Polyglot Strategy

- Plugins MAY be written in Go, Rust, or Python.
- SDKs provide identical semantics across languages.
- gRPC is the external extension boundary; builtin uses the public typed contract directly.

---

## 6. Architectural Non-Goals

- No dynamic linking (`.so`, `dlopen`)
- No dynamically loaded or unreviewed third-party in-process code
- No implicit discovery
- No engine-specific plugin assumptions

---

## 7. Authority

If any document, code, or AI output conflicts with this file,
**this file takes precedence**.
