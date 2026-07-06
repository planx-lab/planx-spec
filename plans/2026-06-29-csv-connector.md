# CSV Connector — Plan 7: First Real Multi-Component Connector

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Each task: strict TDD + two-stage review (spec then code quality) + browser e2e where user-facing.

**Goal:** Build the first real Planx connector — `planx-plugin-csv` — a single self-describing binary exposing a Source component (reads CSV files into batches of rows) and a Sink component (writes batches of rows to a CSV file), exercising the ADR-009 multi-component Connector model end-to-end with the Plan 4 conventions.

**Architecture:** One binary (`cmd/plugin/main.go`) declares `sdk.Serve(sdk.Plugin{ID: "csv", Components: [source, sink]})`. The Source component reads a CSV file in chunks (N rows per batch via `encoding/csv`), emits `[][]string` row batches, and signals EOF at end-of-file (the DAG runtime requires a finite source to reach SUCCEEDED). The Sink component appends incoming `[][]string` row batches to a CSV file. Both declare ConfigSchema (Alpha types: STRING path, INTEGER batch-size / batch-rows). Business logic lives under `internal/source/` and `internal/sink/`, each implementing the SDK SPI (`sdk.SourceSPI` / `sdk.SinkSPI`) exactly as template-go does.

**Tech Stack:** Go 1.25, `encoding/csv` (stdlib), `planx-sdk-go/sdk` (Plan 2 API), `planx-proto/gen/go/planx/plugin/v4`. No external dependencies.

**After this plan:** `planx-plugin-csv` compiles + tests green; a CSV→CSV pipeline runs end-to-end through the real engine (Plan 3) + the 3 example plugins; the engine e2e harness could optionally be extended to use csv as a real source. The Connector pattern is proven on a real connector.

**ADRs implemented:** [008](../adr/008-plugin-discovery-protocol.md) (self-describing, no manifest), [009](../adr/009-component-model.md) (multi-component Connector), [010](../adr/010-config-schema.md) (ConfigSchema Alpha types).

**IMPORTANT — VCS:** `planx-plugin-csv` is a NEW repo with no `.git`. Task 1 `git init`s it. **Do NOT push** until plan completion + review. Remote `git@github.com:planx-lab/planx-plugin-csv.git` (create via `gh repo create` at push time, matching the 3 example plugins from Plan 4).

**Key design decisions (locked):**

1. **One binary, two components.** Same layout as Plan 4's template-go: `cmd/plugin/main.go` + `internal/source/` + `internal/sink/`. A multi-component Connector is the headline ADR-009 scenario; csv (Source+Sink) is the natural fit.
2. **Batch payload = `[][]string` (rows of CSV columns).** `sdk.Batch = any`; the SDK gob-codec packs/unpacks it. A row is `[]string` (one CSV record); a batch is many rows. The Source returns `[][]string`; the Sink receives `[][]string` and writes each row. This is consistent with source-hello's `map[string]string` payload — opaque to the engine, typed at the plugin boundary.
3. **Source is finite (EOF-terminated).** `ReadBatch` reads up to `batchRows` rows; when the file is exhausted, returns `io.EOF`. This is mandatory — the DAG runtime's `runDAG` waits on all source goroutines; an infinite source never reaches SUCCEEDED (the e2e harness learned this in Plan 4).
4. **Config fields.** Source: `path` (STRING, required), `batchRows` (INTEGER, default 100). Sink: `path` (STRING, required), `append` (BOOLEAN, default false — false = truncate-on-init, true = append).
5. **Sink writes rows, not the engine.** The Sink opens the file in `Init` (truncate or append per config) and writes each incoming batch's rows in `WriteBatch`. `Close` flushes/closes the file.

---

## File Structure

All paths relative to `planx-plugin-csv/`.

| File | Status | Responsibility |
|------|--------|----------------|
| `go.mod` | **Create** | Module `github.com/planx-lab/planx-plugin-csv`, replace `planx-sdk-go`/`planx-proto` → `../` |
| `cmd/plugin/main.go` | **Create** | `sdk.Serve(sdk.Plugin{ID:"csv", Components:[source,sink]})` with ConfigSchema |
| `internal/source/source.go` | **Create** | `Source` implements `sdk.SourceSPI`: read CSV in batches, EOF at end |
| `internal/source/source_test.go` | **Create** | TDD: Init parses config; ReadBatch returns N rows then EOF; empty file → immediate EOF |
| `internal/sink/sink.go` | **Create** | `Sink` implements `sdk.SinkSPI`: open file (truncate/append), write rows, close |
| `internal/sink/sink_test.go` | **Create** | TDD: Init opens file; WriteBatch appends rows; Close flushes; truncate vs append modes |
| `AI.md` | **Create** | Connector rules (mirror template-go's Plan 4 AI.md) |
| `repo.lock` | **Create** | ALLOWED DIRECTORIES: `cmd/plugin/`, `internal/source/`, `internal/sink/`, `go.mod` |
| `README.md` | **Create** | What it is, build, run, config fields |
| `.gitignore` | **Create** | `plugin` (built binary), `*.csv` test artifacts if any |

---

## Task 1: Repo bootstrap — go.mod, AI.md, repo.lock, README

Create the connector repo skeleton (no code yet). git-init + baseline.

**Files:**
- Create: `planx-plugin-csv/go.mod`
- Create: `planx-plugin-csv/AI.md`
- Create: `planx-plugin-csv/repo.lock`
- Create: `planx-plugin-csv/README.md`
- Create: `planx-plugin-csv/.gitignore`

- [ ] **Step 1: Create the directory + `go.mod`**

```bash
mkdir -p /Users/mw/workspace/repo/github.com/planx-lab/planx-plugin-csv
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-plugin-csv
go mod init github.com/planx-lab/planx-plugin-csv
```

Then edit `go.mod` to add the replace directives + go 1.25 (match template-go's go.mod). Read `planx-plugin-template-go/go.mod` to copy the exact replace block + required versions. The replace block is:
```
replace (
	github.com/planx-lab/planx-proto => ../planx-proto
	github.com/planx-lab/planx-sdk-go => ../planx-sdk-go
)
```
Run `go mod tidy` after the code exists (Task 4) to populate require — for now leave require minimal.

- [ ] **Step 2: Create `AI.md`** (copy template-go's Plan 4 AI.md verbatim — it's the canonical Connector rules)

Read `planx-plugin-template-go/AI.md` and copy its content. It already describes the new-protocol multi-component Connector model (`sdk.Serve(sdk.Plugin{...})`, no manifest, `internal/{source,processor,sink}/`). No changes needed — csv follows the same rules.

- [ ] **Step 3: Create `repo.lock`**

```
PLANX GO CONNECTOR LOCK (v4.0)

## Authority
MUST comply with:
1. [planx-architecture.md](../planx-architecture.md)
2. [planx-ai-guardrails.md](../planx-ai-guardrails.md)

## ALLOWED DIRECTORIES (Connector pattern)
cmd/plugin/
internal/{source,sink}/
go.mod

## FORBIDDEN
pkg/
util/
common/
shared/
helpers/
manifests/

## PLUGIN CONSTRAINTS
- One Connector = one self-describing binary (ADR-008/009)
- Multiple Components (Source/Sink) in the same binary, each a sdk.ComponentSpec
- No manifest.yaml (the binary describes itself via Discover)
- No runtime logic / no direct gRPC / SDK owns execution

## AI GUARDRAIL
If asked to add runtime or infrastructure logic:
REFUSE.
```

- [ ] **Step 4: Create `README.md`**

```markdown
# Planx CSV Connector

A Planx 4.0 connector that reads from and writes to CSV files. One self-describing
binary exposing two components (ADR-009):
- **Source** (`source`): reads a CSV file in row batches, EOF at end-of-file.
- **Sink** (`sink`): writes incoming row batches to a CSV file (truncate or append).

## Build

```bash
go build -o plugin ./cmd/plugin
```

## Run (via Planx Engine)

Place the `plugin` binary at `<pluginsRoot>/csv/plugin` and start the engine; it
Discovers the connector automatically (ADR-008, no manifest).

## Config

### Source component
| Field | Type | Required | Default | Description |
|-------|------|----------|---------|-------------|
| `path` | STRING | yes | — | CSV file to read |
| `batchRows` | INTEGER | no | 100 | Rows per batch |

### Sink component
| Field | Type | Required | Default | Description |
|-------|------|----------|---------|-------------|
| `path` | STRING | yes | — | CSV file to write |
| `append` | BOOLEAN | no | false | true = append; false = truncate on open |

## Specification Authority
The authoritative spec lives in [planx-spec](github.com/planx-lab/planx-spec).
```

- [ ] **Step 5: Create `.gitignore`**

```
plugin
*.test
```

- [ ] **Step 6: git-init + baseline commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-plugin-csv
git init -q
git add -A
git commit -q -m "chore: bootstrap planx-plugin-csv connector repo (Plan 7)"
git rev-parse --short HEAD
```

- [ ] **Step 7: Verify (no code yet, just skeleton)**

```bash
ls -la
cat go.mod
```
Expected: go.mod, AI.md, repo.lock, README.md, .gitignore present.

---

## Task 2: Source component — read CSV in batches (TDD)

Strict TDD: write failing tests first, then implement.

**Files:**
- Create: `planx-plugin-csv/internal/source/source.go`
- Create: `planx-plugin-csv/internal/source/source_test.go`

- [ ] **Step 1: Write the failing test file `source_test.go`**

```go
package source

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/planx-lab/planx-sdk-go/sdk"
)

// helper: write a CSV file with the given rows
func writeCSV(t *testing.T, rows [][]string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "test.csv")
	f, err := os.Create(path)
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	defer f.Close()
	for _, row := range rows {
		if _, err := f.WriteString(csvLine(row)); err != nil {
			t.Fatalf("write: %v", err)
		}
	}
	return path
}

// csvLine joins a row with commas + a newline (simple, no quoting needed for tests)
func csvLine(row []string) string {
	s := ""
	for i, v := range row {
		if i > 0 {
			s += ","
		}
		s += v
	}
	return s + "\n"
}

func TestSource_Init_ParsesConfig(t *testing.T) {
	path := writeCSV(t, [][]string{{"a", "b"}})
	s := New()
	cfg := `{"path":"` + path + `","batchRows":2}`
	if err := s.Init(nil, []byte(cfg)); err != nil {
		t.Fatalf("Init: %v", err)
	}
}

func TestSource_Init_RequiresPath(t *testing.T) {
	s := New()
	if err := s.Init(nil, []byte(`{}`)); err == nil {
		t.Fatal("expected error for missing path")
	}
}

func TestSource_ReadBatch_ReturnsRowsThenEOF(t *testing.T) {
	rows := [][]string{{"1", "alice"}, {"2", "bob"}, {"3", "carol"}}
	path := writeCSV(t, rows)
	s := New()
	if err := s.Init(nil, []byte(`{"path":"`+path+`","batchRows":2}`)); err != nil {
		t.Fatalf("Init: %v", err)
	}

	batch1, err := s.ReadBatch()
	if err != nil {
		t.Fatalf("ReadBatch 1: %v", err)
	}
	got1, ok := batch1.([][]string)
	if !ok {
		t.Fatalf("batch1 type: %T", batch1)
	}
	if len(got1) != 2 {
		t.Fatalf("batch1 rows: got %d, want 2", len(got1))
	}

	batch2, err := s.ReadBatch()
	if err != nil {
		t.Fatalf("ReadBatch 2: %v", err)
	}
	got2, ok := batch2.([][]string)
	if !ok {
		t.Fatalf("batch2 type: %T", batch2)
	}
	if len(got2) != 1 {
		t.Fatalf("batch2 rows: got %d, want 1 (remainder)", len(got2))
	}

	_, err = s.ReadBatch()
	if err == nil {
		t.Fatal("expected EOF after file exhausted")
	}
}

func TestSource_EmptyFile_ImmediateEOF(t *testing.T) {
	path := writeCSV(t, nil)
	s := New()
	if err := s.Init(nil, []byte(`{"path":"`+path+`"}`)); err != nil {
		t.Fatalf("Init: %v", err)
	}
	_, err := s.ReadBatch()
	if err == nil {
		t.Fatal("expected immediate EOF on empty file")
	}
}

func TestSource_BatchRowsDefaultsTo100(t *testing.T) {
	// 150 rows, default batchRows (unset) → first batch has 100 rows
	rows := make([][]string, 150)
	for i := range rows {
		rows[i] = []string{string(rune('a' + i%26))}
	}
	path := writeCSV(t, rows)
	s := New()
	if err := s.Init(nil, []byte(`{"path":"`+path+`"}`)); err != nil {
		t.Fatalf("Init: %v", err)
	}
	batch, err := s.ReadBatch()
	if err != nil {
		t.Fatalf("ReadBatch: %v", err)
	}
	if got := len(batch.([][]string)); got != 100 {
		t.Fatalf("default batchRows: got %d, want 100", got)
	}
}

func TestSource_New_ReturnsSourceSPI(t *testing.T) {
	var _ sdk.SourceSPI = New()
}

func TestSource_Close_NoError(t *testing.T) {
	s := New()
	if err := s.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
}
```

- [ ] **Step 2: Run tests to verify they FAIL**

```bash
cd planx-plugin-csv && go test ./internal/source/ 2>&1 | head
```
Expected: FAIL — `source.go` doesn't exist (build error / undefined `New`, `Source`).

- [ ] **Step 3: Write `source.go`**

```go
package source

import (
	"context"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"os"

	"github.com/planx-lab/planx-sdk-go/sdk"
)

// Config configures the CSV Source component.
type Config struct {
	Path      string `json:"path"`
	BatchRows int    `json:"batchRows"`
}

const defaultBatchRows = 100

// Source reads a CSV file in row batches. EOF terminates the stream so the DAG
// runtime can reach SUCCEEDED (runDAG waits on all source goroutines).
type Source struct {
	cfg    Config
	reader *csv.Reader
	file   io.ReadCloser
}

func New() sdk.SourceSPI { return &Source{} }

func (s *Source) Init(_ context.Context, cfg []byte) error {
	if len(cfg) > 0 {
		if err := json.Unmarshal(cfg, &s.cfg); err != nil {
			return err
		}
	}
	if s.cfg.Path == "" {
		return fmt.Errorf("csv source: path is required")
	}
	if s.cfg.BatchRows <= 0 {
		s.cfg.BatchRows = defaultBatchRows
	}
	f, err := os.Open(s.cfg.Path)
	if err != nil {
		return fmt.Errorf("csv source: open %s: %w", s.cfg.Path, err)
	}
	s.file = f
	s.reader = csv.NewReader(f)
	return nil
}

// ReadBatch reads up to BatchRows records and returns them as [][]string.
// Returns io.EOF when the file is exhausted with no buffered rows (clean stream
// end). A partial trailing batch is returned first, then EOF on the next call.
func (s *Source) ReadBatch() (sdk.Batch, error) {
	batch := make([][]string, 0, s.cfg.BatchRows)
	for len(batch) < s.cfg.BatchRows {
		row, err := s.reader.Read()
		if err == io.EOF {
			if len(batch) == 0 {
				return nil, io.EOF
			}
			return batch, nil // return the partial batch; EOF on the next call
		}
		if err != nil {
			return nil, fmt.Errorf("csv source: read: %w", err)
		}
		batch = append(batch, row)
	}
	return batch, nil
}

func (s *Source) Close() error {
	if s.file != nil {
		return s.file.Close()
	}
	return nil
}
```

- [ ] **Step 4: Run tests to verify they PASS**

```bash
cd planx-plugin-csv && go test ./internal/source/ -v 2>&1 | tail -20
```
Expected: all 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
cd planx-plugin-csv
git add internal/source/
git commit -m "feat(csv): Source component — read CSV in row batches, EOF at end (TDD)"
```

---

## Task 3: Sink component — write rows to CSV (TDD)

Strict TDD.

**Files:**
- Create: `planx-plugin-csv/internal/sink/sink.go`
- Create: `planx-plugin-csv/internal/sink/sink_test.go`

- [ ] **Step 1: Write the failing test file `sink_test.go`**

```go
package sink

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/planx-lab/planx-sdk-go/sdk"
)

func TestSink_Init_ParsesConfig(t *testing.T) {
	path := filepath.Join(t.TempDir(), "out.csv")
	s := New()
	if err := s.Init(nil, []byte(`{"path":"`+path+`"}`)); err != nil {
		t.Fatalf("Init: %v", err)
	}
	_ = s.Close()
}

func TestSink_Init_RequiresPath(t *testing.T) {
	s := New()
	if err := s.Init(nil, []byte(`{}`)); err == nil {
		t.Fatal("expected error for missing path")
	}
}

func TestSink_WriteBatch_AppendsRows(t *testing.T) {
	path := filepath.Join(t.TempDir(), "out.csv")
	s := New()
	if err := s.Init(nil, []byte(`{"path":"`+path+`"}`)); err != nil {
		t.Fatalf("Init: %v", err)
	}
	if err := s.WriteBatch([][]string{{"1", "alice"}, {"2", "bob"}}); err != nil {
		t.Fatalf("WriteBatch: %v", err)
	}
	if err := s.WriteBatch([][]string{{"3", "carol"}}); err != nil {
		t.Fatalf("WriteBatch 2: %v", err)
	}
	if err := s.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read output: %v", err)
	}
	want := "1,alice\n2,bob\n3,carol\n"
	if string(data) != want {
		t.Fatalf("output: got %q, want %q", string(data), want)
	}
}

func TestSink_TruncateMode_ResetsFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "out.csv")
	// pre-write existing content
	if err := os.WriteFile(path, []byte("OLD,DATA\n"), 0o644); err != nil {
		t.Fatalf("seed: %v", err)
	}
	s := New()
	// append=false (default) → truncate on Init
	if err := s.Init(nil, []byte(`{"path":"`+path+`"}`)); err != nil {
		t.Fatalf("Init: %v", err)
	}
	if err := s.WriteBatch([][]string{{"new"}}); err != nil {
		t.Fatalf("WriteBatch: %v", err)
	}
	_ = s.Close()

	data, _ := os.ReadFile(path)
	if string(data) != "new\n" {
		t.Fatalf("truncate mode: got %q, want %q", string(data), "new\n")
	}
}

func TestSink_AppendMode_PreservesExisting(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "out.csv")
	if err := os.WriteFile(path, []byte("OLD,DATA\n"), 0o644); err != nil {
		t.Fatalf("seed: %v", err)
	}
	s := New()
	if err := s.Init(nil, []byte(`{"path":"`+path+`","append":true}`)); err != nil {
		t.Fatalf("Init: %v", err)
	}
	if err := s.WriteBatch([][]string{{"new"}}); err != nil {
		t.Fatalf("WriteBatch: %v", err)
	}
	_ = s.Close()

	data, _ := os.ReadFile(path)
	if string(data) != "OLD,DATA\nnew\n" {
		t.Fatalf("append mode: got %q", string(data))
	}
}

func TestSink_New_ReturnsSinkSPI(t *testing.T) {
	var _ sdk.SinkSPI = New()
}

func TestSink_Close_NoErrorWhenUninit(t *testing.T) {
	s := New()
	if err := s.Close(); err != nil {
		t.Fatalf("Close uninit: %v", err)
	}
}
```

- [ ] **Step 2: Run tests to verify they FAIL**

```bash
cd planx-plugin-csv && go test ./internal/sink/ 2>&1 | head
```
Expected: FAIL — `sink.go` doesn't exist.

- [ ] **Step 3: Write `sink.go`**

```go
package sink

import (
	"context"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"os"
)

// Config configures the CSV Sink component.
type Config struct {
	Path   string `json:"path"`
	Append bool   `json:"append"`
}

// Sink writes incoming [][]string row batches to a CSV file. The file is opened
// in Init (truncate or append) and flushed/closed in Close.
type Sink struct {
	cfg    Config
	file   *os.File
	writer *csv.Writer
}

func New() sdk.SinkSPI { return &Sink{} }

func (s *Sink) Init(_ context.Context, cfg []byte) error {
	if len(cfg) > 0 {
		if err := json.Unmarshal(cfg, &s.cfg); err != nil {
			return err
		}
	}
	if s.cfg.Path == "" {
		return fmt.Errorf("csv sink: path is required")
	}
	flags := os.O_CREATE | os.O_WRONLY
	if s.cfg.Append {
		flags |= os.O_APPEND
	} else {
		flags |= os.O_TRUNC
	}
	f, err := os.OpenFile(s.cfg.Path, flags, 0o644)
	if err != nil {
		return fmt.Errorf("csv sink: open %s: %w", s.cfg.Path, err)
	}
	s.file = f
	s.writer = csv.NewWriter(f)
	return nil
}

// WriteBatch writes each row in the batch to the CSV file. The writer is flushed
// per batch so rows are durable even if a later batch fails.
func (s *Sink) WriteBatch(batch sdk.Batch) error {
	rows, ok := batch.([][]string)
	if !ok {
		return fmt.Errorf("csv sink: expected [][]string batch, got %T", batch)
	}
	for _, row := range rows {
		if err := s.writer.Write(row); err != nil {
			return fmt.Errorf("csv sink: write row: %w", err)
		}
	}
	s.writer.Flush()
	if err := s.writer.Error(); err != nil {
		return fmt.Errorf("csv sink: flush: %w", err)
	}
	return nil
}

func (s *Sink) Close() error {
	if s.writer != nil {
		s.writer.Flush()
	}
	if s.file != nil {
		return s.file.Close()
	}
	return nil
}
```

> **Note:** `sink.go` imports `sdk` for the `sdk.SinkSPI` return + `sdk.Batch` param. Add `"github.com/planx-lab/planx-sdk-go/sdk"` to the import block. The `io` import is unused — drop it (kept out of the final snippet; only import what's used).

- [ ] **Step 4: Run tests to verify they PASS**

```bash
cd planx-plugin-csv && go test ./internal/sink/ -v 2>&1 | tail -20
```
Expected: all 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
cd planx-plugin-csv
git add internal/sink/
git commit -m "feat(csv): Sink component — write row batches to CSV (truncate/append) (TDD)"
```

---

## Task 4: main.go — self-describing Plugin with two components + ConfigSchema

Wire the two components into a self-describing binary.

**Files:**
- Create: `planx-plugin-csv/cmd/plugin/main.go`

- [ ] **Step 1: Write `main.go`**

```go
package main

import (
	"github.com/planx-lab/planx-plugin-csv/internal/sink"
	"github.com/planx-lab/planx-plugin-csv/internal/source"
	"github.com/planx-lab/planx-sdk-go/sdk"
)

func main() {
	sdk.Serve(sdk.Plugin{
		ID:          "csv",
		Version:     "1.0.0",
		DisplayName: "CSV Connector",
		Description: "Read from and write to CSV files (source + sink).",
		Components: []sdk.ComponentSpec{
			{
				ID:          "source",
				Kind:        sdk.KindSource,
				DisplayName: "CSV Source",
				Source:      source.New,
				ConfigSchema: sdk.Schema(
					sdk.StringField("path", sdk.Required(), sdk.WithDescription("CSV file to read")),
					sdk.IntegerField("batchRows", sdk.WithDefault(sdk.IntValue(100)), sdk.WithDescription("Rows per batch")),
				),
			},
			{
				ID:          "sink",
				Kind:        sdk.KindSink,
				DisplayName: "CSV Sink",
				Sink:        sink.New,
				ConfigSchema: sdk.Schema(
					sdk.StringField("path", sdk.Required(), sdk.WithDescription("CSV file to write")),
					sdk.BooleanField("append", sdk.WithDefault(sdk.BoolValue(false)), sdk.WithDescription("true = append; false = truncate on open")),
				),
			},
		},
	})
}
```

- [ ] **Step 2: Tidy + build**

```bash
cd planx-plugin-csv
go mod tidy
go build -o plugin ./cmd/plugin
```
Expected: `go mod tidy` populates require (sdk-go + proto + grpc etc.); `go build` produces `./plugin`.

- [ ] **Step 3: Smoke test the binary**

```bash
cd planx-plugin-csv
( ./plugin 2>&1 & PID=$!; sleep 1; kill $PID 2>/dev/null ) | head -1
```
Expected: a JSON handshake line `{"protocol":"v4","address":"127.0.0.1:NNNN"}` printed to stdout (the SDK's `ServeGRPC` handshake). The process is then killed. (macOS has no `timeout` — use the `&`+`sleep`+`kill` pattern.)

- [ ] **Step 4: Run all tests**

```bash
cd planx-plugin-csv && go test ./... 2>&1 | tail
```
Expected: source + sink tests PASS.

- [ ] **Step 5: Commit**

```bash
cd planx-plugin-csv
git add -A
git commit -m "feat(csv): self-describing Plugin{csv} with source+sink components + ConfigSchema

sdk.Serve(sdk.Plugin{ID:csv, Components:[source,sink]}) with ConfigSchema
(path/batchRows for source; path/append for sink). ADR-008/009/010."
```

---

## Task 5: Whole-module verification + go vet

**Files:** none (verification).

- [ ] **Step 1: Build the whole module**

```bash
cd planx-plugin-csv && go build ./... 2>&1 | head
```
Expected: no output (pass).

- [ ] **Step 2: Run all tests**

```bash
cd planx-plugin-csv && go test ./... 2>&1 | tail
```
Expected: all packages PASS.

- [ ] **Step 3: Run go vet**

```bash
cd planx-plugin-csv && go vet ./... 2>&1 | head
```
Expected: no output (pass).

- [ ] **Step 4: Confirm no manifest + follows Connector conventions**

```bash
find planx-plugin-csv -name 'manifest*.yaml' 2>/dev/null || echo "no manifest (correct)"
ls planx-plugin-csv/cmd/plugin/main.go planx-plugin-csv/internal/source/ planx-plugin-csv/internal/sink/
```
Expected: `no manifest (correct)`; the three paths exist.

- [ ] **Step 5: Commit if anything uncommitted (e.g. go.sum from tidy)**

```bash
cd planx-plugin-csv
git status
git add -A && git commit -m "chore(csv): go.sum + final tidy" 2>/dev/null || echo "nothing to commit"
```

---

## Task 6: End-to-end CSV→CSV pipeline (engine integration smoke)

Prove the connector works through the real engine. This is a manual smoke (no new automated test unless desired) — the engine's existing e2e harness uses the 3 example plugins; csv is a 4th real connector.

- [ ] **Step 1: Build the csv binary into a plugins dir**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab
mkdir -p /tmp/planx-plugins/csv
( cd planx-plugin-csv && go build -o /tmp/planx-plugins/csv/plugin ./cmd/plugin )
# also stage the 3 example plugins (Plan 4) so the engine has a full registry
for p in planx-plugin-source-hello planx-plugin-processor-passthrough planx-plugin-sink-stdout; do
  mkdir -p /tmp/planx-plugins/$(basename $p | sed 's/planx-plugin-//')
  ( cd "$p" && go build -o /tmp/planx-plugins/$(basename $p | sed 's/planx-plugin-//')/plugin ./cmd/plugin )
done
ls /tmp/planx-plugins/
```
Expected: `csv source-hello processor-passthrough sink-stdout` (4 plugin dirs each with a `plugin` binary).

- [ ] **Step 2: Prepare a sample input CSV**

```bash
cat > /tmp/planx-plugins/input.csv <<'EOF'
1,alice
2,bob
3,carol
EOF
```

- [ ] **Step 3: Start the engine against the plugins dir**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-engine
PLANX_PLUGIN_DIR=/tmp/planx-plugins go run ./cmd/engine --port 8080 &
ENGINE_PID=$!
sleep 2
curl -s http://localhost:8080/plugins | head -c 400
```
Expected: JSON listing plugins including `csv` with `source` + `sink` components. (The registry eagerly Discovers each `<id>/plugin`.)

- [ ] **Step 4: Submit a CSV→CSV pipeline (csv source → csv sink, no processor)**

```bash
curl -s -X POST http://localhost:8080/pipelines -H 'Content-Type: application/json' -d '{
  "tenantId": "t1",
  "specification": {
    "apiVersion": "planx.io/v4",
    "kind": "Pipeline",
    "metadata": {"name": "csv-copy", "tenantId": "t1"},
    "spec": {
      "nodes": [
        {"id": "src", "kind": "source", "plugin_id": "csv", "component_id": "source", "config": {"path": "/tmp/planx-plugins/input.csv", "batchRows": 2}},
        {"id": "snk", "kind": "sink", "plugin_id": "csv", "component_id": "sink", "config": {"path": "/tmp/planx-plugins/output.csv", "append": false}}
      ],
      "edges": [{"from": "src", "to": "snk"}]
    }
  }
}'
```
Expected: `{"executionId":"...","pipelineId":"csv-copy","status":"pending"}`.

- [ ] **Step 5: Poll the execution + verify the output file**

```bash
sleep 2
cat /tmp/planx-plugins/output.csv
```
Expected: `output.csv` contains the 3 rows `1,alice` / `2,bob` / `3,carol` (copied through the engine: csv Source → SDK → engine DAG → SDK → csv Sink).

- [ ] **Step 6: Stop the engine**

```bash
kill $ENGINE_PID 2>/dev/null
```

- [ ] **Step 7: (Optional) Add an automated e2e**

If the smoke passed, consider adding `planx-plugin-csv` to the engine's `dag_e2e_test.go` as an alternative real source (it's finite, unlike source-hello which is count-bounded). This is OPTIONAL — the manual smoke above is the proof. If added, follow the Plan 4 e2e harness pattern (`capturingStarter` + `reg.Add` literal descriptor). Do NOT block the plan on this.

---

## Task 7: Push + update memory

- [ ] **Step 1: Create the GitHub repo + push**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-plugin-csv
gh repo create planx-lab/planx-plugin-csv --public --source=. --remote=origin --push
```
Expected: repo created, branch `main` pushed.

- [ ] **Step 2: Update memory**

Update `/Users/mw/.claude/projects/-Users-mw-workspace-repo-github-com-planx-lab/memory/project-plugin-discovery-protocol.md`:
- Mark **Plan 7 (csv connector) complete**.
- Record: `planx-plugin-csv` — first real multi-component Connector (csv Source + csv Sink), self-describing via `sdk.Serve(sdk.Plugin{ID:csv})`, ConfigSchema (path/batchRows + path/append), zero external deps (stdlib `encoding/csv`), pushed.
- Note: the multi-component Connector pattern (ADR-009) is now proven on a real connector. Remaining: mysql/llm connectors (need external deps — DB driver / API key).

---

## Out of scope (later)

- **mysql connector:** needs a MySQL driver (`github.com/go-sql-driver/mysql`) + a running DB for e2e. Source (CDC or batch SELECT) + Sink (INSERT).
- **llm connector:** needs an LLM API client + API key. Processor (transform batch via LLM) is the natural fit.
- **csv Processor component:** a csv connector with a third component (e.g. filter/transform rows) — YAGNI until needed.
- **Schema Beta types** (nested object/array/map) for csv config — the Alpha types (STRING/INTEGER/BOOLEAN) cover csv's needs.

---

## Self-Review notes

- **Spec coverage:** ADR-008 (self-describing, no manifest) ✓ Tasks 4,5; ADR-009 (multi-component Connector: csv has source+sink in one binary) ✓ Tasks 2,3,4; ADR-010 (ConfigSchema Alpha types on both components) ✓ Task 4.
- **Compile boundaries:** Task 1 (skeleton) → Task 2 (source pkg compiles+tests alone) → Task 3 (sink pkg compiles+tests alone) → Task 4 (main.go wires both, module builds) → Task 5 (whole-module green) → Task 6 (e2e smoke) → Task 7 (push). Each task produces working, testable software on its own.
- **Type consistency:** `Source` implements `sdk.SourceSPI` (`Init`/`ReadBatch`/`Close`); `Sink` implements `sdk.SinkSPI` (`Init`/`WriteBatch`/`Close`); both return `New() sdk.SourceSPI` / `sdk.SinkSPI` matching template-go + source-hello. Batch payload `[][]string` is consistent across source (returns) and sink (receives) — a csv→csv pipeline is type-coherent. `sdk.Schema(StringField(...), IntegerField(...))` + `Required()`/`WithDefault()`/`WithDescription()` match the confirmed SDK builder signatures.
- **TDD:** Tasks 2 + 3 each write the failing test file first, run to confirm FAIL, then implement, run to confirm PASS. 14 unit tests total (7 source + 7 sink).
- **EOF semantics:** Source returns `io.EOF` on exhausted file (mandatory for DAG SUCCEEDED) — tested by `TestSource_ReadBatch_ReturnsRowsThenEOF` + `TestSource_EmptyFile_ImmediateEOF`. The partial-batch-then-EOF-next-call behavior is implemented + tested.
