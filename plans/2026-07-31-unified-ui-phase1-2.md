# Unified UI — Phase 1+2 Implementation Plan (apiVersion + /api migration)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Correct the protocol version to `planx/v4` (domain-agnostic) and migrate the engine API under `/api/*`, so the Designer (which already calls `/api/...`) talks to the engine correctly — the foundation for the single-binary embedded UI.

**Architecture:** Phase 1 centralizes the `apiVersion` string as a constant in each repo and changes its value from `planx.io/v4` → `planx/v4`. Phase 2 re-prefixes the engine's HTTP routes under `/api`. Each phase is independently shippable. This plan covers Phases 1 and 2 only (the core, low-risk slices); embedding (Phase 4), build wiring (5), admin archive (6), and UX layer (7) are separate follow-on plans.

**Tech Stack:** Go (engine), TypeScript/React/Vite (designer), Markdown (spec). Repos are independent modules under `planx-lab/`.

**Reference spec:** `planx-spec/unified-ui-design.md` §3.3 (apiVersion) and §3.2 (routing).

---

## Scope note (read first)

- This plan touches **three repos**: `planx-engine`, `planx-designer`, `planx-spec`. Each task states which repo (`cd` into it).
- The repos are **independent git repos**. Commit per-repo, do not cross-repo commit.
- Frozen models (`PipelineSpec`) are NOT modified in shape — only the `apiVersion` *value* changes. No struct field is added/removed/renamed.
- The validator stays **strict** (requires exactly `planx/v4`). Only the value changes, not the strictness.

## File map

**`planx-engine` (Go):**
- Modify `internal/pipeline/spec/spec.go` — add exported `APIVersion` constant.
- Modify `internal/pipeline/spec/validate_dag.go:20-21` — use the constant.
- Modify test fixtures: `spec_test.go`, `validate_dag_test.go`, `resolver/resolver_test.go`, `api/coordinator_test.go`, `api/dag_api_e2e_test.go` — replace literal with constant.
- Modify `internal/api/server.go:40-64` — re-prefix routes under `/api`.
- Modify `internal/api/dashboard.go` — keep `/` and `/dashboard` (SPA), unchanged in behavior.

**`planx-designer` (TS):**
- Modify `src/types/pipeline.ts:21` — add `API_VERSION` constant, use it.
- Modify `src/lib/pipeline.ts:28` — use constant.
- Modify `src/lib/validation.ts:13` — use constant.
- Modify `src/lib/pipeline.test.ts:44` — assert against constant.
- Modify `vite.config.ts` — change proxy `rewrite` (no longer strips `/api`).

**`planx-spec` (Markdown):**
- Modify `planx-spec.md:39`, `dag-spec.md:29,67`, `dag-validation.md:44-45`, `dag-designer.md:254`.

---

## Task 1: Add the `APIVersion` constant in the engine (TDD)

**Repo:** `planx-engine`
**Files:**
- Modify: `internal/pipeline/spec/spec.go` (add constant at package level, above the `PipelineSpec` type)
- Test: `internal/pipeline/spec/spec_test.go` (existing test will anchor the value)

- [ ] **Step 1: Write a failing test for the constant**

Add to `internal/pipeline/spec/spec_test.go` (new test function, place after the existing imports):

```go
func TestAPIVersionConstant(t *testing.T) {
	// The protocol version is domain-agnostic (planx/v4), not tied to a
	// domain we don't own. Centralized so a future v5 is a one-line change.
	if APIVersion != "planx/v4" {
		t.Errorf("APIVersion = %q, want %q", APIVersion, "planx/v4")
	}
}
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd planx-engine && go test ./internal/pipeline/spec/ -run TestAPIVersionConstant -v`
Expected: FAIL — `undefined: APIVersion`.

- [ ] **Step 3: Add the constant**

In `internal/pipeline/spec/spec.go`, insert above the `PipelineSpec` type declaration (after `package spec` and any existing imports):

```go
// APIVersion is the canonical protocol version for Planx pipeline specs.
// Domain-agnostic (planx/v4), forward-compatible to planx/v5. Centralized
// here so a version bump is a one-line change. See unified-ui-design.md §3.3.
const APIVersion = "planx/v4"
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd planx-engine && go test ./internal/pipeline/spec/ -run TestAPIVersionConstant -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd planx-engine
git add internal/pipeline/spec/spec.go internal/pipeline/spec/spec_test.go
git commit -m "feat(spec): add APIVersion constant (planx/v4)"
```

---

## Task 2: Validator uses the constant

**Repo:** `planx-engine`
**Files:**
- Modify: `internal/pipeline/spec/validate_dag.go:20-21`

- [ ] **Step 1: Update the validator**

In `internal/pipeline/spec/validate_dag.go`, replace lines 20-21:

```go
	// V-002 apiVersion
	if s.ApiVersion != APIVersion {
		return fmt.Errorf("apiVersion must be %s, got %q", APIVersion, s.ApiVersion)
	}
```

- [ ] **Step 2: Update the validator test that checks the error wording**

In `internal/pipeline/spec/validate_dag_test.go:38`, the test asserts the error message contains `"apiVersion must be planx.io/v4"`. Update it:

```go
		{"bad apiVersion", func(s *PipelineSpec) { s.ApiVersion = "v3" }, "apiVersion must be planx/v4"},
```

- [ ] **Step 3: Run the spec package tests**

Run: `cd planx-engine && go test ./internal/pipeline/spec/ -v`
Expected: PASS (all tests). The validator now requires `planx/v4`; existing fixtures still using the literal `"planx.io/v4"` will FAIL — that is expected and fixed in Task 3.

- [ ] **Step 4: Commit**

```bash
cd planx-engine
git add internal/pipeline/spec/validate_dag.go internal/pipeline/spec/validate_dag_test.go
git commit -m "refactor(spec): validator uses APIVersion constant (planx/v4)"
```

---

## Task 3: Sweep engine test fixtures to the constant

**Repo:** `planx-engine`
**Files:** `internal/pipeline/spec/spec_test.go`, `validate_dag_test.go`, `internal/pipeline/resolver/resolver_test.go`, `internal/api/coordinator_test.go`, `internal/api/dag_api_e2e_test.go`

These fixtures currently hardcode `"planx.io/v4"`. Replace each with `spec.APIVersion` (for Go literal sites) or the literal `"planx/v4"` (for YAML/JSON string fixtures in test data).

- [ ] **Step 1: Replace Go-literal sites with the constant**

In each file below, replace `ApiVersion: "planx.io/v4"` → `ApiVersion: spec.APIVersion` (add `"github.com/planx-lab/planx-engine/internal/pipeline/spec"` import if missing). The constant is in package `spec`; from another package reference it as `spec.APIVersion`.

Files (Go struct-literal sites):
- `internal/pipeline/spec/validate_dag_test.go:11,107,132` — these are IN package `spec`, so use the unqualified `APIVersion`.
- `internal/pipeline/resolver/resolver_test.go:34` — use `spec.APIVersion`.
- `internal/api/coordinator_test.go:28,92,131,173,218,229,274,329` — use `spec.APIVersion`.
- `internal/api/dag_api_e2e_test.go:149` — use `spec.APIVersion`.

- [ ] **Step 2: Replace YAML/JSON string-fixture sites with the literal**

In `internal/pipeline/spec/spec_test.go`, the fixtures are raw YAML/JSON strings (lines 12, 63, 84). These cannot reference a Go constant, so replace the string value `"planx.io/v4"` → `"planx/v4"`:
- Line 12: `apiVersion: planx.io/v4` → `apiVersion: planx/v4`
- Line 63: `apiVersion: planx.io/v4` → `apiVersion: planx/v4`
- Line 84: `"apiVersion": "planx.io/v4"` → `"apiVersion": "planx/v4"`
- Lines 43, 99: the assertions `s.ApiVersion != "planx.io/v4"` → `s.ApiVersion != APIVersion` (these are in package `spec`, use unqualified).

- [ ] **Step 3: Verify zero remaining `planx.io/v4` literals in the engine**

Run: `cd planx-engine && grep -rn "planx.io/v4" --include="*.go" .`
Expected: no output (zero matches).

- [ ] **Step 4: Run the full engine test suite**

Run: `cd planx-engine && go test -race -count=1 ./...`
Expected: PASS — all packages.

- [ ] **Step 5: Commit**

```bash
cd planx-engine
git add internal/pipeline/spec/spec_test.go internal/pipeline/spec/validate_dag_test.go internal/pipeline/resolver/resolver_test.go internal/api/coordinator_test.go internal/api/dag_api_e2e_test.go
git commit -m "test(engine): sweep fixtures to APIVersion constant (planx/v4)"
```

---

## Task 4: Designer apiVersion → `planx/v4` (constant)

**Repo:** `planx-designer`
**Files:** `src/types/pipeline.ts:21`, `src/lib/pipeline.ts:28`, `src/lib/validation.ts:13`, `src/lib/pipeline.test.ts:44`

- [ ] **Step 1: Add the constant**

In `src/types/pipeline.ts`, add an exported constant near the top (after imports, before/above the type that uses it):

```ts
/** Canonical protocol version. Domain-agnostic (planx/v4), forward-compatible
 *  to planx/v5. Centralized so a version bump is a one-line change.
 *  See planx-spec/unified-ui-design.md §3.3. */
export const API_VERSION = 'planx/v4';
```

Then change the type default at line 21 from `apiVersion: 'planx.io/v4';` → `apiVersion: typeof API_VERSION;` (or keep the literal type but reference the value). Simplest: `apiVersion: 'planx/v4';` for the type, and use `API_VERSION` for the value in `buildSpec`.

- [ ] **Step 2: Use the constant in buildSpec**

In `src/lib/pipeline.ts:28`, replace `apiVersion: 'planx.io/v4',` → `apiVersion: API_VERSION,` (import `API_VERSION` from `@/types/pipeline`).

- [ ] **Step 3: Use the constant in validation**

In `src/lib/validation.ts:13`, replace:
```ts
  if (spec.apiVersion !== 'planx.io/v4') errors.push('apiVersion must be planx.io/v4.');
```
with:
```ts
  if (spec.apiVersion !== API_VERSION) errors.push(`apiVersion must be ${API_VERSION}.`);
```
(import `API_VERSION` from `@/types/pipeline`).

- [ ] **Step 4: Update the test assertion**

In `src/lib/pipeline.test.ts:44`, replace `expect(spec.apiVersion).toBe('planx.io/v4');` → `expect(spec.apiVersion).toBe(API_VERSION);` (import `API_VERSION`).

- [ ] **Step 5: Verify zero remaining `planx.io/v4` in designer src**

Run: `cd planx-designer && grep -rn "planx.io/v4" src/`
Expected: no output.

- [ ] **Step 6: Run designer tests + typecheck**

Run: `cd planx-designer && npm test && npx tsc -b`
Expected: tests PASS, tsc clean.

- [ ] **Step 7: Commit**

```bash
cd planx-designer
git add src/types/pipeline.ts src/lib/pipeline.ts src/lib/validation.ts src/lib/pipeline.test.ts
git commit -m "fix(designer): apiVersion planx.io/v4 -> planx/v4 (centralized)"
```

---

## Task 5: Spec docs apiVersion → `planx/v4`

**Repo:** `planx-spec`
**Files:** `planx-spec.md:39`, `dag-spec.md:29,67`, `dag-validation.md:44-45`, `dag-designer.md:254`

- [ ] **Step 1: Update the canonical rule**

In `planx-spec.md:39`, replace:
```
| `apiVersion` | string | YES | Must be `planx.io/v4` |
```
with:
```
| `apiVersion` | string | YES | Must be `planx/v4` |
```

- [ ] **Step 2: Update dag-spec.md examples + table**

- Line 29: `apiVersion: planx.io/v4` → `apiVersion: planx/v4`
- Line 67: `| `apiVersion` | string | YES | Must be `planx.io/v4` |` → `| `apiVersion` | string | YES | Must be `planx/v4` |`

- [ ] **Step 3: Update dag-validation.md (V-002 rule + error)**

- Line 44: `Rule: apiVersion must be "planx.io/v4"` → `Rule: apiVersion must be "planx/v4"`
- Line 45: `Error: "apiVersion must be planx.io/v4, got {value}"` → `Error: "apiVersion must be planx/v4, got {value}"`

- [ ] **Step 4: Update dag-designer.md example**

- Line 254: `apiVersion: planx.io/v4` → `apiVersion: planx/v4`

- [ ] **Step 5: Verify zero remaining `planx.io/v4` in spec docs (excluding the design doc's own discussion of the migration)**

Run: `cd planx-spec && grep -rn "planx.io/v4" *.md adr/*.md | grep -v unified-ui-design.md`
Expected: no output (the design doc legitimately references the old value while describing the migration).

- [ ] **Step 6: Commit**

```bash
cd planx-spec
git add planx-spec.md dag-spec.md dag-validation.md dag-designer.md
git commit -m "docs(spec): apiVersion planx.io/v4 -> planx/v4 (domain-agnostic)"
```

---

## Task 6: Migrate engine API routes under `/api` (Phase 2 start)

**Repo:** `planx-engine`
**Files:** `internal/api/server.go:40-64`, plus route-assertion tests.

- [ ] **Step 1: Re-prefix the routes**

In `internal/api/server.go`, change the `Start()` route registrations (lines ~42-64). Replace each API route path with its `/api`-prefixed form. The dashboard `/` and `/dashboard` and health routes stay where they are for now (health moves under `/api` too for consistency):

```go
	// API endpoints (namespaced under /api; SPA owns the root).
	mux.HandleFunc("/api/pipelines", s.handler.routePipelines) // POST (create) + GET (list)
	mux.HandleFunc("/api/pipelines/", s.handler.GetPipeline)   // GET /api/pipelines/{pipelineId}

	// Execution endpoints.
	mux.HandleFunc("/api/executions/", s.handler.GetExecution)
	mux.HandleFunc("/api/executions", s.handler.ListExecutions)

	// Plugin endpoints.
	mux.HandleFunc("/api/plugins", s.handler.ListPlugins)
	mux.HandleFunc("/api/plugins/", s.handler.GetPlugin)
	mux.HandleFunc("/api/plugins/validate", s.handler.ValidatePluginConfig)
	mux.HandleFunc("/api/plugins/discover-schema", s.handler.DiscoverPluginSchema)

	// Health endpoints (under /api for a unified backend mount point).
	mux.HandleFunc("/api/healthz", s.handleHealthz)
	mux.HandleFunc("/api/readyz", s.handleReadyz)
	if s.metricsHandler != nil {
		mux.Handle("/api/metrics", s.metricsHandler)
	}

	// Dashboard UI (SPA). Retained at / and /dashboard; will be replaced by
	// the embedded Designer in Phase 4.
	mux.HandleFunc("/", dashboardHandler())
	mux.HandleFunc("/dashboard", dashboardHandler())
```

- [ ] **Step 2: Find and update any route-assertion tests**

Run: `cd planx-engine && grep -rn '"/pipelines"\|"/plugins"\|"/executions"\|"/healthz"\|"/readyz"' internal/api/*_test.go`
For each hit in a test that asserts a route path (e.g. `httptest.NewRequest("GET", "/pipelines", ...)`), prefix with `/api`. Example: `"/pipelines"` → `"/api/pipelines"`.

- [ ] **Step 3: Build + run the full test suite**

Run: `cd planx-engine && go build ./... && go test -race -count=1 ./...`
Expected: build OK, all tests PASS. If a test fails on a route path, it's a missed site — prefix it and re-run.

- [ ] **Step 4: Commit**

```bash
cd planx-engine
git add internal/api/server.go internal/api/*_test.go
git commit -m "feat(api): namespace routes under /api (SPA owns root)"
```

---

## Task 7: Update the Designer Vite proxy (the /api rewrite)

**Repo:** `planx-designer`
**Files:** `vite.config.ts`

The Designer's API client already uses `BASE_URL = '/api'` (`src/api/client.ts:4`). Currently the Vite dev proxy *strips* `/api` before forwarding to the engine (because the engine served API at root). Now that the engine serves API at `/api`, the proxy must **stop stripping** it.

- [ ] **Step 1: Remove the rewrite that strips /api**

In `vite.config.ts`, change the proxy block:

```ts
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        // No rewrite: the engine now serves API under /api (Phase 2 of
        // unified-ui-design.md). Previously /api was stripped because the
        // engine served API at root.
      },
    },
  },
```

- [ ] **Step 2: Smoke-test the dev proxy**

Start the engine (in one terminal): `cd planx-engine && make run`
Start the designer (in another): `cd planx-designer && npm run dev`
Then verify the proxy forwards correctly:
Run: `curl -s http://localhost:5173/api/healthz`
Expected: `{"status":"ok"}` (the request is forwarded to the engine's new `/api/healthz`).
Expected: the old `curl http://localhost:5173/api/healthz` returning a 404 would mean the engine wasn't restarted or the rewrite is still stripping.

- [ ] **Step 3: Commit**

```bash
cd planx-designer
git add vite.config.ts
git commit -m "chore(designer): stop stripping /api in dev proxy (engine API now at /api)"
```

---

## Task 8: End-to-end smoke — pipeline runs under `planx/v4` via `/api`

**Repo:** `planx-engine` (running) + `curl`
**Files:** none (verification only)

- [ ] **Step 1: Restart the engine fresh**

```bash
cd planx-engine
pkill -f bin/planx-engine 2>/dev/null
rm -f planx.db planx.db-shm planx.db-wal
make build && nohup ./bin/planx-engine > /tmp/planx-engine.log 2>&1 &
sleep 3
```

- [ ] **Step 2: Verify the new /api routes respond**

Run:
```bash
curl -s http://localhost:8080/api/healthz   # expect {"status":"ok"}
curl -s http://localhost:8080/api/plugins   # expect {"plugins":[...3 plugins...]}
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8080/pipelines  # expect 200 (SPA fallback, NOT api)
```
Expected: healthz ok, plugins lists 3, and `/pipelines` (no `/api`) returns 200 HTML (the dashboard/SPA), proving the API moved.

- [ ] **Step 3: Submit a pipeline with the new apiVersion**

```bash
curl -s -X POST http://localhost:8080/api/pipelines \
  -H 'Content-Type: application/json' \
  -d '{
    "tenantId": "smoke",
    "specification": {
      "apiVersion": "planx/v4",
      "kind": "Pipeline",
      "metadata": {"name": "smoke", "tenantId": "smoke"},
      "spec": {
        "nodes": [
          {"id": "src",  "kind": "source",     "plugin_id": "source-hello",          "component_id": "source"},
          {"id": "snk",  "kind": "sink",       "plugin_id": "sink-stdout",           "component_id": "sink"}
        ],
        "edges": [{"from": "src", "to": "snk"}]
      }
    }
  }'
```
Expected: JSON with `executionId`, `pipelineId: "smoke"`, `status: "PENDING"` (no validation error — the `planx/v4` value is now accepted).

- [ ] **Step 4: Verify execution succeeded**

Use the `executionId` from Step 3:
```bash
curl -s "http://localhost:8080/api/executions/<EXECUTION_ID>?tenantId=smoke"
```
Expected: `status: "SUCCEEDED"`, both nodes `completed`.

- [ ] **Step 5: No commit (verification only)**

If all steps pass, Phases 1+2 are complete and verified. Stop the engine: `pkill -f bin/planx-engine`.

---

## Out of scope (follow-on plans)

Per `unified-ui-design.md` §5, these phases are **separate plans**:
- **Phase 4:** embed adapter (`ui/dist` + `go:embed` + SPA handler, remove `dashboard.html`).
- **Phase 5:** `make ui` / `make run` / `make dev` targets + release pipeline copy step.
- **Phase 6:** archive `planx-admin`.
- **Phase 7:** UX layer (grouped sidebar, top-bar tenant+status, per-node validation, execution deep link).
