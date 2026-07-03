# DiscoverSchema — Detailed Design Spec

**Status:** Draft for implementation
**Date:** 2026-07-03
**ADR:** [ADR-013](adr/013-discover-schema-rpc.md)
**Scope:** Full-stack feature: proto + SDK + engine + DB plugins + Designer

---

## 1. Overview

Replace the raw SQL `query` config field on DB Source components with **guided schema discovery**: the user fills connection info → discovers tables → picks a table → discovers columns → selects columns. The Source builds `SELECT {cols} FROM {table}` internally. No raw SQL exposed to the user.

**Affected repos:** planx-proto, planx-sdk-go, planx-engine, planx-plugin-postgres, planx-plugin-sqlserver, planx-designer.

---

## 2. Proto Changes (`planx-proto/v4/plugin.proto`)

Add to `PluginService`:
```proto
rpc DiscoverSchema(DiscoverSchemaRequest) returns (DiscoverSchemaResponse) {}
```

New messages (in plugin.proto or a new schema_discovery.proto):
```proto
message DiscoverSchemaRequest {
    string component_id = 1;
    bytes config = 2;
}

message DiscoverSchemaResponse {
    repeated TableInfo tables = 1;
    repeated ColumnInfo columns = 2;
}

message TableInfo {
    string schema = 1;
    string name = 2;
}

message ColumnInfo {
    string name = 1;
    string type = 2;
    bool nullable = 3;
}
```

Regenerate Go code via `buf generate`.

---

## 3. SDK Changes (`planx-sdk-go`)

### 3.1 Optional interface
```go
// sdk/schema_discoverer.go
package sdk

import "context"

// SchemaDiscoverer is an OPTIONAL interface for components that support
// schema discovery (DB sources). Non-DB sources do not implement it.
type SchemaDiscoverer interface {
    DiscoverSchema(ctx context.Context, config []byte) (*SchemaDiscovery, error)
}

type SchemaDiscovery struct {
    Tables  []TableInfo
    Columns []ColumnInfo
}

type TableInfo struct {
    Schema string
    Name   string
}

type ColumnInfo struct {
    Name     string
    Type     string
    Nullable bool
}
```

### 3.2 ComponentRegistration gains optional Discoverer
```go
// internal/runtime/plugin.go — ComponentRegistration adds:
Discover func(ctx context.Context, config []byte) (*SchemaDiscovery, error)
```

### 3.3 PluginServer DiscoverSchema handler
```go
// internal/runtime/plugin_service.go
func (s *PluginServer) DiscoverSchema(ctx context.Context, req *pb.DiscoverSchemaRequest) (*pb.DiscoverSchemaResponse, error) {
    comp, ok := s.components[req.GetComponentId()]
    if !ok {
        return nil, status.Errorf(codes.NotFound, "unknown component %q", req.GetComponentId())
    }
    if comp.Discover == nil {
        return &pb.DiscoverSchemaResponse{}, nil // optional — empty response
    }
    disc, err := comp.Discover(ctx, req.GetConfig())
    if err != nil {
        return nil, status.Errorf(codes.Internal, "discover: %v", err)
    }
    return toProtoResponse(disc), nil
}
```

### 3.4 Public API: `sdk.ComponentSpec` gains optional `DiscoverSchema`
```go
type ComponentSpec struct {
    // ... existing fields ...
    DiscoverSchema func(ctx context.Context, config []byte) (*SchemaDiscovery, error) // optional
}
```

### 3.5 `UnimplementedPluginServiceServer` default
The generated `UnimplementedPluginServiceServer.DiscoverSchema` returns `Unimplemented` by default. Override it on `PluginServer` (which embeds the unimplemented server but overrides all methods).

---

## 4. Engine Changes (`planx-engine`)

### 4.1 API endpoint
`POST /plugins/discover-schema`:
```json
{"pluginId": "postgres", "componentId": "source", "config": {"host":"...", "password":"...", "table":"public.users_src"}}
```

Response: `{"tables": [...], "columns": [...]}`

### 4.2 Handler (`internal/api/handler.go`)
```go
func (h *PipelineHandler) DiscoverPluginSchema(w http.ResponseWriter, r *http.Request) {
    var req struct {
        PluginID    string          `json:"pluginId"`
        ComponentID string          `json:"componentId"`
        Config      map[string]any  `json:"config"`
    }
    // decode...
    desc, ok := h.reg.Get(req.PluginID)
    // spawn plugin process via pool or Manager
    // dial → PluginServiceClient.DiscoverSchema(ctx, &pb.DiscoverSchemaRequest{
    //     ComponentId: req.ComponentID,
    //     Config:      configBytes,
    // })
    // kill process
    // return response JSON
}
```

Route: `mux.HandleFunc("/plugins/discover-schema", handler.DiscoverPluginSchema)` in server.go.

### 4.3 Spawn-kill pattern
Same as the existing `ValidatePluginConfig` handler (Plan 3 Task 7): `pool.Acquire` → `grpc.NewClient` → `PluginServiceClient.DiscoverSchema` → `pool.Release`. Reuse the pattern.

---

## 5. DB Plugin Changes (postgres + sqlserver)

### 5.1 Implement SchemaDiscoverer

Both connectors add a `DiscoverSchema` function on their Source (it reads from the DB):

```go
// internal/source/discover.go
func (s *Source) DiscoverSchema(ctx context.Context, config []byte) (*sdk.SchemaDiscovery, error) {
    var cfg Config
    json.Unmarshal(config, &cfg)
    // applyDefaults, buildDSN, connect (same as Init but temporary)
    db := connect(cfg)  // pgxpool / sql.Open
    defer db.Close()

    if cfg.Table == "" {
        // Phase 1: list tables
        return discoverTables(ctx, db)
    }
    // Phase 2: list columns of cfg.Table
    return discoverColumns(ctx, db, cfg.Table)
}
```

### 5.2 information_schema queries

**Tables (both PG + MSSQL):**
```sql
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_schema NOT IN ('pg_catalog', 'information_schema', 'sys', 'INFORMATION_SCHEMA')
  AND table_type = 'BASE TABLE'
ORDER BY table_schema, table_name
```

**Columns (both PG + MSSQL):**
```sql
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = $1 AND table_name = $2
ORDER BY ordinal_position
```

Parse `schema.name` from `cfg.Table` (e.g. `public.users_src` → schema=`public`, name=`users_src`).

### 5.3 ConfigSchema change

Replace in `cmd/plugin/main.go`:
```go
// REMOVE:
sdk.StringField("query", sdk.Required(), sdk.WithExample("SELECT * FROM users"), ...)

// ADD:
sdk.StringField("table", sdk.Required(), sdk.WithDescription("Source table (schema.table, e.g. public.users_src)")),
sdk.StringField("columns", sdk.WithDescription("Columns to read (comma-separated; empty = all)")),
```

### 5.4 Source Init change

```go
func (s *Source) Init(ctx context.Context, cfg []byte) error {
    // ... parse config ...
    cols := s.cfg.Columns
    if cols == "" { cols = "*" }
    query := fmt.Sprintf("SELECT %s FROM %s", cols, s.cfg.Table)
    // ... connect, execute query, cursor ...
}
```

### 5.5 ComponentSpec wiring (main.go)

```go
{
    ID: "source", Kind: sdk.KindSource, DisplayName: "PostgreSQL Source", Source: source.New,
    DiscoverSchema: source.New().DiscoverSchema,  // ← wire the discoverer
    ConfigSchema: sdk.Schema(
        sdk.StringField("host", sdk.Required(), ...),
        // ... connection fields ...
        sdk.StringField("table", sdk.Required(), ...),
        sdk.StringField("columns", sdk.WithDescription("...")),
    ),
}
```

---

## 6. Designer Changes (`planx-designer`)

### 6.1 API function (`src/api/controlPlane.ts`)
```typescript
export async function discoverSchema(
    pluginId: string, componentId: string, config: Record<string, unknown>
): Promise<{ tables: TableInfo[]; columns: ColumnInfo[] }> {
    return api.post('/plugins/discover-schema', { pluginId, componentId, config });
}
```

### 6.2 Types (`src/types/plugin.ts`)
```typescript
export interface TableInfo { schema: string; name: string; }
export interface ColumnInfo { name: string; type: string; nullable: boolean; }
```

### 6.3 SchemaForm convention: `table` → dropdown, `columns` → checkbox group

In `SchemaForm.tsx`, when `field.name === 'table'`:
- Render a dropdown populated from a `tables` prop (passed from ConfigPanel's discovery state)
- Include a "Discover Tables" button that triggers `discoverSchema(connectionConfig)`

When `field.name === 'columns'`:
- Render a checkbox group populated from a `columns` prop
- All checked by default
- Value = comma-separated checked column names

### 6.4 ConfigPanel enhancement
- Track discovery state: `{ tables: [], columns: [], loading: false }`
- When the user clicks "Discover Tables": call `discoverSchema(pluginId, componentId, currentConfig)` → populate tables dropdown
- When the user selects a table: auto-call `discoverSchema` with `{...config, table}` → populate column checkboxes

---

## 7. Testing Strategy

### Unit (no real DB)
- SDK: PluginServer DiscoverSchema dispatch — SchemaDiscoverer type-assert, empty response for non-implementer
- Plugin: `discoverTables` + `discoverColumns` via fake querier seam (same seam as Source ReadBatch tests)
- Engine: handler forwards correctly, spawn-kill pattern
- Designer: discoverSchema API mock, table dropdown renders, column checkbox toggles

### E2E (real DB)
- PG: discover tables (expect `users_src` etc.), discover columns (expect id/name/score/...), run pipeline with table+columns config
- MSSQL: same
- Verify: no raw SQL in config; Source builds correct SELECT; data flows end-to-end

---

## 8. Implementation Ordering

```
1. Proto: add DiscoverSchema RPC + messages → buf generate → push
2. SDK: SchemaDiscoverer interface + PluginServer dispatch + ComponentSpec.DiscoverSchema → push
3. Engine: POST /plugins/discover-schema endpoint + handler → push
4. PG plugin: implement DiscoverSchema + change config (query→table+columns) + Init → e2e
5. MSSQL plugin: same → e2e
6. Designer: discoverSchema API + table dropdown + column checkboxes → e2e
```

Each layer depends on the one below (proto→SDK→engine→plugin→designer). Each produces testable software independently.

---

## 9. Open Questions (resolved)

| Q | Decision |
|---|----------|
| Column selection | Checkbox group, all selected by default, user can toggle any subset (all/one/multiple) |
| Table qualification | `schema.table` format (e.g. `public.users_src`) — Source parses it for information_schema query |
| `columns` empty value | `""` → Source uses `SELECT *` |
| Views | Filter `table_type = 'BASE TABLE'` (no views in v1) |
| Non-DB sources | DiscoverSchema returns empty `{tables:[], columns:[]}` — Designer hides the dropdown |
