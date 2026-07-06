# Plugin Discovery Protocol — Plan 4: Plugins + E2E

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the three example plugins and the connector template onto the self-describing SDK (`sdk.Serve(sdk.Plugin{...})`), delete all `manifest.yaml`, and rewrite the two engine e2e tests onto the new protocol so the full chain (resolve → Discover → CreateSession → OpenStream/Process/WriteBatch → Ack) runs against real plugin binaries.

**Architecture:** Each plugin binary becomes self-describing: `cmd/plugin/main.go` calls `sdk.Serve(sdk.Plugin{ID, Components: [...]})` with one or more `sdk.ComponentSpec`s bound to the existing `sdk.*SPI` factories. Business logic (`internal/...`) is **unchanged** — the SDK preserved `sdk.SourceSPI/ProcessorSPI/SinkSPI`. `manifest.yaml` is deleted everywhere (ADR-008). The connector template collapses from three binaries (`cmd/{source,processor,sink}/`) to one multi-component binary. The engine e2e harness is rebuilt around a custom `capturingStarter` (implements the new `process.ProcessStarter.Start(ctx, pluginID)`), in-test `reg.Add(*pb.PluginDescriptor)`, and `model.Node{PluginID, ComponentID}` — no engine production-code changes.

**Tech Stack:** Go 1.25, `planx-sdk-go/sdk` (Plan 2 API), `planx-proto/gen/go/planx/plugin/v4`, `planx-engine` (Plan 3 API).

**After this plan:** every plugin module compiles + tests; `planx-engine` e2e compiles under `-tags e2e` and passes when the three plugin binaries are pre-built. The whole workspace is green end-to-end.

**ADRs implemented:** [008](../adr/008-plugin-discovery-protocol.md) (manifest eliminated, self-describing), [009](../adr/009-component-model.md) (component model), [010](../adr/010-config-schema.md) (ConfigSchema on source-hello).

**IMPORTANT — VCS:** The three example plugins currently have **no `.git`** (gitignored by the umbrella, same situation planx-sdk-go was in before Plan 2). Task 1 `git init`s each and captures a baseline; each migration is then a commit on top. `planx-plugin-template-go/` already has `.git`. `planx-engine/` is on `feat/dag-pipeline`. **Do NOT push** any repo — pushing is handled at plan completion after review. Remote URLs follow `git@github.com:planx-lab/<repo>.git`; if a remote/main is unreachable, git-init locally and note it (defer remote alignment).

**Key design decisions (locked):**

1. **Naming.** `Plugin.ID` = the repo/manifest name (`source-hello`, `processor-passthrough`, `sink-stdout`, `template`). `ComponentSpec.ID` = the single-kind short name (`source`/`processor`/`sink`) — matches the Plan 3 component_id convention and the engine e2e. A pipeline node references e.g. `plugin_id: source-hello, component_id: source`.
2. **Binary convention.** Per ADR-008 the engine spawns `plugins/<plugin-id>/plugin`. Each plugin module therefore builds a binary named `plugin` (`go build -o plugin ./cmd/plugin`); the e2e locates each repo's `plugin` binary.
3. **Business logic untouched.** Only `cmd/*/main.go` (and template-go's `internal/*`) change. No SDK SPI changes, no `internal/plugin/*` edits in the three examples.
4. **E2E does NOT use eager Discover.** The e2e builds `*pb.PluginDescriptor` literals and `reg.Add()`s them (deterministic, no process spawning at load). The pool uses a custom `capturingStarter` (stdout→sinkCounter) implementing the new `ProcessStarter` interface. This keeps `process.Manager.Start` (which hardcodes `os.Stdout`) unchanged.

---

## File Structure

### `planx-plugin-source-hello/`
| File | Status | Responsibility |
|------|--------|----------------|
| `cmd/plugin/main.go` | **Modify** | `sdk.ServeSource` → `sdk.Serve(sdk.Plugin{...})` with one SOURCE component + ConfigSchema |
| `internal/plugin/source.go` | Keep | Unchanged (`sdk.SourceSPI`) |
| `internal/plugin/source_test.go` | Keep | Unchanged |
| `manifest.yaml` | **Delete** | ADR-008 |
| `AI.md` | **Modify** | Update Serve API reference |
| `repo.lock` | **Modify** | Drop manifest constraint |

### `planx-plugin-processor-passthrough/`
| File | Status | Responsibility |
|------|--------|----------------|
| `cmd/plugin/main.go` | **Modify** | `sdk.ServeProcessor` → `sdk.Serve(sdk.Plugin{...})`, one PROCESSOR component |
| `internal/plugin/processor.go` | Keep | Unchanged |
| `internal/plugin/processor_test.go` | Keep | Unchanged |
| `manifest.yaml` | **Delete** | |
| `AI.md` | **Modify** | |
| `repo.lock` | **Modify** | |

### `planx-plugin-sink-stdout/`
| File | Status | Responsibility |
|------|--------|----------------|
| `cmd/plugin/main.go` | **Modify** | `sdk.ServeSink` → `sdk.Serve(sdk.Plugin{...})`, one SINK component |
| `internal/plugin/sink.go` | Keep | Unchanged (STDOUT write is pre-existing debt, out of scope) |
| `manifest.yaml` | **Delete** | |
| `AI.md` | **Modify** | |
| `repo.lock` | **Modify** | |

### `planx-plugin-template-go/`
| File | Status | Responsibility |
|------|--------|----------------|
| `cmd/plugin/main.go` | **Create** | Single binary, `sdk.Serve(sdk.Plugin{Components:[source,processor,sink]})` |
| `cmd/source/main.go` `cmd/processor/main.go` `cmd/sink/main.go` | **Delete** | Collapsed into one binary (direction A) |
| `internal/source/source.go` | **Rewrite** | Non-existent `spi.Source`/`Create/Start/Read/Ack/Stop` → `sdk.SourceSPI`/`Init/ReadBatch/Close` |
| `internal/processor/processor.go` | **Rewrite** | → `sdk.ProcessorSPI`/`Init/Process/Close` |
| `internal/sink/sink.go` | **Rewrite** | → `sdk.SinkSPI`/`Init/WriteBatch/Close` |
| `manifests/` | **Delete** (whole dir) | 3 yaml removed |
| `AI.md` | **Rewrite** | Connector rules → new protocol |
| `repo.lock` | **Modify** | ALLOWED DIRECTORIES: drop `manifests/`, `cmd/{source,processor,sink}/`; add `cmd/plugin/` |
| `README.md` | **Modify** | Update build/run to `go run ./cmd/plugin` |

### `planx-engine/` (e2e only — branch `feat/dag-pipeline`)
| File | Status | Responsibility |
|------|--------|----------------|
| `internal/pipeline/runtime/dag_e2e_test.go` | **Rewrite** | New harness: capturingStarter + reg.Add + PluginID/ComponentID |
| `internal/api/dag_api_e2e_test.go` | **Rewrite** | Same harness, api-level |

---

## Task 1: VCS bootstrap for the three example plugins

Each example plugin currently has no `.git`. Capture a baseline (current, non-compiling state) so the migration is a clean diff on top.

**Files:** none (VCS only).

- [ ] **Step 1: git-init + baseline each plugin**

For each of `planx-plugin-source-hello`, `planx-plugin-processor-passthrough`, `planx-plugin-sink-stdout` (paths under `/Users/mw/workspace/repo/github.com/planx-lab/`):

```bash
cd <plugin-repo>
git init -q
git add -A
git commit -q -m "chore: baseline before Plugin Discovery migration (Plan 4)"
```

- [ ] **Step 2: Best-effort remote alignment (optional, non-blocking)**

If the GitHub remote exists and is fetchable, align like Plan 2 did for sdk-go; otherwise skip and note it:

```bash
cd <plugin-repo>
git remote add origin git@github.com:planx-lab/<repo>.git 2>/dev/null || true
git fetch origin --depth=1 2>/dev/null && echo "remote aligned" || echo "no remote; local-only baseline"
```

Do NOT force anything. If `git fetch` fails (repo private/missing), the local baseline from Step 1 stands.

- [ ] **Step 3: Record baseline SHAs**

```bash
for p in planx-plugin-source-hello planx-plugin-processor-passthrough planx-plugin-sink-stdout; do
  echo "$p baseline: $(git -C /Users/mw/workspace/repo/github.com/planx-lab/$p rev-parse --short HEAD)"
done
```

- [ ] **Step 4: No commit (VCS task)**

This task produces no code change; the baseline commits are the output.

---

## Task 2: source-hello — self-describing SOURCE plugin

**Files:**
- Modify: `planx-plugin-source-hello/cmd/plugin/main.go`
- Delete: `planx-plugin-source-hello/manifest.yaml`
- Modify: `planx-plugin-source-hello/AI.md`, `repo.lock`

- [ ] **Step 1: Rewrite `cmd/plugin/main.go`**

```go
package main

import (
	"github.com/planx-lab/planx-plugin-source-hello/internal/plugin"
	"github.com/planx-lab/planx-sdk-go/sdk"
)

func main() {
	sdk.Serve(sdk.Plugin{
		ID:          "source-hello",
		Version:     "1.0.0",
		DisplayName: "Hello Source",
		Description: "Acceptance Test Source Plugin",
		Summary:     "Emits a configurable message a configurable number of times, then EOF.",
		Components: []sdk.ComponentSpec{{
			ID:          "source",
			Kind:        sdk.KindSource,
			DisplayName: "Hello Source",
			Source:      plugin.New,
			ConfigSchema: sdk.Schema(
				sdk.StringField("message", sdk.WithDefault(sdk.StringValue("Hello Planx 4.0"))),
				sdk.IntegerField("count", sdk.WithDefault(sdk.IntValue(3))),
			),
		}},
	})
}
```

- [ ] **Step 2: Delete manifest**

```bash
cd planx-plugin-source-hello
rm manifest.yaml
```

- [ ] **Step 3: Update AI.md + repo.lock**

In `AI.md`, replace any `sdk.ServeSource` / manifest reference with: *"main.go calls `sdk.Serve(sdk.Plugin{...})` with one SOURCE component (`source`); identity is self-declared, no manifest.yaml (ADR-008)."* In `repo.lock`, remove manifest-related constraints.

- [ ] **Step 4: Verify build + tests**

```bash
cd planx-plugin-source-hello
go build -o plugin ./cmd/plugin && echo "build ok"
go test ./...
```
Expected: build produces `./plugin`; `internal/plugin` tests PASS (unchanged). Confirm `./plugin` runs and prints a handshake then blocks: `timeout 2 ./plugin 2>&1 | head -1` (expect a JSON handshake line, then timeout-kill — exit 124 is fine).

- [ ] **Step 5: Commit**

```bash
cd planx-plugin-source-hello
git add -A
git commit -m "feat: self-describing SOURCE plugin via sdk.Serve (ADR-008/009/010)

main.go declares Plugin{source-hello} with one SOURCE component (ConfigSchema
for message/count). manifest.yaml deleted — the binary describes itself."
```

---

## Task 3: processor-passthrough — self-describing PROCESSOR plugin

**Files:**
- Modify: `planx-plugin-processor-passthrough/cmd/plugin/main.go`
- Delete: `planx-plugin-processor-passthrough/manifest.yaml`
- Modify: `AI.md`, `repo.lock`

- [ ] **Step 1: Rewrite `cmd/plugin/main.go`**

```go
package main

import (
	"github.com/planx-lab/planx-plugin-processor-passthrough/internal/plugin"
	"github.com/planx-lab/planx-sdk-go/sdk"
)

func main() {
	sdk.Serve(sdk.Plugin{
		ID:          "processor-passthrough",
		Version:     "1.0.0",
		DisplayName: "Passthrough Processor",
		Description: "Passthrough processor for testing and demonstration",
		Summary:     "Returns each batch unchanged (1:1).",
		Components: []sdk.ComponentSpec{{
			ID:          "processor",
			Kind:        sdk.KindProcessor,
			DisplayName: "Passthrough",
			Processor:   plugin.New,
		}},
	})
}
```

- [ ] **Step 2: Delete manifest; Step 3: update AI.md/repo.lock** (same pattern as Task 2).

- [ ] **Step 4: Verify**

```bash
cd planx-plugin-processor-passthrough
go build -o plugin ./cmd/plugin && go test ./...
```
Expected: build + tests PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: self-describing PROCESSOR plugin via sdk.Serve (ADR-008/009)"
```

---

## Task 4: sink-stdout — self-describing SINK plugin

**Files:**
- Modify: `planx-plugin-sink-stdout/cmd/plugin/main.go`
- Delete: `planx-plugin-sink-stdout/manifest.yaml`
- Modify: `AI.md`, `repo.lock`

- [ ] **Step 1: Rewrite `cmd/plugin/main.go`**

```go
package main

import (
	"github.com/planx-lab/planx-plugin-sink-stdout/internal/plugin"
	"github.com/planx-lab/planx-sdk-go/sdk"
)

func main() {
	sdk.Serve(sdk.Plugin{
		ID:          "sink-stdout",
		Version:     "1.0.0",
		DisplayName: "Stdout Sink",
		Description: "Acceptance Test Sink (Stdout)",
		Summary:     "Writes each batch to stdout (test/demonstration only).",
		Components: []sdk.ComponentSpec{{
			ID:          "sink",
			Kind:        sdk.KindSink,
			DisplayName: "Stdout Sink",
			Sink:        plugin.New,
		}},
	})
}
```

> **Note (pre-existing debt, do NOT fix here):** `internal/plugin/sink.go` writes to STDOUT via `fmt.Printf`, which the plugin's own AI.md discourages. That predates this plan; surgical scope = migrate only.

- [ ] **Step 2: Delete manifest; Step 3: update AI.md/repo.lock.**

- [ ] **Step 4: Verify**

```bash
cd planx-plugin-sink-stdout
go build -o plugin ./cmd/plugin && go vet ./...
```
Expected: build clean (no tests in this module — that's pre-existing).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: self-describing SINK plugin via sdk.Serve (ADR-008/009)"
```

---

## Task 5: template-go — single-binary multi-component connector (direction A)

The template references a non-existent `planx-sdk-go/spi` package and a wrong SPI method set. Rewrite it as the canonical multi-component connector: one binary, three components, real `sdk.*SPI`.

**Files:**
- Create: `planx-plugin-template-go/cmd/plugin/main.go`
- Delete: `cmd/source/main.go`, `cmd/processor/main.go`, `cmd/sink/main.go`
- Rewrite: `internal/source/source.go`, `internal/processor/processor.go`, `internal/sink/sink.go`
- Delete: `manifests/` (whole directory)
- Modify: `AI.md`, `repo.lock`, `README.md`

- [ ] **Step 1: Rewrite the three SPI implementations**

`internal/source/source.go`:
```go
package source

import (
	"context"
	"io"

	"github.com/planx-lab/planx-sdk-go/sdk"
)

// Source is a minimal SOURCE component template. Replace ReadBatch with real logic.
type Source struct{}

func New() sdk.SourceSPI { return &Source{} }

func (s *Source) Init(_ context.Context, _ []byte) error { return nil }

// ReadBatch returns one batch then EOF. Replace with a real read loop.
func (s *Source) ReadBatch() (sdk.Batch, error) { return nil, io.EOF }

func (s *Source) Close() error { return nil }
```

`internal/processor/processor.go`:
```go
package processor

import (
	"context"

	"github.com/planx-lab/planx-sdk-go/sdk"
)

// Processor is a minimal PROCESSOR component template (1:1 passthrough).
type Processor struct{}

func New() sdk.ProcessorSPI { return &Processor{} }

func (p *Processor) Init(_ context.Context, _ []byte) error { return nil }

func (p *Processor) Process(batch sdk.Batch) (sdk.Batch, error) { return batch, nil }

func (p *Processor) Close() error { return nil }
```

`internal/sink/sink.go`:
```go
package sink

import (
	"context"
	"fmt"

	"github.com/planx-lab/planx-sdk-go/sdk"
)

// Sink is a minimal SINK component template. Replace WriteBatch with real logic.
type Sink struct{}

func New() sdk.SinkSPI { return &Sink{} }

func (s *Sink) Init(_ context.Context, _ []byte) error { return nil }

func (s *Sink) WriteBatch(batch sdk.Batch) error {
	fmt.Printf("[SINK] template received: %v\n", batch)
	return nil
}

func (s *Sink) Close() error { return nil }
```

- [ ] **Step 2: Create the single `cmd/plugin/main.go`**

```go
package main

import (
	"github.com/planx-lab/planx-plugin-template-go/internal/processor"
	"github.com/planx-lab/planx-plugin-template-go/internal/sink"
	"github.com/planx-lab/planx-plugin-template-go/internal/source"
	"github.com/planx-lab/planx-sdk-go/sdk"
)

func main() {
	sdk.Serve(sdk.Plugin{
		ID:          "template",
		Version:     "1.0.0",
		DisplayName: "Connector Template",
		Description: "Reference multi-component connector (source + processor + sink).",
		Components: []sdk.ComponentSpec{
			{ID: "source", Kind: sdk.KindSource, DisplayName: "Template Source", Source: source.New},
			{ID: "processor", Kind: sdk.KindProcessor, DisplayName: "Template Processor", Processor: processor.New},
			{ID: "sink", Kind: sdk.KindSink, DisplayName: "Template Sink", Sink: sink.New},
		},
	})
}
```

- [ ] **Step 3: Delete the old three cmds + manifests**

```bash
cd planx-plugin-template-go
rm -rf cmd/source cmd/processor cmd/sink manifests
```

- [ ] **Step 4: Update AI.md, repo.lock, README**

- `AI.md`: rewrite the Connector rules to the new protocol — one binary (`cmd/plugin/main.go`) declares `sdk.Serve(sdk.Plugin{Components:[...]})`; multiple components allowed; `internal/{source,processor,sink}/` each implement `sdk.*SPI`; **no manifest.yaml** (ADR-008).
- `repo.lock`: ALLOWED DIRECTORIES — remove `manifests/` and `cmd/{source,processor,sink}/`, ensure `cmd/plugin/` and `internal/source/`, `internal/processor/`, `internal/sink/` are allowed.
- `README.md`: build/run command becomes `go build -o plugin ./cmd/plugin` / `go run ./cmd/plugin`; note it's a multi-component example.

- [ ] **Step 5: Verify build + run**

```bash
cd planx-plugin-template-go
go build -o plugin ./cmd/plugin && go vet ./...
timeout 2 ./plugin 2>&1 | head -1
```
Expected: build clean; `./plugin` prints a handshake JSON line then blocks (timeout exit 124 OK).

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: single-binary multi-component connector template (ADR-008/009)

Collapse cmd/{source,processor,sink}/ into one cmd/plugin/main.go declaring
three sdk.ComponentSpecs. Rewrite internal/{source,processor,sink}/ onto the
real sdk.*SPI (the old spi-package signatures never existed in the SDK).
Delete manifests/."
```

---

## Task 6: Engine e2e rewrite — new harness

Rewrite both e2e tests onto the new protocol. The harness: build `*pb.PluginDescriptor` literals + `reg.Add`; a custom `capturingStarter` (implements `process.ProcessStarter.Start(ctx, pluginID)`) spawns each plugin binary by id and routes stdout into a `sinkCounter`; `model.Node` uses `PluginID`+`ComponentID`.

**Files:**
- Rewrite: `planx-engine/internal/pipeline/runtime/dag_e2e_test.go`
- Rewrite: `planx-engine/internal/api/dag_api_e2e_test.go`

> **Working dir:** `planx-engine/` (branch `feat/dag-pipeline`, HEAD is `2bd92ec`). Build the three plugin binaries FIRST (`go build -o plugin ./cmd/plugin` in each plugin repo) if you want the tests to actually run; otherwise they `t.Skip` when binaries are missing.

- [ ] **Step 1: Rewrite `dag_e2e_test.go`**

Replace the `capturingStarter` + `newE2ERuntime` + helpers with the new-protocol versions below. Keep the three `TestE2E_*RealPlugins` test bodies (they call `newE2ERuntime` + `runUntilSinkWrites`); only the harness changes.

```go
//go:build e2e

// Stage 5C-4 / Plan 4: real-plugin-process E2E on the Plugin Discovery Protocol.
// Exercises the full chain through real gRPC plugin processes (handshake,
// SessionService.CreateSession, SourceService.OpenStream, ProcessorService.Process,
// SinkService.WriteBatch, SessionService.Ack) for three topologies.
// Skipped unless built with -tags=e2e AND the three plugin binaries are pre-built
// (run `go build -o plugin ./cmd/plugin` in each planx-plugin-* repo).
//
//	go test -tags=e2e -run TestE2E ./internal/pipeline/runtime/

package runtime

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
	"testing"
	"time"

	"github.com/planx-lab/planx-engine/internal/pipeline/model"
	pluginmodel "github.com/planx-lab/planx-engine/internal/plugin/model"
	"github.com/planx-lab/planx-engine/internal/plugin/process"
	"github.com/planx-lab/planx-engine/internal/plugin/registry"
	pb "github.com/planx-lab/planx-proto/gen/go/planx/plugin/v4"
)

// sinkCounter counts "[SINK]" markers emitted by the sink-stdout plugin process.
type sinkCounter struct {
	mu    sync.Mutex
	count int
	buf   bytes.Buffer
}

func (c *sinkCounter) Write(p []byte) (int, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.count += bytes.Count(p, []byte("[SINK]"))
	c.buf.Write(p)
	return len(p), nil
}
func (c *sinkCounter) Count() int { c.mu.Lock(); defer c.mu.Unlock(); return c.count }
func (c *sinkCounter) Contains(sub string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return bytes.Contains(c.buf.Bytes(), []byte(sub))
}

// capturingStarter implements process.ProcessStarter: it spawns the real plugin
// binary for pluginID, routing stdout into a shared sinkCounter. Handshake logic
// mirrors process.Manager.Start (plugins write planx.handshake then serve gRPC).
type capturingStarter struct {
	out   *sinkCounter
	paths map[string]string // pluginID -> binary path
}

func (s *capturingStarter) Start(_ context.Context, pluginID string) (*process.PluginInstance, error) {
	binaryPath, ok := s.paths[pluginID]
	if !ok {
		return nil, fmt.Errorf("capturingStarter: unknown plugin %q", pluginID)
	}
	dir := filepath.Dir(binaryPath)
	handshakePath := filepath.Join(dir, "planx.handshake")
	_ = os.Remove(handshakePath)

	cmd := exec.Command(binaryPath)
	cmd.Dir = dir
	cmd.Stdout = s.out
	cmd.Stderr = io.Discard
	if err := cmd.Start(); err != nil {
		return nil, err
	}

	timeout := time.After(10 * time.Second)
	ticker := time.NewTicker(50 * time.Millisecond)
	defer ticker.Stop()

	var hs struct {
		Protocol string `json:"protocol"`
		Address  string `json:"address"`
	}
	for {
		select {
		case <-timeout:
			_ = cmd.Process.Kill()
			_ = cmd.Wait()
			return nil, fmt.Errorf("timeout waiting for plugin %s handshake", pluginID)
		case <-ticker.C:
			data, err := os.ReadFile(handshakePath)
			if err == nil {
				if err := json.Unmarshal(data, &hs); err != nil {
					_ = cmd.Process.Kill()
					_ = cmd.Wait()
					return nil, fmt.Errorf("invalid handshake for %s: %w", pluginID, err)
				}
				return &process.PluginInstance{
					ID:      pluginID,
					Cmd:     cmd,
					Address: hs.Address,
					State:   process.InstanceRunning,
				}, nil
			}
		}
	}
}

// pluginBinary resolves <labRoot>/planx-plugin-<name>/plugin and skips the test
// if it isn't built.
func pluginBinary(t *testing.T, name string) string {
	t.Helper()
	_, thisFile, _, _ := runtime.Caller(0) // .../planx-engine/internal/pipeline/runtime/dag_e2e_test.go
	labRoot := filepath.Join(filepath.Dir(thisFile), "..", "..", "..", "..")
	bin := filepath.Join(labRoot, "planx-plugin-"+name, "plugin")
	if _, err := os.Stat(bin); err != nil {
		t.Skipf("plugin binary not built: %s (run `go build -o plugin ./cmd/plugin` in planx-plugin-%s): %v", bin, name, err)
	}
	return bin
}

// descriptors the e2e asserts against. Component ids follow the Plan 3 convention.
func e2eDescriptors() map[string]*pb.PluginDescriptor {
	return map[string]*pb.PluginDescriptor{
		"source-hello":           {Id: "source-hello", RuntimeVersion: "v4", Components: []*pb.ComponentDescriptor{{Id: "source", Kind: pb.ComponentKind_COMPONENT_KIND_SOURCE}}},
		"processor-passthrough": {Id: "processor-passthrough", RuntimeVersion: "v4", Components: []*pb.ComponentDescriptor{{Id: "processor", Kind: pb.ComponentKind_COMPONENT_KIND_PROCESSOR}}},
		"sink-stdout":           {Id: "sink-stdout", RuntimeVersion: "v4", Components: []*pb.ComponentDescriptor{{Id: "sink", Kind: pb.ComponentKind_COMPONENT_KIND_SINK}}},
	}
}

func newE2ERuntime(t *testing.T, topology string) (*Runtime, *sinkCounter) {
	t.Helper()
	paths := map[string]string{
		"source-hello":           pluginBinary(t, "source-hello"),
		"processor-passthrough": pluginBinary(t, "processor-passthrough"),
		"sink-stdout":           pluginBinary(t, "sink-stdout"),
	}

	reg := registry.NewRegistry()
	for _, d := range e2eDescriptors() {
		reg.Add(d)
	}

	sc := &sinkCounter{}
	pool := process.NewProcessPool(&capturingStarter{out: sc, paths: paths})

	srcCfg, _ := json.Marshal(map[string]string{"message": topology})
	src := &model.Node{ID: "source", PluginID: "source-hello", ComponentID: "source", PluginType: pluginmodel.PluginSource, Config: srcCfg}
	sink := &model.Node{ID: "sink", PluginID: "sink-stdout", ComponentID: "sink", PluginType: pluginmodel.PluginSink}
	proc := func(id string) *model.Node {
		return &model.Node{ID: id, PluginID: "processor-passthrough", ComponentID: "processor", PluginType: pluginmodel.PluginProcessor}
	}

	var nodes map[string]*model.Node
	var edges []*model.Edge
	switch topology {
	case "linear":
		nodes = map[string]*model.Node{"source": src, "proc": proc("proc"), "sink": sink}
		edges = []*model.Edge{{From: "source", To: "proc"}, {From: "proc", To: "sink"}}
	case "broadcast-merge":
		nodes = map[string]*model.Node{"source": src, "p1": proc("p1"), "p2": proc("p2"), "sink": sink}
		edges = []*model.Edge{{From: "source", To: "p1"}, {From: "source", To: "p2"}, {From: "p1", To: "sink"}, {From: "p2", To: "sink"}}
	case "diamond":
		nodes = map[string]*model.Node{"source": src, "p1": proc("p1"), "p2": proc("p2"), "merge": proc("merge"), "sink": sink}
		edges = []*model.Edge{{From: "source", To: "p1"}, {From: "source", To: "p2"}, {From: "p1", To: "merge"}, {From: "p2", To: "merge"}, {From: "merge", To: "sink"}}
	default:
		t.Fatalf("unknown topology %q", topology)
	}

	pipeline := &model.Pipeline{ID: "e2e-" + topology, Nodes: nodes, Edges: edges}
	rt := New(pipeline, "exec-e2e", "tenant-e2e", reg, pool)
	return rt, sc
}

func runUntilSinkWrites(t *testing.T, rt *Runtime, sc *sinkCounter, want int) {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- rt.Start(ctx, nil) }()

	deadline := time.After(15 * time.Second)
	ticker := time.NewTicker(10 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case err := <-done:
			cancel()
			t.Fatalf("Start returned before %d sink writes (got %d): %v", want, sc.Count(), err)
		case <-deadline:
			cancel()
			t.Fatalf("timed out waiting for %d sink writes (got %d)", want, sc.Count())
		case <-ticker.C:
			if sc.Count() >= want {
				cancel()
				select {
				case <-done:
				case <-time.After(10 * time.Second):
					t.Fatal("Start did not return after cancel (hang)")
				}
				return
			}
		}
	}
}

func TestE2E_LinearRealPlugins(t *testing.T) {
	rt, sc := newE2ERuntime(t, "linear")
	runUntilSinkWrites(t, rt, sc, 3)
	if !sc.Contains("linear") {
		t.Error("sink output missing the source message; data did not flow end-to-end")
	}
}

func TestE2E_BroadcastMergeRealPlugins(t *testing.T) {
	rt, sc := newE2ERuntime(t, "broadcast-merge")
	runUntilSinkWrites(t, rt, sc, 3)
	if !sc.Contains("broadcast-merge") {
		t.Error("sink output missing the source message")
	}
}

func TestE2E_DiamondRealPlugins(t *testing.T) {
	rt, sc := newE2ERuntime(t, "diamond")
	runUntilSinkWrites(t, rt, sc, 3)
	if !sc.Contains("diamond") {
		t.Error("sink output missing the source message")
	}
}
```

- [ ] **Step 2: Rewrite `dag_api_e2e_test.go`** with the same harness adaptation

Read the current `internal/api/dag_api_e2e_test.go`. It goes one level higher (HTTP API → coordinator → runtime). Apply the same transformations:
- Replace its `e2eCapturingStarter.Start(desc)` with the new `Start(_ context.Context, pluginID string)` signature, spawning from a `paths map[string]string` and routing stdout to its sink observer (mirror Task 6 Step 1's `capturingStarter`).
- Replace `reg.LoadAll(dir)` with `reg.Add` of `e2eDescriptors()`-style literals (or a shared helper).
- Replace `model.Node{... PluginName: ...}` with `{PluginID, ComponentID, PluginType}`.
- Keep the test bodies (the HTTP request + sink-write assertion) unchanged in intent.

If `dag_api_e2e_test.go` shares helpers with `dag_e2e_test.go` across packages (it can't — different packages), each file owns its own copy.

- [ ] **Step 3: Verify e2e compiles under -tags e2e**

```bash
cd planx-engine
go vet -tags e2e ./... 2>&1 | head
```
Expected: clean (no compile errors). This is the gate that was broken after Plan 3.

- [ ] **Step 4: (If binaries built) run the e2e**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab
for p in planx-plugin-source-hello planx-plugin-processor-passthrough planx-plugin-sink-stdout; do
  (cd "$p" && go build -o plugin ./cmd/plugin) || echo "build $p failed"
done
cd planx-engine
go test -tags=e2e -run TestE2E ./internal/pipeline/runtime/ -v 2>&1 | tail -20
```
Expected: 3 tests PASS (linear/broadcast-merge/diamond). If plugin builds fail (e.g. SDK replace not resolved), fix the build first. If a test fails, debug with `superpowers:systematic-debugging` — do not weaken assertions.

- [ ] **Step 5: Confirm default (non-e2e) still green**

```bash
cd planx-engine
go build ./... && go test ./... && go vet ./...
```
Expected: all green (e2e files excluded by build tag).

- [ ] **Step 6: Commit**

```bash
cd planx-engine
git add internal/pipeline/runtime/dag_e2e_test.go internal/api/dag_api_e2e_test.go
git commit -m "test(e2e): rewrite real-plugin e2e on Plugin Discovery Protocol

New harness: capturingStarter implements ProcessStarter.Start(ctx,pluginID)
(spawn by id, stdout->sinkCounter), reg.Add with literal descriptors, model.Node
uses PluginID+ComponentID. No engine production-code changes. Fixes the
-tags e2e compile gate broken since Plan 3."
```

---

## Task 7: Ecosystem verification + finalize

**Files:** none (verification + memory).

- [ ] **Step 1: Every plugin module builds + tests**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab
for p in planx-plugin-source-hello planx-plugin-processor-passthrough planx-plugin-sink-stdout planx-plugin-template-go; do
  echo "=== $p ==="
  (cd "$p" && go build ./... && go test ./... && go vet ./...) || echo "FAIL $p"
done
```
Expected: all four green.

- [ ] **Step 2: No manifest.yaml anywhere**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab
find planx-plugin-* -name 'manifest*.yaml' -o -name 'manifests' -type d 2>/dev/null || echo "no manifests"
```
Expected: `no manifests`.

- [ ] **Step 3: No stale SDK references**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab
grep -rn "ServeSource\|ServeProcessor\|ServeSink\|planx-sdk-go/spi" planx-plugin-* --include='*.go' || echo "clean"
```
Expected: `clean`.

- [ ] **Step 4: Engine default + e2e-tagged both green**

```bash
cd planx-engine
go build ./... && go test ./... && go vet ./...
go vet -tags e2e ./...
```
Expected: all green.

- [ ] **Step 5: Update memory**

Update `project-plugin-discovery-protocol.md`: mark **Plan 4 complete**; note all four plugins self-describe via `sdk.Serve(sdk.Plugin{...})`, manifest eliminated, template-go is single-binary multi-component, engine e2e rewritten (new harness) and `-tags e2e` green; record each repo's HEAD SHA + that none are pushed. Remaining: Plan 5 (Designer), Plan 7 (real connectors). Also note the tracked debt: `sink-stdout` STDOUT write, ADR-008 `Health()` consumer.

---

## Out of scope (later plans)

- **Plan 5 (Designer):** component palette + schema-driven config form + `ValidateConfig` via the engine endpoint.
- **Plan 7:** real connectors (mysql/csv/llm).
- **Tracked debt (not blocking):** `sink-stdout` writes to STDOUT (pre-existing); ADR-008 `Health()` RPC consumer on engine side (deferred to Plan 5/7).

---

## Self-Review notes

- **Spec coverage:** ADR-008 (manifest gone, self-describing) ✓ all plugin tasks; ADR-009 (component model) ✓ template-go multi-component + component_id convention; ADR-010 (ConfigSchema) ✓ source-hello; Plan 3 review's e2e deferral ✓ Task 6.
- **Compile boundaries:** Tasks 2–5 are independent plugin modules (each builds/tests alone); Task 6 (engine e2e) depends on the plugin binaries existing (it `t.Skip`s if not). Task 1 (VCS) is a prerequisite for committing 2–4.
- **Type consistency:** `capturingStarter.Start(_ context.Context, pluginID string)` matches `process.ProcessStarter` (Plan 3 Task 2); `model.Node{PluginID, ComponentID}` matches Plan 3 Task 1; `reg.Add(*pb.PluginDescriptor)` matches Plan 3 Task 3; component ids `source`/`processor`/`sink` match the Plan 3 convention.
