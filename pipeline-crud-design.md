# Pipeline CRUD & Designer Edit-Loop Design

**Status:** DRAFT (pending approval)
**Date:** 2026-08-01
**Affects:** `planx-engine` (backend store/handler/routes), `planx-designer` (frontend store/canvas/config/admin views)
**Authority:** Cross-repo design; behavioral specs in `planx-spec.md` / `dag-*.md` take precedence on conflict.
**Related:** `unified-ui-design.md` (shell/UX), `dag-designer.md` (canvas).

---

## 1. Problem

The Designer is **create-and-submit-only**. A complete audit (see §2) confirms there is no way to:
- load a previously-created pipeline back into the canvas to edit it,
- save changes to an existing pipeline (no UPDATE),
- delete a pipeline (no DELETE),
- delete/replace source/sink nodes (hard-protected),
- reconnect an edge (must delete + redraw),
- undo config edits (not in the undo stack).

The Operate > Pipelines view is a dead-end read-only list. The Build > Designer has no edit loop. This makes the product unusable for any iterative workflow.

## 2. Verified current-state gaps (from full audit)

**Backend** (`planx-engine`):
- Only `ExecutionRecord` is persisted; the full `PipelineSpec` is **never stored** — consumed by the resolver and discarded (`coordinator.go:78-97`).
- No `pipelines` table; `ListPipelines` *derives* pipeline summaries by `SELECT DISTINCT pipeline_id` over executions (`sqlite_store.go:196-238`).
- `GET /api/pipelines/{id}` returns metadata only (`PipelineSummary`), not a spec; `fetchPipelineDetail` is dead code on the frontend.
- Pipeline "id" = `metadata.name` (client-controlled, no uniqueness, no server ID) — `resolver.go:59`.
- API client is GET/POST only; no PUT/PATCH/DELETE transport.

**Frontend** (`planx-designer`):
- `loadSpec(spec)` exists in the store but has **zero callers** — canvas cannot be repopulated.
- Each submit mints a new pipeline; no "save changes to pipeline X".
- Draft persistence is single-slot localStorage, not per-pipeline, and never cleared after submit.
- Source/sink nodes are hard-protected from deletion (`store:159,240-243`); only processors can be removed.
- Edge reconnect unsupported; `setNodeName`/`setComponent`/`setConfig` don't push to undo history (`store:169-190`).

## 3. Design decisions

### 3.1 Pipeline identity — server-assigned UUID (PRIMARY KEY)

Each pipeline gets a server-generated UUID. `metadata.name` becomes a display name (mutable, non-unique within a tenant). This is the standard model, supports rename + same-name pipelines, and removes the current "name-as-id with no uniqueness" defect.

- New `pipelines` table: `id (uuid PK), tenant_id, name, spec_json (TEXT), created_at, updated_at`.
- `POST /api/pipelines` (create): persists spec → returns `{pipelineId: <uuid>, executionId, status}`. (Backward-compatible: the response already has `pipelineId`; it just becomes the UUID instead of the name.)
- `GET /api/pipelines/{id}`: returns the **full spec** (so the Designer can reload it).
- `PUT /api/pipelines/{id}`: replace spec + name; does NOT auto-run.
- `DELETE /api/pipelines/{id}`: remove the pipeline (and optionally its execution history — see §3.4).

Existing execution records keep their `pipeline_id` column but it now references the UUID (a migration concern — see §6).

### 3.2 Save vs Execute separation

- **Submit** = save spec + immediately execute (current behavior preserved, now also persists an editable record).
- **Save** (new) = persist spec without executing. Useful for work-in-progress.
- Both return the pipeline UUID; the Designer stores it so subsequent edits use PUT.

### 3.3 Backend seams (no FROZEN-model changes)

Add a **new, separate `PipelineSpecStore`** interface — do NOT mutate the frozen `ExecutionStore` or `model.ExecutionRecord`. `spec.PipelineSpec` has clean JSON tags and is only round-tripped (never structurally mutated), so it is safe to persist as a JSON blob.

```
internal/api/spec_store.go         — PipelineSpecStore interface + SQLiteSpecStore + MemorySpecStore
internal/api/spec_store_test.go    — hermetic tests
```

`cmd/engine/main.go` constructs the spec store alongside the execution store and passes both to the handler/server. `coordinator.Launch` (or `CreatePipeline`) additionally calls `SpecStore.Save` on create.

### 3.4 Delete semantics

`DELETE /api/pipelines/{id}` removes the pipeline record. Execution history for that pipeline is **kept by default** (audit trail), with an optional `?cascade=true` to also delete its executions. Kept-simple for v1: delete the pipeline row only; executions remain queryable (their `pipeline_id` becomes a dangling reference, which the derived `ListPipelines` already tolerates since it groups on executions).

## 4. Frontend changes (`planx-designer`)

### 4.1 Pipeline CRUD wiring

- `api/client.ts`: add `put`, `del` methods (fetch wrappers).
- `api/controlPlane.ts` / `engine.ts`:
  - `createPipeline(spec, tenantId)` → POST (existing submit, now returns UUID).
  - `getPipelineSpec(id)` → GET `/pipelines/{id}` returning full spec.
  - `updatePipeline(id, spec)` → PUT.
  - `deletePipeline(id)` → DELETE.
- Store: track the currently-loaded pipeline's `pipelineId` (null = new/unsaved). On submit/save, capture the returned UUID; subsequent saves use PUT.
- `loadSpec(spec)`: **wire it** — used by "open pipeline in Designer".

### 4.2 Pipelines page (Operate) — add actions

Each pipeline row gets:
- **Open in Designer** — loads the spec into the canvas (navigates to `/designer`, calls `getPipelineSpec` + `loadSpec`).
- **Delete** — confirm dialog → `deletePipeline` → refresh list.
(Edit is implicit: Open in Designer → modify → Save/Submit.)

### 4.3 Canvas interaction gaps (all four)

| Gap | Fix |
|---|---|
| source/sink not deletable | Remove the hard-protect filter; allow deleting any node (cardinality still enforced at validate/submit: must end with exactly 1 source + 1 sink) |
| Node replacement | Right-click / "Replace" action on a node → open a same-kind picker; swap plugin/component, preserve ID + edges |
| Edge reconnect | Enable ReactFlow `onReconnect` (edge handle drag) → update edge endpoints with the same validation as `onConnect` |
| Config undo | `setNodeName`/`setComponent`/`setConfig` call `_pushHistory` before mutating |

### 4.4 Draft persistence cleanup

After a successful Submit/Save of a named pipeline, clear the anonymous localStorage draft (it has served its purpose). Keep draft auto-restore for genuinely unsaved work.

## 5. Phased rollout

Each phase independently shippable; engine stays green.

| # | Phase | Verify |
|---|---|---|
| **B1** | Backend: `PipelineSpecStore` (sqlite+memory) + tests; `pipelines` table; wire into main/handler | unit tests; `go test ./internal/api/` green |
| **B2** | Backend: GET(full spec)/PUT/DELETE handlers + routes; POST now persists spec & returns UUID | curl GET returns spec; PUT updates; DELETE removes |
| **B3** | Backend: migration of execution.pipeline_id → UUID reference (or document the transition) | existing executions still list |
| **F1** | Frontend: api client put/del; controlPlane CRUD funcs; store `pipelineId` tracking | unit tests; tsc clean |
| **F2** | Frontend: wire `loadSpec`; "Open in Designer" + Delete on Pipelines page | browser: open a pipeline, canvas repopulates |
| **F3** | Frontend: canvas gaps — source/sink deletable, node replace, edge reconnect, config undo | browser interaction tests |
| **F4** | Frontend: draft cleanup on save | no stale draft after submit |

## 6. Risks / open items

- **Execution.pipeline_id migration:** existing rows store `metadata.name`, new ones will store UUIDs. For v1, accept that legacy executions won't link to new pipeline records cleanly; the derived `ListPipelines` tolerates this. A real migration is a follow-up.
- **PUT semantics:** does updating a spec affect in-flight executions? No — executions capture the spec at launch time (once we also snapshot it into the execution record, a separate enhancement). For v1, PUT only updates the stored editable spec; running executions are unaffected.
- **Frozen models:** none touched. `PipelineSpec` is read/JSON-round-tripped only; `ExecutionStore`/`ExecutionRecord` unchanged; new code lives in a separate `PipelineSpecStore`.
- **Concurrency:** no optimistic locking in v1; last-PUT-wins. Acceptable for self-hosted/team-shared now; SaaS-era can add ETag/version.

## 7. Out of scope (explicit)

- Execution retry/cancel (AGENTS.md defers retry/circuit-breaker).
- Snapshotting the spec into the execution record at launch (separate hardening).
- Optimistic concurrency / ETag.
- Real migration of legacy execution.pipeline_id values.
