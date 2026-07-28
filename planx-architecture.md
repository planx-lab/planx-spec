# Planx Architecture – v4.0

## 0. Purpose

Planx 4.0 is a **high-performance, multi-tenant, plugin-first iPaaS**.

This document defines the **non-negotiable architectural truths** of Planx.
Any implementation, human or AI-generated, MUST comply.

---

## 1. Core Architecture Principles

1. **Plugin-First**
   - All data ingress, egress, and transformation logic lives in plugins.
   - The engine is generic and domain-agnostic.

2. **Process Isolation**
   - Every plugin runs as an independent OS process.
   - No in-process plugins. No shared memory.

3. **SDK-Managed Runtime**
   - Plugins do NOT implement gRPC, sessions, concurrency, or flow control.
   - All runtime complexity lives in SDKs.

4. **Batch-Only Transport**
   - All data moves as `Batch`.
   - No single-record APIs.

5. **Zero-Copy Payload**
   - Payload is opaque `[]byte`.
   - Engine never parses payloads.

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
- Import plugin code
- Parse payloads
- Contain business logic

---

### 2.2 planx-sdk-*

Responsibilities:
- gRPC server implementation
- Session registry
- Flow control enforcement (window blocking)
- Batch packing / unpacking
- Observability (metrics, logs, tracing)

SDK is the **only runtime authority**.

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

## 3. Connector Model (FROZEN)

Planx 4.0 introduces a **three-layer Connector model**:

### Layer 1 — Connector (Repo)

A **Connector** is a logical grouping named after the external system it integrates with:

```
mysql, postgres, kafka, http, file, redis, s3, opensearch, ...
```

Repository naming: `planx-plugin-{connector}`

A connector repo ships **one self-describing binary** that may contain multiple
components (source/sink/processor). There are no YAML manifests — the binary
describes itself via the `Discover` RPC (ADR-008); `manifests/` is on every
`repo.lock` FORBIDDEN list.

```
planx-plugin-mysql/
├── cmd/plugin/main.go          # single entry point; declares all components via sdk.Serve
├── internal/{source,sink}/     # one package per component; SPI implementations
├── go.mod / repo.lock / AGENTS.md / README.md
```

A connector does NOT have to implement all capabilities. Example:

| Connector | Source | Sink | Processor |
|-----------|--------|------|-----------|
| mysql | ✅ | ✅ | ✗ |
| http | ✗ | ✅ | ✗ |
| transform | ✗ | ✗ | ✅ |
| postgres | ✅ (Alpha) | ✗ (future) | ✗ |

### Layer 2 — Plugin (Runtime)

A **Plugin** is a single executable registry entry. Named `{connector}-{kind}`:

```
mysql-source
mysql-sink
http-sink
transform
```

Each plugin binary is spawned, called via `Discover`, and its self-description
(`PluginDescriptor` + `ComponentDescriptor`s) is cached by the Registry
(ADR-008). The Registry stores plugins individually.

### Layer 3 — Connector Capability (UI)

```
connector: mysql
capabilities: [source, sink]
```

**Designer** and **Marketplace** display Connectors with capability badges.
**Runtime** executes Plugins.

---

## 4. Plugin Discovery Model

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
- gRPC protocol is the only contract.

---

## 6. Architectural Non-Goals

- No dynamic linking (`.so`, `dlopen`)
- No in-process plugins
- No implicit discovery
- No engine-specific plugin assumptions

---

## 7. Authority

If any document, code, or AI output conflicts with this file,
**this file takes precedence**.
