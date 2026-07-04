# ADR-014: Rust as First-Class Plugin Language, Not Engine Rewrite

**Status:** ACCEPTED
**Date:** 2026-07-05
**Deciders:** Runtime Protocol Architect

---

## Context

A question arose: should Planx Engine be rewritten in Rust for performance?

The current Planx 4.0 stack is Go across the board: engine (orchestration, DAG runtime, API), SDK (gRPC server, sessions, flow control), and all plugins. The Plugin Discovery Protocol (ADR-008–013) is designed to be **transport-independent and language-agnostic** — the proto contract allows plugins in any language.

The real bottlenecks for Alpha are NOT Go performance. They are:
- Plugin protocol completeness (DiscoverSchema just landed, ADR-013)
- DAG runtime integration
- Designer UX (guided schema discovery)
- Real connector coverage (csv ✅, postgres ✅, sqlserver ✅; more needed)

Rewriting the engine in Rust would delay Alpha by months and introduce unnecessary risk for zero performance gain at current scale.

---

## Decision

**Keep Planx Engine in Go. Rust is a first-class plugin/runtime language, not the primary engine.**

### Architecture direction

1. **planx-engine stays Go** — orchestration, DAG runtime, API, process management.
2. **planx-sdk-go stays as the reference SDK** — the canonical implementation others mirror.
3. **planx-sdk-rs** added LATER — after the Plugin Discovery Protocol is fully frozen and battle-tested. It will implement the same proto lifecycle (Discover/Health/ValidateConfig/DiscoverSchema/CreateSession + kind-specific RPCs).
4. **Plugins in any language** — Go, Rust, or Python via the same proto lifecycle. The binary describes itself via `Discover`; the engine doesn't know or care what language it's written in.
5. **Rust used selectively** for performance-sensitive components:
   - High-performance processors (streaming transforms, data wrangling)
   - Parsers / codecs (JSON, Parquet, Protobuf, Avro)
   - Compression (zstd, lz4, snappy)
   - Crypto / hash (SHA, HMAC, AES)
   - Wasm host (future: sandboxed user-defined functions)
   - Future builtin runtime modules (if the engine gains builtin processing)

### Explicitly rejected

- **Rewrite planx-engine in Rust** — no performance bottleneck justifies it at Alpha/early-Beta scale. Go's GC, goroutine model, and ecosystem (gRPC, OTel, database/sql) are ideal for orchestration-heavy work.
- **Rewrite existing Go SDK now** — planx-sdk-go is the reference; rewriting it in Rust adds risk without value until the protocol is frozen.
- **Split runtime implementation by language** — one engine, one runtime, one DAG executor. Language heterogeneity is at the PLUGIN boundary (via proto), not inside the engine.
- **Block Alpha on Rust migration** — Alpha ships in Go. Period.

---

## Consequences

- **Engine:** stays Go. No rewrite. No Rust migration. The current architecture (ADR-001 through ADR-013) is the Alpha foundation.
- **SDK:** planx-sdk-go is canonical. planx-sdk-rs is a future addition (post-protocol-freeze). planx-sdk-py possible even later.
- **Plugin authors:** choose Go (easiest, reference SDK), Rust (performance), or Python (ML/data science). All implement the same proto lifecycle. The engine treats all binaries identically.
- **Performance-critical path:** when a Go plugin is too slow (e.g., a complex codec or a high-throughput transform), rewrite THAT PLUGIN in Rust. The engine itself is not the bottleneck.
- **Future ADR:** when planx-sdk-rs lands, a new ADR will document its scope and the Rust plugin development pattern.

---

## Timeline

| Phase | Engine | SDK | Plugins |
|-------|--------|-----|---------|
| **Alpha (now)** | Go | Go (reference) | Go (csv, postgres, sqlserver) |
| **Beta** | Go | Go + Rust (parallel) | Go + Rust (performance-critical) |
| **GA** | Go | Go + Rust + Python | Any language (proto is the contract) |
