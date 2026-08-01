# Pipeline CRUD — Backend (B1+B2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persist full pipeline specs (server-UUID identity) and expose GET/PUT/DELETE so pipelines can be retrieved, edited, and deleted — the backend foundation for the Designer edit-loop.

**Architecture:** A **new, separate `PipelineSpecStore`** interface (sqlite + memory impls) stores `spec.PipelineSpec` as a JSON blob in a new `pipelines` table, keyed by a server-generated UUID. The frozen `ExecutionStore` / `ExecutionRecord` are NOT mutated. `POST /api/pipelines` now persists the spec (in addition to launching) and the response's `pipelineId` becomes the UUID. `GET /api/pipelines/{id}` returns the full spec; `PUT` replaces it; `DELETE` removes it.

**Tech Stack:** Go 1.25, `database/sql` + `modernc.org/sqlite` (pure-Go), `net/http` ServeMux, `github.com/google/uuid`.

**Reference design:** `planx-spec/pipeline-crud-design.md` §3 (decisions), §5 B1/B2 (phases).

---

## Scope note (read first)

- Repo: `planx-engine` (independent Go module at `/Users/mw/workspace/repo/github.com/planx-lab/planx-engine`). Branch `main`, per-task commits.
- **FROZEN-model safety:** do NOT modify `ExecutionStore` interface, `model.ExecutionRecord`, or `spec.PipelineSpec` struct shape. `PipelineSpec` is only `json.Marshal`/`Unmarshal`-ed. All new code lives in new files / new interface.
- Each task is TDD: failing test → implement → pass → commit.
- The `uuid` module is already a dependency (used in coordinator.go). Verify with `grep google/uuid go.mod` before assuming.

## File map

**Create:**
- `internal/api/spec_store.go` — `PipelineSpecStore` interface + `PipelineRecord` type.
- `internal/api/sqlite_spec_store.go` — SQLite implementation.
- `internal/api/sqlite_spec_store_test.go` — hermetic tests (temp DB).
- `internal/api/memory_spec_store.go` — in-memory implementation (for handler tests).
- `internal/api/memory_spec_store_test.go` — tests.

**Modify:**
- `internal/api/coordinator.go` — `Launch` persists spec via injected `PipelineSpecStore`; returns the pipeline UUID as `ExecutionResult.PipelineID`.
- `internal/api/coordinator_test.go` — update for new constructor signature.
- `internal/api/handler.go` — `PipelineHandler` holds a `specStore`; `GetPipeline` returns full spec + supports PUT/DELETE method routing.
- `internal/api/server.go` — `NewServer` / `NewPipelineHandler` take `PipelineSpecStore`.
- `internal/api/handler_test.go` — update for new signatures + new PUT/DELETE tests.
- `cmd/engine/main.go` — construct `SQLiteSpecStore` (sharing the same DB file), pass to server.
- `internal/api/types.go` — `PipelineDetailResponse` gains a `Specification *spec.PipelineSpec` field; add `UpdatePipelineRequest`.

---

## Task 1: PipelineSpecStore interface + PipelineRecord type (TDD)

**Files:**
- Create: `internal/api/spec_store.go`
- Test: `internal/api/spec_store_test.go` (compile-level: the interface is satisfied by the memory impl added in Task 5; here just define types + a doc test).

- [ ] **Step 1: Write a doc test that pins the PipelineRecord shape + interface method signatures**

Create `internal/api/spec_store_test.go`:

```go
package api

import (
	"context"
	"testing"

	"github.com/planx-lab/planx-engine/internal/pipeline/spec"
)

// Verify the interface compiles with the intended method set by asserting a
// nil typed var against it (a compile-time check used until impls land).
var _ PipelineSpecStore = (PipelineSpecStore)(nil)

func TestPipelineRecord_JSONRoundTrip(t *testing.T) {
	in := PipelineRecord{
		ID:       "11111111-1111-1111-1111-111111111111",
		TenantID: "t1",
		Name:     "demo",
		Spec: spec.PipelineSpec{
			ApiVersion: APIVersion,
			Kind:       "Pipeline",
			Metadata:   spec.Metadata{Name: "demo", TenantID: "t1"},
		},
	}
	// The impls will JSON-round-trip the Spec; this test just guarantees the
	// type is usable and the constant resolves.
	if in.Spec.ApiVersion != APIVersion {
		t.Fatalf("apiVersion = %q, want %q", in.Spec.ApiVersion, APIVersion)
	}
}

// ctxCompile is never called; it exists so the interface method signatures
// below are referenced (and thus type-checked) in this test file.
func ctxCompile(s PipelineSpecStore) {
	_, _, _ = s.Save(context.Background(), PipelineRecord{})
	_, _, _ = s.Get(context.Background(), "id", "t1")
	_, _, _ = s.Update(context.Background(), "id", "t1", PipelineRecord{})
	_, _ = s.Delete(context.Background(), "id", "t1")
	_, _, _ = s.List(context.Background(), "t1", 1, 20)
}
```

- [ ] **Step 2: Run — expect FAIL (undefined: PipelineSpecStore, PipelineRecord)**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run TestPipelineRecord_JSONRoundTrip -v`
Expected: FAIL — `undefined: PipelineSpecStore`.

- [ ] **Step 3: Create the interface + record type**

Create `internal/api/spec_store.go`:

```go
package api

import (
	"context"
	"time"

	"github.com/planx-lab/planx-engine/internal/pipeline/spec"
)

// PipelineRecord is a persisted, server-identified pipeline definition. The
// Spec is the full PipelineSpec (JSON blob); ID is a server-generated UUID
// (the canonical pipeline identity). metadata.name is a display name only.
//
// This store is SEPARATE from ExecutionStore (which is frozen): execution
// records capture runtime state; pipeline records capture the editable spec.
type PipelineRecord struct {
	ID        string            `json:"id"`
	TenantID  string            `json:"tenantId"`
	Name      string            `json:"name"`
	Spec      spec.PipelineSpec `json:"spec"`
	CreatedAt time.Time         `json:"createdAt"`
	UpdatedAt time.Time         `json:"updatedAt"`
}

// PipelineSpecStore persists editable pipeline definitions. All methods are
// tenant-scoped. Implementations: SQLiteSpecStore (production), MemorySpecStore
// (tests).
type PipelineSpecStore interface {
	// Save inserts a new pipeline record; the caller-set ID is ignored (server
	// assigns a UUID). Returns the stored record (with ID + timestamps).
	Save(ctx context.Context, rec PipelineRecord) (PipelineRecord, error)
	// Get returns one pipeline by ID + tenant; ok=false if not found.
	Get(ctx context.Context, id, tenantID string) (PipelineRecord, bool, error)
	// Update replaces an existing pipeline's name + spec. ok=false if not found.
	Update(ctx context.Context, id, tenantID string, rec PipelineRecord) (PipelineRecord, bool, error)
	// Delete removes a pipeline. ok=false if not found.
	Delete(ctx context.Context, id, tenantID string) (bool, error)
	// List returns pipelines for a tenant, paginated (1-based page).
	List(ctx context.Context, tenantID string, page, pageSize int) ([]PipelineRecord, int, error)
}
```

- [ ] **Step 4: Run — expect PASS**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run TestPipelineRecord_JSONRoundTrip -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
git add internal/api/spec_store.go internal/api/spec_store_test.go
git commit -m "feat(api): PipelineSpecStore interface + PipelineRecord type"
```

---

## Task 2: SQLiteSpecStore — table + Save + Get (TDD)

**Files:**
- Create: `internal/api/sqlite_spec_store.go`
- Create: `internal/api/sqlite_spec_store_test.go`

- [ ] **Step 1: Write failing tests for Save + Get**

Create `internal/api/sqlite_spec_store_test.go`:

```go
package api

import (
	"context"
	"path/filepath"
	"testing"

	"github.com/planx-lab/planx-engine/internal/pipeline/spec"
)

func newTestSpecStore(t *testing.T) *SQLiteSpecStore {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), "test.db")
	s, err := NewSQLiteSpecStore(dbPath)
	if err != nil {
		t.Fatalf("NewSQLiteSpecStore: %v", err)
	}
	t.Cleanup(func() { _ = s.Close() })
	return s
}

func sampleSpec(name, tenant string) spec.PipelineSpec {
	return spec.PipelineSpec{
		ApiVersion: APIVersion,
		Kind:       "Pipeline",
		Metadata:   spec.Metadata{Name: name, TenantID: tenant},
	}
}

func TestSQLiteSpecStore_SaveAndGet(t *testing.T) {
	s := newTestSpecStore(t)
	ctx := context.Background()

	stored, err := s.Save(ctx, PipelineRecord{
		TenantID: "t1",
		Name:     "demo",
		Spec:     sampleSpec("demo", "t1"),
	})
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	if stored.ID == "" {
		t.Fatal("Save did not assign an ID")
	}
	if stored.CreatedAt.IsZero() {
		t.Fatal("Save did not set CreatedAt")
	}

	got, ok, err := s.Get(ctx, stored.ID, "t1")
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if !ok {
		t.Fatal("Get: not found after Save")
	}
	if got.Name != "demo" {
		t.Errorf("Name = %q, want demo", got.Name)
	}
	if got.Spec.ApiVersion != APIVersion {
		t.Errorf("Spec.ApiVersion = %q, want %q", got.Spec.ApiVersion, APIVersion)
	}
}

func TestSQLiteSpecStore_Get_NotFound(t *testing.T) {
	s := newTestSpecStore(t)
	_, ok, err := s.Get(context.Background(), "missing", "t1")
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if ok {
		t.Fatal("expected ok=false for missing pipeline")
	}
}

func TestSQLiteSpecStore_Get_WrongTenant(t *testing.T) {
	s := newTestSpecStore(t)
	ctx := context.Background()
	stored, _ := s.Save(ctx, PipelineRecord{TenantID: "t1", Name: "x", Spec: sampleSpec("x", "t1")})
	_, ok, _ := s.Get(ctx, stored.ID, "other-tenant")
	if ok {
		t.Fatal("expected ok=false for wrong tenant")
	}
}
```

- [ ] **Step 2: Run — expect FAIL (undefined: NewSQLiteSpecStore, SQLiteSpecStore)**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run 'TestSQLiteSpecStore' -v`
Expected: FAIL — `undefined: NewSQLiteSpecStore`.

- [ ] **Step 3: Implement SQLiteSpecStore (constructor + Save + Get + Close)**

Create `internal/api/sqlite_spec_store.go`:

```go
package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"

	// Pure-Go SQLite driver — no CGO required (same driver as SQLiteStore).
	_ "modernc.org/sqlite"
)

// SQLiteSpecStore implements PipelineSpecStore backed by SQLite. It uses a
// separate `pipelines` table (independent of the executions table) and may
// share the same DB file as SQLiteStore.
type SQLiteSpecStore struct {
	db *sql.DB
}

// NewSQLiteSpecStore opens (or creates) the DB at dbPath and ensures the
// pipelines table exists. Reuse the same dbPath as the execution store to
// keep all state in one file.
func NewSQLiteSpecStore(dbPath string) (*SQLiteSpecStore, error) {
	dsn := "file:" + dbPath + "?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open sqlite %s: %w", dbPath, err)
	}
	const createTable = `
	CREATE TABLE IF NOT EXISTS pipelines (
		id         TEXT PRIMARY KEY,
		tenant_id  TEXT NOT NULL,
		name       TEXT NOT NULL,
		spec_json  TEXT NOT NULL,
		created_at DATETIME NOT NULL,
		updated_at DATETIME NOT NULL
	);
	CREATE INDEX IF NOT EXISTS idx_pipelines_tenant ON pipelines(tenant_id);
	`
	if _, err := db.ExecContext(context.Background(), createTable); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("create pipelines table: %w", err)
	}
	return &SQLiteSpecStore{db: db}, nil
}

// Close closes the underlying database connection.
func (s *SQLiteSpecStore) Close() error { return s.db.Close() }

func (s *SQLiteSpecStore) Save(ctx context.Context, rec PipelineRecord) (PipelineRecord, error) {
	if rec.ID == "" {
		rec.ID = uuid.NewString()
	}
	now := time.Now().UTC()
	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = now
	}
	rec.UpdatedAt = now

	specJSON, err := json.Marshal(rec.Spec)
	if err != nil {
		return PipelineRecord{}, fmt.Errorf("marshal spec: %w", err)
	}
	const q = `INSERT INTO pipelines (id, tenant_id, name, spec_json, created_at, updated_at)
	           VALUES (?, ?, ?, ?, ?, ?)`
	if _, err := s.db.ExecContext(ctx, q, rec.ID, rec.TenantID, rec.Name, string(specJSON), rec.CreatedAt, rec.UpdatedAt); err != nil {
		return PipelineRecord{}, fmt.Errorf("insert pipeline: %w", err)
	}
	return rec, nil
}

func (s *SQLiteSpecStore) Get(ctx context.Context, id, tenantID string) (PipelineRecord, bool, error) {
	const q = `SELECT id, tenant_id, name, spec_json, created_at, updated_at
	           FROM pipelines WHERE id = ? AND tenant_id = ?`
	row := s.db.QueryRowContext(ctx, q, id, tenantID)
	rec, err := scanPipeline(row)
	if err != nil {
		if err == sql.ErrNoRows {
			return PipelineRecord{}, false, nil
		}
		return PipelineRecord{}, false, err
	}
	return rec, true, nil
}

// scanner abstracts *sql.Row and *sql.Rows Scan for shared read logic.
type scanner interface {
	Scan(dest ...any) error
}

func scanPipeline(sc scanner) (PipelineRecord, error) {
	var rec PipelineRecord
	var specJSON string
	if err := sc.Scan(&rec.ID, &rec.TenantID, &rec.Name, &specJSON, &rec.CreatedAt, &rec.UpdatedAt); err != nil {
		return PipelineRecord{}, err
	}
	if err := json.Unmarshal([]byte(specJSON), &rec.Spec); err != nil {
		return PipelineRecord{}, fmt.Errorf("unmarshal spec: %w", err)
	}
	return rec, nil
}
```

- [ ] **Step 4: Run — expect PASS**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run 'TestSQLiteSpecStore' -v`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
git add internal/api/sqlite_spec_store.go internal/api/sqlite_spec_store_test.go
git commit -m "feat(api): SQLiteSpecStore Save+Get (pipelines table)"
```

---

## Task 3: SQLiteSpecStore — Update + Delete + List (TDD)

**Files:**
- Modify: `internal/api/sqlite_spec_store.go` (append methods)
- Modify: `internal/api/sqlite_spec_store_test.go` (append tests)

- [ ] **Step 1: Append failing tests for Update / Delete / List**

Append to `internal/api/sqlite_spec_store_test.go`:

```go
func TestSQLiteSpecStore_Update(t *testing.T) {
	s := newTestSpecStore(t)
	ctx := context.Background()
	stored, _ := s.Save(ctx, PipelineRecord{TenantID: "t1", Name: "demo", Spec: sampleSpec("demo", "t1")})

	updated, ok, err := s.Update(ctx, stored.ID, "t1", PipelineRecord{
		Name: "renamed",
		Spec: sampleSpec("renamed", "t1"),
	})
	if err != nil {
		t.Fatalf("Update: %v", err)
	}
	if !ok {
		t.Fatal("Update: not found")
	}
	if updated.Name != "renamed" {
		t.Errorf("Name = %q, want renamed", updated.Name)
	}
	if !updated.UpdatedAt.After(stored.UpdatedAt) && !updated.UpdatedAt.Equal(stored.UpdatedAt) {
		t.Error("UpdatedAt not bumped")
	}

	got, _, _ := s.Get(ctx, stored.ID, "t1")
	if got.Spec.Metadata.Name != "renamed" {
		t.Errorf("Get after update: spec name = %q, want renamed", got.Spec.Metadata.Name)
	}
}

func TestSQLiteSpecStore_Update_NotFound(t *testing.T) {
	s := newTestSpecStore(t)
	_, ok, err := s.Update(context.Background(), "missing", "t1", PipelineRecord{Name: "x"})
	if err != nil {
		t.Fatalf("Update: %v", err)
	}
	if ok {
		t.Fatal("expected ok=false")
	}
}

func TestSQLiteSpecStore_Delete(t *testing.T) {
	s := newTestSpecStore(t)
	ctx := context.Background()
	stored, _ := s.Save(ctx, PipelineRecord{TenantID: "t1", Name: "demo", Spec: sampleSpec("demo", "t1")})

	ok, err := s.Delete(ctx, stored.ID, "t1")
	if err != nil {
		t.Fatalf("Delete: %v", err)
	}
	if !ok {
		t.Fatal("Delete: expected ok=true")
	}
	_, ok, _ = s.Get(ctx, stored.ID, "t1")
	if ok {
		t.Fatal("Get after delete: still found")
	}
}

func TestSQLiteSpecStore_Delete_NotFound(t *testing.T) {
	s := newTestSpecStore(t)
	ok, err := s.Delete(context.Background(), "missing", "t1")
	if err != nil {
		t.Fatalf("Delete: %v", err)
	}
	if ok {
		t.Fatal("expected ok=false")
	}
}

func TestSQLiteSpecStore_List_Paginated(t *testing.T) {
	s := newTestSpecStore(t)
	ctx := context.Background()
	for i := 0; i < 3; i++ {
		_, _ = s.Save(ctx, PipelineRecord{TenantID: "t1", Name: "p", Spec: sampleSpec("p", "t1")})
	}
	recs, total, err := s.List(ctx, "t1", 1, 2)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if total != 3 {
		t.Errorf("total = %d, want 3", total)
	}
	if len(recs) != 2 {
		t.Errorf("page len = %d, want 2", len(recs))
	}

	// tenant isolation
	_, otherTotal, _ := s.List(ctx, "other", 1, 20)
	if otherTotal != 0 {
		t.Errorf("other tenant total = %d, want 0", otherTotal)
	}
}
```

- [ ] **Step 2: Run — expect FAIL (undefined methods on *SQLiteSpecStore)**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run 'TestSQLiteSpecStore_(Update|Delete|List)' -v`
Expected: FAIL — `s.Update undefined`, etc.

- [ ] **Step 3: Append Update / Delete / List methods to sqlite_spec_store.go**

Append to `internal/api/sqlite_spec_store.go`:

```go
func (s *SQLiteSpecStore) Update(ctx context.Context, id, tenantID string, rec PipelineRecord) (PipelineRecord, bool, error) {
	rec.UpdatedAt = time.Now().UTC()
	specJSON, err := json.Marshal(rec.Spec)
	if err != nil {
		return PipelineRecord{}, false, fmt.Errorf("marshal spec: %w", err)
	}
	const q = `UPDATE pipelines SET name = ?, spec_json = ?, updated_at = ?
	           WHERE id = ? AND tenant_id = ?`
	res, err := s.db.ExecContext(ctx, q, rec.Name, string(specJSON), rec.UpdatedAt, id, tenantID)
	if err != nil {
		return PipelineRecord{}, false, fmt.Errorf("update pipeline: %w", err)
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		return PipelineRecord{}, false, nil
	}
	// Re-read to return the fully consistent record (CreatedAt preserved).
	return s.Get(ctx, id, tenantID)
}

func (s *SQLiteSpecStore) Delete(ctx context.Context, id, tenantID string) (bool, error) {
	const q = `DELETE FROM pipelines WHERE id = ? AND tenant_id = ?`
	res, err := s.db.ExecContext(ctx, q, id, tenantID)
	if err != nil {
		return false, fmt.Errorf("delete pipeline: %w", err)
	}
	n, _ := res.RowsAffected()
	return n > 0, nil
}

func (s *SQLiteSpecStore) List(ctx context.Context, tenantID string, page, pageSize int) ([]PipelineRecord, int, error) {
	// Clamp page/pageSize the same way the execution store does.
	start, end := paginateBounds(countAll(ctx, s.db, "SELECT COUNT(*) FROM pipelines WHERE tenant_id = ?", tenantID), page, pageSize)
	_ = end // offset/limit computed below from start + pageSize

	const q = `SELECT id, tenant_id, name, spec_json, created_at, updated_at
	           FROM pipelines WHERE tenant_id = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?`
	rows, err := s.db.QueryContext(ctx, q, tenantID, pageSize, start)
	if err != nil {
		return nil, 0, err
	}
	defer func() { _ = rows.Close() }()

	var out []PipelineRecord
	for rows.Next() {
		rec, err := scanPipeline(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, rec)
	}
	return out, countAll(ctx, s.db, "SELECT COUNT(*) FROM pipelines WHERE tenant_id = ?", tenantID), rows.Err()
}

// countAll runs a COUNT query and returns the integer (0 on error).
func countAll(ctx context.Context, db *sql.DB, q string, args ...any) int {
	var n int
	_ = db.QueryRowContext(ctx, q, args...).Scan(&n)
	return n
}
```

- [ ] **Step 4: Run — expect PASS**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run 'TestSQLiteSpecStore' -v`
Expected: PASS (all 8 SQLiteSpecStore tests).

- [ ] **Step 5: Commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
git add internal/api/sqlite_spec_store.go internal/api/sqlite_spec_store_test.go
git commit -m "feat(api): SQLiteSpecStore Update/Delete/List"
```

---

## Task 4: MemorySpecStore (all methods, TDD)

**Files:**
- Create: `internal/api/memory_spec_store.go`
- Create: `internal/api/memory_spec_store_test.go`

- [ ] **Step 1: Write failing tests covering Save/Get/Update/Delete/List**

Create `internal/api/memory_spec_store_test.go`:

```go
package api

import (
	"context"
	"testing"
)

func newMemSpecStore() *MemorySpecStore { return NewMemorySpecStore() }

func TestMemorySpecStore_CRUD(t *testing.T) {
	s := newMemSpecStore()
	ctx := context.Background()

	stored, err := s.Save(ctx, PipelineRecord{TenantID: "t1", Name: "demo", Spec: sampleSpec("demo", "t1")})
	if err != nil {
		t.Fatalf("Save: %v", err)
	}
	if stored.ID == "" {
		t.Fatal("no ID assigned")
	}

	got, ok, err := s.Get(ctx, stored.ID, "t1")
	if err != nil || !ok {
		t.Fatalf("Get: ok=%v err=%v", ok, err)
	}
	if got.Name != "demo" {
		t.Errorf("Name=%q", got.Name)
	}

	// wrong tenant isolation
	if _, ok, _ := s.Get(ctx, stored.ID, "other"); ok {
		t.Fatal("wrong tenant should not see record")
	}

	// Update
	if _, ok, err := s.Update(ctx, stored.ID, "t1", PipelineRecord{Name: "renamed", Spec: sampleSpec("renamed", "t1")}); err != nil || !ok {
		t.Fatalf("Update: ok=%v err=%v", ok, err)
	}
	got, _, _ = s.Get(ctx, stored.ID, "t1")
	if got.Name != "renamed" {
		t.Errorf("after update Name=%q", got.Name)
	}

	// List
	if _, total, _ := s.List(ctx, "t1", 1, 20); total != 1 {
		t.Errorf("total=%d want 1", total)
	}

	// Delete
	if ok, _ := s.Delete(ctx, stored.ID, "t1"); !ok {
		t.Fatal("Delete returned ok=false")
	}
	if _, ok, _ := s.Get(ctx, stored.ID, "t1"); ok {
		t.Fatal("found after delete")
	}

	// Update/Delete not found
	if _, ok, _ := s.Update(ctx, "missing", "t1", PipelineRecord{}); ok {
		t.Fatal("Update missing should be ok=false")
	}
	if ok, _ := s.Delete(ctx, "missing", "t1"); ok {
		t.Fatal("Delete missing should be ok=false")
	}
}
```

- [ ] **Step 2: Run — expect FAIL (undefined: NewMemorySpecStore, MemorySpecStore)**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run TestMemorySpecStore_CRUD -v`
Expected: FAIL — `undefined: NewMemorySpecStore`.

- [ ] **Step 3: Implement MemorySpecStore**

Create `internal/api/memory_spec_store.go`:

```go
package api

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
)

// MemorySpecStore is an in-memory PipelineSpecStore for tests.
type MemorySpecStore struct {
	mu        sync.RWMutex
	pipelines map[string]PipelineRecord // keyed by ID
}

func NewMemorySpecStore() *MemorySpecStore {
	return &MemorySpecStore{pipelines: make(map[string]PipelineRecord)}
}

func (s *MemorySpecStore) Save(ctx context.Context, rec PipelineRecord) (PipelineRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec.ID == "" {
		rec.ID = uuid.NewString()
	}
	now := time.Now().UTC()
	if rec.CreatedAt.IsZero() {
		rec.CreatedAt = now
	}
	rec.UpdatedAt = now
	s.pipelines[rec.ID] = rec
	return rec, nil
}

func (s *MemorySpecStore) Get(ctx context.Context, id, tenantID string) (PipelineRecord, bool, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	rec, ok := s.pipelines[id]
	if !ok || rec.TenantID != tenantID {
		return PipelineRecord{}, false, nil
	}
	return rec, true, nil
}

func (s *MemorySpecStore) Update(ctx context.Context, id, tenantID string, rec PipelineRecord) (PipelineRecord, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	existing, ok := s.pipelines[id]
	if !ok || existing.TenantID != tenantID {
		return PipelineRecord{}, false, nil
	}
	rec.ID = id
	rec.TenantID = tenantID
	rec.CreatedAt = existing.CreatedAt
	rec.UpdatedAt = time.Now().UTC()
	s.pipelines[id] = rec
	return rec, true, nil
}

func (s *MemorySpecStore) Delete(ctx context.Context, id, tenantID string) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	existing, ok := s.pipelines[id]
	if !ok || existing.TenantID != tenantID {
		return false, nil
	}
	delete(s.pipelines, id)
	return true, nil
}

func (s *MemorySpecStore) List(ctx context.Context, tenantID string, page, pageSize int) ([]PipelineRecord, int, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var recs []PipelineRecord
	for _, r := range s.pipelines {
		if r.TenantID == tenantID {
			recs = append(recs, r)
		}
	}
	total := len(recs)
	// sort by UpdatedAt desc (inline to avoid a new helper)
	for i := 1; i < len(recs); i++ {
		for j := i; j > 0 && recs[j].UpdatedAt.After(recs[j-1].UpdatedAt); j-- {
			recs[j], recs[j-1] = recs[j-1], recs[j]
		}
	}
	start, end := paginateBounds(total, page, pageSize)
	return recs[start:end], total, nil
}
```

- [ ] **Step 4: Run — expect PASS**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test ./internal/api/ -run TestMemorySpecStore_CRUD -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
git add internal/api/memory_spec_store.go internal/api/memory_spec_store_test.go
git commit -m "feat(api): MemorySpecStore (in-memory PipelineSpecStore for tests)"
```

---

## Task 5: Coordinator persists spec; returns UUID as PipelineID

**Files:**
- Modify: `internal/api/coordinator.go` (constructor + Launch)
- Modify: `internal/api/coordinator_test.go` (constructor calls)
- Modify: `internal/api/handler.go` (NewPipelineHandler passes specStore)
- Modify: `internal/api/server.go` (NewServer signature)
- Modify: `internal/api/handler_test.go` (constructor calls — see Task 7 for full; here just keep compiling)

- [ ] **Step 1: Update coordinator constructor + Launch to persist the spec**

In `internal/api/coordinator.go`:
- Add field `specStore PipelineSpecStore` to `ExecutionCoordinator` struct.
- Update `NewExecutionCoordinator` signature to accept `specStore PipelineSpecStore` and store it.
- In `Launch`, after a successful resolve (after the `if pPlan == nil` check, before creating the execution record), persist the spec:

```go
	// Persist the editable pipeline spec (server-UUID identity). The returned
	// ID becomes the pipeline's canonical identity, surfaced as PipelineID.
	saved, err := ec.specStore.Save(ctx, PipelineRecord{
		TenantID: tenantID,
		Name:     pipelineSpec.Metadata.Name,
		Spec:     pipelineSpec,
	})
	if err != nil {
		return nil, markInternal(fmt.Errorf("failed to save pipeline spec: %w", err))
	}
```

Then change the `record.PipelineID` assignment (currently `pPlan.PipelineID`) to use `saved.ID`, and set the returned `ExecutionResult.PipelineID = saved.ID`. Keep `pPlan.PipelineID` for any internal resolver use but the *record* and *response* use the UUID.

Concretely, replace the record block:
```go
	record := &model.ExecutionRecord{
		ID:         executionID,
		TenantID:   tenantID,
		PipelineID: saved.ID, // was: pPlan.PipelineID
		Status:     model.ExecutionPending,
		CreatedAt:  time.Now(),
	}
```
and the return:
```go
	return &ExecutionResult{
		ExecutionID: executionID,
		PipelineID:  saved.ID, // was: pPlan.PipelineID
		Status:      model.ExecutionPending,
	}, nil
```

- [ ] **Step 2: Update handler + server constructors to thread the specStore**

In `internal/api/handler.go`:
- Add field `specStore PipelineSpecStore` to `PipelineHandler`.
- `NewPipelineHandler(reg, store ExecutionStore, specStore PipelineSpecStore, pool *process.ProcessPool)` — pass `specStore` into `NewExecutionCoordinator`.

In `internal/api/server.go`:
- `NewServer(port int, reg *registry.Registry, store ExecutionStore, specStore PipelineSpecStore, pool *process.ProcessPool) *Server` — thread it through to `NewPipelineHandler`.

In `cmd/engine/main.go`:
- After `store, err := api.NewSQLiteStore(*dbPath)`, add:
```go
	specStore, err := api.NewSQLiteSpecStore(*dbPath)
	if err != nil {
		fmt.Printf("Failed to open pipeline spec store: %v\n", err)
		os.Exit(1)
	}
	defer func() { _ = specStore.Close() }()
```
- Change `api.NewServer(*port, reg, store, pool)` → `api.NewServer(*port, reg, store, specStore, pool)`.

- [ ] **Step 3: Fix all existing constructor call sites so the package compiles**

Search and update every call to `NewExecutionCoordinator`, `NewPipelineHandler`, `NewServer` (in tests + main):
Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && grep -rn 'NewExecutionCoordinator\|NewPipelineHandler\|NewServer(' --include=*.go . | grep -v '_test.go'` and the same for `_test.go`.
For each test call, pass `NewMemorySpecStore()` as the new `specStore` argument. (e.g. `NewExecutionCoordinator(reg, store, NewMemorySpecStore(), pool)`.)

**Critical shared helper:** `testHandler()` in `internal/api/handler_test.go:19-23` currently returns `NewPipelineHandler(reg, store, nil)` — update it to `NewPipelineHandler(reg, store, NewMemorySpecStore(), nil)`. Same for `testHandlerWithStore` (line 26+). Every test using these helpers now has a spec store wired in, which Task 6's tests rely on.

- [ ] **Step 4: Run the full test suite**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go build ./... && go test -race -count=1 ./...`
Expected: build OK, all tests PASS. (Some coordinator tests assert on `result.PipelineID` — they may now get a UUID instead of the name; update those assertions to check the record was created / spec was saved rather than an exact name match.)

- [ ] **Step 5: Commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
git add internal/api/coordinator.go internal/api/coordinator_test.go internal/api/handler.go internal/api/server.go internal/api/handler_test.go cmd/engine/main.go
git commit -m "feat(api): persist pipeline spec on Launch; PipelineID is now the server UUID"
```

---

## Task 6: GET /api/pipelines/{id} returns full spec; add PUT + DELETE

**Files:**
- Modify: `internal/api/handler.go` (GetPipeline method routing + UpdatePipeline + DeletePipeline)
- Modify: `internal/api/types.go` (PipelineDetailResponse.Specification; UpdatePipelineRequest)
- Modify: `internal/api/handler_test.go` (new tests)
- Modify: `internal/api/server.go` (routes already cover `/api/pipelines/`; no change needed — GetPipeline dispatches by method)

- [ ] **Step 1: Add types**

In `internal/api/types.go`:
- Add `Specification *spec.PipelineSpec \`json:"specification,omitempty"\`` to `PipelineDetailResponse`.
- Add:
```go
// UpdatePipelineRequest replaces a pipeline's name + spec.
type UpdatePipelineRequest struct {
	Name string            `json:"name"`
	Spec spec.PipelineSpec `json:"specification"`
}
```

- [ ] **Step 2: Rewrite GetPipeline to dispatch GET/PUT/DELETE + return full spec**

In `internal/api/handler.go`, replace the body of `GetPipeline` (currently GET-only) with a method dispatcher. Rename the helper to `pipelineByID` if you prefer, but keeping `GetPipeline` is fine as long as it routes internally:

```go
func (h *PipelineHandler) GetPipeline(w http.ResponseWriter, r *http.Request) {
	pipelineID := r.URL.Path[len("/api/pipelines/"):]
	if pipelineID == "" {
		h.writeError(w, http.StatusBadRequest, "Pipeline ID required")
		return
	}
	tenantID := r.URL.Query().Get("tenantId")
	if tenantID == "" {
		h.writeError(w, http.StatusBadRequest, "tenantId parameter required")
		return
	}

	switch r.Method {
	case http.MethodGet:
		h.getPipelineDetail(w, r, pipelineID, tenantID)
	case http.MethodPut:
		h.updatePipeline(w, r, pipelineID, tenantID)
	case http.MethodDelete:
		h.deletePipeline(w, r, pipelineID, tenantID)
	default:
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	}
}

func (h *PipelineHandler) getPipelineDetail(w http.ResponseWriter, r *http.Request, id, tenantID string) {
	rec, ok, err := h.specStore.Get(r.Context(), id, tenantID)
	if err != nil {
		h.writeError(w, http.StatusInternalServerError, fmt.Sprintf("Failed to get pipeline: %v", err))
		return
	}
	if !ok {
		h.writeError(w, http.StatusNotFound, "Pipeline not found")
		return
	}
	specCopy := rec.Spec
	resp := PipelineDetailResponse{
		PipelineSummary: PipelineSummary{
			PipelineID: rec.ID,
			TenantID:   rec.TenantID,
			CreatedAt:  rec.CreatedAt,
		},
		Specification: &specCopy,
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(resp)
}

func (h *PipelineHandler) updatePipeline(w http.ResponseWriter, r *http.Request, id, tenantID string) {
	var req UpdatePipelineRequest
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		h.writeError(w, http.StatusBadRequest, "Invalid request body")
		return
	}
	updated, ok, err := h.specStore.Update(r.Context(), id, tenantID, PipelineRecord{
		Name: req.Name,
		Spec: req.Spec,
	})
	if err != nil {
		h.writeError(w, http.StatusInternalServerError, fmt.Sprintf("Failed to update pipeline: %v", err))
		return
	}
	if !ok {
		h.writeError(w, http.StatusNotFound, "Pipeline not found")
		return
	}
	specCopy := updated.Spec
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(PipelineDetailResponse{
		PipelineSummary: PipelineSummary{PipelineID: updated.ID, TenantID: updated.TenantID, CreatedAt: updated.CreatedAt},
		Specification:   &specCopy,
	})
}

func (h *PipelineHandler) deletePipeline(w http.ResponseWriter, r *http.Request, id, tenantID string) {
	ok, err := h.specStore.Delete(r.Context(), id, tenantID)
	if err != nil {
		h.writeError(w, http.StatusInternalServerError, fmt.Sprintf("Failed to delete pipeline: %v", err))
		return
	}
	if !ok {
		h.writeError(w, http.StatusNotFound, "Pipeline not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
```

- [ ] **Step 3: Write handler tests for GET-spec / PUT / DELETE**

Append to `internal/api/handler_test.go` (use the existing `testHandler()` helper; update its signature to also create a `NewMemorySpecStore()` if Task 5 didn't already):

```go
func TestPipeline_GetReturnsFullSpec(t *testing.T) {
	h := testHandler()
	// Create via Save directly (the spec store), then GET it.
	stored, err := h.specStore.Save(context.Background(), PipelineRecord{
		TenantID: "t1", Name: "demo", Spec: sampleSpec("demo", "t1"),
	})
	if err != nil {
		t.Fatalf("Save: %v", err)
	}

	req := httptest.NewRequest(http.MethodGet, "/api/pipelines/"+stored.ID+"?tenantId=t1", nil)
	w := httptest.NewRecorder()
	h.GetPipeline(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, body=%s", w.Code, w.Body.String())
	}
	var resp PipelineDetailResponse
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if resp.Specification == nil || resp.Specification.ApiVersion != APIVersion {
		t.Fatalf("missing/invalid spec in response: %+v", resp.Specification)
	}
}

func TestPipeline_Update(t *testing.T) {
	h := testHandler()
	stored, _ := h.specStore.Save(context.Background(), PipelineRecord{TenantID: "t1", Name: "demo", Spec: sampleSpec("demo", "t1")})

	body := `{"name":"renamed","specification":{"apiVersion":"planx/v4","kind":"Pipeline","metadata":{"name":"renamed","tenantId":"t1"},"spec":{"nodes":[],"edges":[]}}}`
	req := httptest.NewRequest(http.MethodPut, "/api/pipelines/"+stored.ID+"?tenantId=t1", strings.NewReader(body))
	w := httptest.NewRecorder()
	h.GetPipeline(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, body=%s", w.Code, w.Body.String())
	}
	got, _, _ := h.specStore.Get(context.Background(), stored.ID, "t1")
	if got.Name != "renamed" {
		t.Errorf("Name = %q, want renamed", got.Name)
	}
}

func TestPipeline_Delete(t *testing.T) {
	h := testHandler()
	stored, _ := h.specStore.Save(context.Background(), PipelineRecord{TenantID: "t1", Name: "demo", Spec: sampleSpec("demo", "t1")})

	req := httptest.NewRequest(http.MethodDelete, "/api/pipelines/"+stored.ID+"?tenantId=t1", nil)
	w := httptest.NewRecorder()
	h.GetPipeline(w, req)

	if w.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want 204, body=%s", w.Code, w.Body.String())
	}
	_, ok, _ := h.specStore.Get(context.Background(), stored.ID, "t1")
	if ok {
		t.Error("pipeline still present after delete")
	}
}

func TestPipeline_Get_NotFound(t *testing.T) {
	h := testHandler()
	req := httptest.NewRequest(http.MethodGet, "/api/pipelines/missing?tenantId=t1", nil)
	w := httptest.NewRecorder()
	h.GetPipeline(w, req)
	if w.Code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", w.Code)
	}
}
```

- [ ] **Step 4: Run the full test suite**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine && go test -race -count=1 ./...`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
git add internal/api/handler.go internal/api/types.go internal/api/handler_test.go
git commit -m "feat(api): GET returns full spec; add PUT + DELETE /api/pipelines/{id}"
```

---

## Task 7: End-to-end smoke (manual curl)

**Files:** none (verification only)

- [ ] **Step 1: Rebuild + run the engine fresh**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
pkill -f bin/planx-engine 2>/dev/null; sleep 1
rm -f planx.db planx.db-* 2>/dev/null
go build -o bin/planx-engine ./cmd/engine && nohup ./bin/planx-engine > /tmp/planx-engine.log 2>&1 &
sleep 5
curl -s http://localhost:8080/api/healthz  # expect {"status":"ok"}
```

- [ ] **Step 2: Create a pipeline (POST) — capture the returned pipelineId (UUID)**

```bash
RESP=$(curl -s -X POST http://localhost:8080/api/pipelines -H 'Content-Type: application/json' -d '{
  "tenantId":"crud-test",
  "specification":{"apiVersion":"planx/v4","kind":"Pipeline","metadata":{"name":"crud-demo","tenantId":"crud-test"},
    "spec":{"nodes":[{"id":"src","kind":"source","plugin_id":"source-hello","component_id":"source"},{"id":"snk","kind":"sink","plugin_id":"sink-stdout","component_id":"sink"}],"edges":[{"from":"src","to":"snk"}]}}}')
echo "$RESP"
PID=$(echo "$RESP" | python3 -c "import sys,json;print(json.load(sys.stdin)['pipelineId'])")
echo "pipelineId (UUID) = $PID"
```
Expected: `pipelineId` is a UUID (not "crud-demo").

- [ ] **Step 3: GET the pipeline — full spec returned**

```bash
curl -s "http://localhost:8080/api/pipelines/$PID?tenantId=crud-test" | python3 -m json.tool
```
Expected: response has a `specification` object with `apiVersion`, `metadata`, `spec.nodes`, `spec.edges`.

- [ ] **Step 4: PUT — rename + edit, then GET again**

```bash
curl -s -X PUT "http://localhost:8080/api/pipelines/$PID?tenantId=crud-test" -H 'Content-Type: application/json' -d '{
  "name":"crud-renamed",
  "specification":{"apiVersion":"planx/v4","kind":"Pipeline","metadata":{"name":"crud-renamed","tenantId":"crud-test"},
    "spec":{"nodes":[{"id":"src","kind":"source","plugin_id":"source-hello","component_id":"source"}],"edges":[]}}}' | python3 -m json.tool
curl -s "http://localhost:8080/api/pipelines/$PID?tenantId=crud-test" | python3 -c "import sys,json;d=json.load(sys.stdin);print('name=',d['specification']['metadata']['name'])"
```
Expected: name is `crud-renamed`.

- [ ] **Step 5: DELETE, then GET → 404**

```bash
curl -s -o /dev/null -w "DELETE -> %{http_code}\n" -X DELETE "http://localhost:8080/api/pipelines/$PID?tenantId=crud-test"  # expect 204
curl -s -o /dev/null -w "GET after delete -> %{http_code}\n" "http://localhost:8080/api/pipelines/$PID?tenantId=crud-test"  # expect 404
```

- [ ] **Step 6: No commit (verification only)**

If all steps pass, the backend CRUD is complete and verified. Stop the engine: `pkill -f bin/planx-engine`.

---

## Self-review notes (done by author, not a task)

- **Spec coverage:** B1 (spec store) = Tasks 1–4; B2 (GET/PUT/DELETE + persist-on-create) = Tasks 5–6; smoke = Task 7. ✓
- **Frozen models:** none mutated. ExecutionStore/ExecutionRecord untouched; spec.PipelineSpec only JSON-round-tripped. ✓
- **Type consistency:** `PipelineSpecStore` methods (Save/Get/Update/Delete/List) and `PipelineRecord` fields are identical across interface (Task 1), SQLite (Tasks 2–3), Memory (Task 4), and handler usage (Task 6). ✓
- **Out of scope:** frontend (F1–F4), migration of legacy execution.pipeline_id (B3), execution snapshot. Documented in the design doc.

## Out of scope (separate plans)

- **F1–F4 (frontend):** api client put/del, loadSpec wiring, Pipelines-page actions, canvas gaps (source/sink deletable, node replace, edge reconnect, config undo).
- **B3 (migration):** reconcile legacy execution.pipeline_id (name) values with new UUID identity.
