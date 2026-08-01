# Pipeline CRUD — Frontend (F1-F4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the Designer edit-loop on the frontend — load an existing pipeline into the canvas, edit it, save changes, delete it; plus fix the four canvas-interaction gaps (source/sink deletable, node replace, edge reconnect, config undo).

**Architecture:** The backend CRUD (B1+B2, commits af4ee4c..008db48) is done: `POST/GET/PUT/DELETE /api/pipelines/{id}` with UUID identity and full-spec GET. This plan wires the Designer to it: add `put`/`del` to the API client, track the loaded pipeline's UUID in the store, wire `loadSpec`, add "Open in Designer" + "Delete" to the Pipelines page, and remove the source/sink hard-protection + add undo history to config edits.

**Tech Stack:** React + Vite + TypeScript, Zustand, ReactFlow, TanStack Query.

**Reference design:** `planx-spec/pipeline-crud-design.md` §4 (frontend changes).

---

## Scope note (read first)

- Repo: `planx-designer` (independent module at `/Users/mw/workspace/repo/github.com/planx-lab/planx-designer`). Branch `main`, per-task commits.
- The backend is already deployed (engine running at :8080 with the CRUD endpoints). Test against it.
- Each task is independently committable; run `npx tsc -b && npm test` after each.
- **Backend response shape reminder:** `POST /api/pipelines` returns `{executionId, pipelineId(UUID), status}`. `GET /api/pipelines/{id}` returns `{pipelineId, tenantId, createdAt, specification: {apiVersion,kind,metadata,spec}}`. `PUT` takes `{name, specification}`. `DELETE` returns 204.

## File map

**Modify:**
- `src/api/client.ts` — add `put`, `del` methods.
- `src/api/controlPlane.ts` — `submitPipeline` already exists (POST); add `getPipelineSpec`, `updatePipeline`, `deletePipeline`.
- `src/api/engine.ts` — `fetchPipelineDetail` exists but returns metadata; repoint or add a spec-returning variant. (Simplest: add `getPipelineSpec` in controlPlane.ts and use it.)
- `src/stores/usePipelineStore.ts` — add `pipelineId` (loaded pipeline UUID) to state; `loadSpec` sets it; `reset` clears it; remove source/sink hard-protection (4 filter sites + removeNode guard); `setNodeName`/`setComponent`/`setConfig` push to undo history.
- `src/components/admin/PipelinesPage.tsx` — add "Open in Designer" + "Delete" actions per row.
- `src/components/canvas/PipelineNode.tsx` — allow delete on source/sink (remove the `canDelete = nodeType === 'processor'` gate); or add a delete affordance for all kinds.
- `src/components/canvas/PipelineCanvas.tsx` — enable `onReconnect` for edge rewiring.
- `src/components/toolbar/PipelineToolbar.tsx` — Submit captures `pipelineId` from response; (optional) add a "Save" button that PUTs without running.

**No new files strictly required** (all edits to existing modules); a small `src/components/admin/PipelineActions.tsx` is optional for the row actions but inlining is fine.

---

## Task F1: API client put/del + pipeline CRUD functions

**Files:** `src/api/client.ts`, `src/api/controlPlane.ts`

- [ ] **Step 1: Add `put` + `del` to the API client**

In `src/api/client.ts`, extend the `api` object:

```ts
export const api = {
  get: request,
  post<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: 'POST', body: JSON.stringify(body) });
  },
  put<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: 'PUT', body: JSON.stringify(body) });
  },
  del<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'DELETE' });
  },
};
```

NOTE: `request` calls `res.json()` unconditionally — but DELETE returns 204 (no body), which makes `res.json()` throw. Handle this: in `request`, if `res.status === 204`, return `undefined as T` before parsing. (Add `if (res.status === 204) return undefined as T;` after the `!res.ok` check.)

- [ ] **Step 2: Add pipeline CRUD functions in `src/api/controlPlane.ts`**

```ts
/** Full pipeline record returned by GET /api/pipelines/{id} (includes the spec). */
export interface PipelineDetail {
  pipelineId: string;
  tenantId: string;
  createdAt: string;
  specification: PipelineSpec;
}

/** GET /pipelines/{id} — returns the full spec so the Designer can reload it. */
export async function getPipelineSpec(id: string, tenantId: string): Promise<PipelineDetail> {
  return api.get<PipelineDetail>(`/pipelines/${id}?tenantId=${encodeURIComponent(tenantId)}`);
}

/** PUT /pipelines/{id} — replace name + spec without executing. */
export async function updatePipeline(
  id: string,
  tenantId: string,
  name: string,
  spec: PipelineSpec,
): Promise<PipelineDetail> {
  return api.put<PipelineDetail>(`/pipelines/${id}?tenantId=${encodeURIComponent(tenantId)}`, {
    name,
    specification: spec,
  });
}

/** DELETE /pipelines/{id} — returns void (204). */
export async function deletePipeline(id: string, tenantId: string): Promise<void> {
  await api.del<void>(`/pipelines/${id}?tenantId=${encodeURIComponent(tenantId)}`);
}
```

- [ ] **Step 3: Update `submitPipeline`'s response type to document the UUID pipelineId**

The existing `submitPipeline` already returns `{executionId, pipelineId, status}` (api.ts `CreatePipelineResponse`). Confirm `CreatePipelineResponse.pipelineId` is typed as `string` (it is). No change needed unless the type is elsewhere — just note the pipelineId is now a UUID.

- [ ] **Step 4: Verify**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-designer && npx tsc -b`
Expected: clean. (No tests yet for these — they're thin fetch wrappers; F2 exercises them.)

- [ ] **Step 5: Commit**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-designer
git add src/api/client.ts src/api/controlPlane.ts
git commit -m "feat(api): add put/del client methods + pipeline CRUD functions"
```

---

## Task F2: Store tracks loaded pipelineId; wire loadSpec

**Files:** `src/stores/usePipelineStore.ts`

- [ ] **Step 1: Add `pipelineId` to state + actions**

In the `PipelineState` interface, add `pipelineId: string | null` (null = new/unsaved pipeline). In the store initial state, `pipelineId: null`. Add an action `setPipelineId: (id: string | null) => void`.

- [ ] **Step 2: `loadSpec` sets pipelineId; `reset` clears it**

`loadSpec` currently rebuilds nodes/edges from a spec. It does NOT know the pipelineId (the spec itself doesn't carry it). Change `loadSpec` signature to accept an optional id: `loadSpec: (spec: PipelineSpec, pipelineId?: string | null) => void`. When called, set `pipelineId` (default null):

```ts
loadSpec: (spec, pipelineId = null) => {
  const { nodes, edges } = fromSpec(spec);
  set({ name: spec.metadata.name, tenantId: spec.metadata.tenantId, nodes, edges, pipelineId, _past: [], _future: [] });
},
```

`reset` should also clear pipelineId: add `pipelineId: null` to its `set({...})`.

- [ ] **Step 3: Verify**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-designer && npx tsc -b && npm test`
Expected: clean + tests pass. (If `usePipelineStore.test.ts` calls `loadSpec`, it still works since pipelineId defaults to null.)

- [ ] **Step 4: Commit**

```bash
git add src/stores/usePipelineStore.ts
git commit -m "feat(store): track loaded pipelineId; loadSpec/reset manage it"
```

---

## Task F3: Pipelines page — Open in Designer + Delete

**Files:** `src/components/admin/PipelinesPage.tsx`

- [ ] **Step 1: Add an "Open in Designer" action that loads the spec into the canvas**

Import `getPipelineSpec`, `deletePipeline` from `@/api/controlPlane`, `usePipelineStore` (for `loadSpec`), `useNavigate` from `react-router-dom`. In each pipeline row, add an "Open" button:

```tsx
const navigate = useNavigate();
const loadSpec = usePipelineStore((s) => s.loadSpec);

const handleOpen = async (pipelineId: string, tenantId: string) => {
  const detail = await getPipelineSpec(pipelineId, tenantId);
  loadSpec(detail.specification, detail.pipelineId);
  navigate('/');  // Designer is the default route
};
```

Add the button in the row (next to the expand chevron). `tenantId` — the PipelinesPage currently uses a global tenant (from `localStorage`/top bar). Use the same source the page already uses for `usePipelines` (check how it derives tenantId; if it's via `getTenant()` from queries.ts, reuse that).

- [ ] **Step 2: Add a Delete action with confirmation**

```tsx
const [deleting, setDeleting] = useState<string | null>(null);

const handleDelete = async (pipelineId: string, tenantId: string) => {
  if (!window.confirm('Delete this pipeline? Execution history is kept.')) return;
  setDeleting(pipelineId);
  try {
    await deletePipeline(pipelineId, tenantId);
    // Refresh the list — invalidate the react-query cache
    queryClient.invalidateQueries({ queryKey: ['pipelines'] });
  } catch (e) {
    alert(`Failed to delete: ${e instanceof Error ? e.message : e}`);
  } finally {
    setDeleting(null);
  }
};
```

For `queryClient`, use `useQueryClient()` from `@tanstack/react-query` (already a dependency). Add a Delete button in each row (with a loading state when `deleting === pipelineId`).

- [ ] **Step 3: Verify in browser**

```bash
cd /Users/mw/workspace/repo/github.com/planx-lab/planx-designer && npm run build  # rebuild dist
# (engine already running at :8080 with the CRUD backend)
```
Open `http://localhost:8080/`, create a pipeline (Designer → Submit), go to Operate > Pipelines, click "Open" on the row → canvas repopulates with the saved spec. Click Delete → row disappears; GET confirms 404.

- [ ] **Step 4: Commit**

```bash
git add src/components/admin/PipelinesPage.tsx
git commit -m "feat(admin): Open in Designer + Delete actions on Pipelines page"
```

---

## Task F4a: Source/sink nodes deletable + config edits in undo history

**Files:** `src/stores/usePipelineStore.ts`, `src/components/canvas/PipelineNode.tsx`

- [ ] **Step 1: Remove the source/sink hard-protection in the store**

In `usePipelineStore.ts`, there are FOUR filter sites that strip source/sink (in `addNode`/`addNodeAt` — keeping only-one-source/sink cardinality) and ONE guard in `removeNode`:
- `removeNode` line ~159: `if (target.data.nodeType === 'source' || target.data.nodeType === 'sink') return;` — REMOVE this guard.
- `onNodesDelete` ~240-243: same filter — REMOVE (allow deleting any node).
- `applyNodeChanges` ~198-202: same filter on removal changes — REMOVE.
- KEEP the `addNode`/`addNodeAt` filters (lines ~105,108,141,144) — those enforce the "adding a new source replaces the old one" UX, which is still desirable (single source/sink at any time). The deletion path is what's being unblocked.

Rationale: cardinality (exactly 1 source + 1 sink) is still ENFORCED at validate/submit time (`validateSpec` checks `sources === 1 && sinks === 1`). Allowing deletion lets the user restructure; they'll see a validation error if they delete down to zero before re-adding.

- [ ] **Step 2: Allow the delete button on all node kinds**

In `PipelineNode.tsx`, change `const canDelete = data.nodeType === 'processor';` to `const canDelete = true;`. The delete button now appears on source/sink nodes too.

- [ ] **Step 3: Add undo history to config edits**

In `usePipelineStore.ts`, `setNodeName`, `setComponent`, `setConfig` currently mutate WITHOUT calling `_pushHistory`. Add `get()._pushHistory();` as the first line of each (before reading `nodes`), so config/name/component changes are undoable.

```ts
setNodeName: (id, name) => {
  get()._pushHistory();
  // ... existing body
},
setComponent: (id, pluginId, componentId, label) => {
  get()._pushHistory();
  // ... existing body
},
setConfig: (id, config) => {
  get()._pushHistory();
  // ... existing body
},
```

NOTE: `_pushHistory` is currently a no-op when `nodes.length === 0` (store ~311) — that's fine for these (config edits happen on existing nodes). Verify the undo stack doesn't grow unbounded for rapid typing in a config field — if it does, consider debouncing, but for v1 per-keystroke undo is acceptable (matches the existing position-drag behavior).

- [ ] **Step 4: Verify + test**

Run: `cd /Users/mw/workspace/repo/github.com/planx-lab/planx-designer && npx tsc -b && npm test`
Then browser: drag a source + sink, delete the source (now allowed — trash button appears), undo (Ctrl+Z) restores it. Edit a config field, undo restores the old value.

- [ ] **Step 5: Commit**

```bash
git add src/stores/usePipelineStore.ts src/components/canvas/PipelineNode.tsx
git commit -m "feat(canvas): source/sink deletable; config edits in undo history"
```

---

## Task F4b: Edge reconnect (drag edge endpoint to another node)

**Files:** `src/components/canvas/PipelineCanvas.tsx`, `src/stores/usePipelineStore.ts`

- [ ] **Step 1: Add `onReconnect` handler in the store**

Add an action `onReconnect: (oldEdge: Edge, newConnection: Connection) => void` to the store. Implementation: remove the old edge, then add the new connection (reusing the `onConnect` validation logic):

```ts
onReconnect: (oldEdge, newConnection) => {
  get()._pushHistory();
  const { edges } = get();
  // remove old edge
  let updated = edges.filter((e) => e.id !== oldEdge.id);
  set({ edges: updated });
  // add new connection (reuse onConnect's validation)
  get().onConnect(newConnection);
},
```

- [ ] **Step 2: Enable reconnect on the ReactFlow component**

In `PipelineCanvas.tsx`, add `onReconnect={onReconnect}` prop to `<ReactFlow>` (wire it to the store action). Also set the `edges` (or `defaultEdgeOptions`) to make them reconnectable — ReactFlow edges are reconnectable by default when `onReconnect` is provided; you may need to set `edgeTypes` or just rely on the default. Pass `onReconnect` from the store.

```tsx
const onReconnect = usePipelineStore((s) => s.onReconnect);
// ... in <ReactFlow>:
<ReactFlow ... onReconnect={onReconnect}>
```

- [ ] **Step 3: Verify in browser**

Drag a node, draw an edge source→processor, then grab the edge's target handle and drag it to the sink (reconnect). The edge should move to the new endpoint. Undo restores the old edge.

- [ ] **Step 4: Commit**

```bash
git add src/components/canvas/PipelineCanvas.tsx src/stores/usePipelineStore.ts
git commit -m "feat(canvas): edge reconnect (drag endpoint to rewire)"
```

---

## Task F5 (optional): Save button (PUT without run) + draft cleanup

**Files:** `src/components/toolbar/PipelineToolbar.tsx`

- [ ] **Step 1: Add a "Save" button that PUTs the current spec**

If `pipelineId` is set (editing an existing pipeline), show a "Save" button next to Submit that calls `updatePipeline(pipelineId, tenantId, name, buildSpec())`. If `pipelineId` is null (new pipeline), Save could either create-without-run (needs a backend "create without execute" — NOT in B1+B2) or be disabled. For v1: show Save only when editing an existing pipeline.

- [ ] **Step 2: Capture pipelineId on Submit**

In the existing `handleSubmit`, after `submitPipeline` returns, call `setPipelineId(response.pipelineId)` so a re-submit becomes an update path (or so the Save button appears). 

- [ ] **Step 3: Clear draft on save**

After a successful Submit or Save, call `clearDraft()` (from `src/lib/draft.ts`) so the anonymous localStorage draft doesn't linger.

- [ ] **Step 4: Verify + commit**

```bash
npx tsc -b && npm test
git add src/components/toolbar/PipelineToolbar.tsx
git commit -m "feat(toolbar): Save (PUT) + capture pipelineId + clear draft"
```

---

## Out of scope (explicit)

- **Node replacement** (swap a node for another of the same kind, preserving edges) — listed in the design but lower value than the other gaps; deferred. The Component selector in ConfigPanel already lets you swap the plugin/component within a node, which covers most "replace" needs.
- **Backend "create without execute"** (Save for a brand-new pipeline) — requires a backend endpoint that persists without launching; deferred.
- **Migration of legacy execution.pipeline_id** (B3) — separate backend plan.

## Self-review notes (done by author)

- **Spec coverage:** F1 (api client/CRUD funcs) = F1; F2 (store pipelineId + loadSpec) = F2; F3 (Pipelines page Open/Delete) = F3; F4a (source/sink deletable + config undo) + F4b (edge reconnect) = the four canvas gaps; F5 (Save + draft cleanup) optional. ✓
- **Backend dependency:** all backend endpoints (POST/GET/PUT/DELETE) are live (commits af4ee4c..008db48). ✓
- **Type consistency:** `PipelineDetail` (F1) is used by `getPipelineSpec` (F1) and `handleOpen` (F3). `loadSpec(spec, pipelineId)` signature (F2) is consistent across store + F3 caller. ✓
