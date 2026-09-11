# ADR-015: Runtime Modes — gRPC Default, Not Universal Data-Plane

**Status:** SUPERSEDED by [ADR-017](017-builtin-typed-data-integration.md), 2026-09-08

The original decision below is retained as history. Builtin deferral and dual-mode official implementations are no longer the current direction; ADR-017 authorizes builtin-only official integration now.
**Date:** 2026-07-05
**Deciders:** Runtime Protocol Architect
**Touches frozen protocol:** YES — reserves RuntimeMode on ComponentDescriptor (future)

---

## Context

ADR-008 defined the Plugin Discovery Protocol as **transport-independent**: "The protocol is messages + RPC contracts. gRPC is the first mapping; future mappings (stdio / embedded / wasm) implement the identical lifecycle."

The current implementation is gRPC-only: every plugin is a separate OS process communicating via gRPC. This works for connectors (DB, file, API) but is overkill for lightweight processors (filter, map, JSON transform, regex, template, codec, compression). For those, an in-process runtime that operates directly on `RuntimeBatch` without protobuf serialization or process boundary would be far more efficient.

The question: should we define gRPC as the universal data-plane, or reserve the architecture for multiple runtime modes?

---

## Decision

**gRPC is the default External Plugin Runtime, not the universal Planx data-plane.**

The architecture supports multiple runtime modes. Only one is implemented today; the rest are protocol-level reservations.

### Runtime Modes

```proto
enum RuntimeMode {
  RUNTIME_MODE_UNSPECIFIED     = 0;  // defaults to EXTERNAL_GRPC
  RUNTIME_MODE_EXTERNAL_GRPC   = 1;  // current: process + gRPC (Alpha)
  RUNTIME_MODE_BUILTIN         = 2;  // future: in-process, RuntimeBatch direct
  RUNTIME_MODE_WASM            = 3;  // future: sandboxed wasm modules
  RUNTIME_MODE_STDIO           = 4;  // future: stdin/stdout JSON (simple plugins)
  RUNTIME_MODE_REMOTE_GRPC     = 5;  // future: remote service (cloud/MPC)
}
```

Each `ComponentDescriptor` will carry a `RuntimeMode` (future proto addition). The engine dispatches based on mode.

### Mode details

| Mode | Process | Transport | Serialization | Best for |
|------|---------|-----------|---------------|----------|
| **EXTERNAL_GRPC** | separate OS process | gRPC (TCP loopback) | protobuf + gob payload | Connectors, third-party, multi-language, Marketplace, isolation |
| **BUILTIN** | in-process (same binary) | direct Go function call | none (RuntimeBatch pointer) | Lightweight processors: filter, map, JSON transform, regex, template, codec, compression |
| **WASM** | sandboxed wasm runtime | wasm host calls | wasm memory ↔ RuntimeBatch | User-defined functions, untrusted code |
| **STDIO** | separate process | stdin/stdout (line-delimited JSON) | JSON | Simple plugins, scripting languages without gRPC |
| **REMOTE_GRPC** | remote host | gRPC (TCP, possibly TLS) | protobuf + gob payload | Cloud-hosted processors, MPC, shared services |

### Planx 4.0 (Alpha) scope

- **Only `EXTERNAL_GRPC` is implemented.** All plugins are separate processes communicating via gRPC.
- `BUILTIN`, `WASM`, `STDIO`, `REMOTE_GRPC` are **protocol-level reserved modes** — documented in this ADR, not implemented.
- The `RuntimeMode` enum is **not yet added to the proto** (deferred until the first non-EXTERNAL_GRPC mode is implemented). This ADR reserves the design space.
- Do NOT implement builtin runtime now.
- Do NOT optimize away gRPC now.
- Do NOT block Alpha on zero-copy runtime.

### When to add BUILTIN runtime (future, post-Alpha)

When lightweight processors (filter/map/transform/codec) are needed and gRPC per-batch overhead becomes measurable:
1. Add `RuntimeMode` to `ComponentDescriptor` proto.
2. Add `RUNTIME_MODE_BUILTIN` handling in the engine's executor: if a component's mode is BUILTIN, call its processing function directly (Go function call, no gRPC, no serialization). The function receives `*RuntimeBatch` and returns `*RuntimeBatch`.
3. Register builtin components at engine startup (no Discover/Health/CreateSession lifecycle — they're in-process).
4. The SDK gains a `BuiltinProcessor` registration path (separate from `sdk.Serve` which is for external gRPC plugins).

---

## Consequences

- **Engine:** stays gRPC-only for Alpha. The executor's bootstrap+dispatch logic is structured to accommodate a future mode switch (if `mode == BUILTIN` → direct call; else → gRPC). No refactor needed now — just an awareness that the dispatch point exists.
- **Protocol:** ADR-008's transport-independence principle is reaffirmed. gRPC is one mapping, not the contract. The proto messages (Discover/Health/ValidateConfig/CreateSession + kind-specific RPCs) define the lifecycle; transports implement it.
- **SDK:** `sdk.Serve` stays gRPC-only (for external plugins). A future `sdk.RegisterBuiltin` or engine-level registration handles BUILTIN mode.
- **Plugin authors:** today, all plugins are EXTERNAL_GRPC. In the future, lightweight processors can opt into BUILTIN mode (no gRPC overhead, no process management). The choice is per-component, declared in the descriptor.
- **Performance:** gRPC per-batch overhead (protobuf encode + TCP + protobuf decode) is acceptable for I/O-bound connectors (DB, file, API). For CPU-bound processors at high throughput, BUILTIN mode eliminates the serialization boundary. The architecture allows the optimization when needed, without forcing it now.

## Explicitly rejected

- **gRPC as the only data-plane** — would force every processor through serialization, even trivial ones (filter/map). Unacceptable for high-throughput pipelines.
- **Implementing BUILTIN now** — premature optimization. Alpha doesn't have enough lightweight processors to justify the engine complexity. Ship gRPC first; add BUILTIN when measured overhead warrants it.
- **Removing gRPC in favor of a "better" transport** — gRPC is mature, polyglot, observable (OTel), and the ecosystem is strong. It's the right default for external plugins.

---

## Relationship to other ADRs

- **ADR-008** (Plugin Discovery Protocol): this ADR reaffirms transport-independence. gRPC is the first mapping (as ADR-008 stated); BUILTIN/WASM/STDIO are future mappings.
- **ADR-014** (Rust as plugin language): Rust plugins communicate via gRPC (EXTERNAL_GRPC mode) today. In the future, Rust could also provide BUILTIN modules (compiled into the engine binary, called via FFI). This ADR's BUILTIN mode is the mechanism for that.
- **ADR-001** (Static DAG Pipeline): the DAG runtime drives all nodes via the executor. The executor's dispatch point (gRPC vs direct call) is where RuntimeMode would be checked in the future.
