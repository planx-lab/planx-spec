# ADR-013: DiscoverSchema RPC — Guided Source Schema Discovery

**Status:** ACCEPTED; selected clauses clarified/amended by ADR-017 (2026-09-09)
**Date:** 2026-07-03
**Deciders:** Runtime Protocol Architect
**Touches frozen protocol:** YES — extends ADR-008 PluginService lifecycle
**Supersedes:** None (extends ADR-008)

---

## Current scope under ADR-017

Keep the optional external DiscoverSchema protocol and its existing route. For
builtin, direct domain hooks replace per-call official plugin processes. Keep
both guided table/view projection and advanced parameterized query mode. Domain
quoting/binding replaces the historical SELECT string recipe; declared operation
support replaces table/columns field-name magic. Views are standard SQL Source
objects. Missing/unknown optional support is not successful empty metadata. An
older external empty response remains wire-compatible but does not establish
support; preserve external regressions when adding explicit capability evidence.

See [ADR-017](017-builtin-typed-data-integration.md) and the current
[database integration design](../db-connectors-design.md). The original decision
below is retained as historical context, not a conflicting implementation recipe.

## Context

ADR-008 defined the plugin lifecycle RPCs: `Discover`, `Health`, `ValidateConfig`, `CreateSession`, `CloseSession`, plus kind-specific data-plane RPCs (`OpenStream`, `Process`, `WriteBatch`). `ValidateConfig` performs a live connectivity check and returns `{ok, message}` — it cannot return structured schema data (table lists, column lists) needed for a guided Source configuration UX.

DB Source connectors currently use a raw SQL `query` string in their config. This requires users to know SQL, table names, and column names upfront — no discovery, no validation, no guided selection. The Designer renders a plain text input with no hints.

For a production iPaaS, Source configuration should be **guided**: the user fills connection info → the system discovers available tables → the user picks a table → the system discovers columns → the user selects which columns to read. No raw SQL.

---

## Decision

### 1. Add `DiscoverSchema` RPC to `PluginService`

A new **optional** lifecycle RPC on `PluginService`:

```
DiscoverSchema(component_id, partial_config) → DiscoverSchemaResponse
```

**Two-phase progressive discovery:**
- Phase 1: config has connection info (no table) → returns table list
- Phase 2: config has connection info + table → returns column list

### 2. Protocol messages

```proto
// In plugin.proto, PluginService gains:
rpc DiscoverSchema(DiscoverSchemaRequest) returns (DiscoverSchemaResponse);

message DiscoverSchemaRequest {
    string component_id = 1;
    bytes config = 2;           // partial config (connection info, optional table)
}

message DiscoverSchemaResponse {
    repeated TableInfo tables = 1;   // populated when config has no table
    repeated ColumnInfo columns = 2; // populated when config has a table
}

message TableInfo {
    string schema = 1;   // e.g. "public" (PG) / "dbo" (MSSQL)
    string name = 2;     // e.g. "users_src"
}

message ColumnInfo {
    string name = 1;      // e.g. "id"
    string type = 2;      // DB type name (e.g. "integer", "varchar", "timestamp")
    bool nullable = 3;
}
```

### 3. Optional SDK interface `SchemaDiscoverer`

```go
// Components that support schema discovery implement this OPTIONAL interface.
// Non-DB sources (csv, source-hello) do NOT implement it.
type SchemaDiscoverer interface {
    DiscoverSchema(ctx context.Context, config []byte) (*SchemaDiscovery, error)
}
```

The `PluginServer`'s DiscoverSchema handler:
1. Look up component by `component_id`
2. Type-assert component's SPI to `SchemaDiscoverer`
3. If implemented → call `DiscoverSchema(ctx, config)`
4. If NOT implemented → return empty `DiscoverSchemaResponse{}` (no error — the RPC is optional)

### 4. Engine endpoint

`POST /plugins/discover-schema`:
```json
{
  "pluginId": "postgres",
  "componentId": "source",
  "config": {"host": "...", "password": "...", "table": "users_src"}
}
```

The engine spawns a temporary plugin process (same pattern as eager `Discover` at startup: `Manager.Start` → dial → `PluginService.DiscoverSchema` → kill), forwards the request, and returns the response.

### 5. Source config: `query` → `table` + `columns`

DB Source ConfigSchema replaces:
- ~~`query` (STRING, required)~~

With:
- `table` (STRING, required) — qualified table name (e.g. `public.users_src`)
- `columns` (STRING, optional) — comma-separated column list; empty = all columns (`*`)
- `schema` removed (folded into `table` as `schema.name`)

Source `Init` builds the SELECT:
```go
cols := cfg.Columns
if cols == "" { cols = "*" }
query := fmt.Sprintf("SELECT %s FROM %s", cols, cfg.Table)
```

### 6. Designer UX

- ConfigPanel detects `table` field name → renders dropdown (populated from DiscoverSchema phase 1)
- ConfigPanel detects `columns` field name → renders checkbox group (populated from phase 2, all checked by default)
- "Discover Tables" button triggers phase 1 (after connection fields are filled)
- Table selection auto-triggers phase 2

### 7. DB introspection via `information_schema`

Both PostgreSQL and SQL Server support ANSI `information_schema`:
- Tables: `SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema','sys','INFORMATION_SCHEMA') AND table_type = 'BASE TABLE'`
- Columns: `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = ? AND table_name = ? ORDER BY ordinal_position`

---

## Consequences

- **Protocol:** PluginService gains a 4th RPC (`Discover`/`Health`/`ValidateConfig`/`DiscoverSchema`). It is OPTIONAL — plugins that don't implement `SchemaDiscoverer` return an empty response. No backward-compatibility break.
- **SDK:** New `SchemaDiscoverer` optional interface. The `PluginServer` type-asserts and dispatches. `UnimplementedPluginServiceServer` returns empty response by default.
- **Engine:** New `POST /plugins/discover-schema` endpoint. Spawn-kill pattern per call (same as eager Discover).
- **DB plugins:** Implement `SchemaDiscoverer` via `information_schema` introspection. Change config from `query` to `table`+`columns`. Change Init to build SELECT from config.
- **Non-DB plugins:** Unaffected (DiscoverSchema returns empty).
- **Designer:** New API call (`POST /api/plugins/discover-schema`), Discover button, table dropdown, column checkboxes. SchemaForm convention: `table` field → dropdown, `columns` field → checkbox group.
- **ADR-008:** Extended, not superseded. DiscoverSchema is an additional optional lifecycle RPC alongside the mandatory Discover/Health/ValidateConfig.

## Explicitly rejected

- **Overloading ValidateConfig's response with schema data** — ValidateConfig's purpose is a boolean connectivity check; adding structured schema muddies its contract.
- **Schema discovery at Discover() time** — Discover is called at engine startup before any user config; it can't connect to a user-specified DB.
- **Raw SQL only (status quo)** — rejected per user decision: guided table+column selection is the target UX.
