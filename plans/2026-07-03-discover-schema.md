# DiscoverSchema Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Each task: strict TDD + two-stage review (spec then code quality) looped to zero.

**Goal:** Implement guided Source schema discovery — replace raw SQL `query` with `table`+`columns` config, add `DiscoverSchema` RPC for table/column introspection, and render table dropdown + column checkboxes in the Designer.

**Architecture:** New optional `DiscoverSchema` RPC on `PluginService` (ADR-013). Two-phase discovery: connection→tables, connection+table→columns. DB plugins introspect via `information_schema` (ANSI SQL). Source config: `query`→`table`+`columns`; Init builds `SELECT {cols} FROM {table}`. Designer: Discover button + table dropdown + column checkbox group.

**Tech Stack:** protobuf/buf, Go 1.25, pgx/v5, go-mssqldb, React 19 + TypeScript.

**Spec:** `planx-spec/discover-schema-design.md` (authoritative code snippets).
**ADR:** `planx-spec/adr/013-discover-schema-rpc.md`.

**Implementation order:** proto → SDK → engine → PG plugin → MSSQL plugin → Designer. Each layer depends on the one below.

---

## Task 1: Proto — DiscoverSchema RPC + messages

**Repo:** `planx-proto/` (local, has .git since Plan 3 securing).
**Files:** `v4/plugin.proto` (modify), regenerated `gen/go/planx/plugin/v4/*.pb.go`.

- [ ] **1.1** Read `v4/plugin.proto`. Add to `PluginService`:
```proto
  rpc DiscoverSchema(DiscoverSchemaRequest) returns (DiscoverSchemaResponse) {}
```
Add new messages (after `ConfigValidationResult`):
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

- [ ] **1.2** `buf generate` → regenerate Go code. Verify: `go build ./...` in planx-proto.
- [ ] **1.3** Verify new symbols: `grep -rn "DiscoverSchema\|TableInfo\|ColumnInfo" gen/go/planx/plugin/v4/*.go`.
- [ ] **1.4** Commit + push: `git add -A && git commit -m "feat(proto): DiscoverSchema RPC + TableInfo/ColumnInfo (ADR-013)" && git push origin main`.

**Verify:** `go build ./...` clean; new RPC + 4 messages in generated code.

---

## Task 2: SDK — SchemaDiscoverer interface + PluginServer handler

**Repo:** `planx-sdk-go/`.
**Files:** `sdk/schema_discoverer.go` (create), `internal/runtime/plugin.go` (modify ComponentRegistration), `internal/runtime/plugin_service.go` (modify — add DiscoverSchema handler), `internal/runtime/plugin_server_test.go` (modify — add tests), `sdk/plugin.go` (modify ComponentSpec + buildRegistration).

### TDD Phase 1 (RED): write failing tests in `plugin_server_test.go`
Add tests:
1. `TestDiscoverSchema_Implemented` — component with a Discover func → returns tables/columns.
2. `TestDiscoverSchema_NotImplemented` — component without Discover → returns empty response (no error).
3. `TestDiscoverSchema_UnknownComponent` → NotFound error.
4. `TestDiscoverSchema_DiscoverError` → Internal error wrapping.

Run `go test ./internal/runtime/ -run TestDiscoverSchema` → FAIL (handler doesn't exist).

### TDD Phase 2 (GREEN):
- **`sdk/schema_discoverer.go`**: types from spec §3.1 (`SchemaDiscoverer` interface, `SchemaDiscovery`, `TableInfo`, `ColumnInfo`).
- **`internal/runtime/plugin.go`**: `ComponentRegistration` gains `Discover func(ctx context.Context, config []byte) (*sdk.SchemaDiscovery, error)`.
- **`internal/runtime/plugin_service.go`**: add `DiscoverSchema` method (spec §3.3 code). Type-assert `comp.Discover != nil`. Convert `*sdk.SchemaDiscovery` → `*pb.DiscoverSchemaResponse`.
- **`sdk/plugin.go`**: `ComponentSpec` gains `DiscoverSchema func(...)`. `buildRegistration` wires it to `ComponentRegistration.Discover`.

- [ ] **2.1** Verify: `go test ./internal/runtime/ -v` all pass; `go test ./...` green; `go vet ./...` clean.
- [ ] **2.2** Commit + push.

---

## Task 3: Engine — POST /plugins/discover-schema endpoint

**Repo:** `planx-engine/`.
**Files:** `internal/api/handler.go` (add handler), `internal/api/server.go` (add route), `internal/api/handler_test.go` (add test).

### TDD Phase 1 (RED): handler test
Test: `POST /plugins/discover-schema` with a mock/stub plugin that has DiscoverSchema → returns tables. Since the engine spawns a real plugin process, this test uses the existing pool/ValidateConfig test pattern (or unit-test the request parsing + response projection, mocking the pool).

### TDD Phase 2 (GREEN):
Add `DiscoverPluginSchema` handler (spec §4.2): parse `{pluginId, componentId, config}` → `reg.Get(pluginId)` → `pool.Acquire` → dial → `PluginServiceClient.DiscoverSchema` → `pool.Release` → JSON response. Route: `mux.HandleFunc("/plugins/discover-schema", handler.DiscoverPluginSchema)`.

- [ ] **3.1** Verify: `go build ./... && go test ./... && go vet ./...`.
- [ ] **3.2** Commit + push.

---

## Task 4: PG plugin — DiscoverSchema + config change (query→table+columns)

**Repo:** `planx-plugin-postgres/`.
**Files:** `internal/source/discover.go` (create), `internal/source/discover_test.go` (create), `internal/source/source.go` (modify Config + Init), `cmd/plugin/main.go` (modify ConfigSchema + wire DiscoverSchema).

### TDD Phase 1 (RED): discover_test.go
Tests using fake querier seam (same seam as source ReadBatch tests):
1. `discoverTables` — fake querier returns `information_schema.tables` rows → asserts `[]TableInfo`.
2. `discoverColumns` — fake querier returns `information_schema.columns` rows → asserts `[]ColumnInfo`.
3. `DiscoverSchema` dispatch: config without table → calls discoverTables; config with table → calls discoverColumns.
4. Config parse: `table` required; `columns` optional.

### TDD Phase 2 (GREEN):
- **`internal/source/discover.go`**: `DiscoverSchema(ctx, config)` (spec §5.1). `discoverTables` (spec §5.2 tables SQL). `discoverColumns` (spec §5.2 columns SQL). Parse `schema.name` from `cfg.Table`.
- **`internal/source/source.go`**: Config struct: `Query` → `Table string + Columns string`. Init: build `SELECT {cols} FROM {table}` (spec §5.4). Remove old query field. Keep querier seam (discover uses same seam).
- **`cmd/plugin/main.go`**: ConfigSchema: replace `query` StringField with `table` (Required) + `columns` (optional). Wire `DiscoverSchema: source.New().DiscoverSchema` (spec §5.5 — but note: `source.New()` returns `sdk.SourceSPI`; need to type-assert to `*Source` for DiscoverSchema, OR make DiscoverSchema a standalone func). Fix the wiring appropriately.

- [ ] **4.1** Verify: `go test ./... && go vet ./...`. Rebuild binary.
- [ ] **4.2** E2e: restart engine with rebuilt PG plugin → `POST /plugins/discover-schema {pluginId:"postgres", componentId:"source", config:{host,port,database,user,password}}` → verify table list includes `users_src`. Then with `table:"public.users_src"` → verify column list includes id/name/score/etc.
- [ ] **4.3** Commit + push.

---

## Task 5: MSSQL plugin — mirror PG (same pattern)

**Repo:** `planx-plugin-sqlserver/`.
**Files:** same structure as PG (discover.go, discover_test.go, source.go, main.go).

- [ ] **5.1** Copy PG's discover.go + adapt SQL for MSSQL if needed (information_schema is ANSI — queries should be identical; verify `TABLE_TYPE = 'BASE TABLE'` works on MSSQL).
- [ ] **5.2** TDD: same tests as PG (fake querier seam).
- [ ] **5.3** Config change: query→table+columns. Init builds SELECT. Wire DiscoverSchema.
- [ ] **5.4** Verify + e2e (MSSQL container). Commit + push.

---

## Task 6: Designer — discoverSchema API + types

**Repo:** `planx-designer/`.
**Files:** `src/api/controlPlane.ts` (add discoverSchema), `src/types/plugin.ts` (add TableInfo + ColumnInfo).

### TDD Phase 1 (RED): controlPlane test for discoverSchema
```typescript
// Test: mock POST /plugins/discover-schema → returns {tables: [...]}; 
// Test: with table in config → returns {columns: [...]}
```

### TDD Phase 2 (GREEN):
```typescript
// src/api/controlPlane.ts
export async function discoverSchema(
  pluginId: string, componentId: string, config: Record<string, unknown>
): Promise<{ tables: TableInfo[]; columns: ColumnInfo[] }> {
  return api.post('/plugins/discover-schema', { pluginId, componentId, config });
}

// src/types/plugin.ts
export interface TableInfo { schema: string; name: string; }
export interface ColumnInfo { name: string; type: string; nullable: boolean; }
```

- [ ] **6.1** Verify: `npx tsc --noEmit` + `npm test`. Commit + push.

---

## Task 7: Designer — SchemaForm table dropdown + column checkboxes + Discover button

**Repo:** `planx-designer/`.
**Files:** `src/components/editor/SchemaForm.tsx` (modify — table/column rendering), `src/components/editor/ConfigPanel.tsx` (modify — discovery state), `src/components/editor/SchemaForm.test.tsx` (add tests).

### Design
- **ConfigPanel** manages discovery state: `{tables: TableInfo[], columns: ColumnInfo[], loading: boolean}`.
- When SchemaForm renders a field named `"table"`:
  - If `discovery.tables.length > 0`: render a `<select>` dropdown (options: `schema.name` for each table).
  - Below it: a "Discover Tables" button → calls `discoverSchema(pluginId, componentId, currentConnectionConfig)` → populates `discovery.tables`.
- When SchemaForm renders a field named `"columns"`:
  - If `discovery.columns.length > 0`: render a checkbox group (one checkbox per column, all checked by default).
  - Value = comma-separated checked column names.
  - If no column data: render a plain text input (fallback).
- Table selection auto-triggers `discoverSchema({...config, table: selectedTable})` → populates `discovery.columns`.

### TDD Phase 1 (RED): SchemaForm tests
1. Renders table dropdown when discovery.tables populated.
2. Renders "Discover Tables" button.
3. Renders column checkboxes when discovery.columns populated; all checked by default.
4. Toggling a checkbox updates the columns value.
5. Falls back to text input when no discovery data.

### TDD Phase 2 (GREEN): implement the convention-based rendering + ConfigPanel discovery state.

- [ ] **7.1** Verify: `npx tsc --noEmit` + `npm test` + `npx playwright test`.
- [ ] **7.2** Manual e2e: open Designer → add PG Source → fill connection → Discover Tables → select table → see columns → toggle → submit pipeline → verify data.
- [ ] **7.3** Commit + push.

---

## Self-Review

- **Spec coverage:** proto (Task 1) ✓; SDK interface+handler (Task 2) ✓; engine endpoint (Task 3) ✓; PG discover+config (Task 4) ✓; MSSQL mirror (Task 5) ✓; Designer API (Task 6) ✓; Designer UI (Task 7) ✓. Spec §7 testing strategy covered via per-task TDD + e2e in Tasks 4/5/7.
- **Type consistency:** `SchemaDiscovery`/`TableInfo`/`ColumnInfo` defined in SDK (Task 2), used by plugins (Tasks 4/5), projected by engine (Task 3), consumed by Designer (Tasks 6/7). `DiscoverSchema` method name consistent across proto/SDK/engine/plugin/designer.
- **No placeholders:** each task has exact code references (spec sections) + TDD steps + verification commands.
